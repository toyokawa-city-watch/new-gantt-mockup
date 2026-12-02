function mountBudgetCalendar(root, hub, today) {
  const get = selector => root.querySelector(selector);
  const yearInput = get('[name="budgetCalendarYear"]');
  const projectInput = get('[name="budgetCalendarProject"]');
  const metricInput = get('[name="budgetCalendarMetric"]');
  const scroll = get('.budget-calendar-scroll');
  const table = get('[data-budget-calendar-table]');
  const details = get('dialog');
  const limits = get('[data-budget-annual-limits]');
  const monthly = get('[data-budget-monthly]');
  const todayYear = budgetCalendar.fiscalYearOf(today);
  const todayMonth = Number(today.slice(5, 7));
  const number = new Intl.NumberFormat('ja-JP');
  const yen = amount => number.format(amount) + '円';
  const escape = value => String(value ?? '').replace(/[&<>"']/g, character =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  const expanded = new Set();
  let year = todayYear, month = null, projectId = null, actor = hub.who();
  let cells = [], openEntries = [], drilldownPosition = null;

  function render({ resetScroll = false, focusMonth = null } = {}) {
    const { scrollLeft, scrollTop } = scroll;
    if (actor !== hub.who()) {
      actor = hub.who();
      projectId = null;
      expanded.clear();
      if (details.open) details.close();
      get('[data-budget-detail]').replaceChildren();
      openEntries = [];
      drilldownPosition = null;
    }
    const input = hub.budgets.calendar();
    const projects = input.projects.sort((left, right) => left.name.localeCompare(right.name, 'ja'));
    projectInput.innerHTML = '<option value="">すべてのプロジェクト</option>' + projects.map(project =>
      `<option value="${project.id}">${escape(project.name)}</option>`).join('');
    if (!projects.some(project => project.id === projectId)) projectId = null;
    projectInput.value = projectId ?? '';
    yearInput.value = year;
    const departmentSummary = get('[data-budget-departments]');
    const departments = hub.managedDepartments();
    departmentSummary.hidden = !departments.length;
    departmentSummary.textContent = departments.length
      ? PORTAL_DEPARTMENT_BUDGET + '　' + departments.map(department => department + ' ' + hub.departmentBudget(department, year)).join(' ／ ')
      : '';
    const metric = metricInput.value;
    const report = budgetCalendar.matrix(input, { year, month, projectId, metric });
    const columns = budgetCalendar.periods(year, month);
    monthly.hidden = month == null;
    get('[data-budget-period]').textContent = month == null ? `${year}年度` : `${year + Number(month < 4)}年${month}月`;
    get('[data-budget-basis]').textContent = {
      forecast: 'カードの対象月で集計します。年枠は表の下に参考値として表示します。',
      planned: '予定支払日で集計します。確定済みの支払も当初の予定額を表示します。',
      actual: '有効な確定・訂正・返金の支払日で集計します。'
    }[metric];
    get('[data-budget-navigation="-1"]').disabled = year === 1 && (month == null || month === 4);
    get('[data-budget-navigation="1"]').disabled = year === 9999 && (month == null || month === 3);
    cells = [];
    const row = (label, heading, values, className) => `<tr class="${className}"><th scope="row">${heading}</th>${columns.map(column => {
      const cell = values.get(column.key);
      if (!cell) return '<td><span aria-label="計上なし">—</span></td>';
      const text = cell.amount == null ? '金額未定' : yen(cell.amount) + (cell.hasUnknown ? ' ＋ 未定' : '');
      const index = cells.push({ ...cell, period: column.label, label }) - 1;
      return `<td><button type="button" class="budget-calendar-value" data-budget-cell="${index}"
        aria-label="${escape(label + ' ' + column.label + ' ' + text)}">${text}</button></td>`;
    }).join('')}</tr>`;
    const header = columns.map(column => `<th scope="col" data-period-key="${column.key}">${column.month
      ? `<button type="button" class="budget-calendar-value" data-budget-month="${column.month}">${column.label}</button>`
      : column.label}</th>`).join('');
    table.innerHTML = `<thead><tr><th scope="col">科目・明細</th>${header}</tr></thead><tbody>
      ${row('合計', '合計', report.total, 'budget-calendar-total')}
      ${report.groups.map((group, index) => {
        const isExpanded = expanded.has(group.account);
        const groupButton = `<button type="button" class="budget-calendar-group" aria-expanded="${isExpanded}"
          data-budget-group="${index}"><span aria-hidden="true">${isExpanded ? '▾' : '▸'}</span> ${escape(group.account)}</button>`;
        return row(group.account, groupButton, group.cells, 'budget-calendar-account') + (isExpanded
          ? group.rows.map(item => row(item.name, `${escape(item.name)}<small>${escape([item.projectName, item.versionName].filter(Boolean).join(' ／ '))}</small>`,
            item.cells, 'budget-calendar-row')).join('') : '');
      }).join('')}
      ${report.groups.length ? '' : `<tr><td class="budget-calendar-empty" colspan="${columns.length + 1}">この期間に計上された明細はありません。</td></tr>`}</tbody>`;
    table.onclick = event => {
      const button = event.target.closest('button');
      if (!button) return;
      if (button.dataset.budgetMonth) {
        month = Number(button.dataset.budgetMonth);
        render({ resetScroll: true });
        monthly.focus();
      } else if (button.dataset.budgetGroup != null) {
        const index = Number(button.dataset.budgetGroup);
        const account = report.groups[index].account;
        expanded.has(account) ? expanded.delete(account) : expanded.add(account);
        render();
        table.querySelector(`[data-budget-group="${index}"]`)?.focus({ preventScroll: true });
      } else if (button.dataset.budgetCell != null) openDetail(cells[Number(button.dataset.budgetCell)]);
    };
    limits.hidden = metric !== 'forecast' || !report.annualLimits.length;
    limits.innerHTML = limits.hidden ? '' : `<strong>年枠（参考）</strong><ul>${report.annualLimits
      .map(item => `<li>${escape(item.name)}　${yen(item.annualLimit)}</li>`).join('')}</ul>`;
    scroll.scrollLeft = resetScroll ? 0 : scrollLeft;
    scroll.scrollTop = resetScroll ? 0 : scrollTop;
    if (focusMonth) table.querySelector(`[data-budget-month="${focusMonth}"]`)?.focus();
  }

  function openDetail(cell) {
    openEntries = cell.entries;
    const kinds = { forecast: '現在見込', planned: '支払予定', confirm: '確定', correct: '訂正後の確定', refund: '返金' };
    get('[data-budget-detail]').innerHTML = `<p>${escape(cell.label)} ／ ${escape(cell.period)} ／
      <strong>${cell.amount == null ? '金額未定' : yen(cell.amount)}${cell.amount != null && cell.hasUnknown ? ' ＋ 未定' : ''}</strong></p>
      ${cell.entries.map((entry, index) => `<article>
        <strong>${escape(entry.name)}　${entry.amount == null ? '金額未定' : yen(entry.amount)}</strong>
        <p>${escape([entry.projectName, entry.versionName, entry.stage].filter(Boolean).join(' ／ '))}</p>
        <p>${kinds[entry.kind]}${entry.date ? ' ／ ' + escape(entry.date) : ''}${entry.serviceMonth ? ' ／ 役務月 ' + escape(entry.serviceMonth) : ''}</p>
        ${entry.card ? `<button type="button" class="hbtn" data-budget-open="card" data-entry="${index}">予算カードを開く</button>
          <button type="button" class="hbtn" data-budget-open="version" data-entry="${index}">ユニット単票を開く</button>` : ''}
        ${entry.issue ? `<button type="button" class="hbtn" data-budget-open="issue" data-entry="${index}">#${entry.issue.id} 支払タスクを開く</button>` : ''}
      </article>`).join('')}`;
    details.showModal();
  }

  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.dataset.tab) {
      if (button.dataset.tab !== '予算') hub.switchTab(button.dataset.tab);
    } else if (button.hasAttribute('data-close-detail')) details.close();
    else if (button.dataset.budgetOpen) {
      const entry = openEntries[Number(button.dataset.entry)];
      if (!entry || actor !== hub.who()) return;
      drilldownPosition = { left: scroll.scrollLeft, top: scroll.scrollTop };
      details.close();
      if (button.dataset.budgetOpen === 'issue') {
        hub.openBudgetRecord({ issueId: entry.issue.id, paymentSourceId: entry.sourceId });
      } else {
        hub.openBudgetRecord({ versionId: entry.card.versionId,
          cardId: button.dataset.budgetOpen === 'card' ? entry.card.id : null });
      }
    } else if (button.hasAttribute('data-budget-monthly')) {
      const focusMonth = month;
      month = null;
      render({ resetScroll: true, focusMonth });
    } else if (button.hasAttribute('data-budget-today')) {
      year = todayYear;
      if (month != null) month = todayMonth;
      render({ resetScroll: true });
      table.querySelector(`[data-period-key="${month == null ? today.slice(0, 7) : today}"]`)?.scrollIntoView({ block: 'nearest', inline: 'center' });
    } else if (button.dataset.budgetNavigation) {
      const amount = Number(button.dataset.budgetNavigation);
      if (month == null) year += amount;
      else {
        if (month === 4 && amount === -1) year--;
        if (month === 3 && amount === 1) year++;
        month = (month + 11 + amount) % 12 + 1;
      }
      render({ resetScroll: true });
    }
  });
  yearInput.onchange = () => {
    if (yearInput.value && yearInput.validity.valid) year = yearInput.valueAsNumber;
    render({ resetScroll: true });
  };
  projectInput.onchange = () => {
    projectId = projectInput.value ? Number(projectInput.value) : null;
    render();
  };
  metricInput.onchange = () => render();
  hub.subscribe(() => {
    if (root.classList.contains('on') || actor !== hub.who()) render();
  });
  hub.registerScreen(root.id, { activate: () => {
    render();
    if (!drilldownPosition) return;
    scroll.scrollLeft = drilldownPosition.left;
    scroll.scrollTop = drilldownPosition.top;
    drilldownPosition = null;
    scroll.focus({ preventScroll: true });
  } });
}
