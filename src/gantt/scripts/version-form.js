
/* Shared version form and draft publication. The editable version catalog belongs to its world. */
const MG_VERSION_LABELS = {name:'名前',due:'期日',closed:'状態',description:'説明',parentVersionId:'親バージョン'};

function mgValidateVersionFields(value,excludeId=null,catalog=versions){
  if(!Number.isInteger(Number(value.p))||!Hub.canManageVersions(Number(value.p)))return 'このプロジェクトのバージョンを管理する権限がありません';
  const name=String(value.name||'').trim();
  if(!name)return 'バージョン名を入力してください';
  if(name.length>200)return 'バージョン名は200文字以内で入力してください';
  if(value.due){const d=new Date(value.due+'T00:00:00Z');if(!/^\d{4}-\d{2}-\d{2}$/.test(value.due)||!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==value.due)return '期日を正しい日付で入力してください';}
  if(catalog.some(v=>Number(v.id)!==Number(excludeId)&&Number(v.p)===Number(value.p)&&String(v.name).trim()===name))return '同じプロジェクトに同名のバージョンがあります';
  return budgetModel.parentError({...value,id:excludeId},catalog);
}

function mgOpenVersionForm({projectId,versionId,parentVersionId}={}){
  if(isSnap(world)){roToast();return false;}
  if(versionId!=null)return mgOpenVersionSummary(Number(versionId),{edit:true});
  const openedWorld=world,openedActor=Hub.who();
  const back=parentVersionId==null?undefined:()=>mgOpenVersionSummary(parentVersionId,{openedWorld,openedActor});
  const form=mgVersionEditor({projectId,parentVersionId});
  if(!form)return false;
  mgDialog(parentVersionId==null?'バージョン単票 · バージョンを追加':'バージョン単票 · 子バージョンを追加',
    form.body+`<section aria-label="配下のガント"><h3>配下のガント</h3></section>
      <section aria-label="予算"><h3>予算</h3><p>保存後に工程と予算を追加できます。</p></section>`,
    form.submit,fd=>{
      const id=form.save(fd);
      if(id!=null)mgOpenVersionSummary(id,{back});
      return false;
    },{versionSheet:true,onDismiss:back});
  return true;
}

