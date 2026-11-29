const recurringBudgets = (() => {
  const months = [4, 5, 6, 7, 8, 9, 10, 11, 12, 1, 2, 3];
  const same = (left, right) => String(left) === String(right);
  function yen(value) {
    const raw = String(value ?? '').trim();
    const number = Number(raw);
    if (!/^\d+$/.test(raw) || !Number.isSafeInteger(number)) throw new Error('金額を0以上の円整数で入力してください');
    return number;
  }
  function total(values) {
    const amounts = values.filter(value => value != null);
    if (!amounts.length) return null;
    const sum = amounts.reduce((result, amount) => result + BigInt(amount), 0n);
    return sum <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(sum) : String(sum);
  }
  function createStore({ state, canView, canManage, readPayment, transact }) {
    const records = () => state().recurringBudgets ?? [];
    const accessible = entry => canView(entry.projectId) &&
      state().versions.some(version => same(version.id, entry.versionId) && same(version.p, entry.projectId));
    const get = id => records().find(entry => entry.id === id && accessible(entry));
    const includesCard = (payment, cardId) => payment.cardId === cardId ||
      payment.allocations?.some(stage => stage.lines.some(line => line.cardId === cardId));
    const relatedPayments = cardId => (state().payments ?? []).filter(payment => includesCard(payment, cardId));
    function settled(cardId) {
      return relatedPayments(cardId).some(payment => payment.allocations
        ? payment.allocations.some(stage => stage.lines.some(line => line.cardId === cardId) &&
          paymentAllocation.balance(stage).active !== null)
        : payment.actual != null);
    }
    function actualFor(cardId) {
      const amounts = [];
      for (const { issueId } of relatedPayments(cardId)) {
        const payment = readPayment(issueId);
        if (!payment) continue;
        if (payment.allocations === undefined && payment.cardId === cardId) amounts.push(payment.actual?.amount);
        for (const stage of payment.allocations ?? []) {
          const { active, amounts: balances } = paymentAllocation.balance(stage);
          if (active) stage.lines.forEach((line, index) => {
            if (line.cardId === cardId) amounts.push(balances[index]);
          });
        }
      }
      return total(amounts);
    }
    const scheduledAmount = (entry, index) => entry.schedule.findLast(rule => rule.index <= index).amount;

    function read(id) {
      const entry = get(id);
      if (!entry) return null;
      const cards = new Map((state().budgetCards ?? []).filter(card => same(card.projectId, entry.projectId) &&
        same(card.versionId, entry.versionId)).map(card => [card.id, card]));
      const monthly = months.map((month, index) => {
        const cardId = entry.cardIds[index], card = cards.get(cardId);
        return { month, cardId: card ? cardId : null, amount: card?.amount ?? null, actual: card ? actualFor(cardId) : null };
      });
      return structuredClone({ ...entry, months: monthly, forecast: total(monthly.map(month => month.amount)),
        confirmed: total(monthly.map(month => month.actual)) });
    }

    function save(entry, effectiveIndex = months.length) {
      const current = state();
      const cards = current.budgetCards ?? [];
      const byId = new Map(cards.map(card => [card.id, card]));
      const monthly = months.map((month, index) => {
        const id = entry.cardIds[index], previous = byId.get(id);
        if (previous && (!same(previous.projectId, entry.projectId) || !same(previous.versionId, entry.versionId))) {
          throw new Error('月明細の帰属先が変更されています。予算カードを確認してください');
        }
        if (previous && (index < effectiveIndex || settled(id))) return previous;
        return { ...budgetModel.prepareCard({
          ...previous, versionId: entry.versionId, fiscalYear: entry.fiscalYear, month,
          name: previous?.name ?? entry.name.slice(0, 190) + ' ' + month + '月',
          account: previous?.account ?? entry.account, amount: scheduledAmount(entry, index)
        }, current.versions), id };
      });
      const updated = new Map(monthly.map(card => [card.id, card]));
      const list = records().some(record => record.id === entry.id)
        ? records().map(item => item.id === entry.id ? entry : item) : [...records(), entry];
      return transact('月次保守の予定を保存', () => {
        current.recurringBudgets = list;
        current.budgetCards = [...cards.map(card => updated.get(card.id) ?? card), ...monthly.filter(card => !byId.has(card.id))];
        return { id: entry.id };
      });
    }

    function create(fields) {
      const versionId = Number(fields.versionId);
      const version = state().versions.find(item => Number(item.id) === versionId);
      if (!version || !canManage(version.p)) throw new Error('バージョンの編集権限を確認してください');
      const fiscalYear = Number(fields.fiscalYear);
      const name = String(fields.name ?? '').trim();
      if (!name || name.length > 190 || !Number.isInteger(fiscalYear) || fiscalYear < 1 || fiscalYear > 9998) {
        throw new Error('テンプレート名と年度を入力してください');
      }
      if (records().some(entry => entry.versionId === versionId && entry.fiscalYear === fiscalYear && entry.name === name)) {
        throw new Error('同じバージョンと年度に月次テンプレートが登録済みです');
      }
      return save({ id: crypto.randomUUID(), versionId, projectId: version.p, fiscalYear, name,
        account: String(fields.account ?? '').trim(), annualLimit: yen(fields.annualLimit),
        schedule: [{ index: 0, amount: yen(fields.amount) }], cardIds: months.map(() => crypto.randomUUID()) });
    }

    function writable(id) {
      const entry = get(id);
      if (!entry || !canManage(entry.projectId)) throw new Error('月次テンプレートの編集権限を確認してください');
      return entry;
    }

    function revise(id, fields) {
      const entry = writable(id);
      const index = months.indexOf(Number(fields.startMonth));
      if (index < 0) throw new Error('改定の開始月を選択してください');
      const schedule = [...entry.schedule.filter(rule => rule.index < index), { index, amount: yen(fields.amount) }];
      return save({ ...entry, schedule }, index);
    }

    return {
      list: versionId => records().filter(entry => accessible(entry) && same(entry.versionId, versionId))
        .map(({ id, name, fiscalYear }) => ({ id, name, fiscalYear })),
      read, create, revise, regenerate: id => save(writable(id))
    };
  }

  return { createStore, months };
})();
