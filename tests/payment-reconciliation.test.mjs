import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../src/shell/scripts/payment-allocation.js', import.meta.url), 'utf8');
const model = runInNewContext(source + '\npaymentAllocation');
const cards = [
  { id: 'a', name: 'カードA', amount: 2000000, projectId: 1, versionId: 10 },
  { id: 'b', name: 'カードB', amount: 1000000, projectId: 1, versionId: 10 }
];
const plan = [{
  id: 'fictional-payment', name: '架空設備の一括支払', amount: 3000000,
  serviceMonth: '2026-11', paidOn: '2026-11-30',
  lines: [{ cardId: 'a', amount: 2000000 }, { cardId: 'b', amount: 1000000 }]
}];
const purposes = [
  { id: 'fictional-asset-1', allocationId: 'fictional-payment:a', kind: 'asset', amount: 1200000 },
  { id: 'fictional-asset-2', allocationId: 'fictional-payment:a', kind: 'asset', amount: 600000 },
  { id: 'fictional-expense-a', allocationId: 'fictional-payment:a', kind: 'expense', amount: 200000 },
  { id: 'fictional-expense-b', allocationId: 'fictional-payment:b', kind: 'expense', amount: 1000000 }
];
const stage = () => {
  const [planned] = model.preparePlan(plan, [], cards, 'a', () => true);
  return roundTrip(model.applyEvent(planned, {
    kind: 'confirm', operationId: 'fictional-confirmation',
    serviceMonth: planned.serviceMonth, paidOn: planned.paidOn, inspectedOn: '2026-11-27'
  }, '架空担当'));
};
const roundTrip = data => JSON.parse(JSON.stringify(data));

test('300万円を資産180万円と経費120万円に配賦し、複数の参照から同じ元明細へ戻る', () => {
  const refs = purposes.flatMap(use => [
    { id: '台帳候補:' + use.id, useId: use.id },
    { id: '証憑:' + use.id, useId: use.id }
  ]);
  const result = model.reconcile(stage(), purposes, refs);
  assert.equal(result.payment, 3000000);
  assert.equal(result.asset, 1800000);
  assert.equal(result.expense, 1200000);
  assert.equal(result.assigned, 3000000);
  assert.equal(result.unassigned, 0);
  assert.equal(Object.keys(result.references).length, 8);
  assert.equal(result.references['台帳候補:fictional-asset-2'].allocationId, 'fictional-payment:a');
  assert.equal(result.references['証憑:fictional-asset-2'].useId, 'fictional-asset-2');
  assert.equal(result.sources['fictional-payment:a'].actual, 2000000);
  assert.equal(result.sources['fictional-payment:b'].actual, 1000000);
});

test('一部を未配賦にすると配賦済250万円と未配賦50万円が残る', () => {
  const partial = purposes.map(use => use.id === 'fictional-asset-2' ? { ...use, amount: 100000 } : use);
  const result = model.reconcile(stage(), partial);
  assert.equal(result.payment, 3000000);
  assert.equal(result.assigned, 2500000);
  assert.equal(result.unassigned, 500000);
  assert.equal(result.sources['fictional-payment:a'].unassigned, 500000);
  assert.equal(result.sources['fictional-payment:b'].unassigned, 0);
});

test('支払総額が一致しても元明細を超える配賦や、存在しない用途への参照を拒否する', () => {
  const excessive = purposes.map(use => use.id === 'fictional-asset-2' ? { ...use, amount: 610000 } :
    use.id === 'fictional-expense-b' ? { ...use, amount: 990000 } : use);
  assert.throws(() => model.reconcile(stage(), excessive), /元明細/);
  assert.throws(() => model.reconcile(stage(), purposes, [{ id: '不明', useId: 'missing' }]), /参照/);
  assert.throws(() => model.reconcile(stage(), [...purposes, purposes[0]]), /用途ID/);
});
