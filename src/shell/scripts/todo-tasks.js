const TODO_STATES = ['新規', '進行中', '承認待ち', '差し戻し', '完了'];
const todoIsClosed = status => status === TODO_STATES.at(-1);

function seedTodoTasks(state) {
  if (state.todoTasksVersion) return;
  const id = 8010;
  const staff = state.people.slice(0, 10);
  if (!state.rows.some(row => +row.id === id)) {
    const p = state.settings.indirectProject;
    state.rows.push({id, p, v:null, parent:null, subject:'年末調整書類の提出', who:'佐藤 花子', requester:'佐藤 花子',
      status:'進行中', s:'2026-11-16', d:'2026-11-30', done:0, est:null, priority:'通常',
      tracker:'検討・問合せ', category:'庁舎全体・共通', desc:'職員ごとに提出状況を記録します。',
      created_on:'2026-11-16T00:00:00Z', status_updated_on:'2026-11-16T00:00:00Z'});
    (state.issueTodos ??= {})[id] = staff.map((person,i) => ({
      id:'sample-'+i, who:person.name, d:i<3?'2026-11-24':'2026-11-30',
      status:i%3===0?'完了':i%3===1?'進行中':'新規', memo:i===0?'提出済み':i===1?'添付書類を確認中':''
    }));
  }
  state.todoTasksVersion = 1;
}

function createIssueTodoStore({state, canView, canEdit=canView, toast, save, checkpoint, notify}) {
  const rows = id => canView(id) ? state().issueTodos?.[id] || [] : [];
  const hasOpen = id => rows(id).some(task => !todoIsClosed(task.status));
  const matches = (issue, names) => [issue.who || '', ...rows(issue.id).map(task => task.who).filter(Boolean)].some(name => names.includes(name));
  function change(id, taskId, patch, operation = 'edit') {
    const s = state(), issue = s.rows.find(row => +row.id === +id), list = rows(id);
    const current = list.find(task => task.id === taskId), owner = issue?.who === s.actor;
    if (!issue || !canEdit(id) || !(owner || (operation === 'edit' && current?.who === s.actor))) {
      toast('このTODOを変更する権限がありません'); return false;
    }
    if (operation !== 'add' && !current) return false;
    const next = operation === 'add'
      ? {id:crypto.randomUUID(), d:issue.d || '', who:'', status:TODO_STATES[0], memo:''}
      : {...current};
    if (operation === 'edit') {
      for (const key of ['d','who','status','memo']) if (Object.hasOwn(patch,key)) next[key] = String(patch[key] ?? '');
      if (next.who && !s.people.some(person => person.name === next.who) || !TODO_STATES.includes(next.status)) {
        toast('担当者またはステータスを確認してください'); return false;
      }
      if (next.d && (!/^\d{4}-\d{2}-\d{2}$/.test(next.d) || !Number.isFinite(Date.parse(next.d)) || new Date(next.d).toISOString().slice(0,10) !== next.d)) {
        toast('期日を確認してください'); return false;
      }
      if (JSON.stringify(next) === JSON.stringify(current)) return true;
    }
    if (operation !== 'remove' && todoIsClosed(issue.status) && !todoIsClosed(next.status)) {
      toast('完了済みのタスクは、親を再開してから未完了のTODOを追加・変更できます'); return false;
    }
    const updated = operation === 'add' ? [...list,next] : operation === 'remove' ? list.filter(task => task !== current) : list.map(task => task === current ? next : task);
    const previous = s.issueTodos;
    s.issueTodos = {...previous, [id]:updated};
    if (save() === false) {
      s.issueTodos = previous;
      toast('TODOを保存できませんでした'); return false;
    }
    s.issueTodos = previous;
    checkpoint('TODOを更新');
    s.issueTodos = {...previous, [id]:updated};
    notify('issue-todos');
    return true;
  }
  return {rows, matches, hasOpen, change, statuses:TODO_STATES};
}
