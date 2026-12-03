import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const base = new URL('../src/shell/scripts/', import.meta.url);
const load = name => readFileSync(new URL(name + '.js', base), 'utf8');
const { model, seed } = runInNewContext(
  load('budget-reservations') + '\n' + load('budget-reservation-samples') +
  '\n({ model: budgetReservations, seed: createBudgetReservationSamples })',
  { structuredClone },
);
const plain = value => JSON.parse(JSON.stringify(value));

test('decision balances use each approval once and distinguish out-of-frame amounts', () => {
  const data = seed();
  const task = id => ({ status: id === 1 ? '完了' : '進行中' });
  data.executions.find(row => row.id === 'E-001').taskId = 1;
  data.executions.find(row => row.id === 'E-001').aa = 8000000;
  const report = model.report(data, { task });
  const system = report.items.find(row => row.id === 'I-014').totals;
  assert.equal(system.revised, 30000000);
  assert.equal(system.landing, 29000000);
  assert.equal(system.budgetLeft, 1000000);
  assert.equal(system.frameLeft, -1000000);
  const maintenance = report.cards.find(row => row.id === 'B-202').totals;
  assert.equal(maintenance.landing, 3750000);
  assert.equal(maintenance.budgetLeft, -150000);
  assert.equal(maintenance.frameLeft, 0);
  assert.equal(maintenance.outside, 150000);
  assert.equal(report.items.find(row => row.id === 'I-016').totals.budgetLeft, 400000);
  assert.equal(report.total.hard, data.items.reduce((sum, item) => sum + item.apprAmount, 0) + 3600000);
  assert.ok(report.vendors.some(row => row.id === 'アルファシステムズ'));
});

test('month and amount states stay separate, and OBIC only includes actuals through closing', () => {
  const data = seed();
  const base = { lineId: 'L-141', pm: '', pa: null, aa: null };
  data.lines = data.lines.filter(row => row.id === 'L-141');
  data.executions = [
    { ...base, id: 'unknown' },
    { ...base, id: 'draft', pm: '2027-11', pa: 5000, aa: 0, taskId: 3 },
    { ...base, id: 'closed', pm: '2027-10', pa: 5000, aa: 5000, taskId: 1 },
    { ...base, id: 'open', pm: '2027-11', am: '2027-11', pa: 8000, aa: 8000, taskId: 2 },
  ];
  const task = id => ({ d: '2027-10-29', status: id < 3 ? '完了' : '進行中' });
  const { total } = model.report(data, { task, department: 'システムG' });
  assert.equal(total.months[''].landing, null);
  assert.equal(total.months['2027-11'].soft, 0);
  assert.equal(total.months['2028-03'].landing, undefined);
  assert.equal(model.obicActual(data, 'B-101', '2027-10', task), 5000);
  assert.equal(model.obicActual(data, 'B-101', '2027-10', () => ({ d: '2026-01-05', status: '完了' })), undefined);
  assert.equal(model.format(5000, '円'), '5,000');
  assert.equal(model.format(5000, '千円'), '5');
  assert.equal(model.format(5000, '万円'), '1');
  assert.equal(model.format(-5000, '万円'), '-1');
  assert.equal(model.format(0, '円'), '0');
  assert.equal(model.format(null, '円'), '未定');
  assert.equal(model.format(undefined, '円'), '—');
});

test('B monthly expansion is idempotent and preserves closed, completed, and excluded rows during revision', () => {
  const data = seed();
  data.executions = [];
  const line = data.lines.find(row => row.id === 'L-202A');
  const task = id => id === 1 ? { status: '完了', d: '2027-12-15' } : null;
  model.updateRecurring(data, line.id, { amount: 300000, task });
  model.updateRecurring(data, line.id, { amount: 300000, task });
  assert.equal(data.executions.length, 12);
  assert.equal(new Set(data.executions.map(row => row.pm)).size, 12);
  data.executions.find(row => row.pm === '2027-12').taskId = 1;
  data.executions.find(row => row.pm === '2028-01').excluded = true;
  model.updateRecurring(data, line.id, { from: '2027-09', amount: 350000, task });
  const amount = month => data.executions.find(row => row.pm === month).pa;
  assert.equal(amount('2027-10'), 300000);
  assert.equal(amount('2027-11'), 350000);
  assert.equal(amount('2027-12'), 300000);
  assert.equal(amount('2028-01'), 350000);
  assert.equal(amount('2028-03'), 350000);
  const november = data.executions.find(row => row.pm === '2027-11');
  assert.throws(() => model.put(data, 'executions', { id: november.id, pm: '2027-12' }), /定例展開/);
});

