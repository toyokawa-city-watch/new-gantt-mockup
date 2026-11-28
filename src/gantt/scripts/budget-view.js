const mgBudgetFormat = new Intl.NumberFormat('ja-JP');
const mgBudgetAmount = amount => amount == null ? '未入力' : mgBudgetFormat.format(typeof amount==='string'?BigInt(amount):amount)+'円';

function mgBudgetSource(w=world){
  if(w==='draft')return {type:'working'};
  if(isSnap(w))return {type:SNAPS[w].type,id:SNAPS[w].id};
  return {type:'live'};
}

function mgOpenBudgetCard(versionId,cardId){
  const openedWorld=world,openedActor=Hub.who(),source=mgBudgetSource();
  const {versions:catalog,cards}=Hub.budgets.read(source);
  const current=catalog.find(v=>v.id===versionId);
  const original=cards.find(card=>card.id===cardId&&card.versionId===versionId);
  if(!current||(cardId!=null&&!original))return false;
  const writable=!isSnap(world)&&Hub.canManageVersions(current.p);
  if(!writable&&!original)return false;
  const value=original??{versionId,fiscalYear:Number(TODAY.slice(0,4))};
  const disabled=writable?'':'disabled';
  const options=catalog.filter(v=>v.p===current.p).map(v=>
    `<option value="${v.id}" ${value.versionId===v.id?'selected':''}>${escHtml(v.name)}</option>`).join('');
  mgDialog(original?'予算カード':'予算カードを追加',
    `<label class="mg-field">カード名<input name="name" required maxlength="200" ${disabled} value="${escHtml(value.name??'')}"></label>
    <div class="mg-two">
      <label class="mg-field">帰属先<select name="versionId" ${disabled}>${options}</select></label>
      <label class="mg-field">科目<input name="account" ${disabled} value="${escHtml(value.account??'')}"></label>
      <label class="mg-field">対象年度<input name="fiscalYear" type="number" min="1" max="9999" ${disabled} required value="${value.fiscalYear}"></label>
      <label class="mg-field">対象月（任意）<input name="month" type="number" min="1" max="12" ${disabled} value="${value.month??''}"></label>
      <label class="mg-field">直接見込額（円）<input name="amount" inputmode="numeric" pattern="[0-9]+" ${disabled} value="${value.amount??''}"></label>
      <label class="mg-field">管理対象（任意）<input name="managementTarget" ${disabled} value="${escHtml(value.managementTarget??'')}"></label>
    </div>
    <label class="mg-field">根拠<textarea name="basis" ${disabled} rows="3">${escHtml(value.basis??'')}</textarea></label>`,
    writable?'保存':null,fd=>{
      if(world!==openedWorld||Hub.who()!==openedActor)return mgDialogError('操作する状態が変わりました。画面を開き直してください');
      if(original){
        const latest=Hub.budgets.read(source).cards.find(card=>card.id===cardId);
        if(JSON.stringify(latest)!==JSON.stringify(original))return mgDialogError('カードが更新されました。画面を開き直してください');
      }
      if(!Hub.budgets.saveCard(source.type,Object.fromEntries(fd),cardId))return mgDialogError('入力内容と操作権限を確認してください');
      toast('予算カードを保存しました');
      return true;
    });
  return true;
}

function mgBudgetTable(result){
  if(!result?.recorded)return '<p class="mg-empty">記録なし</p>';
  const {directAmount,totalAmount,details}=result;
  const body=details.map(({card,versionName})=>`<tr>
    <td><button class="btn sm ghost" type="button" data-budget-card="${escHtml(card.id)}" data-budget-version="${card.versionId}">${escHtml(card.name)}</button></td>
    <td>${escHtml(versionName??'')}<br>${escHtml(card.account)}</td>
    <td>${card.fiscalYear}年度${card.month==null?'':`・${card.month}月`}</td>
    <td class="num">${mgBudgetAmount(card.amount)}</td>
    <td>${escHtml(card.basis)}</td>
  </tr>`).join('');
  return `<p class="mg-hint">直接額 <strong>${mgBudgetAmount(directAmount)}</strong>　配下合計 <strong>${mgBudgetAmount(totalAmount)}</strong></p>
    ${body?`<table class="mg-diff"><thead><tr><th>予算カード</th><th>帰属先・科目</th><th>対象期間</th><th>見込額</th><th>根拠</th></tr></thead><tbody>${body}</tbody></table>`:'<p class="mg-empty">この期間に予算カードはありません</p>'}`;
}

function mgOpenBudgetRollup(versionId){
  const openedWorld=world,openedActor=Hub.who(),source=mgBudgetSource();
  const result=Hub.budgets.rollup(source,{versionId});
  if(!result)return false;
  mgDialog(`予算カード · ${result.version.name}`,
    `<fieldset class="mg-two"><legend>集計期間</legend>
      <label class="mg-field">対象年度（空欄で全年度）<input name="budgetYear" type="number" min="1" max="9999"></label>
      <label class="mg-field">対象月（空欄で全月）<input name="budgetMonth" type="number" min="1" max="12"></label>
    </fieldset><div data-budget-rollup>${mgBudgetTable(result)}</div>`,null,null,{wide:true});
  const body=mgDialogEl.querySelector('[data-budget-rollup]');
  const year=mgDialogEl.querySelector('[name="budgetYear"]');
  const month=mgDialogEl.querySelector('[name="budgetMonth"]');
  const sameContext=()=>world===openedWorld&&Hub.who()===openedActor;
  const update=()=>{
    if(!sameContext()){mgDialogEl.close();return;}
    if(!year.reportValidity()||!month.reportValidity())return;
    body.innerHTML=mgBudgetTable(Hub.budgets.rollup(source,{
      versionId,fiscalYear:year.value===''?null:year.valueAsNumber,month:month.value===''?null:month.valueAsNumber
    }));
  };
  year.addEventListener('change',update);month.addEventListener('change',update);
  body.addEventListener('click',event=>{
    const button=event.target.closest('[data-budget-card]');
    if(button&&sameContext())mgOpenBudgetCard(Number(button.dataset.budgetVersion),button.dataset.budgetCard);
  });
  return true;
}
