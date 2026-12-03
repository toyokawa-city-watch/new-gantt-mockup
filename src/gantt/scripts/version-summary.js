let mgVersionActivation;

function mgVersionSummaryActivate(node){
  mgVersionActivation?.(node);
}

function mgVersionSchedule(root,catalog,issues,expanded,linkable,year){
  const children=budgetModel.versionChildren(catalog);
  const branch=new Set([root.id]);
  for(const id of branch)for(const child of children.get(id)??[])branch.add(child.id);
  const known=new Set(catalog.map(unit=>unit.id));
  const membership=issue=>root.id===null&&!known.has(issue.v)?null:issue.v??null;
  const items=issues.filter(issue=>branch.has(membership(issue))&&mgPermitted(issue));
  const allChildren=new Map();
  for(const issue of items){
    if(!allChildren.has(issue.parent))allChildren.set(issue.parent,[]);
    allChildren.get(issue.parent).push(issue);
  }
  const dates=[...(year?[year+'-04-01',(year+1)+'-03-31']:[]),
    ...catalog.filter(version=>branch.has(version.id)).map(version=>version.due),...items.flatMap(issue=>[issue.s,issue.d])]
    .filter(Boolean).sort();
  const first=dates[0]??TODAY,last=dates.at(-1)??first;
  const days=Math.max(1,Math.round((Date.parse(last)-Date.parse(first))/86400000)+1);
  const dayOffset=date=>Math.round((Date.parse(date)-Date.parse(first))/86400000);
  const preferred=(day,width)=>`--start:${dayOffset(day)*100/days}%;--width:${Math.max(width*100/days,0.6)}%`;
  function range(issue){
    const scheduled=[];
    const visited=new Set([issue]);
    for(const row of visited){
      const descendants=allChildren.get(row.id)??[];
      if(descendants.length)descendants.forEach(child=>visited.add(child));
      else scheduled.push(row);
    }
    const starts=scheduled.map(row=>row.s).filter(Boolean).sort();
    const ends=scheduled.map(row=>row.d).filter(Boolean).sort();
    return [starts[0],ends.at(-1)];
  }
  function issueRows(version,depth){
    const local=items.filter(issue=>membership(issue)===version.id);
    const localIds=new Set(local.map(issue=>issue.id));
    const byParent=new Map();
    for(const issue of local){
      const key=localIds.has(issue.parent)?issue.parent:null;
      if(!byParent.has(key))byParent.set(key,[]);
      byParent.get(key).push(issue);
    }
    const seen=new Set();
    function draw(issue,level){
      if(seen.has(issue.id))return '';
      seen.add(issue.id);
      const [start,end]=range(issue);
      const label=escHtml(issue.subject);
      const bar=start&&end?`<button class="mg-summary-task-bar" type="button" data-status="${escHtml(issue.status)}" data-gantt-issue="${issue.id}"
        aria-label="${label}のバーからタスクを開く" style="${preferred(start,dayOffset(end)-dayOffset(start)+1)}"></button>`:'';
      return `<tr data-schedule-issue="${issue.id}"><td><div class="mg-summary-indent" style="--depth:${level}">
        <button class="btn sm ghost" type="button" data-gantt-issue="${issue.id}">#${issue.id} ${label} ↘</button>
        ${linkable?`<button class="btn sm ghost" type="button" data-summary-link="${issue.id}">予算カードを支払いとして紐づける</button>`:''}
        </div></td><td>${escHtml(issue.status??'記録なし')}</td><td>${escHtml(end||'未設定')}</td>
        <td><div class="mg-summary-rail">${bar}</div></td></tr>`+
        (byParent.get(issue.id)??[]).map(child=>draw(child,level+1)).join('');
    }
    return (byParent.get(null)??[]).map(issue=>draw(issue,depth)).join('')+
      local.filter(issue=>!seen.has(issue.id)).map(issue=>draw(issue,depth)).join('');
  }
  function walk(version,depth){
    const childRows=(children.get(version.id)??[]).map(child=>{
      const open=expanded.has(child.id);
      const label=escHtml(child.name);
      const marker=child.due?`<button class="mg-summary-milestone" type="button" style="--start:${(dayOffset(child.due)+0.5)*100/days}%"
        data-gantt-version="${child.id}" aria-label="${label}の菱形からユニット単票を開く"></button>`:'';
      return `<tr data-schedule-unit="${child.id}"><td><div class="mg-summary-indent" style="--depth:${depth}">
        <button class="btn sm" type="button" data-summary-expand="${child.id}" aria-expanded="${open}" aria-label="${label}を${open?'折り畳む':'展開'}">${open?'▾':'▸'}</button>
        <button class="btn sm ghost" type="button" data-gantt-version="${child.id}">${label}</button>
        </div></td><td>${child.closed?'終了':'オープン'}</td><td>${escHtml(child.due||'未設定')}</td>
        <td><div class="mg-summary-rail">${marker}</div></td></tr>${open?walk(child,depth+1):''}`;
    });
    return issueRows(version,depth)+childRows.join('');
  }
  const body=walk(root,0);
  return body?`<div class="mg-summary-scroll"><table class="mg-diff mg-summary-gantt">
    <thead><tr><th>ユニット・タスク</th><th>状態</th><th>期日</th>
    <th><span class="mg-summary-range"><span>${escHtml(first)}</span><span>${escHtml(last)}</span></span></th></tr></thead>
    <tbody>${body}</tbody></table></div>`:'<p class="mg-empty">配下にタスクと子ユニットはありません</p>';
}

