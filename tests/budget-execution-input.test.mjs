import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';
import { webcrypto } from 'node:crypto';

const base = new URL('../src/shell/scripts/', import.meta.url);
const source = name => readFileSync(new URL(name + '.js', base), 'utf8');
const vm = source('budget-reservations') + '\n' + source('budget-execution-input') + '\n' + source('budget-execution-store') +
  '\n({ input:budgetExecutionInput, create:createBudgetExecutionStore, model:budgetReservations })';
const { input, create, model } = runInNewContext(vm, { crypto:webcrypto, structuredClone });
const plain = value => JSON.parse(JSON.stringify(value));

test('CSV and pasted TSV use integer yen and skip invalid records', () => {
  const card = id => id === 'L-141' ? { year:2027 } : null;
  const csv = input.parse('L-141,"作業, 調整",取引先,2027-11,0.5,"備考""A"\nBAD,無効,,,3\nL-141,翌年度,,2028-04,30', card);
  assert.equal(csv.records.length, 1);
  assert.equal(csv.errors.length, 2);
  assert.deepEqual(plain(csv.records[0]), { lineId:'L-141', name:'作業, 調整', vendor:'取引先', pm:'2027-11', pa:5000, memo:'備考"A' });
  const tsv = input.parse('L-141\t零\t\t\t0\t\nL-141\t未定\t\t2028-03\t\t', card);
  assert.deepEqual(Array.from(tsv.records, row => row.pa), [0, null]);
  assert.throws(() => input.yen('2.00001'), /数値/);
});

function fixture() {
  let state = {
    actor:'担当者', today:'2027-11-10', people:[{ name:'担当者', dept:'A' }],
    projects:[{ id:1, parent:10, name:'定例', dept:'A', members:['担当者'] }], rows:[],
    reservationBudget: {
      year:2027, closedUntil:'2027-10', cards:[{ id:'B1', year:2027, dept:'A', cat:'opex' }], items:[],
      lines:[{ id:'L-141', cardId:'B1', mode:'A', name:'運用', bud:Array(12).fill(0), projectId:1 }],
      executions:[
        { id:'1', lineId:'L-141', name:'A', pm:'2027-11', pa:1000 },
        { id:'2', lineId:'L-141', name:'B', pm:'2027-11', pa:2000 },
        { id:'3', lineId:'L-141', name:'C', pm:'2027-12', pa:3000 },
      ], history:[],
    },
  };
  let allowed = true;
  const store = create({
    state:() => state, canEdit:() => allowed, privateLine:() => false,
    task:id => state.rows.find(row => row.id === id), canEditProject:id => id === 1,
    insertIssue:fields => { const row = { ...fields, id:90 + state.rows.length }; state.rows.push(row); return row; },
    transact:(_, change) => {
      const previous = structuredClone(state);
      try { return change(); }
      catch (error) { state = previous; throw error; }
    },
  });
  return { store, state:() => state, revoke:() => { allowed = false; } };
}

test('bundling and later planned-date editing reject mixed calendars atomically', () => {
  const { store, state } = fixture();
  const fields = { name:'11月確認', who:'担当者', due:'2027-11-25' };
  assert.throws(() => store.bundle(['1', '3'], fields, 'live'), /異なる予定年月/);
  assert.equal(state().rows.length, 0);
  const created = store.bundle(['1','2'], fields, 'live');
  assert.equal(state().rows.length, 1);
  assert.equal(state().rows[0].id, created);
  assert.throws(() => store.change('1','pm','2027-12','live'), /同じ執行タスクに別の月の明細があるため、この行の予定年月は変更できません/);
  assert.throws(() => store.change('1','pm','','live'), /同じ執行タスクに別の月の明細があるため、この行の予定年月は変更できません/);
  const [one, two, three] = state().reservationBudget.executions;
  assert.equal(one.pm, '2027-11');
  assert.equal(one.pa, 1000);
  assert.equal(one.taskId, created);
  assert.equal(two.taskId, created);
  assert.equal(three.taskId, undefined);
});

test('trial changes and imports persist independently and cannot create a task', () => {
  const f = fixture();
  f.store.change('1', 'pa', '0.50', 'trial');
  f.store.add('L-141','trial');
  const added = f.store.importRows('L-141,試算予定,,,4\nBAD,誤り,,,3','trial');
  assert.equal(added.count, 1);
  assert.equal(added.errors.length, 1);
  assert.equal(f.state().reservationBudget.executions.length, 3);
  assert.equal(f.state().reservationBudget.executions[0].pa, 1000);
  assert.equal(f.store.data('trial').executions.length, 5);
  assert.equal(f.store.data('trial').executions[0].pa, 5000);
  assert.equal(f.store.data('trial').history[0].before, 1000);
  assert.throws(() => f.store.bundle(['1'], {}, 'trial'), /本登録/);
  assert.equal(f.state().rows.length, 0);
  f.revoke();
  assert.throws(() => f.store.change('1','pa','8','trial'), /権限/);
});

