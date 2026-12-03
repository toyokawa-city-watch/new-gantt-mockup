
/* Completed integration for the interactive mock; the parent is the source of truth. */
const MG_FIELDS = ['id','p','v','subject','status','who','requester','s','d','est','parent','tracker','category','priority','desc'];
// Save recorded timestamps with snapshots, but never treat them as editable plan changes.
const MG_READONLY_FIELDS = ['created_on','status_updated_on'];
const MG_LABELS = {subject:'題名',status:'状態',who:'担当者',requester:'依頼者',s:'開始日',d:'期日',est:'予定工数',v:'ユニット',parent:'親タスク',tracker:'トラッカー',category:'カテゴリ',priority:'優先度',desc:'説明',p:'プロジェクト'};
const MG_VERSION_FIELDS = ['name','due','closed','description','parentVersionId'];
let mgActor = Hub.who(), mgWorkingRows = null, mgBaseRows = null, mgWorkingVersions = null, mgBaseVersions = null, mgWorkingName = '', mgBaseAt = '', mgReceiving = false;
const mgDeep = o => JSON.parse(JSON.stringify(o));
function mgState(){return Hub.getState();}
function mgBlockRelations(){
  if(isSnap(world))return SNAPS[world].blockRelations;
  if(world==='draft')return mgState().workingPlans[Hub.who()]?.blockRelations??mgState().blockRelations;
  return mgState().blockRelations;
}
const mgBlockKey=edge=>edge.from+':'+edge.to;
function mgDraftBlockChanges(){
  const plan=mgState().workingPlans[Hub.who()];
  if(!plan?.blockRelations)return {added:[],removed:[]};
  const base=new Set((plan.baseBlockRelations||[]).map(mgBlockKey));
  const current=new Set(plan.blockRelations.map(mgBlockKey));
  return {added:plan.blockRelations.filter(edge=>!base.has(mgBlockKey(edge))),
    removed:(plan.baseBlockRelations||[]).filter(edge=>!current.has(mgBlockKey(edge)))};
}
function mgBlockers(id){
  return blockingRelations.blockers(isSnap(world)?rows:world==='draft'?mgState().rows.filter(row=>!byId[row.id]).concat(rows):mgState().rows,mgBlockRelations(),id);
}
function mgBlockReason(id){
  const pending=mgBlockers(id);
  return pending.length?`ブロック中（${pending.length}件） ${pending.filter(mgPermitted).map(row=>'#'+row.id).join('、')}`:'';
}
function mgBlockPanel(id,readOnly){
  const edges=mgBlockRelations();
  if(!edges)return '<section class="im-block"><h3>ブロック関係</h3><p class="im-empty">記録なし</p></section>';
  const section=(inbound,title)=>{
    const related=edges.filter(edge=>(inbound?edge.to:edge.from)===id);
    const links=related.map(edge=>{
      const other=byId[inbound?edge.from:edge.to];
      const source=byId[edge.from];
      return other?`<div class="im-block-edge">${relatedIssueButton(other)}<span>${todoIsClosed(source?.status)?'解消済み':'🔒 未解消'}</span>
        ${readOnly?'':`<button type="button" class="btn sm" data-block-remove="${edge.from}:${edge.to}">関係を削除</button>`}</div>`:'<p class="im-empty">参照できないタスク</p>';
    }).join('');
    const options=rows.filter(row=>row.id!==id).map(row=>`<option value="${row.id}">#${row.id} ${escHtml(row.subject)}</option>`).join('');
    return `<section class="im-block"><h3>${title}</h3>${links||'<p class="im-empty">関係はありません</p>'}
      ${readOnly?'':`<div class="im-block-add"><select aria-label="${title}"><option value="">タスクを選択</option>${options}</select>
      <button type="button" class="btn sm" data-block-add="${inbound?'in':'out'}">追加</button></div>`}</section>`;
  };
  return `<section class="im-block"><h3>ブロック関係</h3><div class="im-related-grid im-block-grid">
    ${section(true,'このタスクの完了を妨げているタスク')}
    ${section(false,'このタスクが完了を妨げているタスク')}</div></section>`;
}
const mgBatch = (label,fn) => typeof Hub.batch==='function' ? Hub.batch(label,fn) : fn();
function mgPermitted(r){return !!r&&(Hub.canViewIssue(r.id)||(r.isNew&&Hub.canViewProject(r.p)));}
const mgClean = r => {const o={...r};delete o.snap;return o;};
const mgNow = () => new Date().toISOString();
function mgReadDate(value){
  if(value instanceof Date)return value;
  const text=String(value||'').trim();
  // ISO storage includes its zone. Existing wall-clock journal text is Japanese time.
  if(/(?:Z|[+-]\d{2}:?\d{2})$/i.test(text))return new Date(text);
  const m=text.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[ T](\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?$/);
  if(!m)return new Date(NaN);
  const pad=v=>String(v||'0').padStart(2,'0');
  return new Date(`${m[1]}-${pad(m[2])}-${pad(m[3])}T${pad(m[4])}:${pad(m[5])}:${pad(m[6])}+09:00`);
}
function mgDateLabel(value){
  const date=mgReadDate(value);
  if(Number.isNaN(date.getTime()))return String(value||'').slice(0,16);
  const parts=Object.fromEntries(new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).formatToParts(date).map(p=>[p.type,p.value]));
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}`;
}
const mgJournalStamp=()=>new Date().toLocaleString('ja-JP',{timeZone:'Asia/Tokyo',hour12:false});
const mgWorldType = () => world === 'live' ? 'live' : world === 'draft' ? 'working' : SNAPS[world]?.type === 'draft' ? 'draft' : 'history';
const mgTime = n => n == null ? '' : `${String(Math.floor(Number(n)/60)).padStart(2,'0')}:${String(Math.round(Number(n)%60)).padStart(2,'0')}`;
const mgMinutes = v => typeof v === 'number' ? v : /^\d\d?:\d\d$/.test(v||'') ? Number(v.split(':')[0])*60+Number(v.split(':')[1]) : Number(v);

function mgRebuildSnapshots(){
  Object.keys(SNAPS).forEach(k=>delete SNAPS[k]);
  Object.keys(SCENARIOS).forEach(k=>delete SCENARIOS[k]);
  Object.keys(WORLD).filter(k=>!['live','draft'].includes(k)).forEach(k=>delete WORLD[k]);
  WORLD.live={name:'現在（本登録）',dot:'',sub:'現在の業務情報。変更は保存時に反映'};
  WORLD.draft={name:'仮登録',dot:'draft',sub:'編集中の変更。本登録するまで現在は変わらない'};
  const st=mgState();
  for(const [type,records] of [['draft',st.drafts||[]],['history',st.histories||[]]]){
    for(const rec of records){
      if(type==='draft' && rec.by && rec.by!==Hub.who())continue;
      if(rec.budgetRevision && !Hub.canViewProject(rec.budgetRevision.projectId))continue;
      const key=(type==='draft'?'d_':'h_')+String(rec.id);
      const rs=(rec.rows||[]).filter(mgPermitted).map(mgClean);
      const savedVersions=(rec.versions||[]).filter(v=>Hub.canViewProject(v.p));
      SNAPS[key]={...rec,type,rows:rs,versions:mgDeep(savedVersions),date:mgDateLabel(rec.savedAt||TODAY).slice(0,10),p:[...new Set([...rs.map(r=>r.p),...savedVersions.map(v=>v.p)])],vdue:Object.fromEntries(savedVersions.map(v=>[v.id,v.due])),availableFields:rec.availableFields||Object.keys(rs[0]||{})};
      WORLD[key]={name:`${type==='draft'?'ドラフト':'履歴'}「${rec.name}」`,dot:type==='draft'?'sc':'snap',sub:`${mgDateLabel(rec.savedAt)} ${rec.by||''}・保存内容を参照`};
    }
  }
}
function mgRestoreWorking(){
  const buf=mgState().workingPlans?.[Hub.who()];
  if(buf){mgWorkingRows=mgDeep(buf.rows||[]).filter(mgPermitted).map(mgClean);mgBaseRows=mgDeep(buf.baseRows||[]).filter(mgPermitted).map(mgClean);mgWorkingVersions=mgDeep(buf.versions||mgLiveVersions()).filter(v=>Hub.canViewProject(v.p));mgBaseVersions=mgDeep(buf.baseVersions||mgLiveVersions()).filter(v=>Hub.canViewProject(v.p));mgWorkingName=buf.name||'';mgBaseAt=buf.baseAt||'';}
  else{mgWorkingRows=null;mgBaseRows=null;mgWorkingVersions=null;mgBaseVersions=null;mgWorkingName='';mgBaseAt='';}
}
const MG_DRAFT_SAVE_ERROR='仮登録をこのブラウザに保存できませんでした。空き容量を確認してください';
function mgSaveWorkingPlan(plan){
  const plans=mgState().workingPlans,actor=Hub.who(),previous=plans[actor];
  plans[actor]=plan;
  if(Hub.save()!==false)return true;
  if(previous)plans[actor]=previous;
  else delete plans[actor];
  return false;
}
function mgFreshWorkingPlan(){
  const {versions,budgetCards}=Hub.budgets.capture({type:'live'});
  return {
    rows:liveRows.map(mgClean),baseRows:liveRows.map(mgClean),versions,baseVersions:mgDeep(versions),
    projects:mgCapturedProjects(), payments:Hub.payments.capture(),
    budgetCards,baseBudgetCards:mgDeep(budgetCards),activityCosts:Hub.costs.capture({type:'live'}),name:'',baseAt:mgNow()
  };
}
function mgCapturedProjects(){
  return mgState().projects.filter(project=>Hub.canViewProject(project.id)).map(({id,name,parent})=>({id,name,parent}));
}
function mgEnsureWorking(){
  if(mgWorkingRows)return true;
  if(!mgSaveWorkingPlan(mgFreshWorkingPlan()))return false;
  mgRestoreWorking();
  return true;
}
function mgStoreWorking(){
  if(!mgWorkingRows)return false;
  const st=mgState();st.workingPlans=st.workingPlans||{};
  const plan=st.workingPlans[Hub.who()];
  const budgetCards=plan?.budgetCards??Hub.budgets.capture({type:'live'}).budgetCards;
  const baseBudgetCards=plan?.baseBudgetCards??mgDeep(budgetCards);
  if(mgSaveWorkingPlan({...plan,budgetCards,baseBudgetCards,rows:mgDeep(mgWorkingRows.map(mgClean)),baseRows:mgDeep(mgBaseRows||[]),versions:mgDeep(mgWorkingVersions||[]),baseVersions:mgDeep(mgBaseVersions||[]),name:mgWorkingName,baseAt:mgBaseAt}))return true;
  mgReceive('draft-save-failed');
  toast(MG_DRAFT_SAVE_ERROR);
  return false;
}
function mgDraftBudgetChanges(){return budgetModel.changedCards(mgState().workingPlans[Hub.who()]).filter(card=>Hub.canViewProject(card.projectId));}
function mgLiveVersions(){return (mgState().versions||[]).filter(v=>Hub.canViewProject(v.p));}
function mgVersionsForWorld(w=world){return w==='draft'?(mgWorkingVersions||mgLiveVersions()):isSnap(w)?(SNAPS[w].versions||[]):mgLiveVersions();}
function mgSyncVersionCatalog(){versions.splice(0,versions.length,...mgDeep(mgVersionsForWorld()));}
function mgVersionValue(v,f){return f==='closed'?!!v?.[f]:['due','parentVersionId'].includes(f)?(v?.[f]??null):String(v?.[f]||'');}
function mgVersionChangeCount(){const base=new Map((mgBaseVersions||[]).map(v=>[v.id,v]));return (mgWorkingVersions||[]).filter(v=>!base.has(v.id)||MG_VERSION_FIELDS.some(f=>mgVersionValue(v,f)!==mgVersionValue(base.get(v.id),f))).length;}
function mgRebuildChanges(){
  changed.clear();if(!mgWorkingRows)return;
  const bas=new Map((mgBaseRows||[]).map(r=>[r.id,r]));
  for(const r of mgWorkingRows){const b=bas.get(r.id);if(!b)continue;for(const f of MG_FIELDS){if(f==='id')continue;if(JSON.stringify(r[f]??null)!==JSON.stringify(b[f]??null)){const col=NAMES[f]||({est:'estimated_hours',v:'fixed_version'})[f]||f;changed.set(r.id+':'+col,{id:r.id,f,raw:b[f]??null,label:String(b[f]??'未設定')});}}}
}
function mgReadJournals(){
  Object.keys(JOURNALS).forEach(k=>delete JOURNALS[k]);
  const legacyFeed=!Hub.inbox, list=legacyFeed?[]:null;
  const reads=legacyFeed?(mgState().notificationReads?.[Hub.who()]||[]):[];
  for(const id of Object.keys(mgState().journals||{})){
    if(!Hub.canViewIssue(Number(id)))continue;
    const r=liveRows.find(x=>x.id===Number(id));if(!r)continue;
    const visible=Hub.issueHistory(id);
    JOURNALS[id]=[...visible].sort((a,b)=>mgReadDate(a.at)-mgReadDate(b.at)).map(j=>[j.by||'利用者',mgDateLabel(j.at),j.action||'',j.text||'',j.changes||'',j.comment]);
    if(legacyFeed)visible.forEach((j,i)=>{const key=j.uid||`${id}_${i}`;list.push({id:String(key),tab:j.action==='変更'?'updates':'comments',issueId:Number(id),projId:r.p,user:j.by||'利用者',action:j.action||'コメント',time:mgDateLabel(j.at),unread:j.by!==Hub.who()&&!reads.includes(String(key)),excerpt:j.text||'',changes:[],at:j.at||''});});
  }
  if(legacyFeed)NOTIFS.splice(0,NOTIFS.length,...list.sort((a,b)=>(mgReadDate(b.at).getTime()||0)-(mgReadDate(a.at).getTime()||0)));
  else NOTIFS.length=0;
}
function mgReadWork(){
  Object.keys(WORK).forEach(k=>delete WORK[k]);
  for(const e of mgState().entries||[]){
    if(!e.id || !Hub.canViewIssue(Number(e.id)))continue;
    const d=String(e.date||'');if(!/^\d{4}-\d{2}-\d{2}$/.test(d))continue;
    const a=mgMinutes(e.s),b=mgMinutes(e.e);const hrs=Number.isFinite(a)&&Number.isFinite(b)?Math.max(0,b-a)/60:Number(e.duration??e.hours??0);
    const row=[`${Number(d.slice(5,7))}/${Number(d.slice(8,10))}`,'日月火水木金土'[new Date(d+'T00:00:00Z').getUTCDay()],Number.isFinite(a)?mgTime(a):null,Number.isFinite(b)?mgTime(b):null,e.kind==='act'?'act':'plan',e.cat||'未分類',e.t||'',hrs,e.user||Hub.who()];
    (WORK[e.id]||(WORK[e.id]=[])).push(row);
  }
}
function mgRefreshImportTargets(){
  const p=Number(document.getElementById('impProj')?.value);
  const version=document.getElementById('impVer'),parent=document.getElementById('impParent');
  if(version){const previous=version.value;version.innerHTML='<option value="">なし</option>'+versions.filter(v=>v.p===p).map(v=>`<option value="${v.id}">${escHtml(v.name)}</option>`).join('');if([...version.options].some(o=>o.value===previous))version.value=previous;}
  if(parent){const previous=parent.value;parent.innerHTML='<option value="">親なし</option>'+liveRows.filter(r=>r.p===p&&Hub.canViewIssue(r.id)).map(r=>`<option value="${r.id}">#${r.id} ${escHtml(r.subject)}</option>`).join('');if([...parent.options].some(o=>o.value===previous))parent.value=previous;}
}
function mgUpdateFilterData(){
  FDEF.assigned_to_id.options=opt([['me','<< 自分 >>'],...Object.keys(people).map(n=>[n,n]),['','未割当']]);
  FDEF.requester_id.options=opt([['me','<< 自分 >>'],...Object.keys(people).map(n=>[n,n])]);
  FDEF.fixed_version_id.options=opt(versions.map(v=>[v.id,v.name]));
  FDEF.status_id.options=opt(Object.keys(statuses));
  syncSelectedProjects();
  const ip=document.getElementById('impProj');if(ip){const current=ip.value;ip.innerHTML=projects.filter(p=>Hub.canEditProject(p.id)).map(p=>`<option value="${p.id}">${escHtml(p.name)}</option>`).join('');if(Hub.canEditProject(Number(current)))ip.value=current;ip.onchange=mgRefreshImportTargets;mgRefreshImportTargets();}
}
function mgReceive(reason){
  if(reason==='予算の表示単位')return;
  if(mgReceiving)return;mgReceiving=true;
  try{
    const actorChanged=mgActor!==Hub.who();
    if(actorChanged){if(mgDialogEl.open)mgDialogEl.close();if(mdl.open)closeIssue();mgActor=Hub.who();ME=mgActor;world='live';overlay='none';modalId=null;mdl.classList.remove('open');mdl.setAttribute('aria-hidden','true');checked.clear();}
    if (actorChanged) restoreFilterViews();
    const st=mgState();
    const avatar=document.querySelector('header.app .avatar');if(avatar){avatar.textContent=Hub.who().split(' ')[0];avatar.title=Hub.who();}
    Object.keys(people).forEach(k=>delete people[k]);(st.people||[]).forEach(p=>people[p.name]=p.color||'#64748b');
    projectCatalog = ganttProjectCatalog(st.projects || [], Hub.canViewProject);
    projects.splice(0,projects.length,...projectCatalog.filter(project => !project.organizingFolder));
    (st.rows||[]).filter(mgPermitted).forEach(r=>{if(r.tracker&&!TRACKERS.includes(r.tracker))TRACKERS.push(r.tracker);if(r.category&&!CATEGORIES.includes(r.category))CATEGORIES.push(r.category);});
    FDEF.tracker_id.options=opt(TRACKERS);
    liveRows.splice(0,liveRows.length,...(st.rows||[]).filter(mgPermitted).map(r=>({...r,est:r.est==null?null:Number(r.est),done:Number(r.done||0)})));
    LIVE_RELS.splice(0,LIVE_RELS.length,...(st.relations||[]).map(r=>Array.isArray(r)?[...r]:[r.from,r.to]));
    mgRestoreWorking();mgRebuildSnapshots();mgReadWork();mgReadJournals();
    mgRebuildChanges();
    if(world==='draft'&&!mgEnsureWorking()){world='live';toast(MG_DRAFT_SAVE_ERROR);}
    if(world==='draft'){rows=mgWorkingRows;rels=LIVE_RELS;}
    else if(isSnap(world)){rows=snapRows(world);rels=SNAPS[world].relations||[];}
    else{world='live';rows=liveRows;rels=LIVE_RELS;}
    mgSyncVersionCatalog();mgUpdateFilterData();mode=world==='draft'?'draft':'immediate';byId=Object.fromEntries(rows.map(r=>[r.id,r]));
    if (reason === 'snapshot' && !actorChanged) mgRenderSnapshot();
    else render();
    renderFP();renderNotifPane();
    if(reason!=='issue-todos' && modalId && !mgIssueHasEdits() && !imNewContext){const current=byId[modalId];if(current){imSheetExpected={...current};const left=imLeftTab,jtab=imJournalTab,kind=wlKind;const [s,d]=kids(current.id).length?span(current):[current.s,current.d];imDraft={...current,who:current.who||'未割当',requester:current.requester||Hub.who(),s:s||'',d:d||'',est:current.est??'',done:current.done??0,v:current.v||'',desc:current.desc||''};imLeftTab=left;imJournalTab=jtab;wlKind=kind;renderIssue();}else closeIssue();}
  }finally{mgReceiving=false;}
}

