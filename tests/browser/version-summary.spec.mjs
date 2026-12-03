import { openUnitBudgetTools } from './budget-tools.mjs';
import { expect, test } from '@playwright/test';

const taskTab = page => page.getByRole('button', { name: 'タスク', exact: true }).click();
const dialogFor = page => page.locator('#mgDialog');
const issue = page => page.locator('#imTitle');
const closeIssue = page => page.locator('#imCloseFoot').click();
const closeDialog = page => dialogFor(page).locator('footer').getByRole('button', { name: '閉じる', exact: true }).click();
const versionName = (page, id) => page.locator(`#tbl [data-gantt-version="${id}"]`);
const marker = (page, id) => page.locator(`#tl [data-gantt-version="${id}"]`);
const bar = (page, id) => page.locator(`#tl [data-bar="${id}"]`);

async function scheduleFixture(page) {
  await page.goto('/');
  return page.evaluate(() => {
    const hub = window.MockHub;
    const root = hub.addVersion({ p: 1, name: '光回線設備の更新の単票', due: '2027-11-30' });
    const nested = hub.addVersion({ p: 1, name: '設計の子ユニット', parentVersionId: root.id, due: '2027-12-02' });
    const empty = hub.addVersion({ p: 1, name: '期日なしの空ユニット' });
    const parent = hub.addIssue({ p: 1, v: root.id, subject: '改修の親タスク' });
    const child = hub.addIssue({ p: 1, v: root.id, subject: '改修の子タスク',
      parent: parent.id, s: '2027-11-19', d: '2027-11-26' });
    const nestedTask = hub.addIssue({ p: 1, v: nested.id, subject: '設計の下のタスク', s: '2027-11-25', d: '2027-12-01' });
    return { root: root.id, nested: nested.id, empty: empty.id, parent: parent.id, child: child.id, nestedTask: nestedTask.id };
  });
}

test('opens the correct single-click target, preserves navigation and scheduling gestures', async ({ page }) => {
  test.setTimeout(100_000);
  const ids = await scheduleFixture(page);
  await taskTab(page);
  const dialog = dialogFor(page);
  await marker(page, ids.root).click();
  await expect(dialog.getByRole('heading', { name: 'ユニット単票 · 光回線設備の更新の単票' })).toBeVisible();
  await expect(dialog.getByRole('region', { name: '配下のガント' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: '予算', exact: true })).toHaveAttribute('aria-pressed','false');
  await dialog.locator(`[data-summary-expand="${ids.nested}"]`).click();
  const nestedMarker = dialog.locator(`.mg-summary-milestone[data-gantt-version="${ids.nested}"]`);
  const fits = await nestedMarker.evaluate(node => {
    const marker = node.getBoundingClientRect(), rail = node.parentElement.getBoundingClientRect();
    return marker.left >= rail.left && marker.right <= rail.right;
  });
  expect(fits).toBe(true);
  await nestedMarker.click();
  await expect(dialog.getByRole('heading', { name: 'ユニット単票 · 設計の子ユニット' })).toBeVisible();
  await dialog.getByRole('button', { name: '← 戻る' }).click();
  await expect(dialog.locator(`.mg-summary-task-bar[data-gantt-issue="${ids.nestedTask}"]`)).toBeVisible();
  for (const [id, name] of [[ids.parent, '改修の親タスク'], [ids.child, '改修の子タスク']]) {
    await dialog.locator(`.mg-summary-task-bar[data-gantt-issue="${id}"]`).click({ position: { x: 6, y: 6 } });
    await expect(issue(page)).toHaveValue(name);
    await page.locator('#issueModal').getByRole('button',{name:'← 戻る'}).click();
    await expect(dialog.getByRole('heading', { name: 'ユニット単票 · 光回線設備の更新の単票' })).toBeVisible();
  }
  await closeDialog(page);
  for (const [id, name] of [[ids.parent, '改修の親タスク'], [ids.child, '改修の子タスク']]) {
    await bar(page, id).click();
    await expect(issue(page)).toHaveValue(name);
    await closeIssue(page);
    await expect(page.locator('#issueModal')).toHaveAttribute('aria-hidden', 'true');
  }
  const childBar = bar(page, ids.child);
  const dates = () => page.evaluate(id => {
    const row = window.MockHub.state.rows.find(item => item.id === id);
    return [row.s, row.d];
  }, ids.child);
  const before = await dates();
  async function drag(target, distance, cancel = false) {
    await target.scrollIntoViewIfNeeded();
    const { x, y, width, height } = await target.boundingBox();
    await page.mouse.move(x + width / 2, y + height / 2);
    await page.mouse.down();
    await page.mouse.move(x + width / 2 + distance, y + height / 2, { steps: 4 });
    if (cancel) await page.keyboard.press('Escape');
    await page.mouse.up();
    await expect(page.locator('#issueModal')).toHaveAttribute('aria-hidden', 'true');
  }
  await drag(childBar, 45);
  await expect.poll(dates).not.toEqual(before);
  const moved = await dates();
  await drag(childBar.locator('[data-mg-resize="end"]'), 36);
  await expect.poll(dates).not.toEqual(moved);
  const resized = await dates();
  expect(resized[0]).toBe(moved[0]);
  await drag(childBar, 32, true);
  expect(await dates()).toEqual(resized);
  await marker(page, ids.root).click({ button: 'right' });
  await expect(dialog).toBeHidden();
  const controls = page.getByRole('menuitem');
  await expect(controls).toHaveText(['ユニットを編集', 'このユニットにタスクを追加', '子ユニットを追加']);
  await page.keyboard.press('Escape');
});

