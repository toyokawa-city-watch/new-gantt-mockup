let mgProjectActivation, mgReservationActivation;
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

function mgSubscribeSheet(root,draw) {
  const unsubscribe=Hub.subscribe(()=>{
    if(!root.isConnected)unsubscribe();
    else if(mgDialogEl.open)draw();
  });
}

function mgRefreshScopeMetrics(root,scope) {
  if(!scope)return;
  const metrics=portalTaskMetrics(scope.tasks,Hub.state.today);
  root.querySelector('[data-scope-task-metrics]').textContent=metrics.unfinished+' / '+metrics.late;
  root.querySelector('[data-scope-payment]').textContent=scope.payment.actual+' / '+scope.payment.forecast;
}

function mgMountScopeBudget(root,projectId,versionId,reopen,budgetState){
  const target=root.querySelector('[data-scope-reservations]');
  if(!target)return;
  mountBudgetSlice(target,Hub,{
    views:['overview','monthly','execution'],axes:versionId==null,view:budgetState.view,axis:budgetState.axis,
    onView:view=>{budgetState.view=view;},onAxis:axis=>{budgetState.axis=axis;},
    taskIds:()=>new Set(Hub.sheetScope(projectId,versionId)?.tasks.map(task=>task.id)),
    readOnly:()=>!Hub.canEditProject(projectId),
    openRecord:(type,id)=>mgOpenReservationRecord(type,id,{back:reopen}),
    openTask:id=>{
      if(!Hub.canViewIssue(id))return;
      mgDialogEl.close();
      openIssue(id,'budget',undefined,reopen);
    },
  });
}

