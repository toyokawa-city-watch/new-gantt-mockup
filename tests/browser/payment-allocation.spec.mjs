import { expect, test } from '@playwright/test';

test('saves a split as one transaction and traces corrections, refunds and cancellation', async ({ page }) => {
  test.setTimeout(120_000);
  page.setDefaultTimeout(12_000);
  await page.goto('/');
  const data = await page.evaluate(() => {
    const hub = window.MockHub;
    const version = hub.addVersion({ p: 1, name: '架空の分割支払' });
    const make = (name, amount) => hub.budgets.saveCard('live', { versionId: version.id, fiscalYear: 2027, name, amount });
    const a = make('A', 8000000);
    const b = make('B', 4000000);
    const issue = hub.payments.create(a.id, version.id, { who: hub.who(), due: '2027-12-01' });
    return { a: a.id, b: b.id, issue: issue.id };
  });
  const open = async () => {
    await page.evaluate(id => window.MockHub.openIssue(id), data.issue);
    await page.getByRole('button', { name: '関連タスク', exact: true }).click();
  };
  const panel = page.getByRole('region', { name: '支払', exact: true });
  const dialog = page.locator('#mgDialog');
  const edit = () => panel.getByRole('button', { name: '支払配分を編集' }).click();
  const save = () => dialog.getByRole('button', { name: '配分をまとめて保存' }).click();
  const totals = panel.locator('[data-allocation-totals]');
  const stage = index => dialog.locator('[data-allocation-stage]').nth(index);
  await open();
  await edit();
  for (const [index, name, a, b, month, due] of [
    [0, '着手', 2000000, 1000000, '2027-11', '2027-12-01'],
    [1, '中間', 2000000, 1000000, '2027-12', '2028-01-01'],
    [2, '残金', 4000000, 2000000, '2028-01', '2028-02-01']
  ]) {
    if (index) await dialog.getByRole('button', { name: '支払回を追加' }).click();
    const item = stage(index);
    await item.getByLabel('名称').fill(name);
    await item.getByLabel('支払総額（円）').fill(String(a + b));
    await item.getByLabel('役務月').fill(month);
    await item.getByLabel('支払予定日').fill(due);
    await item.getByRole('button', { name: '明細を追加' }).click();
    const selectors = item.getByRole('combobox', { name: '予算カード' });
    const amounts = item.getByLabel('配分（円）');
    await selectors.nth(0).selectOption(data.a);
    await selectors.nth(1).selectOption(data.b);
    await amounts.nth(0).fill(String(a));
    await amounts.nth(1).fill(String(b));
  }
  await save();
  await expect(totals).toContainText('残見込み 12,000,000円');
  await edit();
  await stage(0).getByLabel('配分（円）').nth(0).fill('1800000');
  await stage(0).getByLabel('配分（円）').nth(1).fill('-1');
  await save();
  await expect(dialog.locator('#mgDialogError')).toContainText('金額');
  await page.reload();
  await open();
  const first = panel.locator(':scope > section').filter({ has: page.getByRole('heading', { name: '着手', exact: true }) });
  await expect(first).toContainText('A　配分 2,000,000円');
  await expect(first).toContainText('B　配分 1,000,000円');
  await first.getByRole('button', { name: '確定', exact: true }).click();
  await dialog.getByLabel('検収日').fill('2027-11-28');
  await dialog.getByRole('button', { name: '確定を保存' }).click();
  await expect(totals).toContainText('実績 3,000,000円 ／ 残見込み 9,000,000円 ／ 着地 12,000,000円');
  await panel.locator('[data-allocation-month]').fill('2027-11');
  await expect(totals).toContainText('実績 3,000,000円');
  await panel.getByRole('combobox', { name: '集計基準' }).selectOption('payment');
  await expect(totals).toContainText('実績 0円');
  await first.getByRole('button', { name: '訂正', exact: true }).click();
  await dialog.getByLabel('A（円）').fill('1900000');
  await dialog.getByLabel('理由').fill('架空の請求額訂正');
  await dialog.getByRole('button', { name: '訂正を保存' }).click();
  await expect(totals).toContainText('実績 2,900,000円');
  await first.getByRole('button', { name: '返金', exact: true }).click();
  await dialog.getByLabel('B（円）').fill('100000');
  await dialog.getByLabel('支払日').fill('2028-01-04');
  await dialog.getByLabel('理由').fill('架空の一部返金');
  await dialog.getByRole('button', { name: '返金を保存' }).click();
  await expect(totals).toContainText('実績 2,800,000円');
  await first.getByText('操作履歴', { exact: true }).click();
  const refund = first.locator('details > ol > li').last();
  await expect(refund).toBeVisible();
  await expect(refund).toContainText('架空の一部返金 （履歴 2 に対応）');
  await first.getByRole('button', { name: '取消', exact: true }).click();
  await dialog.getByLabel('理由').fill('架空の二重決裁');
  await dialog.getByRole('button', { name: '取消を保存' }).click();
  await expect(totals).toContainText('実績 0円 ／ 残見込み 12,000,000円');
  await expect(first.getByRole('button', { name: '確定', exact: true })).toBeVisible();
});
