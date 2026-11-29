function mgAllocationMonth(name, value='', locked=false) {
  return `<input name="${name}" type="month" pattern="[0-9]{4}-[0-9]{2}" placeholder="YYYY-MM" value="${escHtml(value)}" ${locked?'readonly':''} required>`;
}

function mgAllocationTotals(stages, period) {
  const result=paymentAllocation.rollup(stages,period);
  return `実績 <strong>${mgBudgetAmount(result.actual)}</strong> ／ 残見込み <strong>${mgBudgetAmount(result.remaining)}</strong> ／ 着地 <strong>${mgBudgetAmount(result.landing)}</strong> ／ 未割当 <strong>${mgBudgetAmount(result.unallocated)}</strong>`;
}

const mgPaymentEventLabels={ confirm:'確定', correct:'訂正', refund:'返金', cancel:'取消' };

function mgAllocationPanel(payment, pending) {
  const { issueId, allocations }=payment;
  if (allocations===null) return '<p>配分を表示する権限がありません</p>';
  const editable=Hub.payments.allocationCards(issueId).length>0;
  const edit=editable?'<button class="btn sm" type="button" data-allocation-edit>支払配分を編集</button>':'';
  if (!allocations) return edit;
  return `
    <div class="mg-two">
      <label class="mg-field">集計基準<select data-allocation-basis><option value="service">役務月</option><option value="payment">支払月</option></select></label>
      <label class="mg-field">集計月（空欄で全月）<input data-allocation-month type="month" placeholder="YYYY-MM"></label>
    </div>
    <p role="status" data-allocation-totals>${mgAllocationTotals(allocations)}</p>
    ${allocations.map(stage=>{
      const {active,amounts}=paymentAllocation.balance(stage);
      const actions=active?['correct','refund','cancel']:['confirm'];
      return `<section class="im-block">
        <div class="im-bh"><h3>${escHtml(stage.name)}</h3></div>
        <p>総額 ${mgBudgetAmount(stage.amount)} ／ 未割当 ${mgBudgetAmount(stage.unallocated)} ／ ${active?'実績登録済み':'見込み'}</p>
        <ul>${stage.lines.map((line,index)=>`<li data-payment-source="${escHtml(line.id)}" tabindex="-1">${escHtml(line.name)}　配分 ${mgBudgetAmount(line.amount)}${active?' ／ 純額 '+mgBudgetAmount(amounts[index]):''}</li>`).join('')}</ul>
        ${editable?actions.map(kind=>`<button class="btn sm" type="button" data-allocation-event="${kind}" data-stage="${escHtml(stage.id)}" ${kind==='confirm'&&pending?'disabled':''}>${mgPaymentEventLabels[kind]}</button>`).join(' '):''}
        ${stage.events.length?`<details><summary>操作履歴</summary><ol>${stage.events.map(event=>`
          <li>${mgPaymentEventLabels[event.kind]} ${escHtml(event.by)} ${escHtml(event.paidOn??'')} ${escHtml(event.reason)}
          ${event.sourceId?`（履歴 ${1+stage.events.findIndex(item=>item.operationId===event.sourceId)} に対応）`:''}
          ${event.amounts.length?`<ul>${event.amounts.map((amount,index)=>amount?`<li>${escHtml(stage.lines[index].name)} ${mgBudgetAmount(amount)}</li>`:'').join('')}</ul>`:''}</li>`).join('')}</ol></details>`:''}
      </section>`;
    }).join('')}${edit}`;
}

