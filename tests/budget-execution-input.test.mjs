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
  assert.throws(() => store.change('1','pm','2027-12','live'), /異なる予定年月/);
  assert.throws(() => store.change('1','pm','','live'), /異なる予定年月/);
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
