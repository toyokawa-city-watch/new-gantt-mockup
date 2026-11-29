function mgOpenBudgetTemplates(initialProject){
  const store=Hub.budgets.templates;
  const actor=Hub.who();
  const visible=projects.filter(project=>Hub.canViewProject(project.id));
  const canWrite=visible.filter(project=>Hub.canManageVersions(project.id));
  const valid=()=>Hub.who()===actor&&world==='live';
  const projectOptions=(catalog,selected)=>catalog.map(project=>
    `<option value="${project.id}" ${project.id===selected?'selected':''}>${escHtml(project.name)}</option>`).join('');
  const templates=store.list();
  mgDialog('案件テンプレート',`
    <button class="btn sm" type="button" data-template-back>予実表へ戻る</button>
    <div class="mg-two">
      <label class="mg-field">元のプロジェクト<select name="sourceProject">${projectOptions(visible,initialProject)}</select></label>
      <label class="mg-field">範囲<select name="scope">
        <option value="project">プロジェクト全体</option><option value="version">バージョン配下</option>
        <option value="tree">親子のチケット</option><option value="issue">チケット1件</option>
      </select></label>
    </div>
    <label class="mg-field" data-template-target-field>元の対象<select name="sourceTarget"></select></label>
    <div data-template-summary></div>
    <label class="mg-field">テンプレート名<input name="templateName" maxlength="100"></label>
    <button class="btn sm" type="button" data-template-save>編集用コピーを保存</button>
    <hr>
    ${templates.length&&canWrite.length?`<label class="mg-field">保存済みテンプレート<select name="savedTemplate">
      ${templates.map(record=>`<option value="${escHtml(record.id)}">${escHtml(record.name)}</option>`).join('')}</select></label>
      <button class="btn sm" type="button" data-template-apply>適用内容を確認</button>`:
      `<p class="mg-empty">${templates.length?'管理できる作成先がありません':'保存済みの案件テンプレートはありません'}</p>`}`,
  null,null,{wide:true});
  const query=selector=>mgDialogEl.querySelector(selector);
  const project=query('[name=sourceProject]'), kind=query('[name=scope]'), target=query('[name=sourceTarget]');
  const summary=query('[data-template-summary]'), save=query('[data-template-save]');
  function drawScope(){
    const scope=store.scope(project.value,kind.value,target.value);
    save.disabled=!scope?.rowCount&&!scope?.versionCount;
    summary.innerHTML=scope?`<p>チケット ${scope.rowCount}件 ／ バージョン ${scope.versionCount}件</p>
      ${scope.cards.length?`<fieldset><legend>引き継ぐ概算と共通資料</legend>
        ${scope.cards.map(card=>`<div>
          <label><input type="checkbox" name="templateCard" value="${escHtml(card.id)}"> ${escHtml(card.name)} · ${mgBudgetAmount(card.amount)}</label>
          ${card.hasReference?`<label><input type="checkbox" name="templateMaterial" data-card="${escHtml(card.id)}" value="${escHtml(card.id)}" disabled> 共通の根拠・外部リンクを引き継ぐ</label>`:''}
          ${card.files.map((file,index)=>`<label><input type="checkbox" name="templateFile" data-card="${escHtml(card.id)}" value="${escHtml(card.id)}:${index}" disabled> 共通添付 ${escHtml(file)} を引き継ぐ</label>`).join('')}
        </div>`).join('')}</fieldset>`:''}`:'<p class="mg-empty">元の対象を選択してください</p>';
  }
  function drawTargets(){
    const scope=store.targets(project.value);
    const items=kind.value==='version'?scope.versions:scope.rows;
    query('[data-template-target-field]').hidden=kind.value==='project';
    target.innerHTML=kind.value==='project'?'':items.map(item=>
      `<option value="${item.id}">${escHtml(item.name??'#'+item.id+' '+item.subject)}</option>`).join('');
    drawScope();
  }
  project.onchange=drawTargets;kind.onchange=drawTargets;target.onchange=drawScope;
  summary.onchange=event=>{
    const card=event.target;
    if(card.name!=='templateCard')return;
    for(const material of summary.querySelectorAll('[data-card]')){
      if(material.dataset.card!==card.value)continue;
      material.disabled=!card.checked;
      if(!card.checked)material.checked=false;
    }
  };
  query('[data-template-back]').onclick=()=>mgOpenBudgetRollup(null,{sheet:true});
  save.onclick=()=>{
    if(!valid())return mgDialogError('操作する状態が変わりました');
    const data=new FormData(query('form'));
    const stored=store.save({ projectId:project.value, kind:kind.value, targetId:target.value,
      name:data.get('templateName'), cardIds:data.getAll('templateCard'), materialIds:data.getAll('templateMaterial'),
      fileIds:data.getAll('templateFile') });
    if(!stored)return mgDialogError('コピーを保存できませんでした。範囲、名前、ブラウザの空き容量を確認してください');
    mgOpenBudgetTemplateApply(stored.id, Number(project.value));
  };
  const apply=query('[data-template-apply]');
  if(apply)apply.onclick=()=>valid()&&mgOpenBudgetTemplateApply(query('[name=savedTemplate]').value,Number(project.value));
  drawTargets();
}

