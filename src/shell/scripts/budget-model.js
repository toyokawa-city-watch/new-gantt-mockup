const budgetModel = (() => {
  const fileLimit = 128 * 1024;
  function visibleBudget(source, canView) {
    const versions = (source?.versions ?? []).filter(version => canView(version.p));
    const projectsByVersion = new Map(versions.map(version => [version.id, version.p]));
    const recorded = Array.isArray(source?.budgetCards);
    const cards = (recorded ? source.budgetCards : []).filter(card =>
      projectsByVersion.get(card.versionId) === card.projectId && canView(card.projectId));
    return { recorded, versions, cards };
  }

  function read(source, canView) {
    return structuredClone(visibleBudget(source, canView));
  }

  function markedVersions(source, canView) {
    const { versions, cards } = visibleBudget(source, canView);
    const catalog = new Map(versions.map(version => [version.id, version]));
    const marked = new Set(cards.map(card => card.versionId));
    for (const id of marked) {
      const version = catalog.get(id);
      const parent = catalog.get(version.parentVersionId);
      if (parent && parent.p === version.p) marked.add(parent.id);
    }
    return marked;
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

  function rollupView({ recorded, versions, cards }, { versionId, fiscalYear, month }) {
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

  function rollup(source, period, canView) {
    return rollupView(read(source, canView), period);
  }

  function exportBudget(source, versionIds, canView) {
    const view = read(source, canView);
    if (!view.recorded) return { availability: 'not_recorded' };
    const cards = new Map();
    const versions = [];
    const selected = versionIds == null ? null : new Set(versionIds);
    if (selected) view.cards = view.cards.filter(card => selected.has(card.versionId));
    for (const version of view.versions) {
      if (selected && !selected.has(version.id)) continue;
      const { directAmount, totalAmount, details } = rollupView(view, { versionId: version.id });
      if (!details.length) continue;
      versions.push({ id: version.id, name: version.name, directAmount, totalAmount });
      for (const { card } of details) {
        const { files, ...fields } = card;
        cards.set(card.id, { ...fields, files: (files ?? []).map(({ name, size }) => ({ name, size })) });
      }
    }
    return { versions, cards: [...cards.values()] };
  }

  function documentUrl(value) {
    const raw = String(value ?? '').trim();
    if (!raw) return '';
    try {
      const url = new URL(raw);
      if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.href;
    } catch {}
    return null;
  }

  function documentFiles(input = []) {
    let remaining = fileLimit;
    return input.map(file => {
      const { name, size, data } = file;
      remaining -= size;
      if (typeof name !== 'string' || !name || !Number.isSafeInteger(size) || size < 0 || remaining < 0) {
        throw new Error('ファイルは1カードにつき合計128 KBまでです');
      }
      if (typeof data !== 'string' || data.length !== Math.ceil(size / 3) * 4 || atob(data).length !== size) {
        throw new Error('ファイルの内容を確認してください');
      }
      return { name, size, data };
    });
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
    const referenceUrl = documentUrl(fields.referenceUrl);
    const decisionUrl = documentUrl(fields.decisionUrl);
    if (referenceUrl === null || decisionUrl === null) throw new Error('資料URLは http または https のURLを入力してください');
    return { name, account: String(fields.account ?? '').trim(), fiscalYear, month,
      versionId: version.id, projectId: version.p, amount, basis: String(fields.basis ?? '').trim(),
      managementTarget: String(fields.managementTarget ?? '').trim(), files: documentFiles(fields.files),
      referenceUrl, decisionUrl };
  }

  function createStore({ state, canView, canManage, checkpoint, notify, toast, readPayments }) {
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
        card = prepareCard({ files: previous?.files, referenceUrl: previous?.referenceUrl, decisionUrl: previous?.decisionUrl, ...fields }, target.versions);
        if (!canManage(card.projectId)) throw new Error('予算カードを管理する権限がありません');
        if (previous && (state().recurringBudgets ?? []).some(entry => entry.cardIds.includes(previous.id)) &&
            ['versionId', 'fiscalYear', 'month'].some(field => previous[field] !== card[field])) {
          throw new Error('月次明細の帰属先・年度・月は月次テンプレートで指定します');
        }
      } catch (error) {
        toast(error.message);
        return false;
      }
      checkpoint('予算カードを保存');
      const saved = { ...card, id: previous?.id ?? crypto.randomUUID() };
      if (previous?.templateUnitRate != null) saved.templateUnitRate = previous.templateUnitRate;
      target.budgetCards = previous ? cards.map(entry => entry.id === id ? saved : entry) : [...cards, saved];
      if (notify('予算カードを保存') === false) {
        target.budgetCards = cards;
        toast('ブラウザに保存できませんでした。空き容量を確認してください');
        return false;
      }
      return structuredClone(saved);
    }
    function summarize(options, period) {
      const record = source(options);
      const view = read(record, canView);
      const version = view.versions.find(item => item.id === period.versionId);
      if (!version) return null;
      const live = record === current();
      const asOf = record.baseAt ?? record.savedAt;
      const approved = record.budgetRevision?.stage === 'approval' ? record : current().histories?.find(entry =>
        entry.budgetRevision?.stage === 'approval' && entry.budgetRevision.projectId === version.p &&
        (live || (asOf && entry.savedAt <= asOf)) && entry.versions?.some(item => item.id === version.id));
      const approvals = approved && read(approved, canView);
      const summary = versionBudgetSummary(version.id, view.versions,
        id => rollupView(view, { ...period, versionId: id }),
        id => approvals && rollupView(approvals, { ...period, versionId: id }),
        readPayments(record, live), approvals?.versions ?? []);
      return {
        ...summary,
        projectName: record.projects?.find(project => Number(project.id) === Number(version.p))?.name
      };
    }
    return {
      read: options => read(source(options), canView),
      capture: options => capture(source(options), canView),
      rollup: (options, period) => rollup(source(options), period, canView),
      markedVersions: options => markedVersions(source(options), canView),
      summarize,
      exportBudget: (options, versionIds) => exportBudget(source(options), versionIds, canView),
      saveCard
    };
  }

  return { read, capture, changedCards, prepareCard, parentError, versionChildren, orderedVersions, rollup, exportBudget, documentUrl, fileLimit, createStore };
})();
