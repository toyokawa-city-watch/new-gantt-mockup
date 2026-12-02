let imSheetBack, imSheetExpected, imSheetActor;
let imStatusChoice = '', imSaveError = '';

bindSheetDismiss(mdl, event => event.target === mdl, closeIssue);
mdl.addEventListener('cancel', event => {
  event.preventDefault();
  if (lb.classList.contains('open')) closeLightbox();
  else closeIssue();
});

function showIssueSheet() {
  mdl.classList.add('open');
  mdl.setAttribute('aria-hidden','false');
  if (!mdl.open) mdl.showModal();
}

function mgIssueHasEdits() {
  return imDirty || !!(imStatusChoice || imCmtText || imCmtFiles.length);
}

function mgIssueSaveError(message) {
  imSaveError = message;
  const error = mdl.querySelector('#imSaveError');
  if (error) {
    error.textContent = message;
    error.hidden = false;
  } else toast(message);
  return false;
}

function issueAttachments(id) {
  return [
    ...(ATTACHMENTS[id] ?? []),
    ...(Hub.state.issueAttachments?.[id] ?? []).filter(file => !file.privateTo || file.privateTo === Hub.who())
  ];
}

function mgIssueStateField(row) {
  if (Hub.issueExecutionLocked(row)) return '<p>月次締済みの執行があるため状態は完了で固定されています。</p>';
  const options = [];
  if (row.status !== '承認待ち') {
    for (const status of ['新規','進行中']) if (status !== row.status) options.push(status);
    if (row.who === Hub.who() && row.status !== '完了') options.push('承認待ち');
  }
  if (row.requester === Hub.who()) {
    if (row.status === '承認待ち' || (row.who === Hub.who() && row.status !== '完了')) options.push('完了');
    if (row.status === '承認待ち') options.push('差し戻し');
  }
  const execution = Hub.issueExecutionCheck(row.id);
  const trial = execution.rows && Hub.reservationBudget.mode==='trial';
  return `<label class="mg-field">状態更新<select id="imStateUpdate" aria-label="状態更新">
    <option value="">変更しない</option>${options.map(status =>
      `<option value="${status}" ${status === imStatusChoice ? 'selected' : ''}
        ${trial && (execution.completed || ['完了','差し戻し'].includes(status)) ? 'disabled' : ''}>${status}</option>`).join('')}
    </select></label>`;
}

function mgTaskBudget(row) {
  const payment = world === 'live' ? Hub.payments.read(row.id) : null;
  const { missing, rows } = Hub.issueExecutionCheck(row.id);
  if (rows && world === 'live') return `<section class="budget-calendar" data-task-budget>
    <div data-budget-execution-tools></div><div class="budget-calendar-scroll" tabindex="0" role="region" aria-label="執行明細">
    <table data-budget-table aria-label="執行一覧"></table></div>
    <dialog class="budget-calendar-detail" aria-labelledby="task-budget-dialog-title"><h2 id="task-budget-dialog-title"></h2><div data-budget-detail></div>
    <form method="dialog"><button type="submit" class="hbtn">閉じる</button></form></dialog></section>`;
  return `<div data-issue-executions><h3>紐づく執行明細${missing ? `<span class="cnt" aria-label="執行額未入力">${missing}</span>` : ''}</h3>
    ${payment ? mgPaymentPanel(row.id) : '<p class="mg-empty">紐づく執行はありません。</p>'}
    </div>${mgIssueBudget(row.v)}`;
}

function mgMountTaskBudget(root, id) {
  const table = root.querySelector('[data-budget-table]');
  const dialog = root.querySelector('dialog');
  const model = Hub.reservationBudget;
  const view = mountBudgetExecution(root, Hub, render);
  function render() {
    const mode = model.mode;
    const report = model.report({ year:model.year, taskIds:new Set([id]), mode });
    view.captureFocus();
    table.innerHTML = view.render(report, 'cards', { unit:'万円', mode, taskOnly:true, readOnly:!Hub.canEditIssue(id) });
    if (!dialog.open) view.restoreFocus();
  }
  bindSheetDismiss(dialog,event=>sheetDialogOutside(dialog,event),()=>dialog.close());
  render();
}

function mgExecutionMissingBadge(id) {
  const { missing, rows } = Hub.issueExecutionCheck(id);
  return missing && rows?.length ? ` <span class="cnt" aria-label="執行額未入力 ${missing}件">${missing}</span>` : '';
}

function mgExecutionSheetActions(row) {
  if (!row || world !== 'live') return '';
  const execution = Hub.issueExecutionCheck(row.id);
  if (!execution.rows) return '';
  const allowed = execution.rows.length && Hub.canEditIssue(row.id) && Hub.reservationBudget.mode==='live';
  if (Hub.issueExecutionLocked(row)) return '<span>完了・月次締済（差し戻し不可）</span>';
  if (execution.completed) return `<span>完了・執行確定済</span>
    <button type="button" class="hbtn" data-issue-set-execution="進行中" ${allowed?'':'disabled'}>進行中に戻す</button>`;
  const hint = execution.missing ? '未入力 ' + execution.missing + '件' : '下書き済・再確定';
  return `<button type="button" class="hbtn" data-issue-set-execution="完了" ${allowed?'':'disabled'}>タスクを完了にする（${hint}）</button>`;
}

function mgFollowIssueLink(id, tab) {
  if (!mgPermitted(byId[id])) return false;
  const previous = modalId, previousTab = imLeftTab, back = imSheetBack;
  return openIssue(id, tab, undefined, () => openIssue(previous, previousTab, undefined, back));
}
