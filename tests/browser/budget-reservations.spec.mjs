import { expect, test } from '@playwright/test';

const key = 'new-gantt-municipal-complete-v1';

test('the hub migrates the previous budget once and leaves task and activity data in place', async ({ page }) => {
  await page.goto('/');
  const initial = await page.evaluate(storageKey => {
    const state = JSON.parse(localStorage.getItem(storageKey));
    delete state.budgetSchemaVersion;
    delete state.reservationBudget;
    state.budgetCards = [{ id: 'old-budget' }];
    state.payments = [{ issueId: 1100 }];
    state.rows.find(row => row.id === 1100).subject = '移行前の利用者編集';
    localStorage.setItem(storageKey, JSON.stringify(state));
    return { ids: state.rows.map(row => row.id), entries: state.entries, journals: state.journals };
  }, key);
  await page.reload();
  const read = () => page.evaluate(storageKey => JSON.parse(localStorage.getItem(storageKey)), key);
  const state = await read();
  expect(state.budgetSchemaVersion).toBe(2);
  expect(state.budgetCards ?? []).toEqual([]);
  expect(state.payments).toBeUndefined();
  expect(state.rows.map(row => row.id)).toEqual(initial.ids);
  expect(state.entries).toEqual(initial.entries);
  expect(state.journals).toEqual(initial.journals);
  expect(state.rows.find(row => row.id === 1100).subject).toBe('移行前の利用者編集');
  await page.evaluate(() => MockHub.reservationBudget.put('lines', { id: 'L-141', adj: 12345 }));
  await page.reload();
  expect((await read()).reservationBudget.lines.find(row => row.id === 'L-141').adj).toBe(12345);
  const balance = await page.evaluate(() => MockHub.reservationBudget.report().cards.find(row => row.id === 'B-202').totals);
  expect(balance.frameLeft).toBe(0);
  expect(balance.budgetLeft).toBe(-150000);
});

test('fresh sample confirms the closing months and separates future months from the November task', async ({ page }) => {
  await page.goto('/');
  const evidence = await page.evaluate(() => {
    const model = MockHub.reservationBudget;
    const report = model.report();
    const linked = report.executions.filter(row => row.taskId === 822);
    return {
      closed: model.obicActual('B-104'),
      november: linked.map(row => row.pm),
      december: report.executions.find(row => row.id === 'E-021:2027-12').taskId,
      reserve: report.items.find(row => row.id === 'I-014').totals.frameLeft,
    };
  });
  expect(evidence.closed).toBe(11410000);
  expect(evidence.november).toEqual(Array(4).fill('2027-11'));
  expect(evidence.december).toBeNull();
  expect(evidence.reserve).toBe(-1000000);
});