test('migration clears only obsolete budget and payment records, once', () => {
  const state = { schema: 'municipal240-v1', rows: [{ id: 47 }], entries: ['活動'], journals: { 47: ['コメント'] },
    drafts: [{ rows: [{ id: 47 }], budgetCards: ['旧予算'], baseBudgetCards: ['旧当初'], payments: ['旧支払'] }],
    budgetCards: ['旧予算'], payments: ['旧支払'], recurringBudgets: ['旧定例'], appearance: '設定' };
  assert.equal(model.migrate(state, seed), true);
  assert.equal(state.budgetSchemaVersion, 2);
  assert.deepEqual(state.rows, [{ id: 47 }]);
  assert.deepEqual(state.entries, ['活動']);
  assert.deepEqual(state.journals, { 47: ['コメント'] });
  assert.equal(state.appearance, '設定');
  assert.equal(state.budgetCards, undefined);
  assert.equal(state.payments, undefined);
  assert.equal(state.drafts[0].budgetCards, undefined);
  assert.equal(state.drafts[0].baseBudgetCards, undefined);
  assert.deepEqual(state.drafts[0].rows, [{ id: 47 }]);
  state.reservationBudget.executions[0].memo = '編集済み';
  const reloaded = plain(state);
  assert.equal(model.migrate(reloaded, seed), false);
  assert.equal(reloaded.reservationBudget.executions[0].memo, '編集済み');
});

test('budget edits validate references and update the totals without storing a card amount', () => {
  const data = seed();
  const card = model.put(data, 'cards', { id: 'B-test', dept: 'システムG', cat: 'opex', year: 2027, acct: '通信費', amount: 999 });
  assert.equal(card.amount, undefined);
  assert.throws(() => model.put(data, 'lines', {
    id: 'L-test', cardId: card.id, itemId: 'I-014', name: '新規回線', mode: 'C', bud: Array(12).fill(5000),
  }), /同じ年度・部署・区分/);
  const line = model.put(data, 'lines', {
    id: 'L-test', cardId: card.id, itemId: 'I-016', name: '新規回線', mode: 'C',
    bud: Array(12).fill(5000), adj: 1500,
  });
  const cardTotals = () => model.report(data).cards.find(row => row.id === card.id).totals;
  assert.equal(cardTotals().revised, 61500);
  assert.equal(cardTotals().landing, 25000);
  model.put(data, 'executions', { id: 'E-test', lineId: line.id, name: '11月分', pm: '2027-11', pa: 0 });
  assert.equal(cardTotals().months['2027-11'].landing, 0);
  assert.equal(cardTotals().landing, 20000);
  model.put(data, 'executions', { id: 'E-test', taskId: 16, am: '2027-12', aa: 9000 });
  const { cards } = model.report(data, { task: () => ({ status: '完了' }) });
  const settled = cards.find(row => row.id === card.id).totals;
  assert.equal(settled.months['2027-11'].landing, undefined);
  assert.equal(settled.months['2027-12'].landing, 14000);
  assert.equal(settled.landing, 29000);
  assert.throws(() => model.put(data, 'executions', { id: 'E-test', pm: '2028-04' }), /会計年度/);
  assert.equal(data.executions.find(row => row.id === 'E-test').pm, '2027-11');
});

test('record scopes slice visible transactions without replicating project-wide budget frames', () => {
  const data = seed();
  const line = data.lines.find(line=>line.id==='L-162');
  const entry = data.executions.find(row=>row.lineId==='L-162' && row.pm==='2027-11');
  entry.taskId=822;
  const task = id=>id===822?{id:822,status:'進行中',d:'2027-11-25'}:null;
  const item = model.report(data,{itemId:'I-016',task});
  assert.equal(item.items.length,1);
  assert.ok(item.cards.some(row=>row.id==='B-104'));
  assert.ok(item.lines.every(row=>row.itemId==='I-016'));
  const card = model.report(data,{cardId:'B-104',task});
  assert.deepEqual(Array.from(card.cards,row=>row.id),['B-104']);
  assert.ok(card.lines.some(row=>row.id!==line.id && row.itemId!=='I-016'));
  const unit = model.report(data,{taskIds:new Set([822]),task});
  assert.deepEqual(Array.from(unit.executions,row=>row.id),[entry.id]);
  assert.equal(unit.total.soft,160000);
  assert.equal(unit.total.landing,160000);
  for (const field of ['original','adj','revised','hard','budgetLeft','frameLeft']) assert.equal(unit.total[field],undefined);
  assert.equal(unit.vendors[0].name,entry.vendor);
});

test('unset approval frames remain undefined and do not produce negative balances on groups or totals', () => {
  const data = seed();
  const report = model.report(data, { department: 'システムG' });
  const crm = report.lines.find(line => line.itemId === 'I-015');
  assert.equal(crm.totals.hard, undefined);
  assert.equal(crm.totals.frameLeft, undefined);
  const telecomCard = report.cards.find(card => card.id === 'B-104');
  for (const line of telecomCard.lines.filter(l => !l.frame && !l.item?.apprAmount)) {
    assert.equal(line.totals.hard, undefined);
    assert.equal(line.totals.frameLeft, undefined);
  }
  // B-101 には I-014（枠1,900万・着地2,200万→残-300万）と I-015（枠未設定・着地1,950万）がある
  const swCard = report.cards.find(card => card.id === 'B-101');
  assert.equal(swCard.totals.hard, 19000000);
  assert.equal(swCard.totals.frameLeft, -3000000);
});