test('keeps current, draft and fixed budgets aligned and creates the first card of an empty version', async ({ page }) => {
  test.setTimeout(110_000);
  const ids = await scheduleFixture(page);
  const cardId = await page.evaluate(id => {
    const hub = window.MockHub;
    const card = hub.budgets.saveCard('live', { versionId: id, name: '光回線設備の見積', fiscalYear: 2027,
      amount: 5000000, referenceUrl: 'https://example.invalid/budget' });
    hub.budgets.revisions.save({ projectId: 1, name: '単票用の固定承認', stage: 'approval' });
    hub.budgets.saveCard('live', { ...card, amount: 4800000 }, card.id);
    return card.id;
  }, ids.root);
  await taskTab(page);
  const dialog = dialogFor(page);
  const assertPoint = async expected => {
    await versionName(page, ids.root).click();
    await dialog.getByRole('button',{name:'予算カード・集計'}).click();
    const summary = dialog.getByRole('row', { name: /^配下合計/ });
    await expect(summary.locator('td').nth(0)).toHaveText('5,000,000円');
    await expect(summary.locator('td').nth(1)).toHaveText(expected);
    await closeDialog(page);
    await openUnitBudgetTools(page, ids.root);
    await dialog.getByLabel('対象ユニット').selectOption(String(ids.root));
    await expect(dialog.locator('[data-budget-rollup]')).toContainText(expected);
    await closeDialog(page);
  };
  await assertPoint('4,800,000円');
  await page.locator('[data-mode="draft"]').click();
  await page.evaluate(id => {
    const hub = window.MockHub;
    const card = hub.budgets.read({ type: 'working' }).cards.find(row => row.id === id);
    hub.budgets.saveCard('working', { ...card, amount: 4900000 }, id);
  }, cardId);
  await assertPoint('4,900,000円');
  await page.locator('#worldBtn').click();
  await page.getByRole('button', { name: /履歴「単票用の固定承認」/ }).click();
  await assertPoint('5,000,000円');
  await versionName(page, ids.root).click();
  await expect(dialog.getByRole('button', { name: 'ユニットを編集' })).toHaveCount(0);
  await dialog.getByRole('button',{name:'予算カード・集計'}).click();
  await expect(dialog.getByRole('button', { name: '予算カードを追加' })).toHaveCount(0);
  await dialog.getByRole('button', { name: '光回線設備の見積' }).click();
  await expect(dialog.getByLabel('直接見込額（円）')).toBeDisabled();
  await expect(dialog.getByRole('link', { name: '外部資料' })).toHaveAttribute('href', 'https://example.invalid/budget');
  await dialog.getByRole('button', { name: '← 戻る' }).click();
  await closeDialog(page);
  await page.locator('#actor').selectOption('渡辺 彩');
  await expect(versionName(page, ids.root)).toHaveCount(0);
  await page.locator('#actor').selectOption('山田 太郎');
  await page.locator('[data-mode="immediate"]').click();
  await versionName(page, ids.empty).click();
  await dialog.getByRole('button',{name:'予算カード・集計'}).click();
  await dialog.getByRole('button', { name: '予算カードを追加' }).click();
  await expect(dialog.getByLabel('帰属先')).toHaveValue(String(ids.empty));
  await dialog.getByLabel('カード名').fill('空ユニットの最初のカード');
  await dialog.getByLabel('直接見込額（円）').fill('0');
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog.getByRole('row', { name: /^配下合計/ }).locator('td').nth(1)).toHaveText('0円');
  await page.reload();
  await taskTab(page);
  await versionName(page, ids.empty).click();
  await dialog.getByRole('button',{name:'予算カード・集計'}).click();
  await expect(dialog.getByRole('button', { name: '空ユニットの最初のカード' })).toBeVisible();
});

