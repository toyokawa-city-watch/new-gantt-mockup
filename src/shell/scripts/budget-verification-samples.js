function seedBudgetVerificationSamples(state) {
  const prefix = 'sample-budget-verification-';
  const actor = '山田 太郎', projectId = 1;
  const sourceProject = state.projects.find(project => Number(project.id) === projectId);
  if (state.budgetVerificationSamplesVersion || !sourceProject || !state.people.some(person => person.name === actor)) return false;

  const names = {
    comparison: '庁舎改修・予算比較', equipment: '予算比較・設備', interior: '予算比較・内装',
    copy: '翌年度コピー元', recurring: '月次保守・改定前',
    payment: '支払紐づけ・操作前', empty: '支払紐づけ・期日なしの子'
  };
  const originalComparisonName = '庁舎改修・当初予算比較';
  const targetProjectName = '庁舎改修・翌年度コピー先';
  const revisionSeeds = [
    ['approval', '承認・庁舎改修', '2026-11-13T06:00:00.000Z', 2000000, '数量確認後に承認'],
    ['assessment', '査定・庁舎改修', '2026-11-12T06:00:00.000Z', 2100000, '設備を維持し内装範囲を調整'],
    ['request', '要求・庁舎改修', '2026-11-11T06:00:00.000Z', 2300000, '庁舎改修に必要な設備と内装を要求']
  ];
  const legacyName = '旧履歴・庁舎改修（予算記録なし）', draftName = '庁舎改修・内装190万円案';
  const versionNames = new Set([...Object.values(names), originalComparisonName]);
  const snapshotNames = new Set([...revisionSeeds.map(([, name]) => name), legacyName, draftName]);
  const issueIds = new Set([8850, 8851, 8852, 8855, 8856, 8857, 8858, 8859,
    8860, 8861, 8862, 8863, 8864, 8865, 8870, 8871, 8872]);
  const snapshots = [...(state.histories ?? []), ...(state.drafts ?? []), ...Object.values(state.workingPlans ?? {})];
  const occupiedIssue = id => issueIds.has(Number(id));
  const occupiedCard = id => typeof id === 'string' && id.startsWith(prefix);
  function hasCollision(record) {
    return (record.rows ?? []).some(row => occupiedIssue(row.id) || occupiedIssue(row.parent)) ||
      (record.baseRows ?? []).some(row => occupiedIssue(row.id) || occupiedIssue(row.parent)) ||
      (record.relations ?? []).some(edge => occupiedIssue(edge.from ?? edge[0]) || occupiedIssue(edge.to ?? edge[1])) ||
      [...(record.blockRelations ?? []), ...(record.baseBlockRelations ?? [])].some(edge => occupiedIssue(edge.from) || occupiedIssue(edge.to)) ||
      [...(record.budgetCards ?? []), ...(record.baseBudgetCards ?? [])].some(card => occupiedCard(card.id)) ||
      (record.payments ?? []).some(payment => occupiedIssue(payment.issueId) || occupiedCard(payment.cardId) ||
        Object.values(payment.references ?? {}).some(occupiedIssue) ||
        payment.allocations?.some(stage => stage.lines.some(line => occupiedCard(line.cardId))));
  }
  if ([state, ...snapshots].some(hasCollision) ||
      [state, ...snapshots].some(record => (record.versions ?? []).some(version =>
        Number(version.p) === projectId && versionNames.has(version.name))) ||
      snapshots.some(record => String(record.id ?? '').startsWith(prefix) || snapshotNames.has(record.name)) ||
      state.projects.some(project => project.name === targetProjectName) ||
      (state.recurringBudgets ?? []).some(entry => String(entry.id).startsWith(prefix)) ||
      (state.entries ?? []).some(entry => occupiedIssue(entry.id) || entry.uid === prefix + 'work') ||
      [state.journals, state.issueWatchers, state.issueTodos].some(index => Object.keys(index ?? {}).some(occupiedIssue)) ||
      Object.values(state.todo ?? {}).some(plan => ['today', 'week', 'fav']
        .some(bucket => Array.isArray(plan[bucket]) && plan[bucket].some(occupiedIssue)))) return false;

  const nextVersion = Math.max(0, ...[state, ...snapshots].flatMap(record =>
    [...(record.versions ?? []), ...(record.baseVersions ?? [])].map(version => Number(version.id) || 0))) + 1;
  const targetProjectId = Math.max(0, ...state.projects.map(project => Number(project.id) || 0),
    ...[state, ...snapshots].flatMap(record => (record.rows ?? []).map(row => Number(row.p) || 0))) + 1;
  const newProject = {
    id: targetProjectId, name: targetProjectName, parent: sourceProject.parent, dept: sourceProject.dept,
    color: sourceProject.color, members: [actor], managers: [actor]
  };
  const versions = [
    ['comparison', '2026-11-24', null], ['equipment', '2026-11-23', nextVersion],
    ['interior', '2026-11-24', nextVersion], ['copy', '2026-11-30', null],
    ['recurring', '2027-03-31', null], ['payment', '2026-11-27', null], ['empty', null, nextVersion + 5]
  ].map(([key, due, parentVersionId], index) =>
    ({ id: nextVersion + index, p: projectId, name: names[key], due, parentVersionId, closed: false }));
  const [comparison, equipment, interior, copy, recurring, payment] = versions;
  const ticket = (id, version, subject, start, due, fields = {}) => ({
    id, p: projectId, v: version?.id ?? null, subject, s: start, d: due, status: '新規', done: 0,
    who: actor, requester: actor, est: 2, parent: null, desc: '',
    tracker: '発注・契約', category: '庁舎全体・共通', priority: '通常',
    created_on: '2026-11-02T00:00:00Z', status_updated_on: '2026-11-14T00:00:00Z', ...fields
  });
  const comparisonRefs = [
    ticket(8850, comparison, '【予算比較】庁舎改修の見積と承認', '2026-11-16', '2026-11-24'),
    ticket(8851, equipment, '【予算比較】設備の見積を確認', '2026-11-17', '2026-11-23'),
    ticket(8852, interior, '【予算比較】内装の数量を確認', '2026-11-19', '2026-11-24')
  ];
  const rows = [...comparisonRefs,
    ticket(8855, copy, '【翌年度コピー】改修案の確定', '2026-11-05', '2026-11-13',
      { status: '完了', done: 100, desc: '架空の旧決裁番号 OLD-GANTT-005' }),
    ticket(8856, copy, '【翌年度コピー】現地の数量確認', '2026-11-06', '2026-11-17', { parent: 8855, status: '進行中', done: 40 }),
    ticket(8857, copy, '【翌年度コピー】見積の確認', '2026-11-18', '2026-11-25'),
    ticket(8858, null, '【翌年度コピー】範囲外の現場調整', '2026-11-03', '2026-11-06'),
    ticket(8859, copy, '【翌年度コピー】元案件の支払実績', '2026-11-10', '2026-11-13', { status: '完了', done: 100 }),
    ticket(8870, payment, '【支払紐づけ】改修作業の親', '2026-11-17', '2026-11-24'),
    ticket(8871, payment, '【支払紐づけ】設備取り付けの子', '2026-11-17', '2026-11-24', { parent: 8870 }),
    ticket(8872, payment, '【支払紐づけ】既存の支払予定タスク', '2026-11-23', '2026-11-27')
  ];
  const card = (id, version, name, amount, fields = {}) => ({
    id: prefix + id,
    ...budgetModel.prepareCard({ versionId: version.id, name, amount, fiscalYear: 2026, account: '委託料', ...fields }, versions)
  });
  const directCard = card('comparison-direct', comparison, '庁舎改修・直接費', 0);
  const equipmentCard = card('comparison-equipment', equipment, '設備の概算', 3000000,
    { basis: '設備見積の確認', referenceUrl: 'https://example.invalid/verification-budget/equipment' });
  const interiorCard = card('comparison-interior', interior, '内装の概算', 1800000,
    { basis: '現在の数量を反映', referenceUrl: 'https://example.invalid/verification-budget/interior-current' });
  const copyFile = 'Fictional approval evidence OLD-GANTT-005';
  const copyCard = card('copy', copy, '翌年度コピー用の概算', 400000,
    { basis: '架空の旧決裁 OLD-GANTT-005', decisionUrl: 'https://example.invalid/verification-budget/OLD-GANTT-005',
      files: [{ name: '案件固有の証憑-OLD-GANTT-005.txt', size: copyFile.length, data: btoa(copyFile) }] });
  const comparisonCards = [directCard, equipmentCard, interiorCard];
  const cards = [...comparisonCards, copyCard,
    card('payment-a', payment, 'カードA・設備支払', 2000000),
    card('payment-b', payment, 'カードB・内装支払', 1000000)];
  const projects = [{ id: projectId, name: sourceProject.name, parent: sourceProject.parent }];
  const snapshotVersions = [comparison, equipment, interior];
  const earlierVersions = [{ ...comparison, name: originalComparisonName }, equipment, interior];
  const snapshotFields = Object.keys(comparisonRefs[0]).concat('relations');
  const snapshot = (id, type, name, savedAt, versionCatalog) => structuredClone({
    id: prefix + id, type, name, savedAt, by: actor, rows: comparisonRefs, baseRows: comparisonRefs,
    versions: versionCatalog, baseVersions: versionCatalog, projects, availableFields: snapshotFields,
    relations: [[8850, 8851], [8851, 8852]], blockRelations: []
  });
  const fixedVersions = revisionSeeds.map(([stage, name, savedAt, amount, reason]) => ({
    ...snapshot(stage, 'history', name, savedAt, earlierVersions),
    budgetRevision: { projectId, stage, reason }, payments: [], activityCosts: [],
    budgetCards: structuredClone([directCard, equipmentCard, { ...interiorCard, amount, basis: reason,
      referenceUrl: 'https://example.invalid/verification-budget/interior-' + stage }])
  }));
  const legacy = {
    ...snapshot('legacy', 'history', legacyName, '2026-11-10T06:00:00.000Z', earlierVersions),
    budgetRevision: { projectId }
  };
  const draft = {
    ...snapshot('draft', 'draft', draftName, '2026-11-16T06:00:00.000Z', snapshotVersions),
    baseAt: '2026-11-16T06:00:00.000Z', baseBudgetCards: structuredClone(comparisonCards),
    budgetCards: structuredClone([directCard, equipmentCard, { ...interiorCard, amount: 1900000 }]),
    payments: [], activityCosts: []
  };
  const paid = (issueId, source, date) => ({
    issueId, cardId: source.id, projectId, versionId: source.versionId, name: source.name, amount: source.amount,
    decisionUrl: source.decisionUrl, references: {},
    actual: { amount: source.amount, inspectedOn: date, serviceMonth: date.slice(0, 7), paidOn: date, by: actor }
  });

  const monthlyState = { versions, budgetCards: [] };
  const monthlyStore = recurringBudgets.createStore({
    state: () => monthlyState, canView: id => id === projectId, canManage: id => id === projectId,
    readPayment: () => null, transact: (_, change) => change()
  });
  monthlyStore.create({ versionId: recurring.id, fiscalYear: 2026, name: names.recurring,
    account: '保守委託料', annualLimit: 1200000, amount: 100000 });
  const monthlyCards = monthlyState.budgetCards.map(entry => ({ ...entry, id: prefix + 'month-' + entry.month }));
  const monthly = { ...monthlyState.recurringBudgets[0], id: prefix + 'recurring', cardIds: monthlyCards.map(entry => entry.id) };
  const previousPayments = [paid(8859, copyCard, '2026-11-13')];
  for (const [index, entry] of monthlyCards.slice(0, 6).entries()) {
    const date = '2026-' + String(entry.month).padStart(2, '0') + '-25', issueId = 8860 + index;
    rows.push(ticket(issueId, recurring, '【月次保守】' + entry.month + '月の確定支払', date, date,
      { status: '完了', done: 100 }));
    previousPayments.push(paid(issueId, entry, date));
  }
  const work = normalizeActivityEntry({ ...state, rows: [...state.rows, ...rows] }, {
    uid: prefix + 'work', user: actor, kind: 'act', date: '2026-11-13', p: projectId, id: 8855,
    cat: '資料作成', t: '架空の改修案を確定', s: 540, e: 660
  });
  // Publish all collections together after constructing and validating the data.
  Object.assign(state, {
    projects: [...state.projects, newProject], rows: [...state.rows, ...rows], versions: [...state.versions, ...versions],
    histories: [...(state.histories ?? []), ...fixedVersions, legacy], drafts: [...(state.drafts ?? []), draft],
    budgetCards: [...(state.budgetCards ?? []), ...cards, ...monthlyCards],
    payments: [...(state.payments ?? []), ...previousPayments], recurringBudgets: [...(state.recurringBudgets ?? []), monthly],
    relations: [...(state.relations ?? []), [8850, 8851], [8851, 8852], [8855, 8856], [8856, 8857]],
    blockRelations: [...(state.blockRelations ?? []), ...[[8856, 8857], [8858, 8856]].map(([from, to]) => ({ type: 'blocks', from, to }))],
    entries: [...(state.entries ?? []), work], budgetVerificationSamplesVersion: 1
  });
  return true;
}