function mgVersionBudgetContent(summary){
  const format=value=>value==null?'記録なし':mgBudgetAmount(value);
  const numbers=metrics=>`<td>${format(metrics.approved)}</td>
    <td>${metrics.recorded?mgBudgetAmount(metrics.forecast):'記録なし'}</td><td>${format(metrics.actual)}</td>
    <td>${metrics.recorded&&metrics.actual!=null?mgBudgetAmount(metrics.remaining):'記録なし'}</td>`;
  return `<table class="mg-diff"><thead><tr><th>対象</th><th>承認予算</th><th>現在見込</th><th>確定実績</th><th>残見込</th></tr></thead>
    <tbody><tr><th scope="row">配下合計</th>${numbers(summary.total)}</tr>
    <tr><th scope="row">直下</th>${numbers(summary.direct)}</tr>${summary.children.map(child=>
      `<tr><th scope="row">${child.historicalChild?`${escHtml(child.version.name)}（承認時の子）`:
        `<button class="btn sm ghost" type="button" data-gantt-version="${child.version.id}">${escHtml(child.version.name)}</button>`}</th>${numbers(child)}</tr>`).join('')}</tbody></table>`;
}

function mgOpenVersionSummary(versionId,{back,backLabel='元のユニット単票へ戻る',expanded=new Set(),budgetState={},openedWorld=world,openedActor=Hub.who(),edit=false,tab='tasks',scrollTop=0,returnScroll=scrollTop}={}){
  if(world!==openedWorld||Hub.who()!==openedActor)return false;
  const source=mgBudgetSource();
  const catalog=Hub.budgets.read(source).versions;
  const summary=Hub.budgets.summarize(source,{versionId});
  if(!summary)return false;
  const version=summary.total.version,parent=catalog.find(item=>item.id===version.parentVersionId);
  const writable=!isSnap(world)&&Hub.canManageVersions(version.p);
  if(edit&&!writable){toast('このプロジェクトのユニットを管理する権限がありません');return false;}
  const editor=edit?mgVersionEditor({version}):null;
  if(edit&&!editor)return false;
  const linkable=world==='live'&&writable;
  const context={back,backLabel,expanded,budgetState,openedWorld,openedActor};
  const scope=world==='live'?Hub.sheetScope(version.p,version.id):null;
  const branch=portalUnitVersions(catalog,version);
  const metrics=portalTaskMetrics(rows.filter(row=>branch.has(row.v)&&mgPermitted(row)),TODAY);
  let viewScroll=returnScroll;
  const reopen=()=>mgOpenVersionSummary(versionId,{...context,tab,scrollTop:viewScroll});
  const sameContext=()=>world===openedWorld&&Hub.who()===openedActor;
  mgDialog(version.name,`<div data-version-summary>
    <p class="mg-flow-note">${escHtml(WORLD[world].name)}</p>
    ${editor?editor.body:`<p>${escHtml(summary.projectName??'プロジェクト名は記録なし')} ／ 親 ${escHtml(parent?.name??'なし')}
      ／ ${version.closed?'終了':'オープン'} ／ 期日 ${escHtml(version.due||'未設定')}</p>
    ${version.description?`<p class="mg-summary-description">${escHtml(version.description)}</p>`:''}
    ${writable?'<button class="btn sm" type="button" data-summary-edit>ユニットを編集</button>':''}`}
    <dl class="mg-sheet-metrics"><div><dt>責任者</dt><dd>${escHtml(version.owner||'未設定')}</dd></div>
      <div><dt>未完了 / 期日超過</dt><dd data-scope-task-metrics>${metrics.unfinished} / ${metrics.late}</dd></div>
      <div><dt>確定実績 / 着地見込</dt><dd data-scope-payment>${escHtml(scope?.payment.actual??'—')} / ${escHtml(scope?.payment.forecast??'—')}</dd></div></dl>
    <button class="btn sm" type="button" data-summary-budget-workspace>予算カード・集計</button>
    ${mgScopeTabMarkup({
      tasks:'<div data-summary-payment-editor></div><div data-summary-gantt></div>',
      activity:scope?mgScopeActivity(scope.activity):'<p class="mg-empty">この保存には活動の記録がありません</p>',
      budget:(scope&&!editor?'<div data-scope-reservations></div>':mgScopeBudget(scope?.payment))+
        (editor?'':'<button class="btn sm" type="button" data-summary-budget-tools>予算の集計・管理</button>'),
    },tab)}
    </div>`,editor?.submit,editor?fields=>{
      if(editor.save(fields)!=null)reopen();
      return false;
    }:null,{versionSheet:true,plain:!editor,kind:'ユニット',icon:'◇',back,reopen,crumbs:mgSheetCrumbs(version.p,parent?.id),onCancelEdit:editor?()=>reopen():null});
  const root=mgDialogEl.querySelector('[data-version-summary]');
  const body=root.closest('.mg-dbody');
  if(!editor)body.addEventListener('scroll',()=>{viewScroll=body.scrollTop;});
  mgBindScopeTabs(root,key=>{tab=key;body.scrollTop=0;if(tab==='tasks')draw();});
  mgMountScopeBudget(root,version.p,version.id,reopen,budgetState);
  const gantt=root.querySelector('[data-summary-gantt]');
  const draw=()=>{gantt.innerHTML=mgVersionSchedule(version,catalog,rows,expanded,linkable);};
  if(scope&&!editor)mgSubscribeSheet(root,()=>{
    mgRefreshScopeMetrics(root,Hub.sheetScope(version.p,version.id));
    if(tab==='tasks')draw();
  });
  mgVersionActivation=node=>{
    if(!root.isConnected||!sameContext())return;
    if(node.dataset.ganttVersion!=null){
      mgOpenVersionSummary(Number(node.dataset.ganttVersion),{back:reopen,openedWorld,openedActor});
      return;
    }
    const id=Number(node.dataset.ganttIssue);
    if(!byId[id]||!mgPermitted(byId[id]))return;
    openIssue(id,'todo',undefined,reopen);
  };
  root.addEventListener('click',event=>{
    if(!sameContext())return;
    const button=event.target.closest('button');
    if(!button)return mgScopeRowLink(event,mgVersionActivation);
    if(button.dataset.summaryExpand!=null){
      const id=Number(button.dataset.summaryExpand);
      expanded.has(id)?expanded.delete(id):expanded.add(id);
      draw();
      gantt.querySelector(`[data-summary-expand="${id}"]`)?.focus();
      return;
    }
    if(button.hasAttribute('data-summary-edit')){
      return mgOpenVersionSummary(versionId,{...context,tab,edit:true,returnScroll:body.scrollTop});
    }
    if(button.hasAttribute('data-summary-budget-workspace'))return mgOpenUnitBudgetWorkspace(versionId,reopen);
    if(button.hasAttribute('data-summary-budget-tools'))return mgOpenBudgetRollup(versionId,{sheet:true,back:reopen});
    if(button.dataset.scopeTask!=null)return openIssue(Number(button.dataset.scopeTask),'todo',undefined,reopen);
    if(button.dataset.summaryLink!=null&&linkable){
      const issue=byId[Number(button.dataset.summaryLink)];
      if(!issue||!mgPermitted(issue))return;
      if(Hub.payments.read(issue.id))return mgOpenPayment(issue.id,reopen);
      mgVersionPaymentEditor(root,issue,summary.details.map(({card})=>card),sameContext,reopen);
    }
  });
  draw();
  body.scrollTop=scrollTop;
  return true;
}

