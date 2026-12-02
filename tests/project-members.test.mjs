import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = new URL('../src/shell/scripts/project-members.js', import.meta.url);
function fixture() {
  const model = runInNewContext(readFileSync(source,'utf8') + '\n({createProjectMemberStore, projectMemberRole})');
  const project={id:1,members:['管理者A','担当B'],managers:['管理者A']};
  const state={projects:[project],actor:'管理者A',people:[
    {name:'管理者A',dept:'管理課'},{name:'担当B',dept:'管理課'},{name:'担当C',dept:'企画課'},{name:'担当D',dept:'企画課'},
  ]};
  let fail=false;
  const store=model.createProjectMemberStore({
    state:()=>state,canView:id=>id===1,canManage:id=>id===1&&project.managers.includes(state.actor),
    groupsFor:name=>[state.people.find(person=>person.name===name)?.dept],
    transact:(_label, apply)=>fail?false:apply(),
  });
  return {project,state,store,role:model.projectMemberRole,fail:()=>{fail=true;}};
}

test('legacy membership is read and group or individual updates keep permissions aligned',()=>{
  const {project,store,role}=fixture();
  assert.equal(role(project,'管理者A'),'manager');
  assert.equal(role(project,'担当B'),'contributor');
  assert.equal(store.change(1,{type:'group',group:'企画課'},store.read(1)),true);
  assert.equal(store.change(1,{type:'update',name:'担当B',role:'viewer',memo:'照合を担当'},store.read(1)),true);
  assert.equal(role(JSON.parse(JSON.stringify(project)),'担当B'),'viewer');
  assert.equal(store.read(1).find(row=>row.name==='担当B').memo,'照合を担当');
  assert.equal(store.change(1,{type:'remove',name:'担当C'},store.read(1)),true);
  assert.equal(store.change(1,{type:'user',name:'担当C'},store.read(1)),true);
  assert.equal(role(project,'担当C'),'contributor');
  assert.deepEqual(Array.from(project.members),['管理者A','担当B','担当D','担当C']);
});

test('rejects unauthorized, stale and failed saves without modifying membership',()=>{
  const {project,state,store,fail}=fixture();
  const initial=JSON.stringify(project);
  const initialView=store.read(1);
  state.actor='担当B';
  assert.match(store.change(1,{type:'remove',name:'担当B'},initialView),/権限/);
  state.actor='管理者A';
  assert.match(store.change(1,{type:'remove',name:'管理者A'},initialView),/管理者/);
  fail();
  assert.match(store.change(1,{type:'user',name:'担当C'},initialView),/保存/);
  assert.equal(JSON.stringify(project),initial);
  assert.match(store.change(1,{type:'user',name:'担当C'},[]),/更新/);
});
