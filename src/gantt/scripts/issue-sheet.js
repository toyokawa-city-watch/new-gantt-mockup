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
  return `<label class="mg-field">状態更新<select id="imStateUpdate" aria-label="状態更新">
    <option value="">変更しない</option>${options.map(status =>
      `<option value="${status}" ${status === imStatusChoice ? 'selected' : ''}>${status}</option>`).join('')}
    </select></label>`;
}

function mgTaskBudget(row) {
  const payment = world === 'live' ? Hub.payments.read(row.id) : null;
  const missing = Hub.issueExecutionCheck(row.id).missing;
  return `<div data-issue-executions><h3>紐づく執行明細${missing ? `<span class="cnt" aria-label="執行額未入力">${missing}</span>` : ''}</h3>
    ${payment ? mgPaymentPanel(row.id) : '<p class="mg-empty">紐づく執行はありません。</p>'}
    </div>${mgIssueBudget(row.v)}`;
}

function mgFollowIssueLink(id, tab) {
  if (!mgPermitted(byId[id])) return false;
  const previous = modalId, previousTab = imLeftTab, back = imSheetBack;
  return openIssue(id, tab, undefined, () => openIssue(previous, previousTab, undefined, back));
}
