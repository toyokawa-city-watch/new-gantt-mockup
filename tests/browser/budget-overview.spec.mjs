import { expect, test } from '@playwright/test';

test('the budget views share axes, filters, precise units and fiscal columns', async ({ page }, testInfo) => {
  await page.goto('/');
  await page.getByRole('button', { name: '予算', exact: true }).click();
  const screen = page.locator('#f-budget');
  await expect(screen.getByRole('combobox', { name:'部署', exact:true })).toHaveValue('システムG');
  await screen.getByRole('combobox', { name:'集計軸', exact:true }).selectOption('items');
  await expect(screen.getByRole('row', { name: /I-014.*基幹システム更新/ })).toContainText('-100');
  await screen.getByRole('combobox', { name:'区分', exact:true }).selectOption('opex');
  await expect(screen.getByRole('row', { name: /I-014.*基幹システム更新/ })).toHaveCount(0);
  await screen.getByRole('combobox', { name:'区分', exact:true }).selectOption('');
  await screen.getByRole('button', { name: '月次予実', exact: true }).click();
  await expect(screen.getByRole('combobox', { name:'集計軸', exact:true })).toHaveValue('items');
  const headers = screen.getByRole('columnheader');
  await expect(headers.nth(1)).toHaveText('未定');
  await expect(headers.nth(2)).toHaveText('4月');
  await expect(headers.nth(8)).toHaveText('上期計');
  await expect(headers.nth(14)).toHaveText('3月');
  await expect(headers.nth(15)).toHaveText('下期計');
  await screen.getByRole('combobox', { name:'セル表示', exact:true }).selectOption('revised');
  await expect(screen.getByText('修正予算のみ表示')).toBeVisible();
  const scroll = screen.getByRole('region', { name: '予算の表' });
  const firstHeading = headers.first();
  // 1440px では未定〜年度計の全17列が横見切れなく収まる
  const fitsAt1440 = await scroll.evaluate(node => node.scrollWidth <= node.clientWidth + 1);
  expect(fitsAt1440).toBe(true);
  // 狭幅（900px）では横スクロールと先頭列固定が動作する
  await page.setViewportSize({ width: 900, height: 900 });
  const startX = (await firstHeading.boundingBox()).x;
  await scroll.evaluate(node => { node.scrollLeft = node.scrollWidth; });
  await expect.poll(() => scroll.evaluate(node => node.scrollLeft)).toBeGreaterThan(0);
  expect(Math.abs((await firstHeading.boundingBox()).x - startX)).toBeLessThan(2);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.screenshot({ path:testInfo.outputPath('月次予実.png') });
});

test('a manager creates a budget, expands B and revises only the open months', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  await page.getByRole('button', { name: '予算', exact: true }).click();
  const screen = page.locator('#f-budget');
  await screen.locator('[data-budget-create] > summary').click();
  await screen.getByRole('button', { name: '＋ 予算カード' }).click();
  const dialog = screen.getByRole('dialog');
  await dialog.getByLabel('勘定科目', { exact: true }).fill('検証用通信費');
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await screen.locator('[data-budget-create] > summary').click();
  await screen.getByRole('button', { name: '＋ 予算明細' }).click();
  await dialog.getByRole('combobox', { name:'予算カード', exact:true }).selectOption({ label: '検証用通信費' });
  await dialog.getByLabel('予算明細名').fill('新規検証回線');
  await dialog.getByRole('combobox', { name:'管理濃淡', exact:true }).selectOption('B');
  await dialog.getByLabel('補正・流用（円）', { exact: true }).fill('5000');
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  const row = screen.getByRole('row', { name: /新規検証回線/ });
  await row.getByRole('button', { name: '編集', exact: true }).click();
  await dialog.getByLabel('定例月額（円）').fill('5000');
  await dialog.getByRole('button', { name: '12か月展開' }).click();
  await dialog.getByLabel('改定開始月').fill('2027-10');
  await dialog.getByLabel('定例月額（円）').fill('6000');
  await dialog.getByRole('button', { name: '単価改定' }).click();
  await dialog.getByRole('button', { name: '閉じる', exact: true }).click();
  await expect(row.getByRole('button', { name:'編集', exact:true })).toBeFocused();
  const planned = await page.evaluate(() => MockHub.reservationBudget.report().lines.find(line => line.name === '新規検証回線').executions.map(row => row.pa));
  expect(planned).toEqual([...Array(7).fill(5000), ...Array(5).fill(6000)]);
  for (const [unit, value] of [['円','5,000'],['千円','5'],['万円','1']]) {
    await screen.getByRole('combobox', { name:'表示単位', exact:true }).selectOption(unit);
    await expect(row.getByRole('cell').nth(2)).toHaveText(value);
  }
  await page.getByRole('combobox', { name: '操作する人' }).selectOption('佐藤 花子');
  await screen.getByRole('combobox', { name:'部署', exact:true }).selectOption('');
  await expect(screen.getByRole('button', { name: '＋ 予算カード' })).toHaveCount(0);
});

test('private records contribute to department totals while the title and vendor stay private', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const state = MockHub.state;
    const project = state.projects.find(row => row.id === 1);
    project.public = false;
    project.members = ['佐藤 花子'];
    project.managers = ['佐藤 花子'];
    const budget = state.reservationBudget;
    budget.executions.find(row => row.id === 'E-001').vendor = '非公開の取引先名サンプル';
    budget.lines.find(row => row.id === 'L-141').name = '非公開の明細名サンプル';
    MockHub.notify();
  });
  await page.getByRole('button', { name:'予算', exact:true }).click();
  const screen = page.locator('#f-budget');
  await expect(screen.getByText('非公開の明細', { exact:true }).first()).toBeVisible();
  await expect(screen.getByText('非公開の明細名サンプル')).toHaveCount(0);
  const amount = await page.evaluate(() => {
    const total = MockHub.reservationBudget.report({ department:'システムG' }).total.revised;
    return { total, portal: MockHub.departmentBudget('システムG', MockHub.reservationBudget.year),
      directory: MockHub.directoryGroup('システムG').overview.budget };
  });
  expect(amount.portal).toBe(amount.total.toLocaleString('ja-JP') + '円');
  expect(amount.directory).toBe(amount.portal);
  await screen.getByRole('combobox', { name:'集計軸', exact:true }).selectOption('vendors');
  await expect(screen.getByText('非公開の取引先', { exact:true })).toBeVisible();
  await expect(screen.getByText('非公開の取引先名サンプル')).toHaveCount(0);
});
