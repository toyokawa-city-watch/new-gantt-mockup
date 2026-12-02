const budgetReservations = (() => {
  const units = { '円': 1, '千円': 1000, '万円': 10000 };
  const legacyKeys = [
    'budgetCards', 'baseBudgetCards', 'payments', 'recurringBudgets', 'budgetTemplates', 'budgetPlanSets',
    'budgetRevisions', 'budgetPendingOperations', 'budgetSnapshots',
  ];

  function migrate(state, seed) {
    if (state.budgetSchemaVersion === 2) return false;
    for (const record of [state, ...(state.drafts ?? []), ...(state.histories ?? []), ...Object.values(state.workingPlans ?? {})]) {
      for (const key of legacyKeys) delete record[key];
    }
    state.reservationBudget = seed(state);
    state.budgetSchemaVersion = 2;
    return true;
  }

  function months(year) {
    return Array.from({ length: 12 }, (_, index) => {
      const offset = index + 3;
      return (year + Math.floor(offset / 12)) + '-' + String(offset % 12 + 1).padStart(2, '0');
    });
  }

  function format(value, unit = '万円') {
    if (value === undefined) return '—';
    if (value === null) return '未定';
    const rounded = Math.sign(value) * Math.round(Math.abs(value) / units[unit]);
    return (value < 0 && rounded === 0 ? '-0' : rounded.toLocaleString('ja-JP'));
  }

  function add(left, right) {
    if (right === undefined) return left;
    if (left == null) return right;
    if (right === null) return left;
    const amount = left + right;
    if (!Number.isSafeInteger(amount)) throw new RangeError('集計額が入力可能な円単位の範囲を超えています');
    return amount;
  }

  function money(value, { signed = false } = {}) {
    if (value == null || value === '') return null;
    if (typeof value !== 'number' && !/^-?\d+$/.test(String(value).trim())) throw new Error('金額は円単位の整数で入力してください');
    const amount = Number(value);
    if (!Number.isSafeInteger(amount) || (!signed && amount < 0)) throw new Error('金額が入力可能な円単位の範囲を超えています');
    return amount;
  }

  const approval = (frame, landing) => frame == null ? frame : add(frame, -(landing ?? 0));
  const validMonth = value => /^\d{4}-(0[1-9]|1[0-2])$/.test(value ?? '');

  function execution(row, task, year) {
    const linked = row.taskId == null ? null : task(row.taskId);
    const status = linked?.status;
    const confirmed = status === '完了' || status === '検収済';
    const linkedMonth = linked?.d?.slice(0, 7);
    const inYear = validMonth(linkedMonth) && (year == null || months(year).includes(linkedMonth));
    const am = row.am || (inYear ? linkedMonth : '');
    return { ...row, confirmed, am, month: confirmed ? am : row.pm || '', amount: confirmed ? row.aa ?? null : row.aa ?? row.pa ?? null };
  }

  function budgetMonths(line, year) {
    const ranges = months(year);
    const original = [...line.bud, line.undecBud ?? null];
    const largest = line.bud.reduce((best, amount, index) => amount > (line.bud[best] ?? 0) ? index : best, 12);
    return Object.fromEntries([...ranges, ''].map((month, index) => {
      const adj = index === largest ? line.adj ?? 0 : 0;
      return [month, { original: original[index], adj, revised: adj ? add(original[index], adj) : original[index] }];
    }));
  }

  function addExecution(cell, row) {
    cell[row.confirmed ? 'actual' : 'soft'] = add(cell[row.confirmed ? 'actual' : 'soft'], row.amount);
    cell.landing = add(cell.landing, row.amount);
    if (row.amount === null) cell.unknown = (cell.unknown ?? 0) + 1;
  }

  function summarize(lineRows, executions) {
    const sum = { months: {} };
    for (const { period } of lineRows) {
      for (const [month, value] of Object.entries(period)) {
        const bucket = sum.months[month] ??= {};
        for (const key of ['original', 'adj', 'revised']) {
          bucket[key] = add(bucket[key], value[key]);
          sum[key] = add(sum[key], value[key]);
        }
      }
    }
    for (const row of executions) {
      if (row.excluded) continue;
      addExecution(sum, row);
      addExecution(sum.months[row.month] ??= {}, row);
    }
    sum.budgetLeft = approval(sum.revised, sum.landing);
    return sum;
  }

  function vendorGroups(executions) {
    const groups = Map.groupBy(executions, row => row.private ? null : row.vendor || '');
    return Array.from(groups, ([id, rows]) => ({ id, name: id === null ? '非公開の取引先' : id || '取引先未設定',
      executions: rows, totals: summarize([], rows) }));
  }

  function report(data, { year, department, category, task = () => null } = {}) {
    const cards = data.cards.filter(card => (year == null || card.year === year) &&
      (!department || card.dept === department) && (!category || card.cat === category));
    const byCard = new Map(cards.map(card => [card.id, card]));
    const byItem = new Map(data.items.map(item => [item.id, item]));
    const lines = data.lines.filter(line => byCard.has(line.cardId)).map(line => {
      const card = byCard.get(line.cardId);
      const item = byItem.get(line.itemId);
      const period = budgetMonths(line, card.year);
      const rows = data.executions.filter(row => row.lineId === line.id).map(row => execution(row, task, card.year));
      if (line.mode === 'C') {
        for (const month of months(card.year)) {
          const planned = period[month].revised;
          if (month <= data.closedUntil || planned == null || rows.some(row => (row.routineMonth || row.pm || row.month) === month && !row.excluded)) continue;
          rows.push(execution({ id: line.id + ':' + month, lineId: line.id, name: line.name, vendor: line.vendor,
            pm: month, pa: planned, inferred: true }, task));
        }
      }
      return { ...line, card, item, period, executions: rows };
    });
    const group = (groupLines, frameBasis) => {
      const entries = groupLines.flatMap(line => line.executions);
      const totals = summarize(groupLines, entries);
      const groups = new Map();
      for (const line of groupLines) {
        const key = frameBasis === 'item' && line.item ? line.item.id : line.id;
        if (!groups.has(key)) groups.set(key, { hard: key === line.item?.id ? line.item.apprAmount : line.frame, target: undefined });
        const scope = groups.get(key);
        for (const row of line.executions) {
          if (row.excluded) continue;
          if (line.item || row.matched !== false) scope.target = add(scope.target, row.amount);
          else totals.outside = add(totals.outside, row.amount);
        }
      }
      for (const { hard, target } of groups.values()) {
        totals.hard = add(totals.hard, hard);
        totals.frameLeft = add(totals.frameLeft, approval(hard, target));
      }
      return { lines: groupLines, executions: entries, totals };
    };
    for (const line of lines) {
      line.totals = group([line], 'card').totals;
    }
    const itemScopes = data.items.filter(item => (year == null || item.year === year) &&
      (!department || item.dept === department) && (!category || item.cat === category));
    function withEmptyApprovals(result, items) {
      for (const item of items) {
        if (result.lines.some(line => line.itemId === item.id)) continue;
        result.totals.hard = add(result.totals.hard, item.apprAmount);
        result.totals.frameLeft = add(result.totals.frameLeft, item.apprAmount);
      }
      return result;
    }
    const total = withEmptyApprovals(group(lines, 'item'), itemScopes).totals;
    const executions = lines.flatMap(line => line.executions);
    return {
      cards: cards.map(card => ({ ...card, ...group(lines.filter(line => line.cardId === card.id), 'card') })),
      items: [
        ...itemScopes.map(item => ({ ...item, ...withEmptyApprovals(group(lines.filter(line => line.itemId === item.id), 'item'), [item]) })),
        { id: '', name: '定常維持（件名なし）', ...group(lines.filter(line => !line.item), 'item') },
      ],
      vendors: vendorGroups(executions),
      lines, executions, total,
    };
  }

  function obicActual(data, cardId, closedUntil = data.closedUntil, task = () => null) {
    if (!validMonth(closedUntil)) return undefined;
    const card = data.cards.find(row => row.id === cardId);
    if (!card) return undefined;
    const lines = new Set(data.lines.filter(line => line.cardId === cardId).map(line => line.id));
    return data.executions.filter(row => lines.has(row.lineId) && !row.excluded)
      .map(row => execution(row, task, card.year)).filter(row => row.confirmed && months(card.year).includes(row.am) && row.am <= closedUntil)
      .reduce((sum, row) => add(sum, row.amount), undefined);
  }

  function updateRecurring(data, lineId, { amount, from, task = () => null }) {
    const line = data.lines.find(row => row.id === lineId && row.mode === 'B');
    if (!line) throw new Error('定例の予算明細を選択してください');
    const price = money(amount);
    if (price == null) throw new Error('月額を入力してください');
    const card = data.cards.find(row => row.id === line.cardId);
    const period = months(card.year);
    if (from && !period.includes(from)) throw new Error('改定月は会計年度の範囲内で指定してください');
    const rows = data.executions.filter(row => row.lineId === lineId && row.recurring);
    for (const month of period) {
      if (from && (month < from || month <= data.closedUntil)) continue;
      const existing = rows.find(row => row.pm === month);
      if (existing) {
        if (from && !execution(existing, task).confirmed) existing.pa = price;
        continue;
      }
      data.executions.push({ id: lineId + ':B:' + month, lineId, name: line.name, vendor: line.vendor ?? '',
        pm: month, pa: price, aa: null, taskId: null, recurring: true });
    }
  }

  function put(data, type, fields) {
    const collection = data[type];
    const original = collection.find(row => row.id === fields.id);
    const value = { ...original, ...fields };
    const required = (input, label) => {
      if (!String(input ?? '').trim()) throw new Error(label + 'を入力してください');
    };
    required(value.id, 'ID');
    if (type === 'cards' || type === 'items') {
      required(value.dept, '部署');
      if (!['capex', 'opex'].includes(value.cat)) throw new Error('区分を選択してください');
      if (!Number.isInteger(value.year) || value.year < 1900 || value.year > 9998) throw new Error('会計年度を正しく入力してください');
      if (type === 'cards') {
        required(value.acct, '勘定科目');
        value.obicAct = money(value.obicAct, { signed: true });
        delete value.amount;
      } else {
        required(value.name, '件名');
        value.apprAmount = money(value.apprAmount);
        value.multiYearTotal = money(value.multiYearTotal);
      }
      if (original && (value.year !== original.year || value.dept !== original.dept || value.cat !== original.cat) &&
          data.lines.some(line => (type === 'cards' ? line.cardId : line.itemId) === value.id)) {
        throw new Error('明細を持つカード・件名の部署、区分、年度は変更できません');
      }
    } else if (type === 'lines') {
      required(value.name, '予算明細名');
      const card = data.cards.find(row => row.id === value.cardId);
      const item = data.items.find(row => row.id === value.itemId);
      if (!card) throw new Error('予算カードを選択してください');
      if (value.itemId && (!item || ['year', 'dept', 'cat'].some(key => item[key] !== card[key]))) throw new Error('同じ年度・部署・区分の件名を選択してください');
      if (!['A','B','C'].includes(value.mode)) throw new Error('管理濃淡を選択してください');
      if (value.bud?.length !== 12) throw new Error('4月から3月の月別当初予算を指定してください');
      value.bud = value.bud.map(amount => money(amount));
      value.undecBud = money(value.undecBud);
      value.adj = money(value.adj, { signed: true }) ?? 0;
      value.frame = money(value.frame);
      if (original && original.cardId !== value.cardId && data.executions.some(row => row.lineId === original.id)) {
        throw new Error('執行を持つ明細の予算カードは変更できません');
      }
    } else {
      required(value.name, '執行明細名');
      const line = data.lines.find(row => row.id === value.lineId);
      if (!line) throw new Error('予算明細を選択してください');
      const card = data.cards.find(row => row.id === line.cardId);
      if (original?.recurring && (original.pm !== value.pm || original.lineId !== value.lineId)) {
        throw new Error('定例展開の執行年月と予算明細は変更できません');
      }
      for (const month of [value.pm, value.am]) {
        if (month && !months(card.year).includes(month)) throw new Error('年月は会計年度の範囲内で指定してください');
      }
      value.pa = money(value.pa, { signed: true });
      value.aa = money(value.aa, { signed: true });
    }
    if (original) collection[collection.indexOf(original)] = value;
    else collection.push(value);
    return value;
  }

  return { migrate, months, format, add, money, execution, report, vendorGroups, obicActual, updateRecurring, put };
})();