test('moving an inferred routine row records its source month and keeps distinct identities', () => {
  const { store, state } = fixture();
  const data = state().reservationBudget;
  const line = data.lines[0];
  line.mode = 'C';
  line.bud = Array(12).fill(10000);
  data.executions = [];
  const changed = store.change('L-141:2027-11', 'pm', '2027-12', 'live');
  const report = model.report(data);
  assert.equal(report.executions.some(row => row.pm === '2027-11'), false);
  assert.equal(report.executions.filter(row => row.pm === '2027-12').length, 2);
  assert.equal(new Set(report.executions.map(row => row.id)).size, report.executions.length);
  assert.equal(data.executions.find(row => row.id === changed).routineMonth, '2027-11');
  assert.equal(data.history[0].id, changed);
  assert.equal(data.history[0].before, '2027-11');
  assert.equal(data.history[0].after, '2027-12');
});
test('completion requires all amounts, a single planned month and open fiscal months', () => {
  const { store, state } = fixture();
  const fields = { name:'11月確認', due:'2027-11-25' };
  const id = store.bundle(['1','2'], fields, 'live');
  const issue = state().rows[0];
  const data = state().reservationBudget;
  store.change('1','aa','0','live');
  assert.equal(model.report(data, { task:() => issue }).total.actual, undefined);
  assert.throws(() => model.executionTransition(data, issue, {status:'完了'}), /執行額/);
  const inputs = { '1':{aa:0,am:'2027-11'}, '2':{aa:2000,am:'2027-12'} };
  assert.throws(() => model.executionTransition(data, issue, {status:'完了'}, { ...inputs, '2':{aa:2000,am:'2027-10'} }), /締済/);
  data.executions[1].pm = '2027-12';
  assert.throws(() => model.executionTransition(data, issue, {status:'完了'}, inputs), /異なる予定年月/);
  data.executions[1].pm = '2027-11';
  const transition = model.executionTransition(data, issue, {status:'完了'}, inputs);
  assert.equal(data.executions[1].aa, null);
  model.applyExecutionTransition(data, transition, state().actor);
  issue.status = '完了';
  assert.equal(data.executions[0].aa, 0);
  assert.equal(data.executions[1].am, '2027-12');
  assert.throws(() => store.change('1','am','2027-10','live'), /締済/);
  store.change('1','aa','1','live');
  assert.equal(state().reservationBudget.executions[0].aa, 10000);
  const reopened = state().reservationBudget;
  const task = state().rows[0];
  model.applyExecutionTransition(reopened, model.executionTransition(reopened,task,{status:'進行中'}),state().actor);
  Object.assign(task,{status:'進行中',d:'2028-01-25'});
  const drafts = model.taskExecutions(reopened,task);
  assert.equal(drafts[0].am,'2028-01');
  assert.equal(drafts[1].am,'2027-12');
  assert.equal(drafts[0].aa,10000);
  assert.equal(id, issue.id);
});

test('closed actuals survive date moves and only permit a recorded red and black correction', () => {
  const { store, state } = fixture();
  store.bundle(['1'], { name:'検収', due:'2027-10-25' }, 'live');
  const issue = state().rows[0];
  const data = state().reservationBudget;
  issue.status = '完了';
  data.executions[0].aa = 1000;
  for (const status of ['進行中','新規','承認待ち','差し戻し']) {
    assert.throws(() => model.executionTransition(data, issue, { status }), /完了を解除できません/);
  }
  const transition = model.executionTransition(data, issue, {d:'2027-12-25'});
  model.applyExecutionTransition(data, transition, state().actor);
  issue.d = '2027-12-25';
  assert.equal(data.executions[0].am, '2027-10');
  assert.throws(() => store.change('1','aa','2','live'), /編集できません/);
  assert.throws(() => store.correct('1','入力誤り','trial'), /本登録/);
  const pair = store.correct('1','入力誤り','live');
  const [red, black] = pair.map(id => state().reservationBudget.executions.find(row => row.id === id));
  assert.equal(red.aa, -1000);
  assert.equal(black.aa, 1000);
  assert.equal(black.am, '2027-11');
  assert.equal(model.report(state().reservationBudget, {task:() => issue}).total.actual, 1000);
  assert.throws(() => store.change(red.id,'aa','3','live'), /編集できません/);
  store.change(black.id,'aa','0.2','live');
  assert.equal(model.report(state().reservationBudget, {task:() => issue}).total.actual, 2000);
});

