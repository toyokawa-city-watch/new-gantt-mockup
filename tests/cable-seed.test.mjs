import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import test from 'node:test';
import assert from 'node:assert/strict';

const read=name=>readFileSync(new URL('../src/shell/scripts/'+name+'.js',import.meta.url),'utf8');
const source=read('seed')+'\n'+read('budget-reservations')+'\n'+read('budget-reservation-samples');
const load=()=>runInNewContext(source+'\n({seed:window.MOCK_SEED, restore:restoreMockSeed, create:createCableBudget, budget:budgetReservations})',
  {window:{},structuredClone});

test('only the current mock seed is restored and saved edits are retained without a row-count condition',()=>{
  const {seed,restore}=load();
  assert.equal(seed.seedVersion,'2026-12-02_1');
  assert.equal(restore(JSON.stringify({schema:'municipal240-v1',budgetSchemaVersion:2,rows:[{id:999}]})),null);
  assert.equal(restore('{'),null);
  const saved={schema:'municipal240-v1',seedVersion:seed.seedVersion,budgetSchemaVersion:2,rows:[{id:7001,subject:'編集後'}]};
  assert.equal(restore(JSON.stringify(saved)).rows[0].subject,'編集後');
});

test('the company has 50 employees, six departments and joined yearly operations and budget fixtures',()=>{
  const {seed,create,budget}=load();
  const groupSizes=Object.fromEntries([...Map.groupBy(seed.people,p=>p.dept)].map(([dept,people])=>[dept,people.length]));
  assert.deepEqual(groupSizes,{'システムG':6,'設備部':12,'営業部':8,'顧客サービス部':11,'放送制作部':7,'経営企画部':6});
  assert.equal(seed.projects.filter(project=>project.caseKind==='system').length,10);
  assert.equal(seed.today,'2027-11-16');
  const data=create(seed);
  assert.equal(data.items.filter(item=>item.caseKind==='system').length,10);
  assert.ok(data.items.filter(item=>item.caseKind==='business').length>=15);
  const tasks=new Map(seed.rows.map(row=>[row.id,row]));
  assert.ok(data.executions.every(row=>row.taskId==null||tasks.has(row.taskId)));
  for(const dept of Object.keys(groupSizes)){
    for(const month of budget.months(2027)){
      const cards=new Set(data.cards.filter(card=>card.dept===dept).map(card=>card.id));
      const lines=new Set(data.lines.filter(line=>cards.has(line.cardId)&&!line.itemId).map(line=>line.id));
      assert.ok(data.executions.filter(row=>lines.has(row.lineId)&&row.pm===month).length>=2,dept+' '+month);
    }
  }
  const task=id=>tasks.get(id);
  const totals=budget.report(data,{task});
  assert.equal(totals.items.find(item=>item.id==='I-014').totals.landing,29000000);
  assert.equal(totals.cards.find(card=>card.id==='B-202').totals.frameLeft,0);
  assert.equal(totals.items.find(item=>item.id==='I-016').totals.budgetLeft,400000);
  assert.equal(budget.obicActual(data,'B-104',undefined,task),11410000);
  const november=budget.taskExecutions(data,tasks.get(822));
  assert.equal(november.length,4);
  assert.equal(november.reduce((sum,row)=>sum+row.pa,0),1710000);
  assert.ok(november.every(row=>row.pm==='2027-11'));
});
