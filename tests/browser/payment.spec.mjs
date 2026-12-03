import { openUnitBudgetTools } from './budget-tools.mjs';
import { expect, test } from '@playwright/test';

test('creates a single payment directly from its card without an allocation form', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  const version = await page.evaluate(() => {
    const hub = window.MockHub;
    const version = hub.addVersion({ p: 1, name: '一社一括の例' });
    hub.budgets.saveCard('live', { versionId: version.id, name: '一社一括', amount: 3000000, fiscalYear: 2027 });
    return version.id;
  });
  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  await openUnitBudgetTools(page, version);
  const dialog = page.locator('#mgDialog');
  await dialog.getByLabel('対象ユニット').selectOption(String(version));
  await dialog.getByRole('button', { name: '一社一括', exact: true }).click();
  await dialog.getByRole('button', { name: '支払タスクを作成' }).click();
  await dialog.getByLabel('期日').fill('2027-11-30');
  await dialog.getByRole('button', { name: '作成', exact: true }).click();
  const panel = page.getByRole('region', { name: '支払', exact: true });
  await expect(panel).toContainText('一社一括 ／ 3,000,000円');
  await expect(dialog).toBeHidden();
  const payment = await page.evaluate(versionId => {
    const hub = window.MockHub;
    return hub.payments.read(hub.state.payments.find(item => item.versionId === versionId).issueId);
  }, version);
  expect(payment.allocations).toBeUndefined();
  expect(payment.references).toEqual({});
});

test('creates a single payment and confirms it only after cross-version inspection', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  const ids = await page.evaluate(() => {
    const hub = window.MockHub;
    const version = hub.addVersion({ p: 1, name: '架空外注' });
    const other = hub.addVersion({ p: 1, name: '別の検収ユニット' });
    const inspection = hub.addIssue({ p: 1, v: other.id, subject: '外注の検収' });
    hub.budgets.saveCard('live', {
      versionId: version.id, name: '一社外注', amount: 3000000, fiscalYear: 2027,
      decisionUrl: 'https://example.com/decision'
    });
    return { version: version.id, other: other.id, inspection: inspection.id };
  });
  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  await openUnitBudgetTools(page, ids.version);
  const dialog = page.locator('#mgDialog');
  await dialog.getByLabel('対象ユニット').selectOption(String(ids.version));
  await dialog.getByRole('button', { name: '一社外注', exact: true }).click();
  await dialog.getByRole('button', { name: '支払タスクを作成' }).click();
  await dialog.getByLabel('期日').fill('2027-11-30');
  await dialog.getByText('関連タスクを指定', { exact: true }).click();
  await dialog.getByRole('combobox', { name: '検収', exact: true }).selectOption(String(ids.inspection));
  await dialog.getByRole('button', { name: '作成', exact: true }).click();
  const panel = page.getByRole('region', { name: '支払', exact: true });
  await expect(panel).toContainText('架空外注 ／ 一社外注 ／ 3,000,000円');
  await expect(panel).toContainText('未完了の前提');
  await expect(panel.getByRole('link', { name: '決裁資料' })).toHaveAttribute('href', 'https://example.com/decision');
  await expect(panel.getByRole('button', { name: '支払実績を確認する' })).toBeDisabled();
  const id = await page.evaluate(versionId => window.MockHub.state.payments.find(item => item.versionId === versionId).issueId, ids.version);
  await panel.getByRole('button', { name: /外注の検収/ }).click();
  await expect(page.locator('#imTitle')).toHaveValue('外注の検収');
  const statuses = await page.evaluate(({ id, ids }) => {
    const hub = window.MockHub;
    return [
      hub.updateIssue(ids.inspection, { status: '完了' })?.status,
      hub.updateIssue(id, { v: ids.other, status: '完了' })?.status
    ];
  }, { id, ids });
  expect(statuses).toEqual(['完了', '完了']);
  await page.reload();
  await page.evaluate(id => window.MockHub.openIssue(id), id);
  await page.getByRole('button', { name: '関連タスク', exact: true }).click();
  await expect(panel).toContainText('架空外注 ／ 一社外注 ／ 3,000,000円');
  await expect(panel).toContainText('支払実績は未登録');
  await panel.getByRole('button', { name: '支払実績を確認する' }).click();
  await dialog.getByLabel('検収日').fill('2027-11-25');
  await dialog.getByLabel('役務月').fill('2027-11');
  await dialog.getByLabel('支払日').fill('2027-11-30');
  await dialog.getByRole('button', { name: '実績を登録', exact: true }).click();
  await expect(panel).toContainText('確定実績 3,000,000円');
  await page.reload();
  await page.evaluate(id => window.MockHub.openIssue(id), id);
  await page.getByRole('button', { name: '関連タスク', exact: true }).click();
  await expect(panel).toContainText('役務月 2027-11');
});
