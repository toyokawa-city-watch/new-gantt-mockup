
(function(){
  'use strict';
  const Hub = window.parent && window.parent !== window ? window.parent.MockHub : null;
  const DAY_H = 7.75;                                     // 8:30〜17:15（休憩1時間）
  const HOLIDAYS = {'2026-11-03':'文化の日','2026-11-23':'勤労感謝の日','2026-12-29':'年末休暇','2026-12-30':'年末休暇','2026-12-31':'年末休暇'};
  const CLOSED = ['完了','承認待ち'];
  const WD = ['日','月','火','水','木','金','土'];
  const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const $ = id => document.getElementById(id);
  const ui = { cal:null, scope:null, open:new Set(), actor:null, init:false, week:null, order:'dc' };

  const addDays = (iso,n) => { const d=new Date(iso+'T00:00:00Z'); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10); };
  const dow = iso => new Date(iso+'T00:00:00Z').getUTCDay();
  const md = iso => (+iso.slice(5,7))+'/'+(+iso.slice(8,10));
  const monday = iso => addDays(iso,-((dow(iso)+6)%7));
  const hours = e => e.duration!=null ? +e.duration : (+e.e - +e.s)/60;
  const clock = m => String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
  const title = t => Hub?.workComment ? Hub.workComment.split(t||'').title : String(t||'').split('\n')[0];
  const fmt = h => { const v=Math.round(h*10)/10; return (v%1?v.toFixed(1):String(v)); };
  function weekNo(iso){ const d=new Date(iso+'T00:00:00Z'); const t=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate()+3-((d.getUTCDay()+6)%7))); const y=new Date(Date.UTC(t.getUTCFullYear(),0,4)); return 1+Math.round(((t-y)/864e5-3+((y.getUTCDay()+6)%7))/7); }

  function st(){ return Hub.getState(); }
  function me(){ const s=st(); return s.people.find(p=>p.name===s.actor) || s.people[0]; }
  function project(id){ return st().projects.find(p=>+p.id===+id); }
  function pname(id){ return project(id)?.name || 'プロジェクト未設定'; }

  function scopeOptions(){
    const s=st(), m=me(), opts=[];
    // 活動は管理画面なので、部署（グループ）単位で見る。管理している部署がなければ自分の部署
    const depts=[...new Set([...(m.manager?(m.managedDepts||[]):[]), m.dept].filter(Boolean))];
    depts.forEach(d=>opts.push({key:'dept:'+d,type:'dept',dept:d,label:'部署：'+d+'（全プロジェクト）'}));
    s.projects.filter(p=>p.parent && Hub.isProjectManager(p.id)).forEach(p=>opts.push({key:'proj:'+p.id,type:'proj',pid:+p.id,label:'プロジェクト：'+p.name+'（このプロジェクトの分）'}));
    return opts;
  }

  function ranges(){
    const today=st().today; if(!ui.week) ui.week=monday(today);
    const start=ui.week, end=addDays(start,6), days=[];
    for(let i=0;i<7;i++) days.push(addDays(start,i));
    return {today,start,end,days};
  }

  function spentMap(){
    const m=new Map(); st().entries.forEach(e=>{ if(e.kind==='act'&&e.id) m.set(+e.id,(m.get(+e.id)||0)+hours(e)); }); return m;
  }
  function addTo(map,date,h){ map[date]=(map[date]||0)+h; }
  const sumOf = map => Object.values(map).reduce((a,b)=>a+b,0);

  function ticketValues(row,spent,R){
    const sp=spent.get(+row.id)||0, est=row.est==null?null:+row.est;
    return {est,spentAll:sp,rem:est==null?null:Math.max(est-sp,0),over:est!=null&&sp>est+0.001,overdue:!!row.d&&row.d<R.today&&!CLOSED.includes(row.status)};
  }

  // 担当者の行の下を、チケット→工数カテゴリ／工数カテゴリ→チケット のどちらかで組み立てる
  function personTree(person,scope,R,spent){
    const s=st();
    const all=s.entries.filter(e=>e.kind==='act'&&e.user===person.name&&e.date>=R.start&&e.date<=R.end);
    const shown= scope.type==='proj' ? all.filter(e=>+e.p===scope.pid) : all;
    const days={}, top=new Map();
    shown.forEach(e=>{
      const h=hours(e); addTo(days,e.date,h);
      const visible=e.scopeType==='group'||Hub.canViewProject(e.p), cat=e.cat||'未分類';
      const row=e.id&&visible? s.rows.find(r=>+r.id===+e.id) : null;
      const tKey= !visible ? 'H'+e.p : row ? 'T'+row.id : 'N';
      let k1,k2;
      if(ui.order==='tc'){ k1=tKey; k2='E'+e.uid; }
      else if(ui.order==='ct'){ k1='C'+cat; k2='E'+e.uid; }
      else { k1='D'+e.date; k2='E'+e.uid; }
      if(!top.has(k1)) top.set(k1,{key:person.name+'|'+ui.order+'|'+k1,id:k1,p:e.p,row:k1[0]==='T'?row:null,cat:k1[0]==='C'?cat:null,date:k1[0]==='D'?e.date:null,days:{},kids:new Map(),entries:[]});
      const g=top.get(k1); addTo(g.days,e.date,h); g.entries.push(e);
      if(!g.kids.has(k2)) g.kids.set(k2,{id:k2,key:g.key+'|'+k2,p:e.p,entry:k2[0]==='E'?e:null,row:k2[0]==='T'?row:null,cat:k2[0]==='C'?cat:null,days:{},entries:[]}); const kd=g.kids.get(k2); if(k2[0]==='D') kd.date=e.date; addTo(kd.days,e.date,h); kd.entries.push(e);
    });
    // この週に記録のない担当チケット：期日がこの週以降か期日超過で、この週の終わりまでに始まっているもの
    const workedIds=new Set(shown.filter(e=>e.id).map(e=>+e.id));
    const idle=s.rows.filter(r=>r.who===person.name && !CLOSED.includes(r.status) && !workedIds.has(+r.id) && Hub.canViewIssue(r.id)
      && (scope.type!=='proj'||+r.p===scope.pid)
      && (r.d ? (r.d>=R.start||r.d<R.today) && (!r.s||r.s<=R.end) : (!!r.s&&r.s<=R.end)));
    if(idle.length&&ui.order==='tc'){
      if(ui.order==='tc') idle.forEach(r=>top.set('T'+r.id,{key:person.name+'|tc|T'+r.id,id:'T'+r.id,p:r.p,row:r,days:{},kids:new Map(),idle:true}));
      else top.set('Z',{key:person.name+'|ct|Z',id:'Z',days:{},kids:new Map(idle.map(r=>['T'+r.id,{id:'T'+r.id,p:r.p,row:r,days:{},idle:true}]))});
    }
    const decorate=g=>{ g.total=sumOf(g.days); if(g.row) Object.assign(g,ticketValues(g.row,spent,R)); };
    const list=[...top.values()];
    list.forEach(g=>{ decorate(g); g.kids=[...g.kids.values()]; g.kids.forEach(decorate); g.kids.sort((a,b)=>rank(a)-rank(b)||(a.date&&b.date?a.date.localeCompare(b.date):a.entry&&b.entry?(a.entry.date.localeCompare(b.entry.date)||a.entry.s-b.entry.s):b.total-a.total)); });
    list.sort((a,b)=>rank(a)-rank(b)||(a.date&&b.date?a.date.localeCompare(b.date):b.total-a.total));
    const byDayAll={}; all.forEach(e=>addTo(byDayAll,e.date,hours(e)));
    let missing=0, worked=0, ind=0; const dayInfo={};
    R.days.forEach(d=>{
      const weekend=dow(d)===0||dow(d)===6, holiday=HOLIDAYS[d], past=d<R.today, isToday=d===R.today, allTotal=byDayAll[d]||0;
      const miss=!weekend&&!holiday&&past&&!allTotal;
      if(miss) missing++;
      if(!weekend&&!holiday&&past&&allTotal){ worked++; ind+=all.filter(e=>e.date===d&&!e.id).reduce((a,e)=>a+hours(e),0); }
      dayInfo[d]={weekend,holiday,miss,allTotal,isToday,future:d>R.today};
    });
    const tickets=new Map();
    shown.forEach(e=>{ if(e.id&&Hub.canViewProject(e.p)){ const r=s.rows.find(x=>+x.id===+e.id); if(r) tickets.set(+r.id,r); } });
    idle.forEach(r=>tickets.set(+r.id,r));
    const tv=[...tickets.values()].map(r=>ticketValues(r,spent,R));
    return {person,days,groups:list,total:sumOf(days),missing,dayInfo,avgInd:worked?ind/worked:0,
      nT:tickets.size,sEst:tv.reduce((a,x)=>a+(x.est||0),0),sSpent:tv.reduce((a,x)=>a+x.spentAll,0),sRem:tv.reduce((a,x)=>a+(x.rem||0),0)};
  }
  function rank(g){ if(g.idle) return 4; const c=g.id[0]; return ({T:0,C:0,E:0,D:0,N:1,H:2,Z:3}[c]); }

  function render(){
    if(!Hub){ document.querySelector('main').innerHTML='<p class="empty">一体化モックの中で開いてください。</p>'; return; }
    const s=st(), m=me();
    const av=$('avatar'); av.textContent=m.name.split(' ')[0]; av.title=m.name;
    const opts=scopeOptions();
    if(ui.actor!==s.actor){ ui.actor=s.actor; ui.scope=null; ui.open=new Set(); ui.init=false; }
    if(!opts.some(o=>o.key===ui.scope)) ui.scope=opts[0].key;
    const scope=opts.find(o=>o.key===ui.scope);
    $('scope').innerHTML=opts.map(o=>`<option value="${esc(o.key)}" ${o.key===ui.scope?'selected':''}>${esc(o.label)}</option>`).join('');
    document.querySelectorAll('#order button').forEach(b=>b.classList.toggle('on',b.dataset.order===ui.order));

    const R=ranges(), spent=spentMap();
    $('wkrange').innerHTML=`${R.start.slice(0,4)}年${+R.start.slice(5,7)}月${+R.start.slice(8,10)}日 – ${R.end.slice(5,7)===R.start.slice(5,7)?'':(+R.end.slice(5,7))+'月'}${+R.end.slice(8,10)}日<small>第${weekNo(R.start)}週${R.start===monday(R.today)?'・今週':''}</small>`;
    let people;
    if(scope.type==='dept') people=s.people.filter(p=>p.dept===scope.dept);
    else if(scope.type==='proj') people=(project(scope.pid)?.members||[]).map(n=>s.people.find(p=>p.name===n)).filter(Boolean);
    else people=[m];
    const trees=people.map(p=>personTree(p,scope,R,spent));
    const wide=scope.type!=='proj';
    if(!ui.init){ ui.init=true; trees.forEach(t=>ui.open.add(t.person.name)); }

    $('rules').innerHTML=`<span>1日の稼働時間 ${DAY_H}h</span><span>今日：${md(R.today)}（${WD[dow(R.today)]}）</span>`
      + (scope.type==='dept'?`<span>部署グループ「${esc(scope.dept)}」の管理者として表示</span>`:'')
      + (scope.type==='proj'?`<span>このプロジェクトの参加者と、このプロジェクトに記録された時間だけ</span>`:'')
      + (scope.type==='self'&&!m.manager?`<span>部署の管理者・プロジェクト管理者でないため、自分の分だけ表示</span>`:'');

    let h=`<colgroup><col style="width:600px">${'<col>'.repeat(7)}<col style="width:10px">${'<col style="width:62px">'.repeat(6)}</colgroup><thead><tr class="band"><th class="name" rowspan="2"><div class="namectl"><div class="seg" role="group" aria-label="行の並び" id="order">${[["dc","月日"],["ct","工数カテゴリ"],["tc","チケット"]].map(([o,l])=>`<button type="button" data-order="${o}" class="${ui.order===o?"on":""}">${l}</button>`).join("")}</div><button type="button" class="btn" id="openAll">すべて開く</button><button type="button" class="btn" id="closeAll">担当者だけにする</button></div><div class="namelbl">担当者 ／ ${ui.order==='tc'?'チケット':ui.order==='ct'?'工数カテゴリ':'月日'} ／ 個別の記録</div></th><th colspan="7">実績（作業時間の記録）</th><th class="div" rowspan="2"></th><th colspan="6">行の合計とチケットの値</th></tr><tr class="days">`;
    R.days.forEach(d=>{ const we=dow(d)===0||dow(d)===6; h+=`<th class="day ${d===R.today?'today':''} ${we||HOLIDAYS[d]?'we':''}">${md(d)}<br>${d===R.today?'今日':WD[dow(d)]+(HOLIDAYS[d]?'祝':'')}</th>`; });
    h+=`<th class="tot">期間の<br>実績</th><th class="tot pct">比率</th><th class="tot">予定工数</th><th class="tot">実績の<br>累計</th><th class="tot">見積残</th><th class="tot">期日</th></tr></thead>`;

    const dayCells=(map,level,info)=>R.days.map(d=>{
      const v=map[d]||0, di=info?.[d], we=dow(d)===0||dow(d)===6||HOLIDAYS[d];
      let inner;
      if(level===0&&di?.miss&&wide) inner=`<span class="miss">未入力</span>`;
      else if(level===0&&di?.holiday&&!v) inner=`<span class="hol">${esc(di.holiday)}</span>`;
      else if(!v) inner=`<span class="h ${level===0&&!we&&!di?.future?'zero':'empty'}">${level===0&&!we&&!di?.future?'0':'·'}</span>`;
      else inner=`<span class="h ${d===R.today?'live':(level===0&&wide&&di?.allTotal>DAY_H+0.01?'over':'')}">${fmt(v)}</span>`;
      return `<td class="day ${d===R.today?'today':''} ${we?'we':''}"><span class="cell">${inner}</span></td>`;
    }).join('');
    const blank='<span class="muted">—</span>';
    const grand=trees.reduce((a,t)=>a+t.total,0);
    const pct=(v,base)=>`<td class="tot pct">${base>0?(Math.round(v/base*1000)/10).toFixed(1)+'%':blank}</td>`;
    const ticketCols=g=>g.row ? `<td class="tot">${g.est==null?blank:fmt(g.est)+'h'}</td><td class="tot">${fmt(g.spentAll)}h</td><td class="tot ${g.over?'bad':''}">${g.est==null?blank:(g.over?'0':fmt(g.rem)+'h')}</td><td class="tot ${g.overdue?'bad':''}">${g.row.d?md(g.row.d):blank}</td>` : `<td class="tot">${blank}</td><td class="tot">${blank}</td><td class="tot">${blank}</td><td class="tot">${blank}</td>`;
    const ticketLabel=(g,person)=>{
      const r=g.row, tags=[];
      if(g.overdue) tags.push('<span class="tag crit">期日超過</span>');
      if(g.over) tags.push(`<span class="tag crit">予定超過 ${fmt(g.spentAll-g.est)}h</span>`);
      if(g.est==null) tags.push('<span class="tag warn">見積なし</span>');
      if(r.who!==person) tags.push(`<span class="tag dim">担当：${esc(r.who||'なし')}</span>`);
      if(g.idle) tags.push('<span class="tag dim">この週の記録なし</span>');
      tags.push(`<span class="tag dim">${esc(r.status)}</span>`);
      return `<span class="tkname"><span class="subj"><button type="button" class="idlink" data-issue="${r.id}">#${r.id}</button>${esc(r.subject)}</span><span class="meta1"><span class="pjn">${esc(pname(r.p))}</span>${tags.join('')}</span></span>`;
    };
    const label=(g,person)=> g.id[0]==='T' ? ticketLabel(g,person)
      : g.id[0]==='N' ? `<span class="tkname">チケットなし<small>間接作業・雑務</small></span>`
      : g.id[0]==='C' ? `<span class="tkname" style="display:flex;align-items:center;gap:7px"><span class="catdot"></span>${esc(g.cat)}</span>`
      : g.id[0]==='D' ? `<span class="tkname" style="font-variant-numeric:tabular-nums">${md(g.date)}（${WD[dow(g.date)]}）<small>${g.entries.length}件の記録</small></span>`
      : g.id[0]==='Z' ? `<span class="tkname">この週に記録のない担当チケット<small>予定工数と見積残を確認するために並べています</small></span>`
      : `<span class="tkname">${esc(pname(g.p))}<small>閲覧対象外のプロジェクト：題名と内容は表示しません</small></span>`;

    trees.forEach((t,ti)=>{
      h+=(ti?'</tbody>':'')+'<tbody class="pgroup">';
      const p=t.person, open=ui.open.has(p.name);
      let badges='';
      if(wide&&t.avgInd/DAY_H>=0.5) badges+=`<span class="badge ind">チケットなし${Math.round(t.avgInd/DAY_H*100)}%</span>`;
      if(wide&&t.missing) badges+=`<span class="badge warn">未入力${t.missing}日</span>`;
      const role=[p.dept, p.manager?'管理者':'', (scope.type==='proj'&&p.dept!==project(scope.pid)?.dept)?'他課から参加':''].filter(Boolean).join('・');
      const {nT,sEst,sSpent,sRem}=t;
      h+=`<tr class="lv0 ${ui.cal===p.name?'calsel':''}"><th class="name" scope="row"><div class="lv0wrap"><button type="button" class="rowbtn" data-open="${esc(p.name)}" aria-expanded="${open}"><span class="caret">▶</span><span class="face" style="background:${esc(p.color||'#7a8fa8')}">${esc(p.name[0])}</span><span class="who"><b>${esc(p.name)}</b>${badges}<small>${esc(role)}・チケット ${nT}件</small></span></button><button type="button" class="calbtn" data-calpane="${esc(p.name)}" title="${esc(p.name)}の1週間カレンダー" aria-label="${esc(p.name)}の1週間カレンダーを開く" aria-pressed="${ui.cal===p.name}"><svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><rect x="2.5" y="4" width="15" height="13" rx="2" fill="none" stroke="currentColor" stroke-width="1.6"/><path d="M2.5 8h15M6.5 2.5v3M13.5 2.5v3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg></button></div></th>`;
      h+=dayCells(t.days,0,t.dayInfo)+`<td class="div"></td><td class="tot sum">${fmt(t.total)}h</td>${pct(t.total,t.total)}<td class="tot sum">${nT?fmt(sEst)+'h':blank}</td><td class="tot sum">${nT?fmt(sSpent)+'h':blank}</td><td class="tot sum">${nT?fmt(sRem)+'h':blank}</td><td class="tot">${blank}</td></tr>`;
      if(!open) return;
      if(!t.groups.length) h+=`<tr class="lv1"><th class="name"><span class="rowbtn nocaret"><span class="tkname" style="color:var(--sub)">この週の記録はありません</span></span></th><td colspan="14"></td></tr>`;
      t.groups.forEach(g=>{
        const gOpen=ui.open.has(g.key), hasKids=g.kids.length>0;
        h+=`<tr class="lv1"><th class="name" scope="row"><div class="rowbtn ${hasKids?'':'nocaret'}" ${hasKids?`data-open="${esc(g.key)}"`:''}>${hasKids?`<button type="button" class="caretbtn" data-open="${esc(g.key)}" aria-expanded="${gOpen}" aria-label="下の行を${gOpen?'閉じる':'開く'}"><span class="caret">▶</span></button>`:'<span class="caret" style="visibility:hidden">▶</span>'}${label(g,p.name)}</div></th>`;
        h+=dayCells(g.days,1)+`<td class="div"></td><td class="tot sum">${fmt(g.total)}h</td>${pct(g.total,t.total)}${ticketCols(g)}</tr>`;
        if(hasKids&&gOpen) g.kids.forEach(k=>{
          if(k.entry){ h+=entryRow(k.entry,'lv2e',t); return; }
          const isCat=k.id[0]==='C'||k.id[0]==='D';
          const ents=k.entries||[], kOpen=ents.length&&ui.open.has(k.key);
          const caret=ents.length?`<button type="button" class="caretbtn" data-open="${esc(k.key)}" aria-expanded="${!!kOpen}" aria-label="個別の記録を${kOpen?'閉じる':'開く'}"><span class="caret">▶</span></button>`:'<span class="caret" style="visibility:hidden">▶</span>';
          h+=`<tr class="lv2"><th class="name" scope="row"><div class="rowbtn ${ents.length?'':'nocaret'}" ${ents.length?`data-open="${esc(k.key)}"`:''}>${caret}${label(k,p.name)}</div></th>${dayCells(k.days,2)}<td class="div"></td><td class="tot">${fmt(k.total)}h</td>${pct(k.total,t.total)}${isCat?'<td class="tot"></td><td class="tot"></td><td class="tot"></td><td class="tot"></td>':ticketCols(k)}</tr>`;
          if(kOpen) ents.slice().sort((a,b)=>a.date.localeCompare(b.date)||a.s-b.s).forEach(e=>{ h+=entryRow(e,'lv3',t); });
        });
      });
    });
    if(trees.length) h+=`</tbody>`;
    $('grid').innerHTML=h;
    // カレンダーペイン：実績枠と行の合計の枠を置き換えて、1人の1週間を出す
    if(ui.cal && !trees.some(t=>t.person.name===ui.cal)) ui.cal=null;
    const cp=$('calpane'); cp.hidden=!ui.cal; if(ui.cal) renderCalPane(cp,trees,scope,R);
    const th=$('grid').querySelector('thead'); if(th) $('grid').style.setProperty('--hh',th.getBoundingClientRect().height+'px');
    ui.trees=trees;
    return;
    function entryRow(e,cls,t){
      let h='';
      {
            const hv=hours(e), map={[e.date]:hv}, canSee=e.scopeType==='group'||Hub.canViewProject(e.p);
            const ttl=canSee?(title(e.t)||'作業記録'):'内容は表示しません';
            const tm=e.s!=null&&e.e!=null?clock(+e.s)+'–'+clock(+e.e):'時刻なし'; const when= ui.order==='dc' ? tm : `${md(e.date)}（${WD[dow(e.date)]}） ${tm}`;
            const row=e.id&&canSee?st().rows.find(r=>+r.id===+e.id):null;
            const sub= ui.order==='tc' ? (!canSee?'':row?'':'チケットなし') : true ? (!canSee?pname(e.p)+'（閲覧対象外）':row?`#${row.id} ${row.subject}`:'チケットなし') : (row?`#${row.id}`:(e.id?'':'チケットなし'));
            h+=`<tr class="${cls}"><th class="name" scope="row"><div class="rowbtn nocaret"><span class="entry2"><span class="entry"><span class="catbadge">${esc(e.cat||'未分類')}</span><button type="button" class="entrylink" data-entry="${esc(e.uid)}" title="作業時間の記録を開く">${when}</button><span class="ttl">${esc(ttl)}</span></span>${sub?`<span class="sub2">${esc(e.scopeType==='group'?e.scopeId+' · '+sub:pname(e.p)+' · '+sub)}</span>`:''}</span></div></th>${dayCells(map,3)}<td class="div"></td><td class="tot">${fmt(hv)}h</td>${pct(hv,t.total)}<td class="tot"></td><td class="tot"></td><td class="tot"></td><td class="tot"></td></tr>`;
      }
      return h;
    }
  }


  // ホームと同じカレンダーを、名前の列の右に重ねて出す（名前の列はそのまま）
  let calendarPane = null, calendarApi = null;
  function renderCalPane(cp,trees,scope,R){
    const name=ui.cal;
    if(!cp.querySelector('.cp-body')) cp.innerHTML='<div class="cp-body"></div>';
    const people=trees.map(t=>t.person.name);
    // ペインの位置：名前の列の右から、表の見出しの上端まで
    const card=document.querySelector('.gridcard'), sc=$('gridscroll'), nameTh=document.querySelector('#grid thead th.name');
    const cr=card.getBoundingClientRect(), sr=sc.getBoundingClientRect();
    cp.style.left=Math.round((nameTh?nameTh.getBoundingClientRect().right:sr.left+600)-cr.left)+'px';
    cp.style.top=Math.round(sr.top-cr.top)+'px';
    const body=cp.querySelector('.cp-body');
    if (!calendarPane) {
      calendarPane = document.createElement('div');
      calendarPane.className = 'cp-frame';
      calendarPane.setAttribute('role','region');
      calendarPane.setAttribute('aria-label','カレンダー');
      body.append(calendarPane);
      calendarApi = mountCalendar(calendarPane, {__calPick:pickCalendarPerson, __calClose:closeCalendar});
    } else if (calendarPane.parentNode !== body) {
      body.append(calendarPane);
    }
    calendarApi.showPerson(name, R.start, people);
    calendarApi.activate();
  }
  const hours_ = e => e.duration!=null ? +e.duration : (+e.e - +e.s)/60;
  document.addEventListener('click',e=>{
    const cpb=e.target.closest('[data-calpane]'); if(cpb){ const n=cpb.dataset.calpane; ui.cal = ui.cal===n ? null : n; render(); return; }
    if(e.target.closest('#cpClose')){ ui.cal=null; render(); return; }
    const issue=e.target.closest('[data-issue]'); if(issue){ Hub.openIssue(+issue.dataset.issue); return; }
    const ent=e.target.closest('[data-entry]'); if(ent){ Hub.openWorkEntry(ent.dataset.entry); return; }
    const ob=e.target.closest('[data-open]'); if(ob){ const k=ob.dataset.open; ui.open.has(k)?ui.open.delete(k):ui.open.add(k); render(); return; }
    const ord=e.target.closest('#order button'); if(ord){ ui.order=ord.dataset.order; render(); return; }
  });
  $('prevWeek').addEventListener('click',()=>{ ui.week=addDays(ranges().start,-7); render(); });
  $('nextWeek').addEventListener('click',()=>{ ui.week=addDays(ranges().start,7); render(); });
  $('thisWeek').addEventListener('click',()=>{ ui.week=monday(st().today); render(); });
  document.addEventListener('click',e=>{ if(!e.target.closest('#openAll')) return; (ui.trees||[]).forEach(t=>{ ui.open.add(t.person.name); t.groups.forEach(g=>{ ui.open.add(g.key); (g.kids||[]).forEach(x=>{ if(x.key) ui.open.add(x.key); }); }); }); render(); });
  document.addEventListener('click',e=>{ if(!e.target.closest('#closeAll')) return; ui.open=new Set(); render(); });
  document.addEventListener('change',e=>{ if(e.target.id==='cpWho'){ ui.cal=e.target.value; render(); } });
  $('scope').addEventListener('change',e=>{ ui.scope=e.target.value; ui.open=new Set(); ui.init=false; render(); });
  $('openWorkload').addEventListener('click',()=>{ const r=ranges(); Hub.openPanel('workload',{from:r.start,to:r.end}); });
  $('openActivityCost').addEventListener('click',()=>{
    const { start:from, end:to } = ranges();
    const scope=scopeOptions().find(option=>option.key===ui.scope);
    const filter=scope?.type==='proj'?{projectId:scope.pid}
      : {people:Hub.managedPeople().filter(person=>person.dept===scope?.dept).map(person=>person.name)};
    Hub.openPanel('activity-cost',{scope:{from,to,...filter}});
  });
  document.querySelectorAll('header.app .tabs button').forEach(b=>b.addEventListener('click',()=>{
    const t=b.dataset.tab; if(t!=='工数管理') parent.postMessage({ngTab:t},'*');
  }));

  window.addEventListener('resize',()=>{ if(ui.cal) render(); });
  function pickCalendarPerson(name) { ui.cal=name; render(); }
  function closeCalendar() { ui.cal=null; render(); }
  window.MockKousu={activate:render};
  if(Hub){ Hub.subscribe(()=>render()); }
  render();
})();
