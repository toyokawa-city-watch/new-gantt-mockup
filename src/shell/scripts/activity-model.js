const ACTIVITY_SEED_GROUPS = [['共通業務','打合せ・会議','資料作成','調整・連絡','事務手続き','電話・来客対応','現地確認'],['施設・財産管理','備品台帳確認','施設利用受付','鍵貸出・返却確認','公用車運行記録確認','庁舎点検','貸出簿照合'],['契約・検査','契約書類確認','入札受付','検査依頼受付','請求書照合','保証資料確認'],['財政','予算要求受付','支出記録照合','決算資料確認'],['上下水道','水道工事問い合わせ対応','給水台帳確認','漏水受付'],['公園管理','遊具点検','園路巡回','利用相談対応'],['情報政策','システム入力チェック','庁内申請確認','アカウント登録','端末問い合わせ対応'],['広報','原稿校正','掲載依頼受付','市民問い合わせ対応']];
const COMPANY_ACTIVITY = '全社';
const ACTIVITY_DEMO_NOW = 640; // 10:40
const activityHours = entry => entry.duration != null ? +entry.duration : (+entry.e - +entry.s) / 60;
const activityKey = (type,id) => type + ':' + id;
const ACTIVITY_DAY_HOURS = 7.75;
const ACTIVITY_ROUTINE_THRESHOLD = 0.6;
const ACTIVITY_HOUR_EPSILON = 1e-9;

function activityLoadSummary(entries) {
  const days = new Map();
  let total = 0, routine = 0;
  for (const entry of entries) {
    const hours = activityHours(entry);
    if (!Number.isFinite(hours) || hours <= 0) continue;
    total += hours;
    if (!entry.id) routine += hours;
    days.set(entry.date, (days.get(entry.date) || 0) + hours);
  }
  const longDays = [...days].filter(([, hours]) => hours > ACTIVITY_DAY_HOURS + ACTIVITY_HOUR_EPSILON).map(([day]) => day).sort();
  const routineRatio = total ? routine / total : 0;
  return {total, routine, routineRatio, highRoutine: routineRatio + ACTIVITY_HOUR_EPSILON >= ACTIVITY_ROUTINE_THRESHOLD, longDays};
}

function activityConcentration(values) {
  const total = values.reduce((sum, hours) => sum + hours, 0);
  if (total + ACTIVITY_HOUR_EPSILON < 3) return null;
  const index = values.findIndex(hours => hours + ACTIVITY_HOUR_EPSILON >= total * 0.7);
  return index < 0 ? null : {index, total, ratio:values[index] / total};
}

