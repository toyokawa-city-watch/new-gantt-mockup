import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../src/shell/scripts/budget-model.js', import.meta.url), 'utf8');
const budget = runInNewContext(source + '\nbudgetModel', { structuredClone });
const roundTrip = value => JSON.parse(JSON.stringify(value));
const visible = project => project === 1;

test('a fixed record retains an empty version name, ownership and estimate through a reload', () => {
  const live = { rows: [], versions: [{ id: 4, p: 1, name: '庁舎改修' }], budgetCards: [] };
  const card = budget.prepareCard({
    name: '概算', account: '工事費', fiscalYear: 2026, month: 11,
    versionId: 4, amount: 5000000, basis: '工事見積'
  }, live.versions);
  live.budgetCards.push({ ...card, id: 'estimate-4' });
  const history = budget.capture(live, visible);
  live.versions[0].name = '庁舎改修 第1期';
  live.budgetCards[0].amount = 4800000;
  const restored = roundTrip({ live, history });
  assert.equal(budget.read(restored.history, visible).versions[0].name, '庁舎改修');
  assert.equal(budget.read(restored.history, visible).cards[0].amount, 5000000);
  assert.equal(budget.read(restored.history, visible).cards[0].versionId, 4);
  assert.equal(budget.read(restored.history, visible).cards[0].projectId, 1);
  assert.equal(budget.read(restored.live, visible).cards[0].amount, 4800000);
  assert.equal(budget.read(restored.history, () => false).cards.length, 0);
});

test('draft copy is independent and old histories explicitly have no budget record', () => {
  const live = { versions: [{ id: 4, p: 1 }], budgetCards: [{ id: 'a', projectId: 1, versionId: 4, amount: 4800000 }] };
  const fixed = budget.capture(live, visible);
  let draft = budget.capture(live, visible);
  draft.budgetCards[0].amount = 4900000;
  assert.equal(budget.read(roundTrip(draft), visible).cards[0].amount, 4900000);
  draft = budget.capture(live, visible);
  assert.equal(budget.read(draft, visible).cards[0].amount, 4800000);
  assert.equal(budget.read(fixed, visible).cards[0].amount, 4800000);
  assert.equal(budget.read({ versions: live.versions }, visible).recorded, false);
  assert.equal(budget.read({ versions: live.versions, budgetCards: [] }, visible).recorded, true);
});

test('parent references are constrained to an acyclic hierarchy within the project', () => {
  const versions = [{ id: 1, p: 1 }, { id: 2, p: 1, parentVersionId: 1 }, { id: 3, p: 2 }];
  assert.match(budget.parentError({ ...versions[0], parentVersionId: 2 }, versions), /循環/);
  assert.match(budget.parentError({ ...versions[0], parentVersionId: 1 }, versions), /循環/);
  assert.match(budget.parentError({ ...versions[0], parentVersionId: 3 }, versions), /同じプロジェクト/);
  assert.equal(budget.parentError({ id: -1, p: 1, parentVersionId: 2 }, versions), null);
});

test('zero, missing amount and bad values are distinct', () => {
  const versions = [{ id: 4, p: 1 }];
  const fields = { name: '概算', fiscalYear: 2026, versionId: 4 };
  assert.equal(budget.prepareCard({ ...fields, amount: '0' }, versions).amount, 0);
  assert.equal(budget.prepareCard({ ...fields, amount: '' }, versions).amount, null);
  assert.throws(() => budget.prepareCard({ ...fields, amount: '1.5' }, versions), /整数/);
  assert.throws(() => budget.prepareCard({ ...fields, month: 13 }, versions), /月/);
});
