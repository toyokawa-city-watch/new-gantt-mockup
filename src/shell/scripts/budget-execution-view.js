function mountBudgetExecution(root, hub, refresh) {
  const { escape, cardTitle, link } = budgetReportTables;
  const model = hub.reservationBudget;
  const store = model.executions;
  const tools = root.querySelector('[data-budget-execution-tools]');
  const table = root.querySelector('[data-budget-table]');
  const dialog = root.querySelector('dialog');
  const headingPrefix = dialog.getAttribute('aria-labelledby') + '-execution';
  const labels = { name:'執行明細名', vendor:'取引先', pm:'予定年月', pa:'予定額（万円・税抜）',
    am:'執行年月（期日連動）', aa:'執行額（万円・税抜）', memo:'メモ' };
  let options;
  let quick = 'all';
  let selecting = false;
  let selected = new Set();
  let selectionAxis;
  let scope;
  let data;
  let lastResult = '';
  let opener;
  let inputFocus;
  let taskFields = {};

  const unset = row => !row.private && !row.confirmed && row.taskId == null;
  const matches = row => quick === 'all' || (quick === 'unset' && unset(row)) ||
    (quick === 'open' && !row.confirmed) || (quick === 'undated' && !row.confirmed && !row.pm);
  const lineFor = row => data.lines.find(line => line.id === row.lineId);
  const permitted = row => !options.readOnly && !row.private && !row.excluded && model.canEdit(lineFor(row)?.card.dept);
  const canBundle = row => options.mode === 'live' && !options.taskScoped && !row.confirmed && permitted(row);
  const format = value => budgetReservations.format(value, options.unit);
  const sum = (rows, amount) => rows.reduce((total, row) => budgetReservations.add(total, amount(row)), undefined);

  function field(row, key, headers) {
    const money = ['pa','aa'].includes(key);
    const value = row[key];
    const editable = permitted(row) && (key !== 'pm' || !row.recurring) &&
      (key !== 'am' || row.taskId != null || row.confirmed) &&
      (row.confirmed
        ? options.mode === 'live' && row.am > model.closedUntil && row.adjustment !== 'red' &&
          (key !== 'am' || row.adjustment !== 'black') && ['am','aa','memo'].includes(key)
        : options.mode === 'live' || ['pa','pm','memo'].includes(key));
    if (!editable) return money ? format(value) : escape(value) || '—';
    const type = money ? 'number' : ['pm','am'].includes(key) ? 'month' : 'text';
    const raw = money && value != null ? value / 10000 : value;
    return `<input type="${type}" ${money ? 'step="0.0001"' : ''} data-exec-field="${key}" aria-describedby="${headers}" aria-label="${labels[key]}" value="${escape(raw)}">`;
  }

  function entry(row, headers, rowHeading) {
    const task = row.private ? '非公開タスク' : row.taskId == null ? '<strong>未設定</strong>' : (() => {
      const found = hub.state.rows.find(task => task.id === row.taskId);
      if (!found || !hub.canViewIssue(found.id)) return '非公開タスク';
      return options.taskOnly ? escape(found.subject) + ` <small>${escape(found.d)}</small>` :
        `<button type="button" class="budget-text-button" data-exec-task="${found.id}">${escape(found.subject)}</button> <small>${escape(found.d)}</small>`;
    })();
    const id = escape(row.id);
    const name = row.name || row.id;
    const describedBy = rowHeading + ' ' + headers;
    const month = row.pm || '月未定';
    const box = selecting && canBundle(row) ? `<input type="checkbox" data-exec-select aria-describedby="${headers}" aria-label="${escape(name + ' / ' + month)}を選択" ${selected.has(row.id) ? 'checked' : ''}>` : '';
    const current = options.mode === 'live';
    let action = row.confirmed ? '確定' : row.aa != null ? '未確定（下書き済）' : '';
    if (!selecting && canBundle(row) && unset(row)) action = '<button type="button" class="hbtn" data-exec-create>タスク作成</button>';
    if (!row.confirmed && row.taskId != null && !row.private) action +=
      ` <button type="button" class="hbtn" data-exec-complete="${row.taskId}" ${current && !options.readOnly && hub.canEditIssue(row.taskId) ? '' : 'disabled'}>タスク完了で確定</button>`;
    if (row.confirmed && row.am && row.am <= model.closedUntil && !row.adjustment && !row.private) action +=
      ` <button type="button" class="hbtn" data-exec-correct ${current && permitted(row) ? '' : 'disabled'}>赤黒訂正</button>`;
    return `<tr data-exec-id="${id}" class="budget-line${row.adjustment === 'red' ? ' budget-exec-red' : ''}"><th scope="row" headers="${headers}" id="${rowHeading}">${box}${escape(name)}<small>${escape(month)}</small></th>
      <td>${field(row,'name', describedBy)}</td><td>${field(row,'vendor', describedBy)}</td><td>${task}</td><td>${field(row,'pm', describedBy)}</td>
      <td>${field(row,'pa', describedBy)}</td><td>${field(row,'am', describedBy)}</td><td>${field(row,'aa', describedBy)}</td><td>${field(row,'memo', describedBy)}</td><td>${action}</td></tr>`;
  }

  function renderTools() {
    const previous = tools.querySelector('[data-exec-bundle]');
    if (previous && selected.size) taskFields = Object.fromEntries(new FormData(previous));
    const filters = [['all','すべて'],['unset','タスク未設定 (' + data.executions.filter(unset).length + ')'],['open','未確定のみ'],['undated','月未定']];
    const lines = options.taskScoped || options.readOnly ? [] : data.lines.filter(line => !line.private && model.canEdit(line.card.dept));
    const lineChoice = tools.querySelector('[name="newLine"]')?.value;
    const current = options.mode === 'live';
    const lineOptions = lines.map(line => `<option value="${escape(line.id)}"${line.id === lineChoice ? ' selected' : ''}>${escape(line.id + ' ' + line.name)}</option>`).join('');
    const add = lines.length ? `<label>予算明細 <select name="newLine">${lineOptions}</select></label>
      <button type="button" class="hbtn" data-exec-add>執行を追加</button>
      <button type="button" class="hbtn" data-exec-import>Excel / CSV一括登録</button>` : '';
    const people = hub.state.people.map(person => `<option ${person.name === (taskFields.who || hub.who()) ? 'selected' : ''}>${escape(person.name)}</option>`).join('');
    const bundle = selecting && selected.size ? `<form class="budget-exec-controls" data-exec-bundle>
      <strong>${selected.size}件選択中</strong>
      <label>新規タスク名 <input name="name" value="${escape(taskFields.name)}" required></label>
      <label>担当者 <select name="who">${people}</select></label>
      <label>期日 <input name="due" type="date" value="${escape(taskFields.due)}" required></label>
      <button type="submit" class="hbtn">1つの執行タスクにまとめる</button></form>` : '';
    const start = !selecting && data.executions.some(row => matches(row) && canBundle(row))
      ? '<button type="button" class="hbtn" data-exec-start>執行タスクにまとめる</button>' : '';
    const cancel = selecting ? '<button type="button" class="hbtn" data-exec-clear>選択を終了</button>' : '';
    tools.innerHTML = `<div class="budget-exec-controls"><div class="ng-seg" role="group" aria-label="執行の絞り込み">${filters.map(([value,name]) =>
      `<button type="button" data-exec-filter="${value}" aria-pressed="${value === quick}" class="${value === quick ? 'on' : ''}">${name}</button>`).join('')}</div>${start}${cancel}${add}</div>
      ${bundle}${!current && lines.length ? '<p>タスク作成・検収は本登録で実行</p>' : ''}
      <p class="budget-exec-status" data-exec-status role="status">${escape(lastResult)}</p>`;
  }

  function heading(id, label, parent = '') {
    return `<tr class="budget-group${parent ? ' budget-exec-line-heading' : ''}"><th id="${id}" scope="row"${parent ? ` headers="${parent}"` : ''}>${label}</th><td colspan="9"></td></tr>`;
  }

  function render(report, axis, config) {
    options = config;
    data = report;
    syncScope(config, axis);
    const visible = report.executions.filter(matches);
    selected = new Set(visible.filter(row => selected.has(row.id) && canBundle(row)).map(row => row.id));
    renderTools();
    const first = '選択 / 執行明細';
    const amountHeading = name => name + '（表示 ' + config.unit + ' / 入力 万円）';
    const columns = [first, labels.name, labels.vendor, '執行タスク（期日）', labels.pm, amountHeading('予定額'),
      labels.am, amountHeading('執行額'), labels.memo, '操作'];
    const bodies = report[axis].map((group, index) => {
      const rows = group.executions.filter(matches);
      if (!rows.length) return '';
      const label = axis === 'cards' ? cardTitle(group) : [axis === 'items' && group.id, group.name].filter(Boolean).join(' ');
      const planned = sum(rows, row => row.excluded ? undefined : row.pa);
      const execution = sum(rows, row => row.excluded ? undefined : row.aa);
      const forecast = sum(rows, row => row.excluded ? undefined : row.amount);
      const groupId = headingPrefix + '-' + index;
      const title = axis === 'cards' && group.id !== report.cardId ? link('cards',group.id,label) : escape(label);
      let cardIndex = 0;
      const lines = Map.groupBy(rows, lineFor);
      const cards = Map.groupBy(lines, ([line]) => line.card);
      const children = Array.from(cards, ([card, cardLines]) => {
        const cardId = axis === 'cards' ? groupId : groupId + '-card-' + cardIndex++;
        const cardHeading = axis === 'cards' ? '' :
          heading(cardId, card.id === report.cardId ? escape(cardTitle(card)) : link('cards',card.id,cardTitle(card)));
        const lineRows = cardLines.map(([line, entries], index) => {
          const lineId = cardId + '-line-' + index;
          const item = line.item && !line.private && axis !== 'items' ? ' / ' + line.item.id : '';
          return heading(lineId, escape(line.id + ' ' + line.name + item), cardId) +
            entries.map((row, index) => entry(row, cardId + ' ' + lineId, lineId + '-execution-' + index)).join('');
        }).join('');
        return cardHeading + lineRows;
      }).join('');
      return `<tbody><tr class="budget-group"><th scope="row" id="${groupId}">${title}</th><td colspan="9" class="budget-exec-group">
        ${rows.length}件 ｜ 予定計 ${format(planned)} ｜ 執行計 ${format(execution)} ｜ 着地見込 ${format(forecast)}（${options.unit}）</td></tr>${children}</tbody>`;
    }).join('');
    return `<thead><tr>${columns.map(label => `<th scope="col">${label}</th>`).join('')}</tr></thead>${bodies}
      <tfoot><tr><th scope="row">表示件数</th><td colspan="9" class="budget-exec-group">${visible.length}件
      ${config.mode==='trial'?' · 試算モード（本登録へ影響なし・タスク作成と検収は本登録で実行）':''}</td></tr></tfoot>`;
  }

  function status(text) {
    lastResult = text;
    tools.querySelector('[data-exec-status]').textContent = text;
  }

  function openImport(button) {
    opener = button;
    dialog.querySelector('h2').textContent = 'Excel / CSV一括登録';
    const content = dialog.querySelector('[data-budget-detail]');
    content.innerHTML = `<form class="budget-exec-import">
      <p>予算明細ID, 執行明細名, 取引先, 予定年月(YYYY-MM), 予定額(万円・税抜), メモ</p>
      <label>CSVまたはExcelから貼り付け<textarea name="text" rows="7" required></textarea></label>
      <button type="submit" class="hbtn">一括登録</button><pre data-exec-import-result role="status"></pre></form>`;
    const form = content.querySelector('form');
    form.addEventListener('submit', event => {
      event.preventDefault();
      const result = content.querySelector('[data-exec-import-result]');
      try {
        const lineIds=options.scoped?new Set(data.lines.map(line=>line.id)):undefined;
        const summary = store.importRows(form.elements.text.value, options.mode, lineIds);
        result.textContent = [summary.count + '件を登録、' + summary.errors.length + '件の入力エラー', ...summary.errors].join('\n');
        if (summary.count) form.elements.text.value = '';
      } catch (error) { result.textContent = error.message; }
    });
    dialog.showModal();
  }

  function openCorrection(button) {
    const id = button.closest('[data-exec-id]').dataset.execId;
    opener = button;
    dialog.querySelector('h2').textContent = '赤黒訂正';
    const content = dialog.querySelector('[data-budget-detail]');
    content.innerHTML = `<form class="budget-exec-import">
      <label>訂正理由<textarea name="reason" rows="3" required></textarea></label>
      <button type="submit" class="hbtn">赤黒ペアを起票</button><p role="status"></p></form>`;
    const form = content.querySelector('form');
    form.onsubmit = event => {
      event.preventDefault();
      try {
        store.correct(id, form.elements.reason.value, options.mode);
        status('未締め月に赤黒ペアを起票しました');
        dialog.close();
      } catch (error) { form.querySelector('[role="status"]').textContent = error.message; }
    };
    dialog.showModal();
  }

  function captureFocus() {
    const control = document.activeElement;
    const id = control?.closest('[data-exec-id]')?.dataset.execId;
    if (id && table.contains(control) && (control.dataset.execField || control.hasAttribute('data-exec-select'))) {
      inputFocus = { id, field:control.dataset.execField, box:control.hasAttribute('data-exec-select') };
    } else if (tools.contains(control)) {
      const selector = ['[data-exec-start]', '[data-exec-clear]', '[data-exec-filter]']
        .find(candidate => control.matches(candidate));
      inputFocus = selector ? { tool:selector, filter:control.dataset.execFilter } : null;
    } else inputFocus = null;
  }

  function focusTool(selector) {
    (tools.querySelector(selector) || tools.querySelector('[data-exec-filter][aria-pressed="true"]'))
      ?.focus({ preventScroll:true });
  }

  function restoreFocus() {
    if (!inputFocus) return;
    const { id, field, box, tool, filter } = inputFocus;
    if (tool) {
      const selector = filter ? '[data-exec-filter="' + CSS.escape(filter) + '"]' : tool;
      focusTool(selector);
      inputFocus = null;
      return;
    }
    const row = table.querySelector('[data-exec-id="' + CSS.escape(id) + '"]');
    row?.querySelector(box ? '[data-exec-select]' : '[data-exec-field="' + field + '"]')?.focus({ preventScroll:true });
    inputFocus = null;
  }

  function clearSelection() {
    selecting = false;
    selected.clear();
    taskFields = {};
  }

  function syncScope(config, axis) {
    const nextScope = JSON.stringify([hub.who(), config.mode, config.department, config.category]);
    if (scope !== nextScope) {
      quick = 'all';
      lastResult = '';
    }
    if (scope !== nextScope || selectionAxis !== axis) clearSelection();
    scope = nextScope;
    selectionAxis = axis;
  }

  function reset(config, axis) {
    syncScope(config, axis);
    clearSelection();
    lastResult = '';
  }

  root.addEventListener('change', event => {
    const input = event.target;
    const id = input.closest('[data-exec-id]')?.dataset.execId;
    if (!id || !options) return;
    const field = input.dataset.execField;
    const box = input.hasAttribute('data-exec-select');
    if (!box && !field) return;
    if (box) {
      if (input.checked) selected.add(id);
      else selected.delete(id);
      renderTools();
      return;
    }
    try {
      status('');
      store.change(id, field, input.value, options.mode);
    } catch (error) {
      status(error.message);
      refresh();
    }
  });

  root.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || !options || tools.hidden) return;
    const { execFilter, execTask } = button.dataset;
    if (execFilter) {
      quick = execFilter;
      refresh(true);
      tools.querySelector('[data-exec-filter="' + execFilter + '"]').focus();
    }
    try {
      if (button.hasAttribute('data-exec-add')) {
        quick = 'all';
        store.add(tools.querySelector('[name="newLine"]').value, options.mode);
        status('執行を追加しました');
      }
      if (button.hasAttribute('data-exec-import')) openImport(button);
      if (button.hasAttribute('data-exec-correct')) openCorrection(button);
      if (button.dataset.execComplete) hub.completeIssueExecution(Number(button.dataset.execComplete));
      if (button.hasAttribute('data-exec-create')) {
        const id = button.closest('[data-exec-id]').dataset.execId;
        const issue = store.bundle([id], {}, options.mode);
        status('タスク #' + issue + ' を作成しました');
      }
      if (button.hasAttribute('data-exec-start')) {
        selecting = true;
        refresh();
        table.querySelector('[data-exec-select]')?.focus();
      }
      if (button.hasAttribute('data-exec-clear')) {
        clearSelection();
        refresh();
        focusTool('[data-exec-start]');
      }
      if (!options.taskOnly && execTask && hub.canViewIssue(Number(execTask))) {
        if (options.openTask) options.openTask(Number(execTask));
        else hub.openIssue(Number(execTask), { tab:'budget' });
      }
    } catch (error) { status(error.message); }
  });

  tools.addEventListener('submit', event => {
    event.preventDefault();
    try {
      const issue = store.bundle(selected, Object.fromEntries(new FormData(event.target)), options.mode);
      clearSelection();
      refresh();
      status('タスク #' + issue + ' を作成しました');
      focusTool('[data-exec-start]');
    } catch (error) { status(error.message); }
  });
  dialog.addEventListener('close', () => {
    if (opener?.isConnected) opener.focus();
    opener = null;
  });

  return { render, captureFocus, restoreFocus, reset };
}
