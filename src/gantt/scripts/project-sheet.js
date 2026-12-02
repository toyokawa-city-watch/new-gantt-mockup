let mgProjectActivation;
const mgScopeTabs = [['tasks','タスク'],['activity','活動'],['budget','予算'],['users','ユーザー']];
const mgSheetHours = hours => new Intl.NumberFormat('ja-JP',{maximumFractionDigits:2}).format(hours)+'時間';

function mgScopeTabMarkup(contents,active){
  const tabs=mgScopeTabs.filter(([key])=>Object.hasOwn(contents,key));
  return `<nav class="mg-sheet-tabs seg" aria-label="単票の表示">
    ${tabs.map(([key,label])=>`<button type="button" data-scope-tab="${key}" aria-pressed="${key===active}" class="${key===active?'on':''}">${label}</button>`).join('')}
    </nav>${tabs.map(([key,label])=>`<section data-scope-panel="${key}" aria-label="${key==='tasks'?'配下のガント':label}" ${key===active?'':'hidden'}>${contents[key]}</section>`).join('')}`;
}

function mgBindScopeTabs(root,onPick){
  const tabs=[...root.querySelectorAll('[data-scope-tab]')];
  const panels=[...root.querySelectorAll('[data-scope-panel]')];
  const select=key=>{
    for(const tab of tabs){
      const active=tab.dataset.scopeTab===key;
      tab.setAttribute('aria-pressed',String(active));
      tab.classList.toggle('on',active);
    }
    for(const panel of panels)panel.hidden=panel.dataset.scopePanel!==key;
    syncSegThumbG(root.querySelector('.mg-sheet-tabs'));
    onPick(key);
  };
  for(const tab of tabs)tab.onclick=()=>select(tab.dataset.scopeTab);
  syncSegThumbG(root.querySelector('.mg-sheet-tabs'));
}

function mgScopeRowLink(event,activate){
  const row=event.target.closest('[data-schedule-issue],[data-schedule-unit]');
  if(!row||event.ctrlKey||event.metaKey||event.shiftKey||window.getSelection()?.type==='Range')return;
  const link=row.querySelector('[data-gantt-issue],[data-gantt-version]');
  if(link)activate(link);
}

function mgScopeActivity(entries){
  const total=entries.reduce((sum,entry)=>sum+entry.hours,0);
  return `<p>活動実績 <strong>${mgSheetHours(total)}</strong></p>${entries.length?`
    <div class="mg-summary-scroll"><table class="mg-diff">
    <thead><tr><th>日付</th><th>記録者</th><th>分類</th><th>活動</th><th>実績</th></tr></thead>
    <tbody>${entries.map(entry=>`<tr><td>${escHtml(entry.date)}</td><td>${escHtml(entry.person)}</td>
      <td>${escHtml(entry.category||'—')}</td><td>${entry.issueId?`<button type="button" class="sheet-link" data-scope-task="${entry.issueId}">${escHtml(entry.title||'#'+entry.issueId)} ↘</button>`:
        escHtml(entry.title||'定常活動')}</td><td class="num">${mgSheetHours(entry.hours)}</td></tr>`).join('')}
    </tbody></table></div>`:'<p class="mg-empty">活動実績はありません</p>'}`;
}

function mgScopeBudget(payment){
  return payment?`<dl class="mg-sheet-metrics">
    <div><dt>確定実績</dt><dd>${escHtml(payment.actual)}</dd></div>
    <div><dt>着地見込</dt><dd>${escHtml(payment.forecast)}</dd></div></dl>`:
    '<p class="mg-empty">この保存には執行の記録がありません</p>';
}

