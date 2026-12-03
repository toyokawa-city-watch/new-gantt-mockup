import { expect, test } from '@playwright/test';

test('390pxのガントで時間軸の横位置を保ったまま履歴を保存できる', async ({ page, browserName }) => {
  test.setTimeout(browserName === 'webkit' ? 180_000 : 90_000);
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/');
  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  const gantt = page.locator('#f-gantt');
  const save = gantt.getByRole('button', { name: '履歴を保存', exact: true });
  const plan = gantt.locator('#worldBtn');
  const bounds = await save.boundingBox();
  expect(bounds.x).toBeGreaterThanOrEqual(0);
  expect(bounds.x + bounds.width).toBeLessThanOrEqual(390);
  await expect(plan).toContainText('現在（本登録）');
  const timeline = gantt.locator('#tlpane');
  const grid = gantt.locator('#gridpane');
  await grid.evaluate(node => { node.scrollTop += 140; });
  const rowScroll = await grid.evaluate(node => node.scrollTop);
  await expect.poll(() => timeline.evaluate(node => node.scrollTop)).toBe(rowScroll);
  await timeline.evaluate(node => { node.scrollLeft += 300; });
  await gantt.evaluate(node => { node.scrollLeft = 180; });
  const before = {
    frame: await gantt.evaluate(node => node.scrollLeft),
    timeline: await timeline.evaluate(node => node.scrollLeft),
    grid: await grid.evaluate(node => node.scrollTop),
  };
  expect(before.frame).toBeGreaterThan(0);
  expect(before.timeline).toBeGreaterThan(0);
  expect(before.grid).toBeGreaterThan(0);
  const scrolled = await save.boundingBox();
  expect(scrolled.x).toBeGreaterThanOrEqual(0);
  expect(scrolled.x + scrolled.width).toBeLessThanOrEqual(390);
  await save.click();
  const dialog = gantt.locator('#mgDialog');
  await dialog.locator('input[name="name"]').fill('狭幅で保存した履歴');
  expect(await grid.evaluate(node => node.scrollTop)).toBe(before.grid);
  await page.evaluate(() => {
    window.snapshotRendered = new Promise(resolve => {
      const unsubscribe = window.MockHub.subscribe(reason => {
        if (reason !== 'snapshot') return;
        unsubscribe();
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      });
    });
  });
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.evaluate(() => window.snapshotRendered);
  expect(await gantt.evaluate(node => node.scrollLeft)).toBe(before.frame);
  expect(await timeline.evaluate(node => node.scrollLeft)).toBe(before.timeline);
  expect(await grid.evaluate(node => node.scrollTop)).toBe(before.grid);
  await plan.click();
  await expect(gantt.getByRole('button', { name: /履歴「狭幅で保存した履歴」/ })).toBeVisible();
  await gantt.getByRole('button', { name: /履歴「狭幅で保存した履歴」/ }).click();
  await expect(save).toBeHidden();
});

test('ガントの計画・比較とドラフト保存を820pxと通常幅で使える', async ({ page, browserName }) => {
  test.setTimeout(browserName === 'webkit' ? 180_000 : 90_000);
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/');
  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  const gantt = page.locator('#f-gantt');
  const plan = gantt.locator('#worldBtn');
  const comparison = gantt.locator('#ovBtn');
  const popup = gantt.locator('#pop');
  await plan.focus();
  await page.setViewportSize({ width: 820, height: 900 });
  await expect(plan).toBeFocused();
  for (const width of [820, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    await comparison.click();
    await expect(popup).toHaveClass(/\bshow\b/);
    await popup.getByRole('button', { name: /^なし/ }).click();
    await expect(popup).not.toHaveClass(/\bshow\b/);
    await plan.click();
    await expect(popup.locator('[data-world="live"]')).toBeVisible();
    await popup.locator('[data-world="draft"]').click();
    const save = gantt.getByRole('button', { name: 'ドラフト保存', exact: true });
    await save.click();
    const dialog = gantt.locator('#mgDialog');
    await expect(dialog).toHaveAccessibleName('仮登録をドラフトとして保存');
    await dialog.locator('input[name="name"]').fill(width + 'pxのドラフト');
    await dialog.getByRole('button', { name: '保存', exact: true }).click();
    await plan.click();
    await expect(popup.getByRole('button', { name: new RegExp(width + 'pxのドラフト') })).toBeVisible();
    await popup.locator('[data-world="live"]').click();
  }
});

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

test('設定を閉じると開いたボタンへフォーカスが戻る', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/');
  await page.getByRole('navigation', { name: 'ホームの表示' }).getByRole('button', { name: 'カレンダー', exact: true }).click();
  const settings = page.locator('#app-settings');
  const calendar = page.locator('#f-cal');
  const calendarSettings = calendar.locator('#calendarSettings');
  const headerSettings = page.locator('#hub-settings');

  await calendarSettings.press('Enter');
  await expect(settings).toBeVisible();
  await settings.getByRole('button', { name: '全体設定', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(settings).toBeHidden();
  await expect(calendarSettings).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(calendar.getByRole('button', { name: '前の週', exact: true })).toBeFocused();

  await calendarSettings.press('Enter');
  await settings.getByRole('button', { name: '閉じる', exact: true }).click();
  await expect(calendarSettings).toBeFocused();

  await headerSettings.press('Enter');
  await page.keyboard.press('Escape');
  await expect(headerSettings).toBeFocused();
  await headerSettings.press('Enter');
  await settings.getByRole('button', { name: '閉じる', exact: true }).click();
  await expect(headerSettings).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('navigation', { name: 'ホームの表示' }).getByRole('button', { name: 'ポータル', exact: true })).toBeFocused();
});

test('未割当が0件なら一覧に該当なしと評価の集計範囲が出る', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/');
  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  const gantt = page.locator('#f-gantt');
  const quick = gantt.locator('[data-gantt-quick="unassigned"]');
  await expect(quick).toHaveText('未割当 0');
  const metrics = gantt.locator('#evals');
  const prior = await metrics.locator('.ev').allTextContents();
  await quick.click();
  await expect(gantt.locator('#tbl')).toContainText('条件に一致するタスクはありません');
  await expect(gantt.locator('#cnt')).toHaveText('0');
  await expect(gantt.locator('#evalScope')).toContainText('一覧の絞り込み前');
  expect(await metrics.locator('.ev').allTextContents()).toEqual(prior);
  await quick.click();
  await expect(gantt.locator('#tbl')).not.toContainText('条件に一致するタスクはありません');
  await expect(gantt.locator('#tbl a.idlink').first()).toBeVisible();

  await page.evaluate(() => {
    MockHub.state.rows = [];
    MockHub.notify('タスク0件の架空データ');
  });
  await expect(gantt.locator('#tbl [data-sheet-project]').first()).toBeVisible();
  await expect(gantt.locator('#tbl')).toContainText('条件に一致するタスクはありません');
});
