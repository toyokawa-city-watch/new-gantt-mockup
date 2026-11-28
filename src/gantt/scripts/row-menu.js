
/* Row-scoped creation uses the same ticket and version forms as the toolbar. */
(function () {
  'use strict';
  if (window.MockGanttContextMenu) return;
  const rowSelector = '#tbl tbody tr[data-key], #tl .tlrow[data-key]';
  const editableSelector = 'input,textarea,select,[contenteditable]:not([contenteditable="false"])';
  let active = null;

  function rowForKey(key) {
    return visibleRows().find(row => row.key === key) || null;
  }

  function writableReason(projectId) {
    if (isSnap(world)) return '保存済みのドラフト・履歴は閲覧用です。仮登録へ読み込むと変更できます。';
    return Hub.canViewProject(projectId) ? '' : 'このプロジェクトにチケットを追加する権限がありません。';
  }

  function versionReason(projectId) {
    const reason = writableReason(projectId);
    if (reason) return reason;
    return Hub.canManageVersions?.(projectId) ? '' : 'このプロジェクトのバージョンを管理する権限がありません。';
  }

  function actionsForRow(row) {
    if (!row) return [];
    if (row.kind === 'project') {
      return [
        {id:'add-issue', label:'チケットを追加', reason:writableReason(row.p.id), run:() => mgOpenNewIssue({fields:{p:row.p.id},contextLabel:'チケットを追加'})},
        {id:'add-version', label:'バージョンを追加', reason:versionReason(row.p.id), run:() => mgOpenVersionForm({projectId:row.p.id})}
      ];
    }
    if (row.kind === 'version') {
      return [
        {id:'add-version-issue', label:'このバージョンにチケットを追加', reason:writableReason(row.v.p), run:() => mgOpenNewIssue({fields:{p:row.v.p,v:row.v.id},contextLabel:'このバージョンにチケットを追加'})},
        {id:'edit-version', label:'バージョンを編集', reason:versionReason(row.v.p), run:() => mgOpenVersionForm({projectId:row.v.p,versionId:row.v.id})},
        {id:'add-child-version', label:'子バージョンを追加', reason:versionReason(row.v.p), run:() => mgOpenVersionForm({projectId:row.v.p,parentVersionId:row.v.id})},
        {id:'show-budget', label:'予算カード・集計を開く', run:() => mgOpenBudgetRollup(row.v.id)},
        {id:'add-budget', label:'予算カードを追加', reason:versionReason(row.v.p), run:() => mgOpenBudgetCard(row.v.id)}
      ];
    }
    if (row.kind === 'issue') {
      const issue = row.r;
      const readable = issue.isNew ? Hub.canViewProject(issue.p) : Hub.canViewIssue(issue.id);
      return [
        {id:'open-issue', label:'チケットを開く', reason:readable?'':'このチケットの詳細を閲覧する権限がありません。', run:() => openIssue(issue.id)},
        {id:'add-child', label:'子チケットを追加', reason:writableReason(issue.p) || (readable?'':'親チケットの詳細を閲覧する権限がありません。'), run:() => mgNewIssue(issue.id)}
      ];
    }
    return [];
  }

  function textNode(tag, className, text) {
    const node = document.createElement(tag);
    node.className = className;
    node.textContent = text;
    return node;
  }

  function close(restoreFocus = false) {
    if (!active) return;
    const previous = active;
    active = null;
    previous.menu.remove();
    if (restoreFocus && previous.origin?.isConnected) previous.origin.focus({preventScroll:true});
    if (previous.temporaryTabindex) previous.origin.removeAttribute('tabindex');
  }

  function activate(actionId) {
    if (!active) return;
    const context = active;
    if (context.world !== world || context.actor !== Hub.who()) {
      close(false);
      return;
    }
    // Recheck the current row and permissions at activation, not just at menu creation.
    const action = actionsForRow(rowForKey(context.key)).find(item => item.id === actionId);
    if (!action || action.reason) return;
    close(false);
    action.run();
  }

  function focusItem(index) {
    if (!active) return;
    const items = [...active.menu.querySelectorAll('[role="menuitem"]')];
    if (!items.length) return;
    active.index = (index + items.length) % items.length;
    items.forEach((item, i) => {item.tabIndex = i === active.index ? 0 : -1;});
    items[active.index].focus({preventScroll:true});
  }

  function openForRow(originRow, event, keyboard = false) {
    const key = originRow?.dataset.key, row = rowForKey(key), actions = actionsForRow(row);
    if (!actions.length) return false;
    close(false);
    closePop();
    const origin = event.target?.closest('button,a,[tabindex]');
    const focusOrigin = origin && originRow.contains(origin) ? origin : originRow;
    const temporaryTabindex = !focusOrigin.hasAttribute('tabindex') && !focusOrigin.matches('button,a,input,select,textarea');
    if (temporaryTabindex) focusOrigin.setAttribute('tabindex', '-1');
    const menu = textNode('div', 'mg-rowmenu', '');
    menu.id = 'mgRowContextMenu';
    menu.setAttribute('role', 'menu');
    menu.setAttribute('aria-label', '行の追加・編集');
    menu.dataset.rowKey = key;
    const title = row.kind === 'project' ? row.p.name : row.kind === 'version' ? row.v.name : `#${row.r.id} ${row.r.subject}`;
    menu.appendChild(textNode('div', 'mg-rowmenu-target', title));
    actions.forEach(action => {
      const button = textNode('button', 'mg-rowmenu-item', '');
      button.type = 'button';
      button.setAttribute('role', 'menuitem');
      button.setAttribute('aria-disabled', action.reason ? 'true' : 'false');
      button.dataset.mgRowAction = action.id;
      button.tabIndex = -1;
      button.appendChild(textNode('span', 'mg-rowmenu-label', action.label));
      if (action.reason) {
        button.title = action.reason;
        const reason = textNode('small', 'mg-rowmenu-reason', action.reason);
        reason.id = `mgRowReason-${action.id}`;
        button.setAttribute('aria-describedby', reason.id);
        button.appendChild(reason);
      }
      button.addEventListener('click', e => {e.preventDefault();e.stopPropagation();activate(action.id);});
      menu.appendChild(button);
    });
    document.body.appendChild(menu);
    active = {menu,key,origin:focusOrigin,temporaryTabindex,index:0,world,actor:Hub.who()};
    const rect = originRow.getBoundingClientRect(), bounds = menu.getBoundingClientRect();
    const x = keyboard ? rect.left + Math.min(40,rect.width/2) : event.clientX;
    const y = keyboard ? rect.top + Math.min(rect.height,28) : event.clientY;
    const point = localPoint(x,y);
    menu.style.left = Math.max(8,Math.min(point.x,window.innerWidth-bounds.width-8))+'px';
    menu.style.top = Math.max(8,Math.min(point.y,window.innerHeight-bounds.height-8))+'px';
    focusItem(0);
    return true;
  }

  function preservesNativeMenu(target) {
    return !!target?.closest(editableSelector) || !!window.getSelection()?.toString().trim();
  }

  document.addEventListener('contextmenu', event => {
    if (active?.menu.contains(event.target)) {event.preventDefault();return;}
    if (preservesNativeMenu(event.target)) return;
    const row = event.target?.closest(rowSelector);
    if (!row) return;
    if (openForRow(row,event,event.clientX===0&&event.clientY===0)) {
      event.preventDefault();
      event.stopPropagation();
    }
  });

  document.addEventListener('pointerdown', event => {
    if (active && !active.menu.contains(event.target)) close(false);
  }, true);

  document.addEventListener('keydown', event => {
    if (active && (event.key === 'Escape' || event.key === 'Esc')) {
      event.preventDefault();event.stopPropagation();close(true);return;
    }
    if (active?.menu.contains(event.target)) {
      const index = [...active.menu.querySelectorAll('[role="menuitem"]')].indexOf(event.target.closest('[role="menuitem"]'));
      if (event.key === 'Tab') {close(true);return;}
      if (['ArrowDown','ArrowUp','Home','End'].includes(event.key)) {
        event.preventDefault();event.stopPropagation();
        focusItem(event.key==='Home'?0:event.key==='End'?active.menu.querySelectorAll('[role="menuitem"]').length-1:Math.max(0,index)+(event.key==='ArrowDown'?1:-1));
        return;
      }
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();event.stopPropagation();
        const actionId = event.target.closest('[data-mg-row-action]')?.dataset.mgRowAction;
        if (actionId) activate(actionId);
        return;
      }
    }
    if (event.key !== 'ContextMenu' && !(event.key === 'F10' && event.shiftKey)) return;
    if (preservesNativeMenu(event.target)) return;
    const row = event.target?.closest(rowSelector);
    if (row && openForRow(row,event,true)) {event.preventDefault();event.stopPropagation();}
  }, true);

  document.addEventListener('scroll', event => {
    if (active && !active.menu.contains(event.target)) close(false);
  }, true);
  window.addEventListener('resize', () => close(false));
  window.addEventListener('blur', () => close(false));
  Hub.subscribe(() => close(false));
  window.MockGanttContextMenu = {close,actionsForRow};
})();