function mgVersionEditor({version,projectId,parentVersionId}={}){
  const openedWorld=world,openedActor=Hub.who(),editing=Boolean(version);
  const writable=projects.filter(p=>Hub.canManageVersions(p.id));
  if(!writable.length){toast('バージョンを管理できるプロジェクトがありません');return null;}
  const selectedIssue=sel?byId[Number(String(sel).split(':')[0])]:null;
  const requestedProject=version?.p??(projectId==null?selectedIssue?.p:Number(projectId));
  if(requestedProject!=null&&!writable.some(p=>p.id===requestedProject)){toast('このプロジェクトのバージョンを管理する権限がありません');return null;}
  const project=writable.find(p=>p.id===requestedProject)||writable.find(p=>fst.p.includes(p.id))||writable[0];
  const current=editing?mgDeep(version):{p:project.id,name:'',due:null,closed:false,description:'',parentVersionId};
  const fixedProject=editing||parentVersionId!=null;
  const parentOptions=versions.filter(v=>v.p===current.p&&v.id!==current.id).map(v=>
    `<option value="${v.id}" ${v.id===current.parentVersionId?'selected':''}>${escHtml(v.name)}</option>`).join('');
  const body=`<div class="mg-version-attributes">
    <label class="mg-field">名前<input name="name" required maxlength="200" value="${escHtml(current.name)}"></label>
    ${editing?'':`<label class="mg-field">プロジェクト<select name="project" required ${fixedProject?'disabled':''}>${writable.map(p=>`<option value="${p.id}" ${p.id===current.p?'selected':''}>${escHtml(p.name)}</option>`).join('')}</select></label>`}
    ${fixedProject?`<label class="mg-field">親バージョン<select name="parentVersion"><option value="">なし</option>${parentOptions}</select></label>`:''}
    <div class="mg-two"><label class="mg-field">期日（任意）<input name="due" type="date" value="${escHtml(current.due||'')}"></label><label class="mg-field">状態<select name="status"><option value="open" ${current.closed?'':'selected'}>オープン</option><option value="closed" ${current.closed?'selected':''}>終了</option></select></label></div>
    <label class="mg-field">説明（任意）<textarea name="description" rows="3">${escHtml(current.description||'')}</textarea></label>
    </div>`;
  const submit=openedWorld==='draft'?(editing?'仮登録へ保存':'仮登録へ追加'):'保存';
  const fail=message=>{mgDialogError(message);return null;};

  function save(fields){
    if(world!==openedWorld||Hub.who()!==openedActor||isSnap(world))return fail('操作する状態が変わりました。画面を開き直してください');
    const value={
      p:fixedProject?current.p:Number(fields.get('project')),
      name:String(fields.get('name')||'').trim(),
      due:String(fields.get('due')||'').trim()||null,
      closed:fields.get('status')==='closed',
      description:String(fields.get('description')||''),
      parentVersionId:fields.get('parentVersion')?Number(fields.get('parentVersion')):null
    };
    const catalog=mgVersionsForWorld();
    const error=mgValidateVersionFields(value,editing?current.id:null,catalog);
    if(error)return fail(error);
    if(editing){
      const latest=catalog.find(v=>v.id===current.id);
      if(!latest||MG_VERSION_FIELDS.some(field=>mgVersionValue(latest,field)!==mgVersionValue(current,field))){
        return fail('バージョンの内容が更新されました。画面を開き直してください');
      }
    }
    let id=current.id;
    if(world==='draft'){
      if(!mgEnsureWorking())return fail(MG_DRAFT_SAVE_ERROR);
      Hub.checkpoint(editing?'仮登録のバージョンを編集':'仮登録へバージョン追加');
      if(editing)Object.assign(mgWorkingVersions.find(v=>v.id===id),value);
      else{
        id=Math.min(0,...mgWorkingVersions.map(v=>Number(v.id)||0))-1;
        mgWorkingVersions.push({...value,id,isNew:true});
      }
      if(!mgStoreWorking())return fail(MG_DRAFT_SAVE_ERROR);
      mgSyncVersionCatalog();
      mgUpdateFilterData();
    }else{
      const saved=editing?Hub.updateVersion(id,value):Hub.addVersion(value);
      if(!saved)return fail('保存できませんでした。内容と操作権限を確認してください');
      id=saved.id;
      mgReceive('version-saved');
    }
    if(!editing){
      if(!fst.p.includes(value.p))fst.p.push(value.p);
      let project=projects.find(p=>p.id===value.p);
      const seen=new Set();
      while(project&&!seen.has(project.id)){seen.add(project.id);collapsed.delete('p'+project.id);project=projects.find(p=>p.id===project.parent);}
    }
    for(let parent=value.parentVersionId;parent!=null;parent=versions.find(v=>v.id===parent)?.parentVersionId)collapsed.delete('v'+parent);
    render();
    renderFP();
    toast(world==='draft'?'バージョンを仮登録へ保存しました':'バージョンを保存しました');
    return id;
  }
  return {body,submit,save};
}

function mgCollectVersionChanges(){
  const live=new Map(mgLiveVersions().map(v=>[v.id,v])),base=new Map((mgBaseVersions||[]).map(v=>[v.id,v])),out=[];
  for(const r of mgWorkingVersions||[]){
    const b=base.get(r.id),current=live.get(r.id);
    if(r.isNew||r.id<0){out.push({kind:'version',id:r.id,field:'new',r:mgDeep(r),newValue:r.name,oldValue:'未登録',conflict:false});continue;}
    if(!b||!current)continue;
    for(const field of MG_VERSION_FIELDS){const proposed=mgVersionValue(r,field),original=mgVersionValue(b,field),now=mgVersionValue(current,field);if(proposed!==original&&proposed!==now)out.push({kind:'version',id:r.id,field,r:mgDeep(r),newValue:proposed,oldValue:now,baseValue:original,conflict:now!==original});}
  }
  return out;
}

