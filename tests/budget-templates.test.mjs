import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const scripts = ['budget-model', 'blocking-relations', 'budget-templates'].map(name =>
  readFileSync(new URL(`../src/shell/scripts/${name}.js`, import.meta.url), 'utf8'));
const model = runInNewContext(scripts.join('\n') + '\nbudgetTemplates', { structuredClone, crypto, URL, atob });
const fixture = () => ({
  actor: '山田', today: '2026-04-01', people: [{ name: '山田' }],
  projects: [{ id: 1, name: '庁舎' }, { id: 2, name: '翌年度' }],
  versions: [{ id: 10, p: 1, name: '調達' }],
  rows: [
    { id: 20, p: 1, v: 10, subject: '親', s: '2026-04-01', done: 100, status: '完了', desc: '旧決裁' },
    { id: 21, p: 1, v: 10, parent: 20, subject: '子', d: '2026-04-03' },
    { id: 22, p: 1, v: null, subject: '範囲外' },
    { id: 23, p: 2, v: null, subject: '次年度の前提' }
  ],
  relations: [[20, 21]], blockRelations: [{ from: 22, to: 20, type: 'blocks' }],
  budgetCards: [{ id: 'A', versionId: 10, projectId: 1, name: '概算', account: '工事',
    fiscalYear: 2026, amount: 500, decisionUrl: 'https://example.invalid/old', files: [{ name: '案件証憑' }] }]
});

test('template copy shifts dates, remaps references and drops historical values', () => {
  const state = fixture();
  const store = model.createStore({ state: () => state, canView: () => true, canManage: () => true,
    transact: (_, change) => change(), rates: () => [{ from: '2026-01-01', through: '', yenPerHour: 4000 }],
    nextIssueId: () => 9001 });
  const saved = store.save({ projectId: 1, kind: 'version', targetId: 10, name: '調達雛形', cardIds: ['A'] });
  const template = store.read(saved.id);
  assert.equal(template.rows.length, 2);
  assert.equal(template.external[0].issueId, 22);
  assert.equal(template.defaults.rate, 4000);
  state.rows[0].subject = '元案件は改名';
  const input = { projectId: 2, baseDate: '2027-04-01', fiscalYear: 2027, assignee: '山田', rate: '4200',
    connections: { [template.external[0].key]: 23 } };
  assert.throws(() => store.apply(saved.id, { ...input, connections: { [template.external[0].key]: 999 } }), /接続/);
  assert.equal(state.rows.length, 4);
  const result = store.apply(saved.id, input);
  const [parent, child] = state.rows.filter(row => result.issueIds.includes(row.id));
  assert.equal(parent.subject, '親');
  assert.equal(parent.status, '新規');
  assert.equal(parent.done, 0);
  assert.equal(parent.desc, '');
  assert.equal(parent.s, '2027-04-01');
  assert.equal(child.d, '2027-04-03');
  assert.equal(child.parent, parent.id);
  assert.equal(state.relations.some(([from, to]) => from === parent.id && to === child.id), true);
  assert.equal(state.blockRelations.some(edge => edge.from === 23 && edge.to === parent.id), true);
  const card = state.budgetCards.find(row => row.id !== 'A');
  assert.equal(card.versionId, parent.v);
  assert.equal(card.amount, 500);
  assert.equal(card.fiscalYear, 2027);
  assert.equal(card.decisionUrl, '');
  assert.equal(card.files.length, 0);
  assert.equal(state.rows[0].subject, '元案件は改名');
});

test('a copied source that moved to a hidden project cannot be read or applied', () => {
  const state = fixture();
  const store = model.createStore({ state: () => state, canView: id => id < 3, canManage: id => id < 3,
    transact: (_, change) => change(), rates: () => [], nextIssueId: () => 9001 });
  const saved = store.save({ projectId: 1, kind: 'tree', targetId: 20, name: '雛形' });
  assert.equal(store.list().length, 1);
  state.rows[0].p = 3;
  assert.equal(store.list().length, 0);
  assert.equal(store.read(saved.id), null);
  assert.throws(() => store.apply(saved.id, { projectId: 2 }), /権限/);
});

test('a single ticket can be connected to a selected parent in the destination project', () => {
  const state = fixture();
  const store = model.createStore({ state: () => state, canView: () => true, canManage: () => true,
    transact: (_, change) => change(), rates: () => [], nextIssueId: () => 9001 });
  const saved = store.save({ projectId: 1, kind: 'issue', targetId: 21, name: '子の雛形' });
  const options = { projectId: 2, baseDate: '2027-04-01', fiscalYear: 2027, assignee: '山田', rate: '' };
  assert.throws(() => store.apply(saved.id, { ...options, connections: { 20: 22 } }), /親チケット/);
  store.apply(saved.id, { ...options, connections: { 20: 23 } });
  assert.equal(state.rows.at(-1).parent, 23);
});
