import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const code = ['seed', 'budget-model', 'payment-allocation', 'recurring-budgets', 'budget-calendar',
  'activity-model', 'payment-samples', 'budget-verification-samples', 'budget-calendar-samples']
  .map(name => readFileSync(new URL(`../src/shell/scripts/${name}.js`, import.meta.url), 'utf8')).join('\n');
const { seed, install, calendar, recurring } = runInNewContext(code +
  '\n({ seed: window.MOCK_SEED, install: seedBudgetCalendarSamples, calendar: budgetCalendar, recurring: recurringBudgets })',
  { window: {}, structuredClone, crypto, URL, atob, btoa });

function previousSave() {
  const state = structuredClone({ ...seed, budgetCards: [], recurringBudgets: [], histories: [], drafts: [], workingPlans: {},
    inputTemplates: [], settings: { indirectProject: 4, defaultActivity: '調整・連絡' } });
  runInNewContext(code + '\nseedPaymentSamples(state); seedBudgetVerificationSamples(state);',
    { state, window: {}, structuredClone, crypto, URL, atob, btoa });
  return state;
}
const read = (state, metric, projectId, year = 2026, month = null) => calendar.matrix({
  projects: state.projects, versions: state.versions, issues: state.rows, payments: state.payments,
  cards: state.budgetCards, annualLimits: state.recurringBudgets
}, { metric, projectId, year, month });

test('seeds the four business scenarios alongside the previous samples', () => {
  const state = previousSave();
  const existing = structuredClone({ rows: state.rows, cards: state.budgetCards, payments: state.payments, histories: state.histories });
  assert.equal(install(state), true);
  assert.deepEqual(structuredClone(state.rows.slice(0, existing.rows.length)), existing.rows);
  assert.deepEqual(structuredClone(state.budgetCards.slice(0, existing.cards.length)), existing.cards);
  assert.deepEqual(structuredClone(state.payments.slice(0, existing.payments.length)), existing.payments);
  assert.deepEqual(structuredClone(state.histories), existing.histories);

  const series = state.recurringBudgets.at(-1);
  const summarized = recurring.createStore({ state: () => state, canView: () => true,
    canManage: () => true, readPayment: id => state.payments.find(payment => payment.issueId === id) }).read(series.id);
  assert.equal(summarized.forecast, 1320000);
  assert.equal(summarized.confirmed, 600000);
  assert.equal(summarized.annualLimit, 1200000);
  assert.equal(read(state, 'forecast', 4, 2026, 10).total.get('undated').amount, 120000n);
  const electronic = read(state, 'forecast', 8);
  assert.equal(electronic.total.get('2026-10').amount, 3000000n);
  assert.equal(read(state, 'planned', 8, 2026, 11).total.get('2026-11-20').amount, 3000000n);
  const booked = read(state, 'actual', 8);
  assert.equal(booked.total.get('2026-11').amount + booked.total.get('2026-12').amount, 2800000n);
  assert.equal(booked.total.get('2026-12').amount, -200000n);
  assert.equal(read(state, 'planned', 5, 2026, 3).total.get('2027-03-31').amount, 400000n);
  assert.equal(read(state, 'planned', 5, 2027, 4).total.get('2027-04-01').amount, 600000n);
  const planning = read(state, 'forecast', 7, 2026, 10).groups.find(group => group.account === '利用料');
  const amounts = new Map(planning.rows.map(row => [row.name, row.cells.get('undated').amount]));
  assert.equal(read(state, 'forecast', 7).total.get('undated').amount, 500000n);
  assert.equal(amounts.get('無料枠の利用料'), 0n);
  assert.equal(amounts.get('調整中の利用料'), null);
  assert.equal(amounts.get('10月の利用料'), 120000n);
  const overlap = read(state, 'forecast').groups.find(group => group.account === '委託料').cells.get('2026-10');
  assert.ok(overlap.entries.some(row => row.card.projectId === 7));
  assert.ok(overlap.entries.some(row => row.card.projectId === 8));
});

test('installs once, preserves edits after reload and skips all additions on a historical collision', () => {
  const state = previousSave();
  assert.equal(install(state), true);
  state.budgetCards.find(card => card.id === 'sample-budget-calendar-maintenance-10').amount = 130000;
  const restored = JSON.parse(JSON.stringify(state));
  assert.equal(install(restored), false);
  assert.deepEqual(restored, JSON.parse(JSON.stringify(state)));
  const collision = previousSave();
  collision.drafts.push({ rows: [{ id: 8894 }] });
  const before = JSON.stringify(collision);
  assert.equal(install(collision), false);
  assert.equal(JSON.stringify(collision), before);
});
