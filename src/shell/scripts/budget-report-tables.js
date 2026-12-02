const budgetReportTables = (() => {
  const escape = value => String(value ?? '').replace(/[&<>"']/g, character =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  const headings = { cards: '予算カード / 予算明細', items: '件名・定常 / 予算明細', vendors: '取引先 / 執行明細' };
  const fields = [
    ['original', '当初予算'], ['adj', '補正・流用'], ['revised', '修正予算'], ['hard', '決裁済枠'],
    ['actual', '確定実績'], ['soft', '未執行予定'], ['landing', '着地見込'], ['budgetLeft', '予算残'], ['frameLeft', '決裁枠残'],
  ];
  const modeLabel = { A: 'A:厳密', B: 'B:定例', C: 'C:定常束ね' };

  function link(type, id, name) {
    return `<button type="button" class="budget-text-button" data-budget-open="${type}" data-id="${escape(id)}">${escape(name)}</button>`;
  }

  function rows(data, axis, editable) {
    return data[axis].flatMap(group => {
      const name = axis === 'cards' ? [group.id, group.acct, group.sub].filter(Boolean).join(' ') : [axis === 'items' && group.id, group.name].filter(Boolean).join(' ');
      const label = axis !== 'vendors' && group.id ? link(axis, group.id, name) : escape(name);
      const groupRow = { label, totals: group.totals, group: true, multiYear: axis === 'items' ? group.multiYearTotal : null };
      const children = axis === 'vendors' ? group.executions.map(row => {
        const execution = row.excluded ? {} : { [row.confirmed ? 'actual' : 'soft']: row.amount, landing: row.amount };
        return { label: escape(row.name), totals: { ...execution, months: { [row.month]: execution } } };
      }) : group.lines.map(line => {
        const action = !line.private && editable(line.card.dept) ? ` <button type="button" class="budget-text-button" data-budget-edit="lines" data-id="${escape(line.id)}">編集</button>` : '';
        const item = line.item && !line.private ? link('items', line.item.id, line.item.id) : '';
        return { label: escape(line.name), meta: [escape(line.basis), item, escape(modeLabel[line.mode]), action].filter(Boolean).join(' · '),
          totals: line.totals };
      });
      return [groupRow, ...children];
    });
  }

  function overview(data, axis, { unit, editable }) {
    const format = value => budgetReservations.format(value, unit);
    function row(item) {
      const cells = fields.map(([key]) => {
        const value = item.totals[key];
        const total = key === 'hard' && item.multiYear != null ? ` <small>総枠 ${format(item.multiYear)}</small>` : '';
        const outside = key === 'frameLeft' && item.totals.outside !== undefined ? ` <small>枠外 ${format(item.totals.outside)}</small>` : '';
        return `<td class="${value < 0 ? 'budget-negative' : ''}">${format(value)}${total}${outside}</td>`;
      }).join('');
      return `<tr class="${item.group ? 'budget-group' : 'budget-line'}"><th scope="row">${item.label}</th><td class="budget-row-meta">${item.meta ?? ''}</td>${cells}</tr>`;
    }
    const axisTotal = axis === 'vendors' ? Object.fromEntries(['actual','soft','landing'].map(key => [key, data.total[key]])) : data.total;
    return `<thead><tr><th scope="col">${headings[axis]}（${unit}）</th><th scope="col">積算根拠 / 紐づけ / 濃淡</th>${fields.map(([, label]) => `<th scope="col">${label}</th>`).join('')}</tr></thead>
      <tbody>${rows(data, axis, editable).map(row).join('')}</tbody><tfoot>${row({ label: '合計', totals: axisTotal })}</tfoot>`;
  }

  function monthly(data, axis, { unit, year, closedUntil, cell, editable }) {
    const format = value => budgetReservations.format(value, unit);
    const months = budgetReservations.months(year);
    const head = months.slice(0, 6);
    const tail = months.slice(6);
    const label = month => Number(month.slice(5)) + '月';
    const columns = [
      ['未定', ['']], ...head.map(month => [label(month), [month]]), ['上期計', head],
      ...tail.map(month => [label(month), [month]]), ['下期計', tail], ['年度計', ['', ...months]],
    ];
    function sum(periods, value) {
      return periods.reduce((total, month) => budgetReservations.add(total, value(month)), undefined);
    }
    function values(totals, periods) {
      const at = month => totals.months[month] ?? {};
      const revised = sum(periods, month => at(month).revised);
      if (cell === 'revised') return [[revised, '']];
      const actual = sum(periods, month => at(month).actual);
      const landing = sum(periods, month => at(month).landing);
      if (cell === 'all') return [[revised, ''], [actual, 'budget-actual'], [landing, 'budget-landing']];
      const used = sum(periods, month => month && month <= closedUntil ? at(month).actual : at(month).landing);
      const delta = revised == null ? revised : budgetReservations.add(revised, -(used ?? 0));
      return [[used, periods.every(month => month && month <= closedUntil) ? 'budget-actual' : 'budget-landing'], [revised, ''], [delta, delta < 0 ? 'budget-negative' : '']];
    }
    function row(item) {
      const cells = columns.map(([name, periods]) =>
        `<td class="${name.endsWith('計') ? 'budget-period-total' : ''}">${values(item.totals, periods).map(([value, color]) => `<span class="${color}">${format(value)}</span>`).join('')}</td>`).join('');
      return `<tr class="${item.group ? 'budget-group' : 'budget-line'}"><th scope="row">${item.label}${item.meta ? `<small>${item.meta}</small>` : ''}</th>${cells}</tr>`;
    }
    const total = axis === 'vendors' ? { months: Object.fromEntries(Object.entries(data.total.months).map(([month, { actual, landing }]) => [month, { actual, landing }])) } : data.total;
    return `<thead><tr><th scope="col">${headings[axis]}（${unit}）</th>${columns.map(([name]) => `<th scope="col">${name}</th>`).join('')}</tr></thead>
      <tbody>${rows(data, axis, editable).map(row).join('')}</tbody><tfoot>${row({ label: '合計', totals: total })}</tfoot>`;
  }

  return { escape, overview, monthly };
})();