// Each context owns its row array. Merely viewing a saved record never writes to live data.
dsOf=function(w){if(w==='live')return mgDeep(liveRows);if(w==='draft')return mgDeep(mgWorkingRows||liveRows);if(isSnap(w))return snapRows(w);return [];};
overlayOptions=function(){return [['none','なし'],...['live','draft',...Object.keys(SNAPS)].filter(k=>k!==world && (k!=='draft'||mgWorkingRows)).map(k=>[k,WORLD[k].name])];};
setWorld=function(w){
  if(w!=='live'&&w!=='draft'&&!isSnap(w))w='live';
  if(w==='draft'&&!mgEnsureWorking()){toast(MG_DRAFT_SAVE_ERROR);return false;}
  if(world==='draft'&&!mgStoreWorking())return false;
  checked.clear();sel=null;pickedBar=null;world=w;mode=w==='draft'?'draft':'immediate';
  if(w==='draft'){rows=mgWorkingRows;rels=LIVE_RELS;draftAt=mgDateLabel(mgBaseAt);if(overlay==='none')overlay='live';}
  else if(isSnap(w)){rows=snapRows(w);rels=SNAPS[w].relations||[];if(overlay===w)overlay='none';}
  else{rows=liveRows;rels=LIVE_RELS;if(overlay==='live')overlay='none';}
  mgSyncVersionCatalog();mgUpdateFilterData();byId=Object.fromEntries(rows.map(r=>[r.id,r]));mgRebuildChanges();closePop();render();renderFP();
  if(modalId){if(imNewContext){closeIssue();}else{imDirty=false;openIssue(modalId);}}
  return true;
};
syncWorld=function(){
  const saved=isSnap(world),W=WORLD[world]||WORLD.live;
  document.getElementById('worldName').textContent=W.name;
  document.getElementById('worldDot').className='wdot '+W.dot;
  const ro=document.getElementById('roTag');ro.hidden=!saved;ro.textContent='保存内容・読むだけ';
  let provenance=world==='live'?`${Hub.who()}・現在の業務情報`:world==='draft'?(mgWorkingName?`「${mgWorkingName}」から再開・未反映`:'未反映の変更を編集中'):`${mgDateLabel(SNAPS[world].savedAt)}・${SNAPS[world].by||''}`;
  document.getElementById('prov').textContent=provenance;
  document.getElementById('ovName').textContent=ovLabel(overlay);
  document.getElementById('ovBtn').classList.toggle('on',overlay!=='none');
  document.getElementById('addBtn').disabled=saved;
  document.body.classList.toggle('readonly',saved);document.body.classList.toggle('drafting',world==='draft');document.body.classList.toggle('scenario',saved&&SNAPS[world].type==='draft');
  document.querySelectorAll('.seg.mode button').forEach(x=>x.classList.toggle('on',!saved&&x.dataset.mode===mode));
  const load=document.getElementById('mgLoadPlan');if(load)load.hidden=!saved;
  const save=document.getElementById('mgSavePlan');if(save){save.hidden=saved;save.textContent=world==='draft'?'ドラフト保存':'履歴を保存';}
  const diff=document.getElementById('mgDiffPlan');if(diff)diff.hidden=overlay==='none';
};
syncDraft=function(){
  const added=(mgWorkingRows||[]).filter(r=>r.isNew).length,ids=new Set([...changed.values()].map(c=>c.id)),versionCount=mgVersionChangeCount();
  const blockChanges=mgDraftBlockChanges(),blockCount=blockChanges.added.length+blockChanges.removed.length,budgetCount=mgDraftBudgetChanges().length,n=ids.size+added+versionCount+blockCount+budgetCount;
  document.getElementById('dgroup').hidden=world!=='draft';
  document.getElementById('draftcount').textContent=n?`変更${ids.size}・追加${added}${versionCount?'・ユニット'+versionCount:''}${blockCount?'・ブロック関係'+blockCount:''}${budgetCount?'・予算カード'+budgetCount:''}`:'変更なし';
  document.getElementById('staleBtn').hidden=true;
  const badge=document.getElementById('modeBadge');badge.hidden=!n;badge.textContent=n;badge.title=`仮登録の変更 ${n}件`;
};
function mgValidatePatch(r,patch,workflow=false,projected=null){
  if(!Hub.canEditProject(r.p)||(patch.p!=null&&!Hub.canEditProject(patch.p)))return 'このプロジェクトのタスクは閲覧専用です';
  if(patch.status==='完了'&&r.status!=='完了'){
    const error=projected
      ?blockingRelations.completionError(projected.rows,projected.edges,r.id,Hub.canViewIssue)
      :mgBlockers(r.id).length&&mgBlockReason(r.id)+'のため、完了できません';
    if(error)return error;
  }
  if(patch.status==='完了' && r.status!=='完了' && Hub.issueTodos.hasOpen(r.id))return '未完了のTODOがあるため、タスクを完了できません';
  if(patch.requester!==undefined && !patch.requester)return '依頼者を選択してください';
  if(patch.requester!==undefined&&patch.requester!==r.requester&&r.requester!==Hub.who()&&!r.isNew)return '依頼者の変更は現在の依頼者が行います';
  if(r.status==='承認待ち' && patch.requester!==undefined && patch.requester!==r.requester)return '検収待ちの依頼者は変更できません';
  if(!workflow&&patch.status!==undefined&&patch.status!==r.status){
    if(['承認待ち','差し戻し','完了'].includes(patch.status)||r.status==='承認待ち')return '復命・承認・差し戻しはタスク単票の状態更新で行います';
  }
  const s=patch.s===undefined?r.s:patch.s,d=patch.d===undefined?r.d:patch.d;
  if(s&&d&&s>d)return '開始日が期日より後になっています';
  if(patch.est!==undefined&&patch.est!==null&&Number(patch.est)<0)return '予定工数は0以上で入力してください';
  return null;
}
apply=function(list,msg){
  if(isSnap(world)){roToast();return false;}
  const executionCompletion=list.length===1 && list[0][1].status==='完了' &&
    byId[list[0][0]]?.status!=='完了' && Hub.issueExecutionCheck(list[0][0]).rows;
  if(executionCompletion){
    if(world!=='live'){toast('執行の確定は本登録で実行してください');return false;}
    return Hub.completeIssueExecution(list[0][0]);
  }
  const changes=[];
  for(const [id,patch] of list){const r=byId[id];if(!r)continue;const error=mgValidatePatch(r,patch);if(error){toast(error);return false;}const diff=Object.fromEntries(Object.entries(patch).filter(([k,v])=>JSON.stringify(r[k]??null)!==JSON.stringify(v??null)));if(Object.keys(diff).length)changes.push([id,diff]);}
  if(!changes.length)return true;
  if(world==='draft'){
    Hub.checkpoint(msg||'仮登録の変更');for(const [id,patch] of changes)Object.assign(byId[id],patch);mgWorkingRows=rows;mgRebuildChanges();if(!mgStoreWorking())return false;render();toast(msg||'仮登録へ保存しました',true);return true;
  }
  let ok=true;mgBatch(msg||'タスクを更新',()=>{for(const [id,patch] of changes){if(Hub.updateIssue(id,patch,msg||'タスクを更新')===false)ok=false;}});
  mgReceive('local-issue');if(ok)toast(msg||'保存しました');return ok;
};

