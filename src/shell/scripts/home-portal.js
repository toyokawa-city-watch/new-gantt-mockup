function mountHomePortal(root, hub) {
  const content = root.querySelector('[data-portal-content]');
  const managedButton = root.querySelector('[data-portal-mode="managed"]');
  const ownButton = root.querySelector('[data-portal-mode="own"]');
  const escape = value => String(value ?? '').replace(/[&<>"']/g, character =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  const hours = value => new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 2 }).format(value) + '時間';
  let mode = 'own';
  let actor = hub.who();
  let managed = [];

  function tasksTable(rows, empty, today) {
    if (!rows.length) return '<p class="portal-empty">' + empty + '</p>';
    return `<div class="portal-table"><table><thead><tr><th>タスク</th><th>担当</th><th>期日</th><th>状態</th></tr></thead><tbody>
      ${rows.map(row => {
        const overdue = today && row.d && row.d < today && row.status !== '完了';
        return `<tr><th scope="row"><button type="button" class="portal-link" data-portal-task="${row.id}">#${row.id} ${escape(row.subject)}</button></th>
        <td>${escape(row.who || '未割当')}</td><td class="${overdue ? 'portal-due-late' : ''}">${escape(row.d || '未設定')}</td><td><span class="portal-status">${escape(row.status)}</span></td></tr>`;
      }).join('')}
      </tbody></table></div>`;
  }

  function showOwn(period) {
    const state = hub.state;
    const tasks = portalOwnTasks(state.rows.filter(row => hub.canViewIssue(row.id)), actor, state.today, period);
    const entries = state.entries.filter(entry => entry.user === actor &&
      portalVisibleActivity(entry, hub.canViewProject, hub.canViewIssue));
    const activity = portalActivity(entries, period);
    const metrics = [
      ['late', '期日超過'], ['week', '今週が期日'], ['returned', '差し戻し'], ['inspection', '検収待ち']
    ];
    return `<div class="portal-own-grid"><section class="portal-section" aria-labelledby="portal-task-title">
      <h2 id="portal-task-title" tabindex="-1">タスク</h2>
      <dl class="portal-metrics">${metrics.map(([key, label]) => {
        const count = tasks.counts[key];
        const alert = key === 'late' && count > 0;
        return `<div class="${alert ? 'is-alert' : ''}"><dt>${label}</dt><dd data-portal-count="${key}">${count}件</dd></div>`;
      }).join('')}</dl>
      <h3>優先対応タスク</h3>
      ${tasksTable(tasks.priority, '優先対応のタスクはありません。', state.today)}
      <h3>検収待ち</h3>
      <div data-portal-inspections>${tasksTable(tasks.inspection, '検収待ちのタスクはありません。', state.today)}</div>
      </section>
      <section class="portal-section portal-activity-card" aria-labelledby="portal-activity-title">
        <h2 id="portal-activity-title">活動 <small>${period.start}〜${period.end}</small></h2>
        <dl class="portal-metrics portal-metrics-compact"><div><dt>今週実績</dt><dd>${hours(activity.total)}</dd></div><div><dt>内・定常活動</dt><dd>${hours(activity.routine)}</dd></div></dl>
        <div class="portal-actions"><button type="button" class="hbtn" data-portal-route="稼働日">カレンダーを開く</button>
        <button type="button" class="hbtn" data-portal-route="活動">活動を開く</button></div>
      </section></div>`;
  }

  function paymentLines(row) {
    return `実績 ${row.payment.actual}<br>未執行予定 ${row.payment.soft??'—'}<br>着地見込 ${row.payment.forecast}`;
  }

  function showManaged(year) {
    const kinds = { department: 'グループ', project: 'プロジェクト', unit: 'ユニット' };

    return `<section class="portal-section" aria-labelledby="portal-managed-title">
      <h2 id="portal-managed-title" tabindex="-1">管理対象</h2>
      <div class="portal-table"><table><thead><tr><th>管理対象</th><th>タスク（未完了 / 超過 / 承認待）</th>
        <th>活動（今週）</th><th>予算</th></tr></thead>
        <tbody>${managed.map((row, index) => `<tr>
          <th scope="row"><small>${kinds[row.kind]}</small><button type="button" class="portal-link" data-portal-managed="${index}">${escape(row.label)}</button></th>
          <td>${row.tasks.unfinished} / ${row.tasks.late} / ${row.tasks.waiting}</td><td>${hours(row.activity.total)}</td>
          <td>${paymentLines(row)}<br>${row.budget === null ? '予算枠 —' : `<small>${PORTAL_DEPARTMENT_BUDGET} · ${year}年度</small><strong>${row.budget}</strong>`}</td>
        </tr>`).join('')}</tbody></table></div>
    </section>`;
  }

  function render() {
    if (!root.classList.contains('on')) return;
    if (actor !== hub.who()) {
      actor = hub.who();
      mode = 'own';
    }
    const today = hub.state.today;
    const period = activityPeriod(today, 'week');
    const year = hub.reservationBudget.year;
    managedButton.hidden = !hub.hasPortalManaged();
    if (managedButton.hidden) mode = 'own';
    ownButton.setAttribute('aria-pressed', String(mode === 'own'));
    managedButton.setAttribute('aria-pressed', String(mode === 'managed'));
    managed = mode === 'managed' ? hub.portalManaged(period, year) : [];
    content.innerHTML = mode === 'own' ? showOwn(period) : showManaged(year);
  }

  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.portalTask) return hub.openIssue(Number(button.dataset.portalTask));
    if (button.dataset.portalRoute) return hub.switchTab(button.dataset.portalRoute);
    if (button.dataset.portalManaged != null) {
      const row = managed[Number(button.dataset.portalManaged)];
      if (row.kind === 'department') return hub.openUserGroup(row.id, true, () => {
        const index = managed.findIndex(candidate => candidate.kind === row.kind && candidate.id === row.id);
        const opener = content.querySelector('[data-portal-managed="' + index + '"]');
        (opener || (managedButton.hidden ? ownButton : managedButton)).focus({preventScroll: true});
      });
      if (row.kind === 'unit') return hub.openPortalUnit(row.id);
      return hub.openPortalProject(row.id);
    } else if (button.dataset.portalMode) {
      mode = button.dataset.portalMode;
    } else return;
    render();
    content.querySelector('h2')?.focus();
  });

  function reset() {
    mode = 'own';
    hub.subscribe(render);
  }
  reset();
  return { activate: render, reset };
}
