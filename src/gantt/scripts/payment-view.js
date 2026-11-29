function mgOpenPayment(issueId,onReturn) {
  mgDialogEl.close();
  mgReceive('支払チケット');
  if(onReturn)mgSetVersionIssueReturn(onReturn);
  openIssue(issueId, 'related');
}

function mgPaymentCardAction(card) {
  if (world !== 'live' || !card) return '';
  const payment = Hub.payments.forCard(card.id);
  if (payment) return '<button class="btn sm" type="button" data-payment-card>支払チケットを開く</button>';
  return Hub.payments.canCreate(card.id)
    ? '<button class="btn sm" type="button" data-payment-card>支払チケットを作成</button>' : '';
}

function mgNewPayment(card, back, onReturn) {
  const actor = Hub.who();
  const assignees = Hub.state.people.map(({ name }) =>
    `<option ${name === actor ? 'selected' : ''}>${escHtml(name)}</option>`).join('');
  const issues = Hub.state.rows.filter(row => Hub.canViewIssue(row.id)).map(row =>
    `<option value="${row.id}">#${row.id} ${escHtml(row.subject)}</option>`).join('');
  mgDialog('支払チケットを作成', `
    <button class="btn sm" type="button" data-payment-back>予算カードへ戻る</button>
    <p>${escHtml(card.name)} <strong>${mgBudgetAmount(card.amount)}</strong></p>
    <div class="mg-two">
      <label class="mg-field">担当者<select name="who" required>${assignees}</select></label>
      <label class="mg-field">期日<input name="due" type="date" required></label>
    </div>
    <details><summary>関連タスクを指定</summary><div class="mg-two">
      ${paymentModel.stages.map(([key, label]) =>
        `<label class="mg-field">${label}<select name="${key}"><option value="">未指定</option>${issues}</select></label>`).join('')}
    </div></details>`, '作成', fields => {
    if (world !== 'live' || actor !== Hub.who()) return mgDialogError('操作する状態が変わりました');
    if (JSON.stringify(Hub.budgets.read({ type: 'live' }).cards.find(item => item.id === card.id)) !== JSON.stringify(card)) {
      return mgDialogError('カードが更新されました。画面を開き直してください');
    }
    try {
      const issue = Hub.payments.create(card.id, card.versionId, Object.fromEntries(fields));
      if (!issue) return mgDialogError('ブラウザに保存できませんでした');
      mgOpenPayment(issue.id,onReturn);
      return true;
    } catch (error) {
      return mgDialogError(error.message);
    }
  },{onDismiss:onReturn?back:undefined});
  mgDialogEl.querySelector('[data-payment-back]').onclick = back;
}

function mgPaymentPanel(id) {
  if (world !== 'live') return '';
  const payment = Hub.payments.read(id);
  if (!payment) return '';
  const pending = Hub.payments.pending(id);
  const decision = budgetModel.documentUrl(payment.decisionUrl);
  const actual = payment.actual;
  const related = paymentModel.stages.flatMap(([key, label]) => {
    const target = payment.references[key];
    if (!target) return [];
    const row = Hub.state.rows.find(item => item.id === target);
    return [`<li>${label} ${relatedIssueButton(row)}</li>`];
  });
  const ownership = Hub.budgets.read({ type: 'live' }).versions.find(version => version.id === payment.versionId);
  return `<section class="im-block" aria-label="支払">
    <div class="im-bh"><h3>支払</h3></div>
    <p>${payment.allocations!==undefined?'元の予算カード　':''}${escHtml(ownership?.name ?? '#' + payment.versionId)} ／ ${escHtml(payment.name)} ／ <strong>${mgBudgetAmount(payment.amount)}</strong></p>
    ${related.length ? `<ul>${related.join('')}</ul>` : ''}
    ${decision ? `<p><a href="${escHtml(decision)}" target="_blank" rel="noopener noreferrer">決裁資料</a></p>` : ''}
    ${pending.length ? `<p>未完了の前提 ${pending.map(row => row ? escHtml('#' + row.id + ' ' + row.subject) : '表示できないチケット').join('、')}</p>` : ''}
    ${payment.allocations !== undefined ? '' : actual
      ? `<p data-payment-source="single" tabindex="-1">確定実績 ${mgBudgetAmount(actual.amount)} ／ 検収日 ${escHtml(actual.inspectedOn)} ／ 役務月 ${escHtml(actual.serviceMonth)} ／ 支払日 ${escHtml(actual.paidOn)}</p>`
      : `<p data-payment-source="single" tabindex="-1">支払実績は未登録</p>${Hub.payments.writable(id) ? `<button class="btn sm" type="button" data-confirm-payment="${id}" ${pending.length ? 'disabled' : ''}>支払実績を確認する</button>` : ''}`}
    ${mgAllocationPanel(payment,pending.length)}
    ${Hub.payments.writable(id) && Hub.payments.costSources(id).some(source => Hub.canManageVersions(source.projectId))
      ? '<button class="btn sm" type="button" data-link-payment-activity>外注請求と活動を照合</button>' : ''}
  </section>`;
}