function mgOpenBudgetTemplateApply(id,initialProject){
  const store=Hub.budgets.templates, template=store.read(id), actor=Hub.who();
  const targets=projects.filter(project=>Hub.canManageVersions(project.id));
  if(!template||!targets.length){mgOpenBudgetTemplates(initialProject);return;}
  const defaults=template.defaults;
  const candidates=store.candidates();
  const people=Hub.getState().people;
  mgDialog('案件テンプレートの適用',`
    <button class="btn sm" type="button" data-template-back>案件テンプレートへ戻る</button>
    <p>${escHtml(template.name)} · チケット${template.rows.length}件、バージョン${template.versions.length}件、概算${template.cards.length}件</p>
    <div class="mg-two">
      <label class="mg-field">作成先プロジェクト<select name="projectId" required>${targets.map(project=>
        `<option value="${project.id}" ${project.id===initialProject?'selected':''}>${escHtml(project.name)}</option>`).join('')}</select></label>
      <label class="mg-field">担当<select name="assignee" required>${people.map(({name})=>
        `<option ${name===defaults.assignee?'selected':''}>${escHtml(name)}</option>`).join('')}</select></label>
      <label class="mg-field">基準日<input type="date" name="baseDate" value="${escHtml(defaults.baseDate)}" required></label>
      <label class="mg-field">会計年度<input type="number" name="fiscalYear" min="1" max="9999" value="${defaults.fiscalYear}" required></label>
      <label class="mg-field">概算の初期単価（円／時間）<input name="rate" type="number" min="1" step="1" value="${defaults.rate??''}"></label>
      <label class="mg-field">バージョン名に添える文字（空欄で年度）<input name="suffix" maxlength="60"></label>
    </div>
    ${template.rows.length?`<details><summary>チケットの件名と日程</summary>${template.rows.map(row=>
      `<label class="mg-field">元 #${row.id}（基準日から ${row.start??'未設定'} 〜 ${row.end??'未設定'} 日）<input name="subject-${row.id}" required maxlength="200" value="${escHtml(row.subject)}"></label>`).join('')}</details>`:''}
    ${template.cards.length?`<details><summary>概算の金額</summary>${template.cards.map(card=>
      `<label class="mg-field">${escHtml(card.name)}<input name="amount-${escHtml(card.id)}" inputmode="numeric" pattern="[0-9]+" value="${card.amount??''}"></label>`).join('')}</details>`:''}
    ${template.external.length?`<fieldset><legend>範囲外の依存先</legend>${template.external.map(ref=>
      `<label class="mg-field">元 #${ref.issueId} ${escHtml(ref.subject)}${template.relations.some(edge=>edge.type==='parent'&&edge.from===ref.issueId)?'（親・作成先内から選択）':''}
        <select name="connect-${escHtml(ref.key)}"><option value="">接続しない</option>
          ${candidates.map(row=>`<option value="${row.id}">#${row.id} ${escHtml(row.subject)}</option>`).join('')}
        </select></label>`).join('')}</fieldset>`:''}`,
  '新規作成',fields=>{
    if(Hub.who()!==actor||world!=='live')return mgDialogError('操作する状態が変わりました');
    const subjects=Object.fromEntries(template.rows.map(row=>[row.id,fields.get('subject-'+row.id)]));
    const amounts=Object.fromEntries(template.cards.map(card=>[card.id,fields.get('amount-'+card.id)]));
    const connections=Object.fromEntries(template.external.map(ref=>[ref.key,fields.get('connect-'+ref.key)]));
    try{
      const result=store.apply(id,{...Object.fromEntries(fields),subjects,amounts,connections});
      if(!result)return mgDialogError('ブラウザに保存できませんでした。空き容量を確認してください');
      mgReceive('budget-template');
      toast(`チケット${result.issueIds.length}件・バージョン${result.versionIds.length}件・概算${result.cardIds.length}件を作成しました`);
      return true;
    }catch(error){return mgDialogError(error.message);}
  },{wide:true});
  mgDialogEl.querySelector('[data-template-back]').onclick=()=>mgOpenBudgetTemplates(initialProject);
}
