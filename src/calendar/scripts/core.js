
  const START = 0, END = 1440, DEFAULT_VIEW_START = 510;
  let PPM = 56 / 60, STEP = 15, lab = {};
  const HUB = window.parent !== window ? window.parent.MockHub : null;
  const FIXED_TODAY = HUB?.state.today || '2026-11-17';
  const TODAY = FIXED_TODAY.slice(5).replace('-', '/').replace(/\b0/g,'');
  const HOME_TIMELINE = !window.__EMBED_CAL;
  if (window.__EMBED_CAL) { document.body.classList.add('embed-cal'); }
  // One stored comment; the first line is the display title, the rest is its content.
  const splitWorkComment = text => {
    if (HUB?.workComment) return HUB.workComment.split(text);
    const value=String(text??'').replace(/\r\n?/g,'\n'), at=value.indexOf('\n');
    return at<0?{title:value,body:''}:{title:value.slice(0,at),body:value.slice(at+1)};
  };
  const joinWorkComment = (title,body) => {
    if (HUB?.workComment) return HUB.workComment.join(title,body);
    const first=String(title??'').replace(/\r\n?/g,'\n'), rest=String(body??'').replace(/\r\n?/g,'\n');
    return rest?first+'\n'+rest:first;
  };
  let bridgeReady = false, hubApplying = false, hubWriting = 0;
  let currentWeekStart, selectedDayISO = FIXED_TODAY, calendarUnit = 'day';
  let timelineMode = 'combined', showWeekends = false, showCompletedOutlook = false;
  let highlightedRoutine = null;
  const onlyActual = () => HOME_TIMELINE && timelineMode === 'actual';
  let lastHubActor = '', issueQuery = '';
  let calendarActivated = false, calendarActivateQueued = false, calendarScrollPosition = DEFAULT_VIEW_START * PPM;
  const isoAdd = (iso, delta) => { const d = new Date(iso + 'T12:00:00Z'); d.setUTCDate(d.getUTCDate() + delta); return d.toISOString().slice(0,10); };
  const weekOf = iso => { const d = new Date(iso + 'T12:00:00Z'); return isoAdd(iso, -(d.getUTCDay() + 6) % 7); };
  currentWeekStart = weekOf(FIXED_TODAY);
  const activeUser = () => viewer === '自分' ? (HUB?.who?.() || '山田 太郎') : viewer;
  const editableViewer = () => !HUB || activeUser() === HUB.who();
  const hubState = () => HUB?.getState?.() || HUB?.state || {};
  function calendarBlockReason(id){
    const state=hubState();
    const pending=blockingRelations.blockers(state.rows||[],state.blockRelations,Number(id));
    return pending.length?`ブロック中（${pending.length}件） ${pending.filter(row=>HUB.canViewIssue(row.id)).map(row=>'#'+row.id).join('、')}`:'';
  }
  function calendarBlockBadge(id){
    const reason=calendarBlockReason(id);
    return reason?`<span title="${esc(reason)}" aria-label="${esc(reason)}">🔒</span> `:'';
  }
  const asList = value => Array.isArray(value) ? value : value && typeof value === 'object' ? Object.values(value) : [];
  const allProjects = () => asList(hubState().projects);
  const projectRecord = value => allProjects().find(p => String(p.id) === String(value) || p.name === value);
  const projectName = value => projectRecord(value)?.name || (value == null ? '登録先未指定' : String(value));
  const projectId = value => projectRecord(value)?.id ?? value;
  const peopleList = () => asList(hubState().people);
  const isTodayDay = dd => days.find(d => +d.d === +dd)?.date === FIXED_TODAY;
  const dateForDay = dd => days.find(d => +d.d === +dd)?.date || ('2026-11-' + String(dd).padStart(2,'0'));
  const dateLabel = iso => { const d = new Date(iso+'T12:00:00Z'); return `${d.getUTCMonth()+1}/${d.getUTCDate()}（${'日月火水木金土'[d.getUTCDay()]}）`; };
  const parseAnyDate = value => { if (!value || value === '—') return Infinity; let x=String(value).replaceAll('/','-'); if (/^\d{1,2}-\d{1,2}$/.test(x)) { const [m,d]=x.split('-').map(Number); x=`${m < 6 ? 2027 : 2026}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`; } const n=Date.parse(x); return Number.isFinite(n)?n:Infinity; };
  const canReadIssue = id => !HUB?.canViewIssue || HUB.canViewIssue(+id);
  const canReadProject = p => !HUB?.canViewProject || HUB.canViewProject(projectId(p));
  const canReadEntry = f => { const p=f.p ?? issues[f.id]?.p; return (!f.id || canReadIssue(f.id)) && (f.scopeType==='group' ? f.scopeId===HUB?.activity?.dept() || availableViewers().some(person=>person.name===f.user) : (p==null || p==='' || canReadProject(p))); };
  const visibleIssueIds = () => Object.keys(issues).filter(id => (!HUB || issues[id].who === activeUser()) && (!issueQuery || `${id} ${issues[id].t} ${issues[id].proj}`.toLowerCase().includes(issueQuery.toLowerCase())));
  // 未了担当タスク：完了以外の自分の担当
  const openIssueIds = () => visibleIssueIds().filter(id => issues[id].status !== '完了');
  const uid = () => 'cal-' + (crypto.randomUUID?.() || (Date.now().toString(36)+'-'+Math.random().toString(36).slice(2)));

  const fm = m => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
  const fh = h => { if (h == null) return '—'; const r = Math.round(h * 100) / 100; return (Number.isInteger(r * 10) ? r.toFixed(1) : r.toFixed(2)) + 'h'; };
  const fdur = mins => { const hh = Math.floor(mins / 60), mm = mins % 60; return (hh ? hh + '時間' : '') + (mm ? mm + '分' : '') + `（${fh(mins / 60)}）`; };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // ---- タスク（属性の正本。ボックスにはタイトルだけ出す） ----
  const STATUSES = ['新規', '進行中', '確認待ち', '承認待ち', '完了'];
  const issues = {
    1212: { proj: '庁舎改修プロジェクト', ver: '改修工事 請負（B建設）', t: '来庁者への周知（市HP・広報紙・館内掲示）', g: 'overdue', due: '11/13', mine: '11/12', pl: 3, ac: 5.5, est: 4, status: '進行中', done: 80 },
    1214: { proj: '庁舎改修プロジェクト', ver: '改修工事 請負（B建設）', t: '庁内説明会の質問への回答（庁内掲示板）', g: 'today', due: '11/17', mine: '11/17', pl: 1, ac: 2, est: 3, status: '進行中', done: 60 },
    1227: { proj: '庁舎改修プロジェクト', ver: '改修工事 請負（B建設）', t: '3階 会議室の代わりの部屋の確保（別館・市民館）', g: 'week', due: '11/20', mine: '11/19', pl: 1.5, ac: 0.5, est: 4, status: '進行中', done: 30 },
    1003: { proj: '庁舎改修プロジェクト', ver: '令和9年度 当初予算（第2期 1・2階）', t: '財政課ヒアリング', g: 'later', due: '11/25', mine: '11/24', pl: 4.5, ac: 0, est: 3, status: '進行中', done: 20 },
    1213: { proj: '庁舎改修プロジェクト', ver: '改修工事 請負（B建設）', t: '総務委員会への工事の報告（12月定例会）', g: 'later', due: '12/8', mine: '12/4', pl: 0, ac: 0, est: 3, status: '新規', done: 0 },
    1236: { proj: '庁舎改修プロジェクト', ver: '改修工事 請負（B建設）', t: '繰越明許費の要否の確認（2月補正予算）', g: 'later', due: '1/22', mine: '1/26', pl: 0, ac: 0, est: 4, status: '進行中', done: 10, flags: [['warn', '公式の期日より後']] },
    1005: { proj: '庁舎改修プロジェクト', ver: '令和9年度 当初予算（第2期 1・2階）', t: '市長査定・予算の内示', g: 'later', due: '1/29', mine: '—', pl: 0, ac: 0, est: 4, status: '新規', done: 0 },
    1231: { proj: '庁舎改修プロジェクト', ver: '改修工事 請負（B建設）', t: '仮設通路の安全点検チェックリスト提出', g: 'week', due: '11/19', mine: '11/18', pl: 0, ac: 0, est: 1.5, status: '進行中', done: 40 },
    1234: { proj: '部署月次業務（常設）', ver: null, t: '11月分の出張旅費精算の取りまとめ', g: 'week', due: '11/20', mine: '11/20', pl: 0, ac: 0, est: 1, status: '新規', done: 0 },
    1007: { proj: '庁舎改修プロジェクト', ver: null, t: '第3期（5・6階）の進め方の検討メモ', g: 'nodue', due: '—', mine: '—', pl: 0, ac: 0, est: 4, status: '新規', done: 0 },
  };
  // ユニット（ガントと同じく期日の早い順）
  const versionDefs = {
    '改修工事 請負（B建設）': { due: '2027/3/26' }, '令和9年度 当初予算（第2期 1・2階）': { due: '2027/3/24' },
  };
  const verKey = v => parseAnyDate(versionDefs[v]?.due);
  // プロジェクト（ガントと同じ Redmine の階層順）
  const projects = [
    { name: '庁舎改修プロジェクト', color: '#246fc4', children: [] },
    { name: '部署月次業務（常設）', color: '#2e9e5c', children: [] },
  ];
  let nextIssueId = 1237;
  let lastQuickProj = '部署月次業務（常設）';
  let quickForm = null; // null | { bucket: 'today' | 'week', dueIso: string, proj: string, title: string }
  const dueKey = id => parseAnyDate(issues[id]?.dueIso || issues[id]?.due);
  const h1 = v => fh(v);
  const projColor = name => { const walk = list => { for (const p of list) { if (p.name === name) return p.color; const r = walk(p.children || []); if (r) return r; } }; return walk(projects) || '#8b95a7'; };
  const issueRows = (id, includeWorkSummary = true) => { const k = issues[id]; return [['ステータス / 進捗', `${k.status || '進行中'} / ${k.done ?? 0}%`], ['ユニット', k.ver || 'なし'], ['期日', k.due], ['自分の締め切り', k.mine], ...(includeWorkSummary ? [['予定 / 実績 / 工数', `${h1(k.pl)} / ${h1(k.ac)} / ${h1(k.est)}`]] : [])]; };
  const issueFlags = (id) => { const k = issues[id],reason=calendarBlockReason(id); return [...(reason?[['red',reason]]:[]),...(k.late ? [['red', '期日超過']] : []), ...(k.flags || [])]; };
  // ティップの中身：{t: タイトル, sub: 補足行, rows: [[項目, 値]], flags: [[色, 文言]], late}
  const tip = (o) => `tabindex="0" data-tip="${esc(JSON.stringify(o))}" aria-label="${esc([o.t, o.sub, ...(o.rows || []).map(r => r.join(' ')), ...(o.flags || []).map(f => f[1])].filter(Boolean).join(' '))}"`;

  // ---- 左：自分のタスク ----
  // 期日タブ：公式の期日だけで区分する（今日 11/17・今週の終わり 11/22。実装では Redmine の週の始まりの設定から今週の終わりを決める）
  const groups = [['overdue', '期日超過'], ['today', '本日'], ['week', '今週'], ['later', '来週以降'], ['nodue', '期日なし']];
  const TODAY_KEY = Date.parse(FIXED_TODAY), WEEK_END_KEY = Date.parse(isoAdd(currentWeekStart,6));
  const dueSection = id => { const k = dueKey(id); return !Number.isFinite(k) ? 'nodue' : k < TODAY_KEY ? 'overdue' : k === TODAY_KEY ? 'today' : k <= WEEK_END_KEY ? 'week' : 'later'; };
  for (const id in issues) issues[id].late = dueSection(id) === 'overdue';
  // ---- 「やる」タブの状態（タスクのみ：今日やる / 今週やる / ☆ お気に入り） ----
  const doLists = { today: [1214, 1227], week: [1212, 1003] };
  let favList = [1213, 1007]; // 長期対応でちょくちょく工数入力する常駐タスク
  const isFav = id => favList.includes(+id);
  const doBucketOf = id => { const n = +id; return doLists.today.includes(n) ? 'today' : doLists.week.includes(n) ? 'week' : null; };
  let lastArrived = null; // { id: number, section: 'today' | 'week' | 'dueweek' | 'fav' }
  let prevShelfTabGeom = null;

  function animateCardLeave(cardEl, dir, onDone) {
    if (!cardEl || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      onDone();
      return;
    }
    cardEl.classList.add('leaving', dir === 'up' ? 'dir-up' : dir === 'down' ? 'dir-down' : 'dir-out');
    showTip(null);
    setTimeout(onDone, lab.reduced?0:200*(lab.motion??100)/100);
  }

  function syncSegThumb(container, animateFrom = null) {
    if (!container) return;
    const onBtn = container.querySelector(':scope > button.on');
    if (!onBtn) return;
    container.classList.add('has-thumb');
    let thumb = container.querySelector(':scope > .seg-thumb');
    if (!thumb) {
      thumb = document.createElement('span');
      thumb.className = 'seg-thumb';
      thumb.setAttribute('aria-hidden', 'true');
      container.prepend(thumb);
    }
    const targetLeft = onBtn.offsetLeft;
    const targetWidth = onBtn.offsetWidth;
    if (animateFrom && (animateFrom.left !== targetLeft || animateFrom.width !== targetWidth)) {
      thumb.style.transition = 'none';
      thumb.style.transform = `translateX(${animateFrom.left}px)`;
      thumb.style.width = `${animateFrom.width}px`;
      void thumb.offsetWidth;
      thumb.style.transition = '';
    }
    thumb.style.transform = `translateX(${targetLeft}px)`;
    thumb.style.width = `${targetWidth}px`;
  }

  function toggleFav(id, forceOn = null) {
    const n = +id;
    if (!issues[n]) return false;
    if (!editableViewer()) return toast('他の人の選択は閲覧のみです');
    const had = isFav(n);
    const next = forceOn === null ? !had : !!forceOn;
    if (next !== had) pushUndo(next ? 'お気に入り追加' : 'お気に入り解除');
    if (next && !had) { favList.push(n); lastArrived = { id: n, section: 'fav' }; }
    else if (!next && had) favList = favList.filter(x => x !== n);
    persistTodo('お気に入りの変更');
    renderShelf();
    if (next && had) toast(`「${issues[n].t}」はすでに「☆ お気に入り」に入っています`);
    else if (next) toast(`「${issues[n].t}」を「☆ お気に入り」に追加しました`, { undo: true });
    else if (had) toast(`「${issues[n].t}」を「☆ お気に入り」から外しました`, { undo: true });
    return true;
  }
  function setDoBucket(id, bucket, index = null) {
    const n = +id;
    if (!issues[n]) return false;
    if (!editableViewer()) return toast('他の人の選択は閲覧のみです');
    if (bucket === 'fav') {
      if (index == null || !isFav(n)) { const r = toggleFav(n, true); if (index != null) { favList = favList.filter(x => x !== n); favList.splice(Math.min(index, favList.length), 0, n); persistTodo('お気に入りの並べ替え'); renderShelf(); } return r; }
      pushUndo('お気に入りの並べ替え'); lastArrived = { id: n, section: 'fav' }; favList = favList.filter(x => x !== n); favList.splice(Math.min(index, favList.length), 0, n); persistTodo('お気に入りの並べ替え'); renderShelf(); return true;
    }
    if(bucket==='today'||bucket==='week'){return v59Place({id:n,p:issues[n].p,cat:CATS[0],t:issues[n].t,minutes:60},bucket==='week'?'week':'day',bucket==='week'?weekOf(FIXED_TODAY):FIXED_TODAY);}
    const prev = doBucketOf(n);
    if (prev === bucket && index != null) {
      pushUndo(`「${bucket === 'today' ? '今日やる' : '今週やる'}」の並べ替え`);
      doLists[bucket] = doLists[bucket].filter(x => x !== n); doLists[bucket].splice(Math.min(index, doLists[bucket].length), 0, n); lastArrived = { id: n, section: bucket };
      persistTodo('取り組む仕事の並べ替え'); renderShelf(); return true;
    }
    if (prev !== bucket) pushUndo(bucket ? `「${bucket === 'today' ? '今日やる' : '今週やる'}」へ移動` : '「やる」から外す');
    doLists.today = doLists.today.filter(x => x !== n);
    doLists.week = doLists.week.filter(x => x !== n);
    if (bucket === 'today' || bucket === 'week') { if (index == null) doLists[bucket].push(n); else doLists[bucket].splice(Math.min(index, doLists[bucket].length), 0, n); lastArrived = { id: n, section: bucket }; }
    else if (prev && ['overdue', 'today', 'week'].includes(dueSection(n))) { lastArrived = { id: n, section: 'dueweek' }; }
    persistTodo('取り組む仕事の選択');
    renderShelf();
    if (bucket === 'today' || bucket === 'week') {
      const lbl = bucket === 'today' ? '今日やる' : '今週やる';
      toast(prev === bucket ? `「${issues[n].t}」はすでに「${lbl}」に入っています` : `「${issues[n].t}」を「${lbl}」に入れました`, { undo: prev !== bucket });
    } else if (prev) {
      toast(`「${issues[n].t}」を「やる」から外しました`, { undo: true });
    }
    return true;
  }

  const dueThisWeekUnplanned = () => visibleIssueIds()
    .filter(id => issues[id].status !== '完了' && !doBucketOf(id) && ['overdue', 'today', 'week'].includes(dueSection(id)))
    .sort((a, b) => dueKey(a) - dueKey(b))
    .map(Number);

  const taskHtml = (id, opts = {}) => {
    const inDo = !!opts.inDo, inFav = !!opts.inFav, inDueWeek = !!opts.inDueWeek;
    const k = issues[id], b = doBucketOf(id), fav = isFav(id);
    if (!k) return '';
    const projRow = `<div class="tproj"><i style="background:${projColor(k.proj)}"></i><span class="tproj-name" title="${esc(k.proj)}">${esc(k.proj)}</span><b class="ticket-number num">#${id}</b></div>`;
    const dueLabel = k.due === '—'
      ? '<span class="tdue none">期日なし</span>'
      : `<span class="tdue num"><em>期日</em>${esc(k.due)}${k.late ? '（超過）' : ''}</span>`;
    const badge = b ? `<span class="dotag ${b}">${b === 'today' ? '今日やる' : '今週やる'}</span>` : '';
    let actsHtml = '';
    if (inFav) {
      actsHtml = `<span class="tacts"><button type="button" class="tact" data-do-move="${id}:today" title="今日やるへ入れる">今日へ</button><button type="button" class="tact rm" data-fav-toggle="${id}" title="お気に入りから外す" aria-label="お気に入りから外す">★外す</button></span>`;
    } else if (inDueWeek) {
      actsHtml = `<span class="tacts"><button type="button" class="tstar ${fav ? 'on' : ''}" data-fav-toggle="${id}" title="${fav ? 'お気に入り解除' : 'お気に入りに追加'}" aria-label="お気に入り">${fav ? '★' : '☆'}</button><button type="button" class="tact" data-do-move="${id}:today" title="今日やるへ入れる">今日へ</button><button type="button" class="tact" data-do-move="${id}:week" title="今週やるへ入れる">今週へ</button></span>`;
    } else if (inDo) {
      actsHtml = `<span class="tacts"><button type="button" class="tstar ${fav ? 'on' : ''}" data-fav-toggle="${id}" title="${fav ? 'お気に入り解除' : 'お気に入りに追加'}" aria-label="お気に入り">${fav ? '★' : '☆'}</button><button type="button" class="tact" data-do-move="${id}:${b === 'today' ? 'week' : 'today'}" title="${b === 'today' ? '今週やるへ移す' : '今日やるへ移す'}">${b === 'today' ? '今週へ' : '今日へ'}</button><button type="button" class="tact rm" data-do-rm="${id}" title="「やる」から外す" aria-label="外す">✕</button></span>`;
    } else {
      actsHtml = `<button type="button" class="favpin ${fav ? 'on' : ''}" data-fav-toggle="${id}" title="${fav ? 'お気に入り解除' : 'お気に入りに追加'}" aria-label="お気に入り">${fav ? '★' : '☆'}</button>`;
    }
    const rows = [
      ...(b ? [['やる区分', b === 'today' ? '今日やる' : '今週やる']] : []),
      ...(fav ? [['お気に入り', '★ 常駐（長期対応）']] : []),
      ...issueRows(id, false),
    ];
    const secName = inFav ? 'fav' : inDueWeek ? 'dueweek' : inDo ? b : null;
    const arrivedCls = (lastArrived && lastArrived.id === +id && lastArrived.section === secName) ? (window.__placedDrop ? 'placed' : 'arriving') : '';
    return `<div class="task ${k.late ? 'late' : ''} ${inDo || inFav || inDueWeek ? 'in-do' : ''} ${arrivedCls}" data-issue="${id}" draggable="true" ${tip({ t: k.t, sub: `${k.proj} #${id}`, rows, flags: issueFlags(id), late: k.late })}>
      ${actsHtml}<span class="grip" aria-hidden="true">⠿</span><div class="ttl" data-lab-title>${calendarBlockBadge(id)}${esc(k.t)}</div>
      <div class="tmeta"><b class="ticket-number num">#${id}</b>${dueLabel}${badge}<span class="lab-card-meta" data-lab-detail="card-project">${esc(k.proj)}</span><span class="lab-card-meta" data-lab-detail="card-status">${esc(k.status||'')}</span>${k.parent?'<span class="lab-card-meta" data-lab-detail="card-parent">親タスクあり</span>':''}</div></div>`;
  };

  const isoToShortDue = iso => {
    if (!iso) return '—';
    const [yy, mm, dd] = iso.split('-').map(Number);
    return yy === 2026 || (yy === 2027 && mm < 6) ? `${mm}/${dd}` : `${yy}/${mm}/${dd}`;
  };
  const quickFormHtml = bucket => {
    if (!quickForm || quickForm.bucket !== bucket) return '';
    const picks = [['2026-11-17', '今日'], ['2026-11-18', '明日'], ['2026-11-20', '金曜'], ['', 'なし']];
    return `<form class="qform" id="quickTicketForm" data-bucket="${bucket}">
      <input type="text" id="qTitle" maxlength="80" value="${esc(quickForm.title || '')}" placeholder="例：〇〇社からの問合せ確認・回答" required>
      <div class="qrow"><label>期日</label><div class="qpicks">${picks.map(([v, l]) => `<button type="button" class="qpick ${quickForm.dueIso === v ? 'on' : ''}" data-qdue="${v}">${l}</button>`).join('')}</div><input type="date" id="qDue" value="${esc(quickForm.dueIso)}" aria-label="期日を指定" style="margin-left:auto;width:118px"></div>
      <div class="qrow"><label for="qProj">PJ</label><select id="qProj" style="flex:1;min-width:0">${projectOptionsByName(quickForm.proj)}</select></div>
      <div class="qfoot"><button type="button" class="qmore" id="qMore">詳しく書く…</button><span class="sp"></span><button type="button" class="btn sm" id="qCancel">キャンセル</button><button type="submit" class="btn sm solid">作成</button></div>
    </form>`;
  };

  const shelf = document.getElementById('shelf');
  const palette = `<section class="group palette"><h3>タスク外</h3>
      <div class="pal"><i style="background:var(--plan-line)"></i><span>電話・来客の対応</span></div>
      <div class="pal"><i style="background:var(--ind-line)"></i><span>課内の定例会議</span></div></section>`;
  const byDue = () => groups.map(([g, l]) => {
    const ids = openIssueIds().filter(id => dueSection(id) === g).sort((a, b) => dueKey(a) - dueKey(b));
    return `<section class="group ${g}"><h3>${l}<span class="cnt num">${ids.length}</span></h3>${ids.length ? ids.map(id => taskHtml(id, { showProj: true })).join('') : '<p class="empty">なし</p>'}</section>`;
  }).join('');
  const doCollapsed = new Set((()=>{try{return JSON.parse(localStorage.getItem('mock.cal.v22.doCollapsed')||'[]')}catch{return []}})());
  const byDo = () => {
    const matches=id=>issues[id]&&(!issueQuery||`${id} ${issues[id].t} ${issues[id].proj}`.toLowerCase().includes(issueQuery.toLowerCase()));
    const todayIds=doLists.today.filter(matches),weekIds=doLists.week.filter(matches),favIds=favList.filter(matches);
    const dueIds = dueThisWeekUnplanned();
    const doSec = (key, cls, dropAttr, title, count, rightHtml, innerHtml) => {
      const closed = doCollapsed.has(key);
      return `<section class="group ${cls} ${closed ? 'do-closed' : ''}" ${dropAttr}>
        <h3><button type="button" class="do-toggle" data-do-toggle="${key}" aria-expanded="${!closed}">${chev}<span>${title}</span></button><span class="cnt num">${count}</span>${rightHtml}</h3>
        <div class="do-body"><div class="do-inner">${innerHtml}</div></div>
      </section>`;
    };
    return [
      doSec('today', 'today do-zone', 'data-do-drop="today"', '今日やる', todayIds.length,
        `<button type="button" class="qadd ${quickForm?.bucket === 'today' ? 'open' : ''}" data-qopen="today">＋ 追加</button>`,
        `${quickFormHtml('today')}${todayIds.length ? todayIds.map(id => taskHtml(id, { inDo: true, showProj: true })).join('') : '<p class="empty">なし（ここにドロップ、または ＋ で作成）</p>'}`),
      doSec('week', 'week do-zone', 'data-do-drop="week"', '今週やる', weekIds.length,
        `<button type="button" class="qadd ${quickForm?.bucket === 'week' ? 'open' : ''}" data-qopen="week">＋ 追加</button>`,
        `${quickFormHtml('week')}${weekIds.length ? weekIds.map(id => taskHtml(id, { inDo: true, showProj: true })).join('') : '<p class="empty">なし（ここにドロップ、または ＋ で作成）</p>'}`),
      doSec('dueweek', 'dueweek', '', '今週締め切り', dueIds.length,
        `<span class="autolbl" title="今日やる・今週やるに入っていない今週期日／超過タスクを自動表示">自動</span>`,
        `${dueIds.length ? dueIds.map(id => taskHtml(id, { inDueWeek: true, showProj: true })).join('') : '<p class="empty">未振り分けの今週締め切りはありません</p>'}`),
      doSec('fav', 'fav do-zone', 'data-do-drop="fav"', '☆ お気に入り', favIds.length, '',
        `${favIds.length ? favIds.map(id => taskHtml(id, { inFav: true, showProj: true })).join('') : '<p class="empty">なし（長期対応のタスクを ☆ またはドロップで常駐）</p>'}`),
      `<p class="do-hint">見出しクリックで開閉可。「今週締め切り」は未振り分けの今週期日・超過を自動表示します。</p>`,
    ].join('');
  };
  const collapsed = new Set((()=>{try{return JSON.parse(localStorage.getItem('mock.cal.collapsed')||'[]')}catch{return []}})());
  const chev = '<svg class="chev" viewBox="0 0 10 10"><path d="M3 2 7 5 3 8" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
  const tagic = '<svg class="tagic" viewBox="0 0 16 16"><path d="M2 8.6V3a1 1 0 0 1 1-1h5.6L14 7.4 8.4 13z" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/><circle cx="5.2" cy="5.2" r="1.1" fill="currentColor"/></svg>';
  const descNames = p => [p.name, ...p.children.flatMap(descNames)];
  function projectHtml(p, depth) {
    const own = openIssueIds().filter(id => issues[id].proj === p.name);
    const all = openIssueIds().filter(id => descNames(p).includes(issues[id].proj));
    if (!all.length) return ''; // タスクのないプロジェクト（サブプロジェクトを含めて0件）は出さない
    const lateN = all.filter(id => issues[id].late).length;
    const pk = 'p:' + p.name;
    const vers = [...new Set(own.map(id => issues[id].ver))].sort((a, b) => a === null ? 1 : b === null ? -1 : verKey(a) - verKey(b));
    const versionHtml = vers.map(v => {
      const vid = own.filter(id => issues[id].ver === v).sort((a, b) => dueKey(a) - dueKey(b));
      const vk = pk + '/v:' + v, def = v ? versionDefs[v] : null;
      const rows = def ? [['ユニットの期日', def.due], ['状態', def.closed ? '終了' : '進行中'], ['自分のタスク', vid.length + '件']] : [['自分のタスク', vid.length + '件']];
      return `<div class="vgroup ${collapsed.has(vk) ? 'closed' : ''}" data-key="${vk}">
        <button type="button" class="vhead ${v ? '' : 'none'} ${def?.closed ? 'done' : ''}" aria-expanded="${!collapsed.has(vk)}" ${tip({ t: v || 'ユニットなし', sub: p.name, rows })}>
          ${chev}${tagic}<span class="nm">${v || 'ユニットなし'}</span>${def?.closed ? '<span class="pill gray mini">終了</span>' : ''}<span class="cnt num">${vid.length}</span></button>
        <div class="pbody"><div class="pinner">${vid.map(id => taskHtml(id, { showProj: false })).join('')}</div></div></div>`;
    }).join('');
    const childHtml = p.children.map(c => projectHtml(c, depth + 1)).join('');
    return `<section class="pgroup d${depth} ${collapsed.has(pk) ? 'closed' : ''}" data-key="${pk}">
      <button type="button" class="phead" aria-expanded="${!collapsed.has(pk)}" ${tip({ t: p.name, sub: depth ? 'サブプロジェクト' : '', rows: [['自分のタスク', all.length + '件（サブプロジェクトを含む）'], ['うち期日超過', lateN + '件']] })}>
        ${chev}<i style="background:${p.color}"></i><span class="nm">${p.name}</span>${lateN ? '<span class="latedot" aria-hidden="true"></span>' : ''}<span class="cnt num">${all.length}</span></button>
      <div class="pbody"><div class="pinner">${versionHtml}${childHtml}</div></div></section>`;
  }
  const byProject = () => projects.map(p => projectHtml(p, 0)).join('');
  let shelfMode = 'do';
  const colCollapsed = (()=>{try{return Object.assign({browse:false,do:false},JSON.parse(localStorage.getItem('mock.cal.v35.cols')||'{}'));}catch{return {browse:false,do:false};}})();
  // 期日・プロジェクトは「やる」の左に出しっぱなしの列で切り替える
  let browseMode = (()=>{try{const v=localStorage.getItem('mock.cal.v26.browse');return v==='proj'?'proj':'due';}catch{return 'due';}})();
  let viewer = HUB?.who?.() || '山田 太郎';
  document.addEventListener('change', e => { if (e.target.id === 'viewer') switchViewer(e.target.value); });
  // 画面を作り直さず、変わったところだけ差し替える（ドロップ時のちらつき防止）
  const morphKey = n => n.nodeType === 1 ? (n.getAttribute('data-issue') || n.getAttribute('data-key') || n.getAttribute('data-ev') || n.id || null) : null;
  function morphAttrs(a, b) {
    for (const { name } of [...a.attributes]) if (!b.hasAttribute(name)) a.removeAttribute(name);
    for (const { name, value } of [...b.attributes]) if (a.getAttribute(name) !== value) a.setAttribute(name, value);
  }
  function morphChildren(a, b) {
    const keep = n => n.nodeType === 1 && n.classList.contains('seg-thumb');
    let i = 0;
    for (const bn of [...b.childNodes]) {
      let an = a.childNodes[i];
      while (an && keep(an)) { i++; an = a.childNodes[i]; }
      const k = morphKey(bn);
      if (k && an && morphKey(an) !== k) { const found = [...a.childNodes].slice(i).find(x => morphKey(x) === k && x.nodeName === bn.nodeName); if (found) { a.insertBefore(found, an); an = found; } }
      if (an && an.nodeType === bn.nodeType && an.nodeName === bn.nodeName && (morphKey(an) || null) === (k || null)) {
        if (an.nodeType === 3 || an.nodeType === 8) { if (an.nodeValue !== bn.nodeValue) an.nodeValue = bn.nodeValue; }
        else { morphAttrs(an, bn); if (an.tagName === 'INPUT' || an.tagName === 'TEXTAREA' || an.tagName === 'SELECT') { if (an !== document.activeElement) an.replaceWith(bn); } else morphChildren(an, bn); }
      } else if (an) a.replaceChild(bn, an);
      else a.appendChild(bn);
      i++;
    }
    while (a.childNodes.length > i) { const last = a.childNodes[a.childNodes.length - 1]; if (keep(last) && a.childNodes.length - 1 >= i) { if ([...a.childNodes].slice(i).every(keep)) break; a.insertBefore(last, a.childNodes[i]); i++; continue; } a.removeChild(last); }
  }
  function morphHtml(el, html) { if (!el.firstChild) { el.innerHTML = html; return; } const t = document.createElement('template'); t.innerHTML = html; morphChildren(el, t.content); }

  let shelfPaneLayout;
  function renderShelf(focusQuick = false) {
    const prevB = shelf.querySelector('.sb-col.browse .sbc-body')?.scrollTop || 0, prevD = shelf.querySelector('.sb-col.docol .sbc-body')?.scrollTop || 0;
    const lateCount = visibleIssueIds().filter(id => issues[id].late && issues[id].status !== '完了').length;
    const doTotal = doLists.today.length + doLists.week.length;
    const browseBody = browseMode === 'due' ? byDue() : byProject();
    // ホームは本人の分だけを表示する（表示する人の切替と検索は置かない）
    const bc = shelfPaneLayout?.collapsed() ?? colCollapsed.browse, dc = colCollapsed.do;
    const paneIcon = '<svg viewBox="0 0 20 20" width="17" height="17" aria-hidden="true"><rect x="2" y="3" width="16" height="14" rx="2.5" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="3.4" y="4.4" width="5" height="11.2" rx="1" fill="currentColor" opacity=".55"/></svg>';
    const colHead = (key, title, extra='') => `<div class="sbc-head" ${key==='do'?'data-do-drop="week"':''}><button type="button" class="sp-toggle" data-col-toggle="${key}" aria-expanded="${!(key==='browse'?bc:dc)}" aria-label="${title}を${(key==='browse'?bc:dc)?'開く':'畳む'}" title="${title}を${(key==='browse'?bc:dc)?'開く':'畳む'}">${paneIcon}</button><h2>${title}</h2>${extra}</div>`.replace(/(<button[\s\S]*?<\/button>)(<h2>[\s\S]*?)<\/div>$/,'$2$1</div>');
    morphHtml(shelf, `<div class="sb-cols" style="grid-template-columns:${bc?'44px':'minmax(0,1fr)'} ${dc?'44px':'minmax(0,1fr)'}">
        <div class="sb-col browse ${bc?'collapsed':''}">${colHead('browse','未了担当タスク')}<div class="sbc-body">
          <div class="seg stabs" role="tablist" aria-label="仕事の探し方">
            <button type="button" role="tab" data-shelf="due" aria-selected="${browseMode === 'due'}" class="${browseMode === 'due' ? 'on' : ''}">期日${lateCount ? '<span class="tabdot" title="期日超過あり"></span>' : ''}</button>
            <button type="button" role="tab" data-shelf="proj" aria-selected="${browseMode === 'proj'}" class="${browseMode === 'proj' ? 'on' : ''}">プロジェクト</button>
          </div>
          <p class="sb-hint">カレンダーの週・日・時間枠へドラッグ</p>
          <div class="spanel ${browseMode}" role="tabpanel">${browseBody}</div>
        </div></div>
        <div class="sb-col docol ${dc?'collapsed':''}">${colHead('do','やる',`<span class="tabcnt num">${doTotal}</span>`)}<div class="sbc-body">
          <div class="spanel do">${byDo()}</div>${renderPalette()}
        </div></div>
      </div>`);
    shelf.querySelector('.sb-col.browse .sbc-body').scrollTop = prevB; shelf.querySelector('.sb-col.docol .sbc-body').scrollTop = prevD;
    if (shelfPaneLayout) shelfPaneLayout.render();
    else window.__setShelfWidth?.((bc?44:370)+(dc?44:370)+12);
    { const tabs = shelf.querySelector('.stabs'); if (tabs) { requestAnimationFrame(() => syncSegThumb(tabs)); if (!window.__stabsRO && typeof ResizeObserver !== 'undefined') { window.__stabsRO = new ResizeObserver(() => { const t = shelf.querySelector('.stabs'); if (t) syncSegThumb(t); }); } window.__stabsRO?.disconnect(); window.__stabsRO?.observe(tabs); } }
    syncSegThumb(shelf.querySelector('.stabs'), prevShelfTabGeom);
    prevShelfTabGeom = null;
    const arrivedEl = shelf.querySelector('.task.arriving');
    if (arrivedEl) {
      requestAnimationFrame(() => arrivedEl.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
    }
    lastArrived = null;
    if (bridgeReady && !editableViewer()) shelf.querySelectorAll('.qadd,.tact,.tstar,.favpin,[data-entry-template]').forEach(b => b.disabled = true);
    if (focusQuick) setTimeout(() => document.getElementById('qTitle')?.focus(), 20);
  }
  shelf.addEventListener('click', e => {
    const ct = e.target.closest('[data-col-toggle]');
    if (ct) {
      e.stopPropagation();
      const key = ct.dataset.colToggle;
      if (key === 'browse' && shelfPaneLayout) {
        shelfPaneLayout.toggle();
      } else {
        colCollapsed[key] = !colCollapsed[key];
        try { localStorage.setItem('mock.cal.v35.cols', JSON.stringify(colCollapsed)); } catch {}
        renderShelf();
      }
      return;
    }
    const dt = e.target.closest('[data-do-toggle]');
    if (dt) {
      e.stopPropagation();
      const k = dt.dataset.doToggle;
      if (doCollapsed.has(k)) doCollapsed.delete(k); else doCollapsed.add(k);
      localStorage.setItem('mock.cal.v22.doCollapsed', JSON.stringify([...doCollapsed]));
      const sec = dt.closest('section.group');
      if (sec) {
        const closed = doCollapsed.has(k);
        sec.classList.toggle('do-closed', closed);
        dt.setAttribute('aria-expanded', String(!closed));
      }
      return;
    }
    const qo = e.target.closest('[data-qopen]');
    if (qo) {
      doCollapsed.delete(qo.dataset.qopen);
      e.stopPropagation();
      const b = qo.dataset.qopen;
      if (quickForm && quickForm.bucket === b) { quickForm = null; renderShelf(); }
      else { quickForm = { bucket: b, dueIso: '', proj: lastQuickProj, title: '' }; renderShelf(true); }
      return;
    }
    const qp = e.target.closest('[data-qdue]');
    if (qp && quickForm) {
      quickForm.title = document.getElementById('qTitle')?.value || '';
      quickForm.proj = document.getElementById('qProj')?.value || quickForm.proj;
      quickForm.dueIso = qp.dataset.qdue;
      renderShelf(true);
      return;
    }
    if (e.target.id === 'qCancel') { quickForm = null; renderShelf(); return; }
    if (e.target.id === 'qMore') { openNewTicketModal({ title: document.getElementById('qTitle')?.value?.trim() || '', proj: document.getElementById('qProj')?.value || lastQuickProj, dueIso: document.getElementById('qDue')?.value || '', bucket: quickForm?.bucket || '' }); return; }
    const fv = e.target.closest('[data-fav-toggle]');
    if (fv) {
      e.stopPropagation();
      const id = fv.dataset.favToggle;
      const inFavSec = !!fv.closest('section.group.fav');
      if (inFavSec && isFav(id)) {
        animateCardLeave(fv.closest('.task'), 'out', () => toggleFav(id));
      } else {
        toggleFav(id);
      }
      return;
    }
    const mv = e.target.closest('[data-do-move]');
    if (mv) {
      e.stopPropagation();
      const [id, b] = mv.dataset.doMove.split(':');
      const cardEl = mv.closest('.task');
      const secEl = mv.closest('section.group');
      const fromFav = secEl?.classList.contains('fav');
      if (fromFav) {
        // お気に入りから「今日へ」はお気に入りから消さず、今日やる側に出現させる
        setDoBucket(id, b);
      } else {
        const order = { today: 0, week: 1, dueweek: 2, fav: 3 };
        const fromKey = secEl?.classList.contains('today') ? 'today' : secEl?.classList.contains('week') ? 'week' : secEl?.classList.contains('dueweek') ? 'dueweek' : 'week';
        const dir = order[b] < order[fromKey] ? 'up' : 'down';
        animateCardLeave(cardEl, dir, () => setDoBucket(id, b));
      }
      return;
    }
    const rm = e.target.closest('[data-do-rm]');
    if (rm) {
      e.stopPropagation();
      const id = rm.dataset.doRm;
      const willReturnDue = ['overdue', 'today', 'week'].includes(dueSection(id));
      animateCardLeave(rm.closest('.task'), willReturnDue ? 'down' : 'out', () => setDoBucket(id, null));
      return;
    }
    const t = e.target.closest('[data-shelf]');
    if (t) {
      const curOn = shelf.querySelector('.stabs > button.on');
      if (curOn && curOn !== t) prevShelfTabGeom = { left: curOn.offsetLeft, width: curOn.offsetWidth };
      browseMode = t.dataset.shelf === 'proj' ? 'proj' : 'due'; try{localStorage.setItem('mock.cal.v26.browse', browseMode);}catch{} renderShelf(); return;
    }
    const h = e.target.closest('.phead, .vhead');
    if (h) { const g = h.parentElement, k = g.dataset.key; g.classList.toggle('closed');
      const open = !g.classList.contains('closed'); h.setAttribute('aria-expanded', open);
      open ? collapsed.delete(k) : collapsed.add(k); localStorage.setItem('mock.cal.collapsed', JSON.stringify([...collapsed])); }
  });
  shelf.addEventListener('change', e => {
    if (!quickForm) return;
    if (e.target.id === 'qDue') { quickForm.dueIso = e.target.value; shelf.querySelectorAll('.qpick').forEach(b => b.classList.toggle('on', b.dataset.qdue === e.target.value)); }
    if (e.target.id === 'qProj') { quickForm.proj = e.target.value; }
  });
  shelf.addEventListener('keydown', e => {
    if (e.key === 'Escape' && quickForm) { quickForm = null; renderShelf(); }
  });
  shelf.addEventListener('submit', e => {
    if (e.target.id !== 'quickTicketForm') return;
    e.preventDefault();
    if (!editableViewer()) return;
    const title=(document.getElementById('qTitle')?.value||'').trim();
    if(!title) return toast('題名を入力してください');
    const dueIso=document.getElementById('qDue')?.value||'';
    const proj=document.getElementById('qProj')?.value||lastQuickProj;
    const bucket=quickForm.bucket;
    const row=createHubIssue({subject:title,p:projectId(proj),d:dueIso||null,who:activeUser(),requester:HUB?.who?.()||activeUser(),status:'新規',done:0,est:null});
    if(!row) return;
    lastQuickProj=proj; doLists[bucket].unshift(+row.id); quickForm=null;
    persistTodo('クイック起票と仕事の選択'); renderShelf();
    toast(`#${row.id}「${title}」を作成して「${bucket==='today'?'今日やる':'今週やる'}」に追加しました。${dueIso?'':'期日は未設定です。'}`);
  });


  // ---- カレンダー ----
  // ---- カレンダー ----
  // v9：予定・実績の1件ずつに「カテゴリ（Redmine の作業分類）」と「タイトル」を付けられる。
  //     枠にはタイトルを出し、タスクの題名は小さく添える（利用者 2026-11-20 決定）。タイトルは公開。
  const CATS = ['資料作成', '打合せ・会議', '調整・連絡', '事務手続き', '現地確認', '電話・来客対応'];
  const days = [
    { d: 16, w: '月' }, { d: 17, w: '火', today: true }, { d: 18, w: '水', future: true },
    { d: 19, w: '木', future: true, away: [780, 900] }, { d: 20, w: '金', future: true }, { d: 21, w: '土', off: true }, { d: 22, w: '日', off: true },
  ];
  const plans = {
    16: [{ s: 540, e: 660, id: 1212, cat: '調整・連絡', t: '原稿の修正版を広報課へ送付', linked: 1.5 }, { s: 600, e: 690, id: 1214, cat: '資料作成', t: '掲示板のQ&Aを追記', linked: 0, stack: 1 }],
    17: [{ s: 780, e: 810, id: 1227, cat: '調整・連絡', t: '別館の会議室の予約', linked: 0 }],
    18: [{ s: 570, e: 840, id: 1003, cat: '資料作成', t: 'ヒアリング資料（電気代の削減効果）', linked: 0 }],
    19: [{ s: 600, e: 660, t: '工程会議（B建設・C設計）', outlook: true }],
    20: [{ s: 540, e: 600, cat: '事務手続き', t: '課の予算の執行状況の確認' }],
  };
  const acts = {
    16: [{ s: 540, e: 630, id: 1212, cat: '調整・連絡', t: '広報課の修正依頼への対応' }],
    17: [{ s: 540, e: 600, cat: '打合せ・会議', t: '課内の定例会議', ind: true }, { s: 600, e: 630, id: 1214, cat: '電話・来客対応', t: '電話の転送についての質問に回答' }],
  };
  const y = m => (m - START) * PPM;
  const NOW = ACTIVITY_DEMO_NOW;
  const sumH = (list = []) => list.reduce((a, f) => a + (f.e - f.s) / 60, 0);
  const dayPlan = d => sumH(plans[d.d])+v59Unscheduled('day',d.date,'plan').reduce((n,f)=>n+(+f.duration||0),0);
  const dayAct = d => sumH(acts[d.d])+v59Unscheduled('day',d.date,'act').reduce((n,f)=>n+(+f.duration||0),0);
  const dayName = dd => dateLabel(dateForDay(dd));
  // 枠に出す文字：タイトルがあればタイトル、無ければタスクの題名（今までどおり）
  const boxTitle = f => !canReadEntry(f) ? '詳細の閲覧権限なし' : splitWorkComment(f.t).title || (f.id ? issues[f.id]?.t || `#${f.id}` : '（タイトルなし）');
  const issueLine = f => f.id && canReadEntry(f) ? `#${f.id} ${issues[f.id]?.t || ''}` : '';

  function announceCalendarIssue(f = {}, kind = f.kind || null) {
    const readable = canReadEntry(f), project = f.p ?? issues[f.id]?.p ?? null;
    document.dispatchEvent(new CustomEvent('ngCalendarIssueSelected', {detail:{
      id:readable && f.id ? Number(f.id) : null,
      projectId:project == null || project === '' ? null : projectId(project),
      entryUid:f.uid || f.edit?.uid || null, kind
    }}));
  }

  function planCopyState(f, dd) {
    const date = f.date || dateForDay(dd);
    if (!editableViewer()) return {blocked:true, label:'他の職員の予定は実績へコピーできません'};
    if (!canReadEntry(f)) return {blocked:true, label:'この予定を実績へコピーする権限がありません'};
    if (f.logged) return {blocked:false, registered:true, label:f.outlook?'別レコードの実績を開く':'コピー済みの実績を開く'};
    if (date > FIXED_TODAY) return {blocked:true, label:'未来の日の予定は実績へコピーできません'};
    if (date === FIXED_TODAY && +f.e > NOW) return {blocked:true, label:'終了時刻を過ぎると同じ時間で実績へコピーできます'};
    if(HOME_TIMELINE)return {blocked:false,label:f.outlook?'別レコードで実績化':'実績へ昇格'};
    return {blocked:false, label:`${fm(f.s)}–${fm(f.e)}の実績入力を開く（保存で確定）`};
  }

  function frameTip(f, kind) {
    const k = f.id ? issues[f.id] : null;
    if (!canReadEntry(f)) return {t:'詳細の閲覧権限なし',sub:projectName(f.p),rows:[['時刻',`${fm(f.s)}–${fm(f.e)}`],['工数',fh((f.e-f.s)/60)]],flags:[]};
    const kindLabel = f.outlook ? 'Outlook予定（参照専用）' : f.ind ? '実績（定常活動）' : kind === 'act' ? '実績（確定）' : '自分の作業予定';
    const rows = [['時刻', `${fm(f.s)}–${fm(f.e)}（${fh((f.e - f.s) / 60)}）`], ['種類', kindLabel]];
    if (f.cat) rows.push(['カテゴリ', f.cat]);
    if (f.scopeType==='group') rows.push(['帰属', f.scopeId]);
    if (splitWorkComment(f.t).body) rows.push(['内容', '対応メモあり・開いて確認']);
    if (!f.outlook) rows.push(['タスク', k ? `#${f.id} ${k.t}` : 'なし（タスク外）']);
    if (kind === 'plan' && f.linked != null) rows.push(['紐づく実績', h1(f.linked)]);
    if (k) rows.push(...issueRows(f.id));
    return { t: boxTitle(f), sub: k ? k.proj : f.p != null ? projectName(f.p) : f.outlook ? 'Outlook' : '登録先未指定', rows, flags: k ? issueFlags(f.id) : [], late: k?.late };
  }
  function ev(f, kind, dd, i, slot=null) {
    const k = f.id && canReadEntry(f) ? issues[f.id] : null, title = boxTitle(f), sub = f.t && k && canReadEntry(f) ? issueLine(f) : '';
    const top = y(f.s), rawH = (f.e - f.s) * PPM, tiny = rawH <= 15, h = tiny ? Math.max(12, rawH - 1) : rawH - 2;
    const compact = !tiny && h < 22, showSub = sub && h >= 34;
    const lines = Math.max(1, Math.floor((h - 6 - (showSub ? 12 : 0)) / 13));
    const copyState = kind === 'plan' ? planCopyState(f, dd) : null;
    const copy = copyState ? `<button type="button" class="plan-copy${copyState.registered?' registered':''}" data-copy-plan="${esc(f.uid||'')}" title="${esc(copyState.label)}" aria-label="${esc(copyState.label)}${canReadEntry(f)?'：'+esc(title):''}" ${copyState.blocked?'disabled':''}>${HOME_TIMELINE?(copyState.registered?'登録済みの実績':f.outlook?'別レコードで実績化':'✓ 実績へ昇格'):'＞'}</button>` : '';
    const cls = ['ev', kind === 'act' ? (f.ind ? 'ind' : 'act') : 'plan-with-copy', f.outlook ? 'outlook' : '', f.logged ? 'done-logged' : '', f.uid && f.uid === highlightedRoutine ? 'routine-highlight' : '', tiny ? 'tiny' : compact ? 'compact' : '', f.stack ? 'stack' : '', k?.late ? 'late' : '', !f.id && !f.outlook && !f.ind ? 'noissue' : ''].join(' ');
    const laneStyle = slot
      ? 'left:calc(' + (slot.lane * 100 / slot.width) + '% + 2px);right:calc(' +
        ((slot.width - slot.lane - 1) * 100 / slot.width) + '% + 2px);'
      : f.stack && lab.overlap !== 'stack' ? 'left:42%;' : '';
    const category = f.outlook ? 'outlook' : kind;
    return `<div class="${cls}" data-timeline-entry="${category}" data-ev="${kind}:${dd}:${i}" data-issue="${canReadEntry(f)?esc(f.id||''):''}" data-lab-state="${({完了:'done',承認待ち:'pending',差し戻し:'returned'})[k?.status]||''}" data-entry-uid="${esc(f.uid||'')}" data-entry-date="${esc(f.date||dateForDay(dd))}" data-project="${esc(f.p??k?.p??'')}" style="top:${top + (tiny ? 0.5 : 1)}px;height:${h}px;--lines:${lines};${laneStyle}" ${tip(frameTip(f, kind))}>
      <span class="tt" data-lab-title>${k?calendarBlockBadge(f.id):''}${esc(title)}</span><span class="lab-card-meta" data-lab-detail="card-time">${fm(f.s)}–${fm(f.e)}</span>${k?.status?`<span class="lab-card-meta" data-lab-detail="card-status">${k.status}</span>`:''}${k?.proj?`<span class="lab-card-meta" data-lab-detail="card-project">${esc(k.proj)}</span>`:''}${showSub ? `<span class="iss">${esc(sub)}</span>` : ''}${f.outlook || !editableViewer() || !canReadEntry(f) ? '' : '<span class="rs" aria-hidden="true"></span>'}${copy}</div>`;
  }
  const grid = '<div class="grid-lines"></div>';
  const calwrap = document.querySelector('.calwrap');
  let calInited = false;
  function v59Unscheduled(g,date,kind){return (HUB?.state?.entries||[]).filter(f=>f.user===activeUser()&&f.granularity===g&&f.date===date&&(!kind||f.kind===kind));}
  function v59Card(entry) {
    return renderPlanningCard({
      id:entry.uid, title:boxTitle(entry), hours:entry.duration,
      blockReason:canReadEntry(entry)?calendarBlockReason(entry.id):'',
      actual:entry.kind === 'act', editable:editableViewer(),
      project:canReadEntry(entry)?activityScopeLabel(entry):'', status:canReadEntry(entry)?issues[entry.id]?.status:''
    }, esc);
  }
  function v59Day(d){return `<div class="v59-day"><div data-v59-drop="day" data-date="${d.date}" data-kind="plan" title="この日のどこかで作業する予定">${v59Unscheduled('day',d.date,onlyActual()?'act':'plan').map(v59Card).join('')}</div></div>`;}
  function v59Rail(){return '<div class="v59-day v59-rail">今日やる</div>';}
  function syncPlanningHeights() {
    measurePlanningHeaders(document.getElementById('cal'), document.getElementById('v59-week'), calwrap);
  }
  function v59AfterRender() {
    const week = document.getElementById('v59-week');
    if (!week) return;
    week.dataset.date = currentWeekStart;
    const cards = v59Unscheduled('week', currentWeekStart, 'plan').map(v59Card).join('');
    week.innerHTML = `<div class="v59-week-items">${cards || '<span class="v59-empty">今週のどこかで行う予定をドロップ</span>'}</div>`;
    syncPlanningHeights();
  }
  function v59Gran(){const g=document.getElementById('eGran')?.value;dlg.querySelector('.v59-time .erow')?.classList.toggle('v59-hide',g!=='time');dlg.querySelector('.v59-duration')?.classList.toggle('v59-hide',g==='time');if(g==='week'&&entry?.kind==='act'){document.getElementById('eGran').value='day';} }
  function v59Qty(){const el=document.getElementById('eQtyWrap');if(el)el.hidden=!/受付|確認|点検|照合|対応|処理|発行|審査|登録|入力チェック/.test(document.getElementById('eC')?.selectedOptions[0]?.textContent||'');}
  function v59Pref(){
    const st=HUB.state;st.v59??={};st.v59.personal??={};
    const pref=st.v59.personal[activeUser()]??={};
    pref.defaults??={};
    pref.layout??={left:290,right:270,swap:false,leftHide:false,rightHide:false};
    return pref;
  }
  function activityReorderTarget(source, hit, y) {
    if (!source?.isConnected) return null;
    const card = hit?.closest('.v59-pal-card');
    if (!card || card === source || card.parentElement !== source.parentElement) return null;
    const list = source.parentElement.dataset.v59List;
    if (list !== 'personal') return null;
    const rect = card.getBoundingClientRect();
    return {card, list, after: y >= rect.top + rect.height / 2};
  }
  function clearActivityReorder() {
    document.querySelector('.v59-reorder-before, .v59-reorder-after')
      ?.classList.remove('v59-reorder-before', 'v59-reorder-after');
  }
  function moveActivityCategory(source, {card, list, after}) {
    HUB.activity.moveFavorite(source.dataset.v59Cat,card.dataset.v59Cat,after);
    if (after) card.after(source);
    else card.before(source);
  }

  function v59Default(key){
    const card=HUB.activity.available().find(item=>item.key===key);
    if(!card)return null;
    const preferences=v59Pref().defaults;
    const defaults=preferences[key] || preferences[card.cat] || {};
    return {...card,id:null,t:defaults.title||card.cat,p:card.scopeType==='project'?+card.scopeId:defaultProject(),minutes:defaults.minutes||30,quantity:defaults.quantity??null};
  }
  const activityAttribution = entry => ({scopeType:entry.scopeType,scopeId:entry.scopeId,activityId:entry.activityId});
  const activityScopeLabel = entry => entry.scopeType==='group' ? entry.scopeId : projectName(entry.p);
  function timelineDropKind(target, item){
    return HOME_TIMELINE&&target.classList.contains('track')
      ? (item.instantRoutine || item.kind === 'act' ? 'act' : 'plan')
      : target.dataset.kind || 'plan';
  }

  function placementMinutes(item){
    const duration=item.minutes || item.duration*60 || item.e-item.s || 60;
    return Math.max(STEP,Math.round(duration/STEP)*STEP);
  }

  function v59Place(obj, granularity, date, kind='plan', start=null){
    if(!HUB||!editableViewer())return false;
    const routine=!!obj.instantRoutine;
    if(routine&&granularity!=='time')return toast('時間軸へドロップしてください');
    if(onlyActual()&&kind==='plan')return toast('作業予定は「1列統合」で配置できます');
    if(!routine&&kind==='act'&&(granularity==='week'||date>FIXED_TODAY))return toast('実績は今日以前の日付に登録してください');
    const user=activeUser();
    const old=obj.uid?HUB.state.entries.find(entry=>entry.uid===obj.uid&&entry.user===user):null;
    if(old?.outlook)return toast('Outlook予定は移動できません');
    const mins=placementMinutes(obj);
    let end=start==null?null:Math.min(END,start+mins);
    if(kind==='act'&&granularity==='time'&&date===FIXED_TODAY&&!routine){
      end=Math.min(end,Math.floor(NOW/STEP)*STEP);
      if(end<=start)return toast('実績は現在時刻より前に登録してください');
    }
    const isMove=!!old&&old.kind===kind;
    const item={...(old||{}),...activityAttribution(obj),uid:isMove?old.uid:uid(),kind,
      date:granularity==='week'?weekOf(date):date,user,p:obj.p||defaultProject(),id:obj.id||null,
      cat:obj.cat||CATS[0],t:obj.t||'',granularity,s:granularity==='time'?start:null,e:granularity==='time'?end:null};
    if(granularity!=='time')item.duration=mins/60;
    else delete item.duration;
    if(obj.quantity!=null&&kind==='act'){item.quantity=obj.quantity;item.unit='件';}
    else if(kind==='plan'){delete item.quantity;delete item.unit;}
    if(old&&old.kind!==kind){
      item.sourceUid=old.uid;
      const prior=HUB.state.entries.find(entry=>entry.sourceUid===old.uid&&entry.kind==='act'&&entry.user===user);
      if(prior)return openEntryByUid(prior.uid);
    }
    if(routine){item.calendarRoutine=true;item.ind=true;}
    const all=HUB.state.entries.filter(entry=>entry.user===user&&(!isMove||entry.uid!==old.uid));
    const label=routine?'定常活動を登録':'カレンダーに工数を配置';
    pushUndo(label,false);
    if(!HUB.setEntries(user,[...all,item],label)){undoStack.pop();return false;}
    if(routine)highlightedRoutine=item.uid;
    receiveHub();
    toast(routine ? `${date.slice(5).replace('-','/')} ${fm(start)}–${fm(end)} に定常活動を登録しました`
      : '工数を'+(isMove?'移動':'登録')+'しました',{undo:true});
    return true;
  }

  function addRoutineActivity(key){
    if(!editableViewer())return false;
    const item=v59Default(key);
    if(!item)return false;
    const slot=calendarRoutineTime(currentEntries(),{date:selectedDayISO,today:FIXED_TODAY,now:NOW,
      minutes:placementMinutes(item),step:STEP});
    if(!slot)return toast('選択した日には定常活動を配置できる空き時間がありません');
    const saved=v59Place({...item,instantRoutine:true},'time',selectedDayISO,'act',slot.start);
    if(saved){
      const card=cal.querySelector('.routine-highlight');
      if(card){
        const bounds=calwrap.getBoundingClientRect(), target=card.getBoundingClientRect();
        const headerBottom=card.closest('.col').querySelector('.lanes').getBoundingClientRect().bottom;
        if(target.top<headerBottom||target.bottom>bounds.bottom)calwrap.scrollTop+=target.top-(headerBottom+bounds.bottom)/2;
        if(target.left<bounds.left||target.right>bounds.right)calwrap.scrollLeft+=target.left-(bounds.left+bounds.right)/2;
      }
    }
    return saved;
  }

  // Direct touch path for external cards. No synthetic HTML drag events or DataTransfer.
  function v71TouchInstall(){
    if(window.__v71TouchInstalled)return;window.__v71TouchInstalled=true;
    let active=null,suppressUntil=0;
    function sourceAt(el){
      if(el.closest('input,select,textarea,button:not([data-v59-entry]),[data-copy-plan]'))return null;
      return el.closest('.v59-pal-card,[data-v59-entry],#shelf .task[data-issue]');
    }
    function point(e,id){return Array.from(e.changedTouches||[]).find(t=>t.identifier===id);}
    function cleanup(){stopDragScroll();clearActivityReorder();document.querySelectorAll('.v59-drop-on').forEach(n=>n.classList.remove('v59-drop-on'));clearGhost();active?.float?.remove();active=null;}
    function hit(t){return document.elementFromPoint(t.clientX,t.clientY)?.closest('[data-v59-drop],.track[data-kind]')||trackAtPoint(t.clientX,t.clientY);}
    function slot(t, element, item) {
      const kind = timelineDropKind(element,item);
      const day = +element.dataset.day;
      const date = element.dataset.date || dateForDay(day);
      const g = element.dataset.v59Drop || 'time';
      if (g !== 'time') return {kind,date,g,start:null,end:null};
      const time = planningDropTime({
        y:t.clientY, top:element.getBoundingClientRect().top,
        minutes:placementMinutes(item),
        start:START, end:maxEndFor(kind, day,item.instantRoutine), step:STEP, pixelsPerMinute:PPM, snap:snapFloor
      });
      return {kind,date,g,...time};
    }
    document.addEventListener('touchstart',e=>{
      if(active||e.touches.length!==1||!editableViewer()||document.documentElement.dataset.labInput==='mouse')return;
      const el=sourceAt(e.target);if(!el)return;
      const t=e.changedTouches[0];let obj;
      if(el.dataset.v59Cat){
        const item=v59Default(el.dataset.v59Cat);
        if(item)obj={...item,instantRoutine:el.hasAttribute('data-calendar-routine')};
      }
      else if(el.dataset.v59Entry)obj=HUB.state.entries.find(f=>f.uid===el.dataset.v59Entry);
      else {const id=+el.dataset.issue,r=issues[id];if(r)obj={id,p:r.p,t:r.t,cat:CATS[0],minutes:60};}
      if(!obj)return;
      active={id:t.identifier,x:t.clientX,y:t.clientY,obj,category:el.dataset.v59Cat?el:null,at:performance.now(),started:false,float:null};
      e.preventDefault(); // Prevent Safari native drag recognizer from taking over.
    },{capture:true,passive:false});
    document.addEventListener('touchmove',e=>{
      if(!active)return;const t=point(e,active.id);if(!t)return;e.preventDefault();
      if(!active.started&&(Math.hypot(t.clientX-active.x,t.clientY-active.y)<(lab['touch-threshold']??6)||performance.now()-active.at<(lab['touch-hold']??0)))return;
      active.started=true;
      updateDragScroll(t.clientY);
      const el=hit(t);
      const reorder=activityReorderTarget(active.category,document.elementFromPoint(t.clientX,t.clientY),t.clientY);
      clearActivityReorder();
      if(reorder)reorder.card.classList.add(reorder.after?'v59-reorder-after':'v59-reorder-before');
      document.querySelectorAll('.v59-drop-on').forEach(n=>n.classList.remove('v59-drop-on'));clearGhost();
      if(el){el.classList.add('v59-drop-on');const p=slot(t,el,active.obj);
        if(p.g==='time'&&p.end>p.start){const g=renderGhost(el,p.kind,p.start,p.end,false);if(g){g.classList.add('v68-aligned');const card=document.createElement('div');card.className='v68-drag-card';card.textContent=active.obj.t||active.obj.cat||'工数';g.appendChild(card);}}
      }
      if(!active.float){const d=document.createElement('div');d.className='v71-touch-float';d.textContent=active.obj.t||active.obj.cat||'工数';document.body.appendChild(d);active.float=d;}
      active.float.style.display=el||lab.ghost==='off'?'none':'block';
      const localPosition=localPoint(t.clientX,t.clientY);
      active.float.style.left=(localPosition.x+(lab['ghost-offset']??0))+'px';
      active.float.style.top=localPosition.y+'px';
    },{capture:true,passive:false});
    document.addEventListener('touchend',e=>{
      if(!active)return;const t=point(e,active.id);if(!t)return;e.preventDefault();
      const a=active,el=a.started?hit(t):null;const p=el?slot(t,el,a.obj):null;
      const reorder=a.started?activityReorderTarget(a.category,document.elementFromPoint(t.clientX,t.clientY),t.clientY):null;
      cleanup();
      if(a.started){
        suppressUntil=Date.now()+500;
        if(reorder)moveActivityCategory(a.category,reorder);
        else if(p)v59Place(a.obj,p.g,p.date,p.kind,p.start);else if(lab['drop-feedback']==='notice')toast('配置をキャンセルしました');
      }
      else {const source=document.elementFromPoint(t.clientX,t.clientY);source?.click();}
    },{capture:true,passive:false});
    document.addEventListener('touchcancel',()=>{
      if(!active) return;
      if(active.started&&lab['drop-feedback']==='notice')toast('配置をキャンセルしました');
      cleanup();
    },{capture:true});
    document.addEventListener('click',e=>{if(Date.now()<suppressUntil){e.preventDefault();e.stopImmediatePropagation();}},true);
  }
  function v59Mount(){
    if(!HUB||!HOME_TIMELINE||document.getElementById('v59-palette'))return;
    const main=document.querySelector('#modernView>main'), left=main.querySelector('.shelfpane');
    if(!left)return;
    const old=main.querySelector('.ng-inbox-host');
    if(old)old.hidden=true;
    const panel=document.createElement('aside');
    panel.id='v59-palette';
    panel.className='v59-panel';
    panel.setAttribute('aria-label','日常活動パレット');
    const paletteContent=document.createElement('div');
    paletteContent.className='routine-palette-content';
    const taskPane=document.createElement('details');
    taskPane.className='routine-task-list';
    const taskTitle=document.createElement('summary');
    taskPane.append(taskTitle,left);
    panel.append(paletteContent,taskPane);
    main.append(panel);
    main.classList.add('v59-main','home-calendar-main');
    function layout(){
      const count=visibleIssueIds().filter(id=>issues[id].status!=='完了').length;
      taskTitle.textContent='未了タスクからドロップ ('+count+'件)';
    }
    shelfPaneLayout={collapsed:()=>false,render:layout,toggle:()=>{taskPane.open=!taskPane.open;}};

  let query='',filter='all',ctx=null,drag=null,dragCategory=null;
  const v68DragPixel=document.createElement('canvas');v68DragPixel.width=v68DragPixel.height=1;v68DragPixel.style.cssText='position:fixed;left:0;top:0;pointer-events:none';document.body.appendChild(v68DragPixel);
  function v68HideNative(e){try{e.dataTransfer.setDragImage(v68DragPixel,0,0);}catch(_){} }
  function v68Preview(track,kind,start,end,obj){const g=renderGhost(track,kind,start,end,false);if(!g)return;g.classList.add('v68-aligned');const card=document.createElement('div');card.className='v68-drag-card';card.textContent=obj.t||obj.cat||'工数';g.appendChild(card);return g;}
  function card(item,routine=false){
    const favorite=HUB.activity.favorites().includes(item.key);
    return `<div class="v59-pal-card" draggable="true" data-v59-cat="${esc(item.key)}" ${routine?'data-calendar-routine':''} tabindex="0">
      <span class="v59-grip">⠿</span><span class="v59-pal-title">${esc(item.cat)}<small>${esc(item.scope)} · ${v59Default(item.key).minutes}分</small></span>
      ${routine?`<button type="button" data-routine-add="${esc(item.key)}" aria-label="${esc(item.cat)}を即実績に登録" ${editableViewer()?'':'disabled'}>＋</button>`:
      `<button type="button" data-v59-star="${esc(item.key)}" aria-pressed="${favorite}" title="個人のお気に入り">${favorite?'★':'☆'}</button>`}</div>`;
  }
  function palette(){
    const all=HUB.activity.available();
    const opened=new Set([...paletteContent.querySelectorAll('details[open]')].map(node=>node.dataset.v59List));
    const matches=item=>item.cat.includes(query)||item.scope.includes(query);
    const visible=all.filter(item=>matches(item)&&(filter==='all'||(filter==='group'?item.scopeType==='group':item.scopeType==='project'&&item.scopeId===String(filter))));
    const favorites=HUB.activity.favorites().map(key=>all.find(item=>item.key===key)).filter(Boolean);
    const favoritesInScope=favorites.filter(matches);
    const departments=visible.filter(item=>item.scopeType==='group'), projects=visible.filter(item=>item.scopeType==='project');
    const routine=[...new Map([...favorites,...all.filter(item=>item.scopeType==='group')].map(item=>[item.key,item])).values()].slice(0,5);
    paletteContent.innerHTML=`<section><h2>★ 日常活動（常設）</h2>
      ${routine.map(item=>card(item,true)).join('')||'<p class="v59-empty">利用できる活動カテゴリがありません。</p>'}</section>
      <details data-v59-list="categories" ${opened.has('categories')||query?'open':''}><summary>活動カテゴリとお気に入り</summary>
      <div class="v59-pal-controls"><input id="v59-search" placeholder="活動カテゴリを検索" value="${esc(query)}">
      <select id="v59-scope"><option value="all">利用可能なカテゴリ</option><option value="group" ${filter==='group'?'selected':''}>所属グループ</option>${allProjects().filter(p=>canReadProject(p.id)).map(p=>`<option value="${p.id}" ${String(filter)===String(p.id)?'selected':''}>${esc(p.name)}</option>`).join('')}</select></div>
      <div class="v59-pal-scroll">
      <details data-v59-list="personal" ${opened.has('personal')||query?'open':''}><summary>個人のお気に入り</summary>${favoritesInScope.map(item=>card(item)).join('')||'<p class="v59-empty">利用可能なカテゴリの星で追加できます</p>'}</details>
      <details data-v59-list="group" ${opened.has('group')||query?'open':''}><summary>所属グループのカテゴリ</summary>${departments.map(item=>card(item)).join('')}</details>
      <details data-v59-list="projects" ${opened.has('projects')||query?'open':''}><summary>プロジェクトのカテゴリ</summary>${projects.map(item=>card(item)).join('')}</details>
      </div></details>`;
  }
  function defaults(key){
    const d=v59Default(key);if(!d)return;
    const mask=document.createElement('div');mask.className='v59-mask';
    mask.innerHTML=`<section class="v59-default"><h2>既定値の設定 <button data-cancel>×</button></h2><p>${esc(d.cat)} · ${esc(d.scope)}</p>
      <label>タイトル<input id="v59-def-t" value="${esc(d.t)}"></label><label>既定工数（分）<input id="v59-def-m" type="number" min="15" step="15" value="${d.minutes}"></label>
      <label>処理件数（任意）<input id="v59-def-q" type="number" min="0" value="${d.quantity??''}"></label><footer><button data-cancel>キャンセル</button><button data-save>保存</button></footer></section>`;
    document.body.append(mask);
    mask.onclick=e=>{
      if(e.target===mask||e.target.closest('[data-cancel]'))mask.remove();
      if(!e.target.closest('[data-save]'))return;
      const minutes=+mask.querySelector('#v59-def-m').value, quantity=mask.querySelector('#v59-def-q').value;
      if(minutes<15||minutes%15)return;
      v59Pref().defaults[key]={title:mask.querySelector('#v59-def-t').value||d.cat,minutes,quantity:quantity===''?null:+quantity};
      HUB.save();mask.remove();palette();
    };
  }
  panel.addEventListener('input',e=>{
    if(e.target.id!=='v59-search')return;
    query=e.target.value;const pos=e.target.selectionStart;palette();
    const field=panel.querySelector('#v59-search');field.focus();field.setSelectionRange(pos,pos);
  });
  panel.addEventListener('change',e=>{if(e.target.id==='v59-scope'){filter=e.target.value;palette();}});
  panel.addEventListener('click',e=>{
    const add=e.target.closest('[data-routine-add]');
    if(add)return addRoutineActivity(add.dataset.routineAdd);
    const star=e.target.closest('[data-v59-star]');
    if(star){HUB.activity.toggleFavorite(star.dataset.v59Star);palette();}
  });
  panel.addEventListener('dblclick',e=>{
    const item=e.target.closest('[data-v59-cat]');if(item&&!e.target.closest('button'))defaults(item.dataset.v59Cat);
  });
  function closeContext(){ctx?.remove();ctx=null;}
  document.addEventListener('click',closeContext);
  document.addEventListener('keydown',e=>{if(e.key==='Escape')closeContext();});
  panel.addEventListener('contextmenu',e=>{
    const item=e.target.closest('[data-v59-cat]');if(!item)return;
    e.preventDefault();closeContext();
    const key=item.dataset.v59Cat;
    ctx=document.createElement('div');ctx.className='v59-menu';
    const point=localPoint(e.clientX,e.clientY);
    ctx.style.left=Math.min(point.x,window.innerWidth-220)+'px';ctx.style.top=Math.min(point.y,window.innerHeight-160)+'px';
    ctx.innerHTML='<button data-action="now">直前の実績を登録</button><button data-action="defaults">既定値を設定</button><button data-action="fav">お気に入りを切替</button>';
    document.body.append(ctx);
    ctx.onclick=event=>{
      const action=event.target.dataset.action;
      if(action==='now'){
        const d=v59Default(key),end=Math.floor(NOW/STEP)*STEP;
        if(d)v59Place(d,'time',FIXED_TODAY,'act',Math.max(0,end-d.minutes));
      }
      if(action==='defaults')defaults(key);
      if(action==='fav'){HUB.activity.toggleFavorite(key);palette();}
      closeContext();
    };
  });
  // Capture custom sources before legacy drag code. Ticket sources retain the original time-grid behavior.
  document.addEventListener('dragstart',e=>{
    const category=e.target.closest('[data-v59-cat]'),chip=e.target.closest('[data-v59-entry]');
    if(!category&&!chip)return;
    if(!editableViewer()){e.preventDefault();return;}
    dragCategory=category;
    const item=category?v59Default(category.dataset.v59Cat):null;
    drag=category?(item&&{...item,instantRoutine:category.hasAttribute('data-calendar-routine')}):HUB.state.entries.find(f=>f.uid===chip.dataset.v59Entry);
    if(!drag)return;
    v68HideNative(e);
    e.dataTransfer.setData('application/x-v59',JSON.stringify(drag));
    e.dataTransfer.effectAllowed='all';
  },true);
  function target(e){return e.target.closest('[data-v59-drop]')||e.target.closest('.track[data-kind]')||trackAtPoint(e.clientX,e.clientY);}
  function issueDrop(event,target){
    const issue=dragId!=null?issues[dragId]:null;
    if(!issue||(!target.dataset.v59Drop&&event.target.closest('.ev[data-timeline-entry="plan"]')))return null;
    return {id:dragId,p:issue.p,cat:CATS[0],t:issue.t,minutes:60};
  }
  function clear(){document.querySelectorAll('.v59-drop-on').forEach(n=>n.classList.remove('v59-drop-on'));}
  document.addEventListener('dragover',e=>{
    clearActivityReorder();
    const reorder=activityReorderTarget(dragCategory,e.target,e.clientY);
    if(reorder){
      clear();clearGhost();
      reorder.card.classList.add(reorder.after?'v59-reorder-after':'v59-reorder-before');
      e.preventDefault();
      e.dataTransfer.dropEffect='move';
      return;
    }
    if(drag||dragId!=null)updateDragScroll(e.clientY);
    const t=target(e);
    if(!t){if(drag){clear();clearGhost();}return;}
    const obj=drag||issueDrop(e,t);
    if(!obj)return;
    if(dragId!=null&&issueDragFloat)issueDragFloat.hidden=true;
    e.preventDefault();e.stopImmediatePropagation();clear();t.classList.add('v59-drop-on');
    if(t.classList.contains('track')){
      const day=+t.dataset.day, kind=timelineDropKind(t,obj);
      const time=planningDropTime({y:e.clientY,top:t.getBoundingClientRect().top,minutes:placementMinutes(obj),
        start:START,end:maxEndFor(kind,day,obj.instantRoutine),step:STEP,pixelsPerMinute:PPM,snap:snapFloor});
      v68Preview(t,kind,time.start,time.end,obj);
    }else clearGhost();
    e.dataTransfer.dropEffect='move';
  },true);
  document.addEventListener('drop',e=>{
    const reorder=activityReorderTarget(dragCategory,e.target,e.clientY);
    if(reorder){
      e.preventDefault();
      clearActivityReorder();
      moveActivityCategory(dragCategory,reorder);
      dragCategory=null;drag=null;
      return;
    }
    const t=target(e);
    if(!t)return;
    const obj=drag||issueDrop(e,t);
    if(!obj)return;
    e.preventDefault();e.stopImmediatePropagation();
    const kind=timelineDropKind(t,obj),date=t.dataset.date||dateForDay(+t.dataset.day),granularity=t.dataset.v59Drop||'time';
    const start=granularity==='time'?planningDropTime({y:e.clientY,top:t.getBoundingClientRect().top,
      minutes:placementMinutes(obj),
      start:START,end:maxEndFor(kind,+t.dataset.day,obj.instantRoutine),step:STEP,pixelsPerMinute:PPM,snap:snapFloor}).start:null;
    drag=null;clear();clearGhost();endIssueDrag();v59Place(obj,granularity,date,kind,start);
  },true);
  document.addEventListener('dragend',()=>{stopDragScroll();if(drag&&lab['drop-feedback']==='notice')toast('配置をキャンセルしました');dragCategory=null;drag=null;clearActivityReorder();clear();clearGhost();},true);
  document.addEventListener('dblclick',e=>{const chip=e.target.closest('[data-v59-entry]');if(chip){e.stopImmediatePropagation();const f=HUB.state.entries.find(f=>f.uid===chip.dataset.v59Entry);if(f)openEntry({...f,day:+f.date.slice(-2),edit:{kind:f.kind,day:+f.date.slice(-2),uid:f.uid}});}},true);
  // Drag existing timed records into upper buckets without replacing native time-grid interactions.
  document.addEventListener('dragover',e=>{if(e.target.closest('[data-v59-drop]'))e.preventDefault();});
  // Existing pointer based dragging uses native calendar movement; enable a separate handle for time-to-bucket.
  document.addEventListener('dragstart',e=>{const ev=e.target.closest('.v59-unassign-handle');if(!ev)return;drag=HUB.state.entries.find(f=>f.uid===ev.dataset.uid);if(drag){v68HideNative(e);e.dataTransfer.setData('application/x-v59',JSON.stringify(drag));e.dataTransfer.effectAllowed='all';}},true);
  function handles(){document.querySelectorAll('.ev[data-entry-uid]').forEach(ev=>{if(ev.querySelector('.v59-unassign-handle')||!editableViewer())return;const f=HUB.state.entries.find(x=>x.uid===ev.dataset.entryUid);if(!f||f.outlook)return;const b=document.createElement('span');b.className='v59-unassign-handle';b.draggable=true;b.dataset.uid=f.uid;b.title='今週・今日やるへ移動';b.textContent='⠿';ev.append(b);});}
  const observer=new MutationObserver(()=>{handles();});observer.observe(document.getElementById('cal'),{childList:true,subtree:true});
  // One-time conversion of legacy today/week ticket selections into planned effort records.
  const st=HUB.state;st.v59??={};st.v59.migrated??=[];if(!st.v59.migrated.includes(activeUser())){const todos=st.todo?.[activeUser()]||{};const rows=[];for(const [bucket,g] of [['today','day'],['week','week']])for(const id of todos[bucket]||[]){const r=st.rows.find(r=>+r.id===+id);if(r&&canReadProject(r.p))rows.push({uid:uid(),kind:'plan',user:activeUser(),p:r.p,id:r.id,cat:CATS[0],t:r.subject,date:g==='week'?weekOf(FIXED_TODAY):FIXED_TODAY,granularity:g,duration:1,s:null,e:null});}if(rows.length)HUB.setEntries(activeUser(),[...st.entries.filter(f=>f.user===activeUser()),...rows],'旧やるリストを予定工数へ移行');st.v59.migrated.push(activeUser());HUB.save();}
  HUB.subscribe(()=>{layout();palette();v59AfterRender();handles();});let lastWidth=0;new ResizeObserver(()=>{const w=calwrap.clientWidth;if(w!==lastWidth){lastWidth=w;syncPlanningHeights();}}).observe(calwrap);renderShelf();palette();v59AfterRender();handles();}

  window.v59Mount=v59Mount;v71TouchInstall();
  function shownCalendarDays(){
    if(calendarUnit==='day') return days.filter(day=>day.date===selectedDayISO);
    return HOME_TIMELINE&&!showWeekends ? days.slice(0,5) : days;
  }

  function dailyTimeline(d){
    const day=d.d;
    const planned=(plans[day]||[]).map((entry,index)=>({entry,index,kind:'plan'}));
    const actual=(acts[day]||[]).map((entry,index)=>({entry,index,kind:'act'}));
    if(!HOME_TIMELINE) return `
      <div class="track" data-kind="plan" data-day="${day}">${grid}${planned.map(card=>ev(card.entry,card.kind,day,card.index)).join('')}</div>
      <div class="track ${d.future?'future':''}" data-kind="act" data-day="${day}">${grid}${actual.map(card=>ev(card.entry,card.kind,day,card.index)).join('')}</div>`;
    const visiblePlans=onlyActual() ? [] : planned.filter(({entry})=>!entry.outlook||!entry.logged||showCompletedOutlook);
    const cards=calendarCardSlots([...visiblePlans,...actual]);
    return `<div class="track unified-track" data-kind="${onlyActual()?'act':'plan'}" data-date="${d.date}" data-day="${day}">${grid}
      ${cards.map(card=>ev(card.entry,card.kind,day,card.index,card)).join('')}</div>`;
  }

  function renderCal() {
    const prevTop = calInited ? (calwrap.clientHeight > 0 ? calwrap.scrollTop : calendarScrollPosition) : y(DEFAULT_VIEW_START);
    const hourMarks = [...Array(25)].map((_, i) => i * 60).map(m =>
      `<span class="num ${m === 0 ? 'h0' : m === 1440 ? 'h24' : ''}" style="top:${y(m)}px">${fm(m)}</span>`
    ).join('');
    const nowPill = days.some(d=>d.today) && (calendarUnit==='week'||selectedDayISO===FIXED_TODAY) ? `<span class="now-pill num" style="top:${y(NOW)}px" title="現在時刻">${fm(NOW)}</span>` : '';
    let html = `<div class="v70-week-rail">今週やる</div><div id="v59-week" data-v59-drop="week" data-kind="plan"></div><div class="col rail"><div class="dh"></div>${v59Rail()}<div class="lh"></div>
      <div class="hours" style="height:${y(END)}px">${hourMarks}${nowPill}</div></div>`;
    const shownDays = shownCalendarDays();
    if(HOME_TIMELINE&&calendarUnit==='week'&&!shownDays.some(day=>day.date===selectedDayISO)){
      selectedDayISO=shownDays.find(day=>day.today)?.date ?? shownDays[0]?.date ?? currentWeekStart;
    }
    for (const d of shownDays) {
      const selected=d.date===selectedDayISO;
      const head = HOME_TIMELINE
        ? `<button type="button" class="dh timeline-day ${d.today?'today':''}" data-timeline-day="${d.date}" aria-label="${dateLabel(d.date)}" aria-pressed="${selected}"><span class="d num">${d.d}</span><span class="w">${d.w}</span></button>`
        : `<div class="dh ${d.today?'today':''}"><span class="d num">${d.d}</span><span class="w">${d.w}</span></div>`;
      if (false && d.off && !(plans[d.d]?.length || acts[d.d]?.length)) { html += `<div class="col off">${head}${v59Day(d)}<div class="lh"></div><div class="body" style="height:${y(END)}px;flex:none"><span class="tot num" style="position:sticky;top:${84 + 10}px">0.0h</span><span class="lbl" style="position:sticky;top:${84 + 36}px">非稼働日</span></div></div>`; continue; }
      const plan = dayPlan(d), act = dayAct(d);
      const pct = Math.min(100, plan / 7.5 * 100), over = plan > 7.5;
      const lh = `<div class="lanes"><div class="lh ${over ? 'over' : ''}"><div class="top num">予定 <b>${fh(plan).replace('h', '')}</b><span class="of">/ 7.5h</span></div><div class="bar"><i style="width:${pct}%"></i></div></div>
        <div class="lh ${d.future ? 'future' : ''}" title="${d.future ? '未来の日' : ''}"><div class="top num">実績 <b>${d.future && !act ? '—' : fh(act)}</b></div></div></div>`;
      const now = d.today ? `<div class="now" style="top:${y(NOW)}px"></div>` : '';
      const away = d.away ? `<div class="away" style="top:${y(d.away[0])}px;height:${(d.away[1] - d.away[0]) * PPM}px" ${tip({ t: '不在', rows: [['時刻', `${fm(d.away[0])}–${fm(d.away[1])}`]] })}><b>不在</b></div>` : '';
      html += `<div class="col ${d.today ? 'today' : d.date < FIXED_TODAY ? 'past' : ''}">${head}${v59Day(d)}${lh}<div class="tracks" style="height:${y(END)}px">
        ${dailyTimeline(d)}${away}${now}</div></div>`;
    }
    morphHtml(document.getElementById('cal'), html);
    document.body.classList.toggle('timeline-actual-only', onlyActual());
    document.getElementById('cal').style.gridTemplateColumns = calendarUnit === 'day' ? 'var(--calendar-rail-width) minmax(320px,1fr)' : 'var(--calendar-rail-width) ' + shownDays.map(() => HOME_TIMELINE ? 'minmax(105px,1fr)' : 'minmax(190px,1fr)').join(' ');
    calInited = true;
    // 下端の合計（予定は平日、実績は今日まで）
    const wd = days.filter(d => !d.off), fb = document.querySelectorAll('.foot b');
    if (fb.length >= 4) { fb[0].textContent = fh(wd.reduce((a, d) => a + dayPlan(d), 0)); fb[2].textContent = fh(wd.filter(d => !d.future).reduce((a, d) => a + dayAct(d), 0)); fb[3].textContent = visibleIssueIds().filter(id => issues[id].late && issues[id].status !== '完了').length; }
    if (bridgeReady) updateCalendarChrome();
    v59AfterRender();
    calwrap.scrollTo({top:prevTop,behavior:'instant'});
    if(calendarActivated&&calwrap.clientHeight>0)calendarScrollPosition=calwrap.scrollTop;
  }
  renderCal();
  renderShelf();

  // ---- 予定・実績の登録と変更（ポップアップ）＋ 15分刻みタイムラインペイント ----
  const toastEl = document.getElementById('toast');
  const undoStack = [];
  function cloneObj(o) { return JSON.parse(JSON.stringify(o)); }
  function pushUndo(label, checkpoint=true) {
    undoStack.push({
      label, user: activeUser(), week: currentWeekStart,
      entries: HUB ? cloneObj((hubState().entries || []).filter(f => f.user === activeUser())) : null,
      issueDone: Object.fromEntries(Object.entries(issues).map(([id,k]) => [id,k.done])),
      plans: cloneObj(plans),
      acts: cloneObj(acts),
      doLists: cloneObj(doLists),
      favList: [...favList],
    });
    if (undoStack.length > 25) undoStack.shift();
    if (checkpoint && bridgeReady && !hubApplying) withHubWrite(()=>HUB?.checkpoint?.(label));
  }
  function performUndo() {
    if(HUB){undoStack.pop();HUB.undo();closeEntry();receiveHub();return;}
    const snap = undoStack.pop();
    if (!snap) return toast('元に戻せる操作はありません');
    if (snap.user !== activeUser()) { undoStack.push(snap); return toast('操作した人を表示してから元に戻してください'); }
    if (HUB && snap.entries) {
      withHubWrite(() => { HUB.setEntries(snap.user, snap.entries, '元に戻す'); HUB.setTodo(snap.user,{today:snap.doLists.today,week:snap.doLists.week,fav:snap.favList},'元に戻す');
        const c=snap.issueProgress; if(c && issues[c.id]?.done===c.after) HUB.updateIssue(c.id,{done:c.before},'作業進捗を元に戻す');
      });
      closeEntry(); receiveHub(); return toast(`「${snap.label}」を元に戻しました`);
    }
    for (const k of Object.keys(plans)) delete plans[k];
    Object.assign(plans, snap.plans);
    for (const k of Object.keys(acts)) delete acts[k];
    Object.assign(acts, snap.acts);
    doLists.today = snap.doLists.today;
    doLists.week = snap.doLists.week;
    favList = snap.favList;
    closeEntry();
    renderCal();
    renderShelf();
    toast(`「${snap.label}」を元に戻しました`);
  }
  function toast(msg, opts = {}) {
    const withUndo = !!opts.undo && undoStack.length > 0;
    toastEl.innerHTML = `<span>${esc(msg)}</span>${withUndo ? '<button type="button" class="tundo" id="toastUndo">元に戻す</button>' : ''}`;
    toastEl.classList.add('show');
    clearTimeout(toastEl._t);
    toastEl._t = setTimeout(() => toastEl.classList.remove('show'), withUndo ? 4500 : 2600);
  }
  toastEl.addEventListener('click', e => {
    if (e.target.id === 'toastUndo') performUndo();
  });
  const dlg = document.getElementById('entryDlg');
  const entryBackdrop = document.getElementById('entryBackdrop');
  let entryReturnFocus = null;
  function setEntryLayerVisible(visible){
    entryBackdrop.hidden=!visible;
    dlg.classList.toggle('show',visible);
    dlg.setAttribute('aria-hidden',String(!visible));
    document.body.classList.toggle('entry-open',visible);
    document.getElementById('modernView').inert=visible;
  }
  function setTicketCovered(covered){
    document.body.classList.toggle('entry-ticket-covered',!!covered);
    if(!covered&&dlg.classList.contains('show'))(document.getElementById('eT')||dlg).focus({preventScroll:true});
  }
  let entry = null; // 開いているポップアップの中身 { kind, day, s, e, id, cat, t, edit: { kind, day, i } | null }
  let pinnedGhost = null; // ポップアップ表示中に残す仮枠

  const maxEndFor = (kind, dd, routine=false) => (kind === 'act' && !routine && isTodayDay(dd)) ? Math.floor(NOW / STEP) * STEP : END;
  const snapFloor = (m, maxM = END - STEP) => Math.max(START, Math.min(maxM, START + Math.floor((m - START) / STEP) * STEP));
  const snapCeil = (m, maxM = END) => Math.max(START + STEP, Math.min(maxM, START + Math.ceil((m - START) / STEP) * STEP));
  const snap = m => snapFloor(m);
  const timeOpts = (sel, from) => { const values=[]; for(let m=from;m<=END;m+=STEP)values.push(m); if(Number.isFinite(+sel)&&+sel>=from&&!values.includes(+sel)) values.push(+sel); return values.sort((a,b)=>a-b).map(m=>`<option value="${m}" ${m===+sel?'selected':''}>${fm(m)}</option>`).join(''); };

  function clearGhost() { if (pinnedGhost) { pinnedGhost.remove(); pinnedGhost = null; } }
  function renderGhost(track, kind, s, e, pinned = false) {
    clearGhost();
    if (!track || e <= s) return null;
    const g = document.createElement('div');
    const top = y(s), h = Math.max(11, (e - s) * PPM - 1);
    const visTop = top - calwrap.scrollTop;
    g.className = `paint-ghost ${kind === 'act' ? 'act' : ''} ${pinned ? 'pinned' : ''} ${visTop < 24 ? 'badge-in' : ''}`;
    g.style.top = (top + 0.5) + 'px';
    g.style.height = h + 'px';
    g.innerHTML = `<span class="paint-badge num">${fm(s)}–${fm(e)} ${fdur(e - s)}</span>`;
    track.appendChild(g);
    pinnedGhost = g;
    return g;
  }
  function syncGhostFromDlg() {
    if (!entry) return;
    if(document.getElementById('eGran')?.value!=='time'){clearGhost();return;}
    const s = +document.getElementById('eS')?.value, en = +document.getElementById('eE')?.value;
    const durEl = document.getElementById('eDur');
    if (durEl) durEl.textContent = en > s ? fdur(en - s) : '時刻を確認';
    if(entry.edit)return;
    const date=document.getElementById('eDate')?.value||entry.date;if(!days.some(d=>d.date===date)){clearGhost();return;}
    const tr = document.querySelector(`.track[data-day="${entry.day}"]${HOME_TIMELINE?'':`[data-kind="${entry.kind}"]`}`);
    if (tr && en > s) renderGhost(tr, entry.kind, s, en, true); else clearGhost();
  }

  function issueSelectOptionsHtml(selectedId) {
    const selId = +selectedId || 0;
    const favOpts = favList.filter(id => issues[id]).map(id => `<option value="${id}" ${+id === selId ? 'selected' : ''}>★ #${id} ${esc(issues[id].t)}</option>`).join('');
    const otherOpts = Object.keys(issues).filter(id => !isFav(id)).map(id => `<option value="${id}" ${+id === selId ? 'selected' : ''}>#${id} ${esc(issues[id].t)}</option>`).join('');
    return `<option value="">なし（タスク外）</option>${favOpts ? `<optgroup label="★ お気に入り">${favOpts}</optgroup>` : ''}<optgroup label="その他のタスク">${otherOpts}</optgroup>`;
  }

  // All ticket entry points use the Gantt single-ticket modal through the Hub.
  // Keep calendar inputs local until the common modal confirms creation.
  let ticketCreationContext = null;

  function openTicketModal(id) {
    const k = issues[id];
    if (!k) return;
    showTip(null);
    if (typeof HUB?.openIssue === 'function') return HUB.openIssue(+id);
    if (window.parent !== window) {
      parent.postMessage({ngOpenIssueModal:{id:+id,title:k.t,proj:k.proj,status:k.status,done:k.done}}, '*');
      return;
    }
    toast('統合画面からタスク単票を開いてください');
  }

  function captureEntryForTicket() {
    if (!entry || !dlg.classList.contains('show')) return null;
    const original = findEditedEntry();
    const values = formValues();
    return {
      data: {...entry, ...values,
        edit:entry.edit ? {...entry.edit, ...(original?.uid ? {uid:original.uid} : {})} : null},
      originalUid: original?.uid || null,
      linkedStatus: document.getElementById('eStatus')?.value ?? '',
      linkedComment: document.getElementById('eIssueComment')?.value ?? '',
      returnFocus:entryReturnFocus
    };
  }

  function restoreEntryFromTicket(snapshot, row = null) {
    if (!snapshot) return;
    const data = {...snapshot.data, ...(row ? {id:+row.id, p:row.p} : {})};
    const day = days.find(d=>d.date===data.date);
    data.day = day?.d || +data.date.slice(-2);
    openEntry(data);
    entryReturnFocus=snapshot.returnFocus||entryReturnFocus;
    if(!row){
      const status=document.getElementById('eStatus'), comment=document.getElementById('eIssueComment');
      if(status&&[...status.options].some(option=>option.value===snapshot.linkedStatus))status.value=snapshot.linkedStatus;
      if(comment)comment.value=snapshot.linkedComment;
    }
    syncEntryProject(); syncOpenIssueBtn(); syncGhostFromDlg();
  }

  function openNewTicketModal(init = {}) {
    if (!editableViewer()) return toast('他の人の実績からの起票は本人の表示で行います');
    if (ticketCreationContext) return;
    if (typeof HUB?.openNewIssue !== 'function') return toast('統合画面からタスク単票を開いてください');
    const fromEntry = !!init.fromEntry;
    if (!fromEntry && quickForm) {
      quickForm = {...quickForm,
        title:document.getElementById('qTitle')?.value ?? quickForm.title,
        proj:document.getElementById('qProj')?.value || quickForm.proj,
        dueIso:document.getElementById('qDue')?.value ?? quickForm.dueIso};
    }
    const ctx = {
      actor:HUB.who(), user:activeUser(),
      quick:!fromEntry && quickForm ? {...quickForm} : null,
      source:fromEntry ? captureEntryForTicket() : null
    };
    if (fromEntry && !ctx.source) return;
    const isCurrent = () => ticketCreationContext===ctx && HUB.who()===ctx.actor && activeUser()===ctx.user && editableViewer();
    const proj = init.proj || ctx.quick?.proj || lastQuickProj || projectName(defaultProject());
    ticketCreationContext = ctx;
    if (ctx.source) { setEntryLayerVisible(false); clearGhost(); }
    showTip(null);
    const restore = () => {
      if (ctx.quick) { quickForm={...ctx.quick}; renderShelf(true); }
      if (ctx.source) restoreEntryFromTicket(ctx.source);
    };
    try {
      const opened = HUB.openNewIssue({
        fields:{p:projectId(proj), v:null, subject:init.title || '', who:activeUser(),
          requester:init.requester || HUB.who(), s:null, d:init.dueIso || null,
          est:null, done:0, status:'新規', parent:null, tracker:'タスク',
          category:'', priority:'通常', desc:init.desc || ''},
        bucket:init.bucket || '', forceLive:true,
        contextLabel:fromEntry ? '予定・実績からタスクを作成' : 'ホームの「やる」からタスクを作成',
        onCreated:(row) => {
          if (!isCurrent()) return;
          ticketCreationContext = null;
          if (!row?.id) { restore(); return; }
          lastQuickProj = projectName(row.p);
          let linked = false;
          if (ctx.source?.originalUid) {
            const all = (hubState().entries || []).filter(f=>f.user===ctx.user);
            if (all.some(f=>f.uid===ctx.source.originalUid)) {
              // Change only the original UID's ticket/project; preserve time and all other periods.
              const next = all.map(f=>f.uid===ctx.source.originalUid ? {...f,id:+row.id,p:row.p} : f);
              linked = withHubWrite(()=>HUB.setEntries(ctx.user,next,'予定・実績に作成したタスクを紐づけ')) !== false;
            }
          }
          // The common modal owns the selected today/week/favorite bucket, so it is not added again here.
          if (ctx.quick) quickForm = null;
          receiveHub();
          if (ctx.source) restoreEntryFromTicket(ctx.source,row);
          const message = linked ? '元の予定・実績に紐づけました'
            : ctx.source ? '入力中の予定・実績で選択しました。記録はまだ保存していません' : '作成しました';
          toast(`#${row.id}「${row.subject || ''}」を${message}`);
        },
        onCancel:() => {
          if (!isCurrent()) return;
          ticketCreationContext = null;
          restore();
        }
      });
      if (opened===false && isCurrent()) { ticketCreationContext=null; restore(); }
    } catch (error) {
      if (isCurrent()) { ticketCreationContext=null; restore(); }
      toast('タスク単票を開けませんでした。入力内容は保持しています');
      console.error(error);
    }
  }

  // Actor/viewer changes invalidate callbacks without writing the saved origin form.
  const closeTicketModal = () => { ticketCreationContext = null; };

  function syncOpenIssueBtn() {
    const btn = document.getElementById('eOpenIssue');
    if (!btn) return;
    const id = +document.getElementById('eI')?.value || 0;
    const hasIssue = !!(id && issues[id]);
    btn.disabled = !!entry && (!canReadEntry(entry) || (!editableViewer() && !hasIssue));
    btn.classList.toggle('is-new', !hasIssue);
    btn.classList.toggle('icon-only', hasIssue);
    btn.textContent = hasIssue ? '↗' : '＋ 新規タスク';
    btn.setAttribute('aria-label', hasIssue ? `#${id} のタスク単票を開く` : '新規タスクを作成');
    btn.title = hasIssue ? `#${id} のタスク単票モーダルを開く` : 'タスク単票モーダルで新規タスクを作成して紐づける';
  }

  function renderIssueUpdateFields(resetSelection = false) {
    const box = document.getElementById('eProgBox');
    if (!box || !entry) return;
    const id = +document.getElementById('eI')?.value || 0;
    const show = entry.kind === 'act' && id && issues[id];
    box.hidden = !show;
    dlg.querySelector('.v59-task')?.classList.toggle('inactive',!show);
    if (!show) return;
    const row=hubState().rows?.find(r=>+r.id===id)||issues[id]; const actor=HUB?.who?.()||activeUser();const statusPrev=(!resetSelection&&document.getElementById('eStatus')?.dataset.issue===String(id))?document.getElementById('eStatus').value:'';const choices=['新規','進行中','確認待ち','承認待ち','差し戻し','完了'].filter(s=>s===row.status||(s==='承認待ち'?row.who===actor:s==='完了'?row.requester===actor&&(row.status==='承認待ち'||row.who===actor):s==='差し戻し'?row.status==='承認待ち'&&row.requester===actor:true));
    box.innerHTML = `<label class="ef">状態<select id="eStatus" data-issue="${id}" ${!editableViewer()?'disabled':''}><option value="">変更しない（${esc(row.status)}）</option>${choices.map(s=>`<option ${s===statusPrev?'selected':''}>${esc(s)}</option>`).join('')}</select></label><p class="source-note">復命先：${esc(row.requester||'未設定')}</p><label class="ef">タスクへのコメント（任意）<textarea id="eIssueComment" rows="3" ${!editableViewer()?'readonly':''}></textarea></label>`;
  }

  function openEntry(o) {
    if(!dlg.classList.contains('show')&&!ticketCreationContext)entryReturnFocus=document.activeElement;
    if(o.fromPlan && HUB && !o.additional){
      const prior=(hubState().entries||[]).find(f=>f.user===activeUser()&&f.kind==='act'&&f.sourceUid===o.fromPlan.uid);
      if(prior){
        const localDay=days.find(d=>d.date===prior.date);
        o={...prior,day:localDay?.d||+prior.date.slice(-2),edit:{kind:'act',day:localDay?.d||+prior.date.slice(-2),uid:prior.uid},existingSource:true};
      }
    }
    entry={...o,date:o.date||dateForDay(o.day)};
    announceCalendarIssue(entry, entry.kind);
    const edit=!!entry.edit, readOnly=!!o.outlook||!editableViewer()||!canReadEntry(entry);
    const titleLabel=readOnly?'記録を確認':edit?(o.existingSource?'登録済みの実績':'予定・実績を変更'):(o.fromPlan?'予定から実績を登録':o.copied?'コピーを確認して登録':'予定・実績を登録');
    const pi=issues[o.id]?.p??o.p??defaultProject();
    const source=o.sourceUid||o.fromPlan?.uid;
    const templates=getEntryTemplates();
    const gran=o.granularity||'time';
    const costButton = HOME_TIMELINE && !o.hideActivityCost && edit && HUB.costs.detail({type:'live'},o.uid)
      ? '<button type="button" class="btn sm" id="eActivityCost">活動原価</button>' : '';
    const safeText=splitWorkComment(canReadEntry(entry)?(o.t||''):'');
    dlg.innerHTML=`<div class="eh"><b>${titleLabel}</b><span class="when num">${dateLabel(entry.date)}</span><button type="button" class="x" data-close aria-label="閉じる">✕</button></div>
      <div class="e-date-row"><div class="ekind" role="group" aria-label="種類" style="margin-bottom:0"><button type="button" data-k="plan" class="${o.kind==='plan'?'on':''}" ${readOnly?'disabled':''}>予定</button><button type="button" data-k="act" class="${o.kind==='act'?'on':''}" ${entry.date>FIXED_TODAY||readOnly?'disabled':''}>実績</button></div><label>日付<input type="date" id="eDate" value="${esc(entry.date)}" ${readOnly?'disabled':''}></label></div>
      <div class="v59-form-grid"><section class="v59-form-section v59-time"><h3>時間・予定</h3><label class="ef">時間指定<select id="eGran" ${readOnly?'disabled':''}><option value="time" ${gran==='time'?'selected':''}>時刻指定</option><option value="day" ${gran==='day'?'selected':''}>日単位（時刻なし）</option><option value="week" ${gran==='week'?'selected':''}>週単位（時刻なし）</option></select></label><label class="ef v59-duration">工数（時間）<input id="eHours" type="number" min="0.25" step="0.25" value="${o.duration??((o.e-o.s)/60||1)}" ${readOnly?'disabled':''}></label>${source?`<p class="source-note">${o.existingSource?'✓ 登録済みの実績を表示しています。再登録による二重計上を防ぎます。':'元の予定を残し、保存を押したときに実績として登録します。'}</p>`:''}
      ${o.copied?'<p class="source-note">コピーの内容・日付・時間を確認して登録してください。</p>':''}
      <div class="erow"><label>開始<select id="eS" ${readOnly?'disabled':''}>${timeOpts(o.s??540,START)}</select></label><span class="to">–</span><label>終了<select id="eE" ${readOnly?'disabled':''}>${timeOpts(o.e??600,START+STEP)}</select></label><span class="dur num" id="eDur">${fdur(o.e-o.s)}</span></div>
      </section><section class="v59-form-section v59-where"><h3>業務の帰属</h3><label class="ef">帰属先<select id="eScope" ${o.id||readOnly?'disabled':''}>
      <option value="group" ${!o.id&&(o.scopeType==='group'||!o.scopeType&&(!o.p||+o.p===+defaultProject()))?'selected':''}>グループ（${esc(o.scopeType==='group'?o.scopeId:HUB.activity.dept())}）</option>
      <option value="project" ${o.id||o.scopeType==='project'||!o.scopeType&&o.p&&+o.p!==+defaultProject()?'selected':''}>プロジェクト</option>
      </select></label><label class="ef">プロジェクト<select id="eProj" ${o.id||readOnly?'disabled':''}>${projectOptionsById(pi,readOnly)}</select><span class="e-project-note" id="eProjNote"></span></label>
      <label class="ef">タスク<div class="issue-row"><select id="eI" ${readOnly?'disabled':''}>${readOnly&&!canReadEntry(entry)?'<option>詳細の閲覧権限なし</option>':issueSelectOptionsHtml(o.id)}</select><button type="button" class="open-issue icon-only" id="eOpenIssue" ${!canReadEntry(entry)?'disabled':''}>↗</button></div></label>
      
      <label class="ef">カテゴリ（作業分類）<select id="eC" ${readOnly?'disabled':''}></select></label>
      </section><section class="v59-form-section v59-content"><h3>業務内容・実績</h3><label class="ef" id="eQtyWrap">処理件数（任意）<input type="number" id="eQty" min="0" step="1" value="${o.quantity??''}" ${readOnly?'disabled':''}></label><div class="entry-worktext">
        <label class="ef" for="eT"><span class="e-worklabel">タイトル<span class="e-text-hint">カレンダーに表示</span></span><input id="eT" value="${esc(safeText.title)}" ${readOnly?'readonly':''} placeholder="例：仮会議室の予約に関する問い合わせ対応"></label>
        <label class="ef" for="eContent"><span class="e-worklabel">内容・対応メモ<span class="e-text-hint" id="eContentCount"></span></span><textarea id="eContent" rows="6" ${readOnly?'readonly':''} aria-describedby="eContentHelp" placeholder="相談・依頼の背景、対応した内容、結果、あとで確認することなど。\n箇条書きや改行で記録できます。">${esc(safeText.body)}</textarea></label>
        <p class="e-content-help" id="eContentHelp">${!canReadEntry(entry)?'この記録の内容を閲覧する権限がありません。':readOnly?'内容は閲覧のみです。':'経緯・対応・結果・未確認事項を、改行して記録できます。'}</p>
      </div>
      ${!readOnly?`<div class="entry-tools"><select id="eTemplate" aria-label="入力定型を適用"><option value="">入力定型を使う…</option>${templates.map(t=>`<option value="${esc(t.uid)}">${esc(t.name)}</option>`).join('')}</select><button type="button" class="btn sm" id="eSaveTemplate">定型に保存</button></div>`:''}
      </section><section class="v59-form-section v59-task"><h3>タスクの履行</h3><div class="prog-box" id="eProgBox" hidden></div><p class="v59-task-note">タスクに紐づく実績のみ変更できます。</p></section></div><p class="ehint">${readOnly?(o.outlook?'Outlook予定は参照専用です。':'他の人の記録は閲覧のみです。プロジェクトへの参加権限がない場合、名称と時間のみ確認できます。'):'状態を選択すると工数と一緒に更新します。'}</p>
      <div class="ef2">${edit&&!readOnly?'<button type="button" class="btn sm ghost danger" id="eDel">削除</button><button type="button" class="btn sm" id="eCopy">コピー</button>':''}${costButton}<span class="sp"></span>${!readOnly?'<span class="e-save-key">Ctrl＋Enter</span>':''}<button type="button" class="btn sm" data-close>${readOnly?'閉じる':'キャンセル'}</button>${!readOnly?`<button type="button" class="btn sm solid" id="eSave">${edit||o.fromPlan?'保存':'登録'}</button>`:''}</div>`;
    document.getElementById('eContent').value=safeText.body;
    setEntryLayerVisible(true);dlg.scrollTop=0;showTip(null);syncSegThumb(dlg.querySelector('.ekind'));syncOpenIssueBtn();syncEntryProject();syncActivityCategory(o.cat);renderIssueUpdateFields(true);syncContentCount();v59Gran();v59Qty();
    if(readOnly){const ob=document.getElementById('eOpenIssue');if(ob&&!canReadEntry(entry))ob.disabled=true;}
    if(!edit && !readOnly&&gran==='time'){const tr=cal.querySelector(`.track[data-day="${o.day}"]${HOME_TIMELINE?'':`[data-kind="${o.kind}"]`}`);if(tr)renderGhost(tr,o.kind,o.s,o.e,true);}
    setTimeout(()=>{if(dlg.classList.contains('show')&&!document.body.classList.contains('entry-ticket-covered'))(document.getElementById('eT')||dlg).focus({preventScroll:true});},30);
  }


  const closeEntry = () => {
    setEntryLayerVisible(false);entry=null;clearGhost();
    if(entryReturnFocus?.isConnected)entryReturnFocus.focus({preventScroll:true});
    entryReturnFocus=null;
    // 時間管理タブから開いた記録：閉じたら表示していた人・週に戻し、元のタブへ返す
    if(entryOnlyCtx){const p=entryOnlyCtx;entryOnlyCtx=null;if(!p.overlay)document.body.classList.remove('entry-only');viewer=p.viewer;currentWeekStart=p.week;selectedDayISO=p.day;calendarUnit=p.unit;receiveHub();if(p.overlay)parent.postMessage({ngEntryClosed:true},'*');}
  };
  entryBackdrop.addEventListener('mousedown',e=>{e.preventDefault();e.stopPropagation();});
  entryBackdrop.addEventListener('click',e=>{e.stopPropagation();closeEntry();});
  function syncContentCount(){
    const content=document.getElementById('eContent'), count=document.getElementById('eContentCount');
    if(content&&count)count.textContent=content.value?`${Array.from(content.value).length.toLocaleString()}文字`:'任意';
  }
  function setEntryComment(text){
    const parts=splitWorkComment(text);
    document.getElementById('eT').value=parts.title;
    document.getElementById('eContent').value=parts.body;
    syncContentCount();
  }
  dlg.addEventListener('input',e=>{if(e.target.id==='eContent')syncContentCount();});
  dlg.addEventListener('paste',e=>{
    if(e.target.id!=='eT'||e.target.readOnly)return;
    const pasted=e.clipboardData?.getData('text/plain');
    if(!pasted||!/[\r\n]/.test(pasted))return;
    e.preventDefault();
    const input=e.target, content=document.getElementById('eContent');
    const title=input.value.slice(0,input.selectionStart)+pasted+input.value.slice(input.selectionEnd);
    const parts=splitWorkComment(title);
    input.value=parts.title;
    content.value=parts.body+(content.value?'\n'+content.value:'');
    syncContentCount();content.focus();
  });
  const listOf = (kind, dd) => (kind === 'act' ? acts : plans)[dd] || ((kind === 'act' ? acts : plans)[dd] = []);
  dlg.addEventListener('change', e => {
    if(e.target.id==='eGran'){v59Gran();syncGhostFromDlg();}
    if(e.target.id==='eC')v59Qty();
    if (e.target.id === 'eS' || e.target.id === 'eE') syncGhostFromDlg();
    if (e.target.id === 'eI') { syncOpenIssueBtn(); syncEntryProject(); syncActivityCategory(); renderIssueUpdateFields(); announceCalendarIssue({...entry,id:+e.target.value||null,p:document.getElementById('eProj')?.value||entry.p},entry.kind); }
    if (e.target.id === 'eProj' || e.target.id === 'eScope') { syncEntryProject(); syncActivityCategory(); }
    if (e.target.id === 'eDate') { entry.date=e.target.value; syncEntryKind(); }
    if (e.target.id === 'eTemplate' && e.target.value) applyEntryTemplate(e.target.value);
  });
  dlg.addEventListener('click', e => {
    if (e.target.closest('[data-close]')) return closeEntry();
    if (e.target.id === 'eOpenIssue') {
      const id = +document.getElementById('eI')?.value;
      if (id && issues[id]) {
        openTicketModal(id);
      } else {
        openNewTicketModal({ fromEntry: true, title: document.getElementById('eT')?.value?.trim() || '', desc:document.getElementById('eContent')?.value || '', proj: projectName(document.getElementById('eProj')?.value || defaultProject()), requester: HUB?.who?.() || activeUser() });
      }
      return;
    }
    if (e.target.id === 'eCopy') return copyEntry();
    if (e.target.id === 'eActivityCost') {
      e.target.focus();
      return HUB.openPanel('activity-cost',{uid:entry.uid});
    }
    if (e.target.id === 'eSaveTemplate') return saveEntryTemplate();
    const kb = e.target.closest('[data-k]'); if (kb && !kb.disabled) { entry.kind = kb.dataset.k; dlg.querySelectorAll('[data-k]').forEach(b => b.classList.toggle('on', b === kb)); syncSegThumb(dlg.querySelector('.ekind')); syncGhostFromDlg(); renderIssueUpdateFields(); return; }
    if (e.target.id === 'eDel') return deleteEntry();
    if (e.target.id === 'eSave') return saveEntry();

  });
  document.addEventListener('keydown', e => {
    if (ticketCreationContext || e.isComposing || e.keyCode===229 || e.target.closest?.('#hub-mask')) return;
    if(e.key==='Tab'&&dlg.classList.contains('show')&&!document.body.classList.contains('entry-ticket-covered')){
      const controls=[...dlg.querySelectorAll('button:not(:disabled),input:not(:disabled),select:not(:disabled),textarea:not(:disabled),[tabindex="0"]')].filter(el=>el.getClientRects().length);
      const first=controls[0],last=controls.at(-1),focused=document.activeElement;
      if(e.shiftKey&&(focused===first||!dlg.contains(focused))){e.preventDefault();last?.focus();return;}
      if(!e.shiftKey&&(focused===last||!dlg.contains(focused))){e.preventDefault();first?.focus();return;}
    }
    if(e.key==='Enter'&&dlg.classList.contains('show')&&e.target.closest('#entryDlg')){
      if(e.ctrlKey||e.metaKey){e.preventDefault();document.getElementById('eSave')?.click();return;}
      if(e.target.id==='eT'){e.preventDefault();document.getElementById('eContent')?.focus();return;}
    }
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
      e.preventDefault();
      performUndo();
      return;
    }
    if (!e.ctrlKey && !e.metaKey && !e.altKey && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) {
      if (e.key.toLowerCase() === 't') { calwrap.scrollTo({ top: y(DEFAULT_VIEW_START), behavior: 'smooth' }); return toast('8:30（標準位置）へ戻しました'); }
      if (e.key.toLowerCase() === 'n' && shelfMode === 'do') { e.preventDefault(); doCollapsed.delete('today'); quickForm = { bucket: 'today', dueIso: '', proj: lastQuickProj, title: '' }; renderShelf(true); return; }
    }
    if (e.key === 'Escape') {
      if (document.body.classList.contains('dragging-issue')) endIssueDrag();
      if (dlg.classList.contains('show')) return closeEntry();
    }
  });

  const cal = document.getElementById('cal');

  function copyPlanToActual(box) {
    const [kind, dayValue, indexValue] = box.dataset.ev.split(':'), dd = Number(dayValue);
    if (kind !== 'plan') return;
    const local = listOf('plan', dd)[Number(indexValue)];
    if (!local) return;
    const all = HUB ? (hubState().entries || []).filter(f=>f.user===activeUser()) : null;
    const source = HUB ? all.find(f=>f.kind==='plan' && f.uid===local.uid) : local;
    if (!source) return toast('予定が変更されました。画面を更新してからもう一度選んでください');
    const sourceUid = source.uid || local.uid || uid();
    const prior = (all ? all.filter(f=>f.kind==='act') : Object.values(acts).flat()).find(f=>f.sourceUid===sourceUid);
    const permission = planCopyState({...source,logged:!!prior}, dd);
    if (permission.blocked) return toast(permission.label);
    if (prior) {
      const day = days.find(d=>d.date===prior.date);
      openEntry({...prior,kind:'act',day:day?.d||+prior.date.slice(-2),existingSource:true,edit:{kind:'act',day:day?.d||+prior.date.slice(-2),uid:prior.uid}});
      return toast('この予定は実績へコピー済みです。登録済みの実績を開きました');
    }
    const date = source.date || dateForDay(dd), project = source.p ?? issues[source.id]?.p ?? defaultProject();
    if (!Number.isFinite(+source.s) || !Number.isFinite(+source.e) || +source.s<0 || +source.e>1440 || +source.e<=+source.s) return toast('予定の開始・終了時刻を確認してください');
    if (project==null || project==='' || !canReadProject(project)) return toast('工数の登録先プロジェクトを確認してください');
    if(HUB&&HOME_TIMELINE&&!source.outlook){
      pushUndo('作業予定を実績へ昇格',false);
      const entries=all.map(item=>item.uid===source.uid?{...item,kind:'act'}:item);
      if(!HUB.setEntries(activeUser(),entries,'作業予定を実績へ昇格')){undoStack.pop();return;}
      receiveHub();
      return toast('作業予定を実績へ昇格しました',{undo:true});
    }
    // An Outlook actual uses a separate record linked to the immutable source.

    openEntry({kind:'act',date,day:dd,user:activeUser(),p:project,...activityAttribution(source),id:source.id||null,s:+source.s,e:+source.e,cat:source.cat||'',t:source.t||'',sourceUid,fromPlan:{...source,uid:sourceUid},edit:null});
  }

  // Keep the small copy control independent of event dragging/resizing and editing.
  cal.addEventListener('mousedown', e=>{if(e.target.closest('[data-copy-plan]'))e.stopPropagation();},true);
  cal.addEventListener('dblclick', e=>{if(e.target.closest('[data-copy-plan]')){e.preventDefault();e.stopPropagation();}},true);
  cal.addEventListener('click', e=>{
    const box=e.target.closest('.ev[data-ev]');if(!box)return;
    const button=e.target.closest('[data-copy-plan]');
    if(button){e.preventDefault();e.stopPropagation();if(!button.disabled)copyPlanToActual(box);return;}
    const [kind,dd,i]=box.dataset.ev.split(':'), f=listOf(kind,+dd)[+i];
    if(f)announceCalendarIssue(f,kind);
  });

  // ---- タイムラインペイント（空き時間帯を15分刻みでドラッグ塗り／クリック登録） ----
  let paint = null;
  cal.addEventListener('mousedown', e => {
    if (e.button !== 0) return;
    if (!editableViewer()) return;
    if (e.target.closest('.ev, .uchip, .away')) return;
    const tr = e.target.closest('.track[data-kind]'); if (!tr) return;
    const dd = +tr.dataset.day, kind = tr.dataset.kind, day = days.find(d => d.d === dd);
    if (kind === 'act' && day.future) return toast('実績は今日までの日に登録します');
    const maxEnd = maxEndFor(kind, dd);
    const rawM = START + (e.clientY - tr.getBoundingClientRect().top) / PPM;
    if (kind === 'act' && isTodayDay(dd) && rawM >= maxEnd) return toast(`実績は今の時刻（${fm(NOW)}）までにしてください`);
    const anchor = snapFloor(rawM, maxEnd - STEP);
    paint = { tr, dd, kind, maxEnd, startY: e.clientY, anchor, s: anchor, e: Math.min(maxEnd, anchor + STEP), moved: false };
    document.body.classList.add('painting');
    showTip(null);
    e.preventDefault();
  });

  // ---- 既存枠の15分刻み下端リサイズ・上下移動・予定→実績ドラッグ登録 ----
  let evDrag = null;
  function trackAtPoint(cx, cy) {
    for (const tr of cal.querySelectorAll('.track[data-kind]')) {
      const r = tr.getBoundingClientRect();
      if(cx>=r.left&&cx<=r.right&&cy>=r.top&&cy<=r.bottom) return tr;
    }
    const edge=lab['drop-edge']||0;
    if(!edge) return null;
    for (const tr of cal.querySelectorAll('.track[data-kind]')) {
      const r=tr.getBoundingClientRect();
      if(cx>=r.left-edge&&cx<=r.right+edge&&cy>=r.top-edge&&cy<=r.bottom+edge) return tr;
    }
    return null;
  }
  cal.addEventListener('mousedown', e => {
    if (e.button !== 0 || document.documentElement.dataset.labInput==='touch' && e.sourceCapabilities?.firesTouchEvents===false) return;
    if (e.target.closest('[data-copy-plan]')) return;
    const box = e.target.closest('.ev[data-ev]'); if (!box) return;
    const [kind, ddStr, iStr] = box.dataset.ev.split(':'), dd = +ddStr, i = +iStr;
    const f = listOf(kind, dd)[i];
    if (!f || !editableViewer() || !canReadEntry(f)) return;
    const tr = box.closest('.track[data-kind]'); if (!tr) return;
    const isRs = !!e.target.closest('.rs');
    if (f.outlook && isRs) return;
    const mode = isRs ? 'resize' : 'move';
    evDrag = { mode, box, tr, kind, dd, i, f, origS: f.s, origE: f.e, curS: f.s, curE: f.e, maxEnd: maxEndFor(kind, dd, f.calendarRoutine), startX: e.clientX, startY: e.clientY, grabOffsetY: e.clientY - box.getBoundingClientRect().top, moved: false, badge: null, guide: null, convert: null };
    if (mode === 'resize') { e.preventDefault(); showTip(null); }
  });

  function ensureSnapGuide(d) {
    if (!d.guide) {
      const g = document.createElement('div');
      g.className = `snap-guide ${d.kind === 'act' ? 'act' : ''}`;
      d.tr.appendChild(g);
      d.guide = g;
    }
    const rawH = (d.curE - d.curS) * PPM;
    d.guide.style.top = (y(d.curS) + (rawH <= 15 ? 0.5 : 1)) + 'px';
    if (d.mode === 'move') d.guide.style.transition = 'none';
    d.guide.style.height = (rawH <= 15 ? Math.max(12, rawH - 1) : rawH - 2) + 'px';
  }
  function clearSnapGuide(d) { if (d && d.guide) { d.guide.remove(); d.guide = null; } }
  function resetBoxVisual(d) {
    const rawH = (d.origE - d.origS) * PPM;
    d.box.style.top = (y(d.origS) + (rawH <= 15 ? 0.5 : 1)) + 'px';
    d.box.style.height = (rawH <= 15 ? Math.max(12, rawH - 1) : rawH - 2) + 'px';
    if (d.badge) { d.badge.remove(); d.badge = null; d.box.style.overflow = ''; }
    clearSnapGuide(d);
    d.box.classList.remove('moving', 'resizing', 'snapping');
  }

  function ensureEvBadge(d) {
    if (!d.badge) {
      const b = document.createElement('span');
      b.className = 'paint-badge num';
      d.box.style.overflow = 'visible';
      d.box.appendChild(b);
      d.badge = b;
    }
    const visTop = y(d.curS) - calwrap.scrollTop;
    d.badge.style.top = visTop < 24 ? '4px' : '-22px';
    d.badge.textContent = `${fm(d.curS)}–${fm(d.curE)} ${fdur(d.curE - d.curS)}`;
  }

  document.addEventListener('mousemove', e => {
    if (paint) {
      if (!paint.moved && Math.abs(e.clientY - paint.startY) >= (lab['pointer-threshold']??4)) paint.moved = true;
      if (!paint.moved) return;
      const curM = START + (e.clientY - paint.tr.getBoundingClientRect().top) / PPM;
      if (curM >= paint.anchor) {
        paint.s = paint.anchor;
        paint.e = Math.max(paint.anchor + STEP, snapCeil(curM, paint.maxEnd));
      } else {
        paint.s = snapFloor(curM, paint.anchor);
        paint.e = Math.min(paint.maxEnd, paint.anchor + STEP);
      }
      renderGhost(paint.tr, paint.kind, paint.s, paint.e, false);
      return;
    }
    if (evDrag) {
      const dx = e.clientX - evDrag.startX, dy = e.clientY - evDrag.startY;
      if (!evDrag.moved && Math.hypot(dx, dy) < (lab['pointer-threshold']??5)) return;
      if (!evDrag.moved) {
        evDrag.moved = true;
        showTip(null);
      }
      // 予定枠を実績レーンへドラッグ → 実績登録（コピー変換）
      if (evDrag.mode === 'move' && evDrag.kind === 'plan') {
        const hoverTr = trackAtPoint(e.clientX, e.clientY);
        if (hoverTr && (hoverTr.dataset.kind === 'act' || HOME_TIMELINE && evDrag.f.outlook)) {
          resetBoxVisual(evDrag);
          evDrag.box.classList.add('converting');
          document.body.classList.remove('dragging-ev', 'resizing-ev');
          document.body.classList.add('converting-ev');
          const targetDay = +hoverTr.dataset.day, dayObj = days.find(x => x.d === targetDay);
          if (dayObj.future) {
            document.body.classList.add('bad-target');
            clearGhost();
            evDrag.convert = { blocked: 'future', day: targetDay };
            return;
          }
          document.body.classList.remove('bad-target');
          const dur = evDrag.origE - evDrag.origS;
          const maxEnd = maxEndFor('act', targetDay);
          const rawStart = START + ((e.clientY - evDrag.grabOffsetY) - hoverTr.getBoundingClientRect().top) / PPM;
          const clampedDur = Math.min(dur, maxEnd - START);
          let ns = snapFloor(rawStart + STEP / 2, maxEnd - clampedDur);
          if (targetDay === evDrag.dd && Math.abs(dy) < 10 && evDrag.origE <= maxEnd) ns = evDrag.origS;
          const ne = Math.min(maxEnd, ns + clampedDur);
          evDrag.convert = { tr: hoverTr, day: targetDay, s: ns, e: ne, blocked: null };
          const preview=renderGhost(hoverTr,'act',ns,ne,false);if(preview){preview.classList.add('v68-aligned');const card=document.createElement('div');card.className='v68-drag-card';card.textContent=boxTitle(evDrag.f);preview.appendChild(card);}
          return;
        }
        if (evDrag.convert) {
          evDrag.convert = null;
          clearGhost();
          evDrag.box.classList.remove('converting');
          document.body.classList.remove('converting-ev', 'bad-target');
        }
        if (evDrag.f.outlook) {
          evDrag.box.classList.add('converting');
          document.body.classList.add('converting-ev');
          return;
        }
      }

      document.body.classList.add(evDrag.mode === 'resize' ? 'resizing-ev' : 'dragging-ev');
      evDrag.box.classList.add(evDrag.mode === 'resize' ? 'resizing' : 'moving');
      const rawDeltaMin = dy / PPM;
      const deltaMin = Math.round(rawDeltaMin / STEP) * STEP;
      // 15分グリッドに弱い磁気抵抗（粘り気）をかけて滑らかに追従させる
      const pull = (rawDeltaMin - deltaMin) * ({snap:0,follow:1,magnetic:.42}[lab['snap-mode']]??.42);
      if (evDrag.mode === 'resize') {
        evDrag.curE = Math.max(evDrag.origS + STEP, Math.min(evDrag.maxEnd, evDrag.origE + deltaMin));
        const visE = Math.max(evDrag.origS + STEP * 0.7, Math.min(evDrag.maxEnd, evDrag.curE + pull));
        const visH = (visE - evDrag.origS) * PPM;
        evDrag.box.style.top = (y(evDrag.origS) + (visH <= 15 ? 0.5 : 1)) + 'px';
        evDrag.box.style.height = (visH <= 15 ? Math.max(12, visH - 1) : visH - 2) + 'px';
      } else {
        const dur = evDrag.origE - evDrag.origS;
        const ns = Math.max(START, Math.min(evDrag.maxEnd - dur, evDrag.origS + deltaMin));
        evDrag.curS = ns;
        evDrag.curE = ns + dur;
        const visS = Math.max(START,Math.min(evDrag.maxEnd-dur,ns+(['follow','magnetic'].includes(lab['snap-mode'])?pull:0)));
        const rawH = dur * PPM;
        evDrag.box.style.top = (y(visS) + (rawH <= 15 ? 0.5 : 1)) + 'px';
        evDrag.box.style.height = (rawH <= 15 ? Math.max(12, rawH - 1) : rawH - 2) + 'px';
      }
      ensureSnapGuide(evDrag);
      ensureEvBadge(evDrag);
    }
  });

  document.addEventListener('mouseup', e => {
    if (paint) {
      const p = paint; paint = null;
      document.body.classList.remove('painting');
      const s = p.moved ? p.s : p.anchor;
      const en = p.moved ? p.e : Math.min(p.maxEnd, p.anchor + 60);
      openEntry({ kind: p.kind, day: p.dd, s, e: Math.max(s + STEP, en), edit: null });
      return;
    }
    if (evDrag) {
      const d = evDrag; evDrag = null;
      document.body.classList.remove('dragging-ev', 'resizing-ev', 'converting-ev', 'bad-target');
      d.box.classList.remove('converting');
      if (d.moved && d.convert) {
        if (d.convert.blocked === 'future') { clearGhost(); return toast('実績は今日までの日に登録します'); }
        const src = d.f;
        openEntry({
          kind: 'act',
          day: d.convert.day,
          s: d.convert.s,
          e: d.convert.e,
          id: src.id, p: src.p, ...activityAttribution(src), sourceUid: src.uid,
          cat: src.cat || (src.outlook ? '打合せ・会議' : CATS[0]),
          t: src.t || '',
          fromPlan: src,
          edit: null,
        });
        return;
      }
      if (d.moved && !d.f.outlook) {
        const changed = d.curS !== d.origS || d.curE !== d.origE;
        if (changed) pushUndo('時間の変更',false);
        d.f.s = d.curS; d.f.e = d.curE;
        if(changed&&persistEntries('時間の変更')===false){
          undoStack.pop();
          receiveHub();
          return;
        }
        clearSnapGuide(d);
        if (d.badge) { d.badge.remove(); d.badge = null; d.box.style.overflow = ''; }
        d.box.classList.remove('moving', 'resizing');
        d.box.classList.add('snapping');
        d.box.dataset.labFade=lab.fade||'off';
        const rawH = (d.curE - d.curS) * PPM;
        d.box.style.top = (y(d.curS) + (rawH <= 15 ? 0.5 : 1)) + 'px';
        d.box.style.height = (rawH <= 15 ? Math.max(12, rawH - 1) : rawH - 2) + 'px';
        setTimeout(() => {
          renderCal(); renderShelf();
        }, lab.reduced ? 0 : (lab['drop-motion']??190)*(lab.motion??100)/100);
        if (changed) toast(`${dayName(d.dd)}「${boxTitle(d.f)}」を ${fm(d.curS)}–${fm(d.curE)}（${fh((d.curE - d.curS) / 60)}）に変えました`, { undo: true });
      } else {
        clearSnapGuide(d);
      }
    }
  });

  // 枠をダブルクリック → 変更
  cal.addEventListener('dblclick', e => {
    if (e.target.closest('[data-copy-plan]')) return;
    const b = e.target.closest('.ev[data-ev]'); if (!b) return;
    const [kind, dd, i] = b.dataset.ev.split(':'), f = listOf(kind, +dd)[+i];
    if (f.outlook) return toast('Outlook予定は参照専用です。「別レコードで実績化」で登録できます');
    openEntry({ ...f, kind, day: +dd, edit: { kind, day: +dd, i: +i, uid:f.uid } });
  });

  // ---- タスクをドラッグ：上部ドロップ帯で「今日/今週やる」、予定枠でひもづけ、空きで登録 ----
  const dragSrc = () => document.querySelectorAll('#shelf .task[data-issue]').forEach(el => el.setAttribute('draggable', 'true'));
  dragSrc(); new MutationObserver(dragSrc).observe(document.getElementById('shelf'), { childList: true, subtree: true });
  let dragId = null, issueDragFloat = null;
  const v69TaskPixel=document.createElement('canvas');v69TaskPixel.width=v69TaskPixel.height=1;v69TaskPixel.style.cssText='position:fixed;left:0;top:0;pointer-events:none';document.body.appendChild(v69TaskPixel);
  // ---- 影（プレースホルダー）で位置を決める ----
  let dragPh = null, dragSrcEl = null, dragH = 56;
  const zoneInner = z => (z.matches('section.do-zone') && !z.classList.contains('do-closed')) ? z.querySelector('.do-inner') : null;
  const zoneCards = inner => [...inner.querySelectorAll(':scope > .task[data-issue]')].filter(el => el !== dragSrcEl && +el.dataset.issue !== dragId);
  function flip(inner, mutate) {
    const els = [...inner.children].filter(el => el !== dragPh);
    const before = new Map(els.map(el => [el, el.getBoundingClientRect().top]));
    mutate();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    els.forEach(el => { const dy = before.get(el) - el.getBoundingClientRect().top; if (!dy) return; el.style.transition = 'none'; el.style.transform = `translateY(${dy}px)`; requestAnimationFrame(() => { el.style.transition = 'transform .16s ease'; el.style.transform = ''; }); });
  }
  function placePh(z, y) {
    const inner = zoneInner(z);
    if (!inner) { removePh(); return; }
    if (!dragPh) { dragPh = document.createElement('div'); dragPh.className = 'do-ph'; dragPh.setAttribute('aria-hidden', 'true'); }
    const cards = zoneCards(inner);
    dragPh.style.height = (cards.length ? Math.round(cards[0].getBoundingClientRect().height) : dragH) + 'px';
    const next = cards.find(el => { const r = el.getBoundingClientRect(); return y < r.top + r.height / 2; }) || null;
    const ref = next || (cards.length ? cards[cards.length - 1].nextSibling : null);
    if (dragPh.parentElement === inner && (dragPh.nextSibling === ref || (!next && dragPh === inner.lastElementChild))) return;
    inner.querySelector(':scope > .empty')?.setAttribute('hidden', '');
    flip(inner, () => { if (next) inner.insertBefore(dragPh, next); else if (cards.length) cards[cards.length - 1].after(dragPh); else inner.appendChild(dragPh); });
  }
  function removePh() {
    if (!dragPh?.parentElement) return;
    const inner = dragPh.parentElement;
    flip(inner, () => dragPh.remove());
    inner.querySelector(':scope > .empty')?.removeAttribute('hidden');
  }
  function phIndex() {
    if (!dragPh?.parentElement) return null;
    let i = 0; for (const el of dragPh.parentElement.children) { if (el === dragPh) return i; if (el.matches('.task[data-issue]') && el !== dragSrcEl && +el.dataset.issue !== dragId) i++; }
    return i;
  }
  function endIssueDrag() {
    if (dragId != null && !entry) clearGhost();
    dragId = null;
    issueDragFloat?.remove();
    issueDragFloat = null;
    if (dragPh) { dragPh.remove(); dragPh = null; }
    if (dragSrcEl) { dragSrcEl.classList.remove('drag-src'); dragSrcEl = null; }
    document.querySelectorAll('.do-inner > .empty[hidden]').forEach(x => x.removeAttribute('hidden'));
    document.body.classList.remove('dragging-issue');
    document.querySelectorAll('.drop-ok').forEach(x => x.classList.remove('drop-ok'));
  }
  document.addEventListener('dragstart', e => {
    const source = e.target.closest('#shelf .task[data-issue]');
    if (!source) return;
    if (!editableViewer()) {
      e.preventDefault();
      return;
    }
    dragId = +source.dataset.issue;
    dragH = Math.round(source.getBoundingClientRect().height);
    if (source.closest('.do-inner')) {
      dragSrcEl = source;
      requestAnimationFrame(() => {
        if (dragSrcEl !== source) return;
        if (!dragPh) {
          dragPh = document.createElement('div');
          dragPh.className = 'do-ph';
          dragPh.setAttribute('aria-hidden', 'true');
        }
        dragPh.style.height = dragH + 'px';
        source.before(dragPh);
        source.classList.add('drag-src');
      });
    }
    try { e.dataTransfer.setDragImage(v69TaskPixel, 0, 0); } catch (_) {}
    e.dataTransfer.setData('text/plain', String(dragId));
    e.dataTransfer.effectAllowed = 'all';
    issueDragFloat = document.createElement('div');
    issueDragFloat.className = 'v71-touch-float';
    issueDragFloat.textContent = `#${dragId} ${issues[dragId]?.t || ''}`;
    issueDragFloat.hidden = true;
    document.body.append(issueDragFloat);
    document.body.classList.add('dragging-issue');
    showTip(null);
  });
  document.addEventListener('dragend', endIssueDrag);
  window.addEventListener('blur', endIssueDrag);
  document.getElementById('dropDock')?.addEventListener('click', endIssueDrag);

  document.addEventListener('dragover', e => {
    if (dragId == null) return;
    const z = e.target.closest('[data-do-drop]');
    if (!z) { removePh(); return; }
    if (!dragPh || !z.contains(dragPh)) removePh();
    placePh(z, e.clientY);
    document.querySelectorAll('.drop-ok').forEach(x => { if (x !== z) x.classList.remove('drop-ok'); });
    if (z.classList.contains('drop-slot')) z.classList.add('drop-ok'); // 枠全体は色付けしない（影で位置を示す）
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  });
  document.addEventListener('drop', e => {
    const z = e.target.closest('[data-do-drop]');
    if (!z) return;
    const id = +(e.dataTransfer.getData('text/plain') || dragId);
    const idx = (dragPh && z.contains(dragPh)) ? phIndex() : null;
    e.preventDefault();
    endIssueDrag();
    if (!id) return;
    window.__placedDrop = idx != null;
    try { setDoBucket(id, z.dataset.doDrop, idx); } finally { window.__placedDrop = false; }
  });
  const dropTarget = e => { const b = e.target.closest('.ev[data-ev]'); if (b) return { box: b }; const tr = e.target.closest('.track[data-kind]'); return tr ? { track: tr } : null; };
  cal.addEventListener('dragover', e => {
    if (dragId == null || onlyActual()) return; const t = dropTarget(e); document.querySelectorAll('.drop-ok').forEach(x => x.classList.remove('drop-ok'));
    if (!t) { clearGhost(); window.__calDrop = null; return; }
    if (t.box) { const [kind, dd, i] = t.box.dataset.ev.split(':'); const f = listOf(kind, +dd)[+i]; if (kind !== 'plan' || f.outlook) return; t.box.classList.add('drop-ok'); }
    else {
      const day = days.find(d => d.d === +t.track.dataset.day), kind = t.track.dataset.kind, dd = +t.track.dataset.day;
      if (kind === 'act' && day.future) { clearGhost(); return; }
      const maxEnd = maxEndFor(kind, dd), rawM = START + (e.clientY - t.track.getBoundingClientRect().top) / PPM;
      if (kind === 'act' && isTodayDay(dd) && rawM >= maxEnd) { clearGhost(); return; }
      const s = snapFloor(rawM, maxEnd - STEP), en = Math.min(maxEnd, s + 60);
      if (!pinnedGhost || pinnedGhost.parentElement !== t.track || pinnedGhost.dataset.s !== String(s)) {
        const g = renderGhost(t.track, kind, s, en, false);
        if (g) { g.dataset.s = String(s); g.classList.add('dnd','v68-aligned'); const tt = document.createElement('div'); tt.className = 'v68-drag-card'; tt.textContent = `#${dragId} ${issues[dragId]?.t || ''}`; g.appendChild(tt); }
      }
      window.__calDrop = { track: t.track, kind, dd, s, e: en };
    }
    if (t.box) { clearGhost(); window.__calDrop = null; }
    e.preventDefault(); e.dataTransfer.dropEffect = 'link';
  });
  cal.addEventListener('drop', e => {
    const id = +(e.dataTransfer.getData('text/plain') || dragId); const t = dropTarget(e); e.preventDefault(); endIssueDrag(); if (!id || !t || !editableViewer() || !issues[id]) return;
    if(onlyActual())return toast('作業予定は「1列統合」で配置できます');
    if (t.box) {
      const [kind, dd, i] = t.box.dataset.ev.split(':'), f = listOf(kind, +dd)[+i];
      if(kind !== 'plan' || f.outlook) return;
      pushUndo('予定のタスク変更',false);
      const before=f.id;f.id=id;f.p=issues[id].p;
      if(persistEntries('予定のタスク変更')===false){undoStack.pop();receiveHub();return;}
      renderCal();renderShelf();
      return toast(before && before !== id ? `予定「${boxTitle(f)}」のひもづけを #${before} から #${id} に変えました` : `予定「${boxTitle(f)}」を #${id} ${issues[id].t} にひもづけました`);
    }
    const dd = +t.track.dataset.day, kind = t.track.dataset.kind;
    const pos = window.__calDrop && window.__calDrop.track === t.track ? window.__calDrop : null; window.__calDrop = null;
    if (!pos) return toast(`実績は今の時刻（${fm(NOW)}）までにしてください`);
    // 影を置いた位置・長さのまま入力画面を開く
    openEntry({ kind, day: dd, s: pos.s, e: pos.e, id, cat: CATS[0], t: '', edit: null });
  });

  document.addEventListener('dragover', e => {
    if (!issueDragFloat) return;
    issueDragFloat.hidden = lab.ghost==='off'||cal.contains(e.target) && e.defaultPrevented;
    const point = localPoint(e.clientX, e.clientY);
    issueDragFloat.style.left = (point.x+(lab['ghost-offset']??0)) + 'px';
    issueDragFloat.style.top = point.y + 'px';
    if (cal.contains(e.target) || e.defaultPrevented) return;
    // Let the browser show a move cursor while crossing the panes.
    // Only the existing calendar and planning drop handlers change records.
    clearGhost();
    window.__calDrop = null;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'move';
  });

  // ---- ティップ（ホバーとフォーカス） ----
  const tipEl = document.getElementById('tip');
  let tipTimer, tipTarget;
  function showTip(t) {
    if(t===tipTarget) return;
    tipTarget=t;
    clearTimeout(tipTimer);
    const delay=t?lab['tip-enter']:lab['tip-exit'];
    if(delay) tipTimer=setTimeout(()=>drawTip(t),delay);
    else drawTip(t);
  }
  function drawTip(t) {
    if (!t || paint || (evDrag && evDrag.moved)) { tipEl.classList.remove('show'); return; }
    const o = JSON.parse(t.dataset.tip);
    tipEl.className = 'tip' + (o.late ? ' late' : '');
    tipEl.innerHTML = `<div class="th"><b>${esc(o.t)}</b>${o.sub ? `<div class="sub">${esc(o.sub)}</div>` : ''}</div>` +
      ((o.rows || []).length ? `<dl>${o.rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>` : '') +
      ((o.flags || []).length ? `<div class="flags">${o.flags.map(([c, l]) => `<span class="pill ${c}">${esc(l)}</span>`).join('')}</div>` : '');
    const r = t.getBoundingClientRect(); tipEl.classList.add('show');
    const w = tipEl.offsetWidth, h = tipEl.offsetHeight;
    const start = localPoint(r.left, r.top);
    let left = start.x + r.width + 8;
    if (left + w > window.innerWidth - 8) left = start.x - w - 8;
    tipEl.style.left = Math.max(8, left) + 'px';
    tipEl.style.top = Math.min(window.innerHeight - h - 8, Math.max(8, start.y)) + 'px';
  }
  document.addEventListener('mouseover', e => showTip(e.target.closest('[data-tip]')));
  document.addEventListener('mouseout', e => {if(!e.relatedTarget?.closest?.('[data-tip]'))showTip(null);});
  document.addEventListener('focusin', e => showTip(e.target.closest('[data-tip]')));
  document.addEventListener('focusout', () => showTip(null));

  // ---- 切替 ----
  document.querySelectorAll('header.app .tabs, .toolbar .seg:not(.nav)').forEach(g => syncSegThumb(g));
  document.querySelectorAll('.seg, .tabs').forEach(g => g.addEventListener('click', e => {
    const b = e.target.closest('button'); if (!b || g.classList.contains('nav')) return;
    g.querySelectorAll('button').forEach(x => x.classList.toggle('on', x === b));
    if (g.classList.contains('seg')) syncSegThumb(g);
  }));
  window.addEventListener('resize', () => {
    syncSegThumb(shelf.querySelector('.stabs'));
    document.querySelectorAll('header.app .tabs, .toolbar .seg:not(.nav)').forEach(g => syncSegThumb(g));
    if (dlg.classList.contains('show')) syncSegThumb(dlg.querySelector('.ekind'));
  });
  document.querySelectorAll('.mockbar [data-mode]').forEach(b => b.onclick = () => {
    document.body.classList.toggle('legacy', b.dataset.mode === 'legacy');
    document.querySelectorAll('.mockbar [data-mode]').forEach(x => x.classList.toggle('on', x === b));
  });
  const FONT_CLASSES = ['font-orig', 'font-os', 'font-inter-biz', 'font-inter-ibm'];
  function applyFontPreset(cls) {
    const target = FONT_CLASSES.includes(cls) ? cls : 'font-inter-biz';
    document.body.classList.remove(...FONT_CLASSES);
    document.body.classList.add(target);
    document.querySelectorAll('.mockbar [data-font]').forEach(x => x.classList.toggle('on', x.dataset.font === target));
    localStorage.setItem('mock.cal.v20.font', target);
    setTimeout(() => {
      syncSegThumb(shelf.querySelector('.stabs'));
      document.querySelectorAll('header.app .tabs, .toolbar .seg:not(.nav)').forEach(g => syncSegThumb(g));
    }, 40);
  }
  document.querySelectorAll('.mockbar [data-font]').forEach(b => b.onclick = () => applyFontPreset(b.dataset.font));
  applyFontPreset((()=>{try{return localStorage.getItem('mock.cal.v20.font')||'font-inter-ibm'}catch{return 'font-inter-ibm'}})());

  const TODAY_CLASSES = ['today-frame', 'today-tint', 'today-elev', 'today-min'];
  function applyTodayStyle(cls) {
    const target = TODAY_CLASSES.includes(cls) ? cls : 'today-tint';
    document.body.classList.remove(...TODAY_CLASSES);
    document.body.classList.add(target);
    document.querySelectorAll('.mockbar [data-today]').forEach(x => x.classList.toggle('on', x.dataset.today === target));
    localStorage.setItem('mock.cal.v21.today', target);
  }
  document.querySelectorAll('.mockbar [data-today]').forEach(b => b.onclick = () => applyTodayStyle(b.dataset.today));
  applyTodayStyle('today-min');

  // The Hub is the only data store. Local lists are projections of one person and one week.
  function withHubWrite(fn){hubWriting++;try{return fn();}finally{hubWriting--;}}
  function defaultProject(){
    const state=hubState(), person=peopleList().find(p=>p.name===activeUser());
    const ps=allProjects().filter(p=>canReadProject(p.id));
    if(state.settings?.indirectProject!=null&&canReadProject(state.settings.indirectProject))return state.settings.indirectProject;
    return ps.find(p=>/月次|ルーチン|定常|部署業務/.test(p.name)&&(!person?.dept||p.dept===person.dept||p.name.includes(person.dept)))?.id
      ??ps.find(p=>/月次|ルーチン|定常|部署業務/.test(p.name))?.id
      ??state.rows?.find(r=>r.who===activeUser()&&canReadProject(r.p))?.p
      ??ps[0]?.id ?? projects[0]?.name;
  }
  function projectOptionsByName(selected){
    const ps=HUB?allProjects().filter(p=>canReadProject(p.id)):projects;
    return ps.map(p=>`<option value="${esc(p.name)}" ${p.name===selected?'selected':''}>${esc(p.name)}</option>`).join('');
  }
  function projectOptionsById(selected,allowRestricted=false){
    const ps=HUB?allProjects().filter(p=>allowRestricted||canReadProject(p.id)):projects.map(p=>({...p,id:p.name}));
    return '<option value="">登録先を選択</option>'+ps.map(p=>`<option value="${esc(p.id)}" ${String(p.id)===String(projectId(selected))?'selected':''}>${esc(p.name)}</option>`).join('');
  }
  function availableViewers(){
    const people=peopleList();if(!HUB||!people.length)return[{name:activeUser(),dept:''}];
    const actor=people.find(person=>person.name===HUB.who());
    if(actor?.manager&&!actor.managedDepts?.length&&actor.dept){
      return people.filter(person=>person.name===HUB.who()||person.dept===actor.dept);
    }
    return HUB.managedPeople();
  }
  function viewerOptionsHtml(){
    const ps=availableViewers(), actor=HUB?.who?.()||activeUser();
    let html=`<option value="${esc(actor)}" ${activeUser()===actor?'selected':''}>自分 · ${esc(actor)}</option>`;
    const deps=[...new Set(ps.filter(p=>p.name!==actor).map(p=>p.dept||'管理対象'))];
    for(const dep of deps)html+=`<optgroup label="${esc(dep)}">${ps.filter(p=>p.name!==actor&&(p.dept||'管理対象')===dep).map(p=>`<option value="${esc(p.name)}" ${activeUser()===p.name?'selected':''}>${esc(p.name)}</option>`).join('')}</optgroup>`;
    return html;
  }
  function viewerContext(){const p=peopleList().find(p=>p.name===activeUser());return `${p?.dept||''}${p?.dept?' · ':''}${editableViewer()?'本人の仕事・予定・実績':'管理対象者の記録を閲覧'}`;}
  function switchViewer(name){
    if(HUB&&!availableViewers().some(p=>p.name===name))return;
    closeEntry();closeTicketModal();quickForm=null;issueQuery='';viewer=name;receiveHub();
    try{localStorage.setItem('newgantt.cal.viewer',viewer);}catch{}
  }
  function mapIssue(row){
    const v=asList(hubState().versions).find(v=>String(v.id)===String(row.v)||v.name===row.v);
    const data={p:row.p,proj:projectName(row.p),ver:v?.name||null,t:row.subject||'',who:row.who||'',requester:row.requester||'',dueIso:row.d||'',due:isoToShortDue(row.d||''),mine:'—',pl:0,ac:0,est:row.est??null,status:row.status||'新規',done:row.done??0};
    issues[+row.id]=data;data.late=dueSection(row.id)==='overdue'&&data.status!=='完了';return data;
  }
  function createHubIssue(fields){
    if(HUB){let row;withHubWrite(()=>{row=HUB.addIssue(fields);});if(row){mapIssue(row);return row;}return null;}
    const row={id:nextIssueId++,...fields};issues[row.id]={proj:projectName(row.p),p:row.p,ver:null,t:row.subject,who:row.who,requester:row.requester,due:isoToShortDue(row.d),dueIso:row.d,mine:'—',pl:0,ac:0,est:row.est,status:row.status,done:row.done};return row;
  }
  function rebuildProjects(){
    if(!HUB)return;
    const src=allProjects(), nodes=new Map(src.map(p=>[String(p.id),{name:p.name,color:p.color||'#7a8fa8',children:[],id:p.id}]));
    projects.splice(0,projects.length);
    for(const p of src){const n=nodes.get(String(p.id)), par=nodes.get(String(p.parent??p.parentId??''));if(par&&par!==n)par.children.push(n);else projects.push(n);}
    for(const k of Object.keys(versionDefs))delete versionDefs[k];
    for(const v of asList(hubState().versions))versionDefs[v.name]={due:v.due||v.d||'—',closed:!!v.closed};
  }
  function rebuildDays(){
    days.splice(0,days.length,...Array.from({length:7},(_,i)=>{const date=isoAdd(currentWeekStart,i),d=new Date(date+'T12:00:00Z');return {date,d:d.getUTCDate(),w:'日月火水木金土'[d.getUTCDay()],today:date===FIXED_TODAY,future:date>FIXED_TODAY,off:d.getUTCDay()===0||d.getUTCDay()===6};}));
  }
  function refreshEntryMarks(){
    const all=HUB?(hubState().entries||[]).filter(f=>f.user===activeUser()):Object.values(acts).flat();
    for(const list of Object.values(plans))for(const f of list){const linked=all.filter(a=>a.kind==='act'&&a.sourceUid&&a.sourceUid===f.uid);f.linked=linked.reduce((n,a)=>n+(a.e-a.s)/60,0);f.logged=linked.length>0;}
    for(const k of Object.values(issues)){k.pl=0;k.ac=0;}
    for(const f of all){if(f.id&&issues[f.id])issues[f.id][f.kind==='act'?'ac':'pl']+=(f.duration!=null?+f.duration:(f.e-f.s)/60);}
  }
  function receiveHub(){
    if(!HUB||hubWriting||hubApplying)return;
    const state=hubState(), actor=HUB.who();hubApplying=true;
    try{
      if(lastHubActor&&lastHubActor!==actor){viewer=actor;quickForm=null;undoStack.splice(0);closeEntry();closeTicketModal();}
      lastHubActor=actor;
      if(!availableViewers().some(p=>p.name===viewer))viewer=actor;
      rebuildProjects();rebuildDays();
      const cats=new Set([...CATS,...(state.entries||[]).map(f=>f.cat),...(state.inputTemplates||[]).map(t=>t.cat),state.settings?.defaultActivity].filter(Boolean));CATS.splice(0,CATS.length,...cats);
      for(const id of Object.keys(issues))delete issues[id];
      for(const row of state.rows||[])if(canReadIssue(row.id))mapIssue(row);
      nextIssueId=Math.max(1237,...(state.rows||[]).map(r=>+r.id+1));
      for(const k of Object.keys(plans))delete plans[k];for(const k of Object.keys(acts))delete acts[k];
      const byDate=new Map(days.map(d=>[d.date,d]));
      for(const raw of state.entries||[]){if(raw.user!==activeUser()||!byDate.has(raw.date)||raw.granularity==='week'||raw.granularity==='day')continue;const d=byDate.get(raw.date), list=raw.kind==='act'?acts:plans;(list[d.d]??=[]).push({...raw,p:raw.p??issues[raw.id]?.p});}
      for(const lists of [plans,acts])for(const list of Object.values(lists))list.sort((a,b)=>a.s-b.s||a.e-b.e);
      const t=state.todo?.[activeUser()]||{};
      doLists.today=(t.today||[]).map(Number).filter(id=>issues[id]);doLists.week=(t.week||[]).map(Number).filter(id=>issues[id]&&!doLists.today.includes(id));favList=(t.fav||[]).map(Number).filter(id=>issues[id]);
      refreshEntryMarks();
      if(!allProjects().some(p=>p.name===lastQuickProj))lastQuickProj=projectName(defaultProject());
      document.body.classList.toggle('read-only-view',!editableViewer());
      renderCal();renderShelf();
      const av=document.querySelector('header.app .avatar');if(av){av.textContent=actor.split(' ')[0];av.title=actor;}
      if(entry&&dlg.classList.contains('show')){const selected=document.getElementById('eI')?.value;const sel=document.getElementById('eI');if(sel&&canReadEntry(entry)){sel.innerHTML=issueSelectOptionsHtml(selected);sel.value=selected;}syncOpenIssueBtn();renderIssueUpdateFields();}
    }finally{hubApplying=false;}
  }
  function currentEntries(){
    const out=[];
    const saved=new Map((hubState().entries||[]).filter(entry=>entry.user===activeUser()).map(entry=>[entry.uid,entry]));
    for(const d of days)for(const kind of ['plan','act'])for(const f of (kind==='plan'?plans:acts)[d.d]||[]){
      out.push({...saved.get(f.uid),uid:f.uid||(f.uid=uid()),kind,date:d.date||dateForDay(d.d),user:activeUser(),p:f.id?issues[f.id]?.p??f.p:f.p,id:f.id||null,s:+f.s,e:+f.e,cat:f.cat||'',...activityAttribution(f),t:f.t||'',...(f.outlook?{outlook:true}:{}),...(f.calendarRoutine?{calendarRoutine:true}:{}),...(f.sourceUid?{sourceUid:f.sourceUid}:{}),...(f.ind?{ind:true}:{}),...(f.quantity!=null?{quantity:f.quantity,unit:f.unit}:{})});
    }
    return out;
  }
  function persistEntries(label){
    if(!HUB||!bridgeReady||hubApplying||!editableViewer())return;
    const dates=new Set(days.map(d=>d.date));
    const outside=(hubState().entries||[]).filter(f=>f.user===activeUser()&&(!dates.has(f.date)||f.granularity==='day'||f.granularity==='week'));
    const saved=withHubWrite(()=>HUB.setEntries(activeUser(),[...outside,...currentEntries()],label));
    if(saved!==false)refreshEntryMarks();
    return saved;
  }
  function persistTodo(label){
    if(!HUB||!bridgeReady||hubApplying||!editableViewer())return;
    const old=hubState().todo?.[activeUser()]||{}, keepUnknown=key=>(old[key]||[]).map(Number).filter(id=>!issues[id]);
    const next={today:[...keepUnknown('today'),...doLists.today],week:[...keepUnknown('week'),...doLists.week],fav:[...keepUnknown('fav'),...favList]};
    withHubWrite(()=>HUB.setTodo(activeUser(),next,label));
  }
  function findEditedEntry(){
    if(!entry?.edit)return null;
    const id=entry.edit.uid||entry.uid;
    if(id&&HUB)return(hubState().entries||[]).find(f=>f.uid===id&&f.user===activeUser());
    return listOf(entry.edit.kind,entry.edit.day)[entry.edit.i]||null;
  }
  function entryScope(){
    const id=+document.getElementById('eI')?.value||0;
    const scopeType=id?'project':document.getElementById('eScope')?.value||'project';
    const scopeId=scopeType==='group'?(entry.scopeType==='group'?entry.scopeId:HUB.activity.dept()):String(issues[id]?.p||document.getElementById('eProj')?.value||entry.p||'');
    return {id,scopeType,scopeId};
  }
  function syncEntryProject(){
    if(!entry)return;
    const {id,scopeType}=entryScope(),sel=document.getElementById('eProj'),scope=document.getElementById('eScope'),note=document.getElementById('eProjNote');
    if(!sel)return;
    const readOnly=!editableViewer()||!canReadEntry(entry);
    scope.disabled=!!id||readOnly;
    if(id)scope.value='project';
    sel.disabled=!!id||scopeType==='group'||readOnly;
    if(id&&issues[id])sel.value=String(issues[id].p);
    note.textContent=id?'タスクの所属プロジェクトを使用します。':'';
  }
  function syncActivityCategory(preferred){
    const select=document.getElementById('eC');
    if(!select)return;
    if(!canReadEntry(entry)){select.innerHTML='<option>詳細の閲覧権限なし</option>';return;}
    const {scopeType,scopeId,id}=entryScope(), prev=preferred ?? select.selectedOptions[0]?.textContent;
    const allowed=id?HUB.activity.data().catalog.map(c=>({activityId:c.id,cat:c.name})):HUB.activity.cards(scopeType,scopeId);
    if((entry.uid||entry.sourceUid)&&entry.scopeType===scopeType&&String(entry.scopeId)===String(scopeId)&&!allowed.some(c=>c.activityId===entry.activityId)){
      allowed.unshift({activityId:entry.activityId||'',cat:entry.cat||'未分類'});
    }
    select.innerHTML=allowed.map(c=>`<option value="${esc(c.activityId)}">${esc(c.cat)}</option>`).join('');
    const selected=allowed.find(c=>c.cat===prev)||(!prev&&entry.uid&&allowed.find(c=>c.activityId===''))||allowed.find(c=>c.cat===hubState().settings.defaultActivity)||allowed[0];
    select.value=selected?.activityId||'';
    v59Qty();
  }
  function syncEntryKind(){
    if(!entry)return;const date=document.getElementById('eDate')?.value||entry.date;
    const actBtn=dlg.querySelector('[data-k="act"]');if(actBtn)actBtn.disabled=date>FIXED_TODAY||!editableViewer();
    const when=dlg.querySelector('.when');if(when)when.textContent=dateLabel(date);
    const day=days.find(d=>d.date===date);if(day)entry.day=day.d;clearGhost();syncGhostFromDlg();
  }
  function formValues(){
    const {id,scopeType,scopeId}=entryScope(), category=document.getElementById('eC');
    return {kind:entry.kind,date:document.getElementById('eDate')?.value||entry.date,user:activeUser(),
      p:scopeType==='group' ? entry.scopeType==='group'&&entry.p||defaultProject() : projectId(scopeId),
      id:id||null,scopeType,scopeId,activityId:category?.value||null,
      s:+document.getElementById('eS')?.value,e:+document.getElementById('eE')?.value,
      cat:category?.selectedOptions[0]?.textContent||'',t:joinWorkComment(document.getElementById('eT')?.value||'',document.getElementById('eContent')?.value||'')};
  }
  function saveEntry(){
    if(!entry||entry.outlook||!editableViewer())return;
    const f=formValues();
    const gran=document.getElementById('eGran')?.value||'time';f.granularity=gran;const q=document.getElementById('eQty')?.value;if(q!==''&&q!=null&&!document.getElementById('eQtyWrap').hidden){f.quantity=+q;f.unit='件';}
    if(gran!=='time'){f.duration=+document.getElementById('eHours').value;f.s=null;f.e=null;if(!(f.duration>0))return toast('工数を入力してください');if(gran==='week'){if(f.kind==='act')return toast('実績は日付を指定してください');f.date=weekOf(f.date);}}
    if(!f.date)return toast('日付を指定してください');
    if(gran==='time'&&(!Number.isFinite(f.s)||!Number.isFinite(f.e)||f.s<0||f.e>1440||f.e<=f.s))return toast('開始・終了時刻を確認してください');
    const stillRoutine=entry.calendarRoutine&&f.kind==='act'&&!f.id;
    if(f.kind==='act'&&!stillRoutine&&(f.date>FIXED_TODAY||(gran==='time'&&f.date===FIXED_TODAY&&f.e>NOW)))return toast(`実績は${FIXED_TODAY} ${fm(NOW)}までの時刻に登録してください`);
    if(f.p==null||f.p===''){document.getElementById('eProj')?.focus();return toast('工数の登録先プロジェクトを選択してください');}
    if(f.scopeType==='project'&&!canReadProject(f.p))return toast('このプロジェクトへの登録権限がありません');
    if(!f.id&&!splitWorkComment(f.t).title.trim()){document.getElementById('eT')?.focus();return toast('定常活動にはタイトルを入力してください');}
    const old=findEditedEntry();
    if(entry.edit&&!old)return toast('この記録は変更されています。閉じて開き直してください');
    f.uid=old?.uid||entry.uid||uid();
    const source=entry.sourceUid||entry.fromPlan?.uid||old?.sourceUid;
    if(f.kind==='act'&&source){
      // Another window or earlier conversion may have saved this source meanwhile.
      const actuals=HUB?(hubState().entries||[]).filter(x=>x.user===activeUser()&&x.kind==='act'):Object.values(acts).flat();
      const prior=!old&&actuals.find(x=>x.sourceUid===source);
      if(prior){
        const day=days.find(d=>d.date===prior.date);
        openEntry({...prior,kind:'act',day:day?.d||+prior.date.slice(-2),existingSource:true,edit:{kind:'act',day:day?.d||+prior.date.slice(-2),uid:prior.uid}});
        return toast('この予定の実績は登録済みです。登録済みの内容を開きました');
      }
      f.sourceUid=source;
    }
    if(old?.ind&&!f.id)f.ind=true;
    if(stillRoutine)f.calendarRoutine=true;
    const label=old?'予定・実績の変更':'予定・実績の登録';pushUndo(label,false);
    const stVal=document.getElementById('eStatus')?.value, comment=document.getElementById('eIssueComment')?.value;
    if(HUB){
      const all=(hubState().entries||[]).filter(x=>x.user===activeUser()&&x.uid!==f.uid);all.push(f);
      const saved=withHubWrite(()=>HUB.batch(label,()=>{
        if(HUB.setEntries(activeUser(),all,label)===false)return false;
        if(f.kind==='act'&&f.id){
          if(stVal)HUB.updateIssue(f.id,{status:stVal},'実績登録時のタスク更新');
          if(comment?.trim())HUB.addComment(f.id,comment);
        }
        return true;
      }));
      if(saved===false){undoStack.pop();return;}
    }else{
      if(old){const l=listOf(entry.edit.kind,entry.edit.day),i=l.indexOf(old);if(i>=0)l.splice(i,1);}listOf(f.kind,+f.date.slice(-2)).push(f);
    }
    const title=boxTitle(f);closeEntry();if(HUB)receiveHub();else{renderCal();renderShelf();}
    toast(`${dateLabel(f.date)} の${f.kind==='act'?'実績':'予定'}「${title}」を${old?'保存':'登録'}しました`,{undo:true});
  }
  function deleteEntry(){
    if(!editableViewer())return;
    const old=findEditedEntry();
    if(!old||old.outlook)return;
    pushUndo('予定・実績の削除',false);
    if(HUB){
      const entries=(hubState().entries||[]).filter(entry=>entry.user===activeUser()&&entry.uid!==old.uid);
      if(!withHubWrite(()=>HUB.setEntries(activeUser(),entries,'予定・実績の削除'))){undoStack.pop();return;}
    }else{const l=listOf(entry.edit.kind,entry.edit.day),i=l.indexOf(old);if(i>=0)l.splice(i,1);}
    closeEntry();if(HUB)receiveHub();else{renderCal();renderShelf();}toast('削除しました',{undo:true});
  }
  function copyEntry(){
    if(!entry||!editableViewer())return;const f=formValues();
    const d=days.find(d=>d.date===f.date);closeEntry();
    openEntry({...f,uid:null,day:d?.d||+f.date.slice(-2),edit:null,copied:true});
  }
  function getEntryTemplates(){
    const actor=HUB?.who?.()||activeUser();
    const own=(hubState().inputTemplates||[]).filter(t=>(!t.owner||t.owner===actor)&&canReadProject(t.p));
    if(own.length)return own.map((t,i)=>({...t,uid:t.uid||'input-template-'+i,minutes:t.minutes||30,p:t.p??defaultProject()}));
    return [{uid:'phone-default',name:'電話・来客の対応',p:defaultProject(),cat:'電話・来客対応',t:'電話・来客の対応',minutes:15},{uid:'meeting-default',name:'課内の定例会議',p:defaultProject(),cat:'打合せ・会議',t:'課内の定例会議',minutes:30}];
  }
  function renderPalette(){
    return `<section class="group palette"><h3>タスク外・入力定型<button type="button" class="qadd" data-open-templates>管理</button></h3>${getEntryTemplates().slice(0,6).map(t=>`<button type="button" class="pal" data-entry-template="${esc(t.uid)}"><i style="background:var(--act-line)"></i><span>${esc(t.name)}</span><small>${t.minutes}分</small></button>`).join('')}</section>`;
  }
  function applyEntryTemplate(id){
    const t=getEntryTemplates().find(t=>t.uid===id);if(!t||!entry)return;
    const sel=document.getElementById('eI');sel.value='';document.getElementById('eProj').value=String(t.p??defaultProject());
    document.getElementById('eScope').value=t.scopeType || (+t.p===+defaultProject()?'group':'project');
    syncActivityCategory(t.cat);setEntryComment(t.t);
    const start=+document.getElementById('eS').value, end=Math.min(1440,start+t.minutes);document.getElementById('eE').innerHTML=timeOpts(end,STEP);
    syncEntryProject();syncOpenIssueBtn();renderIssueUpdateFields();syncGhostFromDlg();
  }
  function saveEntryTemplate(){
    if(!entry||!HUB||!editableViewer())return;const f=formValues();
    if(!f.p)return toast('プロジェクトを選択してください');
    const name=splitWorkComment(f.t).title.trim()||f.cat||'作業';const st=hubState();st.inputTemplates??=[];
    const owner=HUB.who(),list=st.inputTemplates;const existing=list.find(t=>t.name===name&&t.owner===owner);
    const t={uid:existing?.uid||uid(),owner,name,p:f.p,...activityAttribution(f),cat:f.cat,t:f.t,minutes:Math.max(15,f.e-f.s)};
    if(existing)Object.assign(existing,t);else list.push(t);
    withHubWrite(()=>{HUB.save();HUB.notify('calendar-template');});renderShelf();
    const sel=document.getElementById('eTemplate');sel.innerHTML='<option value="">入力定型を使う…</option>'+getEntryTemplates().map(t=>`<option value="${esc(t.uid)}">${esc(t.name)}</option>`).join('');
    toast(`入力定型「${name}」を保存しました`);
  }
  function updateCalendarChrome(){
    const range=document.querySelector('.toolbar .range');if(range)range.innerHTML=calendarUnit==='day'?`${dateLabel(selectedDayISO)}<small>${selectedDayISO.slice(0,4)}年</small>`:`${dateLabel(currentWeekStart).replace(/（.*）/,'')} – ${dateLabel(isoAdd(currentWeekStart,6))}<small>${currentWeekStart.slice(0,4)}年</small>`;
    const mid=document.querySelector('.seg.nav .mid');if(mid)mid.textContent=calendarUnit==='day'?'今日':'今週';
    const unit=document.querySelector('.toolbar .seg[aria-label="表示単位"]');if(unit){unit.querySelectorAll('button').forEach(b=>{const selected=b.textContent.trim()===(calendarUnit==='day'?'日':'週');b.classList.toggle('on',selected);b.setAttribute('aria-pressed',String(selected));});syncSegThumb(unit);}
    const ds=shownCalendarDays();
    const foot=document.querySelector('.foot');const spans=[...foot.querySelectorAll(':scope > span')];
    const planH=ds.reduce((n,d)=>n+dayPlan(d),0)+(calendarUnit==='week'?v59Unscheduled('week',currentWeekStart,'plan').reduce((n,f)=>n+(+f.duration||0),0):0),actH=ds.reduce((n,d)=>n+dayAct(d),0),capacity=ds.filter(d=>!d.off).length*7.5;
    if(spans[0])spans[0].innerHTML=`${calendarUnit==='day'?'この日の':'この週の'}予定 <b class="num">${fh(planH)}</b> / 容量 <b class="num">${fh(capacity)}</b>`;
    if(spans[1])spans[1].innerHTML=`実績 <b class="num">${fh(actH)}</b>`;
    const status=document.getElementById('outlookStatus');const n=Object.values(plans).flat().filter(f=>f.outlook).length;if(status)status.innerHTML=`<span class="dot"></span>Outlook ${n}件`;
  }
  function movePeriod(delta){
    closeEntry();
    if(!delta){currentWeekStart=weekOf(FIXED_TODAY);selectedDayISO=FIXED_TODAY;}
    else if(calendarUnit==='day'){selectedDayISO=isoAdd(selectedDayISO,delta);currentWeekStart=weekOf(selectedDayISO);}
    else{currentWeekStart=isoAdd(currentWeekStart,delta*7);selectedDayISO=currentWeekStart===weekOf(FIXED_TODAY)?FIXED_TODAY:currentWeekStart;}
    receiveHub();
  }
  function activateCalendar(){
    if(calendarActivateQueued)return;
    calendarActivateQueued=true;
    requestAnimationFrame(()=>{
      calendarActivateQueued=false;
      if(calwrap.clientHeight<=0)return;
      calwrap.scrollTo({top:calendarActivated?calendarScrollPosition:y(DEFAULT_VIEW_START),behavior:'instant'});
      calendarScrollPosition=calwrap.scrollTop;
      calendarActivated=true;
    });
  }
  calwrap.addEventListener('scroll',()=>{if(calendarActivated&&calwrap.clientHeight>0)calendarScrollPosition=calwrap.scrollTop;},{passive:true});
  shelf.addEventListener('input',e=>{if(e.target.id==='qTitle'&&quickForm)quickForm.title=e.target.value;if(e.target.id==='shelfSearch'){issueQuery=e.target.value;const pos=e.target.selectionStart;renderShelf();const q=document.getElementById('shelfSearch');q.focus();q.setSelectionRange(pos,pos);}});
  shelf.addEventListener('dblclick',e=>{const card=e.target.closest('.task[data-issue]');if(card&&!e.target.closest('button'))openTicketModal(+card.dataset.issue);});
  shelf.addEventListener('click',e=>{
    if(e.target.closest('[data-open-templates]'))return HUB?.openPanel('templates',{user:activeUser()});
    const b=e.target.closest('[data-entry-template]');if(!b||!editableViewer())return;
    const t=getEntryTemplates().find(t=>t.uid===b.dataset.entryTemplate);if(!t)return;
    if(!days.some(d=>d.today)){currentWeekStart=weekOf(FIXED_TODAY);selectedDayISO=FIXED_TODAY;receiveHub();}
    const end=Math.floor(NOW/STEP)*STEP,start=Math.max(START,end-t.minutes);
    openEntry({kind:'act',day:+FIXED_TODAY.slice(-2),date:FIXED_TODAY,s:start,e:end,p:t.p,...activityAttribution(t),id:null,cat:t.cat,t:t.t,edit:null});
  });
  document.querySelector('.seg.nav')?.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;const btns=[...b.parentElement.querySelectorAll('button')];movePeriod(b.classList.contains('mid')?0:btns.indexOf(b)===0?-1:1);});
  document.querySelector('.toolbar .seg[aria-label="表示単位"]')?.addEventListener('click',e=>{const b=e.target.closest('button');if(!b)return;calendarUnit=b.textContent.trim()==='日'?'day':'week';if(!days.some(d=>d.date===selectedDayISO))selectedDayISO=currentWeekStart;renderCal();});
  document.querySelector('[aria-label="カレンダーの表示内容"]')?.addEventListener('click',event=>{
    const button=event.target.closest('[data-timeline-mode]');
    if(!button)return;
    timelineMode=button.dataset.timelineMode;
    for(const option of button.parentElement.querySelectorAll('button')){
      const selected=option===button;
      option.classList.toggle('on',selected);
      option.setAttribute('aria-pressed',String(selected));
    }
    renderCal();
  });
  document.getElementById('calendar-weekends')?.addEventListener('change',event=>{
    showWeekends=event.target.checked;
    renderCal();
  });
  document.getElementById('calendar-outlook-overlay')?.addEventListener('change',event=>{
    showCompletedOutlook=event.target.checked;
    renderCal();
  });
  cal.addEventListener('click',e=>{
    const day=e.target.closest('[data-timeline-day]');
    if(day){
      selectedDayISO=day.dataset.timelineDay;
      renderCal();
      cal.querySelector('[aria-pressed="true"][data-timeline-day]')?.focus({preventScroll:true});
      return;
    }
    const h=e.target.closest('.dh');if(!h||h.closest('.rail'))return;const col=h.closest('.col'),idx=[...cal.querySelectorAll(':scope > .col')].indexOf(col)-1;if(calendarUnit==='week'&&days[idx]){selectedDayISO=days[idx].date;calendarUnit='day';renderCal();}});
  const rangeOptions=()=>({user:activeUser(),viewer:activeUser(),from:calendarUnit==='day'?selectedDayISO:currentWeekStart,to:calendarUnit==='day'?selectedDayISO:isoAdd(currentWeekStart,6),date:FIXED_TODAY});
  document.getElementById('workloadBtn')?.addEventListener('click',()=>HUB?.openPanel('workload',rangeOptions()));
  document.getElementById('reflectionBtn')?.addEventListener('click',()=>HUB?.openPanel('reflection',rangeOptions()));
  document.querySelectorAll('[data-calendar-settings]').forEach(button =>
    button.addEventListener('click', () => HUB?.openPanel('settings', {tab:'calendar'})));
  document.getElementById('outlookRefresh')?.addEventListener('click', () => {
    receiveHub();
    toast('Outlookのサンプル予定を再表示しました');
  });
  document.getElementById('outlookSettings')?.addEventListener('click',()=>HUB?.openPanel('settings',{tab:'outlook'}));
  window.addEventListener('message',e=>{
    if(e.source!==parent)return;
    const req=e.data?.ngAddToDo;if(req?.id&&HUB){receiveHub();if(issues[req.id]&&editableViewer()&&!((req.bucket==='fav'?favList:doLists[req.bucket||'today'])||[]).includes(+req.id))setDoBucket(+req.id,req.bucket||'today');}
    if(e.data?.ngIssueUpdated)receiveHub();
  });
  var entryOnlyCtx=null;
  function openEntryByUid(uid,opts={}){
    const f=(hubState().entries||[]).find(x=>x.uid===uid); if(!f) return false;
    if(f.user!==activeUser()&&!availableViewers().some(p=>p.name===f.user)) return false;
    const prev={viewer:activeUser(),week:currentWeekStart,day:selectedDayISO,unit:calendarUnit,overlay:!!opts.overlay};
    closeEntry();closeTicketModal();
    viewer=f.user;currentWeekStart=weekOf(f.date);selectedDayISO=f.date;calendarUnit='week';receiveHub();
    entryOnlyCtx=prev;document.body.classList.toggle('entry-only',!!opts.overlay);
    const dd=days.find(d=>d.date===f.date)?.d||+f.date.slice(-2);
    openEntry({...f,day:dd,hideActivityCost:!!opts.hideActivityCost,edit:{kind:f.kind,day:dd,uid:f.uid}});
    return true;
  }
  function showPerson(name, week, people){
    if (document.body.classList.contains('embed-cal')) embedControls(people || [], name);
    if (name && availableViewers().some(p => p.name === name)) viewer = name;
    if (week) { currentWeekStart = weekOf(week); if (!days.some(d => d.date === selectedDayISO)) selectedDayISO = currentWeekStart; }
    calendarUnit = 'week'; closeEntry(); receiveHub();
    return viewer;
  }
  // 活動タブに埋め込んだとき：週の移動と期間の代わりに担当者の選択、日／週の右に閉じるボタン
  function embedControls(people, name){
    const tb = document.querySelector('.calcard .toolbar'); if (!tb) return;
    let sel = document.getElementById('embedWho');
    if (!sel) {
      sel = document.createElement('select'); sel.id = 'embedWho'; sel.className = 'embed-who'; sel.setAttribute('aria-label', 'カレンダーを表示する人');
      tb.querySelector('.seg.nav')?.before(sel);
      sel.addEventListener('change', () => window.parent?.__calPick?.(sel.value));
      const unit = tb.querySelector('.seg[aria-label="表示単位"]');
      const x = document.createElement('button'); x.type = 'button'; x.className = 'embed-close'; x.textContent = '×'; x.title = '閉じて表に戻る'; x.setAttribute('aria-label', 'カレンダーを閉じて表に戻る');
      x.addEventListener('click', () => window.parent?.__calClose?.());
      unit?.after(x);
    }
    sel.innerHTML = people.map(n => `<option value="${esc(n)}" ${n === name ? 'selected' : ''}>${esc(n)}</option>`).join('');
  }
  let dragScrollFrame=0, dragScrollSpeed=0;
  function stopDragScroll() {
    cancelAnimationFrame(dragScrollFrame);
    dragScrollFrame=0;
  }
  function updateDragScroll(clientY) {
    stopDragScroll();
    if(lab['auto-scroll']!=='on') return;
    const rect=calwrap.getBoundingClientRect(), edge=30;
    if(clientY<rect.top||clientY>rect.bottom) return;
    dragScrollSpeed=clientY<rect.top+edge?-8:clientY>rect.bottom-edge?8:0;
    function tick(){calwrap.scrollTop+=dragScrollSpeed;dragScrollFrame=requestAnimationFrame(tick);}
    if(dragScrollSpeed) dragScrollFrame=requestAnimationFrame(tick);
  }
  document.addEventListener('designlabchange',event=>{
    if(event.target!==document.documentElement) return;
    const next=event.detail;
    const oldPPM=PPM;
    const scrollTime=(calwrap.clientHeight?calwrap.scrollTop:calendarScrollPosition)/oldPPM;
    const newPPM=(next['hour-height']??56)/60, newStep=Number(next.snap??15);
    const geometryChanged=newPPM!==oldPPM||next.overlap!==lab.overlap;
    lab=next;
    PPM=newPPM;
    STEP=newStep;
    if(geometryChanged) {
      renderCal();
      calendarScrollPosition=scrollTime*PPM;
      if(calwrap.clientHeight) calwrap.scrollTop=calendarScrollPosition;
    }
    syncPlanningHeights();
  });
  window.MockCalendar={openEntryByUid,showPerson,clearEntryOnly:()=>document.body.classList.remove('entry-only'),receive:receiveHub,activate:activateCalendar,setTicketCovered,getViewer:activeUser,getEntries:()=>currentEntries().filter(f=>calendarUnit!=='day'||f.date===selectedDayISO),getRange:()=>({...rangeOptions(),unit:calendarUnit}),setViewer:switchViewer,openEntry:(o)=>openEntry(o),getSummary:()=>({user:activeUser(),plans:sumH(Object.values(plans).flat()),actuals:sumH(Object.values(acts).flat()),today:[...doLists.today],week:[...doLists.week],fav:[...favList]}),goToDate:(date,unit='week')=>{currentWeekStart=weekOf(date);selectedDayISO=date;calendarUnit=unit;receiveHub();}};
  bridgeReady=true;
  if(HUB){HUB.subscribe(()=>{if(!hubWriting)receiveHub();});receiveHub();}
