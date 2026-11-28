const budgetModel = (() => {
  function read(source, canView) {
    const versions = (source?.versions ?? []).filter(version => canView(version.p));
    const projectsByVersion = new Map(versions.map(version => [version.id, version.p]));
    const recorded = Array.isArray(source?.budgetCards);
    const cards = (recorded ? source.budgetCards : []).filter(card =>
      projectsByVersion.get(card.versionId) === card.projectId && canView(card.projectId));
    return structuredClone({ recorded, versions, cards });
  }

  function capture(source, canView) {
    const { versions, cards } = read(source, canView);
    return { versions, budgetCards: cards };
  }

  function changedCards(plan) {
    const base = new Map((plan?.baseBudgetCards ?? []).map(card => [card.id, card]));
    return (plan?.budgetCards ?? []).filter(card => JSON.stringify(card) !== JSON.stringify(base.get(card.id)));
  }

  function versionChildren(versions) {
    const byId = new Map(versions.map(version => [version.id, version]));
    const children = new Map();
    for (const version of versions) {
      const parent = byId.get(version.parentVersionId);
      const key = parent && parent.p === version.p ? parent.id : null;
      if (!children.has(key)) children.set(key, []);
      children.get(key).push(version);
    }
    return children;
  }

  function orderedVersions(versions) {
    const children = versionChildren(versions);
    const ordered = [];
    function visit(version) {
      ordered.push(version);
      for (const child of children.get(version.id) ?? []) visit(child);
    }
    for (const root of children.get(null) ?? []) visit(root);
    return ordered;
  }

  function rollup(source, { versionId, fiscalYear, month }, canView) {
    const { recorded, versions, cards } = read(source, canView);
    const version = versions.find(entry => entry.id === versionId);
    if (!version) return null;
    const names = new Map(versions.map(entry => [entry.id, entry.name]));
    const children = versionChildren(versions);
    const scope = new Set([version.id]);
    for (const id of scope) for (const child of children.get(id) ?? []) scope.add(child.id);

    const details = [];
    const seen = new Set();
    let directAmount = null;
    let totalAmount = null;
    for (const card of cards) {
      if (!scope.has(card.versionId) || seen.has(card.id)) continue;
      if (fiscalYear != null && card.fiscalYear !== fiscalYear) continue;
      if (month != null && card.month !== month) continue;
      seen.add(card.id);
      details.push({ card, versionName: names.get(card.versionId) });
      if (!Number.isSafeInteger(card.amount)) continue;
      const amount = BigInt(card.amount);
      totalAmount = (totalAmount ?? 0n) + amount;
      if (card.versionId === version.id) directAmount = (directAmount ?? 0n) + amount;
    }
    const jsonAmount = amount => amount === null ? null : amount <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(amount) : String(amount);
    return { recorded, version, directAmount: jsonAmount(directAmount), totalAmount: jsonAmount(totalAmount), details };
  }

  function parentError(version, catalog) {
    const byId = new Map(catalog.map(entry => [entry.id, entry]));
    const seen = new Set([version.id]);
    let parentId = version.parentVersionId;
    while (parentId != null) {
      if (seen.has(parentId)) return 'バージョンの親子関係が循環しています';
      const parent = byId.get(parentId);
      if (parent?.p !== version.p) return '同じプロジェクトの親バージョンを選択してください';
      seen.add(parentId);
      parentId = parent.parentVersionId;
    }
    return null;
  }

  function prepareCard(fields, versions) {
    const name = String(fields.name ?? '').trim();
    const version = versions.find(entry => entry.id === Number(fields.versionId));
    const fiscalYear = Number(fields.fiscalYear);
    const month = fields.month == null || fields.month === '' ? null : Number(fields.month);
    const rawAmount = String(fields.amount ?? '').trim();
    const amount = rawAmount === '' ? null : Number(rawAmount);
    if (!name || name.length > 200) throw new Error('カード名を1〜200文字で入力してください');
    if (!version) throw new Error('帰属先のバージョンを選択してください');
    if (!Number.isInteger(fiscalYear) || fiscalYear < 1 || fiscalYear > 9999) throw new Error('年度を入力してください');
    if (month !== null && (!Number.isInteger(month) || month < 1 || month > 12)) throw new Error('月を1〜12で入力してください');
    if (amount !== null && (!/^\d+$/.test(rawAmount) || !Number.isSafeInteger(amount))) throw new Error('概算額を0以上の円整数で入力してください');
    return { name, account: String(fields.account ?? '').trim(), fiscalYear, month,
      versionId: version.id, projectId: version.p, amount, basis: String(fields.basis ?? '').trim(),
      managementTarget: String(fields.managementTarget ?? '').trim() };
  }

  function createStore({ state, canView, canManage, checkpoint, notify, toast }) {
    const current = () => state();
    const draft = () => state().workingPlans[state().actor];
    function source({ type, id } = {}) {
      if (type === 'live') return current();
      if (type === 'working') return draft() ?? current();
      if (type === 'history') return state().histories.find(record => record.id === id);
      if (type === 'draft') return state().drafts.find(record => record.id === id && (!record.by || record.by === state().actor));
      return undefined;
    }
    function saveCard(type, fields, id) {
      const target = type === 'live' ? current() : type === 'working' ? draft() : null;
      const validType = target && Array.isArray(target.versions);
      if (!validType) return false;
      const cards = target.budgetCards ?? [];
      const previous = id == null ? null : cards.find(card => card.id === id);
      if (id != null && (!previous || !canManage(previous.projectId))) return false;
      let card;
      try {
        card = prepareCard(fields, target.versions);
        if (!canManage(card.projectId)) throw new Error('予算カードを管理する権限がありません');
      } catch (error) {
        toast(error.message);
        return false;
      }
      checkpoint('予算カードを保存');
      const saved = { ...card, id: previous?.id ?? crypto.randomUUID() };
      target.budgetCards = previous ? cards.map(entry => entry.id === id ? saved : entry) : [...cards, saved];
      notify('予算カードを保存');
      return structuredClone(saved);
    }
    return {
      read: options => read(source(options), canView),
      capture: options => capture(source(options), canView),
      rollup: (options, period) => rollup(source(options), period, canView),
      saveCard
    };
  }

  return { read, capture, changedCards, prepareCard, parentError, versionChildren, orderedVersions, rollup, createStore };
})();