test('links two selected cards to the existing task without partial or confirmed records', async ({ page }) => {
  test.setTimeout(100_000);
  const ids = await scheduleFixture(page);
  await page.evaluate(({ root }) => {
    const hub = window.MockHub;
    for (const [name, amount] of [['カードA', 2000000], ['カードB', 1000000], ['一社一括のカード', 500000]]) {
      hub.budgets.saveCard('live', { versionId: root, name, fiscalYear: 2027, amount });
    }
  }, ids);
  await taskTab(page);
  await versionName(page, ids.root).click();
  const dialog = dialogFor(page);
  const link = () => dialog.locator(`[data-summary-link="${ids.child}"]`).click();
  await link();
  const editor = dialog.locator('[data-summary-payment-editor]');
  await editor.getByLabel(/カードA/).check();
  await editor.getByLabel(/カードB/).check();
  await editor.locator('[data-summary-allocation]').nth(1).getByLabel('今回の予定額（円）').fill('1000001');
  await editor.getByRole('button', { name: '紐づけを保存' }).click();
  await expect(dialog.locator('#mgDialogError')).toContainText('超えています');
  await editor.getByRole('button', { name: 'キャンセル' }).click();
  expect(await page.evaluate(id => window.MockHub.payments.read(id), ids.child)).toBeNull();
  await link();
  await editor.getByLabel(/カードA/).check();
  await editor.getByLabel(/カードB/).check();
  await editor.getByRole('button', { name: '紐づけを保存' }).click();
  await dialog.getByRole('button',{name:'予算カード・集計'}).click();
  await expect(dialog.getByRole('row', { name: /^配下合計/ }).locator('td').nth(2)).toHaveText('0円');
  for (const [card, amount] of [['カードA', '2,000,000円'], ['カードB', '1,000,000円']]) {
    await dialog.getByRole('button', { name: card, exact: true }).click();
    await dialog.getByRole('button', { name: '支払タスクを開く' }).click();
    await expect(issue(page)).toHaveValue('改修の子タスク');
    const payment = page.getByRole('region', { name: '支払', exact: true });
    await expect(payment).toContainText('総額 3,000,000円');
    await expect(payment).toContainText(`${card}　配分 ${amount}`);
    await page.locator('#issueModal').getByRole('button',{name:'← 戻る'}).click();
    await dialog.getByRole('button', { name: '← 戻る' }).click();
  }
  await dialog.getByRole('button', { name: '一社一括のカード', exact: true }).click();
  await dialog.getByRole('button', { name: '支払タスクを作成' }).click();
  await dialog.getByLabel('期日').fill('2027-11-30');
  await dialog.getByRole('button', { name: '作成', exact: true }).click();
  await expect(issue(page)).toHaveValue('支払：一社一括のカード');
  await page.reload();
  const result = await page.evaluate(({ child, root }) => {
    const hub = window.MockHub;
    const existing = hub.payments.read(child);
    return { total: existing.amount, lines: existing.allocations[0].lines.map(line => line.amount),
      actual: existing.actual, originalIdCount: hub.state.rows.filter(row => row.id === child).length,
      paymentCount: hub.state.payments.filter(payment => payment.versionId === root).length };
  }, ids);
  expect(result).toEqual({ total: 3000000, lines: [2000000, 1000000], actual: null, originalIdCount: 1, paymentCount: 2 });
});

