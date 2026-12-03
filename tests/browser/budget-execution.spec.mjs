import { expect, test } from '@playwright/test';

const nav = (page, name) => page.getByRole('button', { name, exact:true });
const scope = page => page.locator('#f-budget');

async function openBudget(page) {
  await page.goto('/');
  await nav(page,'予算').click();
  await nav(page,'執行一覧').click();
  return scope(page);
}

test('editing and same-month bundling update shared state, while mixed months are rejected', async ({ page }) => {
  test.setTimeout(90_000);
  const screen = await openBudget(page);
  const row = id => screen.locator('[data-exec-id="' + id + '"]');
  const bodyCount = () => screen.locator('tr[data-exec-id]').count();
  const all = await bodyCount();
  await nav(page,'月未定').click();
  await expect(row('E-014')).toBeVisible();
  expect(await bodyCount()).toBeLessThan(all);
  const amount = row('E-014').getByLabel('予定額（万円・税抜）', { exact:true });
  await amount.fill('0.5');
  await amount.press('Tab');
  await expect.poll(() => page.evaluate(() => MockHub.state.reservationBudget.history.at(-1)?.after)).toBe(5000);
  const undated = await screen.locator('tr[data-exec-id]').evaluateAll(rows => rows.map(row => row.dataset.execId));
  await nav(page,'月次予実').click();
  await nav(page,'執行一覧').click();
  await expect(nav(page,'月未定')).toHaveAttribute('aria-pressed','true');
  expect(await screen.locator('tr[data-exec-id]').evaluateAll(rows => rows.map(row => row.dataset.execId))).toEqual(undated);
  await nav(page,'すべて').click();
  await expect(screen.getByRole('checkbox')).toHaveCount(0);
  await expect(row('E-014').getByRole('button', { name:'タスク作成', exact:true })).toBeVisible();
  await nav(page,'執行タスクにまとめる').click();
  await expect(row('E-011:2027-12').getByRole('checkbox')).toHaveAccessibleName(/2027-12/);
  await expect(row('E-011:2028-01').getByRole('checkbox')).toHaveAccessibleName(/2028-01/);
  const select = id => row(id).getByRole('checkbox');
  await select('E-009:2027-12').check();
  await select('E-011:2028-01').check();
  const form = screen.locator('[data-exec-bundle]');
  await form.getByLabel('新規タスク名').fill('架空の12月確認');
  await form.getByLabel('期日').fill('2027-12-25');
  await nav(page,'1つの執行タスクにまとめる').click();
  await expect(screen.getByRole('status')).toContainText('異なる予定年月');
  expect(await page.evaluate(() => MockHub.state.rows.filter(row => row.subject === '架空の12月確認').length)).toBe(0);
  await select('E-011:2028-01').uncheck();
  await select('E-011:2027-12').check();
  await nav(page,'1つの執行タスクにまとめる').click();
  await expect(row('E-009:2027-12').getByRole('button', { name:'架空の12月確認' })).toBeVisible();
  await expect(screen.getByRole('status')).toContainText('を作成しました');
  await expect(nav(page,'執行タスクにまとめる')).toBeFocused();
  const planned = row('E-009:2027-12').getByLabel('予定年月', { exact:true });
  await planned.fill('2028-01');
  await planned.press('Tab');
  await expect(screen.getByRole('status')).toContainText('同じ執行タスクに別の月の明細があるため、この行の予定年月は変更できません');
  await expect(planned).toHaveValue('2027-12');
  await page.reload();
  await nav(page,'予算').click();
  await nav(page,'執行一覧').click();
  await expect(row('E-014').getByLabel('予定額（万円・税抜）', { exact:true })).toHaveValue('0.5');
  await expect(row('E-009:2027-12').getByLabel('予定年月', { exact:true })).toHaveValue('2027-12');
  await row('E-009:2027-12').getByRole('button', { name:'架空の12月確認' }).click();
  await expect(page.getByPlaceholder('タスクの題名')).toHaveValue('架空の12月確認');
});

