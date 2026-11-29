import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const scripts = ['payment-allocation', 'budget-calendar'].map(name =>
  readFileSync(new URL(`../src/shell/scripts/${name}.js`, import.meta.url), 'utf8'));
const calendar = runInNewContext(scripts.join('\n') + '\nbudgetCalendar', { structuredClone });
const build = (input, options) => calendar.matrix(input, { year: 2026, metric: 'forecast', ...options });
const cell = (matrix, key) => matrix.total.get(key);
const data = () => {
  const cards = [
    { id: 'a', projectId: 1, versionId: 1, name: '第一案件', account: '委託料', fiscalYear: 2026, month: 10, amount: 2000000 },
    { id: 'b', projectId: 2, versionId: 2, name: '第二案件', account: '委託料', fiscalYear: 2026, month: 10, amount: 1000000 },
    { id: 'unknown', projectId: 1, versionId: 1, name: '金額未定', fiscalYear: 2026, month: null, amount: null },
    { id: 'zero', projectId: 1, versionId: 1, name: '計上0円', fiscalYear: 2026, month: null, amount: 0 },
  ];
  const stage = { id: 's', name: '一括', amount: 3000000, serviceMonth: '2026-10', paidOn: '2026-11-30', unallocated: 0,
    lines: cards.slice(0, 2).map(card => ({ cardId: card.id, projectId: card.projectId, amount: card.amount })), events: [] };
  const payment = { issueId: 30, projectId: 1, cardId: 'a', allocations: [stage] };
  return { cards, projects: [{ id: 1, name: '案件1' }, { id: 2, name: '案件2' }],
    versions: [{ id: 1, p: 1, name: '第一年度' }, { id: 2, p: 2, name: '第二年度' }],
    payments: [payment], issues: [{ id: 30, p: 1, subject: '一括支払' }], annualLimits: [] };
};

test('separates service forecast, planned cash and confirmed transactions', () => {
  const input = data();
  const planned = options => build(input, { metric: 'planned', ...options });
  const actual = options => build(input, { metric: 'actual', ...options });
  assert.equal(cell(build(input), '2026-10').amount, 3000000n);
  assert.equal(cell(build(input, { month: 10 }), 'undated').amount, 3000000n);
  const unknown = cell(build(input), 'undated');
  assert.equal(unknown.amount, 0n);
  assert.equal(unknown.hasUnknown, true);
  assert.equal(cell(planned({ month: 11 }), '2026-11-30').amount, 3000000n);
  assert.equal(cell(actual(), '2026-11'), undefined);
  const stage = input.payments[0].allocations[0];
  stage.events.push({ kind: 'confirm', amounts: [2000000, 1000000], paidOn: '2026-11-30', serviceMonth: '2026-10' });
  stage.events.push({ kind: 'refund', amounts: [200000, 0], paidOn: '2026-12-01', serviceMonth: '2026-10' });
  assert.equal(cell(actual(), '2026-11').amount, 3000000n);
  assert.equal(cell(actual(), '2026-12').amount, -200000n);
  assert.equal(cell(planned(), '2026-11').amount, 3000000n);
  assert.equal(cell(actual({ projectId: 2 }), '2026-11').amount, 1000000n);
  stage.events.push({ kind: 'cancel' });
  assert.equal(cell(actual(), '2026-11'), undefined);
  assert.equal(cell(actual(), '2026-12'), undefined);
});

test('honors fiscal boundaries, visible dependencies and unassigned amounts', () => {
  const input = data();
  input.payments[0].allocations[0].paidOn = '2027-03-31';
  input.payments[0].allocations[0].unallocated = 40000;
  input.payments[0].allocations[0].amount += 40000;
  input.payments[1] = { issueId: 31, projectId: 1, cardId: 'a', amount: 600000, actual: null };
  input.issues.push({ id: 31, p: 1, subject: '翌年度支払', d: '2027-04-01' });
  assert.equal(cell(build(input, { metric: 'planned' }), '2027-03').amount, 3040000n);
  assert.equal(cell(build(input, { metric: 'planned', year: 2027, month: 4 }), '2027-04-01').amount, 600000n);
  assert.equal(cell(build(input, { metric: 'planned' }), '2027-04'), undefined);
  input.projects.pop();
  input.cards.splice(1, 1);
  const visible = build(input, { metric: 'planned' });
  assert.equal(cell(visible, '2027-03'), undefined);
  assert.equal(visible.groups.length, 0);
});

test('keeps unknown-only, recorded zero and an empty period distinct', () => {
  const input = data();
  input.cards = input.cards.filter(card => card.id === 'unknown');
  const result = build(input);
  assert.equal(cell(result, 'undated').amount, null);
  assert.equal(cell(result, 'undated').hasUnknown, true);
  assert.equal(cell(result, '2026-04'), undefined);
  assert.equal(calendar.periods(2027, 2).at(-2).key, '2028-02-29');
  assert.equal(calendar.periods(9999, 2).at(-2).key, '10000-02-29');
});