function mgOpenUnitBudgetWorkspace(versionId,back){
  const source=mgBudgetSource();
  const summary=Hub.budgets.summarize(source,{versionId});
  if(!summary)return false;
  const version=summary.total.version;
  const reopen=()=>mgOpenUnitBudgetWorkspace(versionId,back);
  const writable=!isSnap(world)&&Hub.canManageVersions(version.p);
  mgDialog(version.name,`<div data-version-summary data-unit-budget-workspace>
    ${writable?'<button class="btn sm" type="button" data-summary-add-card>予算カードを追加</button>':''}
    ${mgVersionBudgetContent(summary)}
    <div data-summary-cards>${mgBudgetTable(Hub.budgets.rollup(source,{versionId}))}</div>
    </div>`,null,null,{versionSheet:true,kind:'予算カード管理',icon:'▣',back,reopen,crumbs:mgSheetCrumbs(version.p,versionId)});
  const root=mgDialogEl.querySelector('[data-unit-budget-workspace]');
  const actor=Hub.who(), openedWorld=world;
  mgVersionActivation=node=>{
    if(!root.isConnected||actor!==Hub.who()||openedWorld!==world)return;
    mgOpenVersionSummary(Number(node.dataset.ganttVersion),{back:reopen});
  };
  root.addEventListener('click',event=>{
    if(actor!==Hub.who()||openedWorld!==world)return;
    const button=event.target.closest('button');
    if(!button)return;
    if(button.hasAttribute('data-summary-add-card'))return mgOpenBudgetCard(versionId,null,reopen,{returnToSummary:true});
    if(button.dataset.budgetCard!=null)return mgOpenBudgetCard(Number(button.dataset.budgetVersion),button.dataset.budgetCard,reopen,{returnToSummary:true});
  });
  return true;
}

