function mountUserDirectory(root, hub) {
  const directory = hub.directory;
  const output = root.querySelector('[data-user-directory]');
  const sheet = root.querySelector('[data-directory-sheet]');
  const focusDetail = (selector = 'h1') => (sheet.open ? sheet : output).querySelector(selector)?.focus();
  const closeDetail = () => {
    const anchor = detail?.group
      ? [...output.querySelectorAll('[data-directory-group]')].find(button => button.dataset.directoryGroup === detail.group)
      : null;
    const returnToPortal = fromPortal;
    history.length=0;
    detail = editor = null;
    fromPortal = false;
    sheet.close();
    output.inert=false;
    if (returnToPortal) hub.switchTab('ポータル');
    else { render(); (anchor?.isConnected ? anchor : output.querySelector('h1'))?.focus(); }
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
  let fromPortal = false;
  let editor = null;

  function peopleRows(people, group, withStats) {
    return people.map(person => {
      const profile = directory.canViewPerson(person.name) && (withStats ? hub.directoryPerson(person.name) : true);
      const manager = person.managedDepts?.includes(group);
      const staff = (profile ? link('person', person.name) : esc(person.name)) +
        (manager ? ' <span class="portal-status">管理者</span>' : '');
      return `<tr><th scope="row">${staff}</th>${withStats ?
        `<td>${profile ? profile.metrics.unfinished + ' / ' + profile.metrics.late : '—'}</td><td>${profile ? rate(profile.visibleActivity) : '—'}</td>` :
        `<td>${esc(userGroupNames(person).filter(group => directory.canEdit() || directory.canViewGroup(group)).join(' ／ '))}</td>`}</tr>`;
    }).join('');
  }

  function list() {
    const groups = directory.groups();
    const people = [...new Map(groups.flatMap(group => directory.members(group)).map(person => [person.name, person])).values()];
    return `<header class="directory-heading"><h1 tabindex="-1">ユーザー</h1>${directory.canEdit() ?
      '<div class="portal-actions">' + (directory.canCreateGroup() ? '<button class="hbtn primary" type="button" data-directory-editor="group">＋ グループ登録</button>' : '') + '<button class="hbtn" type="button" data-directory-editor="member">＋ ユーザー登録・組合せ</button></div>' : ''}</header>
      <div class="directory-grid">
      <section class="portal-section" aria-labelledby="directory-groups"><h2 id="directory-groups">グループ</h2>
      <div class="portal-table"><table><thead><tr><th>グループ</th><th>所属</th></tr></thead><tbody>
      ${groups.map(group => `<tr><th scope="row">${link('group', group)}</th><td>${directory.members(group).length}名</td></tr>`).join('')}
      </tbody></table></div></section>
      <section class="portal-section" aria-labelledby="directory-people"><h2 id="directory-people">所属ユーザー</h2>
      <div class="portal-table"><table><thead><tr><th>ユーザー</th><th>所属グループ</th></tr></thead><tbody>
      ${peopleRows(people, null, false)}</tbody></table></div></section>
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
      detail = editor = null;
      fromPortal = false;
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
    const scroll = sheet.querySelector('.directory-sheet-body')?.scrollTop ?? 0;
    const group=detail.kind==='group';
    const crumbs=group?'':hub.groupsFor(detail.id).filter(directory.canViewGroup).map(name=>link('group',name,name+' ↗')).join(' ');
    sheet.innerHTML = `<header class="directory-sheet-nav">${sheetBackButton(true)}
      <span class="sheet-kind"><span aria-hidden="true">${group?'▦':'◉'}</span> ${group?'グループ':'ユーザー'}単票</span>
      ${crumbs?`<nav class="sheet-crumbs" aria-label="所属">所属 ${crumbs}</nav>`:''}
      <button type="button" class="hbtn" data-directory-close aria-label="閉じる">✕</button></header>
      <div class="home-portal user-directory directory-sheet-body">${screen}${editor ? editorPanel() : ''}</div>`;
    if (!sheet.open) sheet.showModal();
    output.inert=true;
    sheet.querySelector('.directory-sheet-body').scrollTop = scroll;
  }

  function selectGroup(group, portal = false, remember = false) {
    if (remember && detail) history.push(detail);
    else history.length=0;
    detail = { kind: 'group', id: group };
    editor = null;
    fromPortal = portal;
    render();
    focusDetail();
  }

  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    const { directoryGroup, directoryPerson, directoryTask, directoryEditor } = button.dataset;
    if (directoryGroup != null) return selectGroup(directoryGroup,fromPortal,!!detail);
    if (directoryTask != null) {
      sheet.close();
      if (!hub.openIssue(Number(directoryTask), {back: () => {
        hub.switchTab('ユーザー');
        render();
        focusDetail();
      }})) render();
      return;
    }
    if (directoryPerson != null) {
      if (detail) history.push(detail);
      detail = { kind: 'person', id: directoryPerson, group: detail?.kind === 'group' ? detail.id : null };
      editor=null;
    }
    else if (directoryEditor) editor = directoryEditor;
    else if (button.hasAttribute('data-directory-cancel')) editor = null;
    else if (button.hasAttribute('data-directory-close')) return closeDetail();
    else if (button.hasAttribute('data-sheet-back')) {
      if (!history.length) return closeDetail();
      detail=history.pop();
      editor=null;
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
    detail = editor = null;
    fromPortal = false;
    sheet.close();
    output.inert=false;
    hub.subscribe(() => { if (!editor || actor !== hub.who() || !directory.canEdit()) render(); });
  }
  subscribe();
  return { activate: render, selectGroup, reset: subscribe };
}
