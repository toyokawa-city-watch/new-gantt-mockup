const budgetCalendar = (() => {
  const fiscalMonths = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3];
  const pad = number => String(number).padStart(2, '0');
  const monthKey = (year, month) => String(year + Number(month < 4)).padStart(4, '0') + '-' + pad(month);
  const fiscalYearOf = date => Number(date.slice(0, 4)) - Number(Number(date.slice(5, 7)) < 4);

  function periods(year, month) {
    const key = month == null ? null : monthKey(year, month);
    const count = key ? new Date(key + '-01T00:00:00Z') : null;
    if (count) count.setUTCMonth(count.getUTCMonth() + 1, 0);
    const columns = key
      ? Array.from({ length: count.getUTCDate() }, (_, index) => ({ key: key + '-' + pad(index + 1), label: (index + 1) + '日' }))
      : fiscalMonths.map(value => ({ key: monthKey(year, value), label: value + '月', month: value }));
    return [...columns, { key: 'undated', label: key ? '日未定' : '月未定' }];
  }

  function add(cells, period, entry) {
    const cell = cells.get(period) ?? { amount: null, hasUnknown: false, entries: [] };
    if (entry.amount == null) cell.hasUnknown = true;
    else cell.amount = (cell.amount ?? 0n) + BigInt(entry.amount);
    cell.entries.push(entry);
    cells.set(period, cell);
  }

  function matrix({ cards, projects, versions, payments, issues, annualLimits }, { year, month, metric, projectId }) {
    const projectById = new Map(projects.map(project => [project.id, project]));
    const versionById = new Map(versions.map(version => [version.id, version]));
    const cardById = new Map(cards.filter(card => projectById.has(card.projectId) &&
      versionById.get(card.versionId)?.p === card.projectId).map(card => [card.id, card]));
    const issueById = new Map(issues.filter(issue => projectById.has(issue.p)).map(issue => [issue.id, issue]));
    const selectedMonth = month == null ? null : monthKey(year, month);
    const matchesProject = id => projectId == null || id === projectId;
    const groups = new Map(), total = new Map();
    function record({ card, issue, entryYear, entryMonth, date, amount, kind, stage, sourceId, serviceMonth }) {
      const id = card?.projectId ?? issue?.p;
      if (entryYear !== year || !matchesProject(id) || (selectedMonth && entryMonth !== selectedMonth)) return;
      const key = selectedMonth ? date || 'undated' : entryMonth || 'undated';
      const account = card ? card.account || '未分類' : '未割当';
      const group = groups.get(account) ?? { account, cells: new Map(), rows: new Map() };
      const rowKey = card?.id ?? 'unassigned-' + issue.id;
      const projectName = projectById.get(id).name;
      const versionName = versionById.get(card?.versionId ?? issue?.v)?.name;
      const name = card?.name ?? issue.subject;
      const row = group.rows.get(rowKey) ?? { name, projectName, versionName, cells: new Map() };
      const entry = { card, issue, name, projectName, versionName, date, amount, kind, stage, sourceId, serviceMonth };
      add(row.cells, key, entry);
      add(group.cells, key, entry);
      add(total, key, entry);
      group.rows.set(rowKey, row);
      groups.set(account, group);
    }

    if (metric === 'forecast') {
      for (const card of cardById.values()) {
        record({ card, entryYear: card.fiscalYear,
          entryMonth: card.month == null ? null : monthKey(card.fiscalYear, card.month),
          amount: card.amount, kind: 'forecast' });
      }
    } else {
      for (const payment of payments) {
        const issue = issueById.get(payment.issueId), origin = cardById.get(payment.cardId);
        if (!issue || !origin || payment.allocations === null ||
            payment.allocations?.some(stage => stage.lines.some(line => !cardById.has(line.cardId)))) continue;
        const cash = (card, date, amount, kind, stage, sourceId, serviceMonth) => record({
          card, issue, date, amount, kind, stage, sourceId, serviceMonth,
          entryYear: date ? fiscalYearOf(date) : (card ?? origin).fiscalYear,
          entryMonth: date ? date.slice(0, 7) : null
        });
        if (!payment.allocations) {
          if (metric === 'planned') cash(origin, issue.d, payment.amount, 'planned', null, 'single');
          else if (payment.actual) cash(origin, payment.actual.paidOn, payment.actual.amount, 'confirm', null, 'single', payment.actual.serviceMonth);
          continue;
        }
        for (const stage of payment.allocations) {
          if (metric === 'planned') {
            for (const line of stage.lines) cash(cardById.get(line.cardId), stage.paidOn, line.amount, 'planned', stage.name, stage.id, stage.serviceMonth);
            if (stage.unallocated) cash(null, stage.paidOn, stage.unallocated, 'planned', stage.name, stage.id, stage.serviceMonth);
          } else {
            const { movements } = paymentAllocation.balance(stage);
            for (const movement of movements) {
              const refund = movement.kind === 'refund';
              stage.lines.forEach((line, index) => {
                const amount = movement.amounts[index];
                if (!refund || amount !== 0) cash(cardById.get(line.cardId), movement.paidOn,
                  refund ? -amount : amount, movement.kind, stage.name, stage.id, movement.serviceMonth);
              });
              if (!refund && stage.unallocated) cash(null, movement.paidOn, stage.unallocated, movement.kind, stage.name, stage.id, movement.serviceMonth);
            }
          }
        }
      }
    }

    const compare = (left, right) => left.localeCompare(right, 'ja');
    return {
      total,
      groups: [...groups.values()].sort((left, right) => compare(left.account, right.account)).map(group => ({
        ...group, rows: [...group.rows.values()].sort((left, right) => compare(left.name, right.name))
      })),
      annualLimits: annualLimits.filter(item => item.fiscalYear === year && matchesProject(item.projectId) &&
        projectById.has(item.projectId) && versionById.has(item.versionId))
    };
  }

  return { fiscalYearOf, monthKey, periods, matrix };
})();
