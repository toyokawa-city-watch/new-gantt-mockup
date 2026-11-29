import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const scripts = ['budget-model', 'payment-allocation', 'recurring-budgets'].map(name =>
  readFileSync(new URL(`../src/shell/scripts/${name}.js`, import.meta.url), 'utf8'));
const { model, budget, allocation } = runInNewContext(scripts.join('\n') + '\n({ model: recurringBudgets, budget: budgetModel, allocation: paymentAllocation })',
  { structuredClone, crypto, URL, atob });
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

test('revises a canceled October while preserving the active confirmation or full refund', () => {
  const dates = { inspectedOn: '2026-10-29', serviceMonth: '2026-10', paidOn: '2026-10-30' };
  for (const scenario of ['canceled', 'active', 'refunded', 'other-active']) {
    let state = { versions: [{ id: 4, p: 1 }], budgetCards: [], payments: [] };
    const store = model.createStore({ state: () => state, canView: () => true, canManage: () => true,
      readPayment: id => state.payments.find(row => row.issueId === id), transact: (_, change) => change() });
    const { id } = store.create(annual);
    const months = store.read(id).months;
    for (const [index, month] of months.slice(0, 6).entries()) {
      state.payments.push({ issueId: index + 1, cardId: month.cardId, actual: { amount: 100000 } });
    }
    const october = months[6];
    const apply = (stage, operationId, kind, amount) => allocation.applyEvent(stage,
      { ...dates, operationId, kind, reason: '検算', amounts: [amount] }, '山田 太郎');
    const firstAmount = scenario === 'other-active' ? 60000 : 100000;
    let stage = apply({ lines: [{ cardId: october.cardId, amount: firstAmount }], events: [], unallocated: 0 }, 'oct-confirm', 'confirm');
    if (scenario === 'canceled' || scenario === 'other-active') stage = apply(stage, 'oct-cancel', 'cancel');
    if (scenario === 'refunded') stage = apply(stage, 'oct-refund', 'refund', 100000);
    const stages = [stage];
    if (scenario === 'other-active') {
      let other = apply({ lines: [{ cardId: october.cardId, amount: 40000 }], events: [], unallocated: 0 }, 'other-confirm', 'confirm');
      other = apply(other, 'other-correct', 'correct', 20000);
      stages.push(other);
    }
    state.payments.push({ issueId: 10, cardId: october.cardId, allocations: stages });
    assert.ok(store.revise(id, { startMonth: 10, amount: 120000 }));
    assert.ok(store.regenerate(id));
    state = JSON.parse(JSON.stringify(state));
    const result = store.read(id);
    const octoberActual = { canceled: null, active: 100000, refunded: 0, 'other-active': 20000 }[scenario];
    const expectedOctober = scenario === 'canceled' ? 120000 : 100000;
    assert.equal(result.months[6].amount, expectedOctober, scenario);
    assert.equal(result.months[6].actual, octoberActual, scenario);
    assert.deepEqual(Array.from(result.months.slice(7), row => row.amount), Array(5).fill(120000));
    assert.deepEqual(Array.from(result.months, row => row.cardId), Array.from(months, row => row.cardId));
    assert.equal(result.forecast, scenario === 'canceled' ? 1320000 : 1300000, scenario);
    assert.equal(result.confirmed, 600000 + (octoberActual ?? 0), scenario);
    if (scenario === 'canceled') assert.equal(result.forecast - result.confirmed, 720000);
    assert.deepEqual(state.payments.at(-1).allocations, JSON.parse(JSON.stringify(stages)));
  }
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

test('October revision and regeneration preserve an individually edited earlier month', () => {
  const state = { versions: [{ id: 4, p: 1 }], budgetCards: [], payments: [] };
  const store = model.createStore({ state: () => state, canView: () => true, canManage: () => true,
    readPayment: () => null, transact: (_, change) => change() });
  const { id } = store.create(annual);
  const april = state.budgetCards.find(card => card.month === 4);
  april.amount = 110000;
  store.revise(id, { startMonth: 10, amount: 120000 });
  store.regenerate(id);
  assert.equal(store.read(id).months[0].amount, 110000);
  assert.equal(store.read(id).forecast, 1330000);
});

test('a recurring monthly card keeps its ownership and accounting period in the regular editor', () => {
  const state = { versions: [{ id: 4, p: 1 }, { id: 5, p: 1 }], budgetCards: [], payments: [] };
  const store = model.createStore({ state: () => state, canView: () => true, canManage: () => true,
    readPayment: () => null, transact: (_, change) => change() });
  store.create(annual);
  const card = state.budgetCards[0], errors = [];
  const cards = budget.createStore({ state: () => state, canView: () => true, canManage: () => true,
    notify() {}, checkpoint() {}, toast: error => errors.push(error) });
  assert.equal(cards.saveCard('live', { ...card, month: 11 }, card.id), false);
  assert.equal(cards.saveCard('live', { ...card, versionId: 5 }, card.id), false);
  assert.equal(cards.saveCard('live', { ...card, fiscalYear: 2027 }, card.id), false);
  assert.match(errors[0], /帰属先/);
  assert.equal(cards.saveCard('live', { ...card, amount: 110000 }, card.id).month, 4);
});
