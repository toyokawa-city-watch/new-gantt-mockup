const budgetTemplates = (() => {
  const dayMs = 86_400_000;
  const fiscalYear = date => Number(date.slice(0, 4)) - Number(Number(date.slice(5, 7)) < 4);
  const day = value => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return null;
    const converted = Date.parse(value + 'T00:00:00Z');
    return Number.isFinite(converted) && new Date(converted).toISOString().slice(0, 10) === value ? converted : null;
  };
  function descendants(ids, items, parent) {
    const result = new Set(ids);
    for (const id of result) {
      for (const item of items) if (Number(item[parent]) === id) result.add(Number(item.id));
    }
    return result;
  }

  function createStore({ state, canView, canManage, transact, rates, insertIssue, nextIssueId }) {
    const records = () => state().budgetTemplates ?? [];
    const visible = row => canView(row.p);
    const allowed = record => {
      if (record.owner !== state().actor || !canView(record.projectId)) return false;
      const current = state();
      const rowIds = new Set(record.rows.map(row => row.id));
      const versionIds = new Set(record.versions.map(version => version.id));
      return !current.rows.some(row => rowIds.has(Number(row.id)) && !visible(row)) &&
        !current.versions.some(version => versionIds.has(Number(version.id)) && !canView(version.p));
    };
    const readRecord = id => records().find(record => record.id === id && allowed(record));
    const projectRows = id => state().rows.filter(row => Number(row.p) === id && visible(row));

    function scope(projectId, kind, targetId) {
      if (!canView(projectId)) return null;
      const allVersions = state().versions.filter(version => Number(version.p) === projectId);
      const allRows = projectRows(projectId);
      let versionIds, rows;
      if (kind === 'project') {
        versionIds = new Set(allVersions.map(version => Number(version.id)));
        rows = allRows;
      } else if (kind === 'version' && allVersions.some(version => Number(version.id) === targetId)) {
        versionIds = descendants([targetId], allVersions, 'parentVersionId');
        rows = allRows.filter(row => versionIds.has(Number(row.v)));
      } else if (['issue', 'tree'].includes(kind) && allRows.some(row => Number(row.id) === targetId)) {
        const rowIds = kind === 'tree' ? descendants([targetId], allRows, 'parent') : new Set([targetId]);
        rows = allRows.filter(row => rowIds.has(Number(row.id)));
        versionIds = new Set(rows.map(row => Number(row.v)));
      } else return null;
      const versions = allVersions.filter(version => versionIds.has(Number(version.id)));
      const cards = (state().budgetCards ?? []).filter(card =>
        Number(card.projectId) === projectId && versionIds.has(Number(card.versionId)));
      return { rows, versions, cards };
    }

    function save({ projectId, kind, targetId, name, cardIds = [], materialIds = [], fileIds = [] }) {
      projectId = Number(projectId);
      name = String(name ?? '').trim();
      const selected = scope(projectId, kind, Number(targetId));
      if (!selected || !name || name.length > 100 || (!selected.rows.length && !selected.versions.length)) return false;
      const chosenCards = selected.cards.filter(card => cardIds.includes(card.id));
      const validFiles = new Set(chosenCards.flatMap(card => (card.files ?? []).map((_, index) => card.id + ':' + index)));
      if (chosenCards.length !== new Set(cardIds).size || materialIds.some(id => !cardIds.includes(id)) ||
          fileIds.some(id => !validFiles.has(id))) return false;
      const baseDate = selected.rows.flatMap(row => [row.s, row.d]).concat(selected.versions.map(version => version.due))
        .filter(value => day(value) !== null).sort()[0] ?? state().today;
      const base = day(baseDate);
      const offset = date => day(date) === null ? null : (day(date) - base) / dayMs;
      const rowIds = new Set(selected.rows.map(row => Number(row.id)));
      const versionIds = new Set(selected.versions.map(version => Number(version.id)));
      const other = new Map(state().rows.filter(visible).map(row => [Number(row.id), row]));
      const external = new Map();
      function relationship(type, from, to) {
        from = Number(from); to = Number(to);
        if (!rowIds.has(from) && !rowIds.has(to)) return [];
        for (const id of [from, to]) {
          if (rowIds.has(id)) continue;
          const row = other.get(id);
          if (!row) return [];
          external.set(id, { key: String(id), issueId: id, subject: row.subject, projectId: row.p });
        }
        return [{ type, from, to }];
      }
      const relations = (state().relations ?? []).flatMap(edge =>
        relationship('precedes', edge.from ?? edge[0], edge.to ?? edge[1]));
      const blocks = (state().blockRelations ?? []).flatMap(edge => relationship('blocks', edge.from, edge.to));
      const parents = selected.rows.flatMap(row => row.parent != null && !rowIds.has(Number(row.parent))
        ? relationship('parent', row.parent, row.id) : []);
      const record = {
        id: crypto.randomUUID(), owner: state().actor, projectId, name, kind,
        versions: selected.versions.map(version => ({
          id: Number(version.id), name: version.name, due: offset(version.due),
          parent: versionIds.has(Number(version.parentVersionId)) ? Number(version.parentVersionId) : null
        })),
        rows: selected.rows.map(row => ({
          id: Number(row.id), subject: row.subject, tracker: row.tracker, category: row.category, priority: row.priority,
          est: row.est, start: offset(row.s), end: offset(row.d),
          versionId: versionIds.has(Number(row.v)) ? Number(row.v) : null,
          parent: rowIds.has(Number(row.parent)) ? Number(row.parent) : null
        })),
        cards: chosenCards.map(card => {
          const { id, versionId, name, account, fiscalYear: year, month, amount } = card;
          const material = materialIds.includes(id);
          return { id, versionId: Number(versionId), name, account, yearOffset: year - fiscalYear(baseDate), month, amount,
            basis: material ? card.basis : '', referenceUrl: material ? card.referenceUrl : '',
            files: (card.files ?? []).filter((_, index) => fileIds.includes(id + ':' + index)) };
        }),
        relations: [...relations, ...blocks, ...parents], external: [...external.values()],
        defaults: {
          baseDate, fiscalYear: fiscalYear(baseDate), assignee: selected.rows.find(row => row.who)?.who ?? state().actor,
          rate: rates().find(rate => rate.from <= baseDate && (!rate.through || baseDate <= rate.through))?.yenPerHour ?? null
        }
      };
      return transact('案件テンプレートを保存', () => {
        state().budgetTemplates = [...records(), structuredClone(record)];
        return { id: record.id };
      });
    }

    function apply(id, options) {
      const template = readRecord(id);
      const current = state(), projectId = Number(options.projectId);
      if (!template || !canManage(projectId) || !current.projects.some(project => Number(project.id) === projectId)) {
        throw new Error('テンプレートと作成先の権限を確認してください');
      }
      const base = day(options.baseDate), year = Number(options.fiscalYear), rate = Number(options.rate);
      if (base === null || !Number.isInteger(year) || year < 1 || year > 9999 ||
          (options.rate !== '' && options.rate != null && (!Number.isSafeInteger(rate) || rate <= 0)) ||
          !current.people.some(person => person.name === options.assignee)) throw new Error('担当・基準日・年度・単価を確認してください');
      const shift = offset => {
        if (offset == null) return null;
        const date = new Date(base + offset * dayMs).toISOString().slice(0, 10);
        if (day(date) === null) throw new Error('日程が登録可能な範囲を超えます');
        return date;
      };
      const suffix = String(options.suffix ?? '').trim() || String(year) + '年度';
      const versionBase = Math.max(0, ...current.versions.map(version => Number(version.id)));
      const versionIds = new Map(template.versions.map((version, index) => [version.id, versionBase + index + 1]));
      const firstIssueId = nextIssueId();
      const ids = new Map(template.rows.map((row, index) => [row.id, firstIssueId + index]));
      const versionNames = new Set(current.versions.filter(version => Number(version.p) === projectId).map(version => version.name));
      const versions = template.versions.map(version => {
        const label = (version.name.slice(0, Math.max(1, 196 - suffix.length)) + ' ' + suffix).slice(0, 196);
        let name = label;
        for (let number = 2; versionNames.has(name); number++) name = label.slice(0, 195) + ' (' + number + ')';
        versionNames.add(name);
        return { id: versionIds.get(version.id), p: projectId, name, due: shift(version.due), closed: false,
          description: '', parentVersionId: versionIds.get(version.parent) ?? null };
      });
      const rows = template.rows.map(row => {
        const subject = String(options.subjects?.[row.id] ?? row.subject).trim();
        if (!subject || subject.length > 200) throw new Error('チケットの件名を入力してください');
        return { id: ids.get(row.id), p: projectId, subject, v: versionIds.get(row.versionId) ?? null,
          parent: ids.get(row.parent) ?? null, s: shift(row.start), d: shift(row.end), who: options.assignee,
          requester: current.actor, status: '新規', done: 0, desc: '', tracker: row.tracker,
          category: row.category, priority: row.priority, est: row.est };
      });
      const cards = template.cards.map(card => ({
        ...budgetModel.prepareCard({ ...card, versionId: versionIds.get(card.versionId), fiscalYear: year + card.yearOffset,
          amount: options.amounts?.[card.id] ?? card.amount }, versions),
        id: crypto.randomUUID(), templateUnitRate: rate || null
      }));
      const visibleRows = new Map(current.rows.filter(visible).map(row => [Number(row.id), row]));
      const choices = new Map();
      for (const external of template.external) {
        const selected = options.connections?.[external.key];
        if (!selected) continue;
        const original = visibleRows.get(external.issueId);
        if (!original || !canView(external.projectId) || !visibleRows.has(Number(selected))) throw new Error('接続先のチケットを確認してください');
        choices.set(external.issueId, Number(selected));
      }
      const relationRows = [...current.rows, ...rows];
      const newRows = new Map(rows.map(row => [row.id, row]));
      const currentPrecedence = current.relations ?? [];
      const precedence = currentPrecedence.map(edge => ({ type: 'blocks', from: Number(edge.from ?? edge[0]), to: Number(edge.to ?? edge[1]) }));
      const blocks = [...(current.blockRelations ?? [])];
      const newPrecedence = [];
      for (const edge of template.relations) {
        const from = ids.get(edge.from) ?? choices.get(edge.from);
        const to = ids.get(edge.to) ?? choices.get(edge.to);
        if (from == null || to == null) continue;
        if (edge.type === 'parent') {
          if (Number(visibleRows.get(from)?.p) !== projectId) throw new Error('親チケットは作成先のプロジェクトから選んでください');
          newRows.get(to).parent = from;
          continue;
        }
        const graph = edge.type === 'blocks' ? blocks : precedence;
        if (graph.some(item => item.from === from && item.to === to)) continue;
        const error = blockingRelations.addError(relationRows, graph, from, to);
        if (error) throw new Error(error);
        graph.push({ type: 'blocks', from, to });
        if (edge.type === 'precedes') newPrecedence.push([from, to]);
      }
      return transact('案件テンプレートを適用', () => {
        current.versions = [...current.versions, ...versions];
        for (const row of rows) {
          if (insertIssue) {
            if (insertIssue(row)?.id !== row.id) return false;
          } else current.rows.push(row);
        }
        current.budgetCards = [...(current.budgetCards ?? []), ...cards];
        current.relations = [...currentPrecedence, ...newPrecedence];
        current.blockRelations = blocks;
        return { issueIds: [...ids.values()], versionIds: [...versionIds.values()], cardIds: cards.map(card => card.id) };
      });
    }

    return {
      scope: (projectId, kind, id) => {
        const selected = scope(Number(projectId), kind, Number(id));
        if (!selected) return null;
        return { rowCount: selected.rows.length, versionCount: selected.versions.length,
          cards: selected.cards.map(({ id, name, amount, basis, referenceUrl, files }) =>
            ({ id, name, amount, hasReference: Boolean(basis || referenceUrl), files: (files ?? []).map(file => file.name) })) };
      },
      targets: projectId => ({
        rows: projectRows(Number(projectId)).map(({ id, subject }) => ({ id, subject })),
        versions: state().versions.filter(version => Number(version.p) === Number(projectId) && canView(version.p))
          .map(({ id, name }) => ({ id, name }))
      }),
      candidates: () => state().rows.filter(visible).map(({ id, p, subject }) => ({ id, p, subject })),
      list: () => records().filter(allowed).map(({ id, name }) => ({ id, name })),
      read: id => {
        const template = readRecord(id);
        if (!template) return null;
        const external = template.external.filter(ref =>
          canView(ref.projectId) && state().rows.some(row => Number(row.id) === ref.issueId && visible(row)));
        const visibleIds = new Set([...template.rows.map(row => row.id), ...external.map(ref => ref.issueId)]);
        return structuredClone({ ...template, external,
          relations: template.relations.filter(edge => visibleIds.has(edge.from) && visibleIds.has(edge.to)) });
      },
      save, apply
    };
  }

  return { createStore };
})();
