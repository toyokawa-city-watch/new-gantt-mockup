import { expect, test } from '@playwright/test';

test('drills from forecast month and payment day into the source without losing position', async ({ page }) => {
  test.setTimeout(100_000);
  page.setDefaultTimeout(12_000);
  await page.goto('/');
  const ids = await page.evaluate(() => {
    const hub = window.MockHub;
    const version = hub.addVersion({ p: 1, name: '予算タブの検算案件' });
    const annual = hub.budgets.recurring.create({ versionId: version.id, fiscalYear: 2026,
      name: 'タブ連携の月次', account: 'タブ検算保守費', annualLimit: 1200000, amount: 100000 });
    const october = hub.budgets.recurring.read(annual.id).months[6];
    const canceled = hub.addIssue({ p: 1, v: version.id, subject: '取消済みの保守支払', d: '2026-10-30' });
    const octoberDates = { serviceMonth: '2026-10', paidOn: '2026-10-30' };
    hub.payments.linkExisting(canceled.id, { ...octoberDates, lines: [{ cardId: october.cardId, amount: 100000 }] });
    for (const kind of ['confirm', 'cancel']) {
      const stage = hub.payments.read(canceled.id).allocations[0];
      hub.payments.allocationEvent(canceled.id, stage.id, { ...octoberDates, kind, operationId: 'budget-oct-' + kind,
        inspectedOn: '2026-10-29', reason: '検算' }, JSON.stringify(stage));
    }
    hub.budgets.recurring.revise(annual.id, { startMonth: 10, amount: 120000 });
    const lines = [2000000, 1000000].map((amount, index) => {
      const card = hub.budgets.saveCard('live', { versionId: version.id, name: '検算費目' + (index + 1),
        account: 'タブ検算委託料', fiscalYear: 2026, month: 10, amount });
      return { cardId: card.id, amount };
    });
    const issue = hub.addIssue({ p: 1, v: version.id, subject: '検算 一括支払', d: '2026-11-30' });
    hub.payments.linkExisting(issue.id, { lines, serviceMonth: '2026-10', paidOn: '2026-11-30' });
    return issue.id;
  });
  const budgetTab = page.getByRole('button', { name: '予算', exact: true });
  await expect(budgetTab).toBeVisible();
  await budgetTab.click();
  const matrix = page.getByRole('region', { name: '予算カレンダー' });
  await matrix.getByRole('button', { name: 'タブ検算保守費', exact: true }).click();
  await matrix.getByRole('button', { name: '10月', exact: true }).click();
  const october = matrix.getByRole('row', { name: /タブ連携の月次 10月/ });
  await expect(october).toContainText('120,000円');
  await expect(matrix.getByRole('columnheader', { name: '日未定' })).toBeVisible();
  const grid = matrix.getByRole('region', { name: '科目と期間の表' });
  const scrollLeft = () => grid.evaluate(element => element.scrollLeft);
  await october.getByRole('button', { name: /120,000円/ }).click();
  const position = await scrollLeft();
  expect(position).toBeGreaterThan(0);
  const detail = page.getByRole('dialog', { name: '集計根拠' });
  await detail.getByRole('button', { name: '予算カードを開く' }).click();
  const gantt = page.locator('#mgDialog');
  await expect(gantt.getByLabel('直接見込額（円）')).toHaveValue('120000');
  await gantt.getByRole('button', { name: '予算カレンダーへ戻る' }).click();
  await expect(october).toContainText('120,000円');
  expect(await scrollLeft()).toBe(position);
  await october.getByRole('button', { name: /120,000円/ }).click();
  await detail.getByRole('button', { name: 'バージョン単票を開く' }).click();
  await expect(gantt.getByRole('heading', { name: /予算タブの検算案件/ })).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(october).toBeVisible();
  await matrix.getByRole('button', { name: '月別へ戻る' }).click();
  await matrix.getByLabel('指標').selectOption('planned');
  await matrix.getByRole('button', { name: '11月', exact: true }).click();
  await expect(matrix.getByRole('row', { name: /タブ検算委託料/ })).toContainText('3,000,000円');
  const category = matrix.getByRole('row', { name: /タブ検算委託料/ });
  await category.getByRole('button', { name: /3,000,000円/ }).click();
  const payments = detail.getByRole('button', { name: /支払チケットを開く/ });
  await payments.first().click();
  await expect(page.locator('#imTitle')).toHaveValue('検算 一括支払');
  await page.locator('#imCloseFoot').click();
  await expect(matrix.getByRole('row', { name: /タブ検算委託料/ })).toContainText('3,000,000円');
  await matrix.getByLabel('指標').selectOption('actual');
  await expect(matrix.getByRole('row', { name: /タブ検算委託料/ })).toHaveCount(0);
  await page.evaluate(issue => {
    const hub = window.MockHub;
    const stage = hub.payments.read(issue).allocations[0];
    hub.payments.allocationEvent(issue, stage.id, { kind: 'confirm', operationId: 'calendar-confirm',
      paidOn: '2026-11-30', inspectedOn: '2026-11-29', serviceMonth: '2026-10' }, JSON.stringify(stage));
  }, ids);
  await expect(matrix.getByRole('row', { name: /タブ検算委託料/ })).toContainText('3,000,000円');
  await page.locator('#actor').selectOption('田中 直樹');
  await expect(matrix.getByText('タブ検算委託料', { exact: true })).toHaveCount(0);
  await expect(matrix.getByText('3,000,000円', { exact: true })).toHaveCount(0);
});

test('keeps headings fixed while scrolling the tablet grid and shows an empty fiscal year', async ({ page }) => {
  test.setTimeout(90_000);
  page.setDefaultTimeout(12_000);
  await page.setViewportSize({ width: 820, height: 1040 });
  await page.goto('/');
  await page.getByRole('button', { name: '予算', exact: true }).click();
  const matrix = page.getByRole('region', { name: '予算カレンダー' });
  const grid = matrix.getByRole('region', { name: '科目と期間の表' });
  await matrix.getByRole('button', { name: '11月', exact: true }).click();
  const position = await grid.evaluate(element => {
    const column = element.querySelector('thead th:first-child');
    const before = column.getBoundingClientRect();
    element.scrollLeft = 440;
    const after = column.getBoundingClientRect();
    return { left: after.left - before.left, top: after.top - before.top, moved: element.scrollLeft };
  });
  expect(position.moved).toBeGreaterThan(350);
  expect(Math.abs(position.left)).toBeLessThanOrEqual(1);
  expect(Math.abs(position.top)).toBeLessThanOrEqual(1);
  const year = matrix.getByLabel('年度');
  await year.fill('2099');
  await year.press('Tab');
  await expect(matrix.getByText('この期間に計上された明細はありません。')).toBeVisible();
  await matrix.getByRole('button', { name: '今日' }).click();
  await expect(year).toHaveValue('2026');
});