function mgLinkPaymentActivity(id) {
  const actor = Hub.who();
  const keepLink = 'keep-existing-link';
  const sources = Hub.payments.costSources(id).filter(source => Hub.canManageVersions(source.projectId));
  if (!sources.length) return;
  mgDialog('外注請求と活動を照合', `<div class="mg-two">
    <label class="mg-field">支払明細<select name="sourceId">${sources.map(source =>
      `<option value="${escHtml(source.sourceId)}">${escHtml(source.name)} · ${mgBudgetAmount(source.amount)}</option>`).join('')}</select></label>
    <label class="mg-field">活動<select name="activityUid"></select></label></div>`, '照合を保存', fields => {
    if (world !== 'live' || actor !== Hub.who() || modalId !== id) return mgDialogError('操作する状態が変わりました');
    const uid = fields.get('activityUid');
    if (uid === keepLink) return true;
    try {
      if (!Hub.payments.linkActivity(id, fields.get('sourceId'), uid)) {
        return mgDialogError('ブラウザに保存できませんでした');
      }
      renderIssue();
      return true;
    } catch (error) {
      return mgDialogError(error.message);
    }
  });
  const source = mgDialogEl.querySelector('[name="sourceId"]');
  const activity = mgDialogEl.querySelector('[name="activityUid"]');
  const update = () => {
    const selected = sources.find(invoice => invoice.sourceId === source.value);
    const linked = Hub.payments.linkedActivity(id, source.value);
    const rows = Hub.costs.read({type:'live'}, {projectId:selected.projectId}).details.sort((a,b) => b.date.localeCompare(a.date));
    const preserve = linked.linked && !linked.uid ? `<option value="${keepLink}" selected>現在の照合を保持</option>` : '';
    activity.innerHTML = preserve + '<option value="">紐づけなし</option>' + rows.map(row => `<option value="${escHtml(row.uid)}" ${row.uid === linked.uid ? 'selected' : ''}>
      ${escHtml(row.date + ' · ' + (row.kind === 'act' ? '実績' : '予定') + ' · ' + row.user + ' · ' + (row.category || '未分類') + ' · ' + row.uid)}</option>`).join('');
  };
  source.onchange = update;
  update();
}

document.addEventListener('click', event => {
  if (event.target.closest('[data-link-payment-activity]') && world === 'live' && modalId) return mgLinkPaymentActivity(Number(modalId));
  const button = event.target.closest('[data-confirm-payment]');
  if (!button || world !== 'live') return;
  const id = Number(button.dataset.confirmPayment);
  const actor = Hub.who();
  const payment = Hub.payments.read(id);
  if (!payment) return;
  mgDialog('支払実績を確認する', `
    <p>${escHtml(payment.name)} <strong>${mgBudgetAmount(payment.amount)}</strong></p>
    <div class="mg-two">
      <label class="mg-field">検収日<input name="inspectedOn" type="date" required></label>
      <label class="mg-field">役務月<input name="serviceMonth" type="month" pattern="[0-9]{4}-[0-9]{2}" placeholder="YYYY-MM" required></label>
      <label class="mg-field">支払日<input name="paidOn" type="date" required></label>
    </div>`, '実績を登録', fields => {
    if (world !== 'live' || actor !== Hub.who() || modalId !== id) return mgDialogError('操作する状態が変わりました');
    try {
      if (!Hub.payments.confirm(id, Object.fromEntries(fields))) return mgDialogError('ブラウザに保存できませんでした');
      renderIssue();
      return true;
    } catch (error) {
      return mgDialogError(error.message);
    }
  });
});
