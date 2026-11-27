function issueTodoMarkup(issue, readOnly, isNew) {
  if (isNew) return '<p class="im-empty">チケットを作成するとTODOを追加できます。</p>';
  if (isSnap(world)) return '<p class="im-empty">この保存にはTODOが記録されていません。</p>';
  const tasks = Hub.issueTodos.rows(issue.id);
  const owner = !readOnly && issue.who === Hub.who();
  const options = (values, current) => values.map(value =>
    `<option value="${escHtml(value)}" ${current === value ? 'selected' : ''}>${escHtml(value || '未割当')}</option>`).join('');
  return `<div class="im-todo-scroll"><table class="im-todo-table">
    <thead><tr><th scope="col">期日</th><th scope="col">担当</th><th scope="col">ステータス</th><th scope="col">メモ</th>${owner ? '<th scope="col">操作</th>' : ''}</tr></thead>
    <tbody>${tasks.map((task,index) => {
      const editable = !readOnly && (owner || task.who === Hub.who());
      const n=index+1;
      return `<tr data-todo-row="${escHtml(task.id)}">
        <td>${editable ? `<input type="date" aria-label="TODO ${n}の期日" data-todo-field="d" value="${escHtml(task.d)}">` : escHtml(task.d || '—')}</td>
        <td>${editable ? `<select aria-label="TODO ${n}の担当" data-todo-field="who">${options(['',...Object.keys(people)],task.who)}</select>` : escHtml(task.who || '未割当')}</td>
        <td>${editable ? `<select aria-label="TODO ${n}のステータス" data-todo-field="status">${options(Hub.issueTodos.statuses,task.status)}</select>` : escHtml(task.status)}</td>
        <td>${editable ? `<input type="text" aria-label="TODO ${n}のメモ" data-todo-field="memo" value="${escHtml(task.memo)}">` : escHtml(task.memo || '')}</td>
        ${owner ? `<td><button type="button" class="btn sm ghost" data-todo-action="remove" aria-label="TODO ${n}を削除">削除</button></td>` : ''}
      </tr>`;
    }).join('')}</tbody>
  </table></div>
  ${!tasks.length ? '<p class="im-empty">TODOはありません。</p>' : ''}
  ${owner ? '<button type="button" class="btn sm" data-todo-action="add">＋ TODOを追加</button>' : ''}`;
}

function commitIssueTodoField(field) {
  const row = field.closest('[data-todo-row]'), key = field.dataset.todoField;
  const task = Hub.issueTodos.rows(modalId).find(item => item.id === row.dataset.todoRow);
  if (!task || field.value === task[key]) return;
  if (!Hub.issueTodos.change(modalId,task.id,{[key]:field.value})) field.value = task[key];
  else if (key === 'who' && byId[modalId]?.who !== Hub.who()) renderIssue();
}

mdl.addEventListener('change', event => {
  if (event.target.matches('[data-todo-field]')) commitIssueTodoField(event.target);
});
mdl.addEventListener('keydown', event => {
  if (event.isComposing || event.keyCode === 229) return;
  if (event.key === 'Enter' && event.target.matches('[data-todo-field="memo"]')) {
    event.preventDefault();
    commitIssueTodoField(event.target);
  }
});
mdl.addEventListener('click', event => {
  const button = event.target.closest('[data-todo-action]');
  if (!button) return;
  const operation = button.dataset.todoAction;
  if (!Hub.issueTodos.change(modalId,button.closest('[data-todo-row]')?.dataset.todoRow,{},operation)) return;
  renderIssue();
  if (operation === 'add') [...mdl.querySelectorAll('[data-todo-field="d"]')].at(-1)?.focus();
});
