function seedBudgetCalendarSamples(state) {
  const prefix = 'sample-budget-calendar-';
  const actor = '山田 太郎';
  const owner = state.people.find(person => person.name === actor);
  const projects = { maintenance: 4, electronic: 8, equipment: 5, planning: 7 };
  if (state.budgetCalendarSamplesVersion || !owner || Object.values(projects).some(id => {
    const project = state.projects.find(item => item.id === id);
    return !project || !(project.members?.includes(actor) || project.dept === owner.dept || project.public === true);
  })) return false;

  const firstIssue = 8890;
  const issueIds = new Set([8890, 8891, 8892, 8893, 8894, 8895, 8896, 8897, 8898, 8899]);
  const occupiedIssue = id => issueIds.has(Number(id));
  const occupiedKey = value => typeof value === 'string' && value.startsWith(prefix);
  const records = [state, ...(state.drafts ?? []), ...(state.histories ?? []), ...Object.values(state.workingPlans ?? {})];
  const referencesOccupiedIssue = edge => occupiedIssue(edge.from ?? edge[0]) || occupiedIssue(edge.to ?? edge[1]);
  const occupiesReservedData = record =>
    [...(record.rows ?? []), ...(record.baseRows ?? [])].some(row => occupiedIssue(row.id) || occupiedIssue(row.parent)) ||
    [...(record.relations ?? []), ...(record.blockRelations ?? []), ...(record.baseBlockRelations ?? [])].some(referencesOccupiedIssue) ||
    [...(record.budgetCards ?? []), ...(record.baseBudgetCards ?? [])].some(card => occupiedKey(card.id)) ||
    (record.payments ?? []).some(payment => occupiedIssue(payment.issueId) || occupiedKey(payment.cardId) ||
      Object.values(payment.references ?? {}).some(occupiedIssue) ||
      payment.allocations?.some(stage => occupiedKey(stage.id) || stage.lines.some(line => occupiedKey(line.cardId)))) ||
    occupiedKey(record.id);
  if (records.some(occupiesReservedData) ||
      (state.recurringBudgets ?? []).some(entry => occupiedKey(entry.id) || entry.cardIds?.some(occupiedKey)) ||
      (state.entries ?? []).some(entry => occupiedIssue(entry.id)) ||
      [state.journals, state.issueWatchers, state.issueTodos].some(index => Object.keys(index ?? {}).some(occupiedIssue)) ||
      Object.values(state.todo ?? {}).some(plan => ['today', 'week', 'fav']
        .some(bucket => Array.isArray(plan[bucket]) && plan[bucket].some(occupiedIssue)))) return false;

  const savedVersions = records.flatMap(record => [...(record.versions ?? []), ...(record.baseVersions ?? [])]);
  const referencedVersions = records.flatMap(record => [
    ...(record.rows ?? []).map(row => row.v),
    ...(record.baseRows ?? []).map(row => row.v),
    ...(record.budgetCards ?? []).map(card => card.versionId),
    ...(record.baseBudgetCards ?? []).map(card => card.versionId),
    ...(record.payments ?? []).map(payment => payment.versionId)
  ]);
  let nextVersionId = Math.max(0, ...savedVersions.map(version => Number(version.id) || 0),
    ...referencedVersions.map(id => Number(id) || 0)) + 1;
  function version(project, base, due) {
    const nameUsed = name => savedVersions.some(item => Number(item.p) === project && item.name === name);
    let name = base;
    for (let index = 2; nameUsed(name); index++) name = base + '（' + index + '）';
    return { id: nextVersionId++, p: project, name, due, closed: false, parentVersionId: null };
  }
  const maintenance = version(projects.maintenance, '定額保守・10月改定済み', '2027-03-31');
  const electronic = version(projects.electronic, '電子交付・一社一括', '2026-11-20');
  const equipment = version(projects.equipment, '設備更新・年度境界', '2027-04-01');
  const planning = version(projects.planning, '予算編成・計上区分', null);
  const versions = [maintenance, electronic, equipment, planning];
  const cards = [], rows = [], payments = [];
  function card(id, version, name, account, amount, fields = {}) {
    const result = { id: prefix + id, ...budgetModel.prepareCard({
      versionId: version.id, name, account, amount, fiscalYear: 2026, ...fields
    }, versions) };
    cards.push(result);
    return result;
  }
  function payment(id, source, due, subject, { actual = null, allocations, desc = '' } = {}) {
    const confirmed = actual || allocations?.some(stage => paymentAllocation.balance(stage).active);
    rows.push({ id, p: source.projectId, v: source.versionId, subject, s: null, d: due, parent: null,
      who: actor, requester: actor, tracker: '発注・契約', category: source.account,
      status: confirmed ? '完了' : '新規', done: confirmed ? 100 : 0, desc,
      created_on: '2026-04-01T00:00:00Z', status_updated_on: (confirmed ? due : '2026-04-01') + 'T00:00:00Z' });
    const record = { issueId: id, projectId: source.projectId, versionId: source.versionId, cardId: source.id,
      name: source.name, amount: allocations ? allocations.reduce((sum, stage) => sum + stage.amount, 0) : source.amount,
      decisionUrl: source.decisionUrl, references: {}, actual };
    if (allocations) record.allocations = allocations;
    payments.push(record);
  }

  const monthly = Array.from({ length: 12 }, (_, index) => {
    const month = (index + 3) % 12 + 1;
    const source = card('maintenance-' + month, maintenance, '定額保守（改定済み）' + month + '月',
      '保守費', index < 6 ? 100000 : 120000, { month, basis: '4〜9月は10万円、10月以降は月12万円' });
    if (index < 6) {
      const serviceMonth = '2026-' + String(month).padStart(2, '0');
      const paidOn = serviceMonth + '-28';
      payment(firstIssue + index, source, paidOn, '定額保守 ' + month + '月の検収・支払', {
        actual: { amount: 100000, inspectedOn: serviceMonth + '-24', serviceMonth, paidOn, by: actor }
      });
    }
    return source;
  });
  const recurring = {
    id: prefix + 'maintenance', projectId: maintenance.p, versionId: maintenance.id, fiscalYear: 2026,
    name: '定額保守・改定済み', account: '保守費', annualLimit: 1200000,
    cardIds: monthly.map(source => source.id), schedule: [{ index: 0, amount: 100000 }, { index: 6, amount: 120000 }]
  };

  const sourceFields = { month: 10, basis: '役務10月、11月20日に一社一括で支払い。12月3日にi-Front分を一部返金。',
    referenceUrl: 'https://example.invalid/budget-calendar/electronic-delivery' };
  const first = card('electronic-i-front', electronic, '電子交付 i-Front', '委託料', 2000000, sourceFields);
  const second = card('electronic-my-page', electronic, '電子交付 マイページ', '委託料', 1000000, sourceFields);
  let [stage] = paymentAllocation.preparePlan([{
    id: prefix + 'electronic', name: '電子交付の一社一括', amount: 3000000, serviceMonth: '2026-10', paidOn: '2026-11-20',
    lines: [{ cardId: first.id, amount: first.amount }, { cardId: second.id, amount: second.amount }]
  }], [], [first, second], first.id, () => true);
  stage = paymentAllocation.applyEvent(stage, {
    kind: 'confirm', operationId: prefix + 'electronic-confirm', inspectedOn: '2026-11-18', serviceMonth: '2026-10', paidOn: '2026-11-20'
  }, actor);
  stage = paymentAllocation.applyEvent(stage, {
    kind: 'refund', operationId: prefix + 'electronic-refund', reason: '電子交付の一部返金（架空）',
    inspectedOn: '2026-12-03', serviceMonth: '2026-10', paidOn: '2026-12-03', amounts: [200000, 0]
  }, actor);
  payment(8896, first, '2026-11-20', '電子交付 一社一括支払・返金あり', {
    allocations: [stage], desc: 'i-Front 200万円とマイページ100万円を11月20日に支払い、12月3日にi-Front分の20万円を返金。'
  });

  for (const [id, name, amount, fiscalYear, month, date] of [
    [8897, '年度末の機器更新', 400000, 2026, 3, '2027-03-31'],
    [8898, '翌年度初日の機器更新', 600000, 2027, 4, '2027-04-01']
  ]) {
    const source = card('equipment-' + month, equipment, name, '機器費', amount, { fiscalYear, month });
    payment(id, source, date, name + 'の支払予定', { desc: '年度境界を比較する操作前の支払予定。' });
  }

  card('planning-year', planning, '年度のみの利用料', '利用料', 500000, { basis: '日程は予算編成後に決定' });
  card('planning-month', planning, '10月の利用料', '利用料', 120000, { month: 10, basis: '日付は未決定' });
  card('planning-zero', planning, '無料枠の利用料', '利用料', 0, { month: 10, basis: '明示的に0円で計上' });
  card('planning-unknown', planning, '調整中の利用料', '利用料', null, { month: 10, basis: '金額の決定待ち' });
  card('planning-contract', planning, '予算編成の外部見積', '委託料', 50000, { month: 10, basis: '同じ月・科目に別案件の見込を表示' });
  rows.push({ id: 8899, p: planning.p, v: planning.id, subject: '予算編成の利用料と見積を確認',
    s: null, d: '2026-10-30', status: '新規', done: 0, who: actor, requester: actor, parent: null,
    tracker: '発注・契約', category: '予算編成', desc: '予算カレンダーの利用料に月未定・日未定・ゼロ・金額未定の4件。' });

  Object.assign(state, {
    versions: [...state.versions, ...versions],
    rows: [...state.rows, ...rows],
    budgetCards: [...(state.budgetCards ?? []), ...cards],
    payments: [...(state.payments ?? []), ...payments],
    recurringBudgets: [...(state.recurringBudgets ?? []), recurring],
    budgetCalendarSamplesVersion: 1
  });
  return true;
}
