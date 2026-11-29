const budgetRevisions = (() => {
  const stages = Object.freeze({ request: '要求', assessment: '査定', approval: '承認', revision: '修正予算' });
  const same = (left, right) => String(left) === String(right);
  const amountDelta = (left, right) => {
    if (left == null || right == null) return null;
    const value = BigInt(right) - BigInt(left);
    return value >= BigInt(Number.MIN_SAFE_INTEGER) && value <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(value) : String(value);
  };

  function createStore({ state, canView, canViewIssue, canManage, transact, readCosts, readPayment }) {
    const liveSource = { type: 'live' };
    const histories = () => state().histories ?? [];
    const projectFor = versionId => {
      const sources = [state(), ...histories()];
      return sources.flatMap(source => source.versions ?? []).find(version => same(version.id, versionId) && canView(version.p))?.p;
    };

    function captureProject(projectId) {
      const current = state();
      const own = id => same(id, projectId) && canView(id);
      const { versions, budgetCards } = budgetModel.capture(current, own);
      const rows = current.rows.filter(row => own(row.p));
      const rowIds = new Set(rows.map(row => String(row.id)));
      const visibleRows = new Map(current.rows.filter(row => canView(row.p)).map(row => [String(row.id), row]));
      const cardProjects = new Map((current.budgetCards ?? []).map(card => [card.id, card.projectId]));
      const belongs = id => rowIds.has(String(id));
      const externalIds = new Set();
      const reference = id => {
        const key = String(id);
        if (!visibleRows.has(key)) return false;
        if (!rowIds.has(key)) externalIds.add(key);
        return true;
      };
      const relevant = (from, to) => (belongs(from) || belongs(to)) && visibleRows.has(String(from)) &&
        visibleRows.has(String(to)) && reference(from) && reference(to);
      const relations = (current.relations ?? []).filter(([from, to]) => relevant(from, to));
      const blockRelations = (current.blockRelations ?? []).filter(edge => relevant(edge.from, edge.to));
      for (const row of rows) if (row.parent != null) reference(row.parent);
      const costs = readCosts(liveSource, { projectId });
      const payments = (current.payments ?? []).flatMap(({ issueId }) => {
        const payment = readPayment(issueId);
        if (!payment || payment.allocations === null) return [];
        const connected = belongs(issueId) || own(cardProjects.get(payment.cardId)) ||
          payment.allocations?.some(stage => stage.lines.some(line => own(cardProjects.get(line.cardId))));
        if (!connected || !reference(issueId)) return [];
        const requiredProjects = new Set([payment.projectId]);
        if (payment.cardId) requiredProjects.add(cardProjects.get(payment.cardId));
        for (const stage of payment.allocations ?? []) {
          for (const line of stage.lines) {
            requiredProjects.add(line.projectId);
            requiredProjects.add(cardProjects.get(line.cardId));
          }
        }
        if (![...requiredProjects].every(canView)) return [];
        return [{ ...payment, requiredProjects: [...requiredProjects], references: Object.fromEntries(
          Object.entries(payment.references ?? {}).filter(([, id]) => reference(id))) }];
      });
      const project = current.projects.find(item => same(item.id, projectId));
      const activityCosts = costs.recorded ? costs.details.map(row => ({
        ...row, invoices: (row.invoices ?? []).filter(invoice =>
          belongs(invoice.issueId) && invoice.requiredProjectIds.every(own))
      })) : undefined;
      return structuredClone({
        projects: project ? [{ id: project.id, name: project.name, parent: project.parent }] : [],
        versions, budgetCards, rows, relations, blockRelations,
        issueReferences: [...externalIds].map(id => {
          const { subject, p } = visibleRows.get(id);
          return { id, subject, p };
        }),
        activityCosts, payments
      });
    }

    function list(projectId) {
      return histories().filter(record => record.budgetRevision
        ? canView(record.budgetRevision.projectId) && (projectId == null || same(projectId, record.budgetRevision.projectId))
        : (record.versions ?? []).some(version => canView(version.p) && (projectId == null || same(projectId, version.p))))
        .map(({ id, name, savedAt, by, budgetRevision }) => ({ id, name, savedAt, by, stage: budgetRevision?.stage }));
    }

    function save({ projectId, stage, name, reason }) {
      projectId = Number(projectId);
      name = String(name ?? '').trim();
      reason = String(reason ?? '').trim();
      if (!Object.hasOwn(stages, stage) || !name || name.length > 100 || reason.length > 500 ||
          !canManage(projectId) || !state().projects.some(project => same(project.id, projectId))) return false;
      const record = {
        ...captureProject(projectId), id: 'budget-' + crypto.randomUUID(), type: 'history', name,
        savedAt: new Date().toISOString(), by: state().actor, budgetRevision: { projectId, stage, reason },
        availableFields: ['id', 'p', 'v', 'subject', 'status', 'who', 'requester', 's', 'd',
          'est', 'done', 'parent', 'tracker', 'category', 'priority', 'desc', 'relations', 'created_on', 'status_updated_on']
      };
      return transact('予算版を保存', () => {
        state().histories = [record, ...histories()];
        return { id: record.id };
      });
    }

    function side(id, projectId, period) {
      const active = id === 'live';
      const record = active ? captureProject(projectId) : histories().find(entry => entry.id === id);
      if (!record || (record.budgetRevision && !same(record.budgetRevision.projectId, projectId))) return null;
      const rollup = budgetModel.rollup(record, period, canView);
      const versions = (record.versions ?? []).filter(version => canView(version.p) && same(version.p, projectId));
      const children = budgetModel.versionChildren(versions);
      const scope = new Set(rollup ? [rollup.version.id] : []);
      for (const versionId of scope) for (const child of children.get(versionId) ?? []) scope.add(child.id);
      const versionIds = new Set([...scope].map(String));
      const issueVisible = row => canView(row.p) && canViewIssue(row.id);
      const visibleRows = (record.rows ?? []).filter(issueVisible);
      const rows = visibleRows.filter(row => same(row.p, projectId) && versionIds.has(String(row.v)));
      const ids = new Set(rows.map(row => String(row.id)));
      const cardIds = new Set(rollup?.details.map(({ card }) => card.id));
      const has = id => ids.has(String(id));
      const projectName = record.projects?.find(project => same(project.id, projectId))?.name;
      const source = active ? liveSource : { type: 'history', id };
      const costView = readCosts(source, { projectId, fiscalYear: period.fiscalYear, month: period.month });
      const costs = costView.recorded ? costView.details.filter(row => (!row.issueId || canViewIssue(row.issueId)) &&
        (has(row.issueId) || versionIds.has(String(row.versionId)))) : undefined;
      const issueNames = new Map([...visibleRows, ...(record.issueReferences ?? []).filter(issueVisible)]
        .map(row => [String(row.id), row.subject]));
      const relevantRelations = (from, to) => issueNames.has(String(from)) && issueNames.has(String(to)) && (has(from) || has(to));
      const available = active ? null : record.availableFields ?? Object.keys(record.rows?.[0] ?? {});
      return structuredClone({
        name: active ? '現在' : record.name, by: record.by, savedAt: record.savedAt, stage: record.budgetRevision?.stage,
        reason: record.budgetRevision?.reason, projectName, rollup, available,
        versions: versions.filter(version => scope.has(version.id)),
        parentName: versions.find(version => version.id === rollup?.version.parentVersionId)?.name,
        rows: Array.isArray(record.rows) ? rows.map(row => issueNames.has(String(row.parent)) ? row : { ...row, parent: null }) : undefined,
        issueNames: [...issueNames],
        relations: record.relations?.filter(([from, to]) => relevantRelations(from, to)),
        blockRelations: record.blockRelations?.filter(edge => relevantRelations(edge.from, edge.to)),
        costs,
        payments: record.payments?.filter(payment => canViewIssue(payment.issueId) && payment.requiredProjects.every(canView) &&
          (has(payment.issueId) || cardIds.has(payment.cardId) ||
            payment.allocations?.some(stage => stage.lines.some(line => cardIds.has(line.cardId)))))
          .map(payment => ({ ...payment, references: Object.fromEntries(
            Object.entries(payment.references).filter(([, id]) => issueNames.has(String(id)))) }))
      });
    }

    function compare(leftId, rightId, period) {
      const projectId = projectFor(period.versionId);
      if (projectId == null) return null;
      const left = side(leftId, projectId, period);
      const right = side(rightId, projectId, period);
      if (!left || !right) return null;
      const changed = (before, after, key, fields) => {
        if (!before || !after) return null;
        const leftEntries = new Map(before.map(entry => [key(entry), JSON.stringify(fields(entry))]));
        const rightEntries = new Map(after.map(entry => [key(entry), JSON.stringify(fields(entry))]));
        return [...new Set([...leftEntries.keys(), ...rightEntries.keys()])]
          .filter(id => leftEntries.get(id) !== rightEntries.get(id)).length;
      };
      const cardPeriods = side => side.rollup?.recorded ? side.rollup.details.map(({ card }) => card) : undefined;
      const taskDiff = fields => [left, right].every(side =>
        !side.available || fields.every(field => side.available.includes(field)))
        ? changed(left.rows, right.rows, row => row.id, row => fields.map(field => row[field])) : null;
      return { left, right, delta: {
        directAmount: amountDelta(left.rollup?.directAmount, right.rollup?.directAmount),
        totalAmount: amountDelta(left.rollup?.totalAmount, right.rollup?.totalAmount),
        cardPeriods: changed(cardPeriods(left), cardPeriods(right), card => card.id,
          card => [card.versionId, card.fiscalYear, card.month, card.account]),
        taskDates: taskDiff(['s', 'd']),
        taskStructure: taskDiff(['v', 'parent', 'subject']),
        versionStructure: changed(left.versions, right.versions, version => version.id,
          version => [version.name, version.parentVersionId, version.due]),
        relations: changed(left.relations, right.relations, edge => edge.join(':'), () => true),
        blocks: changed(left.blockRelations, right.blockRelations, edge => [edge.from, edge.to].join(':'), () => true)
      } };
    }

    function versions() {
      const catalog = new Map();
      for (const source of [...histories()].reverse().concat(state())) {
        for (const version of source.versions ?? []) if (canView(version.p)) catalog.set(version.id, version);
      }
      return structuredClone([...catalog.values()]);
    }

    return { list, save, compare, versions };
  }

  return { createStore, stages };
})();
