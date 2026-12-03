(function () {
  'use strict';
  const KEY = 'new-gantt-municipal-complete-v1';
  const clone = x => JSON.parse(JSON.stringify(x));
  const esc = x => String(x ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const normalizeWorkComment = value => String(value ?? '').replace(/\r\n?/g, '\n');
  function splitWorkComment(value){
    const text=normalizeWorkComment(value),at=text.indexOf('\n');
    return at<0?{title:text,body:''}:{title:text.slice(0,at),body:text.slice(at+1)};
  }
  function joinWorkComment(title,body=''){
    const first=normalizeWorkComment(title),rest=normalizeWorkComment(body);
    return rest?first+'\n'+rest:first;
  }
  function workCommentHtml(value,fallback='作業記録'){
    const {title,body}=splitWorkComment(value),heading=title||fallback;
    return body?`<details class="h-work-detail"><summary><span class="h-work-title">${esc(heading)}</span><span class="h-work-hint">内容を読む</span></summary><div class="h-work-body">${esc(body)}</div></details>`:`<span class="h-work-title">${esc(heading)}</span>`;
  }
  const workCommentStyle=document.createElement('style');
  workCommentStyle.textContent='.h-work-title{overflow-wrap:anywhere}.h-work-detail summary{cursor:pointer;line-height:1.55}.h-work-hint{display:inline-block;margin-left:8px;color:#246fc4;font-size:12px;white-space:nowrap}.h-work-detail[open] .h-work-hint{color:#68748a}.h-work-body{white-space:pre-wrap;overflow-wrap:anywhere;margin-top:8px;padding:10px 12px;border-left:3px solid #d3e1f1;background:#f7f9fc;font-size:14px;line-height:1.65}.h-work-ticket{display:block;margin-top:5px;color:#68748a;font-size:12px}.h-work-tools{display:flex;justify-content:space-between;align-items:center;gap:12px;margin:16px 0 8px}.h-work-tools h3{margin:0}';
  document.head.appendChild(workCommentStyle);
  const stamp = () => new Date().toLocaleString('ja-JP', {hour12:false,timeZone:'Asia/Tokyo'});
  const seed = clone(window.MOCK_SEED);
  const defaults = {
    actor:'山田 太郎', drafts:[], histories:[], workingPlans:{}, budgetCards:[], inboxDefaultsVersion:2,
    settings:{indirectProject:0,defaultActivity:'調整・連絡',reducedMotion:false,aiLimit:2000,historyLimit:30,showActualMarks:true},
    prompts:[
      {id:'p1',name:'進捗レポート',scope:'全体',text:'対象期間の進捗、期限、承認待ち、未確定事項を整理してください。予定工数から日別の負荷を推測せず、記録されていない事項は不明としてください。'},
      {id:'p2',name:'リスクの洗い出し',scope:'全体',text:'期限・依存関係・未割当・検収待ちから、確認すべきリスクと根拠を整理してください。保存していない属性を推測で補わないでください。'},
      {id:'p3',name:'振り返り',scope:'個人',text:'予定と登録実績の違い、予定外の対応、継続案件への投入を整理してください。未記録の時間を空き時間とみなさないでください。'},
      {id:'p4',name:'依頼した仕事のフォロー',scope:'プロジェクト',text:'依頼者の視点で、復命待ち・承認待ち・差し戻しの仕事と次に確認する点を整理してください。進捗100%と検収完了を区別してください。'},
      {id:'p5',name:'データの点検',scope:'全体',text:'欠けた情報、整合しない日付、担当者や依頼者の未設定、対象範囲の制限を示してください。修正すべき点と、単に取得できない点を区別してください。'}
    ], inputTemplates:[
      {name:'システム入力',p:4,cat:'システム入力',t:'機器番号・契約情報を確認',minutes:60},
      {name:'電話・来客応対',p:4,cat:'電話・来客応対',t:'サービスの問い合わせを受付',minutes:30},
      {name:'質問回答・照会',p:4,cat:'質問回答・照会',t:'工事・契約に関する照会を確認',minutes:60},
      {name:'施設利用受付',p:4,cat:'施設利用受付',t:'地域スタジオの利用を受付',minutes:30}
    ]
  };
  let state = Object.assign(seed, clone(defaults));
  state.settings.indirectProject=4;
  state.reservationBudget=createCableBudget(state);
  state.budgetSchemaVersion=2;
  const snapshotFields=['id','p','v','subject','status','who','requester','s','d','est','done','parent','tracker','category','priority','desc','relations'];
  const sampleRows=clone(state.rows.filter(r=>canViewProject(r.p)));
  function sampleSnapshot(id,type,name,rows,savedAt){return{id,type,name,by:'山田 太郎',savedAt,rows,baseRows:clone(sampleRows),availableFields:[...snapshotFields],relations:clone(state.relations.filter(([a,b])=>rows.some(r=>r.id===a)&&rows.some(r=>r.id===b))),versions:clone(state.versions.filter(v=>rows.some(r=>r.v===v.id)))};}
  const earlier=clone(sampleRows);
  earlier.find(row=>row.id===7004).status='進行中';
  const dateDraft=clone(sampleRows);
  Object.assign(dateDraft.find(row=>row.id===7006),{s:'2028-04-03',d:'2028-04-21'});
  const assignmentDraft=clone(sampleRows);
  assignmentDraft.find(row=>row.id===7103).who='岡田 航';
  state.histories=[sampleSnapshot('seed-history-1112','history','11月12日 週次確認',earlier,'2027-11-12T08:00:00.000Z')];
  state.histories[0].baseRows=clone(earlier);
  state.drafts=[
    sampleSnapshot('seed-draft-dates','draft','残棟の工事日程を見直す案',dateDraft,'2027-11-15T07:30:00.000Z'),
    sampleSnapshot('seed-draft-assign','draft','切替後の稼働確認を交代する案',assignmentDraft,'2027-11-16T00:00:00.000Z')
  ];
  activityModel(state);
  const freshState=clone(state);
  let openingStorage=null, restoredState;
  try {
    openingStorage=localStorage.getItem(KEY);
    restoredState=restoreMockSeed(openingStorage);
  } catch {}
  if(restoredState)state=restoredState;
  else {
    // Older open tabs check these revisions before writing the same storage key.
    state.projectRosterRevision=crypto.randomUUID();
    state.reservationRevision=crypto.randomUUID();
  }
  state.settings=Object.assign({},defaults.settings,state.settings);
  activityModel(state);
  state.workingPlans=state.workingPlans||{};
  state.blockRelations??=[];
  state.journals=state.journals||{};
  // Upgrade saved demo rows without overwriting timestamps recorded by this version.
  const seedRowsById=new Map(seed.rows.map(row=>[+row.id,row]));
  for(const row of state.rows){
    const original=seedRowsById.get(+row.id),logs=state.journals[row.id]||[];
    if(!Object.hasOwn(row,'created_on')){
      const creation=logs.find(log=>log.action==='作成'),time=creation&&inboxTime(creation.at);
      row.created_on=time?new Date(time).toISOString():(original?.created_on||null);
    }
    if(!Object.hasOwn(row,'status_updated_on')){
      const changes=logs.filter(log=>log.action==='変更'&&/^状態：/m.test(String(log.text||''))).map(log=>inboxTime(log.at)).filter(Boolean);
      row.status_updated_on=changes.length?new Date(Math.max(...changes)).toISOString():(original?.status===row.status?original.status_updated_on:row.status==='新規'?row.created_on:null);
    }
  }
  state.inputTemplates=state.inputTemplates||state.templates||clone(defaults.inputTemplates);
  state.preferences=state.preferences||{};
  // Project roles are explicit and independent of department management and membership.
  const directProjectIds = new Set();
  for (const source of [state, ...Object.values(state.workingPlans), ...(state.drafts || []), ...(state.histories || [])]) {
    for (const item of [...(source.rows || []), ...(source.versions || [])]) directProjectIds.add(Number(item.p));
  }
  state.projects.forEach(project => {
    const original = seed.projects.find(item => +item.id === +project.id);
    if (!Array.isArray(project.managers)) project.managers = clone(original?.managers || []);
    if (!Object.hasOwn(project, 'organizingFolder') && original?.organizingFolder && project.name === original.name) {
      project.organizingFolder = !directProjectIds.has(Number(project.id));
    }
  });
  state.issueWatchers??={};
  state.inboxViews=state.inboxViews||{};
  // Apply the new default once to an older saved mock, then retain later user choices.
  if(state.inboxDefaultsVersion!==2){
    for(const view of Object.values(state.inboxViews)){view.unreadOnly=true;view.page=1;}
    state.inboxDefaultsVersion=2;
  }
  const inboxSubscribers=new Set();
  let inboxRevision=0,inboxCache=null;
  const listeners=new Set();
  let undo=[], designOriginal=null, designScenario='normal';
  let savedRosterRevision=restoredState?.projectRosterRevision??null, rosterStale=false;
  let savedReservationRevision=restoredState?.reservationRevision??null, savedStateText;
  const newerBudgetMessage='別のタブで予算または執行が更新されました。再読込してください';
  function storageRevisionMatches(field, revision){
    const raw=localStorage.getItem(KEY);
    const stored=restoreMockSeed(raw);
    return stored ? (stored[field]??null)===revision : savedStateText===undefined && openingStorage===raw;
  }
  function isReservationCurrent(){
    if(designOriginal)return true;
    try{return storageRevisionMatches('reservationRevision',savedReservationRevision);}
    catch{return false;}
  }
  function isRosterCurrent(){
    if(designOriginal)return true;
    try{
      rosterStale=!storageRevisionMatches('projectRosterRevision',savedRosterRevision);
    }catch{rosterStale=true;}
    return !rosterStale;
  }
  window.addEventListener('storage',event=>{
    if(event.key===KEY)isRosterCurrent();
  });
  let notifyTimer=null,lastReason='',toastTimer=null,lastFocus=null,currentPanel=null,batchDepth=0;
  function currentPerson(){return state.people.find(p=>p.name===state.actor)||state.people[0];}
  function canViewProject(id){const p=state.projects.find(p=>String(p.id)===String(id)); const me=currentPerson();return !!p && (p.members?.includes(me.name) || p.managers?.includes(me.name) || p.public===true || (p.public!==false && Boolean(me.dept) && p.dept===me.dept));}
  function canViewIssue(id){const row=state.rows.find(r=>+r.id===+id);return !!row&&canViewProject(row.p);}
  function canEditProject(id){
    const project=state.projects.find(item=>Number(item.id)===Number(id));
    if(!project||!canViewProject(id)||rosterStale)return false;
    return !Array.isArray(project.memberRecords)||['manager','contributor'].includes(projectMemberRole(project,state.actor));
  }
  function canEditIssue(id){
    const row=state.rows.find(item=>Number(item.id)===Number(id));
    return !!row&&canEditProject(row.p);
  }
  function isProjectManager(id){const project=state.projects.find(p=>+p.id===+id);return !!project&&canViewProject(id)&&Array.isArray(project.managers)&&project.managers.includes(state.actor);}
  function canManageVersions(id){return isProjectManager(id);}
  const reservationTask = id => state.rows.find(row => +row.id === +id);
  function privateReservationLine(line, data) {
    return Boolean(line && ((line.projectId!=null && !canViewProject(line.projectId)) ||
      data.executions.some(row=>row.lineId===line.id && row.taskId!=null && !canViewIssue(row.taskId))));
  }
  function readReservation(filters) {
    const data=structuredClone(reservationExecutions.data(filters?.mode));
    const report=budgetReservations.report(data,{...filters,task:reservationTask});
    for(const line of report.lines){
      if(privateReservationLine(line,data)){
        line.private=true;line.name='非公開の明細';line.basis='';line.adjNote='';line.vendor='';line.projectId=null;
      }
      for(const row of line.executions){
        if(!line.private && (row.taskId==null || canViewIssue(row.taskId)))continue;
        row.private=true;row.name='非公開タスク';row.memo='';row.vendor='';row.taskId=null;
      }
    }
    report.vendors=budgetReservations.vendorGroups(report.executions);
    return report;
  }
  function canEditReservation(dept) {
    const person=currentPerson();
    return !rosterStale && Boolean(person.manager || isOrganizationManager(person)) &&
      (!dept || dept===person.dept || person.managedDepts?.includes(dept) || isOrganizationManager(person));
  }
  function mutateReservation(label, dept, change) {
    if(!isRosterCurrent()||!canEditReservation(dept))throw new Error('予算を編集する権限がありません');
    if(!transactReservation(label,()=>{change(state.reservationBudget);return true;}))throw new Error('予算を保存できませんでした');
  }
  const reservationExecutions = createBudgetExecutionStore({
    state:()=>state,canEdit:canEditReservation,privateLine:privateReservationLine,task:reservationTask,
    canEditProject,insertIssue,transact:transactReservation,trialActive:()=>executionMode()==='trial',
  });
  let reservationMode = 'live', reservationModeActor;
  let reservationUnit = '万円';
  const executionMode = () => reservationModeActor === state.actor ? reservationMode : 'live';
  function readObic(cardIds){
    const source=state.reservationBudget;
    const ids=new Set(cardIds ?? source.cards.map(card=>card.id));
    return budgetReservations.reconciliation(source,ids,reservationTask);
  }
  function reflectObic(cardIds){
    if(executionMode()!=='live'||!canEditReservation())throw new Error('OBIC突合は編集できる本登録で実行してください');
    const rows=readObic(cardIds);
    if(rows.some(row=>!canEditReservation(row.dept)))throw new Error('予算カードを編集する権限がありません');
    if(!rows.some(row=>row.difference))return 0;
    const result=transactReservation('OBIC差異を反映',()=>{
      const data=state.reservationBudget;
      const count=budgetReservations.reflectObic(data,readObic(cardIds),
        line=>!privateReservationLine(line,data),()=> 'E-' + crypto.randomUUID());
      budgetReservations.report(data,{task:reservationTask});
      return {count};
    });
    if(!result)throw new Error('OBIC調整を保存できませんでした');
    return result.count;
  }
  function setObic(id,value){
    const card=state.reservationBudget.cards.find(card=>card.id===id);
    if(executionMode()!=='live'||!card)throw new Error('本登録の予算カードを選択してください');
    const amount=budgetExecutionInput.yen(value);
    mutateReservation('OBIC会計実績を更新',card.dept,data=>{
      budgetReservations.put(data,'cards',{id,obicAct:amount});
      readObic([id]);
    });
  }
  let initialBudgetSnapshots;
  function budgetSnapshots(){
    const data=state.reservationBudget;
    if(!initialBudgetSnapshots){
      const seed=freshState.reservationBudget;
      const report=budgetReservations.report(seed,{year:seed.year,task:id=>freshState.rows.find(row=>+row.id===+id)});
      initialBudgetSnapshots=[
        budgetReservations.captureSnapshot(report,{id:'initial-approved',name:seed.year+'年度 期初承認版（当初予算）',
          at:seed.year+'-04-01',mode:'live',basis:'original'}),
        budgetReservations.captureSnapshot(report,{id:'initial-close',name:seed.closedUntil.slice(0,4)+'年'+Number(seed.closedUntil.slice(5))+'月締め時点',
          at:seed.closedUntil,mode:'live'}),
      ];
    }
    return [...initialBudgetSnapshots,...(data.snapshots??[])]
      .filter(snapshot=>snapshot.mode!=='trial'||snapshot.actor===state.actor).map(snapshot=>({
        ...snapshot,lines:snapshot.lines.map(line=>{
          const current=data.lines.find(row=>row.id===line.id);
          return !current||privateReservationLine(current,data)
            ? {...line,name:'非公開の明細',executions:[]} : structuredClone(line);
        }),
      }));
  }
  function saveBudgetSnapshot(filters){
    if(!canEditReservation(filters.department||undefined) || filters.mode!==executionMode())
      throw new Error('この範囲のスナップショットを保存する権限がありません');
    const snapshot=budgetReservations.captureSnapshot(readReservation(filters),{
      id:crypto.randomUUID(),name:'スナップショット',at:new Date().toISOString(),mode:filters.mode,actor:state.actor,
      department:filters.department,category:filters.category,
    });
    return mutateReservation('予算スナップショットを保存',filters.department||undefined,
      data=>(data.snapshots??=[]).push(snapshot));
  }
  function reservationHistory(filters){
    const source=reservationExecutions.data(filters.mode);
    const report=readReservation(filters);
    const visible=new Map();
    for(const row of report.executions.filter(row=>!row.private)){
      visible.set(row.id,row.name);
      const sourceId=row.sourceId||(row.routineMonth&&row.lineId+':'+row.routineMonth);
      if(sourceId)visible.set(sourceId,row.name);
    }
    const lines=new Map(report.lines.filter(line=>!line.private).map(line=>[line.id,line.name]));
    return (source.history??[]).slice().reverse().flatMap(entry=>{
      const name=visible.get(entry.id)??visible.get(entry.sourceId)??lines.get(entry.lineId);
      return name?[{...entry,name}]:[];
    });
  }
  const reservationBudget = {
    get year() { return state.reservationBudget.year; },
    get closedUntil() { return state.reservationBudget.closedUntil; },
    canEdit:canEditReservation,
    get mode() { return executionMode(); },
    get unit() { return reservationUnit; },
    setUnit(unit) {
      if(!['万円','千円','円'].includes(unit)||unit===reservationUnit)return;
      reservationUnit=unit;
      queueMicrotask(()=>{for(const listener of listeners)listener('予算の表示単位');});
    },
    setMode(mode) {
      reservationModeActor=state.actor;
      reservationMode=mode==='trial'?'trial':'live';
    },
    executions:{
      add:reservationExecutions.add,change:reservationExecutions.change,
      importRows:reservationExecutions.importRows,bundle:reservationExecutions.bundle,correct:reservationExecutions.correct,
    },
    report: readReservation,
    obicActual: (cardId, closedUntil) => budgetReservations.obicActual(state.reservationBudget, cardId, closedUntil, reservationTask),
    reconciliation:readObic,reflectObic,setObic,snapshots:budgetSnapshots,saveSnapshot:saveBudgetSnapshot,
    history:reservationHistory,
    compare:filters=>budgetReservations.compareTrials(readReservation({...filters,mode:'live'}),readReservation({...filters,mode:'trial'})),
    put(type, fields) {
      if(!['cards','items','lines'].includes(type))throw new Error('予算データの種類を選択してください');
      const data=state.reservationBudget;
      const old=data[type].find(record=>record.id===fields.id);
      const scope=value=>{
        if(type==='cards'||type==='items')return value.dept;
        return data.cards.find(card=>card.id===value.cardId)?.dept;
      };
      const targetLine=type==='lines'?{...old,...fields}:null;
      if(privateReservationLine(type==='lines'?old:null,data)||privateReservationLine(targetLine,data)||(old&&!canEditReservation(scope(old))))throw new Error('予算を編集する権限がありません');
      return mutateReservation('予算の更新',scope({...old,...fields}),value=>{
        budgetReservations.put(value,type,fields);
        budgetReservations.report(value,{task:reservationTask});
      });
    },
    updateRecurring(id, options) {
      const data=state.reservationBudget;
      const line=data.lines.find(record=>record.id===id);
      const dept=data.cards.find(card=>card.id===line?.cardId)?.dept;
      if(privateReservationLine(line,data))throw new Error('予算を編集する権限がありません');
      return mutateReservation('定例執行の更新',dept,value=>{
        budgetReservations.updateRecurring(value,id,{...options,task:reservationTask});
        budgetReservations.report(value,{task:reservationTask});
      });
    },
  };
  state.budgetCards ??= [];
  const budgets = budgetModel.createStore({
    state: () => state, canView: canViewProject, canManage: canManageVersions, checkpoint, notify, toast,
    readPayments: (record, live) => live ? payments.capture() : payments.readCapture(record.payments)
  });
  budgets.revisions = budgetRevisions.createStore({
    state: () => state, canView: canViewProject, canViewIssue, canManage: canManageVersions, transact,
    readCosts: (...args) => costs.read(...args), readPayment: id => payments.read(id)
  });
  budgets.templates = budgetTemplates.createStore({
    state: () => state, canView: canViewProject, canManage: canManageVersions, transact,
    insertIssue: row => insertIssue(row, undefined, row.id), nextIssueId: nextTemplateIssueId,
    rates: () => costs.rates()
  });
  const payments = paymentModel.createStore({
    state: () => state, canView: canViewProject, canManage: canManageVersions,
    transact, insertIssue,
    activityForLink: (projectId, uid) => costs.read({ type:'live' }, { projectId }).details.find(row => row.uid === uid)
  });
  budgets.recurring = recurringBudgets.createStore({
    state: () => state, canView: canViewProject, canManage: canManageVersions, readPayment: payments.read, transact
  });
  budgets.calendar = () => {
    const { cards, versions } = budgets.read({ type: 'live' });
    return {
      cards, versions,
      projects: state.projects.filter(project => canViewProject(project.id)).map(({ id, name }) => ({ id, name })),
      issues: state.rows.filter(issue => canViewProject(issue.p)).map(({ id, p, v, subject, d }) => ({ id, p, v, subject, d })),
      payments: payments.capture(),
      annualLimits: structuredClone((state.recurringBudgets ?? []).filter(item => canViewProject(item.projectId)))
    };
  };
  const directory=createUserDirectory(()=>state,transact);
  function groupsFor(name){return userGroupNames(state.people.find(person=>person.name===name));}
  const projectMembers=createProjectMemberStore({
    state:()=>state,canView:canViewProject,canManage:isProjectManager,groupsFor,isCurrent:isRosterCurrent,
    transact:(label,change)=>transact(label,()=>{
      if(!change())return false;
      state.projectRosterRevision=crypto.randomUUID();
      return true;
    })
  });
  function managedPeople(){
    const me=currentPerson();
    const departments=me.managedDepts??[];
    return state.people.filter(person=>person.name===me.name ||
      (me.manager&&userGroupNames(person).some(group=>departments.includes(group))));
  }
  const costs = activityCost.createStore({
    state: () => state, managedPeople: () => managedPeople().map(person => person.name),
    canViewProjectPerson: (id, user) => isProjectManager(id) && state.projects.find(project=>+project.id===+id)?.members?.includes(user),
    canViewProject, canManageRates: () => isOrganizationManager(currentPerson()), checkpoint, notify,
    canViewIssue, readInvoices: payments.costSources
  });
  const meetings = meetingActuals.createStore({
    state: () => state, managedPeople: () => managedPeople().map(person => person.name),
    canViewProject, transact, normalize: entry => normalizeActivityEntry(state, entry)
  });
  const newerStateMessage='別のタブで業務データが更新されました。再読込してください';
  function isStateCurrent(){
    if(designOriginal)return true;
    try{return localStorage.getItem(KEY)===(savedStateText??openingStorage);}
    catch{return false;}
  }
  function save(){
    if(designOriginal){
      document.getElementById('save-label')?.replaceChildren(document.createTextNode('シナリオ内の一時作業'));
      return;
    }
    if(!isRosterCurrent()){
      document.getElementById('save-label')?.replaceChildren(document.createTextNode('別のタブでメンバーが変わりました。再読込してください'));
      return false;
    }
    if(!isReservationCurrent()){
      document.getElementById('save-label')?.replaceChildren(document.createTextNode(newerBudgetMessage));
      return false;
    }
    state.schema='municipal240-v1';
    try{
      if (!isStateCurrent()) {
        document.getElementById('save-label')?.replaceChildren(document.createTextNode(newerStateMessage));
        return false;
      }
      const serialized=JSON.stringify(state);
      localStorage.setItem(KEY,serialized);
      savedStateText=serialized;
      savedReservationRevision=state.reservationRevision??null;
      savedRosterRevision=state.projectRosterRevision??null;
      document.getElementById('save-label')?.replaceChildren(document.createTextNode('このブラウザに保存'));
    }
    catch(e){document.getElementById('save-label')?.replaceChildren(document.createTextNode('この画面内で保持'));return false;}
  }
  function notify(reason='更新'){
    inboxRevision++;inboxCache=null;
    lastReason=reason;const saved=save();clearTimeout(notifyTimer);
    notifyTimer=setTimeout(()=>{renderBar();applyAppearance();for(const fn of listeners){try{fn(lastReason);}catch(e){console.error('frame update',e);}}emitInbox();},0);
    return saved;
  }
  function checkpoint(label='変更'){
    if(batchDepth)return;
    const json=JSON.stringify(state);if(undo.at(-1)?.json===json)return;
    undo.push({json,label});if(undo.length>25)undo.shift();
  }
  function batch(label,fn){if(!batchDepth)checkpoint(label);batchDepth++;try{return fn();}finally{batchDepth--;}}
  function transact(label,change){
    const before=clone(state), previousUndo=undo.slice();
    checkpoint(label);
    let saved=false;
    try{
      const result=change();
      saved=!!result&&notify(label)!==false;
      return saved?result:false;
    }finally{
      if(!saved){state=before;undo=previousUndo;}
    }
  }
  function transactReservation(label,change){
    if(!designOriginal && localStorage.getItem(KEY)!==savedStateText)throw new Error(newerBudgetMessage);
    return transact(label,()=>{
      const result=change();
      if(result)state.reservationRevision=crypto.randomUUID();
      return result;
    });
  }
  function toast(message){
    const t=document.getElementById('hub-toast');if(!t)return;
    t.textContent=message;t.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>t.classList.remove('show'),4200);
  }
  function journal(id,text,action='変更'){
    const list=state.journals[id]||(state.journals[id]=[]);
    list.push({uid:'j-'+Date.now()+'-'+Math.random().toString(36).slice(2,6),by:state.actor,at:stamp(),text,action,private:false});
  }
  function visibleIssueJournal(entry){
    if(entry.by===state.actor)return entry;
    if(entry.private)return null;
    if(entry.commentPrivate)return {...entry,text:entry.changes,comment:false};
    return entry;
  }
  function issueHistory(id){
    if(!canViewIssue(id))return [];
    return (state.journals[id]??[]).map(visibleIssueJournal).filter(Boolean);
  }
  function addComment(id,text,options={}){
    const issueId=Number(id),body=String(text||'').trim();
    if(!canEditIssue(issueId)){toast('このタスクへコメントする権限がありません');return false;}
    if(!body){toast('コメントを入力してください');return false;}
    checkpoint('コメントを追加');
    const entry={uid:'j-'+Date.now()+'-'+Math.random().toString(36).slice(2,8),by:state.actor,at:new Date().toISOString(),text:body,action:'コメント',private:!!options.private};
    (state.journals[issueId]||(state.journals[issueId]=[])).push(entry);
    notify('コメントを追加');return entry;
  }
  const issueTodos = createIssueTodoStore({state:()=>state, canView:canViewIssue, canEdit:canEditIssue, toast, save, checkpoint, notify});
  function editDraftBlockRelation(rows,from,to,remove=false){
    if(![from,to].every(id=>rows.some(row=>Number(row.id)===Number(id)&&canEditProject(row.p))))return false;
    const plan=state.workingPlans[state.actor];
    if(!plan)return false;
    const edges=plan.blockRelations??state.blockRelations;
    const error=remove?'':blockingRelations.addError(rows,edges,from,to);
    if(error){toast(error);return false;}
    checkpoint('ブロック関係を仮登録');
    plan.baseBlockRelations??=clone(state.blockRelations);
    plan.blockRelations=remove?edges.filter(edge=>edge.from!==from||edge.to!==to):[...edges,{type:'blocks',from,to}];
    save();
    return true;
  }
  function editBlockRelation(from,to,remove=false){
    if(!canEditIssue(from)||!canEditIssue(to)){toast('タスクのブロック関係を変更する権限がありません');return false;}
    const edges=state.blockRelations;
    const error=remove?'':blockingRelations.addError(state.rows,edges,from,to);
    if(error){toast(error);return false;}
    checkpoint(remove?'ブロック関係を削除':'ブロック関係を追加');
    state.blockRelations=remove?edges.filter(edge=>edge.from!==from||edge.to!==to):[...edges,{type:'blocks',from,to}];
    notify('ブロック関係');
    return true;
  }
  function blockReleaseNotices(before,beforeRelations=state.blockRelations){
    if(designOriginal)return;
    for(const row of blockingRelations.released(before,state.rows,beforeRelations,state.blockRelations)){
      if(!row.who)continue;
      journal(row.id,'未完了のブロック元がすべて完了しました','ブロック解除');
      Object.assign(state.journals[row.id].at(-1),{recipient:row.who,blockRelease:true});
    }
  }
  function issueExecutionCheck(id){
    const task=canViewIssue(id)?reservationTask(id):null;
    const rows=budgetReservations.taskExecutions(state.reservationBudget,task);
    if(rows.length)return {
      linked:true, rows:rows.some(row=>privateReservationLine(state.reservationBudget.lines.find(line=>line.id===row.lineId),state.reservationBudget))?[]:rows,
      missing:rows.filter(row=>row.aa==null).length, completed:budgetReservations.completed(task.status),
    };
    const linked=(state.payments ?? []).some(payment=>Number(payment.issueId)===Number(id));
    const payment=linked?payments.read(id):null;
    const amounts=payment?.allocations?.map(stage=>{
      const {movements}=paymentAllocation.balance(stage);
      return movements.length?movements.reduce((sum,entry)=>sum+entry.amount,0):null;
    })??[payment?.actual?.amount??null];
    const missing=linked?amounts.filter(amount=>!Number.isSafeInteger(amount)||amount<0).length:0;
    const total=amounts.reduce((sum,amount)=>sum+amount,0);
    const amount=linked&&payment&&missing===0&&Number.isSafeInteger(total)?total:null;
    return {linked,missing,amount};
  }
  function issueExecutionLocked(row){
    if(budgetReservations.taskExecutions(state.reservationBudget,row).some(entry=>budgetReservations.isLocked(state.reservationBudget,entry)))return true;
    const closedUntil=state.closedUntil??state.settings.closedUntil;
    return row?.status==='完了'&&!!closedUntil&&(state.payments ?? []).some(payment=>{
      if(Number(payment.issueId)!==Number(row.id))return false;
      const movements=(payment.allocations??[]).flatMap(stage=>paymentAllocation.balance(stage).movements);
      return [payment.actual,...movements].some(execution=>{
        const month=execution?.serviceMonth;
        return month&&month.slice(0,7)<=String(closedUntil).slice(0,7);
      });
    });
  }
  function saveIssueSheet(id,patch,{expected,actor,comment='',privateComment=false,files=[],confirmedAmount,executionInputs}={}){
    if(!isRosterCurrent())return '別のタブでメンバーが変わりました。再読込してください';
    const row=state.rows.find(item=>Number(item.id)===Number(id));
    const error=issueSheetChangeError(row,patch,expected,actor===state.actor,canEditIssue(id));
    if(error)return error;
    const fields=Object.keys(patch);
    const note=String(comment).trim();
    const status=patch.status??row.status;
    const statusChanged=status!==row.status;
    if(statusChanged&&status==='差し戻し'){
      if(!note)return '差し戻し理由を入力してください';
      if(privateComment)return '差し戻し理由は担当者が確認できる公開コメントで保存してください';
    }
    if(statusChanged&&!budgetReservations.completed(status)&&issueExecutionLocked(row))return '月次締済みの執行が含まれるため完了を解除できません（赤黒訂正を使用してください）';
    if(statusChanged&&status==='完了'){
      const execution=issueExecutionCheck(id);
      if(execution.linked && (execution.rows ? !executionInputs : execution.amount==null||execution.amount!==confirmedAmount))return '執行額を確認してください';
    }
    if(!fields.length&&!note&&!files.length)return true;
    const action=statusChanged?({'承認待ち':'復命','完了':'検収','差し戻し':'差し戻し'}[status]??'変更'):fields.length?'変更':'コメント';
    const label='タスク単票を保存';
    let accepted=false;
    const saved=transact(label,()=>{
      const result=updateIssue(id,patch,label,{deferPersistence:true,journal:false,executionInputs});
      if(!result)return false;
      const changes=fields.map(key=>issueFieldChange(key,expected[key],row[key])).join('\n');
      const body=[note,files.length?'添付：'+files.map(file=>file.name).join('、'):''].filter(Boolean).join('\n');
      journal(id,body||changes,action);
      const privateNote=!!privateComment&&!!body;
      Object.assign(state.journals[id].at(-1),{changes,comment:!!body,private:privateNote&&!changes,commentPrivate:privateNote&&!!changes});
      if(files.length)(state.issueAttachments??={})[id]=[...(state.issueAttachments[id]??[]),...files.map(file=>({...file,privateTo:privateComment?state.actor:null}))];
      accepted=true;
      return true;
    });
    return saved?true:accepted?'このブラウザに保存できませんでした':'状態または操作権限を確認してください';
  }
  function removeIssueAttachment(id,attachmentId){
    if(!canEditIssue(id)||!state.issueAttachments?.[id]?.some(file=>file.id===attachmentId&&(!file.privateTo||file.privateTo===state.actor)))return false;
    return transact('添付を削除',()=>{
      state.issueAttachments[id]=state.issueAttachments[id].filter(file=>file.id!==attachmentId);
      return true;
    });
  }
  const issueFieldNames={subject:'題名',who:'担当者',requester:'依頼者',status:'状態',s:'開始日',d:'期日',done:'作業進捗',est:'予定工数',desc:'説明',tracker:'トラッカー',category:'カテゴリ',v:'ユニット'};
  const issueFieldChange=(key,from,to)=>`${issueFieldNames[key]||key}：${String(from??'未設定')} → ${String(to??'未設定')}`;
  function updateIssue(id,patch,label='タスクを更新',options={}){
    if(!isStateCurrent()){toast(newerStateMessage);return false;}
    if(!isRosterCurrent()){toast('別のタブでメンバーが変わりました。再読込してください');return false;}
    const r=state.rows.find(x=>+x.id===+id);if(!r||!canEditIssue(id)){toast('このタスクの詳細を更新する権限がありません');return false;}
    const next={...patch};
    delete next.id;delete next.created_on;delete next.status_updated_on;
    if(Object.hasOwn(next,'status')&&![...TODO_STATES,'検収済'].includes(next.status)){
      toast('タスクの状態を選択してください');return false;
    }
    if(next.requester && next.requester!==r.requester && (r.status==='承認待ち'||r.requester!==state.actor)){toast('依頼者の変更は現在の依頼者が、承認待ち以外で行います');return false;}
    if(next.status && next.status!==r.status){
      if(!budgetReservations.completed(next.status)&&issueExecutionLocked(r)){toast('月次締済みの執行が含まれるため完了を解除できません（赤黒訂正を使用してください）');return false;}
      const error=budgetReservations.completed(next.status)&&blockingRelations.completionError(state.rows,state.blockRelations,Number(id),canViewIssue);
      if(error){toast(error);return false;}
      if(budgetReservations.completed(next.status)&&issueTodos.hasOpen(id)){toast('未完了のTODOがあるため、タスクを完了できません');return false;}
      const self=r.requester===state.actor&&r.who===state.actor;
      if(next.status==='承認待ち'&&r.who!==state.actor){toast('担当者として復命してください');return false;}
      if(budgetReservations.completed(next.status)&&!(r.requester===state.actor&&(r.status==='承認待ち'||self))){toast('承認待ちの仕事は依頼者が承認します');return false;}
      if(next.status==='差し戻し'&&!(r.status==='承認待ち'&&r.requester===state.actor)){toast('差し戻しは承認待ちの依頼者が行います');return false;}
    }
    if(next.p && !canEditProject(next.p)){toast('移動先のプロジェクトを選べません');return false;}
    const nextProject=next.p??r.p,nextVersion=Object.prototype.hasOwnProperty.call(next,'v')?next.v:r.v;
    if(nextVersion && !state.versions.some(v=>+v.id===+nextVersion&&+v.p===+nextProject)){toast('登録先プロジェクトのユニットを選択してください');return false;}
    const diff=Object.keys(next).filter(k=>JSON.stringify(next[k])!==JSON.stringify(r[k]));
    if(!diff.length)return r;
    const execution=issueExecutionCheck(id);
    let reservationChanges=[];
    if(execution.rows && (diff.includes('status')||diff.includes('d'))){
      try {
        if(diff.includes('status')&&executionMode()==='trial'&&
            (budgetReservations.completed(next.status)||execution.completed||next.status==='差し戻し'))throw new Error('執行の確定・差し戻しは本登録で実行してください');
        if(!execution.rows.length&&diff.includes('status'))throw new Error('非公開の執行を更新する権限がありません');
        reservationChanges=budgetReservations.executionTransition(state.reservationBudget,r,next,options.executionInputs);
        if(reservationChanges.length){
          if(!designOriginal&&localStorage.getItem(KEY)!==savedStateText)throw new Error(newerBudgetMessage);
          const preview=clone(state.reservationBudget);
          budgetReservations.applyExecutionTransition(preview,reservationChanges,state.actor);
          budgetReservations.report(preview,{task:taskId=>+taskId===+id?{...r,...next}:reservationTask(taskId)});
        }
      }catch(error){toast(error.message);return false;}
    }
    if(reservationChanges.length&&!options.deferPersistence){
      return transactReservation(label,()=>updateIssue(id,next,label,{...options,deferPersistence:true}));
    }
    checkpoint(label);
    const text=options.journal===false?'':diff.map(key=>issueFieldChange(key,r[key],next[key])).join('\n');
    const statusChanged=diff.includes('status');
    const before=next.status==='完了'&&statusChanged&&!options.deferBlockNotices?state.rows.map(row=>row===r?{...r}:row):null;
    Object.assign(r,next);if(statusChanged)r.status_updated_on=new Date().toISOString();if(next.status==='完了')r.done=100;
    if(reservationChanges.length){
      budgetReservations.applyExecutionTransition(state.reservationBudget,reservationChanges,state.actor);
      state.reservationRevision=crypto.randomUUID();
    }
    if(before)blockReleaseNotices(before);
    if(options.journal!==false)journal(id,text);
    if (!options.deferPersistence) notify(label);
    return r;
  }
  function nextTemplateIssueId(){
    const drafts=[...Object.values(state.workingPlans),...state.drafts];
    return Math.max(9000,...state.rows.map(row=>+row.id),
      ...drafts.flatMap(plan=>(plan.rows??[]).filter(row=>row.isNew).map(row=>+row.id)))+1;
  }
  function insertIssue(fields, beforeInsert=()=>{},reservedId){
    if(!isStateCurrent()){toast(newerStateMessage);return false;}
    if(!isRosterCurrent()){toast('別のタブでメンバーが変わりました。再読込してください');return false;}
    const p=+fields.p||state.settings.indirectProject;if(!canEditProject(p)){toast('登録先プロジェクトを選択してください');return false;}
    if(fields.v&&!state.versions.some(v=>+v.id===+fields.v&&+v.p===p)){toast('登録先プロジェクトのユニットを選択してください');return false;}
    if(reservedId!=null && reservedId!==nextTemplateIssueId())return false;
    beforeInsert();
    const id=reservedId??Math.max(9000,...state.rows.map(row=>+row.id))+1;
    const r={id,p,v:null,subject:'新しい仕事',status:'新規',who:state.actor,requester:state.actor,s:null,d:null,est:null,done:0,parent:null,desc:'',tracker:'検討・問合せ',category:'共通業務',priority:'通常',...fields,id,p};
    r.created_on=new Date().toISOString();r.status_updated_on=r.created_on;
    if(!r.requester)r.requester=state.actor;
    state.rows.push(r);journal(id,'タスクを作成しました','作成');return r;
  }
  function addIssue(fields){
    const row=insertIssue(fields,()=>checkpoint('タスクの作成'));
    if(row)notify('タスクの作成');
    return row;
  }
  function normalizeVersion(fields){
    return {p:Number(fields.p),name:String(fields.name||'').trim(),due:String(fields.due||'').trim()||null,closed:fields.closed===true,description:String(fields.description||''),parentVersionId:fields.parentVersionId == null || fields.parentVersionId === '' ? null : Number(fields.parentVersionId)};
  }
  function validateVersion(fields,excludeId=null){
    const value=normalizeVersion(fields);
    if(!canManageVersions(value.p))return 'このプロジェクトのユニットを管理する権限がありません';
    if(!value.name)return 'ユニット名を入力してください';
    if(value.name.length>200)return 'ユニット名は200文字以内で入力してください';
    if(value.due){
      const date=new Date(value.due+'T00:00:00Z');
      if(!/^\d{4}-\d{2}-\d{2}$/.test(value.due)||!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==value.due)return '期日を正しい日付で入力してください';
    }
    if(state.versions.some(v=>+v.id!==+excludeId&&+v.p===value.p&&v.name===value.name))return '同じプロジェクトに同名のユニットがあります';
    return budgetModel.parentError({...value,id:excludeId},state.versions);
  }
  function addVersion(fields){
    const next=normalizeVersion(fields),error=validateVersion(next);
    if(error){toast(error);return false;}
    checkpoint('ユニットを追加');
    const value={...next,id:Math.max(0,...state.versions.map(v=>Number(v.id)||0))+1};
    state.versions.push(value);notify('ユニットを追加');return value;
  }
  function updateVersion(id,patch){
    const version=state.versions.find(v=>+v.id===+id);
    if(!version){toast('編集するユニットが見つかりません');return false;}
    if(patch.p!=null&&+patch.p!==+version.p){toast('ユニットの所属プロジェクトは変更できません');return false;}
    const next=normalizeVersion({...version,...patch,p:version.p}),error=validateVersion(next,version.id);
    if(error){toast(error);return false;}
    if(Object.keys(next).every(key=>(version[key]??null)===(next[key]??null)))return version;
    checkpoint('ユニットを編集');Object.assign(version,next);notify('ユニットを編集');return version;
  }
  const activity = createActivityStore({state:()=>state, canViewProject, isProjectManager, currentPerson, checkpoint, notify, save, toast,
    groupsForState:directoryGroupNames,canManageOrganization:()=>isOrganizationManager(currentPerson())});
  function setEntries(user,entries,label='予定・実績を保存'){
    if(user!==state.actor){toast('他の職員の予定・実績は閲覧用です');return false;}
    if(entries.some(e=>!(+e.e>+e.s) && e.duration==null)){toast('開始と終了の時刻を確認してください');return false;}
    const previous=new Map(state.entries.filter(entry=>entry.user===user).map(entry=>[entry.uid,entry]));
    const outlook=Array.from(previous.values()).filter(entry=>entry.outlook);
    const editable=entries.filter(entry=>!previous.get(entry.uid)?.outlook);
    const normalized=editable.map(x=>{const e=normalizeActivityEntry(state,{...x,user});e.uid=e.uid||('e-'+Date.now()+'-'+Math.random().toString(36).slice(2,8));return e;});
    if(normalized.some(e=>e.scopeType==='project'&&!canViewProject(e.p)&&+previous.get(e.uid)?.p!==+e.p)){toast('登録先プロジェクトの権限を確認してください');return false;}
    const invalid=normalized.some(e=>{
      if(e.id || e.outlook)return false;
      const old=previous.get(e.uid)||previous.get(e.sourceUid);
      if(old&&old.scopeType===e.scopeType&&old.scopeId===e.scopeId&&old.activityId===e.activityId)return false;
      return e.scopeType==='group' ? e.scopeId!==currentPerson().dept || !activity.cards('group',e.scopeId).some(card=>card.activityId===e.activityId)
        : !canViewProject(e.p) || !activity.cards('project',e.scopeId).some(card=>card.activityId===e.activityId);
    });
    if(invalid){toast('帰属先で使用できる活動カテゴリを選択してください');return false;}
    if(!meetings.canSaveEntries(normalized)){toast('同じ参加者・開催回の実績は一件だけ登録できます');return false;}
    return transact(label,()=>{
      state.entries=state.entries.filter(entry=>entry.user!==user).concat(normalized,outlook);
      return true;
    });
  }
  function setTodo(user,data,label='やる仕事を保存'){
    if(user!==state.actor)return false;
    state.todo[user]={today:[...(data.today||[])],week:[...(data.week||[])],fav:[...(data.fav||[])],date:state.today};notify(label);return true;
  }
  function undoLast(){
    const record=undo.at(-1);
    if(!record)return toast('取り消せる操作がありません');
    if(!isRosterCurrent())return toast('別のタブでメンバーが変わりました。再読込してください');
    if(!isReservationCurrent())return toast(newerBudgetMessage);
    const before=JSON.parse(record.json), current=state;
    if(before.projectRosterRevision!==current.projectRosterRevision){
      const previous=new Map(before.projects.map(project=>[project.id,project]));
      const changed=current.projects.filter(project=>JSON.stringify(projectMemberRecords(project))!==
        JSON.stringify(projectMemberRecords(previous.get(project.id))));
      if(changed.length&&(before.actor!==current.actor||changed.some(project=>!isProjectManager(project.id))))
        return toast('メンバー変更は操作したプロジェクト管理者が取り消してください');
      before.projectRosterRevision=changed.length?crypto.randomUUID():current.projectRosterRevision;
    }
    if(before.reservationRevision!==current.reservationRevision){
      if(before.actor!==current.actor||!canEditReservation())return toast('予算の変更は操作した編集者が取り消してください');
      before.reservationRevision=crypto.randomUUID();
    }
    state=before;
    if(notify('取り消し')===false){state=current;return toast('取り消しを保存できませんでした');}
    undo.pop();
    toast(record.label+'を取り消しました');
  }
  const screenApis = new Map();
  const screens = () => [...document.querySelectorAll('.frames > [data-mock-view]')];
  const activeScreen = () => screens().find(screen => screen.classList.contains('on'));
  function registerScreen(id, api) { screenApis.set(id, api); }
  function getGantt(){return screenApis.get('f-gantt');}
  function getCalendar(){return screenApis.get('f-cal');}
  // 表示名（タスク管理・工数管理・ホーム）と内部のキー（ガント・工数管理・稼働日）の対応。保存済みの activeTab はそのまま使える。
  const TAB_DEFAULT='ポータル';
  const TAB_KEYS={'通知':'通知','ガント':'ガント','タスク管理':'ガント','工数管理':'工数管理','時間管理':'工数管理','活動':'工数管理','タスク':'ガント','稼働日':'稼働日','ホーム':'ポータル','ポータル':'ポータル','予算':'予算','ユーザー':'ユーザー'};
  const homeTabs=new Set(['ポータル','稼働日','通知']);
  const appHeader=document.getElementById('app-header');
  const homeNavigation=document.getElementById('home-navigation');
  const settingsView=document.getElementById('app-settings');
  const guideView=document.getElementById('app-guide');
  const settingsButton=document.getElementById('hub-settings');
  const guideButton=document.getElementById('hub-help');
  let settingsOrigin=null;
  const canOpenUsers=directory.canOpen;
  function updateNavigation(name){
    const home=homeTabs.has(name);
    homeNavigation.hidden=!home || !settingsView.hidden;
    for(const tab of document.querySelectorAll('[data-app-tab], [data-home-tab]')){
      const key=tab.dataset.appTab || tab.dataset.homeTab;
      const selected=tab.dataset.appTab && home ? key==='ホーム' : key===name;
      if(selected)tab.setAttribute('aria-current','page');
      else tab.removeAttribute('aria-current');
    }
  }
  function closeSettings(restoreFocus=true){
    if(settingsView.hidden)return;
    closeGuide(false);
    settingsView.hidden=true;
    settingsView.replaceChildren();
    settingsButton.setAttribute('aria-expanded','false');
    const screen=activeScreen();
    if(screen){screen.inert=false;screen.setAttribute('aria-hidden','false');}
    updateNavigation(state.activeTab);
    const origin=settingsOrigin;
    settingsOrigin=null;
    if(restoreFocus){
      const available=origin?.isConnected&&!origin.disabled&&!origin.closest('[hidden], [inert]')&&origin.getClientRects().length>0;
      (available?origin:settingsButton).focus();
    }
  }
  function closeGuide(restoreFocus=true){
    if(guideView.hidden)return;
    guideView.hidden=true;
    guideButton.setAttribute('aria-expanded','false');
    if(restoreFocus)guideButton.focus();
  }
  function switchTab(name){
    closeGuide(false);
    closeSettings(false);
    name=TAB_KEYS[name]||TAB_DEFAULT;
    if(name==='ユーザー'&&!canOpenUsers())name=TAB_DEFAULT;
    entryOverlay=false;
    const selected={'ポータル':'f-portal','稼働日':'f-cal','工数管理':'f-kousu','通知':'f-inbox','予算':'f-budget','ガント':'f-gantt','ユーザー':'f-users'}[name];
    screens().forEach(f=>{f.classList.toggle('on',f.id===selected);f.classList.remove('modal-overlay');f.inert=f.id!==selected;f.setAttribute('aria-hidden',f.id===selected?'false':'true');});
    getGantt()?.setModalOnly?.(false);
    getCalendar()?.setTicketCovered?.(false);
    state.activeTab=name;
    updateNavigation(name);
    save();
    screenApis.get(selected)?.activate?.();
  }
  function openBudgetRecord(record, returnTab='予算', backLabel='予算カレンダーへ戻る') {
    switchTab('ガント');
    const back = () => switchTab(returnTab);
    if (getGantt()?.openBudgetRecord?.(record, back, backLabel)) return true;
    back();
    toast(record.projectId!=null?'プロジェクト単票を開けませんでした':'予算明細を開けませんでした');
    return false;
  }
  function openReservationRecord(type,id){
    const gantt=getGantt();
    if(!gantt?.openReservationRecord)return false;
    const fromOther=prepareTicketSurface();
    const opened=gantt.openReservationRecord(type,id,{modalOnly:fromOther});
    if(!opened&&fromOther)switchTab(state.activeTab||'稼働日');
    return opened;
  }
  function managedDepartments(){
    return [...(currentPerson()?.managedDepts ?? [])];
  }
  function portalManaged(period, year){
    return portalManagedRows(state,{canViewProject,isProjectManager,payments:payments.capture()},period,year);
  }
  function hasPortalManaged(){
    return managedDepartments().length > 0 || state.projects.some(project=>project.parent&&isProjectManager(project.id));
  }
  function departmentBudget(department, year){
    if(!managedDepartments().includes(department))return null;
    return portalDepartmentBudget(state,department,year);
  }
  function unitPaymentTotals(versionId){
    const version=state.versions.find(item=>item.id===versionId);
    if(!version||!canViewProject(version.p))return null;
    const versions=portalUnitVersions(state.versions,version);
    const taskIds=new Set(state.rows.filter(row=>row.p===version.p&&versions.has(row.v)).map(row=>row.id));
    return portalReservationTotals(readReservation({year:reservationBudget.year,taskIds}).total);
  }
  function sheetScope(projectId,versionId=null){
    if(!canViewProject(projectId))return null;
    const version=versionId==null?null:state.versions.find(item=>item.id===versionId&&item.p===projectId);
    if(versionId!=null&&!version)return null;
    const units=version?portalUnitVersions(state.versions,version):null;
    const tasks=state.rows.filter(row=>row.p===projectId&&(!units||units.has(row.v)));
    const ids=new Set(tasks.map(row=>row.id));
    const activity=state.entries.filter(entry=>entry.kind==='act'&&entry.p===projectId&&entry.scopeType!=='group'&&
      (entry.id?ids.has(entry.id):!units)).map(entry=>({
        issueId:entry.id||null,date:entry.date,person:entry.user,category:entry.cat,
        title:splitWorkComment(entry.t).title,hours:activityHours(entry)
      })).sort((a,b)=>b.date.localeCompare(a.date));
    const report=readReservation({year:reservationBudget.year,taskIds:ids});
    return {tasks,activity,payment:portalReservationTotals(report.total),
      vendors:report.vendors.filter(vendor=>vendor.id).map(vendor=>vendor.name)};
  }
  function openPortalProject(projectId){
    if(!canViewProject(projectId))return false;
    return openBudgetRecord({projectId},'ポータル');
  }
  function openPortalUnit(versionId){
    return openBudgetRecord({versionId},'ポータル','管理対象へ戻る');
  }
  function directoryGroup(group){
    if(!directory.canViewGroup(group))return null;
    const year=reservationBudget.year;
    const period=activityPeriod(state.today,'week');
    const overview=directory.canEditGroup(group)?
      portalManaged(period,year).find(row=>row.kind==='department'&&row.id===group):null;
    return {people:directory.members(group),year,overview};
  }
  function directoryPerson(name){
    const person=directory.person(name);
    if(!person)return null;
    const period=activityPeriod(state.today,'week');
    const entries=state.entries.filter(entry=>entry.user===name&&entry.date>=period.start&&entry.date<=period.end);
    const visible=entry=>portalVisibleActivity(entry,canViewProject,canViewIssue);
    const assignments=state.rows.filter(row=>row.who===name&&canViewIssue(row.id));
    const tasks=assignments.filter(row=>row.status!=='完了');
    const days=Array.from({length:7},(_,index)=>{
      const date=new Date(period.start+'T00:00:00Z');
      date.setUTCDate(date.getUTCDate()+index);
      const day=date.toISOString().slice(0,10);
      const records=entries.filter(entry=>entry.date===day);
      return {date:day,hours:portalActivity(records,period).total,
        records:records.toSorted((left,right)=>(left.s??1440)-(right.s??1440)).map(entry=>({
          s:entry.s,e:entry.e,kind:entry.kind,
          label:visible(entry)?(splitWorkComment(entry.t).title|| (entry.id?'タスク関連':'定常活動')):'非公開の記録'
        }))};
    });
    const execution=directory.canEdit()?portalPaymentTotals(payments.capture(),new Set(assignments.map(row=>row.id))):null;
    return {person,tasks,days,execution,metrics:portalTaskMetrics(tasks,state.today),
      activity:portalActivity(entries,period),visibleActivity:portalActivity(entries.filter(visible),period)};
  }
  function openUserGroup(group,fromPortal=false,focusPortal=null){
    if(!directory.canViewGroup(group))return false;
    switchTab('ユーザー');
    screenApis.get('f-users')?.selectGroup(group,fromPortal,null,focusPortal);
    return true;
  }
  function prepareTicketSurface(){
    if(entryOverlay){const g=document.getElementById('f-gantt');getGantt()?.setModalOnly?.(true);getCalendar()?.setTicketCovered?.(true);g.classList.add('modal-overlay');g.inert=false;g.setAttribute('aria-hidden','false');document.getElementById('f-cal').inert=true;return true;}
    const gantt=getGantt(),current=activeScreen();
    // ホーム・工数管理から開くときは、タスク管理の単票だけを重ねる。
    const fromOther=!!current&&current.id!=='f-gantt';
    // Hide the Gantt background before its frame can become visible.
    gantt?.setModalOnly?.(fromOther);
    if(fromOther){if(current.id==='f-cal')getCalendar()?.setTicketCovered?.(true);const f=document.getElementById('f-gantt');f.classList.add('modal-overlay');f.inert=false;f.setAttribute('aria-hidden','false');current.inert=true;}
    return fromOther;
  }
  function issueUrl(id){
    const url=new URL(window.location.href);
    if(id==null)url.searchParams.delete('issue');
    else url.searchParams.set('issue',String(id));
    return url;
  }
  function issueHref(id){
    const url=issueUrl(id);
    return url.search+url.hash;
  }
  function setIssueUrl(id){
    const url=issueUrl(id);
    if(url.href!==window.location.href)window.history.replaceState(window.history.state,'',url);
  }
  function openIssueFromUrl(){
    const value=new URLSearchParams(window.location.search).get('issue');
    if(value===null)return;
    const id=Number(value);
    if(!/^[1-9][0-9]*$/.test(value)||!Number.isSafeInteger(id)||!canViewIssue(id)){
      setIssueUrl(null);
      toast('指定されたタスクを開けません');
      return;
    }
    openIssue(id);
  }
  function openIssue(id,{tab,paymentSourceId,back}={}){
    if(!canViewIssue(id)){toast('プロジェクト名と工数まで表示できます。タスク詳細は閲覧対象外です');return false;}
    const gantt=getGantt();if(!gantt?.openIssue){toast('タスク画面を読み込み中です');return false;}
    const fromCalendar=prepareTicketSurface();
    try{
      const opened=gantt.openIssue(+id,true,{modalOnly:fromCalendar,tab,paymentSourceId,back});
      if(opened===false&&fromCalendar)switchTab(state.activeTab||'稼働日');
      return opened!==false;
    }
    catch(error){if(fromCalendar)switchTab(state.activeTab||'稼働日');console.error('open ticket',error);toast('タスク画面を開けませんでした');return false;}
  }
  function openNewIssue(options={}){
    const gantt=getGantt();
    if(!gantt?.openNewIssue){toast('タスク画面を読み込み中です。もう一度開いてください');return false;}
    const fromCalendar=prepareTicketSurface(), openingActor=state.actor;
    const next={...options};
    next.modalOnly=fromCalendar;
    let settled=false;
    if(options.onCreated)next.onCreated=(...args)=>{if(settled)return;settled=true;if(state.actor===openingActor)options.onCreated(...args);};
    if(options.onCancel)next.onCancel=(...args)=>{if(settled)return;settled=true;if(state.actor===openingActor)options.onCancel(...args);};
    if(fromCalendar){
      next.forceLive=true;
    }
    try{
      const opened=gantt.openNewIssue(next);
      if(opened===false&&fromCalendar)switchTab(state.activeTab||'稼働日');
      return opened;
    }catch(error){
      if(fromCalendar)switchTab(state.activeTab||'稼働日');
      console.error('open ticket form',error);toast('タスク画面を開けませんでした');return false;
    }
  }
  function applyAppearance(){
    document.querySelector('.frames').classList.toggle('reduce-motion', state.settings.reducedMotion);

  }
  const appDate=new Intl.DateTimeFormat('ja-JP',{month:'long',day:'numeric',weekday:'short',timeZone:'UTC'});
  function renderBar(){
    const select=document.getElementById('actor');if(!select)return;
    select.innerHTML=state.people.map(p=>`<option value="${esc(p.name)}" ${p.name===state.actor?'selected':''}>${esc(p.dept+'　'+p.name)}${p.manager?'（管理者）':''}</option>`).join('');
    const today=document.getElementById('app-today');
    today.dateTime=state.today;
    today.textContent=appDate.format(new Date(state.today+'T00:00:00Z'));
    document.getElementById('app-actor-name').textContent=state.actor;
    document.getElementById('app-avatar').textContent=state.actor.split(/\s+/)[0].slice(0,2);
    const usersTab=document.querySelector('[data-app-tab="ユーザー"]');
    usersTab.hidden=!canOpenUsers();
    if(usersTab.hidden&&state.activeTab==='ユーザー')switchTab(TAB_DEFAULT);
    document.getElementById('data-count').textContent=`${state.rows.length}タスク・凪浜ケーブルネット（架空）`;
  }
  // The inbox is independent of both frames' filters, selection and calendar viewer.
  // query() returns only one page; the standalone seed stands in for a server data source.
  function inboxNames(value){
    if(value==null)return [];
    if(Array.isArray(value))return value.flatMap(inboxNames);
    if(typeof value==='object')return inboxNames(value.name||value.user||value.login);
    return [String(value)];
  }
  const normalizeInboxName=name=>String(name||'').replace(/\s/g,'');
  function watchersFor(issueId){
    const row=state.rows.find(r=>+r.id===+issueId);
    if(!row||!canViewProject(row.p))return [];
    return [...new Set(inboxNames(row.watchers??state.issueWatchers?.[row.id]??[]))];
  }
  function inboxReasons(row,journal){
    const actor=state.actor,normalized=normalizeInboxName(actor),reasons=[];
    if(journal.blockRelease)return journal.recipient===actor?['宛先']:[];
    if(row.who===actor)reasons.push('担当');
    if(row.requester===actor)reasons.push('依頼者');
    if(watchersFor(row.id).some(n=>normalizeInboxName(n)===normalized))reasons.push('ウォッチ');
    if(inboxNames([journal.recipients,journal.to,journal.recipient]).some(n=>normalizeInboxName(n)===normalized))reasons.push('宛先');
    if(inboxNames(journal.mentions).some(n=>normalizeInboxName(n)===normalized)||normalizeInboxName(journal.text).includes('@'+normalized))reasons.push('メンション');
    return reasons;
  }
  function inboxTime(value){
    const raw=String(value||''),m=raw.match(/^(\d{4})[/-](\d{1,2})[/-](\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    const normalized=m?`${m[1]}-${m[2].padStart(2,'0')}-${m[3].padStart(2,'0')}T${m[4].padStart(2,'0')}:${m[5]}:${m[6]||'00'}+09:00`:raw;
    const ms=Date.parse(normalized);return Number.isFinite(ms)?ms:0;
  }
  const isInboxUpdate = entry => ['変更','作成','更新','ブロック解除'].includes(entry.action);
  function inboxIndex(){
    if(inboxCache?.state===state&&inboxCache.actor===state.actor&&inboxCache.revision===inboxRevision)return inboxCache.items;
    const rows=new Map(state.rows.map(r=>[+r.id,r])),items=[];
    for(const [issueId,journals] of Object.entries(state.journals||{})){
      const row=rows.get(+issueId);if(!row||!canViewProject(row.p))continue;
      (Array.isArray(journals)?journals:[]).forEach((entry,index)=>{
        const j=visibleIssueJournal(entry);
        if(!j||(j.by===state.actor&&!j.blockRelease)||j.private)return;
        const reasons=inboxReasons(row,j);if(!reasons.length)return;
        const type=isInboxUpdate(j)?'updates':'comments';
        items.push({key:String(j.uid||`${issueId}_${index}`),row,j,type,kind:inboxEventKind(j),reasons,time:inboxTime(j.at),index});
      });
    }
    items.sort((a,b)=>b.time-a.time||b.index-a.index||a.key.localeCompare(b.key,'ja'));
    inboxCache={state,actor:state.actor,revision:inboxRevision,items};return items;
  }
  function getInboxView(){
    const saved=state.inboxViews?.[state.actor]||{};
    return {type:['all','comments','updates'].includes(saved.type)?saved.type:'all',unreadOnly:saved.unreadOnly!==false,page:Math.max(1,Math.floor(+saved.page)||1),pageSize:+saved.pageSize===50?50:20,collapsed:!!saved.collapsed,width:Math.round(Math.max(260,Math.min(440,+saved.width||310)))};
  }
  function emitInbox(){updateHomeUnread();for(const fn of inboxSubscribers){try{fn();}catch(e){console.error('inbox update',e);}}}
  function setInboxView(patch={}){
    const before=getInboxView(),next={...before};
    if(['all','comments','updates'].includes(patch.type))next.type=patch.type;
    if('unreadOnly'in patch)next.unreadOnly=!!patch.unreadOnly;
    if('pageSize'in patch)next.pageSize=+patch.pageSize===50?50:20;
    if('collapsed'in patch)next.collapsed=!!patch.collapsed;
    if('width'in patch)next.width=Math.round(Math.max(260,Math.min(440,+patch.width||310)));
    if(next.type!==before.type||next.unreadOnly!==before.unreadOnly||next.pageSize!==before.pageSize)next.page=1;
    if('page'in patch)next.page=Math.max(1,Math.floor(+patch.page)||1);
    state.inboxViews??={};state.inboxViews[state.actor]=next;save();emitInbox();return {...next};
  }
  function queryInbox(options={}){
    const view={...getInboxView(),...options},all=inboxIndex(),reads=new Set(state.notificationReads?.[state.actor]||[]);
    const actions=inboxActions(all,state.actor);
    const candidates=view.unreadOnly && view.type!=='action'?all.filter(item=>!reads.has(item.key)):all;
    const selected = name => candidates.filter(item=>inboxMatches(item,name,reads,actions));
    const counts={all:candidates.length,comments:selected('comments').length,updates:selected('updates').length,action:actions.size};
    const unreadTotal=all.filter(item=>!reads.has(item.key)).length;
    const filtered=selected(view.type);
    const total=filtered.length,pageSize=+view.pageSize===50?50:20,pages=Math.max(1,Math.ceil(total/pageSize)),page=Math.max(1,Math.min(pages,Math.floor(+view.page)||1));
    const offset=(page-1)*pageSize;
    const items=filtered.slice(offset,offset+pageSize).map(item=>inboxItemView(item,reads,actions));
    return {items,total,page,pageSize,pages,unreadTotal,counts,rangeStart:total?offset+1:0,rangeEnd:Math.min(total,offset+items.length),recipient:state.actor};
  }
  function inboxItemView(item, reads, actions) {
    const project=state.projects.find(p=>+p.id===+item.row.p);
    const due=item.row.d||null, status=item.row.status;
    const dueTone=!due?'none':due===state.today?'today':due<state.today&&status!=='完了'?'overdue':'scheduled';
    return {key:item.key,issueId:item.row.id,issueTitle:item.row.subject,projectId:item.row.p,
      projectName:project?.name||'プロジェクト未設定',projectColor:project?.color||'#7a8fa8',by:item.j.by||'利用者',
      timeLabel:item.time?new Intl.DateTimeFormat('ja-JP',{timeZone:'Asia/Tokyo',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(item.time)):String(item.j.at||''),
      action:item.j.action||'コメント',excerpt:String(item.j.text||''),type:item.type,kind:item.kind,
      status,due,dueTone,pending:actions.get(item.key)||null,unread:!reads.has(item.key),reasons:[...item.reasons]};
  }
  function inboxItem(key) {
    const items=inboxIndex(), item=items.find(entry=>entry.key===String(key));
    if (!item || !canViewIssue(item.row.id)) return null;
    return inboxItemView(item,new Set(state.notificationReads?.[state.actor]||[]),inboxActions(items,state.actor));
  }
  function markInboxKeys(keys) {
    const reads=state.notificationReads??={};
    reads[state.actor]=[...new Set([...(reads[state.actor]||[]),...keys])];
  }
  function saveInboxReads(keys) {
    const previous=state.notificationReads?.[state.actor];
    markInboxKeys(keys);
    if (save()===false) {
      if (previous) state.notificationReads[state.actor]=previous;
      else delete state.notificationReads[state.actor];
      toast('通知の既読を保存できませんでした');
      return false;
    }
    emitInbox();
    return true;
  }
  function openInboxItem(key){
    const item=inboxIndex().find(item=>item.key===String(key));
    if(!item||!canViewIssue(item.row.id)){toast('この通知を閲覧できません');return false;}
    if(openIssue(item.row.id)===false)return false;
    return saveInboxReads([item.key]);
  }
  function readInbox(key) {
    const item=inboxItem(key);
    return Boolean(item && (!item.unread || saveInboxReads([item.key])));
  }
  function readAllInbox(){
    return saveInboxReads(inboxIndex().map(item=>item.key));
  }
  function reviewIssue(id, action, comment, readKey, executionInputs) {
    const row=canViewIssue(id) ? state.rows.find(item=>Number(item.id)===Number(id)) : null;
    const change=inboxReviewChange(row,state.actor,action,comment);
    if (change.error) { toast(change.error); return false; }
    if(action==='approve'&&!executionInputs&&issueExecutionCheck(id).rows){
      return confirmIssueExecution(id,{status:change.status},inputs=>{
        if(readKey&&inboxItem(readKey)?.pending!=='review')return '通知の状態が変わりました。開き直してください';
        return reviewIssue(id,action,comment,readKey,inputs)||'状態・通知・執行明細を確認してください';
      });
    }
    let updated=false;
    const result=transact(change.label,()=>{
      if (!updateIssue(id,{status:change.status},change.label,{deferPersistence:true,executionInputs})) return false;
      journal(id,change.text,change.journal);
      if (readKey) markInboxKeys([readKey]);
      updated=true;
      return true;
    });
    if (updated && !result) toast('検収の変更をこのブラウザに保存できませんでした');
    return Boolean(result);
  }
  function reviewInbox(key, action, comment) {
    const item=inboxItem(key);
    if (item?.pending!=='review' || !canEditIssue(item.issueId) || !['approve','return'].includes(action)) {
      toast('検収待ちの通知を確認してください');
      return false;
    }
    if (action==='approve' && (state.payments||[]).some(payment=>Number(payment.issueId)===Number(item.issueId))) {
      openInboxExecutionCheck(item,comment);
      return false;
    }
    return reviewIssue(item.issueId,action,comment,item.key);
  }
  function confirmIssueExecution(id, patch, submit) {
    if(document.querySelector('.budget-confirm-dialog[open]'))return false;
    const issue=reservationTask(id);
    const check=issueExecutionCheck(id);
    if(!canEditIssue(id)||!check.rows?.length||check.completed||executionMode()!=='live'){
      toast('執行の確定は編集できる本登録タスクで実行してください');
      return false;
    }
    const source=state.reservationBudget;
    const actor=state.actor;
    const dialog=document.createElement('dialog');
    dialog.className='budget-calendar budget-confirm-dialog';
    dialog.setAttribute('aria-labelledby','execution-confirm-title');
    dialog.innerHTML=`<form><header><h2 id="execution-confirm-title">執行タスクの完了と執行額の確定</h2>
      <p>#${esc(id)} ${esc(issue.subject)}</p></header>
      <button type="button" class="hbtn" data-copy-all>すべて予定額を反映</button>
      <div class="budget-calendar-scroll"><table class="budget-calendar-table"><thead><tr>
      ${['予算明細','執行明細名','予定額（万円）','執行年月','執行額（万円）','操作'].map(label=>`<th scope="col">${label}</th>`).join('')}
      </tr></thead><tbody>${check.rows.map(row=>{
        const due=Object.hasOwn(patch,'d')?patch.d:issue.d;
        const month=row.storedMonth||due?.slice(0,7)||'';
        return `<tr data-confirm-row><th scope="row">${esc(row.lineName)}</th><td>${esc(row.name)}</td>
          <td>${esc(row.pa==null?'未定':row.pa/10000)}</td>
          <td><input type="month" aria-label="執行年月 ${esc(row.name)}" value="${esc(month)}" required></td>
          <td><input type="number" aria-label="執行額 ${esc(row.name)}" value="${esc(row.aa==null?'':row.aa/10000)}" step="0.0001" required></td>
          <td><button type="button" class="hbtn" data-copy-plan ${row.pa==null?'disabled':''}>予定額を反映</button></td></tr>`;
      }).join('')}</tbody></table></div>
      <p role="status" data-confirm-error></p>
      <footer><button type="button" class="hbtn" data-cancel>キャンセル</button>
      <button type="submit" class="hbtn primary">執行額を確定してタスク完了</button></footer></form>`;
    const form=dialog.querySelector('form');
    const controls=[...form.querySelectorAll('[data-confirm-row]')].map((element,index)=>({
      row:check.rows[index], amount:element.querySelector('input[type=number]'),
      month:element.querySelector('input[type=month]'), copy:element.querySelector('[data-copy-plan]'),
    }));
    const error=form.querySelector('[data-confirm-error]');
    const confirm=form.querySelector('[type=submit]');
    function validate(){
      const inputs=Object.create(null);
      let missing=0;
      const errors=new Set();
      for(const {row,amount,month} of controls){
        try {
          const aa=budgetExecutionInput.yen(amount.value);
          if(aa==null||!amount.validity.valid)missing++;
          inputs[row.id]={aa,am:month.value};
        }catch(problem){errors.add(problem.message);}
        try{budgetReservations.checkOpenMonth(source,month.value,row.year);}
        catch(problem){errors.add(problem.message);}
      }
      if(missing)errors.add('執行額の未入力・入力エラー '+missing+'件');
      try{budgetExecutionInput.enforceGroup(check.rows);}
      catch(problem){errors.add(problem.message);}
      error.textContent=[...errors].join('。');
      confirm.disabled=errors.size>0;
      return confirm.disabled?null:inputs;
    }
    for(const {row,amount,copy} of controls){
      copy.onclick=()=>{amount.value=row.pa/10000;validate();};
    }
    form.querySelector('[data-copy-all]').onclick=()=>{
      for(const {row,amount} of controls)if(row.pa!=null)amount.value=row.pa/10000;
      validate();
    };
    form.addEventListener('input',validate);
    form.querySelector('[data-cancel]').onclick=()=>dialog.close();
    form.onsubmit=event=>{
      event.preventDefault();
      const inputs=validate();
      if(!inputs)return;
      if(actor!==state.actor||executionMode()!=='live'||JSON.stringify(issueExecutionCheck(id))!==signature||
          JSON.stringify(reservationTask(id))!==issueSignature){
        error.textContent='表示中のタスクまたは執行明細が変わりました。開き直してください';
        confirm.disabled=true;
        return;
      }
      try {
        const result=submit(inputs);
        if(result===true)dialog.close();
        else error.textContent=typeof result==='string'?result:'執行額を確定できませんでした';
      }catch(problem){error.textContent=problem.message;}
    };
    const signature=JSON.stringify(check);
    const issueSignature=JSON.stringify(issue);
    bindSheetDismiss(dialog,event=>sheetDialogOutside(dialog,event),()=>dialog.close());
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});
    document.body.append(dialog);
    validate();
    dialog.showModal();
    return false;
  }
  function completeIssueExecution(id) {
    const patch={status:'完了'};
    return confirmIssueExecution(id,patch,executionInputs=>
      Boolean(updateIssue(id,patch,'執行額を確定してタスク完了',{executionInputs})));
  }
  function openInboxExecutionCheck(item,comment) {
    const amount=payments.read(item.issueId)?.actual?.amount;
    const amountEntered=Number.isSafeInteger(amount)&&amount>=0;
    const actor=state.actor;
    dialog('執行額の確認',`<p>#${item.issueId} ${esc(item.issueTitle)}</p><p>${amountEntered
      ? `登録済みの執行額 <strong>${amount.toLocaleString('ja-JP')}円</strong>`
      : '執行額を確認できません。支払明細で執行額を登録してから検収してください。'}</p><p id="inbox-execution-error" role="status"></p>`,
      button('キャンセル','inbox-execution-cancel') +
      `<button type="button" class="hbtn primary" id="inbox-execution-confirm" ${amountEntered?'':'disabled'}>確認して検収完了</button>`, 'narrow');
    document.getElementById('inbox-execution-cancel').onclick=closePanel;
    document.getElementById('inbox-execution-confirm').onclick=()=>{
      if (state.actor!==actor || inboxItem(item.key)?.pending!=='review' || payments.read(item.issueId)?.actual?.amount!==amount) {
        document.getElementById('inbox-execution-error').textContent='通知か執行額が変わりました。閉じて確認してください。';
        return;
      }
      if (reviewIssue(item.issueId,'approve',comment,item.key)) closePanel();
    };
  }
  const inbox={timestamp:inboxTime,isUpdate:isInboxUpdate,read:readInbox,readAll:readAllInbox,getView:getInboxView,setView:setInboxView,query:queryInbox,item:inboxItem,review:reviewInbox,open:openInboxItem,watchersFor,subscribe(fn){inboxSubscribers.add(fn);return()=>inboxSubscribers.delete(fn);}};
  let entryOverlay=false;
  function openWorkEntry(uid){
    const cal=getCalendar();if(!cal?.openEntryByUid){toast('ホームを読み込み中です。もう一度開いてください');return false;}
    const f=document.getElementById('f-cal'),current=activeScreen();
    const overlay=!!current&&current.id!=='f-cal';
    if(overlay){f.classList.add('modal-overlay');f.inert=false;f.setAttribute('aria-hidden','false');current.inert=true;}
    const ok=cal.openEntryByUid(uid,{overlay,hideActivityCost:current?.id==='f-kousu'});
    if(ok&&overlay)entryOverlay=true;
    if(!ok){if(overlay)switchTab(state.activeTab||'稼働日');toast('この記録はホームで表示できる職員の範囲の外です');}
    return ok;
  }
  function setDesignScenario(name, date, actor) {
    const known=['normal','dense','urgent','approval','manager','multiple','newcomer','yearend','empty','history'];
    if(!known.includes(name)) return;
    if(date && (!/^20\d{2}-\d{2}-\d{2}$/.test(date)||date<'2027-04-01'||date>'2028-09-30'||Number.isNaN(Date.parse(date)))) return;
    if(actor&&!state.people.some(p=>p.name===actor)) return;
    const changedBase=date||name!==designScenario;
    if(name==='normal'&&!date&&designOriginal){
      ({state,undo}=designOriginal);
      designOriginal=null;
    } else {
      designOriginal??={state,undo};
      if(changedBase) {
        const source=name==='normal'?designOriginal.state:freshState;
        state=applyDesignFixture(clone(source),name,date,actor);
        undo=[];
      } else if(actor) {
        state.actor=actor;
      }
    }
    designScenario=name;
    closePanel();
    listeners.clear();
    inboxSubscribers.clear();
    screenApis.forEach(api=>api.reset?.());
    remountMockScreens();
    notify('デザインシナリオを切替');
  }
  const ganttViews = {
    read: () => state.ganttFilterViews?.[state.actor] ? clone(state.ganttFilterViews[state.actor]) : null,
    write(value) {
      const actor = state.actor;
      const views = state.ganttFilterViews ??= {};
      const before = views[actor];
      views[actor] = clone(value);
      if (save() !== false) return true;
      if (before) views[actor] = before;
      else delete views[actor];
      return false;
    },
  };
  window.MockHub={ganttViews,reviewIssue,getDesignScenario:()=>designOriginal&&designScenario==='normal'?'date':designScenario,setDesignScenario,getDesignCalendar:()=>getCalendar()?.getRange?.(),registerScreen,receiveViewMessage,openWorkEntry,directory,groupsFor,directoryGroup,directoryPerson,openUserGroup,managedDepartments,departmentBudget,portalManaged,hasPortalManaged,unitPaymentTotals,sheetScope,openPortalProject,openPortalUnit,get state(){return state;},getState:()=>state,who:()=>state.actor,subscribe(fn){listeners.add(fn);return()=>listeners.delete(fn);},inbox,issueTodos,activity,budgets,reservationBudget,payments,costs,workComment:{split:splitWorkComment,join:joinWorkComment},updateIssue,saveIssueSheet,issueExecutionCheck,issueExecutionLocked,confirmIssueExecution,completeIssueExecution,removeIssueAttachment,issueHistory,blockReleaseNotices,editBlockRelation,editDraftBlockRelation,addIssue,addComment,addVersion,updateVersion,validateVersion,canManageVersions,setEntries,setTodo,checkpoint,batch,notify,save,toast,canViewProject,canViewIssue,canEditProject,canEditIssue,isProjectManager,projectMembers,managedPeople,openPanel,openIssue,openBudgetRecord,openReservationRecord,openIssueFromUrl,issueHref,setIssueUrl,openNewIssue,undo:undoLast,switchTab};

  function dialog(title,body,footer='',size='wide'){
    closeGuide(false);
    const mask=document.getElementById('hub-mask');
    if(mask.hidden)lastFocus=document.activeElement;
    mask.innerHTML=`<section class="hub-dialog ${size}" role="dialog" aria-modal="true" aria-labelledby="hub-title"><header><h2 id="hub-title">${esc(title)}</h2><button type="button" class="hbtn icon" data-hub-close aria-label="閉じる">×</button></header><div class="hub-body">${body}</div>${footer?`<footer>${footer}</footer>`:''}</section>`;
    mask.hidden=false;
    appHeader.inert=true;
    homeNavigation.inert=true;
    mask.querySelector('button,input,select,textarea')?.focus();
    document.querySelector('.frames').inert=true;
  }
  function closePanel(){
    const mask=document.getElementById('hub-mask');
    if(mask.hidden)return;
    mask.hidden=true;
    appHeader.inert=false;
    homeNavigation.inert=false;
    document.querySelector('.frames').inert=false;
    currentPanel=null;
    lastFocus?.focus?.();
  }
  function button(text,id,solid=false){return `<button type="button" class="hbtn ${solid?'primary':''}" id="${id}">${text}</button>`;}
  function projectName(id){return state.projects.find(p=>+p.id===+id)?.name||'プロジェクト未設定';}
  function dateInput(id,label,value){return `<label class="hfield">${label}<input type="date" id="${id}" value="${esc(value)}"></label>`;}
  const hours=e=>e.duration!=null?+e.duration:(+e.e-+e.s)/60;
  const fmt=h=>(Math.round(h*100)/100).toFixed(2).replace(/\.00$/,'')+'h';

  function openPanel(kind,opts={}){
    if(kind==='export')return exportPanel(opts);
    if(kind==='workload')return workloadPanel(opts);

    if(kind==='activity-cost')return mountActivityCostPanel({
      dialog, closePanel, costs, source: opts.source ?? { type:'live' }, scope: opts.scope, initialUid: opts.uid,
      projectName, canOpenWorkEntry: user => managedPeople().some(person=>person.name===user),
      openWorkEntry, openPayment: invoice => openIssue(invoice.issueId,{tab:'related',paymentSourceId:invoice.sourceId}), esc, toast
    });
    if(kind==='settings'||kind==='prompts'||kind==='templates')return settingsPanel(kind==='prompts'?'prompts':kind==='templates'||opts.tab==='calendar'||opts.tab==='outlook'?'personal':(['global','project','personal','prompts','activity'].includes(opts.section)?opts.section:'global'),opts.origin);
    if(kind==='reflection')return reflectionPanel(opts);
    return helpPanel();
  }
  function workloadPanel(opts={}){
    currentPanel={kind:'workload',opts};
    const allowed=managedPeople();const selected=allowed.some(p=>p.name===opts.user)?opts.user:(allowed.some(p=>p.name===opts.viewer)?opts.viewer:state.actor);
    const week=activityPeriod(state.today,'week');
    const from=opts.from||week.start,to=opts.to||week.end;
    const peopleOptions=`<option value="all">管理対象の全員</option>`+allowed.map(p=>`<option ${p.name===selected?'selected':''} value="${esc(p.name)}">${esc(p.name+' / '+p.dept)}</option>`).join('');
    dialog('登録工数の内訳',`<div class="hrow"><label class="hfield">対象者<select id="wl-user">${peopleOptions}</select></label>${dateInput('wl-from','開始日',from)}${dateInput('wl-to','終了日',to)}<label class="hfield">表示<select id="wl-group"><option value="project">職員・プロジェクト別</option><option value="activity">作業分類別</option></select></label></div><p class="hhelp">対象者の全プロジェクトの登録実績を集計します。タスク本文・コメントの閲覧は、プロジェクトの権限に従います。</p><div id="wl-content"></div>`,button('閉じる','wl-close')+button('CSVを書き出し','wl-csv')+button('AI向けに書き出し','wl-ai',true));
    let computed=[];
    function render(){
      const u=document.getElementById('wl-user').value,f=document.getElementById('wl-from').value,t=document.getElementById('wl-to').value;
      const people=u==='all'?allowed.map(p=>p.name):[u];const list=state.entries.filter(e=>e.kind==='act'&&people.includes(e.user)&&e.date>=f&&e.date<=t);
      const activity=document.getElementById('wl-group').value==='activity',map=new Map();
      list.forEach(e=>{const cat=activity?(canViewProject(e.p)?e.cat:'詳細は閲覧対象外'):'';const k=[e.user,e.p,cat].join('|');if(!map.has(k))map.set(k,{user:e.user,p:e.p,cat,h:0,count:0,entries:[]});const a=map.get(k);a.h+=hours(e);a.count++;a.entries.push(e);});
      computed=[...map.values()].sort((a,b)=>a.user.localeCompare(b.user,'ja')||b.h-a.h);
      document.getElementById('wl-content').innerHTML=`<div class="hsummary"><strong>登録実績 ${fmt(list.reduce((s,e)=>s+hours(e),0))}</strong><span>${list.length}件・${new Set(list.map(e=>e.p)).size}プロジェクト</span><span>${esc(f)}〜${esc(t)}</span></div><table class="htable"><thead><tr><th>職員</th><th>プロジェクト</th>${activity?'<th>作業分類</th>':''}<th class="num">時間</th><th class="num">件数</th><th>詳細</th></tr></thead><tbody>${computed.map((a,i)=>`<tr><td>${esc(a.user)}</td><td>${esc(projectName(a.p))}</td>${activity?`<td>${esc(a.cat)}</td>`:''}<td class="num"><b>${fmt(a.h)}</b></td><td class="num">${a.count}</td><td>${canViewProject(a.p)?`<button class="hlink" data-wl-detail="${i}">記録を表示</button>`:'<span class="hlock">PJ名・工数まで</span>'}</td></tr>`).join('')||'<tr><td colspan="6" class="hempty">この期間の登録実績はありません</td></tr>'}</tbody></table><div id="wl-detail"></div><p class="hhelp">未記録の勤務時間は含みません。上司が参加していないPJの工数も、管理対象者の集計に含まれます。</p>`;
    }
    ['wl-user','wl-from','wl-to','wl-group'].forEach(id=>document.getElementById(id).onchange=render);
    document.getElementById('wl-content').onclick=e=>{
      const recordExport=e.target.closest('[data-wl-records]');
      if(recordExport){
        const group=computed[+recordExport.dataset.wlRecords];if(!group||!canViewProject(group.p))return;
        const clock=value=>value!=null&&value!==''&&Number.isFinite(+value)?String(Math.floor(+value/60)).padStart(2,'0')+':'+String(+value%60).padStart(2,'0'):'';
        const records=[['作業日','職員','プロジェクト','開始','終了','時間(h)','作業分類','タスク','コメント（1行目はタイトル）'],...group.entries.map(x=>[x.date,x.user,projectName(x.p),clock(x.s),clock(x.e),hours(x).toFixed(2),x.cat||'',x.id||'',x.t||''])];
        download('new-gantt-work-records.csv','\uFEFF'+records.map(row=>row.map(value=>'"'+String(value).replace(/"/g,'""')+'"').join(',')).join('\r\n'),'text/csv');return;
      }
      const b=e.target.closest('[data-wl-detail]');if(!b)return;const index=+b.dataset.wlDetail,a=computed[index];if(!a||!canViewProject(a.p))return;
      document.getElementById('wl-detail').innerHTML=`<div class="h-work-tools"><h3>${esc(a.user)} / ${esc(projectName(a.p))}</h3><button type="button" class="hbtn" data-wl-records="${index}">記録CSVを書き出し</button></div><table class="htable"><thead><tr><th>作業日</th><th>タイトル・内容</th><th>作業分類</th><th>時間</th><th>タスク</th></tr></thead><tbody>${a.entries.map(x=>`<tr><td>${esc(x.date)}</td><td>${workCommentHtml(x.t)}</td><td>${esc(x.cat)}</td><td>${fmt(hours(x))}</td><td>${x.id?`<button class="hlink" data-hub-issue="${x.id}">#${x.id}</button>`:'定常活動'}</td></tr>`).join('')}</tbody></table>`;
    };
    document.getElementById('wl-close').onclick=closePanel;
    document.getElementById('wl-csv').onclick=()=>download('new-gantt-workload.csv','\uFEFF'+[['職員','プロジェクト','作業分類','時間(h)','件数'],...computed.map(a=>[a.user,projectName(a.p),a.cat,a.h.toFixed(2),a.count])].map(a=>a.map(v=>'"'+String(v).replace(/"/g,'""')+'"').join(',')).join('\r\n'),'text/csv');
    document.getElementById('wl-ai').onclick=()=>exportPanel({workload:computed.map(({entries,...a})=>({...a,project:projectName(a.p),detail_access:canViewProject(a.p)})),workRecords:computed.flatMap(a=>canViewProject(a.p)?a.entries:[]),from:document.getElementById('wl-from').value,to:document.getElementById('wl-to').value});
    render();
  }
  function context(){try{return getGantt()?.getContext()||{type:'live',name:'現在（本登録）',rows:state.rows};}catch(e){return{type:'live',name:'現在（本登録）',rows:state.rows};}}
  function exportPanel(opts={}){
    currentPanel={kind:'export',opts};const ctx=context();
    const range=activityPeriod(state.today,'month');
    dialog('AI向けに書き出し',`<div class="export-grid"><div><label class="hfield">対象<select id="ex-scope">${opts.workload?'<option value="workload">表示した工数内訳</option>':'<option value="visible">ガントの表示対象</option><option value="all">閲覧できる全タスク</option>'}</select></label><div class="hinfo">元の状態：<strong>${esc(opts.workload?'登録実績':ctx.name)}</strong><br>${esc(opts.workload?`${opts.from}〜${opts.to}`:'ドラフト／履歴は保存された情報の範囲で出力')}</div><label class="hfield">プロンプト<select id="ex-prompt">${state.prompts.map(p=>`<option value="${p.id}">${esc(p.name+' / '+p.scope)}</option>`).join('')}</select></label><label class="hfield">依頼文<textarea id="ex-prompt-text" rows="7"></textarea></label><div class="hchecks"><label><input type="checkbox" id="ex-notes" checked> コメントを含める</label><label><input type="checkbox" id="ex-journal" checked> 属性の変更履歴を含める</label><label><input type="checkbox" id="ex-work"> 閲覧できる作業記録を含める</label></div><div class="hrow">${dateInput('ex-from','履歴・作業記録の開始',opts.from||range.start)}${dateInput('ex-to','終了',opts.to||range.end)}</div>${opts.workload?'<p class="hhelp">対象期間は工数内訳で変更できます。</p>':''}<button class="hlink" id="ex-manage">プロンプトを管理</button></div><div><div class="preview-head"><strong>出力プレビュー</strong><span id="ex-count"></span></div><textarea class="export-preview" id="ex-preview" readonly aria-label="AI向け出力プレビュー"></textarea><p class="hhelp">依頼文・意味の説明・データを1つのMarkdownにまとめます。AIへの送信は行いません。</p></div></div>`,button('閉じる','ex-close')+button('コピー','ex-copy')+button('Markdownを書き出し','ex-save',true));
    const exportChecks=document.getElementById('ex-work').closest('.hchecks');
    if(opts.source==='gantt')exportChecks.insertAdjacentHTML('beforeend','<label><input type="checkbox" id="ex-budget"> 閲覧できる予算カード・集計を含める</label>');
    if(opts.source==='gantt')exportChecks.insertAdjacentHTML('beforeend','<label><input type="checkbox" id="ex-cost"> 閲覧できる活動原価を含める</label>');
    const includeBudget=document.getElementById('ex-budget');
    const includeCost=document.getElementById('ex-cost');
    let output='';
    function render(){
      const current=context(),savedSource=!opts.workload&&['draft','history'].includes(current.type);let rows=[];
      if(!opts.workload){rows=document.getElementById('ex-scope').value==='visible'?(getGantt()?.getVisibleRows?.()||current.rows||state.rows):(current.rows||state.rows);rows=rows.filter(r=>canViewProject(r.p));}
      const limit=+state.settings.aiLimit||2000,allCount=rows.length;rows=rows.slice(0,limit);const ids=new Set(rows.map(r=>+r.id));
      const month=activityPeriod(state.today,'month');
      const from=opts.workload?(opts.from||month.start):document.getElementById('ex-from').value,to=opts.workload?(opts.to||month.end):document.getElementById('ex-to').value;
      const exportedRows=rows.map(r=>({id:r.id,project_id:r.p,project:projectName(r.p),subject:r.subject,requester:r.requester,assignee:r.who,official_start:r.s,official_due:r.d,estimate_hours:r.est,status:r.status,tracker:r.tracker,issue_category:r.category,parent_id:r.parent,description:r.desc}));
      const history=[];
      if(!savedSource)for(const id of ids){for(const j of issueHistory(id)){const isChange=j.action==='変更';if(isChange?!document.getElementById('ex-journal').checked:!document.getElementById('ex-notes').checked)continue;if(j.private&&j.by!==state.actor)continue;const jd=String(j.at||'').replace(/\//g,'-').slice(0,10);if(/^\d{4}-\d{2}-\d{2}$/.test(jd)&&(jd<from||jd>to))continue;history.push({issue_id:id,...j});}}
      const data={source:{kind:opts.workload?'actuals':current.type,name:opts.workload?'登録工数の内訳':current.name,exported_by:state.actor,exported_at:stamp(),demo_date:state.today,available_fields:current.availableFields?.filter(field=>!['done','done_ratio'].includes(field))||'このモックで保持する属性',missing_policy:'未保存・非公開・対象外は、ゼロや存在なしとは扱わない'},scope:{items_before_limit:allCount,items_exported:rows.length,limit,truncated:allCount>limit,from,to},issues:exportedRows};
      if(!opts.workload)data.relations=savedSource&&!current.availableFields?.includes?.('relations')?{availability:'not_recorded',value:null}:(current.relations||state.relations).filter(pair=>pair.every(id=>ids.has(+id)));
      if(!opts.workload){
        const edges=current.blockRelations??(savedSource?null:state.blockRelations);
        data.block_relations=edges?edges.filter(edge=>ids.has(edge.from)&&ids.has(edge.to)):{availability:'not_recorded',value:null};
      }
      if(includeBudget?.checked){
        const selection=getGantt()?.getBudgetSelection(document.getElementById('ex-scope').value==='visible');
        if(selection)data.budget=budgets.exportBudget(selection.source,selection.versionIds);
      }
      if(includeCost?.checked){
        const source=getGantt()?.getBudgetSelection(false).source;
        const issueIds=document.getElementById('ex-scope').value==='visible'?[...ids]:null;
        if(source)data.activity_cost=costs.read(source,{from,to,issueIds});
      }
      data.source.saved_at=opts.workload?null:(current.savedAt||null);
      if(savedSource){data.journals={availability:'not_recorded',value:null};data.work_records={availability:'not_recorded',value:null};data.source.unsaved_fields=['comments','journals','work_records'];}
      else if(history.length)data.journals={source:'current',items:history};
      if(!savedSource&&document.getElementById('ex-work').checked)data.work_records={source:'current',items:state.entries.filter(e=>e.kind==='act'&&ids.has(+e.id)&&canViewProject(e.p)&&e.date>=from&&e.date<=to)};
      if(opts.workload){
        const includeRecords=document.getElementById('ex-work').checked;
        delete data.issues;delete data.journals;delete data.work_records;
        data.workload=opts.workload.map(a=>({...a,h:Math.round(a.h*10000)/10000}));
        if(includeRecords)data.work_records={source:'current',items:(opts.workRecords||[]).filter(e=>canViewProject(e.p)&&e.date>=from&&e.date<=to),comment_format:'t は1つのコメント。1行目がタイトル、2行目以降が内容。改行を含めて全文を保持。'};
        data.source.available_fields=['user','project','hours','count','detail_access',...(includeRecords?['work_records']:[])];data.scope.items_before_limit=opts.workload.length;data.scope.items_exported=opts.workload.length;
      }
      const semantics='- 依頼者：結果を受け入れる責任者。担当者：遂行責任者。作業者：各実績を登録した人。\n- 公式期日と本人の今日／今週の選択、具体的な作業予定は別の情報。\n- 予定工数はタスク全体の見積。日別の負荷へ均等配賦しない。\n- 状態の「承認待ち」は依頼者の検収を待つ段階。\n- ドラフトは仮登録のスナップショット。履歴は本登録のスナップショット。\n- 未保存・未設定・非公開・対象外を区別する。過去の欠落を現在の値で補わない。\n- 工数は登録された実績のみ。未登録の時間を空き時間と断定しない。\n- 作業記録の t は工数コメント全文。1行目はタイトル、2行目以降は内容。分類・整理では内容も読み、元の記録を根拠にする。';
      output='# New Gantt データ出力\n\n## AIへの依頼\n'+document.getElementById('ex-prompt-text').value+'\n\n## 用語と読取り方\n'+semantics+'\n\n## データ\n```json\n'+JSON.stringify(data,null,2)+'\n```\n\nこの出力は操作用モックの架空データです。';
      document.getElementById('ex-preview').value=output;document.getElementById('ex-count').textContent=(opts.workload?opts.workload.length:rows.length)+'件';
    }
    document.getElementById('ex-prompt').onchange=()=>{document.getElementById('ex-prompt-text').value=state.prompts.find(p=>p.id===document.getElementById('ex-prompt').value)?.text||'';render();};
    document.getElementById('ex-prompt-text').value=state.prompts[0]?.text||'';
    ['ex-scope','ex-notes','ex-journal','ex-work','ex-from','ex-to'].forEach(id=>document.getElementById(id).onchange=render);document.getElementById('ex-prompt-text').oninput=render;
    if(includeBudget)includeBudget.onchange=render;
    if(includeCost)includeCost.onchange=render;
    document.getElementById('ex-close').onclick=closePanel;
    document.getElementById('ex-save').onclick=()=>download('new-gantt-ai-export-'+state.today+'.md',output,'text/markdown');
    document.getElementById('ex-copy').onclick=async()=>{try{await navigator.clipboard.writeText(output);toast('出力をコピーしました');}catch(e){const t=document.getElementById('ex-preview');t.select();document.execCommand('copy');toast('出力をコピーしました');}};
    document.getElementById('ex-manage').onclick=()=>settingsPanel('prompts');
    if(opts.workload){
      document.getElementById('ex-work').checked=true;
      ['ex-notes','ex-journal'].forEach(id=>{const input=document.getElementById(id);input.disabled=true;const label=input.closest('label');label.hidden=true;label.style.display='none';});
      ['ex-from','ex-to'].forEach(id=>document.getElementById(id).disabled=true);
    }
    render();
  }
  function download(name,text,mime){const a=document.createElement('a'),url=URL.createObjectURL(new Blob([text],{type:mime+';charset=utf-8'}));a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),3000);toast(name+'を書き出しました');}

  function settingsPanel(section='global',origin=settingsButton){
    closeGuide(false);
    if(!document.getElementById('hub-mask').hidden)closePanel();
    const opening=settingsView.hidden;
    if(opening)settingsOrigin=origin;
    settingsView.hidden=false;
    settingsButton.setAttribute('aria-expanded','true');
    const screen=activeScreen();
    if(screen){screen.inert=true;screen.setAttribute('aria-hidden','true');}
    updateNavigation(state.activeTab);
    const navigation=[['global','全体設定'],['project','プロジェクト'],['personal','個人設定'],['activity','活動カテゴリ'],['prompts','AIテンプレート']];
    settingsView.innerHTML=`<header><h1 id="app-settings-title" tabindex="-1">設定</h1>${button('閉じる','settings-close')}</header><div class="hsettings"><nav class="hsettings-nav" aria-label="設定項目">${navigation.map(([key,name])=>`<button type="button"${key===section?' class="active" aria-current="page"':''} data-setting="${key}">${name}</button>`).join('')}</nav><div class="hsettings-main" id="setting-content"></div></div>`;
    const selected=settingsView.querySelector('[aria-current="page"]');
    for(const tab of settingsView.querySelectorAll('[data-setting]'))tab.onclick=()=>settingsPanel(tab.dataset.setting);
    document.getElementById('settings-close').onclick=()=>closeSettings();
    (opening ? document.getElementById('app-settings-title') : selected).focus();
    const host=document.getElementById('setting-content');
    function editSetting(title,body,footer){
      host.innerHTML=`<h2>${title}</h2>${body}<div class="hrow">${footer}</div>`;
      host.querySelector('input, select, textarea')?.focus();
    }
    if(section==='activity'){mountActivitySettings(host,activity,()=>state,esc,canViewProject);return;}
    if(section==='global'){
      host.innerHTML=`<h3>全体の運用</h3><p class="hhelp">管理設定の画面案です。このモック内で変更した値は、このブラウザに保存されます。</p><div class="hrow"><label class="hfield">AI出力の件数上限<input id="st-ai-limit" type="number" min="10" max="10000" step="10" value="${state.settings.aiLimit}"></label><label class="hfield">保持する本登録履歴の件数<input id="st-history-limit" type="number" min="1" max="100" value="${state.settings.historyLimit}"></label></div>${button('全体設定を保存','st-global-save',true)}<hr><h3>部署グループと管理者</h3><p class="hhelp">グループの登録、所属と管理者の指定はユーザー画面で行います。</p>${directory.canOpen()?button('ユーザーを開く','st-groups'):''}`;
      const groupLink=document.getElementById('st-groups');
      if(groupLink)groupLink.onclick=()=>switchTab('ユーザー');
      document.getElementById('st-global-save').onclick=()=>{const a=+document.getElementById('st-ai-limit').value,h=+document.getElementById('st-history-limit').value;if(a<10||a>10000||h<1||h>100)return toast('入力範囲を確認してください');checkpoint('全体設定');Object.assign(state.settings,{aiLimit:a,historyLimit:Math.floor(h)});notify('設定');toast('全体設定を保存しました');};
    }else if(section==='project'){
      const ps=state.projects.filter(p=>p.parent&&canViewProject(p.id));
      host.innerHTML=`<h3>プロジェクトの配置と参加者</h3><p class="hhelp">主管課の子プロジェクトとして配置し、他課の職員も参加できます。</p><label class="hfield">プロジェクト<select id="st-project">${ps.map(p=>`<option value="${p.id}">${esc(p.name)}</option>`).join('')}</select></label><div id="st-project-detail"></div>`;
      const draw=()=>{const p=state.projects.find(p=>+p.id===+document.getElementById('st-project').value);if(!p)return;document.getElementById('st-project-detail').innerHTML=`<div class="hcallout"><b>${esc(projectName(p.parent))}</b> / ${esc(p.name)}</div><h4>プロジェクト管理者</h4><div class="hchips">${(p.managers||[]).map(n=>`<span class="hchip">${esc(n)}</span>`).join('')||'<span class="hhelp">未設定</span>'}</div><p class="hhelp">ガントの「自分が管理者であるプロジェクト」は、この役割で判定します。部署の管理対象とは別の設定です。</p><h4>タスクの初期値</h4><dl class="hdefinition"><dt>依頼者</dt><dd>起票した本人。登録後は現在の依頼者が変更できます。</dd><dt>承認</dt><dd>担当者が復命し、依頼者が承認または差し戻しを行います。</dd><dt>完了条件</dt><dd>作業進捗100%と、承認済みの完了を区別します。</dd></dl><h4>参加職員</h4><div class="hchips">${(p.members||[]).map(n=>`<span class="hchip">${esc(n)} <small>${esc(state.people.find(x=>x.name===n)?.dept||'')}</small></span>`).join('')}</div>`;};
      document.getElementById('st-project').onchange=draw;draw();
    }else if(section==='personal'){
      const ps=state.projects.filter(p=>p.parent&&canViewProject(p.id));
      host.innerHTML=`<h3>${esc(state.actor)}の入力設定</h3><div class="hrow"><label class="hfield grow">定常活動の実績の登録先<select id="st-indirect">${ps.map(p=>`<option value="${p.id}" ${+p.id===+state.settings.indirectProject?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label><label class="hfield">工数カテゴリの初期値<input id="st-activity" value="${esc(state.settings.defaultActivity)}"></label></div><label class="hcheck"><input id="st-motion" type="checkbox" ${state.settings.reducedMotion?'checked':''}>画面のアニメーションを抑える</label>${button('個人設定を保存','st-personal-save',true)}<hr><div class="hrow spread"><h3>繰り返し入力する内容</h3>${button('テンプレートを追加','st-add-template')}</div><p class="hhelp">ホームで入力するときの候補です。保存しただけでは予定・実績は追加されません。</p><div id="st-template-list"></div>`;
      document.getElementById('st-personal-save').onclick=()=>{checkpoint('個人設定');Object.assign(state.settings,{indirectProject:+document.getElementById('st-indirect').value,defaultActivity:document.getElementById('st-activity').value.trim()||'調整・連絡',reducedMotion:document.getElementById('st-motion').checked});state.preferences[state.actor]={indirectProject:state.settings.indirectProject,defaultActivity:state.settings.defaultActivity,reducedMotion:state.settings.reducedMotion};notify('設定');toast('個人設定を保存しました');};
      function drawTemplates(){document.getElementById('st-template-list').innerHTML=state.inputTemplates.map((t,i)=>({t,i})).filter(({t})=>(!t.owner||t.owner===state.actor)&&canViewProject(t.p)).map(({t,i})=>`<div class="htemplate"><div><b>${esc(t.name)}</b><p>${esc(projectName(t.p))} · ${esc(t.cat)}</p>${workCommentHtml(t.t)}</div><button class="hbtn" data-edit-template="${i}">編集</button><button class="hbtn danger" data-delete-template="${i}">削除</button></div>`).join('')||'<p class="hhelp">テンプレートはまだありません。</p>';document.querySelectorAll('[data-edit-template]').forEach(b=>b.onclick=()=>editTemplate(+b.dataset.editTemplate));document.querySelectorAll('[data-delete-template]').forEach(b=>b.onclick=()=>{checkpoint('入力テンプレートを削除');state.inputTemplates.splice(+b.dataset.deleteTemplate,1);notify('テンプレート');drawTemplates();});}
      function editTemplate(index){
        const t=state.inputTemplates[index]||{name:'',p:state.settings.indirectProject,cat:state.settings.defaultActivity,t:''},comment=splitWorkComment(t.t);
        editSetting(index>=0?'入力テンプレートの編集':'入力テンプレートの追加',`<label class="hfield">名前<input id="tpl-name" value="${esc(t.name)}" maxlength="80"></label><div class="hrow"><label class="hfield grow">プロジェクト<select id="tpl-project">${ps.map(p=>`<option value="${p.id}" ${p.id===t.p?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label><label class="hfield">工数カテゴリ<input id="tpl-category" value="${esc(t.cat)}"></label></div><label class="hfield">タイトル<input id="tpl-title" value="${esc(comment.title)}" placeholder="何に時間を使うか"></label><label class="hfield">内容<textarea id="tpl-body" rows="8" placeholder="確認すること・対応手順・記録する項目など">${esc(comment.body)}</textarea></label><p class="hhelp">タイトルはコメントの1行目、内容は2行目以降として記録します。</p>`,button('戻る','tpl-back')+button('保存','tpl-save',true));
        document.getElementById('tpl-body').value=comment.body;
        document.getElementById('tpl-back').onclick=()=>settingsPanel('personal');
        document.getElementById('tpl-save').onclick=()=>{
          const n=document.getElementById('tpl-name').value.trim(),title=document.getElementById('tpl-title').value,body=document.getElementById('tpl-body').value;
          if(!n||!title.trim())return toast('名前とタイトルを入力してください');
          checkpoint('入力テンプレートを保存');const next={owner:state.actor,name:n,p:+document.getElementById('tpl-project').value,cat:document.getElementById('tpl-category').value.trim()||'調整・連絡',t:joinWorkComment(title,body)};
          if(index>=0&&state.inputTemplates[index].owner===state.actor)state.inputTemplates[index]=next;else state.inputTemplates.push(next);notify('テンプレート');settingsPanel('personal');toast('入力テンプレートを保存しました');
        };
      }
      document.getElementById('st-add-template').onclick=()=>editTemplate(-1);drawTemplates();
    }else{
      host.innerHTML=`<div class="hrow spread"><h3>AIに渡す依頼文</h3>${button('テンプレートを追加','st-add-prompt')}</div><p class="hhelp">出力するデータと依頼文を分けて管理します。標準の5種類も編集できます。</p><div id="st-prompt-list"></div>`;
      function drawPrompts(){document.getElementById('st-prompt-list').innerHTML=state.prompts.map((p,i)=>`<div class="hprompt"><div class="hrow spread"><b>${esc(p.name)} <span class="hbadge">${esc(p.scope)}</span></b><div><button class="hbtn" data-edit-prompt="${i}">編集</button> <button class="hbtn danger" data-delete-prompt="${i}">削除</button></div></div><p>${esc(p.text)}</p></div>`).join('')||'<p class="hhelp">テンプレートはまだありません。</p>';document.querySelectorAll('[data-edit-prompt]').forEach(b=>b.onclick=()=>editPrompt(+b.dataset.editPrompt));document.querySelectorAll('[data-delete-prompt]').forEach(b=>b.onclick=()=>{checkpoint('AIテンプレートを削除');state.prompts.splice(+b.dataset.deletePrompt,1);notify('AIテンプレート');drawPrompts();});}
      function editPrompt(index){const p=state.prompts[index]||{name:'',scope:'個人',text:''};editSetting(index>=0?'AIテンプレートの編集':'AIテンプレートの追加',`<div class="hrow"><label class="hfield grow">名前<input id="pr-name" value="${esc(p.name)}" maxlength="80"></label><label class="hfield">配置<select id="pr-scope">${['全体','プロジェクト','個人'].map(s=>`<option ${s===p.scope?'selected':''}>${s}</option>`).join('')}</select></label></div><label class="hfield">依頼文<textarea id="pr-text" rows="10">${esc(p.text)}</textarea></label>`,button('戻る','pr-back')+button('保存','pr-save',true));document.getElementById('pr-back').onclick=()=>settingsPanel('prompts');document.getElementById('pr-save').onclick=()=>{const name=document.getElementById('pr-name').value.trim(),text=document.getElementById('pr-text').value.trim();if(!name||!text)return toast('名前と依頼文を入力してください');checkpoint('AIテンプレートを保存');const next={...p,id:p.id||'p'+Date.now(),name,scope:document.getElementById('pr-scope').value,text};if(index>=0)state.prompts[index]=next;else state.prompts.push(next);notify('AIテンプレート');settingsPanel('prompts');toast('AIテンプレートを保存しました');};}
      document.getElementById('st-add-prompt').onclick=()=>editPrompt(-1);drawPrompts();
    }
  }

  function reflectionPanel(opts={}){
    const allowed=managedPeople(), user=allowed.some(p=>p.name===opts.user)?opts.user:state.actor,date=opts.date||state.today;
    const entries=state.entries.filter(e=>e.user===user&&e.date===date),plans=entries.filter(e=>e.kind==='plan'),actuals=entries.filter(e=>e.kind==='act');
    const planHours=plans.reduce((n,e)=>n+hours(e),0),actHours=actuals.reduce((n,e)=>n+hours(e),0),unplanned=actuals.filter(e=>!e.sourceUid&&!plans.some(p=>e.id&&p.id===e.id));
    const time=e=>`${String(Math.floor(e.s/60)).padStart(2,'0')}:${String(e.s%60).padStart(2,'0')}–${String(Math.floor(e.e/60)).padStart(2,'0')}:${String(e.e%60).padStart(2,'0')}`;
    const rows=list=>list.map(e=>{const visible=canViewProject(e.p),r=state.rows.find(r=>+r.id===+e.id);return `<tr><td class="nowrap">${time(e)}</td><td><small>${esc(projectName(e.p))}</small>${visible?workCommentHtml(e.t,r?.subject||'定常活動'):'詳細は閲覧対象外'}${visible&&r?`<span class="h-work-ticket">#${r.id} ${esc(r.subject)}</span>`:''}</td><td>${fmt(hours(e))}</td><td>${visible?esc(e.cat||'—'):'—'}</td></tr>`;}).join('');
    dialog('1日の振り返り',`<div class="hrow"><label class="hfield">対象者<select id="rf-user">${allowed.map(p=>`<option ${p.name===user?'selected':''}>${esc(p.name)}</option>`).join('')}</select></label>${dateInput('rf-date','日付',date)}</div><div class="hmetrics"><div><span>予定として配置</span><b>${fmt(planHours)}</b></div><div><span>登録した実績</span><b>${fmt(actHours)}</b></div><div><span>予定との紐づけなし</span><b>${fmt(unplanned.reduce((n,e)=>n+hours(e),0))}</b></div></div><p class="hhelp">予定は1日分、実績はその時点までの登録内容です。差は未稼働時間や残業を表しません。</p><div class="hsplit"><section><h3>予定</h3><table class="htable"><thead><tr><th>時刻</th><th>プロジェクト・内容</th><th>時間</th><th>分類</th></tr></thead><tbody>${rows(plans)||'<tr><td colspan="4">予定の配置はありません。</td></tr>'}</tbody></table></section><section><h3>実績</h3><table class="htable"><thead><tr><th>時刻</th><th>プロジェクト・内容</th><th>時間</th><th>分類</th></tr></thead><tbody>${rows(actuals)||'<tr><td colspan="4">登録実績はありません。</td></tr>'}</tbody></table></section></div>`,button('閉じる','rf-close')+button('工数の内訳へ','rf-breakdown',true));
    document.getElementById('rf-user').onchange=()=>reflectionPanel({user:document.getElementById('rf-user').value,date:document.getElementById('rf-date').value});document.getElementById('rf-date').onchange=()=>reflectionPanel({user:document.getElementById('rf-user').value,date:document.getElementById('rf-date').value});document.getElementById('rf-close').onclick=closePanel;document.getElementById('rf-breakdown').onclick=()=>workloadPanel({user,from:date,to:date});
  }

  function helpPanel(){
    const awaiting=state.rows.find(r=>r.requester===state.actor&&r.status==='承認待ち'&&canViewIssue(r.id));
    const sampleActor=state.people.find(p=>p.dept===currentPerson().dept&&p.name!==state.actor)?.name||state.actor;
    if(!guideView.hidden){closeGuide();return;}
    const contexts={
      'ポータル':['ポータル','今週のタスクと活動、管理している対象を確認できます。'],
      '稼働日':['カレンダー','予定を時間帯へ配置し、作業後に実績を登録できます。'],
      '通知':['Inbox','要アクションから検収・差し戻しに対応できます。全て既読にしても、未解決の仕事は要アクションとポータルに残ります。'],
      'ガント':['タスク','表とガントを使って、担当・期日・依存関係を確認できます。'],
      '工数管理':['活動','担当者、日付、工数カテゴリから登録済みの実績を確認できます。'],
      '予算':['予算','年度・プロジェクト・指標を選び、科目ごとの金額を確認できます。'],
      'ユーザー':['ユーザー','部署グループに関する設定は、設定の「全体設定」で確認できます。']
    };
    const [title,description]=!settingsView.hidden?['設定','左の一覧から設定項目を選びます。']:contexts[state.activeTab]||contexts[TAB_DEFAULT];
    function showGuide(body,footer){
      guideView.innerHTML=`<header><h2 id="app-guide-title">操作ガイド — ${title}</h2></header><p>${description}</p><details><summary>モック全体の操作</summary>${body}</details><footer>${footer}</footer>`;
      if(title==='活動'){
        guideView.querySelector('p').after(document.getElementById('activity-guide').content.cloneNode(true));
      }
      guideView.hidden=false;
      guideButton.setAttribute('aria-expanded','true');
      document.getElementById('guide-close').focus();
    }
    showGuide(`<div class="hhero"><span class="hbadge">凪浜ケーブルネットの業務サンプル</span><h3>日付の計画と、毎日の仕事をつなぐ。</h3><p>${state.rows.length}タスク · ${state.projects.filter(p=>p.parent).length}業務プロジェクト · ${state.people.length}人<br>検討用の架空データです。表示上の「今日」は${esc(state.today)} 10:40です。</p></div><div class="hguide-grid"><article><b>01　仕事を割り当てる</b><p>「自分に関係するタスク」で、担当・依頼・管理プロジェクトの仕事をまとめて確認。担当者別では未割当の仕事を配分でき、単票で担当者と依頼者を確認できます。</p>${button('タスクを開く','guide-gantt')}</article><article><b>02　日々の予定と実績</b><p>左ペインのタスク番号を確認して、今日・今週・長期対応の仕事を予定に配置。予定の右下「＞」で実績入力を開き、日時・内容を確認して「保存」で確定します。</p>${button('ホームを開く','guide-calendar')}</article><article><b>03　雑務も工数に含める</b><p>定常活動でもタイトル・内容・作業分類を記録。内容は後から読み返して整理でき、復命が必要になった仕事をタスクにできます。</p>${button('登録工数を見る','guide-workload')}</article><article><b>04　復命と承認</b><p>担当者が成果をコメントして復命。依頼者が承認か差し戻しを選びます。最上部の「操作する人」で立場を切り替えられます。</p>${awaiting?button('承認待ちの仕事を開く','guide-accept'):button('AI出力を開く','guide-export')}</article><article><b>05　ドラフトと履歴</b><p>仮登録の状態を名前付きドラフトとして保存。本登録の状態は履歴として保存。比較してから仮登録へ読み込めます。</p>${button('タスクで試す','guide-draft')}</article><article><b>06　必要な範囲をAIへ</b><p>現在の絞り込みと表示対象をそのまま出力。コメント・変更履歴・実績の範囲と、依頼文を選んで内容を確認します。</p>${button('AI向けエクスポート','guide-ai')}</article></div><div class="hcallout"><b>主な操作</b><br><b>ホーム</b>（一番左・最初に開く）：本人が、自分の予定・実績とやる仕事を扱います。<br><b>タスク</b>：プロジェクト管理者が、プロジェクト単位でタスクと日程を管理します（ガントと表）。<br><b>活動</b>：部署の管理者が、所属職員の実績を、月曜〜日曜の週ごとに、担当者 → 月日 → 個別の記録の順で確認します（「工数カテゴリ」「タスク」の並びにも切り替え可）。右には行ごとの期間の合計と、タスクの予定工数・実績の累計・見積残・期日を並べます。定常活動も実績から見えます。プロジェクト管理者は、自分のプロジェクトの分だけに絞って使えます。<br><br>${button('活動を開く','guide-kousu')}</div><div class="hcallout"><b>行の右クリックで追加</b><br>プロジェクト行からタスク・ユニット、ユニット行からその配下のタスク、タスク行から子タスクを追加できます。右クリックした行の所属を引き継ぎ、上部の「追加」と同じ入力画面を開きます。仮登録中の追加は、本登録の確認まで仮登録に保存します。</div><div class="hcallout"><b>ガントのドラッグ操作</b><br>バー全体で日程を移動し、左右端で開始日・期日を変更します。子を持つ親の期間は集計表示です。行左端のつまみをプロジェクト・ユニット・別タスクへ落とすと所属先が変わります。即時反映／仮登録の切替に従って保存します。</div><p class="hhelp">このモックの日程ドラッグでは変更したタスクと依存関係の評価を確認できます。Redmine本体の営業日・待ち日数に従う後続日程の自動調整は再現していません。</p><div class="hcallout"><b>部署横断の確認例</b><br>「東浜18棟の光切替」で、営業の合意取得、設備の再訪問、顧客サービスの予約、開通連携の検収、外注工事を確認できます。設備部管理者・高橋 健一から伊藤 美咲の活動を見ると、非公開のシステム案件は明細が伏せられます。岡田 航の定常活動への偏りと、佐藤 花子の超過稼働も比較できます。</div><p class="hhelp">このHTML内での操作と保存を試せます。Redmine・Outlook・AIサービスとの実接続は行いません。</p>`,button('サンプルを初期状態に戻す','guide-reset')+button('閉じる','guide-close',true));
    ['guide-gantt','guide-draft'].forEach(id=>document.getElementById(id).onclick=()=>{closePanel();switchTab('ガント');});
    document.getElementById('guide-calendar').onclick=()=>{closePanel();switchTab('稼働日');};document.getElementById('guide-kousu').onclick=()=>{closePanel();switchTab('工数管理');};
    document.getElementById('guide-workload').onclick=()=>{closeGuide(false);workloadPanel({user:sampleActor});};
    if(awaiting)document.getElementById('guide-accept').onclick=()=>{closeGuide(false);openIssue(awaiting.id);};
    if(document.getElementById('guide-export'))document.getElementById('guide-export').onclick=()=>{closeGuide(false);exportPanel();};
    document.getElementById('guide-ai').onclick=()=>{closeGuide(false);exportPanel();};document.getElementById('guide-close').onclick=()=>closeGuide();
    document.getElementById('guide-reset').onclick=()=>batch('サンプルの初期化',()=>{
      if(!isRosterCurrent()||!isReservationCurrent())return toast('別のタブで更新されました。再読込してください');
      state=clone(freshState);
      state.projectRosterRevision=crypto.randomUUID();
      state.reservationRevision=crypto.randomUUID();
      state.preferences={};
      state.activeTab=TAB_DEFAULT;
      closeGuide(false);
      closeSettings(false);
      closePanel();
      listeners.clear();
      inboxSubscribers.clear();
      screenApis.forEach(api=>api.reset?.());
      remountMockScreens();
      notify('サンプルを初期化');
      toast('サンプルを初期状態に戻しました');
    });
  }

  function otherPersonChange(){
    const r=state.rows.find(r=>r.d&&r.status!=='完了'&&canViewIssue(r.id));if(!r)return;
    checkpoint('他の人の変更を再現');const before=r.d,date=new Date(r.d+'T12:00:00');date.setDate(date.getDate()+2);r.d=date.toISOString().slice(0,10);
    const author=state.people.find(p=>p.name!==state.actor&&state.projects.find(pj=>pj.id===r.p)?.members?.includes(p.name))?.name||'他の職員';
    (state.journals[r.id]||(state.journals[r.id]=[])).push({uid:'j-ext-'+Date.now(),by:author,at:stamp(),text:`期日を ${before} から ${r.d} に変更しました。`,action:'変更',private:false});
    notify('他の人が本登録を変更');toast(`#${r.id} の期日を ${author} が変更した状態にしました。仮登録との競合を確認できます`);
  }

  document.getElementById('actor').addEventListener('change',e=>{
    state.preferences[state.actor]={indirectProject:state.settings.indirectProject,defaultActivity:state.settings.defaultActivity,reducedMotion:state.settings.reducedMotion};
    state.actor=e.target.value;const prefs=state.preferences[state.actor];const p=state.projects.find(p=>p.parent&&p.dept===currentPerson().dept&&/月次|運用|対応|調整/.test(p.name))||state.projects.find(p=>p.parent&&p.dept===currentPerson().dept);
    Object.assign(state.settings,{indirectProject:p?.id||1,defaultActivity:'調整・連絡',reducedMotion:false},prefs||{});closePanel();closeGuide(false);closeSettings(false);notify('操作する人を切替');toast(state.actor+'として表示しています');
  });
  for(const tab of document.querySelectorAll('[data-app-tab], [data-home-tab]')){
    tab.onclick=()=>switchTab(tab.dataset.appTab || tab.dataset.homeTab);
  }
  function updateHomeUnread(){
    const count=window.MockHub.inbox.query({unreadOnly:true}).unreadTotal;
    document.getElementById('home-unread').textContent=count ? `(${count})` : '';
  }
  updateHomeUnread();
  guideButton.onclick=helpPanel;
  settingsButton.onclick=()=>settingsView.hidden?settingsPanel():closeSettings();
  document.getElementById('hub-undo').onclick=undoLast;document.getElementById('hub-external').onclick=otherPersonChange;
  document.getElementById('hub-mask').onclick=e=>{const issue=e.target.closest('[data-hub-issue]');if(issue){const id=+issue.dataset.hubIssue;closePanel();openIssue(id);return;}if(e.target.id==='hub-mask'||e.target.closest('[data-hub-close]'))closePanel();};
  document.addEventListener('keydown',e=>{
    const mask=document.getElementById('hub-mask');
    if(mask.hidden){
      if(e.key==='Escape'&&!guideView.hidden){closeGuide();e.preventDefault();}
      else if(e.key==='Escape'&&!settingsView.hidden){closeSettings();e.preventDefault();}
      return;
    }
    if(e.key==='Escape'){closePanel();e.preventDefault();}
    if(e.key==='Tab'){const all=[...mask.querySelectorAll('button,input,select,textarea,a[href]')].filter(el=>!el.disabled&&el.offsetParent!==null);const first=all[0],last=all.at(-1);if(e.shiftKey&&document.activeElement===first){last?.focus();e.preventDefault();}else if(!e.shiftKey&&document.activeElement===last){first?.focus();e.preventDefault();}}
  });
  function receiveViewMessage(m) {
    if(m.ngTab)switchTab(m.ngTab);
    if(m.ngAddToDo)getCalendar()?.receiveMessage(m);
    if(m.ngOpenIssueModal)openIssue(m.ngOpenIssueModal.id||m.id||m.issueId);
    if(m.ngModalClosed&&!getGantt()?.isIssueOpen?.()){if(entryOverlay){const g=document.getElementById('f-gantt'),c=document.getElementById('f-cal');g.classList.remove('modal-overlay');g.inert=true;g.setAttribute('aria-hidden','true');getGantt()?.setModalOnly?.(false);getCalendar()?.setTicketCovered?.(false);c.inert=false;}else switchTab(state.activeTab||'稼働日');}
    if(m.ngExt)otherPersonChange();
    if(m.ngEntryClosed){switchTab(state.activeTab||'稼働日');requestAnimationFrame(()=>getCalendar()?.clearEntryOnly?.());}
  }
  state.activeTab=TAB_DEFAULT;
  renderBar();save();
  applyAppearance();
})();
