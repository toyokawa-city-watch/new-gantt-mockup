function mountHomePortal(root, hub) {
  const content = root.querySelector('[data-portal-content]');
  const managedButton = root.querySelector('[data-portal-mode="managed"]');
  const ownButton = root.querySelector('[data-portal-mode="own"]');
  const escape = value => String(value ?? '').replace(/[&<>"']/g, character =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  const hours = value => new Intl.NumberFormat('ja-JP', { maximumFractionDigits: 2 }).format(value) + '時間';
  let mode = 'own';
  let selected = null;
  let actor = hub.who();
  let managed = [];

  function tasksTable(rows, empty) {
    if (!rows.length) return '<p class="portal-empty">' + empty + '</p>';
    return `<div class="portal-table"><table><thead><tr><th>タスク</th><th>担当</th><th>期日</th><th>状態</th></tr></thead><tbody>
      ${rows.map(row => `<tr><th scope="row"><button type="button" class="portal-link" data-portal-task="${row.id}">#${row.id} ${escape(row.subject)}</button></th>
        <td>${escape(row.who || '未割当')}</td><td>${escape(row.d || '未設定')}</td><td><span class="portal-status">${escape(row.status)}</span></td></tr>`).join('')}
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
    return `<section class="portal-section" aria-labelledby="portal-task-title">
      <h2 id="portal-task-title" tabindex="-1">タスク</h2>
      <dl class="portal-metrics">${metrics.map(([key, label]) => `<div><dt>${label}</dt><dd data-portal-count="${key}">${tasks.counts[key]}件</dd></div>`).join('')}</dl>
      <h3>優先対応タスク</h3>
      ${tasksTable(tasks.priority, '優先対応のタスクはありません。')}
      <h3>検収待ち</h3>
      <div data-portal-inspections>${tasksTable(tasks.inspection, '検収待ちのタスクはありません。')}</div>
      </section>
      <section class="portal-section" aria-labelledby="portal-activity-title">
        <h2 id="portal-activity-title">活動 <small>${period.start}〜${period.end}</small></h2>
        <dl class="portal-metrics"><div><dt>今週実績</dt><dd>${hours(activity.total)}</dd></div><div><dt>内・定常活動</dt><dd>${hours(activity.routine)}</dd></div></dl>
        <div class="portal-actions"><button type="button" class="hbtn" data-portal-route="稼働日">カレンダーを開く</button>
        <button type="button" class="hbtn" data-portal-route="活動">活動を開く</button></div>
      </section>`;
  }

  function paymentLines(row) {
    return `実績 ${row.payment.actual}<br>着地見込 ${row.payment.forecast}`;
  }

  function showManaged(year) {
    const kinds = { department: 'グループ', project: 'プロジェクト', unit: 'ユニット' };
    const subject = managed.find(row => row.kind === selected?.kind && row.id === selected?.id);
    if (subject) return `<section class="portal-section" aria-labelledby="portal-managed-detail">
      <button type="button" class="hbtn" data-portal-back>管理対象へ戻る</button>
      <h2 id="portal-managed-detail" tabindex="-1">${kinds[subject.kind]}単票 · ${escape(subject.label)}</h2>
      <dl class="portal-metrics"><div><dt>未完了 / 超過 / 承認待</dt><dd>${subject.tasks.unfinished} / ${subject.tasks.late} / ${subject.tasks.waiting}</dd></div>
      <div><dt>活動（今週）</dt><dd>${hours(subject.activity.total)}</dd></div>
      <div><dt>配下タスクの執行</dt><dd>${paymentLines(subject)}</dd></div>
      <div><dt>${subject.budget === null ? '予算枠' : PORTAL_DEPARTMENT_BUDGET + ' · ' + year + '年度'}</dt><dd>${subject.budget ?? '—'}</dd></div></dl>
      </section>`;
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
      selected = null;
    }
    const today = hub.state.today;
    const period = activityPeriod(today, 'week');
    const year = budgetCalendar.fiscalYearOf(today);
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
      if (row.kind === 'department') return hub.openUserGroup(row.id, true);
      if (row.kind === 'unit') return hub.openPortalUnit(row.id);
      selected = { kind: row.kind, id: row.id };
    } else if (button.hasAttribute('data-portal-back')) {
      selected = null;
    } else if (button.dataset.portalMode) {
      mode = button.dataset.portalMode;
      selected = null;
    } else return;
    render();
    content.querySelector('h2')?.focus();
  });

  function reset() {
    selected = null;
    mode = 'own';
    hub.subscribe(render);
  }
  reset();
  return { activate: render, reset };
}