function mgOpenReservationRecord(type,id,{back,tab='budget',view='overview'}={}){
  if(!['cards','items'].includes(type))return false;
  const typeKey=type==='cards'?'cardId':'itemId';
  const model=Hub.reservationBudget;
  const scope={[typeKey]:id};
  const report=model.report({year:model.year,...scope});
  const record=report[type].find(row=>row.id===id);
  if(!record)return false;
  const card=type==='cards';
  const title=card?[record.acct,record.sub].filter(Boolean).join(' / '):record.name;
  const composition=[['A','厳密'],['B','定例'],['C','定常束ね']].map(([mode,label])=>
    label+' '+report.lines.filter(line=>line.mode===mode).length+'件').join(' / ');
  const fields=card ? [['部署',record.dept],['科目・補助科目',title],['予算明細',composition]] :
    [['恒久ID',record.permanentId??record.id],['期間',record.period],['決裁ID',record.apprId],
      ['当年度決裁枠',budgetReservations.format(record.apprAmount,'円')+' 円'],
      ['複数年度総枠',budgetReservations.format(record.multiYearTotal,'円')+' 円']];
  const reopen=()=>mgOpenReservationRecord(type,id,{back,tab,view});
  const openTask=id=>{
    if(!Hub.canViewIssue(id))return;
    mgDialogEl.close();
    openIssue(id,undefined,undefined,reopen);
  };
  const contents={
    tasks:'<div data-reservation-gantt></div>',
    budget:'<div data-scope-reservations></div>',
  };
  mgDialog(id+' '+title,`<div data-reservation-sheet><dl class="mg-sheet-metrics">${fields.map(([label,value])=>
    `<div><dt>${label}</dt><dd>${escHtml(value||'—')}</dd></div>`).join('')}</dl>
    ${mgScopeTabMarkup(contents,tab)}</div>`,null,null,
    {versionSheet:true,plain:true,kind:card?'予算カード':'件名',icon:card?'▣':'▤',back,reopen});
  const root=mgDialogEl.querySelector('[data-reservation-sheet]');
  const gantt=root.querySelector('[data-reservation-gantt]');
  const draw=()=>{
    const current=model.report({year:model.year,...scope});
    const ids=new Set(current.executions.filter(row=>!row.private && row.taskId!=null).map(row=>Number(row.taskId)));
    const tasks=Hub.state.rows.filter(row=>ids.has(Number(row.id)) && Hub.canViewIssue(row.id))
      .map(row=>({...row,s:row.s||row.d}));
    gantt.innerHTML=mgVersionSchedule({id:null},[],tasks,new Set(),false,record.year);
  };
  draw();
  mgBindScopeTabs(root,key=>{tab=key;if(tab==='tasks')draw();});
  mgSubscribeSheet(root,()=>{if(tab==='tasks')draw();});
  mgReservationActivation=node=>{if(root.isConnected)openTask(Number(node.dataset.ganttIssue));};
  root.addEventListener('click',event=>{if(!event.target.closest('button'))mgScopeRowLink(event,mgReservationActivation);});
  mountBudgetSlice(root.querySelector('[data-scope-reservations]'),Hub,{
    ...scope,views:['overview','monthly','execution','obic'],view,axis:card?'cards':'items',
    readOnly:()=>!model.canEdit(record.dept),onView:key=>{view=key;},
    openRecord:(type,id)=>mgOpenReservationRecord(type,id,{back:reopen}),openTask,
  });
  return true;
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

function mgOpenProjectSheet(projectId,{back,tab='tasks',expanded=new Set(),budgetState={}}={}){
  const project=Hub.state.projects.find(item=>item.id===projectId);
  if(!project||!Hub.canViewProject(projectId))return false;
  const openedActor=Hub.who(), openedWorld=world;
  const scope=world==='live'?Hub.sheetScope(projectId):null;
  const catalog=versions.filter(unit=>unit.p===projectId);
  const tasks=rows.filter(row=>row.p===projectId&&mgPermitted(row));
  const metrics=portalTaskMetrics(tasks,TODAY);
  const folder=Hub.state.projects.find(item=>item.id===project.parent);
  const records=Hub.projectMembers.read(projectId);
  const vendorRows=names=>(names??[]).map(name=>({name,type:'vendor'}));
  const writable=world==='live'&&Hub.isProjectManager(projectId);
  const contents={
    tasks:`${!isSnap(world)&&Hub.canEditProject(projectId)?'<button type="button" class="btn sm" data-project-new-task>＋ タスク追加</button>':''}
      <div data-project-gantt></div>`,
    activity:scope?mgScopeActivity(scope.activity):'<p class="mg-empty">この保存には活動の記録がありません</p>',
    budget:scope?'<div data-scope-reservations></div>':mgScopeBudget(null),
    users:mgMemberTable([...records,...vendorRows(scope?.vendors)],scope??{tasks,activity:[]},writable),
  };
  const reopen=()=>mgOpenProjectSheet(projectId,{back,tab,expanded,budgetState});
  mgDialog(project.name,`<div data-project-sheet>
    <dl class="mg-sheet-metrics"><div><dt>フォルダ</dt><dd>${escHtml(folder?.name||'—')}</dd></div>
    <div><dt>未完了 / 期日超過</dt><dd data-scope-task-metrics>${metrics.unfinished} / ${metrics.late}</dd></div>
    <div><dt>参加メンバー</dt><dd>${records.length}名</dd></div>
    <div><dt>確定実績 / 着地見込</dt><dd data-scope-payment>${escHtml(scope?.payment.actual??'—')} / ${escHtml(scope?.payment.forecast??'—')}</dd></div></dl>
    ${mgScopeTabMarkup(contents,tab)}</div>`,null,null,{versionSheet:true,plain:true,kind:'プロジェクト',icon:'▦',back,reopen});
  const root=mgDialogEl.querySelector('[data-project-sheet]');
  const gantt=root.querySelector('[data-project-gantt]');
  const draw=current=>{gantt.innerHTML=mgVersionSchedule({id:null},catalog,current?.tasks??tasks,expanded,false);};
  draw();
  let vendors=scope?.vendors?.join('\n');
  mgBindScopeTabs(root,key=>{
    tab=key;
    if(key==='tasks'&&scope)draw(Hub.sheetScope(projectId));
    if(key!=='users'||!scope)return;
    const current=Hub.sheetScope(projectId);
    if(!current||vendors===current.vendors.join('\n'))return;
    vendors=current.vendors.join('\n');
    root.querySelector('[data-scope-panel="users"]').innerHTML=mgMemberTable([...records,...vendorRows(current.vendors)],current,writable);
  });
  mgMountScopeBudget(root,projectId,null,reopen,budgetState);
  if(scope)mgSubscribeSheet(root,()=>{
    const current=Hub.sheetScope(projectId);
    mgRefreshScopeMetrics(root,current);
    if(tab==='tasks')draw(current);
  });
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
      draw(scope?Hub.sheetScope(projectId):null);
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
    const name=records[Number(row.dataset.memberIndex)]?.name;
    if(!name)return;
    if(button.hasAttribute('data-member-remove'))return save({type:'remove',name});
    if(button.hasAttribute('data-member-save'))return save({type:'update',name,
      role:row.querySelector('[data-member-role]').value,memo:row.querySelector('[data-member-memo]').value});
  });
  return true;
}