const mgOriginalVisibleRows=visibleRows;
visibleRows=function(){
  if(order==='person')return mgOriginalVisibleRows();
  const out=[],FS=fsets(),visible=id=>FS.match.has(id)||FS.ctx.has(id),included=new Set(),pmap=new Map(projects.map(p=>[p.id,p]));
  for(const p of projects.filter(p=>fst.p.includes(p.id)&&(!isSnap(world)||SNAPS[world].p.includes(p.id)))){
    let current=p;const seen=new Set();while(current&&!seen.has(current.id)){seen.add(current.id);included.add(current.id);current=pmap.get(current.parent);}
  }
  const parentInProject = row => byId[row.parent]?.p === row.p ? byId[row.parent] : null;
  const matchedPaths = new Set();
  for (const row of rows) {
    if (!visible(row.id)) continue;
    for (let current = row; current && !matchedPaths.has(current.id); current = parentInProject(current)) {
      matchedPaths.add(current.id);
    }
  }
  const walkIssue=(r,hidden)=>{const show=visible(r.id);if(!hidden&&show)out.push({kind:'issue',r,key:'i'+r.id,ctx:FS.ctx.has(r.id)});kids(r.id).filter(child=>child.p===r.p).forEach(k=>walkIssue(k,hidden||(show&&isRowCollapsed('i'+r.id))));};
  const visited=new Set();
  const walkProject=(p,hidden)=>{
    if(visited.has(p.id)||!included.has(p.id))return;visited.add(p.id);
    const key='p'+p.id;if(!hidden)out.push({kind:'project',p,key});
    const folded=hidden||isRowCollapsed(key);
    if(!folded&&fst.p.includes(p.id)){
      const projectRows = rows.filter(row => row.p === p.id);
      const roots = projectRows.filter(row => !parentInProject(row));
      const projectVersions = versions.filter(version => version.p === p.id);
      for (const version of projectVersions) {
        const versionRoots = roots.filter(row => row.v === version.id);
        if (!FS.all && projectRows.some(row => row.v === version.id) && !versionRoots.some(row => matchedPaths.has(row.id))) continue;
        const versionKey = 'v' + version.id;
        out.push({kind:'version', v:version, key:versionKey});
        if (!isRowCollapsed(versionKey)) versionRoots.forEach(row => walkIssue(row, false));
      }
      roots.filter(row => !projectVersions.some(version => version.id === row.v)).forEach(row => walkIssue(row, false));
    }
    projects.filter(c=>c.parent===p.id).forEach(c=>walkProject(c,folded));
  };
  projects.filter(p=>!p.parent||!pmap.has(p.parent)).forEach(p=>walkProject(p,false));
  projects.filter(p=>included.has(p.id)&&!visited.has(p.id)).forEach(p=>walkProject(p,false));
  return out;
};
const mgOriginalRender=render;
render=function(){mgOriginalRender();const btn=document.getElementById('mgAssignBtn');if(btn)btn.hidden=!(order==='person'||checked.size);};
const mgOriginalCell=cellHtml;
cellHtml=function(r,c){
  if(c==='requester')return r.requester?`<span class="who"><i style="background:${people[r.requester]||'#64748b'}">${escHtml(r.requester[0])}</i>${escHtml(r.requester)}</span>`:'<span class="muted">未設定</span>';
  const value=mgOriginalCell(r,c);
  if(c==='status_updated_on' && (!r.snap || SNAPS[world]?.availableFields?.includes(c))){
    const baseRows=world==='draft'?mgBaseRows:SNAPS[world]?.type==='draft'?SNAPS[world].baseRows:null;
    const base=baseRows?.find(b=>Number(b.id)===Number(r.id));
    if(r.isNew || (base && base.status!==r.status))return '<span class="muted" title="仮登録の状態変更日時は本登録時に確定します">—</span>';
  }
  if(c==='assigned_to'&&!r.who&&!isSnap(world))return value+`<button class="mg-assign-link" type="button" data-mg-assign="${r.id}">割当</button>`;
  return value;
};
const mgOriginalEdit=edit;
edit=function(td){const [id,c]=td.dataset.cell.split(':');if(c==='requester'){if(isSnap(world))return roToast();return openPop(td,Object.keys(people).map(p=>`<button class="opt" type="button" data-set="${id}:requester:${escHtml(p)}">${escHtml(p)}</button>`).join(''));}return mgOriginalEdit(td);};
const mgOriginalOpenIssue=openIssue;
openIssue=function(id,tab,paymentSourceId,back){
  if(!mgPermitted(byId[id])){toast('このタスクの詳細は閲覧できません');return false;}
  const abandoned=imDiscardPending();imNotifyCancelled(abandoned);
  imSheetBack=back;imSheetExpected={...byId[id]};imSheetActor=Hub.who();
  imStatusChoice='';imSaveError='';
  if(mgDialogEl.open)mgDialogEl.close();
  mgOriginalOpenIssue(Number(id),tab ?? (world==='live' && Hub.issueExecutionCheck(id).rows?.length ? 'budget' : 'todo'),paymentSourceId);
  return true;
};
const mgOriginalRenderIssue=renderIssue;
renderIssue=function(){
  mgOriginalRenderIssue();if(!modalId)return;
  const executionBudget=mdl.querySelector('[data-task-budget]');
  if(executionBudget)mgMountTaskBudget(executionBudget,modalId);
  const footer=mdl.querySelector('.im-jfoot');
  if(imNewContext){
    if(footer)footer.innerHTML='<p class="mg-context-help">コメント・復命はタスクを作成すると利用できます。</p>';
    const conversation=mdl.querySelector('.im-jscroll');if(conversation)conversation.innerHTML='<p class="im-empty">作成後のコメント・変更履歴がここに並びます。</p>';
    const help=mdl.querySelector('.im-foot > :first-child');if(help&&!imDirty)help.textContent=world==='draft'?'作成すると仮登録へ追加します。本登録は変わりません。':'作成するまでタスクは登録されません。';
    mdl.querySelectorAll('[data-send-do]').forEach(b=>{b.title=world==='draft'?'本登録へ反映した後にホームへ送れます':'作成時の送り先を選択します。もう一度押すと解除します。';});
    if(imLeftTab==='worklog'){const empty=mdl.querySelector('.im-main .im-empty');if(empty)empty.textContent='作成後に登録した予定・実績がここに並びます。';}
  }
  if(world!=='live' && !imNewContext&&footer){footer.innerHTML='<p class="mg-context-help">コメント・復命・検収は現在のタスクで行います。</p>';}
  if(world!=='live')mdl.querySelectorAll('[data-send-do]').forEach(b=>{b.disabled=true;b.title='現在のタスクから選択してください';});
  if(isSnap(world)){
    const empty=mdl.querySelector('.im-main .im-empty');if(imLeftTab==='worklog'&&empty)empty.textContent='この保存には作業の記録を含んでいません。現在のタスクから確認できます。';
    const hist=mdl.querySelector('.im-jscroll');if(hist)hist.innerHTML='<p class="im-empty">この保存にはコメントと変更履歴を含んでいません。</p>';
  }
  if(world==='draft'&&!imNewContext){
    const jhead=mdl.querySelector('.im-jhead');if(jhead&&!jhead.querySelector('.mg-context-help'))jhead.insertAdjacentHTML('beforeend','<div class="mg-context-help">会話・作業の記録は現在のタスクの内容です。</div>');
  }
};
saveIssueModal=function(){
  if(imNewContext)return mgCreateIssueFromModal();
  const r=byId[modalId];if(!r||!imDraft||isSnap(world))return false;
  const patch={subject:String(imDraft.subject||'').trim(),tracker:imDraft.tracker||r.tracker,category:imDraft.category||'',status:imDraft.status,who:imDraft.who==='未割当'?null:imDraft.who,requester:imDraft.requester||r.requester,est:imDraft.est===''?null:Number(imDraft.est),v:imDraft.v?Number(imDraft.v):null,desc:imDraft.desc||''};
  if(!patch.subject)return mgIssueSaveError('題名を入力してください');
  if(!kids(r.id).length){patch.s=imDraft.s||null;patch.d=imDraft.d||null;}
  if(world==='live'){
    const expected=imSheetExpected;
    if(!expected)return mgIssueSaveError('タスクを開き直してください');
    patch.status=imStatusChoice||expected.status;
    const error=mgValidatePatch(expected,patch,true);
    if(error)return mgIssueSaveError(error);
    const changes=Object.fromEntries(Object.entries(patch).filter(([key,value])=>(expected[key]??null)!==(value??null)));
    const payload={expected,actor:imSheetActor,comment:imCmtText,privateComment:imCmtPrivate,files:imCmtFiles.map(issueAttachment)};
    const save=(amount,executionInputs)=>{
      if(world!=='live'||modalId!==r.id||imSheetExpected!==expected)return 'タスクの表示が変わりました。再度保存してください';
      const result=Hub.saveIssueSheet(r.id,changes,{...payload,confirmedAmount:amount,executionInputs});
      if(result!==true)return result;
      imDirty=imDescEditing=false;imStatusChoice=imSaveError=imCmtText='';imCmtPrivate=false;imCmtFiles=[];
      mgReceive('issue-sheet-saved');
      toast('#'+r.id+'を保存しました');
      return true;
    };
    const execution=changes.status==='完了'&&Hub.issueExecutionCheck(r.id);
    if(execution?.rows)return Hub.confirmIssueExecution(r.id,changes,inputs=>save(undefined,inputs));
    if(execution?.linked){
      const {amount}=execution;
      const valid=amount!=null;
      mgDialog('執行額の確認',valid?`<p>登録済みの執行額 <strong>${mgBudgetAmount(amount)}</strong></p>`:
        '<p>支払明細で執行額を登録してから検収してください。</p>',valid?'確認して保存':null,()=>{
          const result=save(amount);
          return result===true||mgDialogError(result);
        });
      return false;
    }
    const result=save();
    return result===true||mgIssueSaveError(result);
  }
  const error=mgValidatePatch(r,patch);
  if(error)return mgIssueSaveError(error);
  const oldDirty=imDirty;imDirty=false;
  if(!apply([[r.id,patch]],`#${r.id}を保存しました`)){imDirty=oldDirty;return false;}
  imDescEditing=false;return openIssue(r.id,imLeftTab,undefined,imSheetBack);
};

