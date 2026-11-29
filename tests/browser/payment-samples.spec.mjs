import { expect, test } from '@playwright/test';

test('opens both built-in payment samples by ticket URL and keeps them across reload', async ({ page }) => {
  test.setTimeout(65_000);
  const panel = page.getByRole('region', { name: '支払', exact: true });
  const related = page.getByRole('button', { name: '関連タスク', exact: true });
  await page.goto('/?issue=8801');
  await expect(page.locator('#imTitle')).toHaveValue('【サンプル】一社一括の支払');
  await related.click();
  await expect(panel).toContainText('支払サンプル：一社一括');
  await expect(panel).toContainText('未完了の前提 #8805');
  await expect(panel.getByRole('button', { name: '支払実績を確認する' })).toBeDisabled();
  await panel.getByRole('button', { name: /音響調整の検収/ }).click();
  await expect(page.locator('#imTitle')).toHaveValue('【サンプル】音響調整の検収');

  await page.goto('/?issue=8811');
  await expect(page.locator('#imTitle')).toHaveValue('【サンプル】分割支払（着手確定済み）');
  await related.click();
  await expect(panel).toContainText('支払サンプル：分割支払');
  await expect(panel.locator('[data-allocation-totals]')).toContainText('実績 3,000,000円 ／ 残見込み 9,000,000円 ／ 着地 12,000,000円');
  await page.reload();
  const ids = await page.evaluate(() => window.MockHub.state.payments
    .filter(payment => [8801, 8811].includes(payment.issueId)).map(payment => payment.issueId));
  expect(ids).toEqual([8801, 8811]);
});
