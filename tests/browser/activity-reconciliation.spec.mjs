import { openUnitBudgetTools } from './budget-tools.mjs';
import { expect, test } from '@playwright/test';

test('traces the same activity from home and the project sheet to the adopted invoice after conversion', async ({ page }) => {
  test.setTimeout(120_000);
  page.setDefaultTimeout(10_000);
  const plan = 'reconciliation-plan';
  await page.goto('/', { timeout: 30_000 });
  const paymentId = await page.evaluate(planUid => {
    const hub = window.MockHub;
    const record = { user: hub.who(), p: 1, id: 7101, s: 540, scopeType: 'project', scopeId: '1' };
    hub.state.activityRates = [{ id: 'test-rate', from: '2027-10-01', through: '', yenPerHour: 4000 }];
    hub.state.entries.push(
      { ...record, uid: 'reconciliation-actual', date: '2027-10-26', kind: 'act', e: 630, t: '調整作業' },
      { ...record, uid: planUid, date: '2027-10-27', kind: 'plan', e: 660, t: '外注確認' },
    );
    const card = hub.budgets.saveCard('live', {versionId: 1001, fiscalYear: 2027, month: 10, amount: 10000, name: '外注の確認'});
    const issue = hub.payments.create(card.id, 1001, {who: hub.who(), due: '2027-10-27'});
    hub.payments.confirm(issue.id, {inspectedOn: '2027-10-27', serviceMonth: '2027-10', paidOn: '2027-10-27'});
    hub.payments.linkActivity(issue.id, 'single', planUid);
    return issue.id;
  }, plan);
  await page.getByRole('button', { name: 'カレンダー', exact: true }).click();
  const calendar = page.locator('#f-cal');
  const panel = page.locator('#hub-mask');
  const closeCost = () => panel.locator('[data-hub-close]').click();
  const costSummary = panel.locator('[data-cost-reconciliation]');
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));

  await calendar.getByRole('group', { name: '表示単位' }).getByRole('button', { name: '週', exact: true }).click();
  for (let index = 0; index < 3; index++) await calendar.getByRole('button', { name: '前の週' }).click();
  const copy = calendar.locator(`[data-copy-plan="${plan}"]`);
  await expect(copy).toBeVisible();
  await copy.click();
  const entry = page.locator('#entryDlg');
  const actual = await page.evaluate(planUid => window.MockHub.state.entries.find(row => row.kind === 'act' && row.uid === planUid)?.uid, plan);
  expect(actual).toBe(plan);
  await calendar.locator(`.ev[data-entry-uid="${actual}"]`).dblclick();
  await entry.getByRole('button', { name: '活動原価' }).click();
  await expect(panel).toContainText(actual);
  await expect(panel).toContainText('2時間 × 4,000円/時');
  await expect(panel).toContainText('8,000円');
  await expect(panel).toContainText('確定請求を採用');
  await expect(panel).toContainText('10,000円');
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
  await expect(entry.locator('#eActivityCost')).toBeFocused();
  await entry.getByRole('button', { name: 'キャンセル' }).click();

  await page.evaluate(() => window.MockHub.openPanel('activity-cost', {scope:{projectId:1}}));
  const dateRange = async () => {
    await panel.locator('#cost-from').fill('2027-10-26');
    await panel.locator('#cost-to').fill('2027-10-27');
    await panel.locator('#cost-kind').selectOption('act');
  };
  const externalRow = () => panel.getByRole('row').filter({ hasText: '2027-10-27 · 実績' }).filter({ hasText: '確定請求を採用' });
  await dateRange();
  await expect(costSummary).toContainText('給与の管理配賦 6,000円（給与総額への追加 0円）');
  await expect(costSummary).toContainText('外注の採用原価 10,000円（確定請求 1件）');
  await externalRow().getByRole('button').click();
  await expect(panel).toContainText(actual);
  await closeCost();

  await page.reload();
  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  await openUnitBudgetTools(page, 1001);
  await page.locator('[name="budgetVersion"]').selectOption('1001');
  await page.getByRole('button', { name: 'プロジェクトの活動原価' }).click();
  await dateRange();
  await expect(costSummary).toContainText('外注の採用原価 10,000円（確定請求 1件）');
  await externalRow().getByRole('button').click();
  await expect(panel).toContainText(actual);
  await panel.getByRole('button', { name: '支払明細を開く #' + paymentId }).click();
  const payment = page.getByRole('region', { name: '支払', exact: true });
  await expect(payment).toContainText('確定実績 10,000円');
  await expect(payment.locator('[data-payment-source="single"]')).toBeFocused();
  await payment.getByRole('button', { name: '外注請求と活動を照合' }).click();
  const linkDialog = page.locator('#mgDialog');
  await expect(linkDialog.getByRole('combobox', { name: '活動', exact: true })).toHaveValue(plan);
  await linkDialog.getByRole('button', { name: 'キャンセル' }).click();
  await expect(linkDialog).toBeHidden();
  const replacement = await page.evaluate(uid => {
    const hub = window.MockHub;
    const user = hub.who();
    const entries = hub.state.entries.filter(row => row.user === user);
    const next = { ...entries.find(row => row.uid === uid), uid: 'activity-reconciliation-replacement' };
    return hub.setEntries(user, [...entries.filter(row => row.uid !== uid), next]) ? next.uid : null;
  }, actual);
  expect(replacement).toBeTruthy();
  await payment.getByRole('button', { name: '外注請求と活動を照合' }).click();
  await expect(linkDialog.getByRole('combobox', { name: '活動', exact: true })).toHaveValue('keep-existing-link');
  await linkDialog.getByRole('button', { name: '照合を保存' }).click();
  await expect(linkDialog).toBeHidden();
  expect(await page.evaluate(id => window.MockHub.state.payments.find(payment => payment.issueId === id).activityLinks[0].activityUid, paymentId)).toBe(plan);
  await payment.getByRole('button', { name: '外注請求と活動を照合' }).click();
  await linkDialog.getByRole('combobox', { name: '活動', exact: true }).selectOption(replacement);
  await linkDialog.getByRole('button', { name: '照合を保存' }).click();
  await expect(linkDialog).toBeHidden();
  expect(await page.evaluate(id => window.MockHub.state.payments.find(payment => payment.issueId === id).activityLinks[0].activityUid, paymentId)).toBe(replacement);
  expect(errors).toEqual([]);
});
