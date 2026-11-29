import { expect, test } from '@playwright/test';

test('uses the same authorized activity costs in the activity view, history and AI export', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  await page.evaluate(() => {
    const hub = window.MockHub;
    const original = hub.state.entries.find(row => row.uid === 'activity-demo-oct-project');
    hub.state.entries.push(
      { ...original, uid: 'activity-cost-member', user: '佐藤 花子', kind: 'plan' },
      { ...original, uid: 'activity-cost-hidden', scopeId: '2', p: 2 },
      { ...original, uid: 'activity-cost-unpriced', date: '2026-09-30' }
    );
    hub.notify('活動原価の検証データ');
  });
  const panel = page.locator('#hub-mask');
  const dates = async (from, to) => {
    await panel.locator('#cost-from').fill(from);
    await panel.locator('#cost-to').fill(to);
  };
  const openActivity = async () => {
    await page.getByRole('button', { name: '活動', exact: true }).click();
    await page.locator('#openActivityCost').click();
    await dates('2026-09-30', '2026-10-26');
  };
  const close = () => panel.locator('[data-hub-close]').click();
  const projectRows = () => panel.getByRole('row').filter({ hasText: '庁舎改修プロジェクト' });
  const actual = () => projectRows().filter({ hasText: '2026-10-26 · 実績' });
  await openActivity();
  await expect(actual()).toContainText('1.5時間6,000円');
  await expect(projectRows().filter({ hasText: '2026-09-30 · 実績' })).toContainText('1.5時間未算定');
  await expect(projectRows().filter({ hasText: '2026-10-26 · 予定' })).toContainText('佐藤 花子');
  await expect(panel).not.toContainText('上下水道 更新');
  await actual().getByRole('button').click();
  await expect(panel).toContainText('activity-demo-oct-project');
  await expect(panel).toContainText('4,000円/時');
  await close();

  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  await page.locator('#mgSavePlan').click();
  await page.locator('.mg-field input[name="name"]').fill('原価確認の固定版');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await openActivity();
  await panel.getByRole('button', { name: '管理用単価を設定' }).click();
  await panel.getByRole('button', { name: /2026-10-01/ }).click();
  await panel.getByLabel('標準単価（円/時）').fill('5000');
  await panel.getByRole('button', { name: '単価を保存' }).click();
  await panel.getByRole('button', { name: '一覧に戻る' }).click();
  await expect(actual()).toContainText('7,500円');
  await close();
  await page.reload();

  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  await page.locator('#worldBtn').click();
  await page.getByRole('button', { name: /履歴「原価確認の固定版」/ }).click();
  await page.getByRole('button', { name: '予実表', exact: true }).click();
  await page.locator('[name="budgetVersion"]').selectOption('11');
  await page.getByRole('button', { name: 'プロジェクトの活動原価' }).click();
  await dates('2026-10-26', '2026-10-26');
  await actual().getByRole('button').click();
  await expect(panel).toContainText('activity-demo-oct-project');
  await expect(panel).toContainText('6,000円');
  await close();

  const exported = async () => {
    await page.getByRole('button', { name: '書き出し', exact: true }).click();
    await page.locator('#ex-scope').selectOption('all');
    await page.locator('#ex-from').fill('2026-10-26');
    await page.locator('#ex-to').fill('2026-10-26');
    await page.locator('#ex-cost').check();
    return JSON.parse((await page.locator('#ex-preview').inputValue()).split('```json\n')[1].split('\n```')[0]).activity_cost;
  };
  const history = await exported();
  expect(history.details.find(row => row.uid === 'activity-demo-oct-project').yen).toBe(6000);
  expect(history.details.find(row => row.uid === 'activity-cost-hidden')).toBeUndefined();
  await close();
  await page.locator('#actor').selectOption('佐藤 花子');
  const field = await exported();
  expect(field.details.every(row => row.user === '佐藤 花子')).toBe(true);
  expect(field.totals.plan).toEqual({ hours: 1.5, yen: 7500, uncosted: 0 });
  expect(field.totals.act).toEqual({ hours: 0, yen: null, uncosted: 0 });
});