test.describe('touch input', () => {
  test.use({ hasTouch: true });
  test('opens on a single tap and suppresses canceled, scrolling and long presses', async ({ page, browserName }) => {
    test.setTimeout(65_000);
    const ids = await scheduleFixture(page);
    await taskTab(page);
    const target = marker(page, ids.root);
    await target.tap();
    await expect(dialogFor(page).getByRole('heading', { name: 'ユニット単票 · 光回線設備の更新の単票' })).toBeVisible();
    await closeDialog(page);
    const child = bar(page, ids.child);
    await child.scrollIntoViewIfNeeded();
    if (browserName === 'chromium') {
      const cdp = await page.context().newCDPSession(page);
      const { x, y, width, height } = await child.boundingBox();
      const start = { x: x + width / 2, y: y + height / 2 };
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [start] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: start.x, y: start.y - 65 }] });
      await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      await target.dispatchEvent('pointerdown', { pointerType: 'touch', pointerId: 4, button: 0, isPrimary: true, bubbles: true });
      await target.dispatchEvent('pointercancel', { pointerType: 'touch', pointerId: 4, bubbles: true });
      await target.dispatchEvent('click', { detail: 1, bubbles: true });
    }
    await expect(dialogFor(page)).toBeHidden();
    await expect(page.locator('#issueModal')).toHaveAttribute('aria-hidden', 'true');
    await target.click({ delay: 700 });
    await expect(dialogFor(page)).toBeHidden();
    await page.setViewportSize({ width: 820, height: 1180 });
    await versionName(page, ids.root).tap();
    const dialog = dialogFor(page);
    await dialog.getByRole('button', { name: 'ユニットを編集' }).tap();
    await dialog.getByLabel('名前', { exact: true }).fill('枠外タップで破棄');
    await page.touchscreen.tap(2, 2);
    await expect(dialog).toBeHidden();
    await versionName(page, ids.root).tap();
    await expect(dialog.getByRole('heading', { name: 'ユニット単票 · 光回線設備の更新の単票' })).toBeVisible();
  });
});

