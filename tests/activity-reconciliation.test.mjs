import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const script = name => readFileSync(new URL('../src/shell/scripts/' + name + '.js', import.meta.url), 'utf8');
const { activityCost, paymentModel, paymentAllocation, seedActivityCostSample } = runInNewContext(
  ['activity-model', 'activity-cost', 'activity-reconciliation', 'activity-cost-samples', 'budget-model', 'payment-allocation', 'payment-model'].map(script).join('\n') +
  '\n({ activityCost, paymentModel, paymentAllocation, seedActivityCostSample })', { structuredClone }
);
const live = { type: 'live' };
const internal = { uid: 'internal', user: 'actor', kind: 'act', date: '2026-10-26', p: 1, scopeType: 'project', duration: 1.5 };
const plan = { ...internal, uid: 'outsourcing-plan', kind: 'plan', duration: 2 };
const actual = { ...plan, uid: 'outsourcing-actual', kind: 'act', sourceUid: plan.uid };

function setup() {
  const payment = { issueId: 10, projectId: 1, activityLinks: [{ sourceId: 'single', activityUid: plan.uid, activityUser: plan.user, projectId: 1 }],
    actual: { amount: 10000 }, references: {} };
  const state = { rows: [{ id: 10, p: 1 }], entries: [internal, plan], payments: [payment], histories: [],
    budgetCards: [{ id: 'card', projectId: 1 }, { id: 'other-card', projectId: 2 }] };
  let canViewIssue = true;
  let canManage = true;
  const allowedProjects = new Set([1, 2]);
  const canView = id => allowedProjects.has(id);
  const payments = paymentModel.createStore({
    state: () => state, canView, canManage: () => canManage,
    transact: (_label, change) => change(),
    activityForLink: (projectId, uid) => projectId === 1 && state.entries.find(entry => entry.uid === uid && entry.p === 1)
  });
  const costs = activityCost.createStore({
    state: () => state, managedPeople: () => ['actor'], canViewProject: canView, readInvoices: payments.costSources,
    canViewIssue: () => canViewIssue
  });
  return { state, payment, costs, payments, hideInvoice() { canViewIssue = false; },
    denyEdit() { canManage = false; }, hideProject(id) { allowedProjects.delete(id); } };
}

test('an adopted invoice is counted once after converting a plan, while payroll allocation adds zero to salary', () => {
  const { state, costs, payments } = setup();
  assert.equal(costs.detail(live, plan.uid).yen, 8000);
  assert.equal(costs.read(live).reconciliation.invoiceYen, null);
  state.entries.push(actual, { ...actual, uid: 'same-invoice-other-row' });
  const view = costs.read(live);
  assert.equal(costs.detail(live, actual.uid).invoices[0].amount, 10000);
  assert.equal(view.reconciliation.invoiceYen, 10000);
  assert.equal(view.reconciliation.payrollAllocationYen, 6000);
  assert.equal(view.reconciliation.incrementToPayrollYen, 0);
  assert.equal(view.reconciliation.invoiceCount, 1);
  state.entries = state.entries.filter(entry => entry.uid !== plan.uid);
  assert.equal(costs.read(live).reconciliation.invoiceYen, 10000);
  assert.equal(payments.linkedActivity(10, 'single').linked, true);
  assert.equal(payments.linkedActivity(10, 'single').uid, null);
});

test('a saved view retains the accepted amount and rechecks permission for invoice identifiers and totals', () => {
  const fixture = setup(), { state, costs, payment } = fixture;
  state.entries.push(actual);
  state.histories.push({ id: 'fixed', activityCosts: costs.capture(live) });
  const fixed = { type: 'history', id: 'fixed' };
  payment.actual = null;
  assert.equal(costs.read(live).reconciliation.invoiceYen, null);
  assert.equal(costs.read(fixed).reconciliation.invoiceYen, 10000);
  fixture.hideInvoice();
  const view = costs.read(fixed);
  assert.equal(view.reconciliation.invoiceYen, null);
  assert.equal(view.reconciliation.payrollAllocationYen, 6000);
  assert.equal(costs.detail(fixed, actual.uid).basis, 'invoice');
  assert.equal(costs.detail(fixed, actual.uid).invoices.length, 0);
});