const mgDialogEl=document.getElementById('mgDialog');
let mgSheetReturn;
function mgDialog(title,body,submitText,callback,options={}){
  const reuse=mgDialogEl.open&&options.versionSheet&&mgDialogEl.classList.contains('mg-version-sheet');
  if(mgDialogEl.open&&!reuse)mgDialogEl.close();
  mgDialogEl.classList.toggle('mg-version-sheet',Boolean(options.versionSheet));
  mgDialogEl.classList.toggle('sheet-frame',Boolean(options.versionSheet));
  mgSheetReturn=options.reopen;
  mgDialogEl.style.width=options.versionSheet?'':options.wide?'min(1000px,94vw)':'min(720px,94vw)';
  const error='<p class="mg-field-error" id="mgDialogError" role="alert" hidden></p>';
  const layout=options.plain?'div':'form';
  mgDialogEl.innerHTML=`<${layout} class="mg-dialog-layout"><header class="mg-dhead">${sheetBackButton(options.back)}${options.kind?`<span class="sheet-kind"><span aria-hidden="true">${options.icon??'▤'}</span> ${escHtml(options.kind)}単票</span>`:''}<h2 id="mgDialogTitle" tabindex="-1" ${options.kind?`aria-label="${escHtml(options.kind+'単票 · '+title)}"`:''}>${escHtml(title)}</h2>${options.crumbs??''}<button class="im-close" type="button" data-mg-close aria-label="閉じる">✕</button></header><div class="mg-dbody">${body}${options.versionSheet?'':error}</div><footer class="mg-dfoot">${options.versionSheet?error:''}<button class="btn" type="button" data-mg-close>${submitText?'キャンセル':'閉じる'}</button>${submitText?`<button class="btn solid" type="submit">${escHtml(submitText)}</button>`:''}</footer></${layout}>`;
  mgDialogEl.setAttribute('aria-labelledby','mgDialogTitle');
  const dismiss=()=>{
    mgDialogEl.close();
    if(options.onDismiss)options.onDismiss();
    else if(options.versionSheet&&document.body.classList.contains('modal-only'))closeIssue();
  };
  const backButton=mgDialogEl.querySelector('[data-sheet-back]');
  if(backButton)backButton.onclick=options.back;
  mgDialogEl.querySelectorAll('[data-mg-close]').forEach(b=>b.onclick=dismiss);
  if(options.onCancelEdit)mgDialogEl.querySelector('footer [data-mg-close]').onclick=options.onCancelEdit;
  mgDialogEl.oncancel=options.onDismiss||options.versionSheet?event=>{event.preventDefault();dismiss();}:null;
  if(options.versionSheet)bindSheetDismiss(mgDialogEl,event=>sheetDialogOutside(mgDialogEl,event),dismiss);
  else mgDialogEl.onpointerdown=mgDialogEl.onpointercancel=mgDialogEl.onclick=null;
  if(!options.plain)mgDialogEl.firstElementChild.onsubmit=e=>{e.preventDefault();const result=callback?.(new FormData(e.currentTarget));if(result!==false&&mgDialogEl.open)mgDialogEl.close();};
  if(!reuse)mgDialogEl.showModal();
  const form=mgDialogEl.firstElementChild;
  setTimeout(()=>{
    if(!form.isConnected||!mgDialogEl.open)return;
    const input=form.querySelector('input:not([type=hidden]):not(:disabled),textarea,select:not(:disabled),button[type=submit]');
    if(input)input.focus();
    else if(reuse)form.querySelector('h2').focus({preventScroll:true});
  },30);
}
function mgDialogError(text){const el=document.getElementById('mgDialogError');if(el){el.textContent=text;el.hidden=false;}else toast(text);return false;}
function mgWorkflowButtons(r,ro){
  if(ro)return '';
  if(imNewContext)return '<span class="mg-flow-note">復命・検収は作成後に行います</span>';
  if(world==='draft')return r.status==='承認待ち'&&r.requester===Hub.who()
    ?'<button type="button" class="btn sm mg-approve" data-mg-workflow="approve">仮登録で成果を承認</button>'
    :'<span class="mg-flow-note">復命・差し戻しは現在のタスクで行います</span>';
  if(r.status==='完了')return '<span class="mg-flow-note">✓ 検収完了</span>';
  if(r.status==='承認待ち')return r.requester===Hub.who()?'<button type="button" class="btn sm mg-approve" data-mg-workflow="approve">成果を承認</button><button type="button" class="btn sm mg-return" data-mg-workflow="return">差し戻し</button>':`<span class="mg-flow-note">${escHtml(r.requester||'依頼者')}の検収待ち</span>`;
  return r.who===Hub.who()?'<button type="button" class="btn sm mg-report" data-mg-workflow="report">承認依頼</button>':'<span class="mg-flow-note">担当者が復命し、依頼者が成果を検収します</span>';
}
function mgWorkflow(action){
  const r=byId[modalId];if(imNewContext||!r||(world!=='live'&&!(world==='draft'&&action==='approve')))return;
  if(imDirty&&!saveIssueModal())return;
  const label={report:'承認依頼',approve:'成果を承認',return:'差し戻し'}[action];
  const status={report:'承認待ち',approve:'完了',return:'差し戻し'}[action];
  if(action==='report'&&r.who!==Hub.who())return toast('復命は担当者が行います');
  if(action!=='report'&&(r.requester!==Hub.who()||r.status!=='承認待ち'))return toast('承認・差し戻しは検収待ちの依頼者が行います');
  if(action==='approve'&&world==='draft'){
    const error=mgValidatePatch(r,{status},true);
    if(error)return toast(error);
    Hub.checkpoint('検収を仮登録');
    Object.assign(r,{status});
    mgRebuildChanges();if(!mgStoreWorking())return false;render();openIssue(r.id);
    return toast('検収を仮登録しました',true);
  }
  mgDialog(label,`<p class="mg-hint">#${r.id} ${escHtml(r.subject)}<br>担当者：${escHtml(r.who||'未割当')} ／ 依頼者：${escHtml(r.requester||'未設定')}</p><label class="mg-field">${action==='report'?'成果・対応内容':action==='return'?'差し戻し理由':'検収コメント（任意）'}<textarea name="comment" ${action==='approve'?'':'required'} placeholder="${action==='return'?'再対応してほしい点を記入':'成果と確認事項を記入'}"></textarea></label><p class="mg-flow-note">${action==='report'?'検収待ちへ進めます。完了は依頼者の承認時です。':action==='return'?'担当者に再対応を依頼し、理由を会話に残します。':'成果を受け入れ、タスクを完了にします。'}</p>`,label,fd=>{
    const text=String(fd.get('comment')||'').trim();if(action!=='approve'&&!text)return mgDialogError('コメントを入力してください');
    const result=Hub.reviewIssue(r.id,action,text);
    if(result===false)return mgDialogError('現在の状態または操作権限が変わりました。タスクを確認してください。');
    imDirty=false;mgReceive('workflow');toast(label+'しました');
  });
}

