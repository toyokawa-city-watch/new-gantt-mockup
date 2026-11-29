function seedPaymentSamples(state) {
  if (state.paymentSamplesVersion || !state.projects.some(project => project.id === 1)) return;

  const projectId = 1;
  const actor = '山田 太郎';
  const singleId = 8801;
  const splitId = 8811;
  const references = { quote: 8802, order: 8803, delivery: 8804, inspection: 8805 };
  const issueIds = new Set([singleId, splitId, ...Object.values(references)]);
  const cardIds = ['sample-payment-single', 'sample-payment-split-a', 'sample-payment-split-b'];
  if (state.rows.some(row => issueIds.has(Number(row.id))) ||
      state.payments?.some(payment => issueIds.has(Number(payment.issueId)) || cardIds.includes(payment.cardId)) ||
      state.budgetCards?.some(card => cardIds.includes(card.id))) return;

  const versionNames = new Set(state.versions.filter(version => Number(version.p) === projectId).map(version => version.name));
  const availableName = base => {
    let name = base;
    for (let suffix = 2; versionNames.has(name); suffix++) name = base + '（' + suffix + '）';
    return name;
  };
  const singleVersionId = Math.max(0, ...state.versions.map(version => Number(version.id) || 0)) + 1;
  const splitVersionId = singleVersionId + 1;
  const versions = [
    { id: singleVersionId, name: '支払サンプル：一社一括', due: '2026-11-30' },
    { id: splitVersionId, name: '支払サンプル：分割支払', due: '2027-01-29' }
  ].map(version => ({ ...version, name: availableName(version.name), p: projectId, closed: false, parentVersionId: null }));
  const card = (id, name, versionId, amount) => ({
    id,
    ...budgetModel.prepareCard({
      name, versionId, amount, fiscalYear: 2026, account: '委託料', basis: '確認用の架空の見積額',
      decisionUrl: id === cardIds[0] ? 'https://example.com/' : ''
    }, versions)
  });
  const single = card(cardIds[0], '会議室音響調整の委託', singleVersionId, 3000000);
  const main = card(cardIds[1], 'カードA　会議室設備', splitVersionId, 8000000);
  const auxiliary = card(cardIds[2], 'カードB　案内設備', splitVersionId, 4000000);
  const allocations = paymentAllocation.preparePlan([
    ['advance', '着手', 2000000, 1000000, '2026-11', '2026-11-13'],
    ['interim', '中間', 2000000, 1000000, '2026-12', '2026-12-18'],
    ['balance', '残金', 4000000, 2000000, '2027-01', '2027-01-29']
  ].map(([id, name, a, b, serviceMonth, paidOn]) => ({
    id: 'sample-' + id, name, amount: a + b, serviceMonth, paidOn,
    lines: [{ cardId: main.id, amount: a }, { cardId: auxiliary.id, amount: b }]
  })), [], [main, auxiliary], main.id, () => true);
  allocations[0] = paymentAllocation.applyEvent(allocations[0], {
    kind: 'confirm', operationId: 'sample-confirm-advance', inspectedOn: '2026-11-11',
    serviceMonth: '2026-11', paidOn: '2026-11-13'
  }, actor);

  const row = (id, v, subject, status, due, desc = '') => ({
    id, p: projectId, v, subject, status, who: actor, requester: actor, s: null, d: due,
    est: null, done: status === '完了' ? 100 : 0, parent: null, desc,
    tracker: '発注・契約', category: '庁舎全体・共通', priority: '通常',
    created_on: '2026-11-02T00:00:00Z', status_updated_on: '2026-11-14T00:00:00Z'
  });
  const payment = (issueId, source, related) => ({
    issueId, cardId: source.id, projectId, versionId: source.versionId, name: source.name,
    amount: source.amount, references: related, decisionUrl: source.decisionUrl, actual: null
  });
  state.rows.push(
    row(singleId, singleVersionId, '【サンプル】一社一括の支払', '新規', '2026-11-30', '「関連タスク」の支払欄で、検収待ちと実績確認の操作を確認できます。'),
    row(references.quote, singleVersionId, '【サンプル】音響調整の見積確認', '完了', '2026-11-06'),
    row(references.order, singleVersionId, '【サンプル】音響調整の発注', '完了', '2026-11-09'),
    row(references.delivery, singleVersionId, '【サンプル】音響調整結果の納品', '完了', '2026-11-13'),
    row(references.inspection, singleVersionId, '【サンプル】音響調整の検収', '進行中', '2026-11-24'),
    row(splitId, splitVersionId, '【サンプル】分割支払（着手確定済み）', '進行中', '2027-01-29', '「関連タスク」の支払欄で、着手・中間・残金の配分と着地を確認できます。')
  );
  state.versions.push(...versions);
  (state.budgetCards ??= []).push(single, main, auxiliary);
  (state.payments ??= []).push(payment(singleId, single, references), { ...payment(splitId, main, {}), allocations });
  (state.blockRelations ??= []).push(...Object.values(references).map(from => ({ type: 'blocks', from, to: singleId })));
  state.paymentSamplesVersion = 1;
}
