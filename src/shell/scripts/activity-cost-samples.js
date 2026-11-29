function seedActivityCostSample(state) {
  if (state.activityCostSampleInstalled) return;
  const issueId = 8821, projectId = 1, versionId = 16, cardId = 'sample-activity-invoice';
  const activityUid = 'activity-demo-outsourcing-plan', user = '山田 太郎';
  const amount = 10000, date = '2026-10-27', name = '外注音響調整';
  if (!state.versions.some(version => version.id === versionId && version.p === projectId) ||
      !state.people.some(person => person.name === user) ||
      state.rows.some(row => +row.id === issueId) || state.entries.some(entry => entry.uid === activityUid) ||
      state.budgetCards?.some(card => card.id === cardId) ||
      state.payments?.some(payment => +payment.issueId === issueId || payment.cardId === cardId)) return;

  const card = budgetModel.prepareCard({ name, amount, versionId, fiscalYear: 2026, month: 10, account: '委託料',
    basis: '活動原価の照合に使用する架空の請求' }, state.versions);
  const issue = { id: issueId, p: projectId, v: versionId, subject: '【サンプル】音響調整の外注請求',
    status: '完了', who: user, requester: user, s: null, d: date, done: 100, est: null, parent: null,
    tracker: '発注・契約', category: '庁舎全体・共通', priority: '通常', desc: '同じ活動をホーム・活動・予実表で照合できます。' };
  const planned = normalizeActivityEntry(state, { uid: activityUid, user, kind: 'plan', date, p: projectId, id: issueId,
    cat: '資料作成', t: name, s: 540, e: 660 });
  state.rows.push(issue);
  state.entries.push(planned);
  (state.budgetCards ??= []).push({ ...card, id: cardId });
  (state.payments ??= []).push({
    issueId, cardId, projectId, versionId, name, amount, references: {},
    actual: { amount, inspectedOn: date, serviceMonth: date.slice(0, 7), paidOn: date, by: user },
    activityLinks: [{ sourceId: 'single', activityUid, activityUser: user, projectId }]
  });
  state.activityCostSampleInstalled = true;
}
