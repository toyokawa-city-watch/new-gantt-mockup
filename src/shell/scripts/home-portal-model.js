
const PORTAL_DEPARTMENT_BUDGET = '部署予算（科目総額・非公開分含む）';
const portalNumber = new Intl.NumberFormat('ja-JP');
const portalYen = amount => portalNumber.format(amount) + '円';

function portalTaskMetrics(rows, today) {
  const unfinished = rows.filter(row => row.status !== '完了');
  return {
    unfinished: unfinished.length,
    late: unfinished.filter(row => row.d && row.d < today).length,
    waiting: unfinished.filter(row => row.status === '承認待ち').length,
  };
}

function portalOwnTasks(rows, actor, today, period) {
  const own = rows.filter(row => row.who === actor && row.status !== '完了');
  const late = own.filter(row => row.d && row.d < today);
  const week = own.filter(row => row.d && row.d >= period.start && row.d <= period.end);
  const returned = own.filter(row => row.status === '差し戻し');
  const inspection = rows.filter(row => row.requester === actor && row.who !== actor && row.status === '承認待ち');
  const priority = [...new Set([...returned, ...late, ...week])];
  return { counts: { late: late.length, week: week.length, returned: returned.length, inspection: inspection.length }, priority, inspection };
}

function portalVisibleActivity(entry, canViewProject, canViewIssue) {
  if (entry.id && !canViewIssue(entry.id)) return false;
  return entry.scopeType === 'group' || canViewProject(entry.p);
}

function portalActivity(entries, { start, end }) {
  const actuals = entries.filter(entry => entry.kind === 'act' && entry.date >= start && entry.date <= end);
  return {
    total: actuals.reduce((sum, entry) => sum + activityHours(entry), 0),
    routine: actuals.filter(entry => !entry.id).reduce((sum, entry) => sum + activityHours(entry), 0),
  };
}

function portalDepartmentBudget(state, department, year) {
  if (state.budgetSchemaVersion === 2) {
    const amount = budgetReservations.report(state.reservationBudget, { department, year }).total.revised;
    return amount == null ? budgetReservations.format(amount, '円') : portalYen(amount);
  }
  const projects = new Set(state.projects.filter(project => project.dept === department).map(project => project.id));
  const versions = new Map(state.versions.map(version => [version.id, version.p]));
  const cards = state.budgetCards.filter(card => projects.has(card.projectId) && card.fiscalYear === year &&
    versions.get(card.versionId) === card.projectId);
  const known = cards.filter(card => card.amount != null);
  if (!known.length) return cards.length ? '金額未定' : '—';
  const sum = known.reduce((total, card) => total + BigInt(card.amount), 0n);
  return portalYen(sum) + (known.length === cards.length ? '' : ' ＋ 未定');
}

function portalPaymentTotals(payments, taskIds) {
  let actual = 0n;
  let forecast = 0n;
  let recorded = false;
  for (const payment of payments) {
    if (!taskIds.has(payment.issueId) || payment.allocations === null) continue;
    recorded = true;
    if (payment.allocations === undefined) {
      const amount = payment.actual?.amount;
      if (amount != null) actual += BigInt(amount);
      forecast += BigInt(amount ?? payment.amount);
      continue;
    }
    for (const stage of payment.allocations ?? []) {
      const { active, amounts } = paymentAllocation.balance(stage);
      if (active) {
        const paid = amounts.reduce((sum, amount) => sum + BigInt(amount), BigInt(stage.unallocated ?? 0));
        actual += paid;
        forecast += paid;
      } else {
        forecast += BigInt(stage.amount);
      }
    }
  }
  return recorded ? { actual: portalYen(actual), forecast: portalYen(forecast) } : { actual: '—', forecast: '—' };
}

function portalReservationTotals(totals) {
  const amount = value => typeof value === 'number' ? portalYen(value) : budgetReservations.format(value,'円');
  return { actual:amount(totals.actual), soft:amount(totals.soft), forecast:amount(totals.landing) };
}

function portalManagedRows(state, { canViewProject, isProjectManager, payments }, period, year) {
  const person = state.people.find(item => item.name === state.actor);
  const visibleRows = state.rows.filter(row => canViewProject(row.p));
  const byTask = new Map(visibleRows.map(task => [task.id, task]));
  const visibleEntries = state.entries.filter(entry => portalVisibleActivity(entry, canViewProject, id => byTask.has(id)));
  const managedProjects = state.projects.filter(project => project.parent && isProjectManager(project.id));
  const liveTask = id => state.rows.find(task => Number(task.id)===Number(id));
  function row(kind, id, label, matchesTask, matchesActivity, department) {
    const tasks = visibleRows.filter(matchesTask);
    const ids = new Set(tasks.map(task=>task.id));
    const payment = state.budgetSchemaVersion === 2
      ? portalReservationTotals(budgetReservations.report(state.reservationBudget,{
        year,task:liveTask,...(department==null?{taskIds:ids}:{department}),
      }).total)
      : portalPaymentTotals(payments,ids);
    return {
      kind, id, label,
      tasks: portalTaskMetrics(tasks, state.today),
      activity: portalActivity(visibleEntries.filter(matchesActivity), period),
      payment,
      budget: department == null ? null : portalDepartmentBudget(state, department, year),
    };
  }
  const byProject = new Map(state.projects.map(project => [project.id, project]));
  const departmentRows = (person?.managedDepts ?? []).map(department => row(
    'department', department, department,
    task => byProject.get(task.p)?.dept === department,
    entry => entry.scopeType === 'group' ? entry.scopeId === department : byProject.get(entry.p)?.dept === department,
    department,
  ));
  const projectRows = managedProjects.flatMap(project => {
    const unitRows = state.versions.filter(version => version.p === project.id).map(version => {
      const covered = portalUnitVersions(state.versions, version);
      const matchesTask = task => task?.p === project.id && covered.has(task.v);
      return row('unit', version.id, version.name, matchesTask, entry => matchesTask(byTask.get(entry.id)));
    });
    return [row('project', project.id, project.name, task => task.p === project.id,
      entry => entry.p === project.id && entry.scopeType !== 'group'), ...unitRows];
  });
  return [...departmentRows, ...projectRows];
}

function portalUnitVersions(versions, version) {
  const children = budgetModel.versionChildren(versions);
  const covered = new Set();
  function include(id) {
    if (covered.has(id)) return;
    covered.add(id);
    for (const child of children.get(id) ?? []) if (child.p === version.p) include(child.id);
  }
  include(version.id);
  return covered;
}
