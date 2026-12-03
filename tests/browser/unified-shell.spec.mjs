import { expect, test } from '@playwright/test';

test('390pxでも主ナビが一行で読め、権限と現在位置を保つ', async ({ page, browserName }) => {
  test.setTimeout(browserName === 'webkit' ? 180_000 : 90_000);
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/');
  const header = page.locator('#app-header');
  const nav = header.getByRole('navigation', { name: 'アプリ' });
  const tabs = nav.getByRole('button');
  await expect(tabs).toHaveCount(5);
  for (const width of [561, 390]) {
    await page.setViewportSize({ width, height: 900 });
    const lineCounts = await tabs.evaluateAll(buttons => buttons.map(button => {
      const label = document.createRange();
      label.selectNodeContents(button);
      return label.getClientRects().length;
    }));
    expect(lineCounts).toEqual([1, 1, 1, 1, 1]);
  }
  await tabs.first().focus();
  for (let i = 1; i < 5; i++) await page.keyboard.press('Tab');
  const users = nav.getByRole('button', { name: 'ユーザー' });
  await expect(users).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(users).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#f-users')).toBeVisible();
  await tabs.first().click();
  await users.click();
  await expect(page.locator('#f-users')).toBeVisible();
  await page.locator('#actor').selectOption('佐藤 花子');
  await expect(users).toBeHidden();
  await expect(tabs.first()).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#f-portal')).toBeVisible();

  for (const width of [390, 820, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    const bounds = await header.boundingBox();
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(width);
    expect(await header.evaluate(node => node.scrollWidth)).toBeLessThanOrEqual(width);
    for (const [name, panel] of [['操作ガイド', '#app-guide'], ['設定', '#app-settings']]) {
      await header.getByRole('button', { name, exact: true }).click();
      await expect(page.locator(panel)).toBeVisible();
      await page.keyboard.press('Escape');
      await expect(page.locator(panel)).toBeHidden();
    }
  }
});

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
  await page.locator('#actor').selectOption({ label: 'システムG　佐藤 花子' });
  await expect(control('ユーザー')).toBeHidden();
  await expect(page.locator('#f-portal')).toBeVisible();
  await page.evaluate(() => window.MockHub.switchTab('ユーザー'));
  await expect(page.locator('#f-portal')).toBeVisible();
  await expect(page.locator('#f-users')).toBeHidden();
  await page.evaluate(() => window.MockHub.setDesignScenario('normal', '2027-11-19', '山田 太郎'));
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
    await calendar.locator('[data-routine-add]').first().tap();
    await expect(calendar.locator('.routine-highlight')).toHaveAttribute('data-timeline-entry','act');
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