test('a red and black pair leaves the inferred routine reservation intact', () => {
  const { store, state } = fixture();
  store.bundle(['1'], { name:'検収', due:'2027-10-25' }, 'live');
  const issue = state().rows[0];
  issue.status = '完了';
  const data = state().reservationBudget;
  data.executions = [{ ...data.executions[0], pm:'2027-10', aa:1000 }];
  const line = data.lines[0];
  line.mode = 'C';
  line.bud[7] = 10000;
  store.correct('1','金額の訂正','live');
  const november = model.report(data, {task:() => issue}).total.months['2027-11'];
  assert.equal(november.soft,10000);
  assert.equal(november.actual,0);
  assert.equal(november.landing,10000);
});

test('reconciliation uses only closed actuals and reflects each card difference once', () => {
  const { store, state } = fixture();
  const data = state().reservationBudget;
  data.cards[0].obicAct = 2500;
  const taskId = store.bundle(['1'], {name:'10月締済',due:'2027-10-25'}, 'live');
  const task = state().rows[0];
  task.status = '完了';
  data.executions[0].aa = 1000;
  data.executions[0].am = '2027-10';
  data.executions[1].taskId = taskId;
  data.executions[1].aa = 9000;
  data.executions[1].am = '2027-11';
  const rows = () => model.reconciliation(data,new Set(['B1']),() => task);
  assert.equal(rows()[0].difference,-1500);
  assert.equal(model.reflectObic(data,rows(),() => true,() => 'adjustment'),1);
  assert.equal(data.executions.at(-1).am,'2027-10');
  assert.equal(data.executions.at(-1).aa,1500);
  assert.equal(rows()[0].difference,0);
  assert.equal(model.reflectObic(data,rows(),() => true,() => 'duplicate'),0);
  assert.equal(data.executions.length,4);
});

test('trial deltas keep the latest live actuals and independently store additions and snapshots', () => {
  const { store, state } = fixture();
  const taskId = store.bundle(['1'], {name:'11月確認',due:'2027-11-25'}, 'live');
  store.change('1','pa','30','trial');
  store.change('2','memo','試算で変更','trial');
  const added = store.add('L-141','trial');
  store.change(added,'pa','2','trial');
  const options = {task:() => state().rows[0]};
  const initial = model.report(store.data('trial'),options);
  const snap = model.captureSnapshot(initial,{id:'snapshot',mode:'trial'});
  assert.equal(model.compareTrials(model.report(store.data('live'),options),initial)
    .find(row=>row.id==='1').delta,299000);
  const task = state().rows[0];
  const data = state().reservationBudget;
  model.applyExecutionTransition(data,model.executionTransition(data,task,{status:'完了'},
    {'1':{aa:5000,am:'2027-11'}}),state().actor);
  task.status='完了';
  const latest = model.report(store.data('trial'),options);
  assert.equal(latest.executions.find(entry=>entry.id==='1').aa,5000);
  assert.equal(latest.executions.find(entry=>entry.id==='1').pa,1000);
  assert.equal(latest.executions.find(entry=>entry.id==='2').memo,'試算で変更');
  assert.equal(snap.lines[0].executions.find(entry=>entry.id==='1').amount,300000);
  assert.equal(latest.executions.find(entry=>entry.id==='1').taskId,taskId);
});

test('a trial edit of an inferred row is folded into a live materialization of the same month', () => {
  const { store, state } = fixture();
  const data = state().reservationBudget;
  data.executions = [];
  data.lines[0].mode = 'C';
  data.lines[0].bud = Array(12).fill(1000);
  store.change('L-141:2027-11','pa','2','trial');
  const liveId = store.change('L-141:2027-11','pa','3','live');
  const rows = () => model.report(store.data('trial'),{task:id=>state().rows.find(row=>row.id===id)})
    .executions.filter(row=>row.pm==='2027-11');
  assert.deepEqual(Array.from(rows(),row=>[row.id,row.pa]),[[liveId,20000]]);
  const differences = model.compareTrials(model.report(store.data('live')),model.report(store.data('trial')));
  assert.equal(differences.find(row=>row.id===liveId).delta,-10000);
  assert.equal(store.data('trial').history.at(-1).sourceId,'L-141:2027-11');
  store.bundle([liveId],{name:'11月確認',due:'2027-11-25'},'live');
  const task = state().rows[0];
  model.applyExecutionTransition(data,model.executionTransition(data,task,{status:'完了'},
    {[liveId]:{aa:1000,am:'2027-11'}}),state().actor);
  task.status='完了';
  assert.deepEqual(Array.from(rows(),row=>[row.id,row.amount]),[[liveId,1000]]);
});

test('a sheet import can only target budget lines in that sheet', () => {
  const { store, state } = fixture();
  const data = state().reservationBudget;
  data.lines.push({...data.lines[0],id:'L-142'});
  const count=data.executions.length;
  const report=store.importRows('L-142,対象外,,,4\nL-141,対象内,,,3','live',new Set(['L-141']));
  assert.equal(report.count,1);
  assert.equal(report.errors.length,1);
  assert.equal(data.executions.length,count+1);
});
