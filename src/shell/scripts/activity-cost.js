const activityCost = (() => {
  const defaultRates = [
    { id: 'standard-2026', from: '2026-10-01', through: '2026-12-31', yenPerHour: 4000 },
    { id: 'standard-2027', from: '2027-01-01', through: '', yenPerHour: 4200 }
  ];
  const fiscalYearOf = date => Number(date.slice(0, 4)) - Number(Number(date.slice(5, 7)) < 4);
  const validDate = date => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
    const parsed = new Date(date + 'T00:00:00Z');
    return !Number.isNaN(+parsed) && parsed.toISOString().slice(0, 10) === date;
  };

  function rateError(rate, rates) {
    if (!validDate(rate.from) || (rate.through && (!validDate(rate.through) || rate.through < rate.from))) {
      return '単価の適用期間を入力してください';
    }
    if (!Number.isSafeInteger(rate.yenPerHour) || rate.yenPerHour <= 0) return '単価を正の円整数で入力してください';
    if (rates.some(other => other.id !== rate.id &&
      rate.from <= (other.through || '9999-12-31') && other.from <= (rate.through || '9999-12-31'))) {
      return '単価の適用期間が重複しています';
    }
    return null;
  }

  function calculate(entry, rates) {
    const hours = activityHours(entry);
    const applicable = validDate(entry.date) ? rates.filter(rate =>
      entry.date >= rate.from && (!rate.through || entry.date <= rate.through)) : [];
    const rate = applicable.length === 1 ? applicable[0] : null;
    const yen = rate ? Math.round(hours * rate.yenPerHour) : null;
    const costed = Number.isSafeInteger(yen) && yen >= 0;
    return {
      hours, yen: costed ? yen : null, rate: rate ? { ...rate } : null,
      status: costed ? 'calculated' : applicable.length > 1 ? 'overlap' : 'uncalculated'
    };
  }

  function summarize(details, recorded) {
    const totals = { plan: { hours: 0, yen: null, uncosted: 0 }, act: { hours: 0, yen: null, uncosted: 0 } };
    for (const row of details) {
      const total = totals[row.kind];
      total.hours += row.hours;
      if (row.yen == null) total.uncosted += 1;
      else total.yen = (total.yen ?? 0n) + BigInt(row.yen);
    }
    for (const total of Object.values(totals)) {
      if (total.yen !== null) total.yen = total.yen <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(total.yen) : String(total.yen);
    }
    return { recorded, details, totals, reconciliation: recorded ? activityReconciliation.summarize(details) : null };
  }

  function createStore({
    state, managedPeople, canViewProject, canViewProjectPerson = () => false, canManageRates, checkpoint, notify,
    readInvoices = () => [], canViewIssue = () => false
  }) {
    const rates = () => state().activityRates ?? defaultRates;
    function liveRows() {
      const current = state();
      const issues = new Map(current.rows.map(row => [String(row.id), row]));
      const standards = rates();
      const reconcile = activityReconciliation.index(current.entries, current.payments, readInvoices);
      const rows = current.entries.flatMap(entry => {
        if (!entry.uid || !validDate(entry.date) || !['plan', 'act'].includes(entry.kind)) return [];
        const result = calculate(entry, standards);
        if (!Number.isFinite(result.hours) || result.hours <= 0) return [];
        const issue = issues.get(String(entry.id));
        const projectId = Number(issue?.p ?? entry.p);
        return [{
          uid: entry.uid, date: entry.date, kind: entry.kind, user: entry.user, category: entry.cat,
          scopeType: entry.scopeType, scopeId: entry.scopeId, projectId,
          versionId: issue?.v ?? null, issueId: Number(entry.id) || null, ...result,
          ...reconcile(entry, entry.scopeType === 'group' && !entry.id ? null : projectId)
        }];
      });
      return activityReconciliation.assignInvoices(rows);
    }
    function read(source, { from, to, projectId, issueIds, people, fiscalYear, month, kind } = {}) {
      const current = state();
      const stored = source.type === 'working' ? current.workingPlans?.[current.actor]
        : source.type === 'draft' ? current.drafts.find(record => record.id === source.id && (!record.by || record.by === current.actor))
        : source.type === 'history' ? current.histories.find(record => record.id === source.id) : null;
      const rows = source.type === 'live' ? liveRows() : stored?.activityCosts;
      const allowed = new Set(managedPeople());
      const selected = people && new Set(people);
      const issues = issueIds && new Set(issueIds);
      const visible = row => {
        if (row.scopeType === 'group' && !row.issueId) return allowed.has(row.user);
        return canViewProject(row.projectId) && (allowed.has(row.user) || canViewProjectPerson(row.projectId, row.user));
      };
      const details = (rows ?? []).filter(row => visible(row) && (!selected || selected.has(row.user)) &&
        (projectId == null || (row.scopeType === 'project' && row.projectId === projectId)) &&
        (!issues || (row.issueId != null && issues.has(Number(row.issueId)))) &&
        (fiscalYear == null || fiscalYearOf(row.date) === fiscalYear) &&
        (month == null || Number(row.date.slice(5, 7)) === month) &&
        (!kind || row.kind === kind) &&
        (!from || row.date >= from) && (!to || row.date <= to));
      const availableDetails = details.map(row => ({
        ...row, basis: row.basis ?? 'payroll',
        invoices: (row.invoices ?? []).filter(invoice =>
          invoice.requiredProjectIds.every(id => canViewProject(id)) && canViewIssue(invoice.issueId))
      }));
      return summarize(structuredClone(availableDetails), Array.isArray(rows));
    }

    function saveRate(fields) {
      if (!canManageRates()) return '単価を管理する権限がありません';
      const current = state(), previous = current.activityRates;
      const rate = { id: fields.id ?? crypto.randomUUID(), from: fields.from, through: fields.through || '', yenPerHour: fields.yenPerHour };
      const error = rateError(rate, rates());
      if (error) return error;
      checkpoint('管理用単価を保存');
      current.activityRates = [...rates().filter(other => other.id !== rate.id), rate].sort((a, b) => a.from.localeCompare(b.from));
      if (notify('管理用単価を保存') !== false) return null;
      if (previous) current.activityRates = previous;
      else delete current.activityRates;
      return 'ブラウザに保存できませんでした。空き容量を確認してください';
    }
    return {
      read,
      detail: (source, uid) => read(source).details.find(row => row.uid === uid),
      capture: source => {
        const view = read(source);
        return view.recorded ? view.details : undefined;
      },
      rates: () => canManageRates() ? structuredClone(rates()) : [],
      saveRate
    };
  }

  return { rateError, calculate, createStore };
})();
