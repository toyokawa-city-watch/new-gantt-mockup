import { expectSquareTextField } from './text-field-assertions.mjs';
import { expect, test } from '@playwright/test';

test('予実概観の金額列と明細行は幅に左右されず、長い根拠を開ける', async ({ page, browserName }) => {
  test.setTimeout(browserName === 'webkit' ? 150_000 : 75_000);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.getByRole('button', { name: '予算', exact: true }).click();
  const screen = page.locator('#f-budget');
  const table = screen.getByRole('table', { name: '予実概観' });
  const first = table.getByRole('row', { name: /基幹SW開発（1期・2期）/ });
  const second = table.getByRole('row', { name: /基幹サーバ機器一式/ });
  const widths = ['当初予算', '修正予算'].map(name => table.getByRole('columnheader', { name, exact: true }));
  const dimensions = async () => [
    ...await Promise.all(widths.map(async column => (await column.boundingBox()).width)),
    (await first.boundingBox()).height, (await second.boundingBox()).height,
  ];
  const before = await dimensions();
  const totals = await table.locator('tfoot').innerText();
  const amounts = await first.getByRole('cell').allTextContents();
  expect(amounts).toContain('2,000');
  await page.setViewportSize({ width: 1920, height: 900 });
  const after = await dimensions();
  expect(after.map((value, index) => Math.abs(value - before[index]))).toEqual([
    expect.closeTo(0, 0), expect.closeTo(0, 0), expect.closeTo(0, 0), expect.closeTo(0, 0),
  ]);
  expect(await table.locator('tfoot').innerText()).toBe(totals);
  expect(await first.getByRole('cell').allTextContents()).toEqual(amounts);
  await expect(table.getByRole('columnheader').first()).toContainText('万円');

  const name = '長い日本語の予算明細名を確認する通信設備更改作業'.repeat(4);
  const basis = '伝送設備と監視設備の保守に係る積算根拠を確認する'.repeat(6);
  await page.evaluate(({ name, basis }) => {
    const line = MockHub.state.reservationBudget.lines.find(item => item.id === 'L-141');
    Object.assign(line, { name, basis });
    MockHub.notify();
  }, { name, basis });
  await page.setViewportSize({ width: 1440, height: 900 });
  const detailTrigger = table.getByRole('button', { name, exact: true });
  await expect(detailTrigger).toBeVisible();
  const longRow = table.getByRole('row', { name: new RegExp(name) });
  expect(Math.abs((await longRow.boundingBox()).height - before[2])).toBeLessThan(1);
  await detailTrigger.focus();
  await page.keyboard.press('Enter');
  const dialog = screen.getByRole('dialog', { name, exact: true });
  await expect(dialog).toContainText(basis);
  await page.keyboard.press('Escape');
  await expect(detailTrigger).toBeFocused();
  expect(await table.locator('tfoot').innerText()).toBe(totals);

  const scroller = screen.getByRole('region', { name: '予算の表' });
  for (const width of [390, 820]) {
    await page.setViewportSize({ width, height: 900 });
    await scroller.evaluate(node => { node.scrollLeft = 0; });
    const x = (await longRow.getByRole('rowheader').boundingBox()).x;
    await scroller.evaluate(node => { node.scrollLeft = node.scrollWidth; });
    expect(await scroller.evaluate(node => node.scrollLeft)).toBeGreaterThan(0);
    expect(Math.abs((await longRow.getByRole('rowheader').boundingBox()).x - x)).toBeLessThan(1);
  }
  const largeTotal = await page.evaluate(() => {
    const line = MockHub.state.reservationBudget.lines.find(item => item.id === 'L-141');
    line.bud[3] = 8_000_000_000_000_000;
    MockHub.notify();
    return line.bud.reduce((sum, amount) => sum + amount, line.undecBud).toLocaleString('ja-JP');
  });
  await screen.getByRole('group', { name: '金額単位' }).getByRole('button', { name: '円', exact: true }).click();
  const amountCell = longRow.getByRole('cell', { name: largeTotal, exact: true }).first();
  await expect(amountCell).toBeVisible();
  expect(await amountCell.evaluate(node => node.scrollWidth - node.clientWidth)).toBeLessThanOrEqual(0);
});

