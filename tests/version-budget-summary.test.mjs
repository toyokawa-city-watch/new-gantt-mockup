import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const modules = ['budget-model', 'blocking-relations', 'payment-allocation', 'payment-model', 'version-budget-summary'];
const source = modules.map(name => readFileSync(new URL(`../src/shell/scripts/${name}.js`, import.meta.url), 'utf8')).join('\n');
const { payments, budget, summarize } = runInNewContext(source +
  '\n({ payments: paymentModel, budget: budgetModel, summarize: versionBudgetSummary })',
  { structuredClone, crypto, todoIsClosed: status => status === '完了' });

test('links two cards atomically to an existing task without creating any confirmed actual', () => {
  let state = {
    rows: [{ id: 50, p: 1, v: 11, subject: '支払予定' }], blockRelations: [],
    budgetCards: [
      { id: 'a', projectId: 1, versionId: 11, name: 'A', amount: 2000000 },
      { id: 'b', projectId: 1, versionId: 11, name: 'B', amount: 1000000 }
    ]
  };
  let failed = true;
  const store = payments.createStore({ state: () => state, canView: id => id === 1, canManage: id => id === 1,
    transact: (_, change) => {
      const before = structuredClone(state);
      const result = change();
      if (failed) { state = before; return false; }
      return result;
    } });
  const fields = { name: '一括', serviceMonth: '2026-11', paidOn: '2026-11-30',
    lines: [{ cardId: 'a', amount: 2000000 }, { cardId: 'b', amount: 1000000 }] };
  assert.throws(() => store.linkExisting(50, { ...fields, lines: [...fields.lines, { cardId: 'hidden', amount: 5 }] }), /カード/);
  assert.equal(state.payments, undefined);
  assert.equal(store.linkExisting(50, fields), false);
  assert.equal(state.payments, undefined);
  failed = false;
  assert.equal(store.linkExisting(50, fields), true);
  assert.equal(state.rows.length, 1);
  assert.equal(store.forCard('b').issueId, 50);
  assert.equal(store.read(50).allocations[0].amount, 3000000);
  assert.equal(store.read(50).actual, null);
  assert.equal(store.costSources(50).every(row => row.amount === null), true);
  assert.throws(() => store.linkExisting(50, fields), /登録/);
});

test('version totals separate direct and descendant amounts, retain recorded zero, and preserve unknown actuals', () => {
  const versions = [{ id: 10, p: 1 }, { id: 11, p: 1, parentVersionId: 10 }];
  const card = (id, versionId, amount) => ({ id, projectId: 1, versionId, amount });
  const current = { versions, budgetCards: [card('a', 10, 0), card('b', 11, 4800000)] };
  const approved = { versions, budgetCards: [card('a', 10, 0), card('b', 11, 5000000)] };
  const rollup = (record, id) => budget.rollup(record, { versionId: id }, project => project === 1);
  const read = records => summarize(10, versions, id => rollup(current, id), id => rollup(approved, id), records);
  const summary = read([{ cardId: 'b', actual: { amount: 1000000 } }]);
  assert.equal(summary.total.approved, 5000000);
  assert.equal(summary.total.forecast, 4800000);
  assert.equal(summary.total.actual, 1000000);
  assert.equal(summary.total.remaining, 3800000);
  assert.equal(summary.direct.forecast, 0);
  assert.equal(summary.children[0].actual, 1000000);
  assert.equal(read([]).total.actual, 0);
  assert.equal(read(undefined).total.actual, null);
});

test('version totals keep approval hierarchy and count the net allocation plus unassigned balance once', () => {
  const root = { id: 10, p: 1 }, child = { id: 11, p: 1 };
  const current = { versions: [root, child], budgetCards: [{ id: 'origin', projectId: 1, versionId: 10, amount: 300 }] };
  const approved = { versions: [root, { ...child, parentVersionId: 10 }],
    budgetCards: [...current.budgetCards, { id: 'child', projectId: 1, versionId: 11, amount: 500 }] };
  const rollup = (record, id) => budget.rollup(record, { versionId: id }, () => true);
  const payments = [{ cardId: 'origin', allocations: [{ unallocated: 100, lines: [{ cardId: 'origin' }],
    events: [{ kind: 'confirm', amounts: [200] }, { kind: 'refund', amounts: [50] }] }] }];
  const summary = summarize(10, current.versions, id => rollup(current, id), id => rollup(approved, id), payments, approved.versions);
  assert.equal(summary.total.actual, 250);
  assert.equal(summary.total.approved, 800);
  assert.equal(summary.children[0].approved, 500);
  assert.equal(summary.children[0].historicalChild, true);
});