function mgVersionDiffTable(a,b){
  const before=new Map(mgVersionsForWorld(b).map(v=>[v.id,v])),after=mgVersionsForWorld(a),out=[];
  for(const v of after){const old=before.get(v.id);if(!old){out.push({v,field:'追加',from:'未保存',to:v.name});continue;}for(const f of MG_VERSION_FIELDS)if(mgVersionValue(v,f)!==mgVersionValue(old,f))out.push({v,field:MG_VERSION_LABELS[f],from:f==='closed'?(old.closed?'終了':'オープン'):mgVersionValue(old,f),to:f==='closed'?(v.closed?'終了':'オープン'):mgVersionValue(v,f)});}
  for(const v of before.values())if(!after.some(x=>x.id===v.id))out.push({v,field:'範囲',from:'比較相手に存在',to:'この状態には未保存'});
  return out.length?`<h3>バージョンの差分</h3><table class="mg-diff"><thead><tr><th>バージョン・項目</th><th>${escHtml(ovLabel(b))}</th><th>${escHtml(WORLD[a].name)}</th></tr></thead><tbody>${out.map(i=>`<tr><td>${escHtml(i.v.name)}<br><b>${escHtml(i.field)}</b></td><td>${escHtml(mgFormat(i.from))}</td><td class="new">${escHtml(mgFormat(i.to))}</td></tr>`).join('')}</tbody></table>`:'';
}

function mgReviewDisplay(item,value,proposed=false){
  if(item.kind==='version'&&item.field==='closed')return value?'終了':'オープン';
  if(item.kind==='version'&&item.field==='parentVersionId')return mgVersionsForWorld(proposed?'draft':'live').find(v=>v.id===value)?.name||'なし';
  if(item.kind!=='version'&&item.field==='v'&&value)return mgVersionsForWorld(proposed?'draft':'live').find(v=>v.id===Number(value))?.name||'未設定';
  if(item.field==='p'&&value)return projects.find(p=>p.id===Number(value))?.name||String(value);
  return mgFormat(value);
}

function mgVersionUpdateSequence(patches){
  const catalog=new Map(mgState().versions.map(v=>[v.id,{...v}])),pending=[...patches].map(([id,patch])=>({id,patch})),plan=[];
  const occupied=(p,name,except)=>[...catalog.values()].some(v=>v.id!==except&&v.p===p&&v.name===name);
  let serial=0;
  while(pending.length){
    const index=pending.findIndex(({id,patch})=>{const v=catalog.get(id);return !Object.hasOwn(patch,'name')||!occupied(v.p,patch.name,id);});
    if(index>=0){const entry=pending.splice(index,1)[0];plan.push(entry);Object.assign(catalog.get(entry.id),entry.patch);continue;}
    // Name swaps need one temporary name inside the synchronous, rollback-protected batch.
    const id=pending[0].id,v=catalog.get(id);let name;
    do{name=`（変更処理中 ${id}-${++serial}）`;}while(occupied(v.p,name,id)||pending.some(x=>catalog.get(x.id).p===v.p&&x.patch.name===name));
    plan.push({id,patch:{name}});v.name=name;
  }
  return plan;
}

function mgKeepUnpublishedBudget(versionIds){
  const state=mgState(),actor=Hub.who(),plan=state.workingPlans[actor];
  const changes=budgetModel.changedCards(plan);
  if(!changes.length){delete state.workingPlans[actor];return;}
  const {versions:baseVersions,budgetCards:liveCards}=Hub.budgets.capture({type:'live'});
  const baseCards=new Map(liveCards.map(card=>[card.id,card]));
  const cards=new Map(baseCards);
  const versions=new Map(baseVersions.map(version=>[version.id,version]));
  const working=new Map(plan.versions.map(version=>[version.id,version]));
  function retainVersion(id){
    const resolved=versionIds.get(id)??id;
    if(!versions.has(resolved)&&working.has(id)){
      const version={...working.get(id)};
      versions.set(id,version);
      if(version.parentVersionId!=null)version.parentVersionId=retainVersion(version.parentVersionId);
    }
    return resolved;
  }
  for(const card of changes){
    const previous=plan.baseBudgetCards?.find(item=>item.id===card.id);
    if(previous)baseCards.set(card.id,previous);
    else baseCards.delete(card.id);
    cards.set(card.id,{...card,versionId:retainVersion(card.versionId)});
  }
  const currentRows=state.rows.filter(mgPermitted).map(mgClean);
  state.workingPlans[actor]={
    rows:currentRows,baseRows:mgDeep(currentRows),versions:[...versions.values()],baseVersions,
    budgetCards:[...cards.values()],baseBudgetCards:[...baseCards.values()],name:plan.name,baseAt:mgNow()
  };
}

