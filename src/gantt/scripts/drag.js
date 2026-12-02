
/* Schedule and row drag interactions, aligned with the repository's Gantt controls. */
(function () {
  'use strict';
  let active = null;
  let suppressClickUntil = 0;
  let activation = null;
  const opener = '[data-gantt-issue],[data-gantt-version]';
  const tip = document.getElementById('dragtip');
  const grabIcon = '<svg viewBox="0 0 10 16" aria-hidden="true"><g fill="currentColor"><circle cx="3" cy="3" r="1.2"/><circle cx="7" cy="3" r="1.2"/><circle cx="3" cy="8" r="1.2"/><circle cx="7" cy="8" r="1.2"/><circle cx="3" cy="13" r="1.2"/><circle cx="7" cy="13" r="1.2"/></g></svg>';
  const writable = r => !!r && !isSnap(world) && (r.isNew ? Hub.canEditProject(r.p) : Hub.canEditIssue(r.id));
  const closedVersion = v => !!v && (v.closed || v.locked || ['closed', 'locked'].includes(v.status));
  const versionInProject = (v, p) => !!v && (+v.p === +p || v.sharing === 'system' || (v.sharedWith || []).map(Number).includes(+p));
  const projectTitle = p => projects.find(x => +x.id === +p)?.name || 'プロジェクト';

  function showTip(text, x, y, invalid = false) {
    tip.textContent = text;
    tip.classList.add('mg-drag-tip');
    tip.classList.toggle('invalid', invalid);
    tip.style.display = 'block';
    const width = Math.min(340, Math.max(180, tip.offsetWidth));
    const point = localPoint(x,y);
    tip.style.left = Math.max(8, Math.min(window.innerWidth - width - 8, point.x + 14)) + 'px';
    tip.style.top = Math.max(8, Math.min(window.innerHeight - tip.offsetHeight - 8, point.y - 42)) + 'px';
  }

  function clearPreview() {
    document.querySelectorAll('.mg-drop-ok,.mg-drop-no,.mg-row-moving').forEach(el => el.classList.remove('mg-drop-ok', 'mg-drop-no', 'mg-row-moving'));
    tip.style.display = 'none';
    tip.classList.remove('mg-drag-tip', 'invalid');
    document.body.classList.remove('mg-dragging', 'mg-row-dragging', 'mg-resizing');
  }

  function contextCurrent(s) {
    return s.world === world && s.actor === Hub.who() && s.rows === rows && !isSnap(world);
  }

  function stop(cancelled = false) {
    const s = active;
    if (!s) return;
    active = null;
    document.removeEventListener('pointermove', onMove, true);
    document.removeEventListener('pointerup', onUp, true);
    document.removeEventListener('pointercancel', onCancel, true);
    window.removeEventListener('blur', onCancel);
    if (s.raf) cancelAnimationFrame(s.raf);
    if (s.node.hasPointerCapture?.(s.pointerId)) s.node.releasePointerCapture(s.pointerId);
    s.restore?.();
    clearPreview();
    if (s.moved) suppressClickUntil = performance.now() + 350;
    if (!cancelled && contextCurrent(s)) s.commit?.();
  }

  function onMove(e) {
    if (!active || e.pointerId !== active.pointerId) return;
    if (!contextCurrent(active)) return stop(true);
    e.preventDefault();
    active.lastX = e.clientX;
    active.lastY = e.clientY;
    if (Math.hypot(e.clientX - active.x0, e.clientY - active.y0) > 4) active.moved = true;
    active.move(e);
  }

  function onUp(e) {
    if (!active || e.pointerId !== active.pointerId) return;
    onMove(e);
    stop(false);
  }

  function onCancel() { invalidateActivation();stop(true); }

  function startSession(session, e) {
    stop(true);
    Object.assign(session, {pointerId:e.pointerId, x0:e.clientX, y0:e.clientY, lastX:e.clientX, lastY:e.clientY, world, actor:Hub.who(), rows, moved:false});
    active = session;
    session.node.setPointerCapture?.(e.pointerId);
    document.addEventListener('pointermove', onMove, true);
    document.addEventListener('pointerup', onUp, true);
    document.addEventListener('pointercancel', onCancel, true);
    window.addEventListener('blur', onCancel);
    document.body.classList.add('mg-dragging');
  }

  function beginSchedule(bar, edge, e) {
    const r = byId[+bar.dataset.bar];
    if (!r) return;
    if (!writable(r) || kids(r.id).length || !r.s || !r.d) return;
    if (e.shiftKey && !edge) {
      checked.has(r.id) ? checked.delete(r.id) : checked.add(r.id);
      render();
      return;
    }
    closePop();
    const original = {s:r.s, d:r.d, left:bar.style.left, width:bar.style.width};
    const pad = DW >= 10 ? 2 : 0;
    const s = {
      node:bar, pending:{s:r.s,d:r.d},
      move(ev) {
        if (!this.moved) return;
        const n = Math.round((ev.clientX - this.x0 + tlpane.scrollLeft - this.scrollLeft) / DW);
        let start = original.s, due = original.d;
        if (edge === 'start') start = add(original.s, Math.min(n, idx(original.d) - idx(original.s)));
        else if (edge === 'end') due = add(original.d, Math.max(n, idx(original.s) - idx(original.d)));
        else { start = add(original.s, n); due = add(original.d, n); }
        this.pending = {s:start,d:due};
        bar.style.left = idx(start) * DW + pad + 'px';
        bar.style.width = Math.max(3, (idx(due) - idx(start) + 1) * DW - pad * 2) + 'px';
        bar.classList.add('drag');
        document.body.classList.toggle('mg-resizing', !!edge);
        showTip(`開始日 ${fdt(start)} ／ 期日 ${fdt(due)}${world === 'draft' ? '（仮登録）' : ''}`, ev.clientX, ev.clientY);
      },
      restore() {
        bar.style.left = original.left;
        bar.style.width = original.width;
        bar.classList.remove('drag');
        document.querySelector('.deps')?.classList.remove('fade');
      },
      commit() {
        if (!this.moved || (this.pending.s === original.s && this.pending.d === original.d)) {
          pickedBar = r.id; drawDeps(); return;
        }
        // Redmine's constraint-based rescheduling is evaluated by the real server.
        // The mock changes this row and lets the existing dependency evaluation show conflicts.
        apply([[r.id, this.pending]], `#${r.id} の${edge ? (edge === 'start' ? '開始日' : '期日') : '日程'}を変更しました${world === 'draft' ? '（仮登録）' : ''}`);
      }
    };
    s.scrollLeft = tlpane.scrollLeft;
    startSession(s, e);
    document.querySelector('.deps')?.classList.add('fade');
  }

  function descendants(id) {
    const result = [], seen = new Set([+id]), queue = [+id];
    while (queue.length) {
      const p = queue.shift();
      for (const r of rows) if (+r.parent === p && !seen.has(+r.id)) {
        seen.add(+r.id); result.push(r); queue.push(+r.id);
      }
    }
    return result;
  }

  function targetFor(source, key) {
    if (!writable(source)) return {allowed:false,reason:'このタスクを移動する権限がありません'};
    if (!key) return {allowed:false,reason:'プロジェクト・ユニット・親にするタスクへドロップ'};
    let p, v = null, parent = null, title;
    if (key[0] === 'p') {
      const project = projects.find(x => +x.id === +key.slice(1));
      if (!project) return {allowed:false,reason:'移動先がありません'};
      p = project.id; title = `${project.name}（親・ユニットなし）`;
    } else if (key[0] === 'v') {
      const version = versions.find(x => +x.id === +key.slice(1));
      if (!version) return {allowed:false,reason:'移動先がありません'};
      if (closedVersion(version)) return {allowed:false,reason:'終了・ロック済みのユニットへは移動できません'};
      p = version.p; v = version.id; title = `${projectTitle(p)} ／ ${version.name}`;
    } else if (key[0] === 'i') {
      const issue = byId[+key.slice(1)];
      if (!issue || !writable(issue)) return {allowed:false,reason:'このタスクを親にする権限がありません'};
      if (+source.id === +issue.id || descendants(source.id).some(x => +x.id === +issue.id)) return {allowed:false,reason:'自分自身・自分の子孫を親にはできません'};
      p = issue.p; v = issue.v || null; parent = issue.id;
      title = `#${issue.id} ${issue.subject} の子タスク`;
      if (closedVersion(versions.find(x => +x.id === +v))) return {allowed:false,reason:'終了・ロック済みのユニットへは移動できません'};
    } else return {allowed:false,reason:'プロジェクト・ユニット・タスクを移動先に指定してください'};
    if (!Hub.canEditProject(p)) return {allowed:false,reason:'移動先プロジェクトの権限がありません'};
    if (+source.p === +p && (source.v || null) === v && (source.parent || null) === parent) return {allowed:false,reason:'現在と同じ所属です'};
    const patches = [[source.id,{p,v,parent}]];
    // Match Redmine: project changes cascade only through children in the old project.
    // A child's version survives only if it is available in the destination project.
    if (+source.p !== +p) {
      const queue = [source.id], seen = new Set([source.id]);
      while (queue.length) {
        const current = queue.shift();
        for (const child of rows.filter(x => +x.parent === +current && +x.p === +source.p)) {
          if (seen.has(child.id)) continue;
          seen.add(child.id); queue.push(child.id);
          if (!writable(child)) return {allowed:false,reason:'子タスクを移動する権限がありません'};
          const currentVersion = versions.find(x => +x.id === +child.v);
          patches.push([child.id,{p,v:versionInProject(currentVersion,p) ? child.v : null}]);
        }
      }
    }
    return {allowed:true,key,title,patches,reason:`${title} へ移動${patches.length > 1 ? `（子孫 ${patches.length - 1}件のプロジェクトも変更）` : ''}`};
  }

  function markTarget(key, allowed) {
    document.querySelectorAll('.mg-drop-ok,.mg-drop-no').forEach(el => el.classList.remove('mg-drop-ok','mg-drop-no'));
    if (!key) return;
    document.querySelectorAll('#tbl tr[data-key],#tl .tlrow[data-key]').forEach(el => {
      if (el.dataset.key === key) el.classList.add(allowed ? 'mg-drop-ok' : 'mg-drop-no');
    });
  }

  // ---- 行の取っ手：影（プレースホルダー）で位置を決め、離して確定 ----
  // 相手の行の上1/4=前（兄弟）、中=子、下1/4=後（兄弟）。プロジェクト・ユニットの行は「その直下」。
  function siblingKey(ref) { return ref.parent ? 'i' + ref.parent : ref.v ? 'v' + ref.v : 'p' + ref.p; }
  function placementFor(source, el, y) {
    const key = el?.dataset.key;
    if (!key) return null;
    const rect = el.getBoundingClientRect(), rel = (y - rect.top) / rect.height;
    if (key[0] !== 'i') {
      const t = targetFor(source, key);
      const same = !t.allowed && t.reason === '現在と同じ所属です';
      return {mode:'into', key, el, level:0, allowed:t.allowed || same, reorderOnly:same, target:t, reason:same ? 'この並びの先頭へ移動' : t.reason};
    }
    const ref = byId[+key.slice(1)];
    if (!ref) return null;
    if (+ref.id === +source.id || descendants(source.id).some(x => +x.id === +ref.id)) return {mode:'none', key, el, allowed:false, reason:'自分自身・自分の子孫の位置には置けません'};
    const mode = rel < .25 ? 'before' : rel > .75 ? 'after' : 'child';
    const level = depth(ref) + (mode === 'child' ? 1 : 0);
    const t = targetFor(source, mode === 'child' ? key : siblingKey(ref));
    const same = !t.allowed && t.reason === '現在と同じ所属です';
    const where = mode === 'child' ? `#${ref.id} ${ref.subject} の子（末尾）` : `#${ref.id} の${mode === 'before' ? '前' : '後'}`;
    return {mode, key, el, ref, level, allowed:t.allowed || same, reorderOnly:same, target:t, reason:(t.allowed || same) ? where + 'へ移動' + (t.allowed && t.patches.length > 1 ? `（子孫 ${t.patches.length - 1}件も移動）` : '') : t.reason};
  }
  function reorderRows(list, source, pl) {
    const i = list.findIndex(x => +x.id === +source.id);
    if (i < 0) return;
    const [item] = list.splice(i, 1);
    let at;
    if (pl.mode === 'before') at = list.findIndex(x => +x.id === +pl.ref.id);
    else if (pl.mode === 'after') at = list.findIndex(x => +x.id === +pl.ref.id) + 1;
    else if (pl.mode === 'child') {
      const last = list.reduce((m, x, k) => +x.parent === +pl.ref.id ? k : m, -1);
      at = (last >= 0 ? last : list.findIndex(x => +x.id === +pl.ref.id)) + 1;
    } else {
      const first = list.findIndex(x => +x.id !== +source.id && !x.parent && (pl.key[0] === 'v' ? +x.v === +pl.key.slice(1) : +x.p === +pl.key.slice(1) && !x.v));
      at = first >= 0 ? first : list.length;
    }
    list.splice(Math.max(0, at < 0 ? list.length : at), 0, item);
  }
  function beginRow(grip, e) {
    const source = byId[+grip.dataset.mgRowDrag];
    if (isSnap(world)) return roToast();
    if (!writable(source)) return toast('このタスクを移動する権限がありません');
    if (order !== 'tree') return toast('所属先への移動は「階層」表示で行います');
    closePop();
    const moving = new Set([+source.id, ...descendants(source.id).map(x => +x.id)]);
    const cols = [...(document.querySelector('#tbl tbody tr[data-key^="i"]')?.children || [])].reduce((n, td) => n + (td.colSpan || 1), 0) || 1;
    const phRow = document.createElement('tr'); phRow.className = 'mg-ph';
    { const ths = [...document.querySelectorAll('#tbl thead th')], tb = document.getElementById('tbl'); const at = t => { const th = ths.find(x => x.textContent.trim().startsWith(t)); return th && tb ? Math.round(th.getBoundingClientRect().left - tb.getBoundingClientRect().left) : null; };
      const nx = at('番号'), sx = at('題名'); if (nx != null) phRow.style.setProperty('--nx', nx + 'px'); if (sx != null && nx != null) phRow.style.setProperty('--sx', (sx - nx) + 'px'); }
    phRow.innerHTML = `<td colspan="${cols}"><div class="mg-ph-box"><span class="mg-ph-no"></span><span class="mg-ph-label"></span></div></td>`;
    const phTl = document.createElement('div'); phTl.className = 'tlrow mg-ph'; phTl.innerHTML = '<div class="mg-ph-box"></div>';
    phRow.querySelector('.mg-ph-no').textContent = `#${source.id}`; phRow.querySelector('.mg-ph-label').textContent = `${source.subject}${moving.size > 1 ? `（子 ${moving.size - 1}件を含む）` : ''}`;
    const removePh = () => { phRow.remove(); phTl.remove(); };
    // ポインターについてくる「持っている行」
    const lift = document.createElement('div'); lift.className = 'mg-lift'; lift.setAttribute('aria-hidden', 'true');
    { const srcTr = document.querySelector(`#tbl tbody tr[data-key="i${source.id}"]`); const w = Math.min(560, Math.max(320, srcTr ? Math.round(srcTr.getBoundingClientRect().width * .6) : 420));
      lift.style.width = w + 'px';
      lift.innerHTML = `<span class="mg-lift-no"></span><span class="mg-lift-t"></span>${moving.size > 1 ? `<span class="mg-lift-n">子 ${moving.size - 1}件</span>` : ''}`;
      lift.querySelector('.mg-lift-no').textContent = '#' + source.id; lift.querySelector('.mg-lift-t').textContent = source.subject;
      if (moving.size > 1) lift.classList.add('stack'); }
    const grabDx = 18, grabDy = 18;
    const liftX = (() => { const tb = document.getElementById('tbl'); const ths = [...document.querySelectorAll('#tbl thead th')]; const th = ths.find(x => x.textContent.trim().startsWith('番号')); return Math.round((th || tb)?.getBoundingClientRect().left ?? 0) - 6; })();
    const placeLift = (x, y) => { const point=localPoint(liftX,y); lift.style.transform = `translate(${point.x}px, ${point.y - grabDy}px)`; };
    const lastVisibleOf = (tr, id) => { let cur = tr; const sub = new Set(descendants(id).map(x => 'i' + x.id)); for (let n = tr.nextElementSibling; n; n = n.nextElementSibling) { if (n === phRow) continue; if (!sub.has(n.dataset.key)) break; cur = n; } return cur; };
    const tlFor = key => document.querySelector(`#tl .tlrow[data-key="${key}"]`);
    const s = {
      node:grip, target:null, pl:null,
      findTarget(x, y) {
        const hit = document.elementFromPoint(x, y);
        if (hit?.closest('.mg-ph')) return; // 影の上では今の位置を保つ
        const el = hit?.closest('#tbl tbody tr[data-key],#tl .tlrow[data-key]');
        const tr = el ? document.querySelector(`#tbl tbody tr[data-key="${el.dataset.key}"]`) : null;
        if (!tr) return;
        const pl = placementFor(source, el, y);
        if (!pl) return;
        this.pl = pl;
        if (pl.allowed) { tip.style.display = 'none'; } else showTip(pl.reason, x, y, true);
        if (!pl.allowed) { removePh(); document.querySelectorAll('.mg-drop-parent').forEach(x => x.classList.remove('mg-drop-parent')); return; }
        let anchorTr, before = false;
        if (pl.mode === 'before') { anchorTr = tr; before = true; }
        else if (pl.mode === 'into') anchorTr = tr;
        else anchorTr = lastVisibleOf(tr, pl.ref.id);
        phRow.style.setProperty('--lv', pl.level);
        phRow.classList.toggle('child', pl.mode === 'child' || pl.mode === 'into');
        phRow.classList.toggle('line', pl.mode === 'before' || pl.mode === 'after');
        phTl.classList.toggle('child', pl.mode === 'child' || pl.mode === 'into');
        phTl.classList.toggle('line', pl.mode === 'before' || pl.mode === 'after');
        // 子にするときは、行き先（親になる行）をはっきり示す
        document.querySelectorAll('.mg-drop-parent').forEach(x => x.classList.remove('mg-drop-parent'));
        if (pl.mode === 'child' || pl.mode === 'into') document.querySelectorAll(`#tbl tbody tr[data-key="${pl.key}"],#tl .tlrow[data-key="${pl.key}"]`).forEach(x => x.classList.add('mg-drop-parent'));
        const anchorTl = tlFor(anchorTr.dataset.key);
        // 番号は番号列の位置、題名は実際の行と同じ字下げ位置に合わせる
        requestAnimationFrame(() => {
          const box = phRow.querySelector('.mg-ph-box'); if (!box || !box.isConnected) return;
          const bl = box.getBoundingClientRect().left;
          const sample = document.querySelector('#tbl tbody tr[data-key^="i"]:not(.mg-row-moving)');
          const numCell = sample && [...sample.children].find(td => /^#\d+/.test(td.textContent.trim()));
          if (numCell) { const a = numCell.querySelector('a,span,b') || numCell; phRow.querySelector('.mg-ph-no').style.left = Math.round(a.getBoundingClientRect().left - bl + (a === numCell ? parseFloat(getComputedStyle(numCell).paddingLeft) : 0)) + 'px'; }
          const refT = pl.ref ? document.querySelector(`#tbl tbody tr[data-key="i${pl.ref.id}"] .subj .t`) : null;
          let x = null;
          if (refT) x = refT.getBoundingClientRect().left + (pl.mode === 'child' ? 20 : 0);
          else { const firstT = anchorTr.nextElementSibling?.querySelector?.('.subj .t') || document.querySelector('#tbl tbody tr[data-key^="i"] .subj .t'); if (firstT) x = firstT.getBoundingClientRect().left; }
          if (x != null) phRow.querySelector('.mg-ph-label').style.left = Math.round(x - bl) + 'px';
        });
        if (before) { if (anchorTr.previousElementSibling !== phRow) anchorTr.before(phRow); if (anchorTl && anchorTl.previousElementSibling !== phTl) anchorTl.before(phTl); }
        else { if (anchorTr.nextElementSibling !== phRow) anchorTr.after(phRow); if (anchorTl && anchorTl.nextElementSibling !== phTl) anchorTl.after(phTl); }
      },
      move(ev) {
        if (!this.moved) return;
        if (!lift.isConnected) { document.body.appendChild(lift); placeLift(ev.clientX, ev.clientY); requestAnimationFrame(() => lift.classList.add('up')); }
        placeLift(ev.clientX, ev.clientY);
        if (!document.body.classList.contains('mg-row-dragging')) {
          document.body.classList.add('mg-row-dragging');
          moving.forEach(id => document.querySelectorAll(`[data-key="i${id}"]`).forEach(el => el.classList.add('mg-row-moving')));
          document.querySelector('.deps')?.classList.add('fade');
        }
        this.findTarget(ev.clientX, ev.clientY);
        if (!this.raf) this.raf = requestAnimationFrame(() => this.scroll());
      },
      scroll() {
        this.raf = 0;
        if (active !== this || !this.moved) return;
        const pane = document.elementFromPoint(this.lastX, this.lastY)?.closest('#gridpane,#tlpane');
        if (pane) {
          const rect = pane.getBoundingClientRect(), margin = 48;
          const offset = this.lastY < rect.top + margin ? -12 : this.lastY > rect.bottom - margin ? 12 : 0;
          if (offset) { pane.scrollTop += offset; this.findTarget(this.lastX, this.lastY); }
        }
        this.raf = requestAnimationFrame(() => this.scroll());
      },
      restore() { lift.remove(); removePh(); document.querySelectorAll('.mg-drop-parent').forEach(x => x.classList.remove('mg-drop-parent')); document.querySelector('.deps')?.classList.remove('fade'); },
      commit() {
        if (!this.moved) return;
        const pl = this.pl;
        if (!pl?.allowed) return toast(pl?.reason || '置く位置を指定してください');
        const fresh = byId[source.id];
        const label = `#${source.id} を ${pl.reason.replace(/へ移動.*$/, '')} へ移動しました${world === 'draft' ? '（仮登録）' : ''}`;
        if (!pl.reorderOnly) {
          const t = targetFor(fresh, pl.mode === 'child' || pl.mode === 'into' ? pl.key : siblingKey(pl.ref));
          if (!t.allowed) return toast(t.reason);
          if (apply(t.patches, label) === false) return;
        }
        // 兄弟の並び順（Redmine本体にはないため、プラグインの表示順として保存）
        if (world === 'draft') {
          reorderRows(mgWorkingRows, fresh, pl);rows=mgWorkingRows;
          if(!mgStoreWorking())return;
          render();
        }
        else { const st = mgState(); reorderRows(st.rows, fresh, pl); Hub.save(); Hub.notify('並び順の変更'); mgReceive('local-issue'); }
        if (pl.reorderOnly) toast(label);
        // 確定した場所が分かるように、移動した行を見える位置に出して光らせる
        const landed = () => { const els = [...document.querySelectorAll(`#tbl tbody tr[data-key="i${source.id}"],#tl .tlrow[data-key="i${source.id}"]`)]; if (!els.length) return; const tr = els.find(x => x.tagName === 'TR'); const pane = document.getElementById('gridpane'); if (tr && pane) { const r = tr.getBoundingClientRect(), p = pane.getBoundingClientRect(); if (r.top < p.top + 40 || r.bottom > p.bottom - 10) pane.scrollTop += r.top - p.top - p.height / 3; } els.forEach(x => { x.classList.remove('mg-landed'); void x.offsetWidth; x.classList.add('mg-landed'); setTimeout(() => x.classList.remove('mg-landed'), 2400); }); };
        requestAnimationFrame(() => requestAnimationFrame(landed));
      }
    };
    startSession(s, e);
    try { window.focus(); grip.focus({preventScroll:true}); } catch {}
  }

  function openMovePicker(id) {
    const source = byId[id];
    if (!writable(source)) return;
    const options = [
      ...projects.map(p=>({key:'p'+p.id,label:p.name+' ／ 親・ユニットなし'})),
      ...versions.map(v=>({key:'v'+v.id,label:projectTitle(v.p)+' ／ '+v.name})),
      ...rows.map(r=>({key:'i'+r.id,label:'#'+r.id+' '+r.subject+' の子'}))
    ].filter(x=>targetFor(source,x.key).allowed);
    mgDialog('タスクの所属先を変更', `<p class="mg-hint">行左端のつまみをドラッグしても変更できます。タスクに移動するとその子になります。</p><label class="mg-field">移動先<select name="target" required>${options.map(x=>`<option value="${x.key}">${escHtml(x.label)}</option>`).join('')}</select></label>`, '移動', fd => {
      const target=targetFor(source,fd.get('target'));
      if(!target.allowed) return mgDialogError(target.reason);
      return apply(target.patches,`#${source.id} を ${target.title} へ移動しました${world==='draft'?'（仮登録）':''}`);
    });
  }

  function decorate() {
    document.querySelectorAll('#tl [data-bar]').forEach(bar => {
      const r=byId[+bar.dataset.bar], enabled=writable(r)&&!kids(r.id).length&&!!r.s&&!!r.d;
      bar.classList.toggle('mg-schedule-readonly',!enabled);
      bar.querySelectorAll('[data-mg-resize]').forEach(el=>el.remove());
      if (!enabled) {
        bar.title=kids(r?.id).length?'子タスクから集計した期間':isSnap(world)?'保存内容・読むだけ':'日程変更はできません';
        return;
      }
      bar.dataset.mgSchedule=String(r.id);
      bar.title='ドラッグで日程移動・左右端で開始日／期日を変更';
      for (const [edge,label] of [['start','開始日'],['end','期日']]) {
        const handle=document.createElement('span');
        handle.className='mg-bar-handle '+edge;handle.dataset.mgResize=edge;handle.setAttribute('aria-label',label+'をドラッグで変更');handle.title=label+'をドラッグで変更';
        bar.appendChild(handle);
      }
    });
    document.querySelectorAll('#tbl tbody tr[data-key^="i"]').forEach(tr=>{
      const r=byId[+tr.dataset.key.slice(1)],cell=tr.querySelector('td.ckcol');
      if(!cell||cell.querySelector('[data-mg-row-drag]'))return;
      const controls=document.createElement('span');controls.className='mg-row-controls';
      while(cell.firstChild)controls.appendChild(cell.firstChild);
      const grip=document.createElement('button');grip.type='button';grip.className='mg-row-grip';grip.dataset.mgRowDrag=String(r.id);grip.innerHTML=grabIcon;
      grip.disabled=!writable(r)||order!=='tree';
      grip.title=order==='tree'?'ドラッグで所属先を変更（Enterで移動先を選択）':'所属先の変更は階層表示で行います';
      grip.setAttribute('aria-label',`#${r.id} の所属先を変更`);
      controls.prepend(grip);cell.appendChild(controls);
    });
  }

  const previousRender=render;
  render=function(){invalidateActivation();stop(true);previousRender();decorate();};

  function invalidateActivation(event) {
    if (!activation || (event?.pointerId != null && activation.id !== event.pointerId)) return;
    activation.valid=false;
  }

  function markMotion(event) {
    if (!activation || event.pointerId !== activation.id) return;
    if (Math.hypot(event.clientX-activation.x,event.clientY-activation.y)>4) invalidateActivation(event);
  }

  function activate(node) {
    if (node.closest('[data-version-summary]')) return mgVersionSummaryActivate(node);
    if (node.closest('[data-project-sheet]')) return mgProjectActivation?.(node);
    if (node.closest('[data-reservation-sheet]')) return mgReservationActivation?.(node);
    if (node.dataset.ganttVersion != null) return mgOpenVersionSummary(Number(node.dataset.ganttVersion));
    const id=Number(node.dataset.ganttIssue);
    if (!byId[id] || !mgPermitted(byId[id])) return;
    pickedBar=id;
    drawDeps();
    return openIssue(id);
  }

  document.addEventListener('pointerdown',e=>{
    activation=null;
    if(e.button!==0||e.isPrimary===false)return;
    const grip=e.target.closest('[data-mg-row-drag]');
    const bar=e.target.closest('#tl [data-bar]');
    const target=e.target.closest(opener);
    if(target&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.target.closest('[data-mg-resize]')){
      activation={target,id:e.pointerId,x:e.clientX,y:e.clientY,started:performance.now(),valid:true,up:false};
    }
    if(!grip&&!bar)return;
    e.stopImmediatePropagation();
    if(grip){e.preventDefault();beginRow(grip,e);return;}
    const edge=e.target.closest('[data-mg-resize]')?.dataset.mgResize;
    if(bar.hasAttribute('data-mg-schedule'))e.preventDefault();
    beginSchedule(bar,edge,e);
  },true);
  document.addEventListener('pointermove',markMotion,true);
  document.addEventListener('pointerup',e=>{
    if(!activation||activation.id!==e.pointerId)return;
    markMotion(e);
    activation.up=performance.now()-activation.started<600;
  },true);
  document.addEventListener('pointercancel',invalidateActivation,true);
  document.addEventListener('contextmenu',()=>{if(activation)activation.valid=false;},true);
  window.addEventListener('scroll',event=>{
    if(activation&&(event.target===window||event.target.contains?.(activation.target)))invalidateActivation();
  },true);
  window.addEventListener('blur',invalidateActivation);
  document.addEventListener('click',e=>{
    const node=e.target.closest(opener);
    if(performance.now()<suppressClickUntil||e.target.closest('[data-mg-row-drag]')){
      e.preventDefault();e.stopImmediatePropagation();activation=null;return;
    }
    if(!node)return;
    e.preventDefault();e.stopImmediatePropagation();
    const eligible=e.detail===0||activation?.target===node&&activation.valid&&activation.up;
    activation=null;
    if(eligible&&!e.shiftKey&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.target.closest('[data-mg-resize]'))activate(node);
  },true);
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&activation)activation.valid=false;
    if(e.key==='Escape'&&active){e.preventDefault();e.stopImmediatePropagation();stop(true);return;}
  },true);
  document.addEventListener('keydown',e=>{
    const link=e.target.closest('[role=button][data-gantt-issue]');
    if(link&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)activate(link);return;}
    const grip=e.target.closest('[data-mg-row-drag]');
    if(grip&&(e.key==='Enter'||e.key===' ')){e.preventDefault();e.stopImmediatePropagation();openMovePicker(+grip.dataset.mgRowDrag);}
  },true);
  window.addEventListener('pagehide',onCancel);
  decorate();
})();