test('CSV, Excel text and trial edits stay separate from live tasks and are readonly for viewers', async ({ page }) => {
  test.setTimeout(90_000);
  const screen = await openBudget(page);
  const mode = screen.getByRole('combobox', { name:'登録区分', exact:true });
  const row = id => screen.locator('[data-exec-id="' + id + '"]');
  const count = await page.evaluate(() => MockHub.state.rows.length);
  const main = await page.evaluate(() => MockHub.state.reservationBudget.executions.length);
  await nav(page,'Excel / CSV一括登録').click();
  const dialog = screen.getByRole('dialog');
  const paste = dialog.getByLabel('CSVまたはExcelから貼り付け');
  await paste.fill('L-141,"実登録,検証",架空の会社,2028-02,30,備考\nBAD,不正,,,1');
  await dialog.getByRole('button', { name:'一括登録', exact:true }).click();
  await expect(dialog.getByRole('status')).toContainText('1件を登録、1件の入力エラー');
  await dialog.getByRole('button', { name:'閉じる', exact:true }).click();
  await expect.poll(() => page.evaluate(() => MockHub.state.reservationBudget.executions.length)).toBe(main + 1);
  await nav(page,'月未定').click();
  await nav(page,'執行タスクにまとめる').click();
  await row('E-014').getByRole('checkbox').check();
  await mode.selectOption('trial');
  await expect(nav(page,'すべて')).toHaveAttribute('aria-pressed','true');
  await expect(nav(page,'執行タスクにまとめる')).toHaveCount(0);
  await expect(screen.getByText('タスク作成・検収は本登録で実行')).toBeVisible();
  await expect(screen.getByRole('checkbox')).toHaveCount(0);
  await expect(screen.getByRole('button', { name:'タスク作成', exact:true })).toHaveCount(0);
  await nav(page,'執行を追加').click();
  await nav(page,'Excel / CSV一括登録').click();
  await paste.fill('L-141\t試算の入力\t架空の会社\t2028-03\t0\tサンプル');
  await dialog.getByRole('button', { name:'一括登録', exact:true }).click();
  await expect(dialog.getByRole('status')).toContainText('1件を登録、0件の入力エラー');
  await dialog.getByRole('button', { name:'閉じる', exact:true }).click();
  const planned = row('E-014').getByLabel('予定額（万円・税抜）', { exact:true });
  await planned.fill('0.5');
  await planned.press('Tab');
  await expect.poll(() => page.evaluate(() => MockHub.state.reservationTrials['山田 太郎'].history.at(-1)?.after)).toBe(5000);
  await mode.selectOption('live');
  await expect(planned).toHaveValue('15');
  expect(await page.evaluate(() => MockHub.state.rows.length)).toBe(count);
  expect(await page.evaluate(() => MockHub.state.reservationBudget.executions.length)).toBe(main + 1);
  await row('E-014').getByRole('button', { name:'タスク作成', exact:true }).click();
  await expect.poll(() => page.evaluate(() => MockHub.state.rows.length)).toBe(count + 1);
  await page.getByRole('combobox', { name:'操作する人' }).selectOption('佐藤 花子');
  await expect(screen.getByRole('button', { name:'執行を追加', exact:true })).toHaveCount(0);
  await expect(screen.getByRole('button', { name:'Excel / CSV一括登録', exact:true })).toHaveCount(0);
  await expect(nav(page,'執行タスクにまとめる')).toHaveCount(0);
  await nav(page,'元に戻す').click();
  await expect(page.getByText('予算の変更は操作した編集者が取り消してください')).toBeVisible();
  expect(await page.evaluate(() => MockHub.state.rows.length)).toBe(count + 1);
  expect(await page.evaluate(() => MockHub.who())).toBe('佐藤 花子');
});

test('stale tabs cannot replace a bundled task, and retry succeeds after reload', async ({ page, context }) => {
  test.setTimeout(45_000);
  await page.goto('/');
  const other = await context.newPage();
  await other.goto('/');
  const create = p => p.evaluate(() => MockHub.reservationBudget.executions.bundle(['E-014'], {}, 'live'));
  const first = await create(page);
  expect(first).toEqual(expect.any(Number));
  await expect.poll(() => other.evaluate(id => {
    const saved = JSON.parse(localStorage.getItem('new-gantt-municipal-complete-v1'));
    return saved.rows.some(row => row.id === id);
  }, first)).toBe(true);
  const previous = await other.evaluate(() => {
    try { return MockHub.reservationBudget.executions.bundle(['E-009:2027-12'], {}, 'live'); }
    catch (error) { return error.message; }
  });
  expect(previous).toContain('再読込してください');
  await other.getByRole('button', { name:'タスク', exact:true }).click();
  await other.reload();
  expect(await other.evaluate(id => MockHub.state.rows.some(row => row.id === id), first)).toBe(true);
  const second = await other.evaluate(() => MockHub.reservationBudget.executions.bundle(['E-009:2027-12'], {}, 'live'));
  expect(second).not.toBe(first);
  expect(await other.evaluate(id => MockHub.state.rows.some(row => row.id === id), first)).toBe(true);
});