function mgVersionPaymentEditor(root,issue,cards,sameContext,reopen){
  const target=root.querySelector('[data-summary-payment-editor]');
  const available=cards.filter(card=>Hub.payments.canCreate(card.id));
  if(!available.length){
    target.textContent='紐づけできる予算カードがありません';
    return;
  }
  const date=issue.d||TODAY;
  target.innerHTML=`<fieldset><legend>#${issue.id} ${escHtml(issue.subject)} の支払予定</legend>
    <div class="mg-two">
      <label class="mg-field">役務月<input name="summaryService" type="month" value="${escHtml(date.slice(0,7))}"></label>
      <label class="mg-field">支払予定日<input name="summaryDue" type="date" value="${escHtml(date)}"></label>
    </div>
    ${available.map(card=>`<div class="mg-summary-allocation" data-summary-allocation="${escHtml(card.id)}">
      <label><input type="checkbox"> ${escHtml(card.name)} · ${mgBudgetAmount(card.amount)}</label>
      <label>今回の予定額（円）<input inputmode="numeric" pattern="[0-9]+" value="${card.amount}" disabled></label>
    </div>`).join('')}
    <button type="button" class="btn" data-summary-cancel-link>キャンセル</button>
    <button type="button" class="btn solid" data-summary-save-link>紐づけを保存</button></fieldset>`;
  const approvals=Object.fromEntries(available.map(card=>[card.id,JSON.stringify(card)]));
  const expectedIssue={p:issue.p,v:issue.v,d:issue.d};
  const lines=[...target.querySelectorAll('[data-summary-allocation]')];
  for(const line of lines){
    const [check,amount]=line.querySelectorAll('input');
    check.onchange=()=>{amount.disabled=!check.checked;};
  }
  target.querySelector('[data-summary-cancel-link]').onclick=()=>{
    target.replaceChildren();
    mgDialogEl.querySelector('#mgDialogError').hidden=true;
  };
  target.querySelector('[data-summary-save-link]').onclick=()=>{
    if(!sameContext())return mgDialogError('操作する状態が変わりました');
    const selected=lines.flatMap(line=>{
      const [check,amount]=line.querySelectorAll('input');
      return check.checked?[{cardId:line.dataset.summaryAllocation,amount:amount.value}]:[];
    });
    try{
      const saved=Hub.payments.linkExisting(issue.id,{
        serviceMonth:target.querySelector('[name=summaryService]').value,
        paidOn:target.querySelector('[name=summaryDue]').value,lines:selected
      },approvals,expectedIssue);
      if(!saved)return mgDialogError('ブラウザに保存できませんでした。空き容量を確認してください');
      reopen();
      toast('既存タスクに支払予定を紐づけました');
    }catch(error){return mgDialogError(error.message);}
  };
  target.querySelector('input')?.focus();
}
