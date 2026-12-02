import { expect, test } from '@playwright/test';

test('共通ヘッダー、ホーム内Inbox、設定とガイドの復帰', async ({ page }) => {
  test.setTimeout(60_000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
  page.on('response', response => { if (response.status() === 404) errors.push(response.url()); });
  await page.goto('/');
  const header = page.locator('#app-header');
  const control = name => header.getByRole('button', { name, exact: true });
  const tabs = header.getByRole('navigation', { name: 'アプリ' });
  await expect(tabs.getByRole('button')).toHaveText(['ホーム', 'タスク', '活動', '予算', 'ユーザー']);
  const bounds = await control('設定').boundingBox();
  for (const [tab, screen] of [['タスク', 'f-gantt'], ['活動', 'f-kousu'], ['予算', 'f-budget'], ['ユーザー', 'f-users'], ['ホーム', 'f-portal']]) {
    await control(tab).click();
    await expect(page.locator('#' + screen)).toBeVisible();
    expect(await control('設定').boundingBox()).toEqual(bounds);
  }
  await page.evaluate(() => window.MockHub.receiveViewMessage({ ngTab: '通知' }));
  await expect(page.getByRole('button', { name: /^Inbox/ })).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#f-inbox')).toBeVisible();
  const workArea = await page.locator('.frames').boundingBox();
  expect(workArea.y + workArea.height).toBe(page.viewportSize().height);
  await expect(control('ホーム')).toHaveAttribute('aria-current', 'page');
  await control('操作ガイド').click();
  await expect(page.locator('#app-guide')).toContainText('Inbox');
  await page.keyboard.press('Escape');
  await expect(page.locator('#app-guide')).toBeHidden();
  await expect(control('操作ガイド')).toBeFocused();
  await control('設定').click();
  await expect(page.locator('#app-settings')).toBeVisible();
  await expect(page.locator('#hub-mask')).toBeHidden();
  await page.locator('#st-ai-limit').fill('500');
  await page.locator('#st-global-save').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('#f-inbox')).toBeVisible();
  await control('設定').click();
  await expect(page.locator('#st-ai-limit')).toHaveValue('500');
  await control('ユーザー').click();
  await page.locator('#actor').selectOption({ label: '管財課　佐藤 花子' });
  await expect(control('ユーザー')).toBeHidden();
  await expect(page.locator('#f-portal')).toBeVisible();
  await page.evaluate(() => window.MockHub.switchTab('ユーザー'));
  await expect(page.locator('#f-portal')).toBeVisible();
  await expect(page.locator('#f-users')).toBeHidden();
  await page.evaluate(() => window.MockHub.setDesignScenario('normal', '2026-11-20', '山田 太郎'));
  await expect(control('ユーザー')).toBeVisible();
  await page.getByRole('button', { name: '画面設定', exact: true }).click();
  await page.locator('[data-lab-control="theme"]').selectOption('current');
  await expect(control('設定').locator('svg')).toBeVisible();
  await page.getByRole('button', { name: '画面設定', exact: true }).click();
  const inboxBadge = page.locator('#home-unread');
  const unread = await page.evaluate(() => window.MockHub.inbox.query({ unreadOnly: true }).unreadTotal);
  await expect(inboxBadge).toHaveText(unread ? '(' + unread + ')' : '');
  await page.evaluate(() => window.MockHub.openPanel('workload'));
  await expect(header).toHaveAttribute('inert', '');
  await page.keyboard.press('Escape');
  await expect(header).not.toHaveAttribute('inert');
  expect(errors).toEqual([]);
});

test.describe('820pxタッチ表示', () => {
  test.use({ viewport: { width: 820, height: 1000 }, hasTouch: true });

  test('共通ヘッダーを残して作業面を横にスクロールできる', async ({ page }) => {
    await page.goto('/');
    const header = page.locator('#app-header');
    const settings = header.getByRole('button', { name: '設定', exact: true });
    const anchor = await settings.boundingBox();
    expect(anchor.x + anchor.width).toBeLessThanOrEqual(820);
    await page.getByRole('button', { name: 'カレンダー', exact: true }).tap();
    const calendar = page.locator('#f-cal');
    await expect(calendar).toHaveCSS('overflow-x', 'auto');
    const palette = await calendar.locator('#v59-palette').boundingBox();
    expect(palette.x + palette.width).toBeLessThanOrEqual(820);
    await header.getByRole('button', { name: 'タスク', exact: true }).tap();
    const gantt = page.locator('#f-gantt');
    await expect(gantt).toHaveCSS('overflow-x', 'auto');
    await gantt.evaluate(screen => { screen.scrollLeft = screen.scrollWidth; });
    expect(await gantt.evaluate(screen => screen.scrollLeft)).toBeGreaterThan(0);
    const save = await page.locator('#mgSavePlan').boundingBox();
    expect(save.x + save.width).toBeLessThanOrEqual(820);
    expect(await settings.boundingBox()).toEqual(anchor);
    await settings.tap();
    await expect(page.locator('#app-settings')).toBeVisible();
  });
});
