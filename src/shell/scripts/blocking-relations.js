const blockingRelations = (() => {
  function blockers(rows, relations = [], id) {
    const sources = new Set(relations.filter(edge => edge.type === 'blocks' && edge.to === id).map(edge => edge.from));
    return rows.filter(row => sources.has(row.id) && !todoIsClosed(row.status));
  }

  function completionError(rows, relations, id, canView = () => true) {
    const pending = blockers(rows, relations, id);
    const references = pending.filter(row => canView(row.id)).map(row => '#' + row.id).join('、');
    return pending.length ? `未完了のブロック元 ${pending.length} 件${references ? '（' + references + '）' : ''}があるため、完了できません` : '';
  }

  function addError(rows, relations, from, to) {
    if (!rows.some(row => row.id === from) || !rows.some(row => row.id === to)) return 'チケットが見つかりません';
    if (from === to) return '同じチケットには関係を追加できません';
    const edges = relations.filter(edge => edge.type === 'blocks');
    if (edges.some(edge => edge.from === from && edge.to === to)) return 'このブロック関係はすでにあります';
    const visited = new Set();
    const pending = [to];
    while (pending.length) {
      const id = pending.pop();
      if (id === from) return 'ブロック関係が循環するため追加できません';
      if (visited.has(id)) continue;
      visited.add(id);
      for (const edge of edges) {
        if (edge.from === id) pending.push(edge.to);
      }
    }
    return '';
  }

  function released(beforeRows, afterRows, beforeRelations, afterRelations) {
    const completed = new Set(afterRows.filter(row => todoIsClosed(row.status)).map(row => row.id));
    const endpoints = new Set(beforeRelations.map(edge => edge.to));
    return afterRows.filter(row => {
      if (!endpoints.has(row.id) || completed.has(row.id) || blockers(afterRows, afterRelations, row.id).length) return false;
      const previous = blockers(beforeRows, beforeRelations, row.id);
      return previous.some(source => completed.has(source.id) && afterRelations.some(edge =>
        edge.type === 'blocks' && edge.from === source.id && edge.to === row.id
      ));
    });
  }

  return { blockers, completionError, addError, released };
})();
