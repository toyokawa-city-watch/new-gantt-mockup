import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const scripts = ['budget-model', 'payment-allocation', 'payment-samples', 'recurring-budgets', 'budget-verification-samples'];
const source = scripts.map(name => readFileSync(new URL(`../src/shell/scripts/${name}.js`, import.meta.url), 'utf8')).join('\n');
const { seed, seedPayments, budget, activity } = runInNewContext(source + '\n({ seed: seedBudgetVerificationSamples,' +
  'seedPayments: seedPaymentSamples, budget: budgetModel, activity: paymentAllocation })', {
  structuredClone, crypto, URL, atob, btoa, normalizeActivityEntry: (_, entry) => entry
});

function fixture() {
  return {
    actor: '田中 直樹', today: '2026-11-17',
    people: [{ name: '山田 太郎' }, { name: '田中 直樹' }],
    projects: [{ id: 1, parent: 101, name: '庁舎改修プロジェクト', dept: '管財課', managers: ['山田 太郎'] }],
    rows: [{ id: 9001, p: 1, subject: '利用者の入力' }], versions: [], histories: [], drafts: [],
    workingPlans: { '田中 直樹': { rows: [{ id: 9002, p: 1, isNew: true }] } },
    relations: [], entries: [], budgetCards: []
  };
}

test('installs separate original budgets, a positive draft and confirmed months without changing existing examples', () => {
  const state = fixture();
  const existingHistory = { id: 'saved-by-user', rows: [] };
  const existingDraft = { id: 'draft-by-user', rows: [] };
  state.histories.push(existingHistory);
  state.drafts.push(existingDraft);
  seedPayments(state);
  const existing = state.payments.slice();
  assert.equal(seed(state), true);
  assert.equal(state.histories[0], existingHistory);
  assert.equal(state.drafts[0], existingDraft);
  const root = state.versions.find(version => version.name === '庁舎改修・予算比較');
  const approval = state.histories.find(record => record.budgetRevision?.stage === 'approval');
  const legacy = state.histories.find(record => record.id === 'sample-budget-verification-legacy');
  const draft = state.drafts.find(record => record.id === 'sample-budget-verification-draft');
  const rollup = record => budget.rollup(record, { versionId: root.id }, p => p === 1);
  assert.equal(rollup(state).directAmount, 0);
  assert.equal(rollup(state).totalAmount, 4800000);
  assert.equal(rollup(approval).totalAmount, 5000000);
  assert.equal(rollup(draft).totalAmount, 4900000);
  assert.equal(rollup(legacy).recorded, false);
  assert.notEqual(rollup(approval).version.name, root.name);
  assert.equal(state.histories.filter(record => record.budgetRevision?.stage === 'request').length, 1);
  assert.equal(state.histories.filter(record => record.budgetRevision?.stage === 'assessment').length, 1);
  const recurring = state.recurringBudgets[0];
  const completed = state.payments.filter(payment => recurring.cardIds.includes(payment.cardId));
  assert.equal(recurring.cardIds.length, 12);
  assert.equal(completed.length, 6);
  assert.equal(completed.reduce((total, payment) => total + payment.actual.amount, 0), 600000);
  assert.equal(state.payments.find(payment => payment.issueId === 8801), existing[0]);
  assert.equal(activity.rollup(state.payments.find(payment => payment.issueId === 8811).allocations).actual, 3000000);
  assert.equal(state.payments.some(payment => payment.issueId === 8872), false);
  assert.equal(state.actor, '田中 直樹');
  assert.equal(state.workingPlans['田中 直樹'].rows[0].id, 9002);
  state.rows.find(row => row.id === 8850).subject = '利用者が編集したサンプル';
  const after = JSON.stringify(state);
  const reloaded = JSON.parse(after);
  assert.equal(seed(reloaded), false);
  assert.equal(JSON.stringify(reloaded), after);
});

test('leaves old data untouched on live, draft, reference and name collisions', () => {
  const causes = [
    state => state.rows.push({ id: '8850', subject: '利用者の番号' }),
    state => state.workingPlans['田中 直樹'].rows.push({ id: 8872, isNew: true }),
    state => state.relations.push([9001, 8858]),
    state => { state.issueTodos = { 8851: [] }; },
    state => { state.todo = { '山田 太郎': { today: [8850] } }; },
    state => state.histories.push({ id: 'user-approval', name: '承認・庁舎改修' }),
    state => state.drafts.push({ id: 'user-draft', name: '庁舎改修・内装190万円案' }),
    state => state.versions.push({ id: 222, p: 1, name: '庁舎改修・予算比較' })
  ];
  for (const cause of causes) {
    const state = fixture();
    cause(state);
    const original = JSON.stringify(state);
    assert.equal(seed(state), false);
    assert.equal(JSON.stringify(state), original);
  }
});
