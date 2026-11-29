import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../src/shell/scripts/payment-allocation.js', import.meta.url), 'utf8');
const model = runInNewContext(source + '\npaymentAllocation', { structuredClone });
const cards = [
  { id: 'a', name: 'A', amount: 8000000, projectId: 1, versionId: 4 },
  { id: 'b', name: 'B', amount: 4000000, projectId: 1, versionId: 5 }
];
const draft = [
  { id: 'first', name: '着手', amount: 3000000, serviceMonth: '2026-11', paidOn: '2026-12-01', lines: [{ cardId: 'a', amount: 2000000 }, { cardId: 'b', amount: 1000000 }] },
  { id: 'middle', name: '中間', amount: 3000000, serviceMonth: '2026-12', paidOn: '2027-01-01', lines: [{ cardId: 'a', amount: 2000000 }, { cardId: 'b', amount: 1000000 }] },
  { id: 'last', name: '残金', amount: 6000000, serviceMonth: '2027-01', paidOn: '2027-02-01', lines: [{ cardId: 'a', amount: 4000000 }, { cardId: 'b', amount: 2000000 }] }
];
const dates = { inspectedOn: '2026-11-28', serviceMonth: '2026-11', paidOn: '2026-12-01' };
const amounts = [2000000, 1000000];
const plan = () => model.preparePlan(draft, [], cards, 'a', () => true);
const turn = (stage, kind, operationId, options = {}) => model.applyEvent(stage, { kind, operationId, ...dates, ...options }, '管理者');

test('allocates 800/400 across 3 installments and recognizes only the confirmed 300', () => {
  const stages = plan();
  stages[0] = turn(stages[0], 'confirm', '1');
  const result = model.rollup(stages);
  assert.equal(result.actual, 3000000);
  assert.equal(result.remaining, 9000000);
  assert.equal(result.landing, 12000000);
  assert.equal(model.rollup(stages, { basis: 'service', month: '2026-11' }).actual, 3000000);
  assert.equal(model.rollup(stages, { basis: 'payment', month: '2026-11' }).actual, 0);
  assert.equal(model.rollup(stages, { basis: 'payment', month: '2026-12' }).actual, 3000000);
});

test('invalid amounts, access, totals and immutable booked rows leave every original allocation unchanged', () => {
  const stages = plan();
  const before = JSON.stringify(stages);
  const invalid = structuredClone(draft);
  invalid[0].lines[1].amount = '-1';
  assert.throws(() => model.preparePlan(invalid, stages, cards, 'a', () => true), /金額/);
  assert.throws(() => model.preparePlan(draft, stages, cards, 'a', card => card.id === 'a'), /権限/);
  invalid[0].lines[1].amount = 1000001;
  assert.throws(() => model.preparePlan(invalid, stages, cards, 'a', () => true), /合計/);
  assert.equal(JSON.stringify(stages), before);
  stages[0] = turn(stages[0], 'confirm', '1');
  assert.throws(() => model.preparePlan(draft.slice(1), stages, cards, 'a', () => true), /確定/);
});

test('correction is idempotent, refunds preserve their source lines and cancel restores both forecasts', () => {
  let stage = turn(plan()[0], 'confirm', '1');
  stage = turn(stage, 'correct', '2', { amounts: [1900000, 1000000], reason: '請求額訂正' });
  assert.equal(turn(stage, 'correct', '2', { amounts: [1900000, 1000000], reason: '請求額訂正' }), stage);
  assert.throws(() => turn(stage, 'correct', '2', { amounts, reason: '別の訂正' }), /操作ID/);
  stage = turn(stage, 'refund', '3', { amounts: [0, 100000], reason: 'B一部返金', paidOn: '2027-01-01' });
  assert.equal(model.rollup([stage]).actual, 2800000);
  assert.equal(model.rollup([stage], { basis: 'payment', month: '2027-01' }).actual, -100000);
  assert.equal(stage.events[2].sourceId, '2');
  assert.equal(stage.events[2].amounts[1], 100000);
  assert.equal(stage.lines[1].cardId, 'b');
  stage = turn(stage, 'cancel', '4', { reason: '二重決裁' });
  assert.deepEqual(JSON.parse(JSON.stringify(model.balance(stage).amounts)), [0, 0]);
  assert.equal(model.rollup([stage]).remaining, 3000000);
});

test('a reduced estimate preserves approved allocations without allowing further increases', () => {
  const previous = plan();
  previous[0] = turn(previous[0], 'confirm', '1');
  const reducedCards = [ { ...cards[0], amount: 1000000 }, cards[1] ];
  const edited = structuredClone(draft);
  edited[1].name = '変更後の中間';
  assert.equal(model.preparePlan(edited, previous, reducedCards, 'a', () => true)[1].name, '変更後の中間');
  edited[1].lines[0].amount += 1;
  edited[1].amount += 1;
  assert.throws(() => model.preparePlan(edited, previous, reducedCards, 'a', () => true), /保存済み配分/);
});