test('edits and creates versions in the same size sheet and discards outside clicks', async ({ page }) => {
  test.setTimeout(90_000);
  const ids = await scheduleFixture(page);
  await taskTab(page);
  const dialog = dialogFor(page);
  for (const viewport of [{ width: 1440, height: 1000 }, { width: 820, height: 1180 }]) {
    await page.setViewportSize(viewport);
    await bar(page, ids.child).click();
    await page.locator('.im-panel').evaluate(panel => Promise.all(panel.getAnimations().map(animation => animation.finished)));
    const task = await page.locator('.im-panel').boundingBox();
    await closeIssue(page);
    await versionName(page, ids.root).click();
    const version = await dialog.boundingBox();
    for (const key of ['x', 'y', 'width', 'height']) {
      expect(Math.abs(version[key] - task[key]), `${viewport.width}px ${key}: task ${task[key]}, version ${version[key]}`).toBeLessThanOrEqual(1);
    }
    await page.mouse.move(version.x + version.width / 2, version.y + 12);
    await page.mouse.down();
    await page.mouse.move(2, 2, { steps: 4 });
    await page.mouse.up();
    await expect(dialog).toBeVisible();
    await dialog.getByRole('button', { name: 'ユニットを編集' }).click();
    await expect(dialog.getByRole('region', { name: '配下のガント' })).toBeVisible();
    await dialog.getByLabel('名前', { exact: true }).fill('保存しない名前');
    await page.mouse.click(2, 2);
    await expect(dialog).toBeHidden();
  }
  await versionName(page, ids.root).click({ button: 'right' });
  await page.getByRole('menuitem', { name: 'ユニットを編集' }).click();
  await expect(dialog.getByLabel('名前', { exact: true })).toHaveValue('光回線設備の更新の単票');
  await dialog.getByLabel('名前', { exact: true }).fill('キャンセルする名称');
  await dialog.getByRole('button', { name: 'キャンセル', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: 'ユニット単票 · 光回線設備の更新の単票' })).toBeVisible();
  await dialog.getByRole('button', { name: 'ユニットを編集' }).click();
  await dialog.getByLabel('名前', { exact: true }).fill('名称変更後の単票');
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: 'ユニット単票 · 名称変更後の単票' })).toBeVisible();
  await closeDialog(page);
  await expect(versionName(page, ids.root)).toHaveText('名称変更後の単票');
  await versionName(page, ids.root).click({ button: 'right' });
  await page.getByRole('menuitem', { name: '子ユニットを追加' }).click();
  await expect(dialog.getByLabel('親ユニット')).toHaveValue(String(ids.root));
  await dialog.getByLabel('名前', { exact: true }).fill('新しい子ユニット');
  expect(await page.evaluate(() => window.MockHub.state.versions.some(v => v.name === '新しい子ユニット'))).toBe(false);
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: 'ユニット単票 · 新しい子ユニット' })).toBeVisible();
  await dialog.getByRole('button',{name:'← 戻る'}).click();
  await expect(dialog.getByRole('heading', { name: 'ユニット単票 · 名称変更後の単票' })).toBeVisible();
  await closeDialog(page);
  await page.locator('#addBtn').click();
  await page.locator('[data-add="version"]').click();
  await dialog.getByLabel('名前', { exact: true }).fill('新しいルートユニット');
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: 'ユニット単票 · 新しいルートユニット' })).toBeVisible();
});

test('rejects stale attributes and saves a new version only into the working plan', async ({ page }) => {
  test.setTimeout(90_000);
  const ids = await scheduleFixture(page);
  await taskTab(page);
  const dialog = dialogFor(page);
  await versionName(page, ids.root).click();
  await dialog.getByRole('button', { name: 'ユニットを編集' }).click();
  await dialog.getByLabel('名前', { exact: true }).fill('古い名前からの変更');
  await page.evaluate(id => window.MockHub.updateVersion(id, { description: '別の操作による更新' }), ids.root);
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(dialog.getByRole('alert')).toContainText('内容が更新されました');
  await expect(dialog.getByRole('alert')).toBeInViewport();
  await page.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  await page.locator('[data-mode="draft"]').click();
  await versionName(page, ids.root).click({ button: 'right' });
  await page.getByRole('menuitem', { name: '子ユニットを追加' }).click();
  await dialog.getByLabel('名前', { exact: true }).fill('仮登録用の子ユニット');
  await dialog.getByRole('button', { name: '仮登録へ追加' }).click();
  await expect(dialog.getByRole('heading', { name: 'ユニット単票 · 仮登録用の子ユニット' })).toBeVisible();
  const saved = await page.evaluate(() => {
    const hub = window.MockHub;
    const name = '仮登録用の子ユニット';
    return [hub.state.versions.some(v => v.name === name),
      hub.budgets.read({ type: 'working' }).versions.find(v => v.name === name)?.parentVersionId];
  });
  expect(saved).toEqual([false, ids.root]);
});