function mgMemberTable(records,scope,writable){
  const count=new Map(), hours=new Map();
  for(const task of scope.tasks)count.set(task.who,(count.get(task.who)??0)+1);
  for(const entry of scope.activity)hours.set(entry.person,(hours.get(entry.person)??0)+entry.hours);
  const roleOptions=role=>Object.entries(PROJECT_MEMBER_ROLES).map(([value,label])=>
    `<option value="${value}" ${value===role?'selected':''}>${label}</option>`).join('');
  return `${writable?`<div class="mg-member-actions">
    <button type="button" class="btn" data-member-add="group">＋ グループから追加</button>
    <button type="button" class="btn" data-member-add="user">＋ ユーザー追加</button>
    </div><div data-member-editor></div>`:''}
    <div class="mg-summary-scroll"><table class="mg-diff mg-member-table">
    <thead><tr><th>氏名・取引先</th><th>所属グループ</th><th>種別</th><th>ロール</th><th>担当タスク数</th><th>活動実績</th><th>役割メモ</th>${writable?'<th>操作</th>':''}</tr></thead>
    <tbody>${records.map((member,index)=>{
      const employee=member.type==='employee', edit=writable&&employee;
      const name=escHtml(member.name);
      return `<tr data-member-index="${index}"><th scope="row">${name}</th>
        <td>${employee?escHtml(Hub.groupsFor(member.name).join(' ／ ')||'—'):'—'}</td><td>${employee?'社員':'外注先リソース'}</td>
        <td>${edit?`<select data-member-role aria-label="${name}のロール">${roleOptions(member.role)}</select>`:
          employee?PROJECT_MEMBER_ROLES[member.role]??'—':'参照のみ'}</td>
        <td class="num">${employee?count.get(member.name)??0:'—'}</td>
        <td class="num">${employee?mgSheetHours(hours.get(member.name)??0):'—'}</td>
        <td>${edit?`<input data-member-memo maxlength="300" aria-label="${name}の役割メモ" value="${escHtml(member.memo)}">`:escHtml(member.memo||'—')}</td>
        ${writable?`<td>${edit?`<button type="button" class="btn sm" data-member-save aria-label="${name}のロールと役割メモを保存">保存</button>
          <button type="button" class="btn sm" data-member-remove aria-label="${name}を外す">外す</button>`:''}</td>`:''}</tr>`;
    }).join('')}</tbody></table></div>`;
}

function mgProjectMemberEditor(root,projectId,type,records){
  const editor=root.querySelector('[data-member-editor]');
  const choices=Hub.projectMembers.choices(projectId);
  const current=new Set(records.filter(member=>member.type==='employee').map(member=>member.name));
  const values=type==='group'?choices.groups:choices.people.filter(person=>!current.has(person));
  const label=type==='group'?'所属グループ':'追加するユーザー';
  editor.innerHTML=`<div class="mg-member-actions">
    <label>${label} <select data-member-choice aria-label="${label}"><option value="">選択してください</option>
    ${values.map(value=>`<option value="${escHtml(value)}">${escHtml(value)}</option>`).join('')}</select></label>
    <button type="button" class="btn solid" data-member-confirm="${type}">追加</button>
    <button type="button" class="btn" data-member-cancel>キャンセル</button></div>`;
  editor.querySelector('select').focus();
}