function activityModel(state) {
  if (state.activityModel) return state.activityModel;
  const known = new Set(ACTIVITY_SEED_GROUPS.flatMap(([, ...names]) => names));
  for (const name of [...state.entries.map(entry=>entry.cat),...state.inputTemplates.map(t=>t.cat),state.settings.defaultActivity]) {
    if (name && name !== '未分類') known.add(name);
  }
  const catalog = [...known].map((name,i)=>({id:'activity-'+(i+1),name}));
  const byName = new Map(catalog.map(category=>[category.name,category.id]));
  const groups = [...new Set(state.people.map(person=>person.dept).filter(Boolean))];
  const groupTemplate = {'管財課':'施設・財産管理','営繕課':'施設・財産管理','契約検査課':'契約・検査','財政課':'財政','上下水道課':'上下水道','公園課':'公園管理','情報政策課':'情報政策','広報課':'広報'};
  function tree(sections) {
    return sections.flatMap(([name,...categories],i)=> {
      const id = 'folder-'+i;
      return [{id,parent:null,name}, ...categories.map(category=>({id:'node-'+byName.get(category),parent:id,category:byName.get(category)}))];
    });
  }
  const trees = {};
  for (const group of [...groups,COMPANY_ACTIVITY]) {
    const sections = group === COMPANY_ACTIVITY ? ACTIVITY_SEED_GROUPS : ACTIVITY_SEED_GROUPS.filter(([name])=>name==='共通業務'||name===groupTemplate[group]);
    const categorized = new Set(sections.flatMap(([, ...names])=>names));
    const used = group===COMPANY_ACTIVITY ? known : new Set([
      ...state.entries.filter(e=>!e.id&&state.people.find(person=>person.name===e.user)?.dept===group&&
        (+e.p===+state.settings.indirectProject || /月次・庁内運営/.test(state.projects.find(p=>+p.id===+e.p)?.name||''))).map(e=>e.cat),
      ...state.inputTemplates.map(t=>t.cat)
    ]);
    const extra=[...used].filter(name=>byName.has(name)&&!categorized.has(name));
    trees[activityKey('group',group)] = tree(extra.length?[...sections,['その他の活動',...extra]]:sections);
  }
  const facilities = trees[activityKey('group','管財課')];
  if (facilities) {
    facilities.push({id:'facility-operations',parent:'folder-1',name:'施設運用'},{id:'facility-reception',parent:'facility-operations',name:'受付・貸出'});
    for (const node of facilities) if (['施設利用受付','鍵貸出・返却確認'].some(name=>byName.get(name)===node.category)) node.parent='facility-reception';
  }
  for (const project of state.projects) {
    const used = new Set(state.entries.filter(entry=>!entry.id && +entry.p===+project.id).map(entry=>entry.cat));
    for (const name of ACTIVITY_SEED_GROUPS[0].slice(1)) used.add(name);
    trees[activityKey('project',project.id)] = tree([['プロジェクト業務', ...[...used].filter(name=>byName.has(name))]]);
  }
  state.activityModel = {catalog,trees,favorites:{},views:{}};
  const examples = [
    {uid:'activity-demo-oct-group',date:'2026-10-26',kind:'act',user:'山田 太郎',scopeType:'group',scopeId:'管財課',cat:'資料作成',t:'部署内の業務手順を整理',s:540,e:600},
    {uid:'activity-demo-oct-project',date:'2026-10-26',kind:'act',user:'山田 太郎',scopeType:'project',scopeId:'1',cat:'資料作成',t:'庁舎改修の資料を整理',s:600,e:690}
  ];
  if(state.projects.some(project=>+project.id===1))state.entries.push(...examples.filter(example=>!state.entries.some(e=>e.uid===example.uid)));
  state.entries = state.entries.map(entry=>normalizeActivityEntry(state,entry));
  return state.activityModel;
}

function normalizeActivityEntry(state, entry) {
  const model = activityModel(state);
  const issue = entry.id && state.rows.find(row=>+row.id===+entry.id);
  const compatibilityProject = +entry.p || +state.settings.indirectProject;
  const explicit = ['group','project'].includes(entry.scopeType) && entry.scopeId != null;
  const legacyProject = state.projects.find(project=>+project.id===compatibilityProject);
  const indirect = compatibilityProject===+state.settings.indirectProject || /月次・庁内運営/.test(legacyProject?.name || '');
  const scopeType = issue || entry.id ? 'project' : explicit ? entry.scopeType : indirect ? 'group' : 'project';
  const scopeId = scopeType==='group'
    ? String(explicit ? entry.scopeId : state.people.find(person=>person.name===entry.user)?.dept || '')
    : String(issue?.p ?? (explicit && entry.scopeType==='project' ? entry.scopeId : compatibilityProject));
  const category = model.catalog.find(category=>category.id===entry.activityId) || model.catalog.find(category=>category.name===entry.cat);
  return {...entry,p:scopeType==='project' ? +scopeId || compatibilityProject : compatibilityProject,scopeType,scopeId,activityId:category?.id || null,cat:category?.name || entry.cat || ''};
}

function activityPeriod(date, unit, offset = 0) {
  const d = new Date(date+'T00:00:00Z');
  if (unit==='month') {
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth()+offset);
  } else {
    d.setUTCDate(d.getUTCDate() + (unit==='week' ? -((d.getUTCDay()+6)%7)+7*offset : offset));
  }
  const start = d.toISOString().slice(0,10);
  if (unit==='month') d.setUTCMonth(d.getUTCMonth()+1,0);
  else if (unit==='week') d.setUTCDate(d.getUTCDate()+6);
  return {start,end:d.toISOString().slice(0,10)};
}

function reorderActivityItems(values, id, target, after = false) {
  const next=values.filter(value=>value!==id), at=next.indexOf(target);
  if (!values.includes(id) || at<0) return values;
  next.splice(at+Number(after),0,id);
  return next;
}

function activityTreeEdit(tree, id, parent) {
  const node=tree.find(item=>item.id===id);
  if (!node || parent && !tree.some(item=>item.id===parent && !item.category)) return false;
  for (let current=parent; current; current=tree.find(item=>item.id===current)?.parent) if (current===id) return false;
  node.parent=parent || null;
  return true;
}

