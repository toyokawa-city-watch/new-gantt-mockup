import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const scripts = ['budget-model', 'payment-allocation', 'recurring-budgets'].map(name =>
  readFileSync(new URL(`../src/shell/scripts/${name}.js`, import.meta.url), 'utf8'));
const model = runInNewContext(scripts.join('\n') + '\nrecurringBudgets', { structuredClone, crypto, URL, atob });
const annual = { versionId: 4, fiscalYear: 2026, name: '月次保守', account: '保守費', annualLimit: 1200000, amount: 100000 };

test('preserves a confirmed month and upserts the same monthly IDs when the amount changes in October', () => {
  let state = { versions: [{ id: 4, p: 1 }], budgetCards: [], payments: [] };
  const store = model.createStore({ state: () => state, canView: () => true, canManage: () => true,
    readPayment: id => state.payments.find(row => row.issueId === id), transact: (_, change) => change() });
  const { id } = store.create(annual);
  const months = store.read(id).months;
  state.payments.push({ issueId: 10, cardId: months[0].cardId, actual: { amount: 100000 } });
  assert.ok(store.revise(id, { startMonth: 10, amount: 120000 }));
  assert.ok(store.regenerate(id));
  state = JSON.parse(JSON.stringify(state));
  const result = store.read(id);
  assert.equal(result.annualLimit, 1200000);
  assert.equal(result.forecast, 1320000);
  assert.equal(result.confirmed, 100000);
  assert.equal(result.months.length, 12);
  assert.equal(state.budgetCards.length, 12);
  assert.deepEqual(Array.from(result.months, entry => entry.cardId), Array.from(months, entry => entry.cardId));
  assert.equal(result.months[0].amount, 100000);
  assert.equal(result.months[0].actual, 100000);
  assert.equal(result.months[6].amount, 120000);
  assert.equal(result.months[11].amount, 120000);
});

test('rejects duplicate template years and never writes when the transaction fails', () => {
  const state = { versions: [{ id: 4, p: 1 }], budgetCards: [], payments: [] };
  let fail = false;
  const store = model.createStore({ state: () => state, canView: () => true, canManage: () => true,
    readPayment: () => null, transact: (_, change) => fail ? false : change() });
  const { id } = store.create(annual);
  assert.throws(() => store.create(annual), /登録済み/);
  fail = true;
  assert.equal(store.revise(id, { startMonth: 10, amount: 120000 }), false);
  assert.equal(store.read(id).forecast, 1200000);
});
