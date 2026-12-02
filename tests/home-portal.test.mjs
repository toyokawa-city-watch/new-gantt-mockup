import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = name => readFileSync(new URL('../src/shell/scripts/' + name + '.js', import.meta.url), 'utf8');
const { portalTaskMetrics, portalOwnTasks, portalVisibleActivity, portalActivity, portalDepartmentBudget, portalPaymentTotals } = runInNewContext(
  ['activity-model', 'payment-allocation', 'home-portal-model'].map(source).join('\n') +
    '\n;({ portalTaskMetrics, portalOwnTasks, portalVisibleActivity, portalActivity, portalDepartmentBudget, portalPaymentTotals })',
);

const today = '2026-11-17';
const period = { start: '2026-11-16', end: '2026-11-22' };
const json = value => JSON.parse(JSON.stringify(value));

test('portal tracks returned and pending inspections from task state and limits activity to the week', () => {
  const tasks = [
    { id: 1, who: 'A', requester: 'B', d: '2026-11-14', status: '差し戻し' },
    { id: 2, who: 'B', requester: 'A', d: '2026-11-20', status: '承認待ち' },
    { id: 3, who: 'A', requester: 'A', d: '2026-11-17', status: '進行中' },
    { id: 4, who: 'A', requester: 'B', d: '2026-11-20', status: '完了' },
  ];
  const view = () => portalOwnTasks(tasks, 'A', today, period);
  assert.deepEqual(json(view().counts), { late: 1, week: 1, returned: 1, inspection: 1 });
  assert.deepEqual(json(view().inspection.map(row => row.id)), [2]);
  tasks[0].status = '承認待ち';
  assert.equal(view().counts.returned, 0);
  assert.deepEqual(json(portalTaskMetrics(tasks, today)), { unfinished: 3, late: 1, waiting: 2 });
  const entries = [
    { kind: 'act', date: '2026-11-16', duration: 0.25, id: null },
    { kind: 'act', date: today, s: 540, e: 600, id: 1 },
    { kind: 'act', date: '2026-11-23', duration: 2, id: null },
    { kind: 'plan', date: today, duration: 5, id: null },
  ];
  assert.deepEqual(json(portalActivity(entries, period)), { total: 1.25, routine: 0.25 });
  const project = id => id === 1;
  const issue = id => id === 1;
  assert.equal(portalVisibleActivity({ p: 2, id: 1 }, project, issue), false);
  assert.equal(portalVisibleActivity({ p: 1, id: 2 }, project, issue), false);
  assert.equal(portalVisibleActivity({ p: 2, id: null, scopeType: 'group' }, project, issue), true);
});

test('department amount includes private projects while execution follows each linked task payment', () => {
  const state = {
    projects: [{ id: 1, dept: 'A' }, { id: 2, dept: 'A', public: false }, { id: 3, dept: 'B' }],
    versions: [{ id: 11, p: 1 }, { id: 21, p: 2 }, { id: 31, p: 3 }],
    budgetCards: [
      { id: 1, projectId: 1, versionId: 11, fiscalYear: 2026, amount: 800000 },
      { id: 2, projectId: 2, versionId: 21, fiscalYear: 2026, amount: 200000 },
      { id: 3, projectId: 3, versionId: 31, fiscalYear: 2026, amount: 500000 },
      { id: 4, projectId: 1, versionId: 11, fiscalYear: 2025, amount: 100000 },
    ],
  };
  assert.equal(portalDepartmentBudget(state, 'A', 2026), '1,000,000円');
  assert.deepEqual(json(portalPaymentTotals([
    { issueId: 12, amount: 15000, actual: { amount: 18000 } },
    { issueId: 13, amount: 18000 },
    { issueId: 14, amount: 99000 },
  ], new Set([12, 13]))), { actual: '18,000円', forecast: '36,000円' });
  const stages = [
    { amount: 100, lines: [{ amount: 90 }], unallocated: 10, events: [{ kind: 'confirm', amounts: [90] }, { kind: 'refund', amounts: [20] }] },
    { amount: 200, lines: [{ amount: 200 }], unallocated: 0, events: [{ kind: 'confirm', amounts: [200] }, { kind: 'cancel' }] },
  ];
  assert.deepEqual(json(portalPaymentTotals([{ issueId: 12, allocations: stages }], new Set([12]))),
    { actual: '80円', forecast: '280円' });
});
