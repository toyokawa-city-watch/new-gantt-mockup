import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const scripts = ['budget-model', 'payment-allocation', 'payment-samples'].map(name =>
  readFileSync(new URL('../src/shell/scripts/' + name + '.js', import.meta.url), 'utf8'));
const { seedPaymentSamples, paymentAllocation } = runInNewContext(
  scripts.join('\n') + '\n({ seedPaymentSamples, paymentAllocation })', { URL });

test('adds the two payment samples to an old save and preserves existing data and later sample edits', () => {
  const oldRow = { id: 9001, p: 1, v: 113, subject: '利用者のチケット' };
  const oldVersion = { id: 113, p: 1, name: '利用者のバージョン' };
  const oldCard = { id: 'user-card', versionId: 113 };
  const oldPayment = { issueId: 9001, cardId: 'user-card' };
  const oldHistory = { id: 'fixed', rows: [oldRow] };
  const state = {
    projects: [{ id: 1 }], rows: [oldRow], versions: [oldVersion], budgetCards: [oldCard],
    payments: [oldPayment], histories: [oldHistory], blockRelations: []
  };
  seedPaymentSamples(state);
  assert.equal(state.rows[0], oldRow);
  assert.equal(state.versions[0], oldVersion);
  assert.equal(state.budgetCards[0], oldCard);
  assert.equal(state.payments[0], oldPayment);
  assert.deepEqual(state.histories, [oldHistory]);

  const single = state.payments.find(payment => payment.issueId === 8801);
  assert.equal(single.amount, 3000000);
  assert.equal(single.actual, null);
  assert.equal(state.rows.find(row => row.id === single.references.inspection).status, '進行中');
  const split = state.payments.find(payment => payment.issueId === 8811);
  assert.equal(state.versions.find(version => version.id === split.versionId).name, '支払サンプル：分割支払');
  const totals = paymentAllocation.rollup(split.allocations);
  assert.equal(totals.actual, 3000000);
  assert.equal(totals.remaining, 9000000);
  assert.equal(totals.landing, 12000000);
  assert.equal(totals.unallocated, 0);

  state.rows.find(row => row.id === 8801).subject = '編集したサンプル';
  const before = JSON.stringify(state);
  const reloaded = JSON.parse(before);
  seedPaymentSamples(reloaded);
  assert.equal(JSON.stringify(reloaded), before);
});

test('does not overwrite an occupied ticket ID or partially install the samples', () => {
  const state = { projects: [{ id: 1 }], rows: [{ id: 8801 }], versions: [] };
  const before = JSON.stringify(state);
  seedPaymentSamples(state);
  assert.equal(JSON.stringify(state), before);
});

test('leaves a pre-existing version name available to its owner and gives the sample an available name', () => {
  const oldVersion = { id: 114, p: 1, name: '支払サンプル：一社一括' };
  const state = { projects: [{ id: 1 }], rows: [], versions: [oldVersion] };
  seedPaymentSamples(state);
  const sample = state.payments.find(payment => payment.issueId === 8801);
  assert.equal(state.versions.find(version => version.id === sample.versionId).name, '支払サンプル：一社一括（2）');
  assert.equal(state.versions.find(version => version.name === oldVersion.name), oldVersion);
});