test('狭幅で予算のタブと表が個別に横送りでき、追加と絞り込みに到達できる', async ({ page, browserName }) => {
  test.setTimeout(browserName === 'webkit' ? 180_000 : 90_000);
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/');
  await page.getByRole('button', { name: '予算', exact: true }).click();
  const screen = page.locator('#f-budget');
  const tabs = screen.getByRole('navigation', { name: '予算のビュー' });
  const tableScroll = screen.getByRole('region', { name: '予算の表' });
  const tools = screen.locator('.budget-calendar-tools');
  const header = page.locator('#app-header');
  const documentWidth = () => page.evaluate(() => document.documentElement.scrollWidth);
  const add = screen.locator('[data-budget-create] > summary');
  expect(await documentWidth()).toBeLessThanOrEqual(390);
  const addBox = await add.boundingBox();
  expect(addBox.x + addBox.width).toBeLessThanOrEqual(390);
  await add.click();
  await expect(screen.getByRole('button', { name: '＋ 予算カード' })).toBeVisible();
  await add.click();

  const tabButtons = tabs.getByRole('button');
  await expect(tabButtons).toHaveCount(5);
  for (let i = 0; i < 5; i++) {
    const selected = tabButtons.nth(i);
    await selected.click();
    await expect(selected).toHaveAttribute('aria-pressed', 'true');
    expect(await documentWidth()).toBeLessThanOrEqual(390);
    if (i > 1) continue;
    const heading = tableScroll.getByRole('columnheader').first();
    await tableScroll.evaluate(node => { node.scrollLeft = 0; });
    const x = (await heading.boundingBox()).x;
    const headerBox = await header.boundingBox();
    const toolsBox = await tools.boundingBox();
    await tableScroll.evaluate(node => { node.scrollLeft = node.scrollWidth; });
    expect(await tableScroll.evaluate(node => node.scrollLeft)).toBeGreaterThan(0);
    expect(Math.abs((await heading.boundingBox()).x - x)).toBeLessThan(1);
    expect(await header.boundingBox()).toEqual(headerBox);
    expect(await tools.boundingBox()).toEqual(toolsBox);
  }

  for (const width of [390, 820, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await tabButtons.first().click();
    const unit = screen.getByRole('group', { name: '金額単位' });
    const yen = unit.getByRole('button', { name: '円', exact: true });
    await unit.getByRole('button', { name: '万円', exact: true }).click();
    await yen.click();
    await expect(yen).toHaveAttribute('aria-pressed', 'true');
  }
  await page.locator('#actor').selectOption('佐藤 花子');
  await screen.getByRole('combobox', { name: '部署', exact: true }).selectOption('');
  await expect(add).toBeHidden();
});

test('予算の部署切替と行見出しの固定を代表幅で確認できる', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  await page.getByRole('button', { name: '予算', exact: true }).click();
  const screen = page.locator('#f-budget');
  const department = screen.getByRole('combobox', { name: '部署', exact: true });
  for (const width of [820, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await department.selectOption('');
    await screen.getByRole('button', { name: '月次予実', exact: true }).click();
    await expect(screen.getByRole('table', { name: '月次予実' })).toBeVisible();
    await department.selectOption('システムG');
    await expect(department).toHaveValue('システムG');
    await screen.getByRole('button', { name: '予実概観', exact: true }).click();
    await expect(screen.getByRole('table', { name: '予実概観' })).toBeVisible();
  }
  await page.setViewportSize({ width: 390, height: 900 });
  const scroller = screen.getByRole('region', { name: '予算の表' });
  for (const view of ['予実概観', '月次予実']) {
    await screen.getByRole('button', { name: view, exact: true }).click();
    const rowHeading = scroller.locator('tbody [scope="row"]').first();
    await expect(rowHeading).not.toBeEmpty();
    await scroller.evaluate(node => { node.scrollLeft = 0; });
    const x = (await rowHeading.boundingBox()).x;
    await scroller.evaluate(node => { node.scrollLeft = node.scrollWidth; });
    expect(await scroller.evaluate(node => node.scrollLeft)).toBeGreaterThan(0);
    expect(Math.abs((await rowHeading.boundingBox()).x - x)).toBeLessThan(1);
  }
});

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
  await expectSquareTextField(dialog.getByLabel('予算明細名'));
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

test('件名と明細の親見出しを一度だけ表示して子行を識別できる', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/');
  await page.getByRole('button', { name: '予算', exact: true }).click();
  const budget = page.locator('#f-budget');
  await budget.getByRole('button', { name: '件名別', exact: true }).click();
  const table = budget.locator('[data-budget-table]');
  for (const view of ['予実概観', '月次予実']) {
    await budget.getByRole('button', { name: view, exact: true }).click();
    await expect(table.getByRole('rowheader', { name: /I-014 基幹システム更新/ })).toHaveCount(1);
    for (const title of [/基幹SW開発/, /基幹サーバ機器/, /電源・ラック設備工事/]) {
      const row = table.getByRole('row').filter({ has: page.getByRole('rowheader', { name: title }) });
      await expect(row).toHaveCount(1);
      await expect(row).not.toContainText('I-014');
    }
  }
  await budget.getByRole('button', { name: '科目別', exact: true }).click();
  await budget.getByRole('button', { name: '執行一覧', exact: true }).click();
  const card = table.getByRole('button', { name: /^B-101 / });
  await expect(table.getByRole('button', { name: 'B-104 通信費', exact: true })).toHaveCount(1);
  await expect(table.getByRole('rowheader', { name: /^L-141 / })).toHaveCount(1);
  const execution = table.locator('[data-exec-id="E-001"]');
  await expect(execution).not.toContainText('L-141');
  const rowHeader = execution.getByRole('rowheader');
  await expect(rowHeader).toHaveText(/第1期開発検収/);
  const headers = await rowHeader.getAttribute('headers');
  expect(headers.split(' ')).toHaveLength(2);
  await expect(table.locator('[id]').filter({ hasText: 'L-141' }).first()).toBeVisible();
  const forecast = table.locator('[data-exec-id="E-002"]');
  const date = forecast.getByLabel('予定年月', { exact: true });
  await expect(date).toHaveAccessibleDescription(/B-101.*L-141/);
  await expect(forecast.getByLabel('予定額（万円・税抜）')).toHaveValue('1400');
  await expect(table.locator('tfoot')).toContainText((await table.locator('[data-exec-id]').count()) + '件');

  const scroll = budget.locator('.budget-calendar-scroll');
  const left = (await rowHeader.boundingBox()).x;
  await scroll.evaluate(element => { element.scrollLeft = 640; });
  expect((await rowHeader.boundingBox()).x).toBeCloseTo(left, 0);
  await card.press('Enter');
  await expect(page.locator('#mgDialog')).toHaveAccessibleName(/予算カード単票/);
});