function activityMatrix(state, {group,people,start,end,kind}) {
  const model=activityModel(state), columns=new Map(people.map((name,i)=>[name,i]));
  const zeros=()=>people.map(()=>0), totals=zeros(), buckets=new Map();
  let caseHours = 0;
  for (const entry of state.entries) {
    const index=columns.get(entry.user);
    if (index===undefined || entry.kind!==kind || entry.date<start || entry.date>end) continue;
    const hours=activityHours(entry);
    if (!Number.isFinite(hours) || hours<=0) continue;
    if (entry.id) caseHours += hours;
    const type = entry.id ? 'project' : entry.scopeType;
    const scope = type==='group' && group===COMPANY_ACTIVITY ? group : type==='project' && entry.id ? entry.p : entry.scopeId;
    const key=activityKey(type,scope);
    if (!buckets.has(key)) buckets.set(key,new Map());
    const bucket=buckets.get(key), cat=entry.id?'ticket':entry.activityId || 'other';
    if (!bucket.has(cat)) bucket.set(cat,zeros());
    bucket.get(cat)[index]+=hours;totals[index]+=hours;
  }
  const name = id=>model.catalog.find(category=>category.id===id)?.name || '未分類';
  const sum=(a,b)=>a.map((value,index)=>value+b[index]);
  const build=(key, label, keepEmpty)=>{
    const tree=model.trees[key]||[], values=buckets.get(key)||new Map(), used=new Set();
    const buildChildren=parent=>tree.filter(node=>node.parent===parent).flatMap(node=>{
      const children = node.category ? [] : buildChildren(node.id);
      const data = node.category ? values.get(node.category) || zeros() : children.reduce((acc,child)=>sum(acc,child.data),zeros());
      if (node.category) used.add(node.category);
      return keepEmpty || data.some(Boolean) ? [{id:node.id,key,label:node.category?name(node.category):node.name,parent,folder:!node.category,data,children}] : [];
    });
    const rows=buildChildren(null);
    if(values.has('ticket'))rows.push({id:'ticket',label:'タスク工数',data:values.get('ticket'),children:[]});
    const other=[...values].filter(([key])=>key!=='ticket'&&!used.has(key)).reduce((acc,[,data])=>sum(acc,data),zeros());
    if(other.some(Boolean))rows.push({id:'other',label:'未分類／設定外',data:other,children:[]});
    return {key,label,rows,data:rows.reduce((acc,row)=>sum(acc,row.data),zeros())};
  };
  const ownKey=activityKey('group',group);
  const groups=[build(ownKey,group,true)];
  const projects=[];
  for (const key of buckets.keys()) {
    if (key===ownKey) continue;
    const id=key.slice(key.indexOf(':')+1);
    if (key.startsWith('project:')) projects.push(build(key,state.projects.find(project=>+project.id===+id)?.name || '所属不明のプロジェクト',false));
    else groups.push(build(key,'他グループ業務 › '+(id||'所属不明'),false));
  }
  const total = totals.reduce((sum,value)=>sum+value,0);
  return {groups,projects,totals,total,caseHours,routineHours:total-caseHours};
}