function mgOpenProjectSheet(projectId,{back,tab='tasks',expanded=new Set()}={}){
  const project=Hub.state.projects.find(item=>item.id===projectId);
  if(!project||!Hub.canViewProject(projectId))return false;
  const openedActor=Hub.who(), openedWorld=world;
  const scope=world==='live'?Hub.sheetScope(projectId):null;
  const catalog=versions.filter(unit=>unit.p===projectId);
  const tasks=rows.filter(row=>row.p===projectId&&mgPermitted(row));
  const metrics=portalTaskMetrics(tasks,TODAY);
  const folder=Hub.state.projects.find(item=>item.id===project.parent);
  const records=Hub.projectMembers.read(projectId);
  const writable=world==='live'&&Hub.isProjectManager(projectId);
  const contents={
    tasks:`${!isSnap(world)&&Hub.canEditProject(projectId)?'<button type="button" class="btn sm" data-project-new-task>＋ タスク追加</button>':''}
      <div data-project-gantt></div>`,
    activity:scope?mgScopeActivity(scope.activity):'<p class="mg-empty">この保存には活動の記録がありません</p>',
    budget:mgScopeBudget(scope?.payment),
    users:mgMemberTable(records,scope??{tasks,activity:[]},writable),
  };
  const reopen=()=>mgOpenProjectSheet(projectId,{back,tab,expanded});
  mgDialog(project.name,`<div data-project-sheet>
    <dl class="mg-sheet-metrics"><div><dt>フォルダ</dt><dd>${escHtml(folder?.name||'—')}</dd></div>
    <div><dt>未完了 / 期日超過</dt><dd>${metrics.unfinished} / ${metrics.late}</dd></div>
    <div><dt>参加メンバー</dt><dd>${records.length}名</dd></div>
    <div><dt>確定実績 / 着地見込</dt><dd>${escHtml(scope?.payment.actual??'—')} / ${escHtml(scope?.payment.forecast??'—')}</dd></div></dl>
    ${mgScopeTabMarkup(contents,tab)}</div>`,null,null,{versionSheet:true,kind:'プロジェクト',icon:'▦',back,reopen});
  const root=mgDialogEl.querySelector('[data-project-sheet]');
  const gantt=root.querySelector('[data-project-gantt]');
  const draw=()=>{gantt.innerHTML=mgVersionSchedule({id:null},catalog,tasks,expanded,false);};
  draw();
  mgBindScopeTabs(root,key=>{tab=key;});
  mgProjectActivation=node=>{
    if(!root.isConnected||Hub.who()!==openedActor||world!==openedWorld)return;
    if(node.dataset.ganttVersion!=null)return mgOpenVersionSummary(Number(node.dataset.ganttVersion),{back:reopen});
    return openIssue(Number(node.dataset.ganttIssue),'todo',undefined,reopen);
  };
  const save=mutation=>{
    const result=Hub.projectMembers.change(projectId,mutation,records);
    if(result!==true)return mgDialogError(result);
    if(!reopen())mgDialogEl.close();
    else mgDialogEl.querySelector('[data-scope-tab="users"]').focus();
  };
  root.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(Hub.who()!==openedActor||world!==openedWorld)return;
    if(!button)return mgScopeRowLink(event,mgProjectActivation);
    const {scopeTask,summaryExpand,memberAdd,memberConfirm}=button.dataset;
    if(scopeTask!=null)return openIssue(Number(scopeTask),'todo',undefined,reopen);
    if(summaryExpand!=null){
      const id=Number(summaryExpand);
      expanded.has(id)?expanded.delete(id):expanded.add(id);
      draw();
      gantt.querySelector(`[data-summary-expand="${id}"]`)?.focus();
      return;
    }
    if(button.hasAttribute('data-project-new-task')){
      if(mgOpenNewIssue({fields:{p:projectId},contextLabel:project.name,back:reopen}))mgDialogEl.close();
      return;
    }
    if(!writable)return;
    if(memberAdd)return mgProjectMemberEditor(root,projectId,memberAdd,records);
    if(button.hasAttribute('data-member-cancel'))return root.querySelector('[data-member-editor]').replaceChildren();
    if(memberConfirm){
      const value=root.querySelector('[data-member-choice]').value;
      return save(memberConfirm==='group'?{type:'group',group:value}:{type:'user',name:value});
    }
    const row=button.closest('[data-member-index]');
    if(!row)return;
    const {name}=records[Number(row.dataset.memberIndex)];
    if(button.hasAttribute('data-member-remove'))return save({type:'remove',name});
    if(button.hasAttribute('data-member-save'))return save({type:'update',name,
      role:row.querySelector('[data-member-role]').value,memo:row.querySelector('[data-member-memo]').value});
  });
  return true;
}
