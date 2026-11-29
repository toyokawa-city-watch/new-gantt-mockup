function mgBudgetRevisionSide(side){
  const {rollup, versions, rows, relations, blockRelations, costs, payments}=side;
  const showList=(entries, display)=>entries==null?'記録なし':entries.length
    ? '<ul>'+entries.map(entry=>'<li>'+display(entry)+'</li>').join('')+'</ul>':'なし';
  const nameByIssue=new Map(side.issueNames);
  const nameByVersion=new Map(versions.map(version=>[version.id,version.name]));
  const issue=id=>escHtml(nameByIssue.get(String(id))??'')+' #'+escHtml(String(id));
  const taskValue=(field,value,empty='未設定')=>side.available&&!side.available.includes(field)?'記録なし':value||empty;
  const materials=card=>[['外部資料',card.referenceUrl],['決裁資料',card.decisionUrl]].flatMap(([label,raw])=>{
    const href=budgetModel.documentUrl(raw);
    return href?[`<a href="${escHtml(href)}" target="_blank" rel="noopener noreferrer">${label}</a>`]:[];
  }).concat((card.files??[]).map(file=>escHtml(file.name))).join('、');
  return `<section>
    <h3>${escHtml(side.name)}</h3>
    <p>${[budgetRevisions.stages[side.stage],side.by,side.savedAt&&mgDateLabel(side.savedAt)].filter(Boolean).map(escHtml).join(' · ')}</p>
    <p>プロジェクト ${escHtml(side.projectName??'記録なし')} ／ 変更理由 ${escHtml(side.reason|| (side.stage?'未入力':'記録なし'))}</p>
    ${rollup?`<p>${escHtml(rollup.version.name)} #${rollup.version.id} ／ 親 ${escHtml(side.parentName??'なし')} ／ 期日 ${escHtml(rollup.version.due||'未設定')}</p>`:'<p>この版に対象バージョンの記録はありません</p>'}
    ${rollup?.recorded?`<p>直接額 <strong>${mgBudgetAmount(rollup.directAmount)}</strong>　配下合計 <strong>${mgBudgetAmount(rollup.totalAmount)}</strong></p>`:'<p>予算カードは記録なし</p>'}
    <details open><summary>予算カード・資料</summary>${showList(rollup?.recorded?rollup.details:undefined,({card,versionName})=>
      `${escHtml(card.name)} · ${escHtml(versionName)} · ${escHtml(card.account??'')} · ${card.fiscalYear}年度${card.month?' '+card.month+'月':''} · ${mgBudgetAmount(card.amount)}<br>${escHtml(card.basis??'')} ${materials(card)}`)}</details>
    <details><summary>工程・所属・依存関係</summary>
      ${showList(versions,version=>`${escHtml(version.name)} #${version.id} ／ 親 ${escHtml(nameByVersion.get(version.parentVersionId)??(version.id===rollup?.version.id?side.parentName:undefined)??'なし')} ／ 期日 ${escHtml(version.due||'未設定')}`)}
      ${showList(rows,row=>`${issue(row.id)} ／ ${escHtml(taskValue('v',nameByVersion.get(row.v),'なし'))} ／ 親チケット ${taskValue('parent',row.parent?issue(row.parent):null,'なし')} ／ ${escHtml(taskValue('s',row.s))} 〜 ${escHtml(taskValue('d',row.d))}`)}
      <p>先行後続</p>${showList(relations,([from,to])=>issue(from)+' → '+issue(to))}
      <p>ブロック</p>${showList(blockRelations,edge=>issue(edge.from)+' → '+issue(edge.to))}
    </details>
    <details><summary>単価・工数・計算結果</summary>${showList(costs,row=>
      `${escHtml(row.date)} · ${row.kind==='act'?'実績':'予定'} · ${issue(row.issueId??'なし')} · ${row.hours}時間 × ${row.rate?mgBudgetAmount(row.rate.yenPerHour):'単価なし'} ＝ ${row.yen==null?'未算定':mgBudgetAmount(row.yen)}`)}</details>
    <details><summary>支払・配分</summary>${showList(payments,payment=>`${issue(payment.issueId)} · ${escHtml(payment.name)} · ${mgBudgetAmount(payment.amount)}
      ${payment.actual?` ／ 確定 ${mgBudgetAmount(payment.actual.amount)}`:''}
      ${payment.allocations?showList(payment.allocations,stage=>{
        const {active,amounts}=paymentAllocation.balance(stage);
        return `${escHtml(stage.name)} · ${escHtml(stage.serviceMonth)} · 支払予定 ${escHtml(stage.paidOn)}${showList(stage.lines,(line)=>
          `${escHtml(line.name)} · 予定 ${mgBudgetAmount(line.amount)}${active?' ／ 確定 '+mgBudgetAmount(amounts[stage.lines.indexOf(line)]):''}`)}`;
      }):''}
      ${Object.values(payment.references).map(issue).join('、')}`)}</details>
  </section>`;
}

function mgOpenBudgetRevisions(period,initialLeft){
  const store=Hub.budgets.revisions;
  const actor=Hub.who(), openedWorld=world;
  const catalog=store.versions();
  const versionOptions=catalog.map(version=>
    `<option value="${version.id}" ${version.id===period.versionId?'selected':''}>${escHtml(projects.find(p=>p.id===version.p)?.name??'')} · ${escHtml(version.name)}</option>`).join('');
  mgDialog('予算版の比較',`
    <button class="btn sm" type="button" data-revision-back>予実表へ戻る</button>
    <label class="mg-field">対象バージョン<select name="revisionVersion">${versionOptions}</select></label>
    <div class="mg-two">
      <label class="mg-field">比較元<select name="revisionLeft"></select></label>
      <label class="mg-field">比較先<select name="revisionRight"></select></label>
    </div>
    <button class="btn sm" type="button" data-revision-save>現在を予算版として保存</button>
    <div data-revision-result></div>`,null,null,{wide:true});
  const query=selector=>mgDialogEl.querySelector(selector);
  const target=query('[name=revisionVersion]'), left=query('[name=revisionLeft]'), right=query('[name=revisionRight]');
  const save=query('[data-revision-save]'), result=query('[data-revision-result]');
  const selected=()=>({...period,versionId:Number(target.value)});
  const project=()=>catalog.find(version=>version.id===Number(target.value))?.p;
  const sameContext=()=>Hub.who()===actor&&world===openedWorld;
  function draw(){
    if(!sameContext()){mgDialogEl.close();return;}
    const comparison=store.compare(left.value,right.value,selected());
    if(!comparison){result.textContent='比較できる版はありません';return;}
    const {delta}=comparison;
    const deltaText=amount=>amount==null?'比較不可':(BigInt(amount)>0?'＋':'')+mgBudgetAmount(amount);
    const number=count=>count==null?'比較不可':count+'件';
    result.innerHTML=`<p>比較先 − 比較元　直接額 ${deltaText(delta.directAmount)}　配下合計 ${deltaText(delta.totalAmount)}</p>
      <p>変更件数　カードの期間・科目・帰属 ${number(delta.cardPeriods)} ／ タスクの日程 ${number(delta.taskDates)} ／ タスクの構成 ${number(delta.taskStructure)} ／ バージョン ${number(delta.versionStructure)} ／ 先行後続 ${number(delta.relations)} ／ ブロック ${number(delta.blocks)}</p>
      <div class="mg-two">${mgBudgetRevisionSide(comparison.left)}${mgBudgetRevisionSide(comparison.right)}</div>`;
  }
  function populate(){
    const records=store.list(project());
    const picked=left.value||initialLeft;
    const rightId=right.value;
    const options='<option value="live">現在</option>'+records.map(({id,name,stage})=>
      `<option value="${escHtml(id)}">${escHtml(stage?budgetRevisions.stages[stage]+' · '+name:name)}</option>`).join('');
    left.innerHTML=options;right.innerHTML=options;
    left.value=picked==='live'||records.some(record=>record.id===picked)?picked:records[0]?.id??'live';
    right.value=records.some(record=>record.id===rightId)?rightId:'live';
    save.hidden=world!=='live'||!Hub.canManageVersions(project());
    draw();
  }
  target.onchange=populate;left.onchange=draw;right.onchange=draw;
  query('[data-revision-back]').onclick=()=>{
    const {versionId,fiscalYear,month}=selected();
    mgOpenBudgetRollup(versionId,{sheet:true,fiscalYear,monthNumber:month});
  };
  save.onclick=()=>{
    const projectId=project(), scope=selected();
    mgDialog('現在を予算版として保存',`
      <p>${escHtml(projects.find(item=>item.id===projectId)?.name??'')} 全体を保存します。</p>
      <label class="mg-field">段階<select name="stage">${Object.entries(budgetRevisions.stages).map(([key,label])=>`<option value="${key}">${label}</option>`).join('')}</select></label>
      <label class="mg-field">版の名前<input name="name" maxlength="100" required></label>
      <label class="mg-field">変更理由<textarea name="reason" rows="3" maxlength="500"></textarea></label>`,'保存',fields=>{
      if(!sameContext()||world!=='live')return mgDialogError('操作する状態が変わりました。画面を開き直してください');
      const saved=store.save({projectId,...Object.fromEntries(fields)});
      if(!saved)return mgDialogError('予算版を保存できませんでした。入力・権限・ブラウザの空き容量を確認してください');
      mgOpenBudgetRevisions(scope,saved.id);
      return false;
    });
  };
  populate();
}
