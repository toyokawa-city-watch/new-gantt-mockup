const budgetRecordForm = (() => {
  const { escape } = budgetReportTables;
  const caption = { cards: '予算カード', items: '件名', lines: '予算明細' };
  const name = row => [row.acct, row.sub].filter(Boolean).join(' / ');
  const field = (label, key, value = '', type = 'text', attributes = '') =>
    `<label>${label}<input name="${key}" type="${type}" value="${escape(value)}" ${attributes}></label>`;
  const select = (label, key, choice, values) => `<label>${label}<select name="${key}">${values.map(([value, text]) =>
    `<option value="${escape(value)}"${value === choice ? ' selected' : ''}>${escape(text)}</option>`).join('')}</select></label>`;
  const amount = (label, key, value) => field(label + '（円）', key, value, 'number', 'step="1"');

  function show(dialog, model, { type, id, departments, defaults }) {
    const report = model.report({ year: model.year });
    const current = id ? report[type].find(row => row.id === id) : null;
    const eligible = report.cards.filter(card => model.canEdit(card.dept));
    if ((id && !current) || (type === 'lines' && (!eligible.length || current?.private))) return false;
    const values = { ...defaults, ...current };
    const card = eligible.find(row => row.id === values.cardId) ?? eligible.find(row => row.dept === values.dept && row.cat === values.cat) ?? eligible.find(row => row.dept === values.dept) ?? eligible[0];
    const chooseItems = card => [['', '件名なし'], ...report.items.filter(item =>
      item.id && item.dept === card?.dept && item.cat === card?.cat && item.year === card?.year).map(item => [item.id, item.name])];
    const title = (current ? '編集 ' : '作成 ') + caption[type];
    const scope = select('部署', 'dept', values.dept, departments.map(dept => [dept, dept])) +
      select('区分', 'cat', values.cat, [['capex','設備投資'],['opex','一般経費']]);
    const forms = {
      cards: () => scope + field('勘定科目', 'acct', values.acct, 'text', 'required') + field('補助科目', 'sub', values.sub),
      items: () => scope + field('件名', 'name', values.name, 'text', 'required') +
        field('実施・執行決裁ID', 'apprId', values.apprId) + amount('当年度決裁枠', 'apprAmount', values.apprAmount) +
        amount('複数年度総枠', 'multiYearTotal', values.multiYearTotal) + field('期間', 'period', values.period) +
        field('状態', 'state', values.state),
      lines: () => select('予算カード', 'cardId', card?.id, eligible.map(row => [row.id, name(row)])) +
        select('件名', 'itemId', values.itemId ?? '', chooseItems(card)) +
        field('予算明細名', 'name', values.name, 'text', 'required') +
        field('積算根拠', 'basis', values.basis) + select('管理濃淡', 'mode', values.mode, [['A','A:厳密'],['B','B:定例'],['C','C:定常束ね']]) +
        amount('補正・流用', 'adj', values.adj) + field('補正・流用の理由', 'adjNote', values.adjNote) +
        amount('明細決裁枠', 'frame', values.frame) +
        `<fieldset class="budget-form-period"><legend>当初予算</legend>${amount('未定', 'undecBud', values.undecBud)}${budgetReservations.months(model.year).map((month, index) =>
          amount(Number(month.slice(5)) + '月', 'month-' + index, values.bud?.[index])).join('')}</fieldset>`,
    };
    const recurring = current?.mode === 'B' ? `<fieldset class="budget-recurring"><legend>B:定例の執行</legend>
      ${amount('定例月額', 'recurringAmount', '')}${field('改定開始月', 'recurringFrom', '', 'month')}
      <button type="button" class="hbtn" data-recurring="expand">12か月展開</button>
      <button type="button" class="hbtn" data-recurring="revise">単価改定</button>
    </fieldset>` : '';
    dialog.querySelector('h2').textContent = title;
    const content = dialog.querySelector('[data-budget-detail]');
    content.innerHTML = `<form class="budget-record-form"><div class="budget-form-fields">${forms[type]()}</div>${recurring}
      <p role="status" data-form-result></p><button type="submit" class="hbtn">保存</button></form>`;
    const form = content.querySelector('form');
    const result = form.querySelector('[data-form-result]');
    form.addEventListener('change', event => {
      if (event.target.name !== 'cardId') return;
      const next = eligible.find(row => row.id === event.target.value);
      const choices = form.elements.itemId;
      choices.replaceChildren(...chooseItems(next).map(([value, text]) => new Option(text, value)));
    });
    form.addEventListener('submit', event => {
      event.preventDefault();
      const data = Object.fromEntries(new FormData(form));
      const prefix = { cards: 'B', items: 'I', lines: 'L' }[type];
      const recordId = id ?? prefix + '-' + crypto.randomUUID().slice(0, 8);
      const { recurringAmount, recurringFrom, ...fields } = data;
      const budget = { ...fields, id: recordId, year: model.year };
      if (type === 'items') budget.permanentId = current?.permanentId ?? recordId;
      if (type === 'lines') {
        budget.bud = Array.from({ length: 12 }, (_, index) => fields['month-' + index]);
        budget.bud.forEach((_, index) => { delete budget['month-' + index]; });
        delete budget.year;
      }
      try {
        model.put(type, budget);
        dialog.close();
      } catch (error) {
        result.textContent = error.message;
      }
    });
    form.addEventListener('click', event => {
      const action = event.target.dataset.recurring;
      if (!action) return;
      const from = form.elements.recurringFrom.value;
      try {
        if (action === 'revise' && !from) throw new Error('改定開始月を入力してください');
        model.updateRecurring(id, { amount: form.elements.recurringAmount.value, from: action === 'revise' ? from : undefined });
        result.textContent = action === 'revise' ? '改定を保存しました' : '定例執行を展開しました';
      } catch (error) {
        result.textContent = error.message;
      }
    });
    dialog.showModal();
    return true;
  }

  return { show };
})();
