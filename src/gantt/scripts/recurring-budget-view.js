function mgOpenRecurringBudgets(period,selectedId){
  const store=Hub.budgets.recurring, actor=Hub.who();
  const version=Hub.budgets.read({type:'live'}).versions.find(item=>item.id===period.versionId);
  if(world!=='live'||!version)return;
  const writable=Hub.canManageVersions(version.p);
  const records=store.list(version.id);
  const sameContext=()=>world==='live'&&Hub.who()===actor;
  const back=()=>mgOpenBudgetRollup(version.id,{sheet:true,fiscalYear:period.fiscalYear,monthNumber:period.month});
  mgDialog(`月次保守 · ${version.name}`,`
    <button class="btn sm" type="button" data-recurring-back>予実表へ戻る</button>
    ${records.length?`<label class="mg-field">年度のテンプレート<select name="recurringId">${records.map(entry=>
      `<option value="${escHtml(entry.id)}" ${entry.id===selectedId?'selected':''}>${entry.fiscalYear}年度 · ${escHtml(entry.name)}</option>`).join('')}</select></label>`:
      '<p class="mg-empty">このバージョンには月次テンプレートがありません</p>'}
    ${writable?'<button class="btn sm" type="button" data-recurring-create>月次テンプレートを作成</button>':''}
    <div data-recurring-report></div>`,null,null,{wide:true});
  const query=selector=>mgDialogEl.querySelector(selector);
  const select=query('[name=recurringId]'), report=query('[data-recurring-report]');
  const reopen=id=>mgOpenRecurringBudgets(period,id);
  query('[data-recurring-back]').onclick=back;
  function draw(){
    const entry=store.read(select?.value);
    if(!entry){report.innerHTML='';return;}
    const format=value=>value==null?'記録なし':mgBudgetAmount(value);
    report.innerHTML=`<p>年枠 <strong>${format(entry.annualLimit)}</strong>　月別見込計 <strong>${format(entry.forecast)}</strong>　確定実績計 <strong>${format(entry.confirmed)}</strong></p>
      ${writable?`<button type="button" class="btn sm" data-recurring-revise>開始月を指定して改定</button>
      <button type="button" class="btn sm" data-recurring-regenerate>再生成</button>
      <button type="button" class="btn sm" data-recurring-next>翌年度へ展開</button>`:''}
      <table class="mg-diff"><thead><tr><th>対象月</th><th>見込</th><th>カードに紐づく確定実績</th></tr></thead><tbody>
      ${entry.months.map(row=>`<tr><td>${row.cardId?`<button type="button" class="btn sm ghost" data-month-card="${escHtml(row.cardId)}">${row.month}月</button>`:`${row.month}月`}</td>
        <td>${format(row.amount)}</td><td>${format(row.actual)}</td></tr>`).join('')}
      </tbody></table>`;
    const revise=query('[data-recurring-revise]');
    if(revise)revise.onclick=()=>mgEditRecurringBudget(period,entry,reopen);
    const regenerate=query('[data-recurring-regenerate]');
    if(regenerate)regenerate.onclick=()=>{
      if(!sameContext())return mgDialogError('操作する状態が変わりました');
      try{
        if(!store.regenerate(entry.id))return mgDialogError('ブラウザに保存できませんでした。空き容量を確認してください');
        mgDialogEl.querySelector('#mgDialogError').hidden=true;
        draw();
        toast('月別明細を再生成しました');
      }catch(error){return mgDialogError(error.message);}
    };
    const next=query('[data-recurring-next]');
    if(next)next.onclick=()=>mgEditRecurringBudget(period,null,reopen,{
      ...entry, fiscalYear:entry.fiscalYear+1, amount:entry.schedule.at(-1).amount
    });
  }
  const create=query('[data-recurring-create]');
  if(create)create.onclick=()=>mgEditRecurringBudget(period,null,reopen);
  if(select)select.onchange=draw;
  report.onclick=event=>{
    const button=event.target.closest('[data-month-card]');
    if(button&&sameContext())mgOpenBudgetCard(version.id,button.dataset.monthCard,()=>reopen(select.value));
  };
  draw();
}

function mgEditRecurringBudget(period,existing,reopen,defaults={}){
  const actor=Hub.who();
  const editing=!!existing;
  const values=editing
    ? `<label class="mg-field">改定の開始月<select name="startMonth">${recurringBudgets.months.map(month=>`<option value="${month}">${month}月</option>`).join('')}</select></label>`
    : `<label class="mg-field">テンプレート名<input name="name" required maxlength="190" value="${escHtml(defaults.name??'')}"></label>
      <label class="mg-field">科目<input name="account" value="${escHtml(defaults.account??'')}"></label>
      <label class="mg-field">年度<input name="fiscalYear" type="number" min="1" max="9998" required value="${defaults.fiscalYear??period.fiscalYear??Number(TODAY.slice(0,4))}"></label>
      <label class="mg-field">年枠（円）<input name="annualLimit" inputmode="numeric" pattern="[0-9]+" required value="${defaults.annualLimit??''}"></label>`;
  mgDialog(editing?'月額を改定':'月次テンプレートを作成',`
    <button class="btn sm" type="button" data-recurring-edit-back>月次保守へ戻る</button>
    <div class="mg-two">${values}
      <label class="mg-field">月額（円）<input name="amount" inputmode="numeric" pattern="[0-9]+" required value="${defaults.amount??existing?.schedule.at(-1).amount??''}"></label>
    </div>
    ${editing?'<p>指定月以降の予算見込を改定します。確定履歴のある月の明細と発行済み支払チケットの金額を保持します。</p>':'<p>4月から翌年3月までの月別明細を作成します。</p>'}`,editing?'改定を保存':'予定を生成',fields=>{
    if(world!=='live'||Hub.who()!==actor)return mgDialogError('操作する状態が変わりました');
    const store=Hub.budgets.recurring;
    const input=Object.fromEntries(fields);
    try{
      const result=editing?store.revise(existing.id,input):store.create({...input,versionId:period.versionId});
      if(!result)return mgDialogError('ブラウザに保存できませんでした。空き容量を確認してください');
      reopen(result.id);
      return false;
    }catch(error){return mgDialogError(error.message);}
  });
  mgDialogEl.querySelector('[data-recurring-edit-back]').onclick=()=>reopen(existing?.id);
}
