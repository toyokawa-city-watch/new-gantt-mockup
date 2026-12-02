function mountBudgetCalendar(root, hub) {
  const model = hub.reservationBudget;
  const { escape } = budgetReportTables;
  const get = selector => root.querySelector(selector);
  const filters = get('[data-budget-filters]');
  const select = name => filters.querySelector('select[name="' + name + '"]');
  const table = get('[data-budget-table]');
  const scroll = get('.budget-calendar-scroll');
  const dialog = get('dialog');
  const message = get('[data-budget-message]');
  const legend = get('[data-budget-legend]');
  const executionTools = get('[data-budget-execution-tools]');
  const executions = mountBudgetExecution(root, hub, render);
  const modes = {
    smart: '確定実績（締済）または着地見込 ／ 修正予算 ／ 予実差異',
    all: '修正予算 ／ 確定実績 ／ 着地見込',
    revised: '修正予算のみ表示',
  };
  const title = { overview: '予実概観', monthly: '月次予実', execution: '執行一覧', obic: 'OBIC突合', history: '版比較・履歴' };
  let view = 'overview';
  let actor;
  let report;
  let departments;
  let actorDepartment;
  let dialogOpener;

  function buttonKey(button) {
    if (!button) return null;
    const { budgetOpen, budgetEdit, id } = button.dataset;
    return budgetOpen || budgetEdit ? { budgetOpen, budgetEdit, id } : null;
  }

  function restoreButton(key) {
    if (!key) return;
    const button = [...root.querySelectorAll('[data-budget-open], [data-budget-edit]')].find(control =>
      Object.keys(key).every(field => control.dataset[field] === key[field]));
    button?.focus({ preventScroll:true });
  }

  function context() {
    if (actor !== hub.who()) {
      actor = hub.who();
      actorDepartment = hub.state.people.find(person => person.name === actor)?.dept ?? '';
      select('mode').value = 'live';
      dialogOpener = null;
      if (dialog.open) dialog.close();
    }
    const all = model.report({ year: model.year });
    const next = [...new Set([...hub.state.people.map(person => person.dept), ...all.cards.map(card => card.dept)].filter(Boolean))];
    const department = !departments ? actorDepartment : select('department').value;
    departments = next;
    select('department').replaceChildren(new Option('全部署（全社）', ''), ...departments.map(dept =>
      new Option(dept + (dept === actorDepartment ? '（自部署）' : ''), dept)));
    select('department').value = departments.includes(department) ? department : '';
  }

  function render(resetScope = false) {
    const { scrollLeft, scrollTop } = scroll;
    const currentButton = table.contains(document.activeElement) ? buttonKey(document.activeElement) : null;
    const actorChanged = actor !== hub.who();
    if (actorChanged) departments = null;
    context();
    const unit = select('unit').value;
    const mode = select('mode').value;
    model.setMode(mode);
    const department = select('department').value;
    const category = select('category').value;
    const axis = select('axis').value;
    const cell = select('cell').value;
    const create = mode === 'live' && model.canEdit(department || actorDepartment);
    const editable = dept => mode === 'live' && model.canEdit(dept);
    report = model.report({ year: model.year, department, category, mode });
    const differences = report.cards.filter(card => card.obicAct != null &&
      card.obicAct !== (model.obicActual(card.id) ?? 0)).length;
    for (const button of root.querySelectorAll('[data-budget-view]')) {
      const key = button.dataset.budgetView;
      button.setAttribute('aria-pressed', String(view === key));
      if (key === 'obic') button.textContent = title.obic + (differences ? '（差異 ' + differences + '）' : '');
    }
    get('[data-budget-year]').textContent = model.year + '年度 · 税抜';
    get('[data-monthly-only]').hidden = view !== 'monthly';
    get('[data-budget-create]').hidden = !create || !['overview', 'monthly'].includes(view);
    get('[data-budget-edit="lines"]').disabled = !report.cards.some(card => editable(card.dept));
    legend.hidden = view !== 'monthly';
    legend.textContent = view === 'monthly' ? modes[cell] + ' · — は対象なし' : '';
    executions.captureFocus();
    executionTools.hidden = view !== 'execution';
    if (executionTools.hidden) executions.reset();
    const renderTable = view === 'execution' ? executions.render : budgetReportTables[view];
    table.hidden = !renderTable;
    table.setAttribute('aria-label', title[view]);
    table.innerHTML = renderTable?.(report, axis, { unit, editable, year: model.year, closedUntil: model.closedUntil, cell, mode, department, category }) ?? '';
    message.hidden = !!renderTable && report[axis].length > 0;
    message.textContent = renderTable ? '条件に一致する予算はありません' : title[view] + 'は準備中です';
    scroll.scrollLeft = resetScope || actorChanged ? 0 : scrollLeft;
    scroll.scrollTop = resetScope || actorChanged ? 0 : scrollTop;
    if (!resetScope && !actorChanged && !dialog.open) {
      restoreButton(currentButton);
      if (!executionTools.hidden) executions.restoreFocus();
    }
  }

  function openRecord(type, id) {
    const row = report[type].find(record => record.id === id);
    if (!row) return false;
    const name = type === 'cards' ? [row.acct, row.sub].filter(Boolean).join(' / ') : row.name;
    dialog.querySelector('h2').textContent = row.id + ' ' + name;
    const unit = select('unit').value;
    const format = name => budgetReservations.format(row.totals[name], unit);
    const content = dialog.querySelector('[data-budget-detail]');
    const edit = select('mode').value === 'live' && model.canEdit(row.dept)
      ? `<button type="button" class="hbtn" data-budget-edit="${type}" data-id="${escape(id)}">編集</button>` : '';
    content.innerHTML = `<dl class="budget-record-summary">
      <div><dt>部署</dt><dd>${escape(row.dept)}</dd></div>
      <div><dt>修正予算（${unit}）</dt><dd>${format('revised')}</dd></div>
      <div><dt>着地見込（${unit}）</dt><dd>${format('landing')}</dd></div>
      <div><dt>予算残（${unit}）</dt><dd>${format('budgetLeft')}</dd></div>
    </dl>${edit}`;
    dialog.showModal();
    return true;
  }

  filters.addEventListener('change', event => render(['category', 'axis', 'department'].includes(event.target.name)));
  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-close-detail')) dialog.close();
    if (button.dataset.budgetView) {
      view = button.dataset.budgetView;
      render(true);
    }
    const id = button.dataset.id;
    if (button.dataset.budgetOpen) {
      dialogOpener = buttonKey(button);
      openRecord(button.dataset.budgetOpen, id);
    }
    if (button.dataset.budgetEdit && select('mode').value === 'live') {
      const dept = select('department').value || actorDepartment;
      if (!model.canEdit(dept)) return;
      if (!dialog.open) dialogOpener = buttonKey(button);
      budgetRecordForm.show(dialog, model, { type: button.dataset.budgetEdit, id,
        departments: departments.filter(name => model.canEdit(name)), defaults: { dept, cat: select('category').value || 'opex', mode: 'A' } });
    }
  });
  bindSheetDismiss(dialog, event => sheetDialogOutside(dialog, event), () => dialog.close());
  dialog.addEventListener('close', () => {
    restoreButton(dialogOpener);
    dialogOpener = null;
  });
  hub.subscribe(() => render());
  render();
}
