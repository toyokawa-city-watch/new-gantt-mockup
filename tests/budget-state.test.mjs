import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../src/shell/scripts/budget-model.js', import.meta.url), 'utf8');
const budget = runInNewContext(source + '\nbudgetModel', { structuredClone, URL, atob });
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

test('rollup uses the selected hierarchy, period, viewer and one amount per card ID', () => {
  const versions = [
    { id: 1, p: 1 }, { id: 2, p: 1, parentVersionId: 1 },
    { id: 3, p: 1, parentVersionId: 1 }, { id: 4, p: 1, parentVersionId: 1 },
    { id: 5, p: 2, parentVersionId: 1 }
  ];
  const card = (id, versionId, amount, month = 11, projectId = 1) =>
    ({ id, versionId, amount, month, fiscalYear: 2026, projectId });
  const second = card('second', 3, 1800000);
  const source = { versions, budgetCards: [
    card('direct', 1, 0), card('first', 2, 3000000), second, { ...second },
    card('missing', 2, null), card('different-month', 2, 1000, 12), card('secret', 5, 99999, 11, 2)
  ] };
  const period = { versionId: 1, fiscalYear: 2026, month: 11 };
  const total = budget.rollup(source, period, visible);
  assert.equal(total.directAmount, 0);
  assert.equal(total.totalAmount, 4800000);
  assert.deepEqual(Array.from(total.details, item => item.card.id), ['direct', 'first', 'second', 'missing']);
  assert.equal(budget.rollup(source, { ...period, versionId: 4 }, visible).totalAmount, null);
  assert.equal(budget.rollup(source, { ...period, versionId: 5 }, visible), null);
  assert.equal(budget.rollup({ versions }, period, visible).recorded, false);
  assert.equal(budget.rollup(source, { versionId: 1, fiscalYear: 2026 }, visible).totalAmount, 4801000);
});

test('amount totals remain exact across the safe integer limit', () => {
  const version = { id: 1, p: 1 };
  const makeCard = (id, amount) => ({ id, amount, projectId: 1, versionId: 1 });
  const source = { versions: [version], budgetCards: [makeCard('a', Number.MAX_SAFE_INTEGER), makeCard('b', 2)] };
  const result = budget.rollup(source, { versionId: 1 }, visible);
  assert.equal(result.directAmount, '9007199254740993');
  assert.equal(roundTrip(result).totalAmount, '9007199254740993');
});

test('version order visits each family before the following root', () => {
  const versions = [
    { id: 1, p: 1 }, { id: 2, p: 1 }, { id: 3, p: 1, parentVersionId: 1 }, { id: 4, p: 1, parentVersionId: 3 }
  ];
  assert.deepEqual(Array.from(budget.orderedVersions(versions), version => version.id), [1, 3, 4, 2]);
});

test('budget materials survive fixed capture and export only their authorized metadata', () => {
  const versions = [{ id: 1, p: 1, name: '庁舎改修' }, { id: 2, p: 2, name: '別部署' }];
  const files = [{ name: '架空の見積.txt', size: 3, data: 'YWJj' }];
  const fields = {
    fiscalYear: 2026, amount: 5000000, files,
    referenceUrl: 'https://example.invalid/estimate', decisionUrl: 'https://example.invalid/decision'
  };
  const first = budget.prepareCard({ ...fields, name: '工事見積', versionId: 1 }, versions);
  const other = budget.prepareCard({ ...fields, name: '非公開見積', versionId: 2 }, versions);
  const fixed = roundTrip(budget.capture({ versions, budgetCards: [{ ...first, id: 'a' }, { ...other, id: 'b' }] }, () => true));
  assert.equal(budget.read(fixed, visible).cards[0].files[0].data, 'YWJj');
  const exported = roundTrip(budget.exportBudget(fixed, null, visible));
  assert.deepEqual(exported.versions.map(entry => entry.totalAmount), [5000000]);
  assert.equal(exported.cards.length, 1);
  assert.deepEqual(exported.cards[0].files, [{ name: files[0].name, size: 3 }]);
  assert.equal(exported.cards[0].decisionUrl, fields.decisionUrl);
  assert.throws(() => budget.prepareCard({ ...fields, versionId: 1, name: '概算', decisionUrl: 'javascript:alert(1)' }, versions), /URL/);
  assert.throws(() => budget.prepareCard({ ...fields, versionId: 1, name: '概算', files: [{ name: '大きい.txt', size: 131073, data: 'AA==' }] }, versions), /ファイル/);
});

test('failed browser persistence rolls back a budget edit', () => {
  const state = { versions: [{ id: 1, p: 1 }], budgetCards: [{
    id: 'a', versionId: 1, projectId: 1, name: '見積', fiscalYear: 2026, amount: 4800000
  }] };
  const messages = [];
  const store = budget.createStore({
    state: () => state, canView: visible, canManage: visible,
    checkpoint() {}, notify: () => false, toast: message => messages.push(message)
  });
  assert.equal(store.saveCard('live', { ...state.budgetCards[0], amount: 4900000 }, 'a'), false);
  assert.equal(state.budgetCards[0].amount, 4800000);
  assert.match(messages.at(-1), /保存/);
});

test('visible export excludes material and totals from versions outside its selection', () => {
  const versions = [{ id: 1, p: 1, name: '親' }, { id: 2, p: 1, parentVersionId: 1, name: '子' }];
  const cards = [
    { id: 'parent', versionId: 1, projectId: 1, amount: 0 },
    { id: 'filtered', versionId: 2, projectId: 1, amount: 120, decisionUrl: 'https://example.invalid/filtered' }
  ];
  const exported = roundTrip(budget.exportBudget({ versions, budgetCards: cards }, [1], visible));
  assert.equal(exported.versions[0].totalAmount, 0);
  assert.deepEqual(exported.cards.map(card => card.id), ['parent']);
});
