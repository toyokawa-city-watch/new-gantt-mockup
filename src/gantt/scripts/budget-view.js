const mgBudgetFormat = new Intl.NumberFormat('ja-JP');
const mgBudgetAmount = amount => amount == null ? '未入力' : mgBudgetFormat.format(typeof amount==='string'?BigInt(amount):amount)+'円';

function mgBudgetSource(w=world){
  if(w==='draft')return {type:'working'};
  if(isSnap(w))return {type:SNAPS[w].type,id:SNAPS[w].id};
  return {type:'live'};
}

function mgBudgetFileList(files,writable){
  return files.map((file,index)=>`<li>
    <button class="btn sm ghost" type="button" data-budget-download="${index}">${escHtml(file.name)}</button>
    ${writable?`<button class="btn sm ghost" type="button" data-budget-remove="${index}" aria-label="${escHtml(file.name)}を外す">外す</button>`:''}
  </li>`).join('');
}

function mgBudgetMaterials(card,writable){
  const links=[['外部資料',budgetModel.documentUrl(card.referenceUrl)],['架空の決裁資料',budgetModel.documentUrl(card.decisionUrl)]];
  return `<fieldset class="mg-budget-materials" data-budget-materials>
    <legend>資料</legend>
    <ul data-budget-files>${mgBudgetFileList(card.files??[],writable)}</ul>
    ${links.filter(([,href])=>href).map(([label,href])=>
      `<p><a href="${escHtml(href)}" target="_blank" rel="noopener noreferrer">${label}</a></p>`).join('')}
    ${writable?`
      <label class="mg-field">ファイルを追加（合計128 KBまで）<input name="budgetFiles" type="file" multiple></label>
      <label class="mg-field">外部資料URL<input name="referenceUrl" type="url" value="${escHtml(card.referenceUrl??'')}"></label>
      <label class="mg-field">架空の決裁資料URL<input name="decisionUrl" type="url" value="${escHtml(card.decisionUrl??'')}"></label>
      <button type="button" class="btn sm" data-budget-sample-url>架空の決裁URLを入力</button>`:
      (card.files?.length||links.some(([,href])=>href)?'':'<p>資料はありません</p>')}
  </fieldset>`;
}

function mgMountBudgetMaterials(card,writable){
  const files=[...(card.files??[])];
  const area=mgDialogEl.querySelector('[data-budget-materials]');
  const list=area.querySelector('[data-budget-files]');
  const draw=()=>{list.innerHTML=mgBudgetFileList(files,writable);};
  let loading=false;
  list.addEventListener('click',event=>{
    const button=event.target.closest('button');
    if(!button)return;
    if(writable&&button.hasAttribute('data-budget-remove')){
      files.splice(Number(button.dataset.budgetRemove),1);draw();return;
    }
    const file=files[Number(button.dataset.budgetDownload)];
    if(!file)return;
    const bytes=Uint8Array.from(atob(file.data),character=>character.charCodeAt(0));
    const href=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'}));
    const link=document.createElement('a');link.href=href;link.download=file.name;link.click();
    setTimeout(()=>URL.revokeObjectURL(href),3000);
  });
  const input=area.querySelector('input[type="file"]');
  if(input){
    input.onchange=async()=>{
      const added=[...input.files];input.value='';
      if(loading||!added.length)return;
      if([...files,...added].reduce((size,file)=>size+file.size,0)>budgetModel.fileLimit){
        mgDialogError('ファイルは1カードにつき合計128 KBまでです');return;
      }
      loading=true;input.disabled=true;
      try{
        const encoded=await Promise.all(added.map(async file=>{
          const bytes=new Uint8Array(await file.arrayBuffer());
          return {name:file.name,size:file.size,data:btoa(Array.from(bytes,byte=>String.fromCharCode(byte)).join(''))};
        }));
        if(!area.isConnected)return;
        files.push(...encoded);draw();mgDialogEl.querySelector('#mgDialogError').hidden=true;
      }catch{
        if(area.isConnected)mgDialogError('ファイルを読み込めませんでした');
      }finally{
        loading=false;input.disabled=false;
      }
    };
    area.querySelector('[data-budget-sample-url]').onclick=()=>{
      area.querySelector('[name="decisionUrl"]').value='https://example.invalid/decision/municipal-renovation';
    };
  }
  return {files,loading:()=>loading};
}