function mgRenderSnapshot() {
  const rowScroll = gridpane.scrollTop;
  const timelineScroll = tlpane.scrollLeft;
  render();
  gridpane.scrollTop = tlpane.scrollTop = rowScroll;
  tlpane.scrollLeft = timelineScroll;
}

function mgSaveSnapshot(type){
  if(type==='draft'&&((world!=='draft'&&!setWorld('draft'))||!mgStoreWorking())){
    toast(MG_DRAFT_SAVE_ERROR);return;
  }
  const isDraft=type==='draft',rs=mgDeep(isDraft?mgWorkingRows:liveRows),defaultName=isDraft?(mgWorkingName||'日程・担当の検討案'):`本登録 ${TODAY}`;
  const openedWorld=world,openedActor=Hub.who();
  const {versions:vs,budgetCards}=Hub.budgets.capture({type:isDraft?'working':'live'});
  mgDialog(isDraft?'仮登録をドラフトとして保存':'本登録を履歴として保存',`<p class="mg-hint">${isDraft?'編集中の仮登録を保存します。本登録の情報は変わりません。':'現在の本登録を保存します。過去の状態を参照・比較できます。'}</p><label class="mg-field">名前<input name="name" value="${escHtml(defaultName)}" required maxlength="100"></label><p class="mg-flow-note">保存対象：閲覧できる${rs.length}件のタスク・依存関係・ユニット。作業の記録と会話は含めません。</p>`,'保存',fd=>{
    const name=String(fd.get('name')||'').trim();if(!name)return mgDialogError('名前を入力してください');
    if(openedActor!==Hub.who()||openedWorld!==world)return mgDialogError('操作する状態が変わりました。画面を開き直してください');
    Hub.checkpoint(isDraft?'ドラフトを保存':'履歴を保存');const st=mgState(),target=isDraft?'drafts':'histories';st[target]=st[target]||[];
    const record={id:target+'_'+Date.now(),type,name,savedAt:mgNow(),by:Hub.who(),rows:rs.map(mgClean),baseRows:mgDeep(isDraft?mgBaseRows:rs),availableFields:[...MG_FIELDS,...MG_READONLY_FIELDS,'relations'],relations:mgDeep(LIVE_RELS.filter(([a,b])=>rs.some(r=>r.id===a)&&rs.some(r=>r.id===b))),versions:vs,baseVersions:mgDeep(isDraft?mgBaseVersions:vs),budgetCards,activityCosts:Hub.costs.capture({type:isDraft?'working':'live'})};
    const plan=st.workingPlans[Hub.who()];
    if(isDraft){
      record.baseBudgetCards=mgDeep((plan?.baseBudgetCards??[]).filter(card=>Hub.canViewProject(card.projectId)));
      record.baseAt=plan?.baseAt;
      record.projects=plan?.projects?.filter(project=>Hub.canViewProject(project.id));
      record.payments=Hub.payments.readCapture(plan?.payments);
    }else{
      record.projects=mgCapturedProjects();
      record.payments=Hub.payments.capture();
    }
    record.blockRelations=mgDeep(mgBlockRelations().filter(edge=>rs.some(row=>row.id===edge.from)&&rs.some(row=>row.id===edge.to)));
    if(isDraft)record.baseBlockRelations=mgDeep((plan?.baseBlockRelations??mgBlockRelations()).filter(edge=>rs.some(row=>row.id===edge.from)&&rs.some(row=>row.id===edge.to)));
    const previous=st[target];
    const limit=isDraft?previous.length+1:Math.max(1,Number(st.settings?.historyLimit)||30);
    let ordinary=0;
    st[target]=[record,...previous].filter(item=>item.budgetRevision||ordinary++<limit);
    if(Hub.notify('snapshot')===false){
      st[target]=previous;
      return mgDialogError('このブラウザに保存できませんでした。空き容量を確認してください');
    }
    mgRebuildSnapshots();mgRenderSnapshot();
    toast(`${isDraft?'ドラフト':'履歴'}「${name}」を保存しました`);
  });
}
function mgLoadSnapshot(key=world){
  const snap=SNAPS[key];if(!snap)return;
  const openedActor=Hub.who(),openedWorld=world;
  const blockChanges=mgDraftBlockChanges();const count=blockChanges.added.length+blockChanges.removed.length+changed.size+(mgWorkingRows||[]).filter(r=>r.isNew).length+mgVersionChangeCount()+mgDraftBudgetChanges().length;
  mgDialog('保存内容から仮登録を再開',`<p class="mg-hint">${escHtml(WORLD[key].name)}<br>${mgDateLabel(snap.savedAt)}・${escHtml(snap.by||'')}</p><p>${snap.type==='draft'?'保存した案を仮登録へ読み込みます。':'保存時点を基に変更案を作ります。履歴自体は変わりません。'}本登録へ反映する前に差分を確認できます。</p>${count?'<label class="mg-field"><span>現在の仮登録には変更があります。</span><span><input type="checkbox" name="replace" required> 保存済みの案で仮登録を置き換える</span><small>残したい場合は、先に現在の仮登録をドラフト保存してください。</small></label>':''}`,'仮登録へ読み込む',()=>{
    if(Hub.who()!==openedActor||world!==openedWorld)return mgDialogError('操作する状態が変わりました。画面を開き直してください');
    const {versions,budgetCards}=Hub.budgets.capture({type:snap.type,id:snap.id});
    const plan={
      rows:snap.rows.map(mgClean),baseRows:(snap.baseRows||snap.rows).filter(mgPermitted).map(mgClean),versions,
      baseVersions:mgDeep(snap.baseVersions||versions.filter(v=>v.id>0&&!v.isNew)).filter(v=>Hub.canViewProject(v.p)),
      blockRelations:snap.type==='draft'?snap.blockRelations:undefined,baseBlockRelations:snap.baseBlockRelations,
      budgetCards,baseBudgetCards:mgDeep(snap.baseBudgetCards?.filter(card=>Hub.canViewProject(card.projectId))??budgetCards),
      projects:snap.projects?.filter(project=>Hub.canViewProject(project.id)),
      payments:Hub.payments.readCapture(snap.payments),
      activityCosts:Hub.costs.capture({type:snap.type,id:snap.id}),
      name:snap.name,baseAt:snap.baseAt??snap.savedAt
    };
    Hub.checkpoint('保存内容を仮登録へ読み込み');
    if(!mgSaveWorkingPlan(plan))return mgDialogError(MG_DRAFT_SAVE_ERROR);
    mgRestoreWorking();world='live';setWorld('draft');toast('仮登録へ読み込みました。本登録は変わっていません',true);
  });
}
function mgDiffRows(a,b,available=MG_FIELDS){
  const bm=new Map(b.map(r=>[r.id,r])),out=[];
  for(const row of a){const base=bm.get(row.id);if(!base){out.push({id:row.id,subject:row.subject,field:'追加',from:null,to:'この状態にだけ存在'});continue;}
    for(const f of available.filter(k=>k!=='id'&&MG_FIELDS.includes(k))){if(JSON.stringify(row[f]??null)!==JSON.stringify(base[f]??null))out.push({id:row.id,subject:row.subject,field:MG_LABELS[f]||f,from:base[f]??null,to:row[f]??null});}
  }
  for(const r of b)if(!a.some(x=>x.id===r.id))out.push({id:r.id,subject:r.subject,field:'範囲',from:'比較相手に存在',to:'この状態には未保存'});
  return out;
}
function mgFormat(v){if(v==null||v==='')return '未設定';if(typeof v==='object')return JSON.stringify(v);return String(v);}
function mgShowDiff(){
  if(overlay==='none')return toast('「重ねて比べる」で相手を選択してください');
  const fa=isSnap(world)?SNAPS[world].availableFields:MG_FIELDS,fb=isSnap(overlay)?SNAPS[overlay].availableFields:MG_FIELDS;
  const common=MG_FIELDS.filter(f=>fa.includes(f)&&fb.includes(f)),missing=MG_FIELDS.filter(f=>!common.includes(f));
  const difference=mgDiffRows(rows,dsOf(overlay),common);
  const table=difference.length?`<table class="mg-diff"><thead><tr><th>タスク・項目</th><th>${escHtml(ovLabel(overlay))}</th><th>${escHtml(WORLD[world].name)}</th></tr></thead><tbody>${difference.map(d=>`<tr><td>#${d.id} ${escHtml(d.subject)}<br><b>${escHtml(d.field)}</b></td><td class="old">${escHtml(mgFormat(d.from))}</td><td class="new">${escHtml(mgFormat(d.to))}</td></tr>`).join('')}</tbody></table>`:'<p class="mg-empty">記録された項目に差分はありません。</p>';
  mgDialog('計画の差分',`<p class="mg-hint">比較するのは各状態に保存されたタスクとユニットの属性です。保存されていない作業実績や会話は比較しません。${missing.length?'<br>比較できない属性：'+missing.map(f=>escHtml(MG_LABELS[f]||f)).join('、'):''}</p>${table}${mgVersionDiffTable(world,overlay)}`,null,null,{wide:true});
}
function mgReviewWorking(){
  return mgReviewWorkingWithVersions();
}

