import { expect, test } from '@playwright/test';

test('confirms two attendees and an absence, and preserves actuals when Outlook candidates are reimported', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  const panel = page.locator('#hub-mask');
  const open = () => page.getByRole('button', { name: '会議候補', exact: true }).click();
  const close = () => panel.locator('[data-hub-close]').click();
  const row = (name, date = '2026-11-10') => panel.locator('[data-meeting-row]').filter({ hasText: date })
    .filter({ has: page.getByRole('cell', { name, exact: true }) });
  const edit = name => row(name).getByRole('button', { name: '参加実績を入力' }).click();
  const confirm = () => panel.getByRole('button', { name: '参加実績を確定' }).click();
  const switchTo = name => page.locator('#actor').selectOption(name);

  await open();
  await panel.getByRole('button', { name: 'サンプルを取り込む' }).click();
  await expect(panel.locator('[data-meeting-row]')).toHaveCount(7);
  await expect(panel.getByText('識別情報を要確認')).toBeVisible();
  await expect(row('佐藤 花子').getByRole('button')).toHaveCount(0);
  await edit('山田 太郎');
  await confirm();
  await expect(row('山田 太郎').filter({ hasText: '参加実績を確定' })).toContainText('09:00〜10:00 · 1時間');
  await close();

  await switchTo('佐藤 花子');
  await open();
  await expect(panel.locator('[data-meeting-row]')).toHaveCount(2);
  await edit('佐藤 花子');
  await panel.getByLabel('参加開始').fill('09:30');
  await confirm();
  await expect(row('佐藤 花子')).toContainText('09:30〜10:00 · 0.5時間');
  await close();

  await switchTo('岡田 航');
  await open();
  await edit('岡田 航');
  await panel.getByLabel('欠席').check();
  await expect(panel.getByLabel('参加開始')).toBeDisabled();
  await confirm();
  await expect(row('岡田 航')).toContainText('欠席を確定');
  await close();

  await switchTo('山田 太郎');
  await page.getByRole('button', { name: 'Outlook予定を更新' }).click();
  await page.reload();
  await open();
  await expect(panel.locator('[data-meeting-row]')).toHaveCount(7);
  await expect(row('佐藤 花子')).toContainText('09:15〜10:15');
  await expect(row('佐藤 花子')).toContainText('09:30〜10:00 · 0.5時間');
  await expect(row('山田 太郎', '2026-11-17')).toContainText('未確定');
  await expect(row('岡田 航')).toContainText('欠席を確定');
  await row('山田 太郎', '2026-11-17').getByRole('button', { name: '参加実績を入力' }).click();
  await panel.getByLabel('参加終了').fill('11:00');
  await confirm();
  await expect(panel.locator('#meeting-error')).toHaveText('現在より前の参加時間を入力してください');
  await panel.getByRole('button', { name: '候補に戻る' }).click();
  await row('佐藤 花子').getByRole('button', { name: '実績を開く' }).click();
  await expect(page.locator('#eT')).toHaveValue('庁舎改修 定例会議');
  const totals = await page.evaluate(() => {
    const view = window.MockHub.costs.read({ type: 'live' });
    const uids = new Set(Object.values(window.MockHub.state.meetingAttendance).map(row => row.uid));
    return view.details.filter(row => uids.has(row.uid)).reduce((result, row) =>
      [result[0] + row.hours, result[1] + row.yen], [0, 0]);
  });
  expect(totals).toEqual([1.5, 6000]);
});
