import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const scripts = ['budget-model', 'budget-revisions'].map(name =>
  readFileSync(new URL(`../src/shell/scripts/${name}.js`, import.meta.url), 'utf8'));
const model = runInNewContext(scripts.join('\n') + '\nbudgetRevisions', { structuredClone, crypto });

test('budget revisions retain historical affiliations, sources and amounts after reload', () => {
  const state = {
    actor: '山田', projects: [{ id: 1, name: '庁舎改修' }],
    versions: [{ id: 10, p: 1, name: '改修' }, { id: 11, p: 1, name: '設計', parentVersionId: 10 }],
    rows: [{ id: 20, p: 1, v: 11, subject: '見積根拠' }, { id: 21, p: 1, v: 11 }],
    budgetCards: [{ id: 'A', versionId: 11, projectId: 1, amount: 5000000, fiscalYear: 2026 }],
    relations: [[20, 21]], blockRelations: [], histories: [{ id: 'old', versions: [{ id: 10, p: 1 }] }]
  };
  const costs = [{ projectId: 1, versionId: 11, issueId: 20, hours: 1.5, rate: { yenPerHour: 4000 }, yen: 6000 }];
  let visible = true;
  const store = model.createStore({ state: () => state, canView: () => visible, canManage: () => visible,
    canViewIssue: id => state.rows.find(row => row.id === id)?.p === 1,
    transact: (_, change) => change(),
    readCosts: source => ({ recorded: true, details: source.type === 'live' ? costs :
      state.histories.find(record => record.id === source.id)?.activityCosts ?? [] }),
    readPayment: () => null });
  const fixed = store.save({ projectId: 1, stage: 'approval', name: '承認版', reason: '見積を採用' });
  state.histories = JSON.parse(JSON.stringify(state.histories));
  state.versions[1].name = '改名後';
  state.versions[1].parentVersionId = null;
  state.rows[0].subject = '変更後';
  state.relations = [];
  state.budgetCards[0].amount = 4800000;
  costs[0].rate.yenPerHour = 5000;
  const result = store.compare(fixed.id, 'live', { versionId: 11 });
  assert.equal(result.left.rollup.version.name, '設計');
  assert.equal(result.left.rollup.version.parentVersionId, 10);
  assert.equal(result.left.rows[0].subject, '見積根拠');
  assert.equal(result.left.relations.length, 1);
  assert.equal(result.left.costs[0].rate.yenPerHour, 4000);
  assert.equal(result.delta.totalAmount, -200000);
  assert.equal(store.compare('old', fixed.id, { versionId: 10 }).left.rollup.recorded, false);
  const revised = store.save({ projectId: 1, stage: 'revision', name: '修正予算' });
  assert.notEqual(revised.id, fixed.id);
  state.rows[0].p = 2;
  const limited = store.compare(fixed.id, 'live', { versionId: 11 }).left;
  assert.equal(limited.issueNames.some(([id]) => id === '20'), false);
  assert.equal(limited.relations.length, 0);
  assert.equal(limited.costs.length, 0);
  visible = false;
  assert.equal(store.list().length, 0);
  assert.equal(store.compare(fixed.id, revised.id, { versionId: 11 }), null);
});

test('external dependencies and incoming allocations retain their names and require current access', () => {
  const state = {
    actor: '山田', projects: [{ id: 1, name: '庁舎' }, { id: 2, name: '契約' }],
    versions: [{ id: 10, p: 1 }],
    rows: [{ id: 20, p: 1, v: 10, subject: '根拠' }, { id: 30, p: 2, subject: '外部の支払' }],
    budgetCards: [{ id: 'A', versionId: 10, projectId: 1, amount: 200 }],
    blockRelations: [{ from: 30, to: 20 }],
    payments: [{ issueId: 30, projectId: 2, references: { quote: 20 },
      allocations: [{ lines: [{ cardId: 'A', projectId: 1 }] }] }]
  };
  const allowed = new Set([1, 2]);
  const store = model.createStore({ state: () => state, canView: id => allowed.has(id), canManage: id => id === 1,
    canViewIssue: id => allowed.has(state.rows.find(row => String(row.id) === String(id))?.p),
    transact: (_, change) => change(), readCosts: () => ({ recorded: false, details: [] }),
    readPayment: id => state.payments.find(payment => payment.issueId === id) });
  const fixed = store.save({ projectId: 1, name: '固定', stage: 'approval' });
  const read = () => store.compare(fixed.id, 'live', { versionId: 10 }).left;
  state.rows[1].subject = '変更後';
  assert.equal(new Map(read().issueNames).get('30'), '外部の支払');
  assert.equal(read().payments.length, 1);
  assert.equal(read().blockRelations.length, 1);
  allowed.delete(2);
  assert.equal(new Map(read().issueNames).has('30'), false);
  assert.equal(read().payments.length, 0);
  assert.equal(read().blockRelations.length, 0);
});