function mgAssign(ids){
  const target=ids.map(Number).map(id=>byId[id]).filter(Boolean);if(!target.length)return toast('未割当のタスク、または配分するタスクを選択してください');
  if(isSnap(world))return roToast();
  const multi=target.length>1;
  mgDialog('担当者へ割り当てる',`<p class="mg-hint">${target.length}件の担当者を変更します。依頼者・期日・本人の予定は変わりません。${multi&&world!=='draft'?'<br>複数タスクの配分は仮登録へ入ります。':''}</p><label class="mg-field">割り当てる担当者<select name="person" required><option value="">選択してください</option>${Object.keys(people).map(p=>`<option>${escHtml(p)}</option>`).join('')}</select></label><div class="mg-flow-note">${target.slice(0,12).map(r=>`#${r.id} ${escHtml(r.subject)}`).join('<br>')}${target.length>12?`<br>ほか${target.length-12}件`:''}</div>`,multi&&world!=='draft'?'仮登録で割り当て':'割り当て',fd=>{const p=String(fd.get('person')||'');if(!people[p])return mgDialogError('担当者を選択してください');if(multi&&world!=='draft'&&!setWorld('draft'))return mgDialogError(MG_DRAFT_SAVE_ERROR);return apply(target.map(r=>[r.id,{who:p}]),`${target.length}件を${p}へ割り当てました`);});
}
function mgOpenNewIssue(options={}){
  // Shared renderer, local editing state; neither Hub rows nor the working plan changes here.
  if(options.forceLive&&world!=='live'&&!setWorld('live'))return false;
  if(Object.hasOwn(options,'modalOnly'))mgSetModalOnly(options.modalOnly);
  const abandoned=imDiscardPending();imNotifyCancelled(abandoned);
  if(isSnap(world)){roToast();return false;}
  mgReceive('open-new-issue');
  const fields=options.fields||{},writable=projects.filter(p=>Hub.canEditProject(p.id));
  if(!writable.length){toast('タスクを作成できるプロジェクトがありません');return false;}
  const parentRow=fields.parent?byId[Number(fields.parent)]:null;
  if(fields.parent&&!parentRow){toast('親タスクを確認できません');return false;}
  const requestedProject=parentRow?.p||(fields.p?Number(fields.p):null);
  if(requestedProject!=null&&!Hub.canEditProject(requestedProject)){toast('タスクを作成する権限がありません');return false;}
  const project=writable.find(p=>p.id===requestedProject)||writable.find(p=>fst.p.includes(p.id))||writable[0];
  const version=fields.v??parentRow?.v;
  const tempId=-(++imPendingSequence);
  const row={id:tempId,p:project.id,v:versions.some(v=>v.id===Number(version)&&v.p===project.id)?Number(version):null,parent:parentRow?.id||null,subject:String(fields.subject||''),who:Object.hasOwn(fields,'who')?fields.who:Hub.who(),requester:fields.requester||Hub.who(),s:fields.s||null,d:fields.d||null,est:fields.est===''||fields.est==null?null:Number(fields.est),done:Number(fields.done||0),status:['新規','進行中'].includes(fields.status)?fields.status:'新規',tracker:fields.tracker||TRACKERS[0],category:fields.category||'',priority:fields.priority||'通常',desc:String(fields.desc||''),isNew:true};
  if(!TRACKERS.includes(row.tracker))TRACKERS.push(row.tracker);
  if(row.category&&!CATEGORIES.includes(row.category))CATEGORIES.push(row.category);
  imNewContext={row,options,bucket:world==='live'&&['today','week','fav'].includes(options.bucket)?options.bucket:'',targetWorld:world,completed:false,cancelled:false,saving:false};
  modalId=tempId;wlKind='act';imLeftTab='todo';imDescEditing=true;imDescPreview=false;imDirty=false;imJournalTab='comments';imCmtFiles=[];imCmtText='';imCmtPrivate=false;
  imDraft={...row,who:row.who||'未割当',s:row.s||'',d:row.d||'',est:row.est??'',v:row.v||''};
  if(window.frameElement?.classList.contains('modal-overlay')){document.documentElement.classList.add('modal-only');document.body.classList.add('modal-only');}
  imSheetBack=options.back;imStatusChoice=imSaveError='';
  renderIssue();showIssueSheet();
  Hub.setIssueUrl(null);
  setTimeout(()=>document.getElementById('imTitle')?.focus(),30);
  return true;
}
function mgNewIssue(parentId=null){
  const parentRow=parentId?byId[Number(parentId)]:null;
  return mgOpenNewIssue({fields:parentRow?{p:parentRow.p,v:parentRow.v,parent:parentRow.id}:{},contextLabel:parentRow?'子タスクを追加':'タスクを追加'});
}
function mgCreateIssueFromModal(){
  const pending=imNewContext;if(!pending||pending.saving||pending.completed||!imDraft)return false;
  if(world!==pending.targetWorld||isSnap(world)){toast('作成先の状態が変わりました。もう一度開いてください');return false;}
  const fields={p:Number(imDraft.p),v:imDraft.v?Number(imDraft.v):null,parent:imDraft.parent?Number(imDraft.parent):null,subject:String(imDraft.subject||'').trim(),who:imDraft.who==='未割当'?null:imDraft.who,requester:imDraft.requester||Hub.who(),s:imDraft.s||null,d:imDraft.d||null,est:imDraft.est===''?null:Number(imDraft.est),status:['新規','進行中'].includes(imDraft.status)?imDraft.status:'新規',tracker:imDraft.tracker||TRACKERS[0],category:imDraft.category||'',priority:imDraft.priority||'通常',desc:imDraft.desc||''};
  if(!fields.subject){document.getElementById('imTitle')?.focus();return mgIssueSaveError('題名を入力してください');}
  if(!fields.p||!Hub.canEditProject(fields.p))return mgIssueSaveError('登録先プロジェクトを選択してください');
  if(fields.v&&!versions.some(v=>v.id===fields.v&&v.p===fields.p))return mgIssueSaveError('プロジェクトに属するユニットを選択してください');
  if(fields.parent&&(!byId[fields.parent]||byId[fields.parent].p!==fields.p))return mgIssueSaveError('親タスクと同じプロジェクトを選択してください');
  if(fields.est!==null&&(!Number.isFinite(fields.est)||fields.est<0))return mgIssueSaveError('予定工数は0以上で入力してください');
  const validation=mgValidatePatch({...fields,isNew:true},fields);if(validation)return mgIssueSaveError(validation);
  pending.saving=true;let created;
  if(world==='draft'){
    if(!mgEnsureWorking()){pending.saving=false;toast(MG_DRAFT_SAVE_ERROR);return false;}
    Hub.checkpoint('仮登録へタスク追加');
    created={...fields,id:Math.max(9000,...mgState().rows.map(r=>r.id),...mgWorkingRows.map(r=>r.id))+1,isNew:true};
    mgWorkingRows.push(created);rows=mgWorkingRows;byId[created.id]=created;
    if(!mgStoreWorking()){pending.saving=false;return false;}
    render();
  }else{
    created=mgBatch('タスクの作成',()=>{
      const row=Hub.addIssue(fields);if(!row)return false;
      if(pending.bucket){const todo=mgDeep(mgState().todo[Hub.who()]||{today:[],week:[],fav:[]});todo[pending.bucket]=[...new Set([...(todo[pending.bucket]||[]),row.id])];Hub.setTodo(Hub.who(),todo,'作成したタスクをホームへ送る');}
      return row;
    });
    if(!created){pending.saving=false;toast('タスクを作成できませんでした');return false;}
  }
  pending.completed=true;
  const attachments=ATTACHMENTS[pending.row.id]||[];if(attachments.length)ATTACHMENTS[created.id]=[...(ATTACHMENTS[created.id]||[]),...attachments];
  imDiscardPending();imDirty=false;imDescEditing=false;
  const onCreated=pending.options.onCreated;
  if(typeof onCreated==='function'){
    closeIssue();mgReceive('new-issue');
    toast(`#${created.id}を${pending.targetWorld==='draft'?'仮登録へ追加':'作成'}しました`);
    onCreated(created,{bucket:pending.bucket});
  }else{
    mgReceive('new-issue');openIssue(created.id,'todo',undefined,pending.options.back);
    toast(`#${created.id}を${pending.targetWorld==='draft'?'仮登録へ追加':'作成'}しました`);
  }
  return true;
}
function mgSaveTemplate(){
  const selection=[...checked].map(id=>byId[id]).filter(Boolean);if(!selection.length)return toast('テンプレートにするタスクを選択してください');
  mgDialog('選択した仕事をテンプレートに保存',`<label class="mg-field">名前<input name="name" required value="業務の定型"></label><p class="mg-hint">${selection.length}件の題名・説明・分類・見積を再利用します。期日と個人の時間割は引き継ぎません。</p>`,'保存',fd=>{const st=mgState();Hub.checkpoint('テンプレート保存');st.issueTemplates=st.issueTemplates||[];st.issueTemplates.push({id:'tpl_'+Date.now(),name:String(fd.get('name')),by:Hub.who(),rows:selection.map(mgClean),blockRelations:(mgBlockRelations()||[]).filter(edge=>selection.some(row=>row.id===edge.from)&&selection.some(row=>row.id===edge.to))});Hub.save();Hub.notify('template');toast('テンプレートを保存しました');});
}
function mgUseTemplate(){
  const templates=(mgState().issueTemplates||[]).filter(t=>t.by===Hub.who()&&Array.isArray(t.rows));
  if(!templates.length)return mgDialog('テンプレートから追加','<p class="mg-empty">保存したテンプレートはありません。行を選択し、選択メニューから保存できます。</p>',null);
  mgDialog('テンプレートから追加',`<label class="mg-field">テンプレート<select name="template">${templates.map(t=>`<option value="${t.id}">${escHtml(t.name)}（${t.rows.length}件）</option>`).join('')}</select></label><label class="mg-field">作成先プロジェクト<select name="project">${projects.filter(p=>Hub.canEditProject(p.id)).map(p=>`<option value="${p.id}">${escHtml(p.name)}</option>`).join('')}</select></label>`,'仮登録へ追加',fd=>{const t=templates.find(t=>t.id===fd.get('template'));if(!t||!Hub.canEditProject(Number(fd.get('project'))))return mgDialogError('登録先プロジェクトの権限を確認してください');if(!setWorld('draft'))return mgDialogError(MG_DRAFT_SAVE_ERROR);Hub.checkpoint('テンプレートから追加');const ids=new Map();let next=Math.max(9000,...rows.map(r=>r.id),...mgState().rows.map(r=>r.id))+1;t.rows.forEach(r=>ids.set(r.id,next++));for(const r of t.rows)rows.push({...mgClean(r),id:ids.get(r.id),p:Number(fd.get('project')),v:null,parent:ids.get(r.parent)||null,s:null,d:null,status:'新規',done:0,who:null,requester:Hub.who(),isNew:true});mgWorkingRows=rows;byId=Object.fromEntries(rows.map(r=>[r.id,r]));if(!mgStoreWorking())return mgDialogError(MG_DRAFT_SAVE_ERROR);for(const edge of t.blockRelations||[])Hub.editDraftBlockRelation(rows,ids.get(edge.from),ids.get(edge.to));render();toast(`${t.rows.length}件を仮登録へ追加しました`,true);});
}

// Wire existing controls into actual shared operations.
const mgWorldBar=document.getElementById('worldbar');
const mgWorkspace = mgWorldBar.closest('main');
const mgSplit = document.getElementById('split');
const mgNarrowPlan = window.matchMedia('screen and (max-width: 760px)');
function mgPlacePlanBar() {
  const narrow = mgNarrowPlan.matches;
  const anchor = narrow ? mgWorkspace : mgSplit;
  if (mgWorldBar.nextElementSibling === anchor) return;
  const focused = document.activeElement;
  anchor.before(mgWorldBar);
  if (mgWorldBar.contains(focused)) focused.focus({ preventScroll: true });
}
window.addEventListener('resize', mgPlacePlanBar);
mgPlacePlanBar();
document.getElementById('mgSavePlan').onclick=()=>mgSaveSnapshot(world==='draft'?'draft':'history');
document.getElementById('mgLoadPlan').onclick=()=>mgLoadSnapshot();document.getElementById('mgDiffPlan').onclick=mgShowDiff;
const mgAssignmentBtn=document.createElement('button');mgAssignmentBtn.id='mgAssignBtn';mgAssignmentBtn.type='button';mgAssignmentBtn.className='btn sm';mgAssignmentBtn.textContent='割当';mgAssignmentBtn.hidden=true;document.getElementById('order').before(mgAssignmentBtn);
mgAssignmentBtn.onclick=()=>mgAssign(checked.size?[...checked]:rows.filter(r=>!r.who&&fsets().match.has(r.id)&&!kids(r.id).length).map(r=>r.id));
document.getElementById('worldBtn').onclick=e=>{mgRebuildSnapshots();if(pop.classList.contains('show'))return closePop();const it=k=>`<button class="opt world" type="button" data-world="${k}"><i class="wdot ${WORLD[k].dot}"></i><span><b>${escHtml(WORLD[k].name)}</b><small>${escHtml(WORLD[k].sub)}</small></span>${world===k?'<span class="chk">✓</span>':''}</button>`;const ds=Object.keys(SNAPS).filter(k=>SNAPS[k].type==='draft'),hs=Object.keys(SNAPS).filter(k=>SNAPS[k].type==='history');openPop(e.currentTarget,it('live')+it('draft')+'<hr><h5>自分のドラフト（仮登録の保存）</h5>'+ (ds.length?ds.map(it).join(''):'<p class="pophint">仮登録で「ドラフト保存」を使います。</p>')+'<hr><h5>履歴（本登録の保存）</h5>'+(hs.length?hs.map(it).join(''):'<p class="pophint">現在で「履歴を保存」を使います。</p>'));};
document.getElementById('ovBtn').onclick=e=>{if(pop.classList.contains('show'))return closePop();openPop(e.currentTarget,`<h5>${escHtml(WORLD[world].name)}と比べる</h5>`+overlayOptions().map(([k,l])=>`<button type="button" class="opt" data-ov="${k}">${escHtml(l)}${overlay===k?'<span class="chk">✓</span>':''}</button>`).join('')+'<p class="pophint">相手の日程を細い線で重ねます。属性の違いは「差分一覧」から確認できます。</p>',true);};
document.getElementById('discard').onclick=()=>mgDialog('仮登録の変更を破棄','<p>編集中の仮登録を破棄し、現在の本登録からやり直します。保存済みのドラフトは残ります。</p>','破棄',()=>{
  Hub.checkpoint('仮登録を破棄');
  if(!mgSaveWorkingPlan(mgFreshWorkingPlan()))return mgDialogError(MG_DRAFT_SAVE_ERROR);
  checked.clear();mgReceive('draft-discarded');toast('仮登録の変更を破棄しました');
});
document.getElementById('review').onclick=mgReviewWorking;
const mgExportButton=[...document.querySelectorAll('.toolbar button')].find(b=>b.textContent.trim()==='書き出し');if(mgExportButton)mgExportButton.onclick=()=>Hub.openPanel('export',{source:'gantt',context:window.MockGantt.getContext(),rows:window.MockGantt.getVisibleRows()});

// Capture replaced actions before legacy event handlers can perform a mock-only mutation.
document.addEventListener('click',e=>{
  const pendingSend=e.target.closest('[data-send-do]');
  if(imNewContext&&pendingSend){e.preventDefault();e.stopImmediatePropagation();if(world!=='live')return;const bucket=pendingSend.dataset.sendDo;imNewContext.bucket=imNewContext.bucket===bucket?'':bucket;renderIssue();return;}
  const assignment=e.target.closest('[data-mg-assign]');if(assignment){e.preventDefault();e.stopImmediatePropagation();mgAssign([Number(assignment.dataset.mgAssign)]);return;}
  const flow=e.target.closest('[data-mg-workflow]');if(flow){e.preventDefault();e.stopImmediatePropagation();mgWorkflow(flow.dataset.mgWorkflow);return;}
  if(e.target.closest('.im-add')){e.preventDefault();e.stopImmediatePropagation();if(!imNewContext)mgNewIssue(modalId);return;}
  const addition=e.target.closest('[data-add]');if(addition&&addition.dataset.add!=='import'){e.preventDefault();e.stopImmediatePropagation();closePop();if(addition.dataset.add==='issue')mgNewIssue();else if(addition.dataset.add==='version')mgOpenVersionForm();else if(addition.dataset.add==='tpl')mgUseTemplate();else Hub.openPanel('settings',{section:addition.dataset.add});return;}
  if(e.target.closest('#saveTpl')){e.preventDefault();e.stopImmediatePropagation();closePop();mgSaveTemplate();return;}
  const card=e.target.closest('[data-np-open]');if(card){const st=mgState();st.notificationReads=st.notificationReads||{};const a=st.notificationReads[Hub.who()]||(st.notificationReads[Hub.who()]=[]);if(!a.includes(card.dataset.npOpen))a.push(card.dataset.npOpen);Hub.save();}
},true);

// Actor-aware initial filter and persistent shared state.
mgState().workingPlans=mgState().workingPlans||{};mgState().drafts=mgState().drafts||[];mgState().histories=mgState().histories||[];
let mgActivated=false,mgActivationQueued=false,mgInitialObserver=null;
let mgScrollBookmark={left:0,top:0,gridLeft:0};
function mgFrameVisible(){
  const frame=window.frameElement;
  if(frame&&!frame.classList.contains('on'))return false;
  if(document.body.classList.contains('modal-only'))return false;
  return tlpane.getBoundingClientRect().width>0&&tlpane.clientHeight>0;
}
function mgRememberScroll(){if(mgActivated&&mgFrameVisible())mgScrollBookmark={left:tlpane.scrollLeft,top:tlpane.scrollTop,gridLeft:gridpane.scrollLeft};}
tlpane.addEventListener('scroll',mgRememberScroll,{passive:true});gridpane.addEventListener('scroll',mgRememberScroll,{passive:true});
function mgActivate(){
  if(mgActivationQueued)return;mgActivationQueued=true;
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
    mgActivationQueued=false;if(!mgFrameVisible())return;
    layout();syncAllThumbsG();
    if(!mgActivated){toToday(false);mgActivated=true;mgRememberScroll();mgInitialObserver?.disconnect();}
    else{const position={...mgScrollBookmark};tlpane.scrollTo({left:position.left,top:position.top,behavior:'instant'});gridpane.scrollTo({left:position.gridLeft,top:position.top,behavior:'instant'});}
  }));
}
function mgSetModalOnly(enabled){
  document.documentElement.classList.toggle('modal-only',!!enabled);
  document.body.classList.toggle('modal-only',!!enabled);
}
window.MockGantt={
  getContext:()=>({type:mgWorldType(),name:WORLD[world]?.name||'現在',rows:mgDeep(rows.map(mgClean)),availableFields:isSnap(world)?[...SNAPS[world].availableFields]:[...MG_FIELDS,...MG_READONLY_FIELDS,'relations'],versions:mgDeep(mgVersionsForWorld()),relations:mgDeep(rels),blockRelations:mgBlockRelations(),baseRows:isSnap(world)?mgDeep(SNAPS[world].baseRows||[]):world==='draft'?mgDeep(mgBaseRows||[]):undefined,savedAt:isSnap(world)?SNAPS[world].savedAt:undefined}),
  getVisibleRows:()=>{const match=fsets().match;return mgDeep(rows.filter(r=>match.has(r.id)).map(mgClean));},
  getBudgetSelection:visible=>({
    source:mgBudgetSource(),
    versionIds:visible?visibleRows().map(row=>row.kind==='version'?row.v.id:row.r?.v).filter(id=>id!=null):null
  }),
  openIssue:(id,forceLive=true,options={})=>{
    if(forceLive&&world!=='live'&&!setWorld('live'))return false;
    mgSetModalOnly(options.modalOnly??window.frameElement?.classList.contains('modal-overlay'));
    mgReceive('open');return openIssue(Number(id),options.tab,options.paymentSourceId,options.back);
  },
  openNewIssue:mgOpenNewIssue,
  openReservationRecord:(type,id,{modalOnly}={})=>{
    if(world!=='live'&&!setWorld('live'))return false;
    mgSetModalOnly(modalOnly);
    return mgOpenReservationRecord(type,id);
  },
  openBudgetRecord:({versionId,cardId,issueId,paymentSourceId,projectId},onReturn,backLabel)=>{
    const previousWorld=world,previousOverlay=overlay,actor=Hub.who();
    if(world!=='live'&&!setWorld('live'))return false;
    function restore(){
      if(Hub.who()===actor&&previousWorld!=='live'){
        overlay=previousOverlay;
        setWorld(previousWorld);
      }
    }
    const back=()=>{if(mgDialogEl.open)mgDialogEl.close();restore();onReturn();};
    if(issueId!=null&&Hub.canViewIssue(issueId)&&byId[issueId]){
      openIssue(issueId,'related',paymentSourceId,back);
      return true;
    }
    const opened=projectId!=null?mgOpenProjectSheet(projectId,{back}):cardId==null?mgOpenVersionSummary(versionId,{back,backLabel}):
      mgOpenBudgetCard(versionId,cardId,back,{returnToSummary:true,backLabel});
    if(!opened)restore();
    return opened;
  },
  setModalOnly:mgSetModalOnly,isIssueOpen:()=>mdl.classList.contains('open'),
  receive:mgReceive,activate:mgActivate,
  saveDraft:()=>mgSaveSnapshot('draft'),saveHistory:()=>mgSaveSnapshot('history')
};
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&!e.shiftKey&&e.key.toLowerCase()==='z'&&!e.target.closest('input,textarea,select')&&document.getElementById('toastAct')?.hidden&&typeof Hub.undo==='function'){e.preventDefault();e.stopImmediatePropagation();Hub.undo();}},true);
Hub.subscribe(mgReceive);mgReceive('init');if(typeof ResizeObserver!=='undefined'){mgInitialObserver=new ResizeObserver(()=>{if(!mgActivated)mgActivate();});mgInitialObserver.observe(tlpane);}mgActivate();