test('the source invoice contributes only on the first linked actual date across months', () => {
  const { state, costs } = setup();
  state.entries.push(actual);
  state.entries[1] = { ...plan, kind: 'act', date: '2026-11-02' };
  assert.equal(costs.read(live, { fiscalYear: 2026, month: 10 }).reconciliation.invoiceYen, 10000);
  assert.equal(costs.read(live, { fiscalYear: 2026, month: 11 }).reconciliation.invoiceYen, null);
  assert.equal(costs.detail(live, plan.uid).invoices[0].adoptedOn, actual.date);
});

test('a saved installment retains the same dependent project access as the payment source', () => {
  const fixture = setup(), { state, payment, costs, payments } = fixture;
  state.entries.push(actual);
  const stage = { id: 'stage', name: '分割', lines: [
    { id: 'line', name: '対象', cardId: 'card', projectId: 1, amount: 10000 },
    { id: 'other-line', name: '別案件', cardId: 'other-card', projectId: 2, amount: 20000 }
  ], unallocated: 0, events: [] };
  payment.allocations = [paymentAllocation.applyEvent(stage, { kind: 'confirm', operationId: 'confirmed',
    inspectedOn: '2026-10-20', paidOn: '2026-10-20', serviceMonth: '2026-10' }, 'actor')];
  assert.equal(payments.linkActivity(10, 'line', plan.uid), true);
  state.histories.push({ id: 'fixed', activityCosts: costs.capture(live) });
  const fixed = { type: 'history', id: 'fixed' };
  assert.equal(costs.read(fixed).reconciliation.invoiceYen, 10000);
  fixture.hideProject(2);
  assert.equal(payments.costSources(10).length, 0);
  assert.equal(costs.read(fixed).reconciliation.invoiceYen, null);
  assert.equal(costs.detail(fixed, actual.uid).invoices.length, 0);
});

test('payment-backed sources use the existing installment line balance and enforce the project link or editing role', () => {
  const fixture = setup(), { state, payment, payments } = fixture;
  const stage = { id: 'stage', name: '中間', lines: [{ id: 'line', name: '対象', cardId: 'card', projectId: 1, amount: 10000 }],
    unallocated: 0, events: [] };
  const input = { inspectedOn: '2026-10-20', paidOn: '2026-10-20', serviceMonth: '2026-10' };
  payment.allocations = [paymentAllocation.applyEvent(stage, { ...input, kind: 'confirm', operationId: 'confirmed' }, 'actor')];
  payment.allocations[0] = paymentAllocation.applyEvent(payment.allocations[0], { ...input, kind: 'refund',
    operationId: 'refund', reason: '訂正', amounts: [1000] }, 'actor');
  state.entries.push({ ...internal, uid: 'outside', p: 2 });
  assert.equal(payments.costSources(10)[0].amount, 9000);
  assert.throws(() => payments.linkActivity(10, 'line', 'outside'));
  assert.equal(payments.linkActivity(10, 'line', plan.uid), true);
  assert.equal(payment.activityLinks.find(link => link.sourceId === 'line').activityUid, plan.uid);
  fixture.denyEdit();
  assert.throws(() => payments.linkActivity(10, 'line', ''));
});

test('the sample installs once on an old save and does not overwrite an occupied ticket', () => {
  const save = () => ({
    settings: { indirectProject: 4 }, activityModel: { catalog: [] },
    projects: [{ id: 1 }], people: [{ name: '山田 太郎' }], versions: [{ id: 16, p: 1 }],
    rows: [], entries: []
  });
  const old = save();
  seedActivityCostSample(old);
  assert.equal(old.entries[0].id, old.payments[0].issueId);
  assert.equal(old.payments[0].activityLinks[0].activityUid, old.entries[0].uid);
  old.entries[0].t = '保存済みの編集';
  seedActivityCostSample(old);
  assert.equal(old.rows.length, 1);
  assert.equal(old.entries[0].t, '保存済みの編集');
  const collision = save();
  collision.rows.push({ id: 8821, subject: '既存のチケット' });
  seedActivityCostSample(collision);
  assert.equal(collision.rows.length, 1);
  assert.equal(collision.entries.length, 0);
  assert.equal(collision.payments, undefined);
});