function mgOpenBudgetCard(versionId,cardId,onBack,{returnToSummary=false,backLabel=returnToSummary?'ユニット単票へ戻る':'集計へ戻る'}={}){
  const openedWorld=world,openedActor=Hub.who(),source=mgBudgetSource();
  const {versions:catalog,cards}=Hub.budgets.read(source);
  const current=catalog.find(v=>v.id===versionId);
  const original=cards.find(card=>card.id===cardId&&card.versionId===versionId);
  if(!current||(cardId!=null&&!original))return false;
  const writable=!isSnap(world)&&Hub.canManageVersions(current.p);
  if(!writable&&!original)return false;
  const value=original??{versionId,fiscalYear:Number(TODAY.slice(0,4))};
  const disabled=writable?'':'disabled';
  const recurring=writable&&original&&(Hub.state.recurringBudgets??[]).some(entry=>entry.cardIds.includes(original.id));
  const options=catalog.filter(v=>v.p===current.p).map(v=>
    `<option value="${v.id}" ${value.versionId===v.id?'selected':''}>${escHtml(v.name)}</option>`).join('');
  mgDialog(original?.name||'予算カードを追加',
    `
    <label class="mg-field">カード名<input name="name" required maxlength="200" ${disabled} value="${escHtml(value.name??'')}"></label>
    <div class="mg-two">
      <label class="mg-field">帰属先<select name="versionId" ${recurring?'disabled':disabled}>${options}</select></label>
      ${recurring?`<input type="hidden" name="versionId" value="${versionId}">`:''}
      <label class="mg-field">科目<input name="account" ${disabled} value="${escHtml(value.account??'')}"></label>
      <label class="mg-field">対象年度<input name="fiscalYear" type="number" min="1" max="9999" ${recurring?'readonly':disabled} required value="${value.fiscalYear}"></label>
      <label class="mg-field">対象月（任意）<input name="month" type="number" min="1" max="12" ${recurring?'readonly':disabled} value="${value.month??''}"></label>
      <label class="mg-field">直接見込額（円）<input name="amount" inputmode="numeric" pattern="[0-9]+" ${disabled} value="${value.amount??''}"></label>
      <label class="mg-field">管理対象（任意）<input name="managementTarget" ${disabled} value="${escHtml(value.managementTarget??'')}"></label>
    </div>
    ${value.templateUnitRate!=null?`<p class="mg-hint">テンプレート適用時の概算単価 ${mgBudgetAmount(value.templateUnitRate)}／時間</p>`:''}
    <label class="mg-field">根拠<textarea name="basis" ${disabled} rows="3">${escHtml(value.basis??'')}</textarea></label>
    ${mgBudgetMaterials(value,writable)}
    ${mgPaymentCardAction(original)}`,
    writable?'保存':null,fd=>{
      if(world!==openedWorld||Hub.who()!==openedActor)return mgDialogError('操作する状態が変わりました。画面を開き直してください');
      if(materials.loading())return mgDialogError('ファイルの読込み後に保存してください');
      if(original){
        const latest=Hub.budgets.read(source).cards.find(card=>card.id===cardId);
        if(JSON.stringify(latest)!==JSON.stringify(original))return mgDialogError('カードが更新されました。画面を開き直してください');
      }
      fd.delete('budgetFiles');
      if(!Hub.budgets.saveCard(source.type,{...Object.fromEntries(fd),files:materials.files},cardId))return mgDialogError('入力内容と操作権限を確認してください');
      toast('予算カードを保存しました');
      if(returnToSummary&&onBack){onBack();return false;}
      return true;
    },{versionSheet:true,kind:'予算カード',icon:'▣',back:onBack,
      reopen:()=>mgOpenBudgetCard(versionId,cardId,onBack,{returnToSummary,backLabel}),
      crumbs:mgSheetCrumbs(current.p,current.id)});
  const materials=mgMountBudgetMaterials(value,writable);
  const paymentAction=mgDialogEl.querySelector('[data-payment-card]');
  if(paymentAction)paymentAction.onclick=()=>{
    if(world!==openedWorld||Hub.who()!==openedActor)return mgDialogError('操作する状態が変わりました');
    const payment=Hub.payments.forCard(cardId);
    const reopen=()=>mgOpenBudgetCard(versionId,cardId,onBack,{returnToSummary,backLabel});
    if(payment)mgOpenPayment(payment.issueId,returnToSummary?reopen:undefined);
    else mgNewPayment(original,reopen,returnToSummary?reopen:undefined);
  };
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

function mgBudgetMarkedVersions(){
  return Hub.budgets.markedVersions(mgBudgetSource());
}

function mgOpenBudgetRollup(versionId,{sheet=false,fiscalYear=null,monthNumber=null}={}){
  const openedWorld=world,openedActor=Hub.who(),source=mgBudgetSource();
  const catalog=sheet?Hub.budgets.read(source).versions:[];
  if(sheet&&versionId==null){
    const marked=mgBudgetMarkedVersions();
    versionId=budgetModel.orderedVersions(catalog).find(version=>marked.has(version.id))?.id??catalog[0]?.id;
  }
  const result=Hub.budgets.rollup(source,{versionId,fiscalYear,month:monthNumber});
  if(!result){
    if(sheet)mgDialog('予実表','<p class="mg-empty">閲覧できるユニットはありません</p>');
    return false;
  }
  const target=sheet?`<label class="mg-field">対象ユニット<select name="budgetVersion">${budgetModel.orderedVersions(catalog).map(version=>
    `<option value="${version.id}" ${version.id===versionId?'selected':''}>${escHtml(projects.find(p=>p.id===version.p)?.name??'')} · ${escHtml(version.name)}</option>`).join('')}</select></label>`:'';
  mgDialog(sheet?'予実表':`予算カード · ${result.version.name}`,
    `<p class="mg-flow-note">${escHtml(WORLD[world].name)}</p>${target}
    <fieldset class="mg-two"><legend>集計期間</legend>
      <label class="mg-field">対象年度（空欄で全年度）<input name="budgetYear" type="number" min="1" max="9999" value="${fiscalYear??''}"></label>
      <label class="mg-field">対象月（空欄で全月）<input name="budgetMonth" type="number" min="1" max="12" value="${monthNumber??''}"></label>
    </fieldset>${sheet?'<button class="btn sm" type="button" data-budget-activity-cost>プロジェクトの活動原価</button> <button class="btn sm" type="button" data-budget-revisions>予算版を比較</button>':''}
    ${sheet&&world==='live'?'<button class="btn sm" type="button" data-budget-templates>案件テンプレート</button> <button class="btn sm" type="button" data-recurring-budgets>月次保守</button>':''}<div data-budget-rollup>${mgBudgetTable(result)}</div>`,null,null,{wide:true});
  const body=mgDialogEl.querySelector('[data-budget-rollup]');
  const year=mgDialogEl.querySelector('[name="budgetYear"]');
  const month=mgDialogEl.querySelector('[name="budgetMonth"]');
  const select=mgDialogEl.querySelector('[name="budgetVersion"]');
  const sameContext=()=>world===openedWorld&&Hub.who()===openedActor;
  const period=()=>({
    versionId:select?Number(select.value):versionId,
    fiscalYear:year.value===''?null:year.valueAsNumber,month:month.value===''?null:month.valueAsNumber
  });
  const update=()=>{
    if(!sameContext()){mgDialogEl.close();return;}
    if(!year.reportValidity()||!month.reportValidity())return;
    body.innerHTML=mgBudgetTable(Hub.budgets.rollup(source,period()));
  };
  year.addEventListener('change',update);month.addEventListener('change',update);
  select?.addEventListener('change',update);
  const revisions=mgDialogEl.querySelector('[data-budget-revisions]');
  if(revisions)revisions.onclick=()=>{
    if(sameContext()&&year.reportValidity()&&month.reportValidity())mgOpenBudgetRevisions(period());
  };
  const templates=mgDialogEl.querySelector('[data-budget-templates]');
  if(templates)templates.onclick=()=>{
    if(!sameContext())return;
    const projectId=catalog.find(version=>version.id===period().versionId)?.p;
    mgOpenBudgetTemplates(projectId);
  };
  const recurring=mgDialogEl.querySelector('[data-recurring-budgets]');
  if(recurring)recurring.onclick=()=>{
    if(sameContext()&&year.reportValidity()&&month.reportValidity())mgOpenRecurringBudgets(period());
  };
  const costs = mgDialogEl.querySelector('[data-budget-activity-cost]');
  if(costs) costs.onclick=()=>{
    if(!sameContext()||!year.reportValidity()||!month.reportValidity())return;
    const selected=period();
    const projectId=catalog.find(version=>version.id===selected.versionId)?.p;
    if(projectId==null)return;
    mgDialogEl.close();
    Hub.openPanel('activity-cost',{source,scope:{projectId,fiscalYear:selected.fiscalYear,month:selected.month}});
  };
  body.addEventListener('click',event=>{
    const button=event.target.closest('[data-budget-card]');
    if(button&&sameContext()){
      const selected=period();
      mgOpenBudgetCard(Number(button.dataset.budgetVersion),button.dataset.budgetCard,()=>{
        if(sameContext())mgOpenBudgetRollup(selected.versionId,{sheet,fiscalYear:selected.fiscalYear,monthNumber:selected.month});
      });
    }
  });
  return true;
}

function mgIssueBudget(versionId){
  if(!versionId)return '<p class="im-empty">ユニットの指定がありません</p>';
  return mgBudgetTable(Hub.budgets.rollup(mgBudgetSource(),{versionId}));
}

document.getElementById('mgBudgetSheet').onclick=()=>mgOpenBudgetRollup(null,{sheet:true});
document.addEventListener('click',event=>{
  const aggregate=event.target.closest('[data-budget-rollup-version]');
  if(aggregate){
    mgOpenBudgetRollup(Number(aggregate.dataset.budgetRollupVersion));
    return;
  }
  const card=event.target.closest('.mg-budget-issue [data-budget-card]');
  if(card){
    const id=modalId, back=imSheetBack;
    mgOpenBudgetCard(Number(card.dataset.budgetVersion),card.dataset.budgetCard,()=>openIssue(id,'budget',undefined,back));
  }
});
