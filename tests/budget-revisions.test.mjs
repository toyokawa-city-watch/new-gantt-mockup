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
  visible = false;
  assert.equal(store.list().length, 0);
  assert.equal(store.compare(fixed.id, revised.id, { versionId: 11 }), null);
});
