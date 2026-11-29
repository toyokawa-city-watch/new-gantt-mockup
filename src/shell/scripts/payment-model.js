const paymentModel = (() => {
  const stages = [
    ['quote', '見積'], ['order', '発注'], ['delivery', '納品'], ['inspection', '検収']
  ];

  function date(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return false;
    const day = new Date(value + 'T00:00:00Z');
    return Number.isFinite(+day) && day.toISOString().slice(0, 10) === value;
  }

  function createStore({ state, canView, canManage, transact, insertIssue }) {
    const row = id => state().rows.find(item => item.id === Number(id));
    const records = () => state().payments ?? [];
    const card = id => state().budgetCards?.find(item => item.id === id);
    const forCard = id => records().find(item => item.cardId === id);
    const visible = item => !!item && canView(item.p);
    const get = id => {
      if (!visible(row(id))) return null;
      const payment = records().find(item => item.issueId === Number(id));
      return payment && canView(payment.projectId) ? payment : null;
    };
    const writable = id => {
      const payment = get(id);
      return !!payment && canManage(payment.projectId) && canView(row(id).p);
    };
    const pendingRows = id => {
      if (!get(id)) return [];
      return blockingRelations.blockers(state().rows, state().blockRelations, Number(id));
    };

    function create(cardId, versionId, fields) {
      const source = card(cardId);
      if (!source || source.versionId !== versionId || !canManage(source.projectId)) throw new Error('予算カードと操作権限を確認してください');
      if (!Number.isSafeInteger(source.amount) || source.amount <= 0) throw new Error('予算カードに支払額を入力してください');
      if (forCard(cardId)) throw new Error('このカードには支払チケットが登録済みです');
      if (!state().people.some(person => person.name === fields.who)) throw new Error('担当者を選択してください');
      if (!date(fields.due)) throw new Error('期日を正しい日付で入力してください');
      const references = {};
      for (const [key] of stages) {
        if (!fields[key]) continue;
        const related = row(fields[key]);
        if (!visible(related)) throw new Error('閲覧できる関連タスクを選択してください');
        references[key] = related.id;
      }
      return transact('支払チケットを作成', () => {
        const issue = insertIssue({ p: source.projectId, v: source.versionId, subject: '支払：' + source.name, who: fields.who, d: fields.due });
        if (!issue) return false;
        const payment = {
          issueId: issue.id, cardId, projectId: source.projectId, versionId: source.versionId,
          name: source.name, amount: source.amount, references, decisionUrl: source.decisionUrl ?? '', actual: null
        };
        state().payments = [...records(), payment];
        const prerequisites = [...new Set(Object.values(references))];
        state().blockRelations = [...state().blockRelations, ...prerequisites.map(from => ({ type: 'blocks', from, to: issue.id }))];
        return issue;
      });
    }

    function confirm(id, { inspectedOn, serviceMonth, paidOn }) {
      if (!writable(id)) throw new Error('実績を登録する権限がありません');
      const payment = get(id);
      if (payment.actual) throw new Error('実績は登録済みです');
      if (pendingRows(id).length) throw new Error('未完了の前提を確認してください');
      if (!date(inspectedOn) || !date(serviceMonth + '-01') || !date(paidOn)) throw new Error('検収日・役務月・支払日を入力してください');
      return transact('支払実績を登録', () => {
        payment.actual = { amount: payment.amount, inspectedOn, serviceMonth, paidOn, by: state().actor };
        return true;
      });
    }

    function read(id) {
      const payment = get(id);
      if (!payment) return null;
      const result = structuredClone(payment);
      result.references = Object.fromEntries(Object.entries(payment.references).filter(([, target]) => visible(row(target))));
      return result;
    }

    return {
      create, confirm, read, writable,
      forCard: id => read(forCard(id)?.issueId),
      canCreate: id => {
        const source = card(id);
        return !!source && canManage(source.projectId) && source.amount > 0 && !forCard(id);
      },
      pending: id => pendingRows(id).map(item => visible(item) ? { id: item.id, subject: item.subject } : null)
    };
  }

  return { createStore, stages };
})();