function mgOpenAllocations(payment) {
  const actor=Hub.who();
  const id=payment.issueId;
  const cards=Hub.payments.allocationCards(id);
  if (!cards.length) return;
  const previous=payment.allocations??[];
  const expected=JSON.stringify(previous);
  const lineMarkup=(line={},locked=false)=>`<div class="mg-two" data-allocation-line>
    <label class="mg-field">予算カード<select name="cardId" ${locked?'disabled':''} required>
      <option value="">選択</option>${cards.map(card=>`<option value="${escHtml(card.id)}" ${card.id===line.cardId?'selected':''}>${escHtml(card.name)}（${mgBudgetAmount(card.amount)}）</option>`).join('')}
    </select></label>
    <label class="mg-field">配分（円）<input name="lineAmount" inputmode="numeric" value="${line.amount??''}" ${locked?'readonly':''} required></label>
    ${locked?'':'<button class="btn sm" type="button" data-allocation-remove-line>明細を外す</button>'}
  </div>`;
  const stageMarkup=(stage={})=>{
    const locked=!!stage.events?.length;
    return `<fieldset data-allocation-stage="${escHtml(stage.id??crypto.randomUUID())}">
      <legend>支払回</legend>
      <div class="mg-two">
        <label class="mg-field">名称<input name="stageName" value="${escHtml(stage.name??'')}" ${locked?'readonly':''} required maxlength="100"></label>
        <label class="mg-field">支払総額（円）<input name="stageAmount" inputmode="numeric" value="${stage.amount??''}" ${locked?'readonly':''} required></label>
        <label class="mg-field">役務月${mgAllocationMonth('stageServiceMonth',stage.serviceMonth,locked)}</label>
        <label class="mg-field">支払予定日<input name="stagePaidOn" type="date" value="${escHtml(stage.paidOn??'')}" ${locked?'readonly':''} required></label>
      </div>
      <div data-allocation-lines>${(stage.lines??[]).map(line=>lineMarkup(line,locked)).join('')}</div>
      ${locked?'<p>この支払回には確定履歴があります。</p>':`<button class="btn sm" type="button" data-allocation-add-line>明細を追加</button>
      <button class="btn sm" type="button" data-allocation-remove-stage>支払回を外す</button>`}
    </fieldset>`;
  };
  const first=[{amount:payment.amount,lines:[{cardId:payment.cardId,amount:payment.amount}]}];
  mgDialog('支払配分を編集', `
    <div data-allocation-stages>${(previous.length?previous:first).map(stageMarkup).join('')}</div>
    <button class="btn sm" type="button" data-allocation-add-stage>支払回を追加</button>`, '配分をまとめて保存', ()=>{
    if (world!=='live'||modalId!==id||Hub.who()!==actor) return mgDialogError('操作する状態が変わりました');
    const values=(container,name)=>container.querySelector(`[name="${name}"]`).value;
    const stages=[...mgDialogEl.querySelectorAll('[data-allocation-stage]')].map(stage=>({
      id:stage.dataset.allocationStage, name:values(stage,'stageName'), amount:values(stage,'stageAmount'),
      serviceMonth:values(stage,'stageServiceMonth'), paidOn:values(stage,'stagePaidOn'),
      lines:[...stage.querySelectorAll('[data-allocation-line]')].map(line=>({
        cardId:values(line,'cardId'), amount:values(line,'lineAmount')
      }))
    }));
    try {
      if (!Hub.payments.saveAllocations(id,stages,expected)) return mgDialogError('ブラウザに保存できませんでした');
      renderIssue();
      return true;
    } catch (error) {
      return mgDialogError(error.message);
    }
  },{wide:true});
  const stages=mgDialogEl.querySelector('[data-allocation-stages]');
  mgDialogEl.querySelector('[data-allocation-add-stage]').onclick=()=>stages.insertAdjacentHTML('beforeend',stageMarkup({lines:[{}]}));
  stages.onclick=event=>{
    const button=event.target.closest('button');
    if (!button) return;
    const stage=button.closest('[data-allocation-stage]');
    if (button.hasAttribute('data-allocation-add-line')) stage.querySelector('[data-allocation-lines]').insertAdjacentHTML('beforeend',lineMarkup());
    if (button.hasAttribute('data-allocation-remove-line')) button.closest('[data-allocation-line]').remove();
    if (button.hasAttribute('data-allocation-remove-stage')) stage.remove();
  };
}

function mgOpenAllocationEvent(id, stage, kind) {
  const actor=Hub.who();
  const operationId=crypto.randomUUID();
  const {active}=paymentAllocation.balance(stage);
  const correction=kind==='correct';
  const refund=kind==='refund';
  const dates=correction?active:stage;
  mgDialog(mgPaymentEventLabels[kind]+'：'+stage.name, `
    ${kind==='confirm'?`<p>支払総額 ${mgBudgetAmount(stage.amount)} ／ 未割当 ${mgBudgetAmount(stage.unallocated)}</p>`:''}
    ${kind==='cancel'?'':`<div class="mg-two">
      <label class="mg-field">検収日<input name="inspectedOn" type="date" value="${escHtml(active?.inspectedOn??'')}" required></label>
      <label class="mg-field">役務月${mgAllocationMonth('serviceMonth',dates.serviceMonth)}</label>
      <label class="mg-field">支払日<input name="paidOn" type="date" value="${escHtml(refund?'':dates.paidOn)}" required></label>
    </div>`}
    ${correction||refund?stage.lines.map((line,index)=>`<label class="mg-field">${escHtml(line.name)}（円）
      <input name="amount" inputmode="numeric" value="${correction?active.amounts[index]:0}" required></label>`).join(''):''}
    ${kind==='confirm'?'':'<label class="mg-field">理由<input name="reason" maxlength="300" required></label>'}`,
  mgPaymentEventLabels[kind]+'を保存', fields=>{
    if (world!=='live'||modalId!==id||Hub.who()!==actor) return mgDialogError('操作する状態が変わりました');
    const input={...Object.fromEntries(fields),kind,operationId,amounts:fields.getAll('amount')};
    try {
      if (!Hub.payments.allocationEvent(id,stage.id,input,JSON.stringify(stage))) return mgDialogError('ブラウザに保存できませんでした');
      renderIssue();
      return true;
    } catch (error) {
      return mgDialogError(error.message);
    }
  });
}

document.addEventListener('click',event=>{
  const button=event.target.closest('[data-allocation-edit],[data-allocation-event]');
  if (!button||world!=='live') return;
  const payment=Hub.payments.read(modalId);
  if (!payment) return;
  if (button.hasAttribute('data-allocation-edit')) return mgOpenAllocations(payment);
  const stage=payment.allocations?.find(item=>item.id===button.dataset.stage);
  if (stage) mgOpenAllocationEvent(modalId,stage,button.dataset.allocationEvent);
});

document.addEventListener('change',event=>{
  if (!event.target.matches('[data-allocation-basis],[data-allocation-month]')||world!=='live') return;
  const allocations=Hub.payments.read(modalId)?.allocations;
  const panel=event.target.closest('[aria-label="支払"]');
  if (allocations&&panel) panel.querySelector('[data-allocation-totals]').innerHTML=mgAllocationTotals(allocations,{
    basis:panel.querySelector('[data-allocation-basis]').value,
    month:panel.querySelector('[data-allocation-month]').value
  });
});