function createActivityStore({state, canViewProject, isProjectManager, currentPerson, checkpoint, notify, save, toast,
  groupsForState = data => data.people.map(person => person.dept),
  canManageOrganization = () => Boolean(currentPerson().manager)}) {
  const data=()=>activityModel(state());
  const current=()=>currentPerson().name;
  const dept=()=>currentPerson().dept;
  const departments=()=>[...new Set(groupsForState(state()).filter(Boolean))];
  const keys=()=>[...new Set([dept(),...(currentPerson().managedDepts || []),...(canManageOrganization()?[COMPANY_ACTIVITY]:[])])].filter(Boolean);
  const slug=(type,id)=>activityKey(type,id);
  const tree=(type,id)=>data().trees[slug(type,id)] || [];
  const editable=(type,id)=>type==='project'?isProjectManager(id):type==='global'?canManageOrganization():
    id===COMPANY_ACTIVITY ? canManageOrganization() : currentPerson().managedDepts?.includes(id);
  const name=id=>data().catalog.find(category=>category.id===id)?.name || '';
  const scopeName=(type,id)=>type==='group'?id:state().projects.find(p=>+p.id===+id)?.name || 'プロジェクト未設定';
  const cardKey=(type,id,category)=>JSON.stringify([type,String(id),category]);
  function cards(type,id){
    return tree(type,id).filter(node=>node.category).map(node=>({key:cardKey(type,id,node.category),scopeType:type,scopeId:String(id),activityId:node.category,cat:name(node.category),scope:(type==='group'?'グループ：':'プロジェクト：')+scopeName(type,id)}));
  }
  const available=()=>[...cards('group',dept()),...state().projects.filter(project=>canViewProject(project.id)).flatMap(project=>cards('project',project.id))];
  function favorites(){
    const model=data(), user=current();
    if(!Object.hasOwn(model.favorites,user)){
      const old=state().v59?.personal?.[user], preferred=old?.categoryOrder?.personal || old?.fav || ['施設利用受付','鍵貸出・返却確認','備品台帳確認','打合せ・会議','電話・来客対応'];
      const local=cards('group',dept());
      model.favorites[user]=preferred.filter(cat=>!old?.fav || old.fav.includes(cat)).map(cat=>local.find(card=>card.cat===cat)?.key).filter(Boolean);
    }
    return model.favorites[user];
  }
  function edit(type,id,operation,params={}){
    if(!editable(type,id)){toast('この分類を変更する権限がありません');return false;}
    const model=data(), key=slug(type,id), nodes=tree(type,id).map(node=>({...node}));
    const label=String(params.name || '').trim();
    if(type==='global'){
      const category=model.catalog.find(item=>item.id===params.id);
      if(!label || model.catalog.some(item=>item.id!==params.id && item.name===label)){toast('重複しないカテゴリ名を入力してください');return false;}
      if(operation!=='add' && !category)return false;
      checkpoint('活動カテゴリを設定');
      if(operation==='add')model.catalog.push({id:crypto.randomUUID(),name:label});
      else {
        const previous=category.name;
        category.name=label;
        for(const entry of state().entries) if(entry.activityId===category.id)entry.cat=label;
        for(const template of state().inputTemplates) if(template.cat===previous)template.cat=label;
        if(state().settings.defaultActivity===previous)state().settings.defaultActivity=label;
      }
    } else {
      const node=nodes.find(item=>item.id===params.id);
      if(operation==='folder' || operation==='category'){
        const parent=params.parent || null;
        if(parent && !nodes.some(n=>n.id===parent&&!n.category))return false;
        if(operation==='folder' && !label){toast('分類名を入力してください');return false;}
        if(operation==='category' && (!name(params.category)||nodes.some(n=>n.category===params.category))){toast('同じカテゴリは一度だけ追加できます');return false;}
        nodes.push({id:crypto.randomUUID(),parent,...(operation==='folder'?{name:label}:{category:params.category})});
      } else if(!node)return false;
      else if(operation==='rename'&&label&&!node.category)node.name=label;
      else if(operation==='move'){
        if(!activityTreeEdit(nodes,node.id,params.parent)){toast('分類を自分自身や配下へ移動できません');return false;}
      } else if(operation==='remove'){
        // Move children up, preserving the enabled categories and their records.
        nodes.splice(nodes.indexOf(node),1);
        for(const child of nodes)if(child.parent===node.id)child.parent=node.parent;
      } else if(operation==='reorder'){
        const reference=nodes.find(item=>item.id===params.target);
        if(!reference||reference.parent!==node.parent||reference.id===node.id)return false;
        nodes.splice(nodes.indexOf(node),1);
        nodes.splice(nodes.indexOf(reference)+Number(params.after),0,node);
      } else return false;
      checkpoint('活動カテゴリを設定');model.trees[key]=nodes;
    }
    notify('活動カテゴリを設定');return true;
  }
  function moveFavorite(id,target,after){data().favorites[current()]=reorderActivityItems(favorites(),id,target,after);save();}
  function toggleFavorite(key){
    const list=favorites(), ix=list.indexOf(key);
    if(ix>=0)list.splice(ix,1);
    else if(available().some(item=>item.key===key))list.push(key);
    save();
  }
  function preferences(group){
    return data().views[group] ??= {people:null,personOrder:[],projectOrder:[]};
  }
  return {data,departments,dept,keys,tree,name,scopeName,editable,edit,cards,available,favorites,toggleFavorite,moveFavorite,preferences};
}
