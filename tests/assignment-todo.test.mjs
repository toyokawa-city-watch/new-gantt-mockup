import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = name => readFileSync(new URL('../src/shell/scripts/'+name+'.js', import.meta.url),'utf8');
const activity = runInNewContext(source('activity-model')+'\n({activityPeriod, activityTreeEdit, activityMatrix, normalizeActivityEntry})');
const todoStore = runInNewContext(source('todo-tasks')+'\ncreateIssueTodoStore',{crypto});
const plain = data => JSON.parse(JSON.stringify(data));

test('calendar periods use calendar months and Monday weeks',()=>{
  assert.deepEqual(plain(activity.activityPeriod('2026-01-01','week')),{start:'2025-12-29',end:'2026-01-04'});
  assert.deepEqual(plain(activity.activityPeriod('2026-03-31','month',-1)),{start:'2026-02-01',end:'2026-02-28'});
  assert.deepEqual(plain(activity.activityPeriod('2026-12-31','day',1)),{start:'2027-01-01',end:'2027-01-01'});
});

test('matrix retains group hierarchy and unclassified history and counts tickets once',()=>{
  const state={
    activityModel:{catalog:[{id:'cat',name:'資料作成'},{id:'empty',name:'ゼロ活動'}],trees:{
      'group:A':[{id:'folder',parent:null,name:'定例'},{id:'leaf',parent:'folder',category:'cat'},{id:'zero',parent:'folder',category:'empty'}],
      'project:2':[{id:'leaf',parent:null,category:'cat'},{id:'zero',parent:null,category:'empty'}]
    }},
    settings:{indirectProject:1},people:[{name:'U',dept:'A'}],projects:[{id:1,name:'日常'},{id:2,name:'庁舎'}],
    rows:[{id:10,p:2,est:9999}]
  };
  const entry={kind:'act',date:'2026-11-16',user:'U',cat:'資料作成',s:480,e:600};
  state.entries=[
    {...entry,p:1},{...entry,p:1,cat:'旧分類',duration:0.25},
    {...entry,p:1,id:10,duration:1.25},
    {...entry,p:1,scopeType:'project',scopeId:'2',duration:1},
    {...entry,p:1,scopeType:'group',scopeId:'B',duration:0.5},
    {...entry,p:2,kind:'plan',granularity:'week',duration:3}
  ].map(item=>activity.normalizeActivityEntry(state,item));
  const params={group:'A',people:['U'],...activity.activityPeriod('2026-11-17','week'),kind:'act'};
  const result=activity.activityMatrix(state,params);
  assert.equal(result.total,5);
  assert.deepEqual(plain(result.projects[0].rows.map(r=>[r.label,...r.data])),[['資料作成',1],['チケット工数',1.25]]);
  assert.equal(result.groups[0].rows[0].children[1].label,'ゼロ活動');
  assert.equal(result.groups[0].rows[1].label,'未分類／設定外');
  assert.equal(result.groups[1].data[0],0.5);
  const empty=activity.activityMatrix(state,{...params,people:[]});
  assert.equal(empty.total,0);
  assert.equal(empty.groups[0].rows.length,1);
  assert.equal(empty.projects.length,0);
  assert.equal(activity.activityMatrix(state,{...params,kind:'plan'}).total,3);
  assert.equal(activity.activityMatrix(state,{...params,kind:'plan',start:'2026-11-17'}).total,0);
});

test('moving a category tree cannot introduce cycles or use a leaf as parent',()=>{
  const tree=[{id:'a',parent:null},{id:'b',parent:'a'},{id:'c',parent:'b'},{id:'leaf',parent:'c',category:'cat'}];
  assert.equal(activity.activityTreeEdit(tree,'a','c'),false);
  assert.equal(activity.activityTreeEdit(tree,'a','leaf'),false);
  assert.equal(activity.activityTreeEdit(tree,'c',null),true);
  assert.equal(tree[2].parent,null);
});

test('TODO changes enforce ownership, closed transitions and save failures',()=>{
  const issue={id:1,who:'親担当',status:'進行中',d:'2026-11-22'};
  const initial={id:'one',who:'本人',status:'新規',memo:''};
  const state={actor:'他人',rows:[issue],people:[{name:'本人'}],issueTodos:{1:[initial]}};
  let canSave=true;
  const todos=todoStore({state:()=>state,canView:()=>true,toast(){},save:()=>canSave,checkpoint(){},notify(){}});
  assert.equal(todos.matches(issue,['本人']),true);
  assert.equal(todos.hasOpen(1),true);
  assert.equal(todos.change(1,'one',{memo:'編集不可'}),false);
  state.actor='本人';
  assert.equal(todos.change(1,'one',{memo:'本人のメモ'}),true);
  assert.equal(todos.change(1,'one',{},'remove'),false);
  canSave=false;
  assert.equal(todos.change(1,'one',{memo:'保存失敗'}),false);
  assert.equal(todos.rows(1)[0].memo,'本人のメモ');
  canSave=true;
  state.actor='親担当';
  assert.equal(todos.change(1,'one',{status:'完了'}),true);
  assert.equal(todos.hasOpen(1),false);
  assert.equal(issue.status,'進行中');
  issue.status='完了';
  assert.equal(todos.change(1,'one',{status:'新規'}),false);
  assert.equal(todos.change(1,null,{},'add'),false);
  issue.status='進行中';
  assert.equal(todos.change(1,null,{},'add'),true);
  assert.equal(todos.rows(1)[1].d,issue.d);
});
