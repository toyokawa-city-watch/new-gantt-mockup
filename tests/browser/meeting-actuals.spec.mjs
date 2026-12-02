import { expect, test } from '@playwright/test';

test('会議候補を撤去した後も保存済みの会議実績をカレンダーで開ける', async ({ page }) => {
  await page.goto('/');
  const saved = await page.evaluate(() => {
    const hub = window.MockHub;
    const user = hub.who();
    const entries = hub.state.entries.filter(entry => entry.user === user);
    const uid = 'legacy-meeting-actual';
    const added = hub.setEntries(user, [...entries, {
      uid, user, date: hub.state.today, kind: 'act', granularity: 'time', p: 1,
      scopeType: 'project', scopeId: '1', cat: '打合せ・会議', t: '保存済み定例会議', s: 540, e: 600
    }]);
    hub.state.meetingAttendance = { 'legacy:meeting': { uid } };
    hub.save();
    return added;
  });
  expect(saved).toBe(true);
  await page.reload();
  await page.getByRole('navigation', { name: 'ホームの表示' }).getByRole('button', { name: 'カレンダー', exact: true }).click();
  const cal = page.locator('#f-cal');
  await expect(cal.getByRole('button', { name: '会議候補', exact: true })).toHaveCount(0);
  await cal.getByRole('button', { name: 'Outlook予定を更新' }).click();
  await cal.locator('[data-entry-uid="legacy-meeting-actual"]').dblclick();
  await expect(cal.locator('#eT')).toHaveValue('保存済み定例会議');
  expect(await page.evaluate(() => window.MockHub.state.meetingAttendance['legacy:meeting'].uid)).toBe('legacy-meeting-actual');
});
