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

  const cardTitle = card => [card.id, ...new Set([card.acct, card.sub].filter(Boolean))].join(' ');

  function rows(data, axis, editable, headingPrefix) {
    return data[axis].flatMap((group, index) => {
      const name = axis === 'cards' ? cardTitle(group) : [axis === 'items' && group.id, group.name].filter(Boolean).join(' ');
      const current = axis === 'cards' ? data.cardId : data.itemId;
      const label = axis !== 'vendors' && group.id && group.id!==current ? link(axis, group.id, name) : escape(name);
      const heading = headingPrefix + '-report-group-' + index;
      const groupRow = { label, heading, totals: group.totals, group: true, multiYear: axis === 'items' && !data.executionOnly ? group.multiYearTotal : null };
      const children = axis === 'vendors' ? group.executions.map(row => {
        const execution = row.excluded ? {} : { [row.confirmed ? 'actual' : 'soft']: row.amount, landing: row.amount };
        return { id: row.id, label: escape(row.name), totals: { ...execution, months: { [row.month]: execution } } };
      }) : group.lines.map(line => {
        const action = !line.private && editable(line.card.dept) ? `<button type="button" class="budget-line-edit" data-budget-edit="lines" data-id="${escape(line.id)}">編集</button>` : '';
        const itemInHeading = axis === 'items' && group.id === line.item?.id;
        const item = line.item && !line.private && !itemInHeading ? (line.item.id===data.itemId ? escape(line.item.id) :
          link('items', line.item.id, line.item.id)) : '';
        const basis = escape(line.basis);
        const mode = escape(modeLabel[line.mode]);
        return { id: line.id, label: escape(line.name), basis, item, mode, meta: [basis, item, mode].filter(Boolean).join(' · '),
          action, totals: line.totals };
      });
      return [groupRow, ...children.map(child => ({ ...child, parentHeading: heading }))];
    });
  }

  function headerAttributes(item) {
    if (item.heading) return ` id="${item.heading}"`;
    if (item.parentHeading) return ` headers="${item.parentHeading}"`;
    return '';
  }

  function overview(data, axis, { unit, editable, mode, headingPrefix }) {
    let amountChars = 0;
    function format(value, prefix = '') {
      const text = prefix + budgetReservations.format(value, unit);
      amountChars = Math.max(amountChars, text.replace(/[^\x00-\x7F]/g, '00').length);
      return text;
    }
    function row(item) {
      const cells = fields.map(([key]) => {
        const value = item.totals[key];
        const total = key === 'hard' && item.multiYear != null ? ` <small>${format(item.multiYear, '総枠 ')}</small>` : '';
        const outside = key === 'frameLeft' && item.totals.outside !== undefined ? ` <small>${format(item.totals.outside, '枠外 ')}</small>` : '';
        return `<td class="${value < 0 ? 'budget-negative' : ''}">${format(value)}${total}${outside}</td>`;
      }).join('');
      const label = item.id
        ? `<button type="button" class="budget-text-button budget-overview-title" data-budget-open="overview-text" data-id="${escape(item.id)}" aria-haspopup="dialog" aria-describedby="${item.parentHeading}">${item.label}</button>`
        : item.label;
      const meta = `<div class="budget-overview-meta"><span class="budget-meta-text">${item.basis ?? ''}</span>${item.item ?? ''}${item.mode ? `<span>${item.mode}</span>` : ''}${item.action ?? ''}</div>`;
      return `<tr class="${item.group ? 'budget-group' : 'budget-line'}"><th scope="row"${headerAttributes(item)}>${label}</th><td class="budget-row-meta">${meta}</td>${cells}</tr>`;
    }
    const axisTotal = axis === 'vendors' ? Object.fromEntries(['actual','soft','landing'].map(key => [key, data.total[key]])) : data.total;
    const body = rows(data, axis, editable, headingPrefix).map(row).join('');
    const footer = row({ label: mode==='trial'?'合計（試算モード）':'合計', totals: axisTotal });
    return `<colgroup data-amount-chars="${amountChars}"><col class="budget-overview-heading"><col><col span="${fields.length}" class="budget-overview-amount"></colgroup>
      <thead><tr><th scope="col">${headings[axis]}（${unit}）</th><th scope="col">積算根拠 / 紐づけ / 濃淡</th>${fields.map(([, label]) => `<th scope="col">${label}</th>`).join('')}</tr></thead>
      <tbody>${body}</tbody><tfoot>${footer}</tfoot>`;
  }

  function monthly(data, axis, { unit, year, closedUntil, cell, editable, mode, headingPrefix }) {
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
      const actual = sum(periods, month => at(month).actual);
      const landing = sum(periods, month => at(month).landing);
      if (actual === undefined && landing === undefined && (revised === undefined || revised === 0)) {
        return [[undefined, 'budget-empty-cell']];
      }
      if (cell === 'revised') return [[revised, '']];
      if (cell === 'all') return [[revised, ''], [actual, 'budget-actual'], [landing, 'budget-landing']];
      const used = sum(periods, month => month && month <= closedUntil ? at(month).actual : at(month).landing);
      const delta = revised == null ? revised : budgetReservations.add(revised, -(used ?? 0));
      return [[used, periods.every(month => month && month <= closedUntil) ? 'budget-actual' : 'budget-landing'], [revised, 'budget-sub-num'], [delta, delta < 0 ? 'budget-negative' : 'budget-sub-num']];
    }
    const colClass = name => name.endsWith('計') ? 'budget-period-total' : name === '未定' ? 'budget-col-undecided' : '';
    function row(item) {
      const cells = columns.map(([name, periods]) =>
        `<td class="${colClass(name)}">${values(item.totals, periods).map(([value, color]) => `<span class="${color}">${format(value)}</span>`).join('')}</td>`).join('');
      return `<tr class="${item.group ? 'budget-group' : 'budget-line'}"><th scope="row"${headerAttributes(item)}><span class="budget-row-title">${item.label}</span>${item.action ?? ''}${item.meta ? `<small>${item.meta}</small>` : ''}</th>${cells}</tr>`;
    }
    const total = axis === 'vendors' ? { months: Object.fromEntries(Object.entries(data.total.months).map(([month, { actual, landing }]) => [month, { actual, landing }])) } : data.total;
    return `<thead><tr><th scope="col">${headings[axis]}（${unit}）</th>${columns.map(([name]) => `<th scope="col" class="${colClass(name)}">${name}</th>`).join('')}</tr></thead>
      <tbody>${rows(data, axis, editable, headingPrefix).map(row).join('')}</tbody><tfoot>${row({ label: mode==='trial'?'合計（試算モード）':'合計', totals: total })}</tfoot>`;
  }

  const closedLabel = month => month ? Number(month.slice(0,4)) + '年' + Number(month.slice(5)) + '月' : '締め月';

  function obic(data, axis, { unit, editable, reconciled, closedUntil }) {
    const format = value => budgetReservations.format(value,unit);
    const columns = ['予算カード（部署・補助科目）','OBIC会計実績（正）','New Gantt確定実績','差異（NG - OBIC）','突合状態','原因・対応メモ'];
    const totals = ['obic','actual','difference'].map(field => reconciled.reduce((sum,row) =>
      budgetReservations.add(sum,row[field]),undefined));
    return `<caption>カード全体（〜${closedLabel(closedUntil)}累計）での突合（${unit}）</caption>
      <thead><tr>${columns.map(label=>`<th scope="col">${label}</th>`).join('')}</tr></thead>
      <tbody>${reconciled.map(row=>{
        const name = row.id + ' ' + row.dept + ' / ' + row.name;
        const input = editable(row.dept) ? ` <label class="budget-obic-input">編集（万円）<input type="number" step="0.0001"
          data-budget-obic-value="${escape(row.id)}" aria-label="${escape(row.id)}のOBIC会計実績（万円）"
          value="${escape(row.obic==null?'':row.obic/10000)}"></label>` : '';
        return `<tr data-obic-card="${escape(row.id)}" class="${row.difference?'budget-obic-difference':''}">
          <th scope="row">${row.id===data.cardId?escape(name):link('cards',row.id,name)}</th><td>${format(row.obic)}${input}</td>
          <td>${format(row.actual)}</td><td>${format(row.difference)}</td>
          <td>${row.difference == null ? 'OBIC未登録' : row.difference ? '差異あり' : '一致'}</td><td>${escape(row.note)}</td></tr>`;
      }).join('')}</tbody>
      <tfoot><tr><th scope="row">合計</th>${totals.map(value=>`<td>${format(value)}</td>`).join('')}<td colspan="2"></td></tr></tfoot>`;
  }

  function history(data, axis, { unit, differences }) {
    const format = value => budgetReservations.format(value,unit);
    const planned = row => row ? (row.pm || '月未定') + ' / ' + format(row.amount) : '—';
    const labels = ['区分','予算明細（カード / 件名）','執行明細名','本登録（月 / 着地）','試算モード（月 / 着地）','着地差額'];
    return `<caption>本登録と試算モードの比較（${unit}）</caption><thead><tr>${labels.map(label=>`<th scope="col">${label}</th>`).join('')}</tr></thead>
      <tbody>${differences.map(row=>`<tr data-trial-change="${escape(row.id)}"><th scope="row">${row.before?'変更':'追加'}</th>
        <td>${escape(row.line)}</td><td>${escape(row.name)}</td><td>${escape(planned(row.before))}</td>
        <td>${escape(planned(row.after))}</td><td>${format(row.delta)}</td></tr>`).join('') ||
        '<tr><td colspan="6">本登録と試算の年月・着地額に差分はありません</td></tr>'}</tbody>`;
  }

  function records(snapshots, changes, unit) {
    const format = value => budgetReservations.format(value,unit);
    const fields = {pm:'予定年月',pa:'予定額',am:'執行年月',aa:'執行額',memo:'メモ',status:'タスク状態'};
    const mode = value => value === 'trial' ? '試算モード' : '本登録';
    return `<section class="budget-version-records"><h3>保存済みスナップショット（${unit}）</h3>
      ${snapshots.map(snapshot=>`<details data-budget-snapshot="${escape(snapshot.id)}"><summary>
        ${escape(snapshot.name)} · ${escape(snapshot.at)} · ${mode(snapshot.mode)} · ${format(snapshot.landing)}</summary>
        <table aria-label="保存時点の明細"><thead><tr><th scope="col">予算明細</th><th scope="col">金額</th><th scope="col">執行（月 / 額）</th></tr></thead>
        <tbody>${snapshot.lines.map(line=>`<tr><th scope="row">${escape(line.id+' '+line.name)}</th><td>${format(line.amount)}</td>
          <td>${line.executions.map(row=>`<span>${escape(row.name)} · ${escape(row.month || '月未定')} / ${format(row.amount)}</span>`).join('')}</td></tr>`).join('')}</tbody></table></details>`).join('')}
      <h3>変更履歴（${unit}）</h3>
      <table aria-label="変更履歴"><thead><tr>${['日時','操作者','執行明細','項目','変更前','変更後'].map(label=>`<th scope="col">${label}</th>`).join('')}</tr></thead>
      <tbody>${changes.map(entry=>{
        const value = input => ['aa','pa'].includes(entry.field) ? format(input) : escape(input??'—');
        return `<tr><td>${escape(entry.at)}</td><td>${escape(entry.actor)}</td>
          <th scope="row">${escape(entry.name)}</th><td>${escape(fields[entry.field]??entry.field)}</td>
          <td>${value(entry.before)}</td><td>${value(entry.after)}</td></tr>`;
      }).join('') || '<tr><td colspan="6">変更履歴はありません</td></tr>'}</tbody></table></section>`;
  }

  return { escape, cardTitle, link, overview, monthly, obic, history, records };
})();
