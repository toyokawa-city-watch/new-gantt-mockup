function mountUserDirectory(root, hub) {
  const directory = hub.directory;
  const output = root.querySelector('[data-user-directory]');
  const sheet = root.querySelector('[data-directory-sheet]');
  const focusDetail = (selector = 'h1') => (sheet.open ? sheet : output).querySelector(selector)?.focus();
  function openerFor(button, kind) {
    return {button, kind, value: button.getAttribute('data-directory-' + kind)};
  }
  function restoreOpener(container, opener, fallback = container.querySelector('h1')) {
    const attribute = opener && 'data-directory-' + opener.kind;
    const button = opener && (container.contains(opener.button) ? opener.button :
      [...container.querySelectorAll('[' + attribute + ']')].find(candidate => candidate.getAttribute(attribute) === opener.value));
    (button || fallback)?.focus({preventScroll: true});
  }
  const sheetBody = () => sheet.querySelector('.directory-sheet-body');
  function rememberOpener(opener) {
    if (detail && opener) history.push({detail, opener, scroll: sheetBody()?.scrollTop ?? 0});
    else {
      history.length = 0;
      listOpener = opener;
    }
  }
  const closeDetail = () => {
    const opener = listOpener;
    const {scrollTop, scrollLeft} = root;
    const returnToPortal = fromPortal;
    const focusPortal = portalReturnFocus;
    history.length=0;
    listOpener = null;
    detail = editor = null;
    fromPortal = false;
    portalReturnFocus = null;
    sheet.close();
    output.inert=false;
    if (returnToPortal) {
      hub.switchTab('ポータル');
      focusPortal?.();
    }
    else {
      render();
      const fallback = output.querySelector('[data-directory-preview-person][aria-current="true"]') || output.querySelector('h1');
      restoreOpener(output, opener, fallback);
      root.scrollTop = scrollTop;
      root.scrollLeft = scrollLeft;
    }
  };
  bindSheetDismiss(sheet, event => sheetDialogOutside(sheet, event), closeDetail);
  sheet.addEventListener('cancel', event => { event.preventDefault(); closeDetail(); });
  const esc = value => String(value ?? '').replace(/[&<>"']/g, ch =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const hour = value => new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 2 }).format(value) + '時間';
  const rate = activity => activity.total > 0 ? Math.round(activity.routine / activity.total * 100) + '%' : '—';
  const time = minute => String(Math.floor(minute / 60)).padStart(2, '0') + ':' + String(minute % 60).padStart(2, '0');
  const options = (values, selected) => values.map(value =>
    `<option value="${esc(value)}"${value === selected ? ' selected' : ''}>${esc(value)}</option>`).join('');
  const link = (type, value, label = value) =>
    `<button type="button" class="portal-link" data-directory-${type}="${esc(value)}">${esc(label)}</button>`;
  let actor = hub.who();
  let detail = null;
  const history = [];
  let listOpener = null;
  let fromPortal = false;
  let portalReturnFocus = null;
  let editor = null;
  let selectedGroup = null;
  let selectedPerson = null;

  function peopleRows(people, group, withStats, previewMode = false) {
    return people.map(person => {
      const profile = directory.canViewPerson(person.name) && (withStats ? hub.directoryPerson(person.name) : true);
      const manager = person.managedDepts?.includes(group);
      const active = previewMode && selectedPerson === person.name;
      const staff = (profile
        ? (previewMode
          ? `<button type="button" class="portal-link directory-select-btn" data-directory-preview-person="${esc(person.name)}" aria-current="${active ? 'true' : 'false'}">${esc(person.name)}</button>`
          : link('person', person.name))
        : esc(person.name)) +
        (manager ? ' <span class="portal-status">管理者</span>' : '');
      const late = profile && profile.metrics.late > 0;
      return `<tr class="${active ? 'is-selected' : ''}"><th scope="row">${staff}</th>${withStats ?
        `<td class="${late ? 'portal-due-late' : ''}">${profile ? profile.metrics.unfinished + ' / ' + profile.metrics.late : '—'}</td><td>${profile ? rate(profile.visibleActivity) : '—'}</td>` :
        `<td>${esc(userGroupNames(person).filter(g => directory.canEdit() || directory.canViewGroup(g)).join(' ／ '))}</td>`}</tr>`;
    }).join('');
  }

  function personPreview(name) {
    const profile = name && directory.canViewPerson(name) ? hub.directoryPerson(name) : null;
    if (!profile) return `<section class="portal-section directory-preview" aria-label="ユーザー概要"><p class="portal-empty">ユーザーを選択すると、担当タスクと今週の稼働概要が表示されます。</p></section>`;
    const { person, tasks, activity, days, metrics, execution } = profile;
    const overdueCount = metrics?.late ?? 0;
    return `<section class="portal-section directory-preview" aria-labelledby="directory-preview-title">
      <div class="directory-preview-head">
        <div>
          <h2 id="directory-preview-title">${esc(person.name)}</h2>
          <small>${esc(userGroupNames(person).join(' ／ ') || '未所属')}${person.name !== hub.who() ? ' ・ 管理者閲覧' : ''}</small>
        </div>
        <button type="button" class="hbtn" data-directory-person="${esc(person.name)}">ユーザー単票を開く ↗</button>
      </div>
      <dl class="portal-metrics">
        <div><dt>担当タスク</dt><dd>${tasks.length}件</dd></div>
        <div class="${overdueCount > 0 ? 'is-alert' : ''}"><dt>期日超過</dt><dd>${overdueCount}件</dd></div>
        <div><dt>今週実績</dt><dd>${hour(activity.total)}</dd></div>
        <div><dt>定常比</dt><dd>${rate(profile.visibleActivity)}</dd></div>
      </dl>
      <h3>担当タスク</h3>
      ${tasks.length ? `<div class="portal-table"><table><thead><tr><th>タスク</th><th>期日</th><th>状態</th></tr></thead>
      <tbody>${tasks.slice(0, 8).map(task => {
        const overdue = task.d && task.d < hub.state.today && task.status !== '完了';
        return `<tr><th scope="row">${link('task', task.id, '#' + task.id + ' ' + task.subject)}</th>
        <td class="${overdue ? 'portal-due-late' : ''}">${esc(task.d || '未設定')}</td><td><span class="portal-status">${esc(task.status)}</span></td></tr>`;
      }).join('')}</tbody></table></div>` : '<p class="portal-empty">閲覧できる未完了タスクはありません。</p>'}
      <h3>今週の稼働概要</h3>
      <div class="directory-week-compact">${days.map(day => {
        const pct = Math.min(100, Math.round(day.hours / 7.75 * 100));
        return `<div class="directory-day-bar">
          <div class="directory-day-bar-head"><span>${day.date.slice(5).replace('-', '/')}</span><strong class="${day.hours > 7.75 ? 'directory-overtime' : ''}">${hour(day.hours)}</strong></div>
          <div class="directory-bar-track"><i style="width:${pct}%" class="${day.hours > 7.75 ? 'over' : ''}"></i></div>
          <small>${day.records.length ? day.records.length + '件の記録' : '記録なし'}</small>
        </div>`;
      }).join('')}</div>
      ${execution ? `<p class="directory-preview-exec">担当タスクの執行：実績 <strong>${execution.actual}</strong> ／ 着地見込 <strong>${execution.forecast}</strong></p>` : ''}
    </section>`;
  }

  function list() {
    const groups = directory.groups();
    if (!selectedGroup || !groups.includes(selectedGroup)) selectedGroup = groups[0] ?? null;
    const members = selectedGroup ? directory.members(selectedGroup) : [];
    const allPeople = [...new Map(groups.flatMap(group => directory.members(group)).map(person => [person.name, person])).values()];
    const activePeople = members.length ? members : allPeople;
    const viewable = activePeople.filter(person => directory.canViewPerson(person.name));
    if (!selectedPerson || !viewable.some(person => person.name === selectedPerson)) {
      selectedPerson = viewable[0]?.name ?? null;
    }
    return `<header class="directory-heading"><h1 tabindex="-1">ユーザー</h1>${directory.canEdit() ?
      '<div class="portal-actions">' + (directory.canCreateGroup() ? '<button class="hbtn primary" type="button" data-directory-editor="group">＋ グループ登録</button>' : '') + '<button class="hbtn" type="button" data-directory-editor="member">＋ ユーザー登録・組合せ</button></div>' : ''}</header>
      <div class="directory-workspace">
      <div class="directory-sidebar">
        <section class="portal-section" aria-labelledby="directory-groups"><h2 id="directory-groups">グループ</h2>
        <div class="portal-table"><table><thead><tr><th>グループ</th><th>所属</th><th></th></tr></thead><tbody>
        ${groups.map(group => {
          const isSelected = group === selectedGroup;
          return `<tr class="${isSelected ? 'is-selected' : ''}"><th scope="row">${link('group', group)}</th><td>${directory.members(group).length}名</td>
          <td class="directory-row-action"><button type="button" class="directory-pick-btn" data-directory-preview-group="${esc(group)}" aria-pressed="${isSelected}">${isSelected ? '選択中' : '表示'}</button></td></tr>`;
        }).join('')}
        </tbody></table></div></section>
        <section class="portal-section" aria-labelledby="directory-people"><h2 id="directory-people">所属ユーザー${selectedGroup ? ` <small>${esc(selectedGroup)}</small>` : ''}</h2>
        <div class="portal-table"><table><thead><tr><th>ユーザー</th><th>未完 / 超過</th><th>定常比</th></tr></thead><tbody>
        ${peopleRows(activePeople, selectedGroup, true, true)}</tbody></table></div></section>
      </div>
      ${personPreview(selectedPerson)}
      </div>`;
  }

  function groupSheet(group) {
    const summary = hub.directoryGroup(group);
    if (!summary) return list();
    const { people, overview, year } = summary;
    return `<header class="directory-heading"><h1 id="directory-sheet-title" tabindex="-1">グループ単票 · ${esc(group)}</h1>
      <div class="portal-actions">
      ${directory.canEditGroup(group) ? '<button class="hbtn" type="button" data-directory-editor="member">ユーザー登録・組合せ</button>' : ''}</div></header>
      ${overview ? `<section class="portal-section" aria-labelledby="directory-group-overview"><h2 id="directory-group-overview">課の概況</h2>
      <dl class="portal-metrics"><div><dt>タスク（未完了 / 超過 / 承認待）</dt><dd>${overview.tasks.unfinished} / ${overview.tasks.late} / ${overview.tasks.waiting}</dd></div>
      <div><dt>活動（今週）</dt><dd>${hour(overview.activity.total)}</dd></div>
      <div><dt>定常比</dt><dd>${rate(overview.activity)}</dd></div>
      <div><dt>${PORTAL_DEPARTMENT_BUDGET} · ${year}年度</dt><dd>${overview.budget}</dd></div></dl></section>` : ''}
      <section class="portal-section" aria-labelledby="directory-group-members"><h2 id="directory-group-members">所属ユーザー</h2>
      <div class="portal-table"><table><thead><tr><th>ユーザー</th><th>未完 / 超過</th><th>定常比（%）</th></tr></thead>
      <tbody>${peopleRows(people, group, true)}</tbody></table></div></section>`;
  }

  function personSheet(name) {
    const profile = hub.directoryPerson(name);
    if (!profile) return list();
    const { person, tasks, activity, days, execution } = profile;
    return `<header class="directory-heading"><h1 id="directory-sheet-title" tabindex="-1">ユーザー単票 · ${esc(person.name)}</h1>
      <div class="portal-actions">${person.name !== hub.who() ? '<span class="portal-status">管理者閲覧</span>' : ''}</div></header>
      <section class="portal-section" aria-labelledby="directory-user-overview"><h2 id="directory-user-overview">今週の概況</h2>
      <dl class="portal-metrics"><div><dt>所属グループ</dt><dd>${esc(userGroupNames(person).join(' ／ ') || '未所属')}</dd></div>
      <div><dt>担当タスク</dt><dd>${tasks.length}件</dd></div><div><dt>今週実績</dt><dd>${hour(activity.total)}</dd></div></dl></section>
      <section class="portal-section" aria-labelledby="directory-user-tasks"><h2 id="directory-user-tasks">担当タスク</h2>
      ${tasks.length ? `<div class="portal-table"><table><thead><tr><th>タスク</th><th>期日</th><th>状態</th></tr></thead>
      <tbody>${tasks.map(task => `<tr><th scope="row">${link('task', task.id, '#' + task.id + ' ' + task.subject)}</th>
      <td>${esc(task.d || '未設定')}</td><td><span class="portal-status">${esc(task.status)}</span></td></tr>`).join('')}</tbody></table></div>` :
      '<p class="portal-empty">閲覧できる未完了タスクはありません。</p>'}</section>
      <section class="portal-section" aria-labelledby="directory-user-week"><h2 id="directory-user-week">今週のカレンダー</h2>
      <div class="directory-week">${days.map(day => `<div class="directory-day"><h3><time datetime="${day.date}">${day.date.slice(5).replace('-', '/')}</time></h3>
      <p class="${day.hours > 7.75 ? 'directory-overtime' : ''}">${hour(day.hours)}${day.hours > 7.75 ? '（基準超過）' : ''}</p>
      <ul>${day.records.map(record => `<li><small>${record.s == null || record.e == null ? '時刻未指定' : time(record.s) + '–' + time(record.e)}</small><span class="directory-record-kind">${record.kind==='act'?'実績':'予定'}</span> ${esc(record.label)}</li>`).join('')}</ul></div>`).join('')}</div></section>
      ${execution ? `<section class="portal-section" aria-labelledby="directory-user-payments"><h2 id="directory-user-payments">担当タスクの執行</h2>
      <p>実績 ${execution.actual} ／ 着地見込 ${execution.forecast}</p></section>` : ''}`;
  }

  function editorPanel() {
    const group = detail?.kind === 'group' ? detail.id : null;
    const names = directory.editableNames();
    const groups = directory.groups().filter(directory.canEditGroup);
    if (editor === 'group') return `<section class="portal-section" aria-labelledby="directory-edit-title"><h2 id="directory-edit-title" tabindex="-1">グループ登録</h2>
      <form data-directory-form="group"><label class="hfield">グループ名<input name="groupName" maxlength="80" required></label>
      <label class="hfield">管理者<select name="managerName" required>${options(names, actor)}</select></label>
      <div class="portal-actions"><button class="hbtn primary" type="submit">登録</button><button class="hbtn" type="button" data-directory-cancel>キャンセル</button></div>
      <p class="directory-error" role="alert"></p></form></section>`;
    return `<section class="portal-section" aria-labelledby="directory-edit-title"><h2 id="directory-edit-title" tabindex="-1">ユーザー登録・組合せ</h2>
      <form data-directory-form="member"><label class="hfield">ユーザー<select name="person"><option value="">新規ユーザー</option>${options(names)}</select></label>
      <label class="hfield" data-directory-newname>氏名<input name="newName" maxlength="80" required></label>
      <label class="hfield">所属グループ<select name="group" required>${options(groups, group)}</select></label>
      <label class="hcheck"><input type="checkbox" name="member" checked>このグループに所属</label>
      <label class="hcheck"><input type="checkbox" name="manager">このグループの管理者</label>
      <div class="portal-actions"><button class="hbtn primary" type="submit">保存</button><button class="hbtn" type="button" data-directory-cancel>キャンセル</button></div>
      <p class="directory-error" role="alert"></p></form></section>`;
  }

  function render() {
    if (!root.classList.contains('on') || root.inert) { sheet.close(); output.inert=false; return; }
    if (actor !== hub.who()) {
      actor = hub.who();
      history.length=0;
      listOpener = null;
      detail = editor = null;
      selectedGroup = selectedPerson = null;
      fromPortal = false;
      portalReturnFocus = null;
    }
    if (!directory.canOpen()) {
      output.replaceChildren();
      sheet.close();
      output.inert=false;
      return;
    }
    if (editor && !directory.canEdit() || editor === 'group' && !directory.canCreateGroup()) editor = null;
    if (detail?.kind === 'group' && !directory.canViewGroup(detail.id)) detail = null;
    if (detail?.kind === 'person' && !directory.canViewPerson(detail.id)) detail = null;
    if (!detail) {
      sheet.close();
      output.inert=false;
      output.innerHTML = list() + (editor ? editorPanel() : '');
      return;
    }
    if (!output.hasChildNodes()) output.innerHTML = list();
    const screen = detail.kind === 'person' ? personSheet(detail.id) : groupSheet(detail.id);
    const scroll = sheetBody()?.scrollTop ?? 0;
    const group=detail.kind==='group';
    const crumbs=group?'':hub.groupsFor(detail.id).filter(directory.canViewGroup).map(name=>link('group',name,name+' ↗')).join(' ');
    sheet.innerHTML = `<header class="directory-sheet-nav">${sheetBackButton(true)}
      <span class="sheet-kind"><span aria-hidden="true">${group?'▦':'◉'}</span> ${group?'グループ':'ユーザー'}単票</span>
      ${crumbs?`<nav class="sheet-crumbs" aria-label="所属">所属 ${crumbs}</nav>`:''}
      <button type="button" class="hbtn" data-directory-close aria-label="閉じる">✕</button></header>
      <div class="home-portal user-directory directory-sheet-body">${screen}${editor ? editorPanel() : ''}</div>`;
    if (!sheet.open) sheet.showModal();
    output.inert=true;
    sheetBody().scrollTop = scroll;
  }

  function selectGroup(group, portal = false, opener = null, focusPortal = null) {
    rememberOpener(opener);
    if (!opener) portalReturnFocus = focusPortal;
    detail = { kind: 'group', id: group };
    editor = null;
    fromPortal = portal;
    render();
    focusDetail();
  }

  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const { directoryGroup, directoryPerson, directoryTask, directoryEditor, directoryPreviewGroup, directoryPreviewPerson } = button.dataset;
    if (directoryPreviewGroup != null) {
      selectedGroup = directoryPreviewGroup;
      selectedPerson = null;
      render();
      return;
    }
    if (directoryPreviewPerson != null) {
      selectedPerson = directoryPreviewPerson;
      render();
      return;
    }
    if (directoryGroup != null) return selectGroup(directoryGroup, fromPortal, openerFor(button, 'group'));
    if (directoryTask != null) {
      const opener = openerFor(button, 'task');
      const scroll = sheetBody()?.scrollTop;
      sheet.close();
      const restore = () => {
        hub.switchTab('ユーザー');
        render();
        if (sheet.open) sheetBody().scrollTop = scroll ?? 0;
        restoreOpener(sheet.open ? sheet : output, opener);
      };
      if (!hub.openIssue(Number(directoryTask), {back: restore})) restore();
      return;
    }
    if (directoryPerson != null) {
      rememberOpener(openerFor(button, 'person'));
      detail = { kind: 'person', id: directoryPerson };
      editor=null;
    }
    else if (directoryEditor) editor = directoryEditor;
    else if (button.hasAttribute('data-directory-cancel')) editor = null;
    else if (button.hasAttribute('data-directory-close')) return closeDetail();
    else if (button.hasAttribute('data-sheet-back')) {
      if (!history.length) return closeDetail();
      const previous = history.pop();
      detail = previous.detail;
      editor=null;
      render();
      if (sheet.open) sheetBody().scrollTop = previous.scroll;
      restoreOpener(sheet.open ? sheet : output, previous.opener);
      return;
    } else return;
    render();
    focusDetail(editor ? '#directory-edit-title' : 'h1');
  });

  root.addEventListener('change', event => {
    const field = event.target;
    const form = field.closest('[data-directory-form="member"]');
    if (!form) return;
    const controls = form.elements;
    if (field.name === 'person' || field.name === 'group') {
      const name = controls.person.value;
      const group = controls.group.value;
      const person = directory.members(group).find(member => member.name === name);
      controls.newName.required = !name;
      form.querySelector('[data-directory-newname]').hidden = Boolean(name);
      controls.member.checked = !name || Boolean(person);
      controls.manager.checked = Boolean(person?.managedDepts?.includes(group));
    }
    controls.manager.disabled = !controls.member.checked;
    if (controls.manager.disabled) controls.manager.checked = false;
  });

  root.addEventListener('submit', event => {
    const form = event.target;
    const kind = form.dataset.directoryForm;
    if (!kind) return;
    event.preventDefault();
    const values = new FormData(form);
    const result = kind === 'group'
      ? directory.createGroup({ name: values.get('groupName'), manager: values.get('managerName') })
      : directory.saveMembership({ group: values.get('group'), person: values.get('person'), newName: values.get('newName'),
        member: values.has('member'), manager: values.has('manager') });
    if (result !== true) {
      form.querySelector('[role="alert"]').textContent = result;
      return;
    }
    editor = null;
    render();
    focusDetail();
    hub.toast(kind === 'group' ? 'グループを登録しました' : 'ユーザーの所属を保存しました');
  });

  function subscribe() {
    history.length=0;
    listOpener = null;
    detail = editor = null;
    fromPortal = false;
    portalReturnFocus = null;
    sheet.close();
    output.inert=false;
    hub.subscribe(() => { if (!editor || actor !== hub.who() || !directory.canEdit()) render(); });
  }
  subscribe();
  return { activate: render, selectGroup, reset: subscribe };
}