function mgReviewWorkingWithVersions(){
  if(world!=='draft'){toast('本登録する仮登録を開いてください');return false;}
  if(!mgEnsureWorking())return toast(MG_DRAFT_SAVE_ERROR);
  const openedActor=Hub.who(),registered=new Map(liveRows.map(r=>[r.id,mgDeep(r)])),base=new Map((mgBaseRows||[]).map(r=>[r.id,r])),items=mgCollectVersionChanges();
  const blockChanges=mgDraftBlockChanges();
  for(const [operation,edges] of Object.entries(blockChanges)){
    for(const edge of edges)items.push({kind:'block',id:edge.to,field:'ブロック関係',edge,operation,
      r:{subject:`#${edge.from} → #${edge.to}`},oldValue:operation==='added'?'なし':'あり',newValue:operation==='added'?'追加':'削除'});
  }
  for(const r of mgWorkingRows){
    const b=base.get(r.id),current=registered.get(r.id);
    if(r.isNew){items.push({kind:'issue',id:r.id,field:'new',r:mgDeep(r),newValue:r.subject,oldValue:'未登録',conflict:false});continue;}
    if(!current||!b)continue;
    for(const field of MG_FIELDS.filter(f=>f!=='id')){const proposed=r[field]??null,original=b[field]??null,now=current[field]??null;if(JSON.stringify(proposed)!==JSON.stringify(original)&&JSON.stringify(proposed)!==JSON.stringify(now))items.push({kind:'issue',id:r.id,field,r:mgDeep(r),newValue:proposed,oldValue:now,baseValue:original,conflict:JSON.stringify(now)!==JSON.stringify(original)});}
  }
  if(!items.length)return toast('本登録へ反映する変更はありません');
  const blocked=i=>i.kind==='issue'&&i.field==='status'&&['承認待ち','差し戻し'].includes(i.newValue);
  const body=`<p class="mg-hint">変更した項目だけを本登録へ反映します。現在の値も変わっている項目は、どちらを残すか選択してください。${items.some(blocked)?'<br>復命・検収の状態は現在の単票から操作してください。':''}</p><table class="mg-diff"><thead><tr><th>対象・項目</th><th>現在の本登録</th><th>仮登録</th></tr></thead><tbody>${items.map((i,n)=>`<tr class="${i.conflict?'mg-conflict':''}"><td>${i.kind==='version'?`バージョン「${escHtml(i.r.name)}」`:`#${i.id} ${escHtml(i.r.subject)}`}<br><b>${escHtml(i.field==='new'?(i.kind==='version'?'新規バージョン':'新規チケット'):(i.kind==='version'?MG_VERSION_LABELS:MG_LABELS)[i.field]||i.field)}</b>${i.kind==='version'?'<br><small>'+escHtml(projects.find(p=>p.id===i.r.p)?.name||'')+'</small>':''}${i.conflict?'<br><small>保存後、現在の値も変更</small>':''}</td><td>${escHtml(mgReviewDisplay(i,i.oldValue))}</td><td><strong class="new">${escHtml(mgReviewDisplay(i,i.newValue,true))}</strong>${blocked(i)?'<div class="mg-flow-note">状態は反映対象外</div>':`<div class="mg-choice"><label><input type="radio" name="change${n}" value="mine" ${i.conflict?'':'checked'} required>案を反映</label><label><input type="radio" name="change${n}" value="live">現在を維持</label></div>`}</td></tr>`).join('')}</tbody></table>`;
  mgDialog('差分を確認して本登録',body,'選んだ変更を本登録',fd=>{
    if(world!=='draft'||Hub.who()!==openedActor)return mgDialogError('操作する状態が変わりました。差分を開き直してください');
    const selected=items.filter((i,n)=>!blocked(i)&&fd.get('change'+n)==='mine');
    if(!selected.length)return mgDialogError('反映する変更を選択してください');
    const issuePatches=new Map(),versionPatches=new Map(),news=[],versionNews=[],selectedBlocks=[];
    for(const i of selected){
      if(i.kind==='block'){selectedBlocks.push(i);continue;}
      if(i.field==='new'){(i.kind==='version'?versionNews:news).push(i.r);continue;}
      const current=(i.kind==='version'?mgState().versions:mgState().rows).find(r=>r.id===i.id),value=i.kind==='version'?mgVersionValue(current,i.field):(current?.[i.field]??null);
      if(!current||JSON.stringify(value)!==JSON.stringify(i.oldValue))return mgDialogError('本登録の内容が更新されました。閉じて差分を確認し直してください');
      const target=i.kind==='version'?versionPatches:issuePatches,patch=target.get(i.id)||{};patch[i.field]=i.newValue;target.set(i.id,patch);
    }
    const stagedNewIds=new Set(mgWorkingRows.filter(row=>row.isNew).map(row=>row.id));
    let nextCandidateId=Math.max(9000,...mgState().rows.map(row=>row.id),...stagedNewIds)+1;
    const candidateIds=new Map(news.map(row=>[row.id,nextCandidateId++]));
    const candidateRows=mgState().rows.map(row=>({...row,...issuePatches.get(row.id)}))
      .concat(news.map(row=>({...row,id:candidateIds.get(row.id),status:'新規'})));
    const removeKeys=new Set(selectedBlocks.filter(item=>item.operation==='removed').map(item=>mgBlockKey(item.edge)));
    const candidateBlocks=mgState().blockRelations.filter(edge=>!removeKeys.has(mgBlockKey(edge)));
    for(const {edge,operation} of selectedBlocks){
      if(operation!=='added')continue;
      if([edge.from,edge.to].some(id=>stagedNewIds.has(id)&&!candidateIds.has(id))){
        return mgDialogError('ブロック関係の対象となる新規チケットも反映対象に選んでください');
      }
      const candidate={...edge,from:candidateIds.get(edge.from)??edge.from,to:candidateIds.get(edge.to)??edge.to};
      if(candidateBlocks.some(current=>mgBlockKey(current)===mgBlockKey(candidate)))continue;
      const error=blockingRelations.addError(candidateRows,candidateBlocks,candidate.from,candidate.to);
      if(error)return mgDialogError(error);
      candidateBlocks.push(candidate);
    }
    const projectedVersions=mgDeep(mgState().versions).map(v=>({...v,...versionPatches.get(v.id)})).concat(versionNews);
    for(const v of [...versionNews,...projectedVersions.filter(v=>versionPatches.has(v.id))]){
      const error=mgValidateVersionFields(v,v.id,projectedVersions);if(error)return mgDialogError(error);
    }
    const validateIssue=(r,patch,isNew=false)=>{
      if(!r||(!isNew&&!Hub.canViewIssue(r.id)))return '変更するチケットの権限を確認してください';
      const target={...r,...patch},error=mgValidatePatch(r,patch,patch.status==='完了',{rows:candidateRows,edges:candidateBlocks});if(error)return error;
      if(!String(target.subject||'').trim())return 'チケットの題名を入力してください';
      if(!Hub.canViewProject(target.p))return 'チケットの登録先プロジェクトの権限を確認してください';
      if(target.v&&!projectedVersions.some(v=>v.id===target.v&&v.p===target.p))return target.v<0?'チケットの登録先となる仮バージョンも反映対象に選択してください':'チケットのバージョンとプロジェクトを確認してください';
      if(target.parent){const parent=news.find(n=>n.id===target.parent)||mgState().rows.find(n=>n.id===target.parent);if(!parent||parent.p!==target.p)return '親チケットも反映対象に選ぶか、同じプロジェクトの親チケットを指定してください';}
      return null;
    };
    for(const [id,patch] of issuePatches){const error=validateIssue(mgState().rows.find(r=>r.id===id),patch);if(error)return mgDialogError(error);}
    for(const row of news){const error=validateIssue({...row,isNew:true},{...row,status:'新規'},true);if(error)return mgDialogError(error);}
    // Resolve parents before their newly created children, including restored drafts.
    const sortedNews=[],pending=[...news],newIds=new Set(news.map(r=>r.id));
    while(pending.length){const index=pending.findIndex(r=>!newIds.has(r.parent)||sortedNews.some(p=>p.id===r.parent));if(index<0)return mgDialogError('新規チケットの親子関係が循環しています');sortedNews.push(pending.splice(index,1)[0]);}
    const parentUpdates=new Map([...versionPatches].filter(([,patch])=>Object.hasOwn(patch,'parentVersionId')).map(([id,patch])=>[id,patch.parentVersionId]));
    for(const v of versionNews)if(v.parentVersionId!=null)parentUpdates.set(v.id,v.parentVersionId);
    const versionUpdates=mgVersionUpdateSequence(new Map([...versionPatches].map(([id,{parentVersionId,...patch}])=>[id,patch]))),before=mgDeep(mgState()),versionIds=new Map(),issueIds=new Map();
    try{
      mgBatch('仮登録を本登録へ反映',()=>{
        for(const {id,patch} of versionUpdates)if(!Hub.updateVersion(id,patch))throw new Error('バージョンを更新できませんでした');
        for(const v of versionNews){const saved=Hub.addVersion({p:v.p,name:v.name,due:v.due,closed:v.closed,description:v.description});if(!saved)throw new Error('バージョンを追加できませんでした');versionIds.set(v.id,saved.id);}
        for(const id of parentUpdates.keys())if(id>0&&!Hub.updateVersion(id,{parentVersionId:null}))throw new Error('親バージョンを変更できませんでした');
        for(const [id,parent] of parentUpdates)if(parent!=null&&!Hub.updateVersion(versionIds.get(id)??id,{parentVersionId:versionIds.get(parent)??parent}))throw new Error('親バージョンを変更できませんでした');
        const resolve=(row)=>({...row,v:versionIds.get(row.v)??row.v,parent:issueIds.get(row.parent)??row.parent});
        for(const r of sortedNews){const saved=Hub.addIssue(resolve({...mgClean(r),id:undefined,isNew:undefined,status:'新規',done:r.done||0}));if(!saved)throw new Error('チケットを追加できませんでした');issueIds.set(r.id,saved.id);}
        for(const {edge,operation} of selectedBlocks.sort((a,b)=>Number(b.operation==='removed')-Number(a.operation==='removed'))){
          const from=operation==='added'?(issueIds.get(edge.from)??edge.from):edge.from;
          const to=operation==='added'?(issueIds.get(edge.to)??edge.to):edge.to;
          const exists=mgState().blockRelations.some(current=>current.from===from&&current.to===to);
          if(exists===(operation==='added'))continue;
          if(!Hub.editBlockRelation(from,to,operation==='removed'))throw new Error('ブロック関係を更新できませんでした');
        }
        const pendingPatches=new Map(issuePatches);
        while(pendingPatches.size){
          const next=[...pendingPatches].find(([id,patch])=>!todoIsClosed(patch.status)||!blockingRelations.completionError(mgState().rows,mgState().blockRelations,id));
          if(!next)throw new Error('未完了のブロック元があります');
          const [id,patch]=next;pendingPatches.delete(id);
          const resolved={...patch};
          if(Object.hasOwn(patch,'v'))resolved.v=versionIds.get(patch.v)??patch.v;
          if(Object.hasOwn(patch,'parent'))resolved.parent=issueIds.get(patch.parent)??patch.parent;
          if(!Hub.updateIssue(id,resolved,'仮登録を本登録へ反映',{deferBlockNotices:true}))throw new Error('チケットを更新できませんでした');
        }
        Hub.blockReleaseNotices(before.rows,before.blockRelations);
      });
    }catch(error){
      // The mock uses one synchronous in-memory state: restore it before notify listeners run.
      const state=mgState();Object.keys(state).forEach(k=>delete state[k]);Object.assign(state,before);Hub.save();Hub.notify('本登録の中断');mgReceive('publish-failed');return mgDialogError(`${error.message}。反映前へ戻しました。仮登録の内容は保持しています。`);
    }
    mgKeepUnpublishedBudget(versionIds);Hub.save();mgWorkingRows=null;mgBaseRows=null;mgWorkingVersions=null;mgBaseVersions=null;mgWorkingName='';mgBaseAt='';changed.clear();world='live';overlay='none';imDirty=false;mgReceive('published');Hub.notify('published');toast('選択した変更を本登録へ反映しました');return true;
  },{wide:true});
}

