const budgetWorkspaceTemplate=document.querySelector('#f-budget').cloneNode(true);

function mountBudgetSlice(target,hub,scope) {
  const root=budgetWorkspaceTemplate.cloneNode(true);
  root.removeAttribute('id');
  root.removeAttribute('data-mock-view');
  root.removeAttribute('inert');
  root.removeAttribute('aria-hidden');
  root.removeAttribute('role');
  root.removeAttribute('aria-label');
  root.classList.add('budget-slice');
  const title='budget-slice-'+crypto.randomUUID();
  root.querySelector('dialog h2').id=title;
  root.querySelector('dialog').setAttribute('aria-labelledby',title);
  target.replaceChildren(root);
  mountBudgetCalendar(root,hub,scope);
}

function mountBudgetCalendar(root, hub, scope) {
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
  const auxiliary = get('[data-budget-aux]');
  const history = get('[data-budget-history]');
  const executions = mountBudgetExecution(root, hub, render);
  const modes = {
    smart: '確定実績（締済）または着地見込 ／ 修正予算 ／ 予実差異',
    all: '修正予算 ／ 確定実績 ／ 着地見込',
    revised: '修正予算のみ表示',
  };
  const title = { overview: '予実概観', monthly: '月次予実', execution: '執行一覧', obic: 'OBIC突合', history: '版比較・履歴' };
  let view = scope?.view ?? 'overview';
  let actor;
  let report;
  let departments;
  let actorDepartment;
  let dialogOpener;
  let auxiliaryMessage = '';
  if(scope){
    for(const name of ['mode','department','category',...(!scope.axes?['axis']:[])]) {
      select(name).closest('label').hidden=true;
      const seg=filters.querySelector(`[data-budget-seg="${name}"]`);
      if(seg)seg.hidden=true;
    }
    select('axis').value=scope.axis??'cards';
    for(const button of root.querySelectorAll('[data-budget-view]'))button.hidden=!scope.views.includes(button.dataset.budgetView);
    for(const button of root.querySelectorAll('[data-budget-create] button'))button.hidden=true;
  }

  function syncSegments() {
    for (const seg of filters.querySelectorAll('[data-budget-seg]')) {
      const target = select(seg.dataset.budgetSeg);
      if (!target) continue;
      for (const btn of seg.querySelectorAll('[data-seg-value]')) {
        const active = btn.dataset.segValue === target.value;
        btn.setAttribute('aria-pressed', String(active));
        btn.classList.toggle('on', active);
      }
    }
  }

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
      if(!scope)select('mode').value = 'live';
      dialogOpener = null;
      auxiliaryMessage = '';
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
    select('unit').value=model.unit;
    const unit = model.unit;
    const mode = scope?model.mode:select('mode').value;
    if(!scope)model.setMode(mode);
    const department = scope?'':select('department').value;
    const category = scope?'':select('category').value;
    const axis = select('axis').value;
    const cell = select('cell').value;
    const create = !scope && mode === 'live' && model.canEdit(department || actorDepartment);
    const editable = dept => !scope?.readOnly?.() && mode === 'live' && model.canEdit(dept);
    const config = { year:model.year, department, category, mode,
      cardId:scope?.cardId,itemId:scope?.itemId,taskIds:scope?.taskIds?.() };
    report = model.report(config);
    const reconciled = !scope || scope.views.includes('obic')?model.reconciliation(report.cards.map(card=>card.id)):[];
    const differences = reconciled.filter(row=>row.difference).length;
    for (const button of root.querySelectorAll('[data-budget-view]')) {
      const key = button.dataset.budgetView;
      button.setAttribute('aria-pressed', String(view === key));
      if (key === 'obic') button.textContent = title.obic + (differences ? '（差異 ' + differences + '）' : '');
    }
    get('[data-budget-year]').textContent = model.year + '年度 · 税抜';
    get('[data-budget-mode-note]').hidden = mode!=='trial';
    for (const node of root.querySelectorAll('[data-monthly-only]')) node.hidden = view !== 'monthly';
    syncSegments();
    const createMenu = get('[data-budget-create]');
    createMenu.hidden = !create || !['overview', 'monthly'].includes(view);
    if (createMenu.hidden) createMenu.open = false;
    get('[data-budget-edit="lines"]').disabled = !report.cards.some(card => editable(card.dept));
    legend.hidden = view !== 'monthly';
    legend.textContent = view === 'monthly' ? modes[cell] + ' · — は対象なし' : '';
    executions.captureFocus();
    executionTools.hidden = view !== 'execution';
    if (executionTools.hidden) executions.reset(config, axis);
    const renderTable = view === 'execution' ? executions.render : budgetReportTables[view];
    table.hidden = !renderTable;
    table.classList.toggle('budget-overview-table', view === 'overview');
    table.classList.toggle('budget-monthly-table', view === 'monthly');
    table.setAttribute('aria-label', title[view]);
    table.innerHTML = renderTable?.(report, axis, { ...config, unit, editable, headingPrefix:dialog.getAttribute('aria-labelledby'), closedUntil:model.closedUntil, cell, reconciled,
      readOnly:scope?.readOnly?.(),taskOnly:Boolean(scope?.taskOnly),taskScoped:Boolean(scope?.taskIds),scoped:Boolean(scope),
      openTask:scope?.openTask,differences:view==='history'?model.compare(config):[] }) ?? '';
    if (view === 'overview') {
      table.style.setProperty('--budget-overview-amount-chars', table.firstElementChild.dataset.amountChars + 'ch');
    }
    else table.style.removeProperty('--budget-overview-amount-chars');
    renderAuxiliary(config, reconciled, unit);
    message.hidden = !!renderTable && report[axis].length > 0;
    message.textContent = renderTable ? '条件に一致する予算はありません' : title[view] + 'は準備中です';
    scroll.scrollLeft = resetScope || actorChanged ? 0 : scrollLeft;
    scroll.scrollTop = resetScope || actorChanged ? 0 : scrollTop;
    if (!resetScope && !actorChanged && !dialog.open) {
      restoreButton(currentButton);
      if (!executionTools.hidden) executions.restoreFocus();
    }
  }

  function renderAuxiliary(config, reconciled, unit) {
    const { mode, department } = config;
    auxiliary.hidden = !['obic','history'].includes(view);
    history.hidden = view!=='history';
    const disabled = condition => condition ? '' : 'disabled';
    const control = (action,label,enabled) =>
      `<button type="button" class="hbtn" data-budget-aux-action="${action}" ${disabled(enabled)}>${label}</button>`;
    if (view==='obic') {
      const enabled = !scope?.readOnly?.()&&mode==='live' && reconciled.some(row=>model.canEdit(row.dept));
      auxiliary.innerHTML = control('reflect','差異を突合調整行として反映',enabled);
    } else if (view==='history') {
      auxiliary.innerHTML = control('trial','試算モードで編集',model.canEdit(department||undefined)) +
        control('snapshot','スナップショット保存',model.canEdit(department||undefined));
      const open = new Set([...history.querySelectorAll('details[open]')].map(node=>node.dataset.budgetSnapshot));
      history.innerHTML = budgetReportTables.records(model.snapshots(),model.history(config),unit);
      for (const details of history.querySelectorAll('details')) details.open=open.has(details.dataset.budgetSnapshot);
    }
    if (!auxiliary.hidden) auxiliary.insertAdjacentHTML('beforeend',
      ` <span role="status" data-budget-aux-status>${escape(auxiliaryMessage)}</span>`);
  }

  function auxiliaryStatus(text) {
    auxiliaryMessage = text;
    auxiliary.querySelector('[data-budget-aux-status]').textContent = text;
  }

  filters.addEventListener('change', event => {
    auxiliaryMessage = '';
    if(event.target.name==='unit')model.setUnit(event.target.value);
    if(event.target.name==='axis')scope?.onAxis?.(event.target.value);
    render(['category','axis','department'].includes(event.target.name));
  });
  table.addEventListener('change', event => {
    const id = event.target.dataset.budgetObicValue;
    if (!id) return;
    try {
      model.setObic(id,event.target.value);
      auxiliaryStatus('OBIC会計実績を保存しました');
    } catch (error) {
      auxiliaryStatus(error.message);
      render();
    }
  });
  root.addEventListener('click', event => {
    const addMenu = get('[data-budget-create]');
    if (addMenu?.open && !event.target.closest('[data-budget-create]')) addMenu.open = false;
    const button = event.target.closest('button');
    if (!button) return;
    const segGroup = button.closest('[data-budget-seg]');
    if (segGroup && button.dataset.segValue != null) {
      const target = select(segGroup.dataset.budgetSeg);
      if (target && target.value !== button.dataset.segValue) {
        target.value = button.dataset.segValue;
        target.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return;
    }
    if (button.hasAttribute('data-close-detail')) dialog.close();
    if (button.dataset.budgetView) {
      view = button.dataset.budgetView;
      scope?.onView?.(view);
      auxiliaryMessage = '';
      render(true);
    }
    if (button.dataset.budgetAuxAction) {
      const action = button.dataset.budgetAuxAction;
      try {
        if (action==='reflect') {
          const ids = report.cards.filter(card=>model.canEdit(card.dept)).map(card=>card.id);
          const count = model.reflectObic(ids);
          const remaining = model.reconciliation(report.cards.map(card=>card.id));
          auxiliaryStatus(count ? count + '件のOBIC突合調整を登録しました' :
            remaining.some(row=>row.difference) ? '編集できる予算カードに差異はありません' :
            remaining.some(row=>row.difference==null) ? 'OBIC実績の登録済みカードはすべて一致しています' :
            'すでに全カードがOBIC実績と一致しています');
        }
        if (action==='trial') {
          select('mode').value = 'trial';
          view = 'execution';
          auxiliaryMessage = '';
          render(true);
          get('[data-budget-view="execution"]').focus();
        }
        if (action==='snapshot') {
          model.saveSnapshot({ year:model.year, mode:select('mode').value,
            department:select('department').value, category:select('category').value });
          auxiliaryStatus('スナップショットを保存しました');
        }
      } catch (error) { auxiliaryStatus(error.message); }
      return;
    }
    const id = button.dataset.id;
    if (button.dataset.budgetOpen) {
      const type=button.dataset.budgetOpen;
      if (type === 'overview-text') {
        dialogOpener = buttonKey(button);
        dialog.querySelector('h2').textContent = button.textContent;
        const basis = button.closest('tr').querySelector('.budget-meta-text').textContent;
        const detail = dialog.querySelector('[data-budget-detail]');
        const paragraph = document.createElement('p');
        paragraph.textContent = basis;
        detail.replaceChildren(...(basis ? [paragraph] : []));
        dialog.showModal();
        return;
      }
      if(scope?.[type==='cards'?'cardId':'itemId']===id)return;
      if(scope?.openRecord)scope.openRecord(type,id);
      else hub.openReservationRecord(type,id);
      return;
    }
    if (button.dataset.budgetEdit && model.mode === 'live' && !scope?.readOnly?.()) {
      const addMenu = get('[data-budget-create]');
      if (addMenu?.open) addMenu.open = false;
      const line=report.lines.find(line=>line.id===id);
      const dept = line?.card.dept||select('department').value || actorDepartment;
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
  const unsubscribe=hub.subscribe(()=>{
    if(!root.isConnected)unsubscribe();
    else render();
  });
  render();
}
