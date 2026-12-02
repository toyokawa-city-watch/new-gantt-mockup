import {expect,test} from '@playwright/test';

const button = (scope,name) => scope.getByRole('button',{name,exact:true});
const budget = page => page.locator('#f-budget');
const obic = page => budget(page).getByRole('button',{name:/^OBIC突合/});

async function openBudget(page) {
  await page.goto('/');
  await button(page,'予算').click();
}

test('October financial reconciliation excludes November and adjustment is idempotent',async ({page})=>{
  test.setTimeout(70000);
  await openBudget(page);
  await expect(obic(page)).toHaveText('OBIC突合（差異 1）');
  await obic(page).click();
  const difference = budget(page).locator('[data-obic-card="B-104"]');
  await expect(difference).toContainText('1,143');
  await expect(difference).toContainText('1,141');
  await expect(difference).toContainText('-2');
  await expect(difference).toHaveClass(/budget-obic-difference/);
  await expect(budget(page).locator('caption')).toContainText('〜2027年10月累計');
  await button(budget(page),'執行一覧').click();
  await button(budget(page).locator('[data-exec-id="E-009"]'),'タスク完了で確定').click();
  const confirm = page.getByRole('dialog',{name:'執行タスクの完了と執行額の確定'});
  await button(confirm,'すべて予定額を反映').click();
  await button(confirm,'執行額を確定してタスク完了').click();
  await obic(page).click();
  await expect(difference).toContainText('-2');
  const adjust = button(budget(page),'差異を突合調整行として反映');
  await adjust.click();
  await expect(obic(page)).toHaveText('OBIC突合');
  await expect(difference).toContainText('一致');
  const saved = () => page.evaluate(() => MockHub.state.reservationBudget.executions.filter(row=>row.adjustment==='obic')
    .map(row=>[row.am,row.aa]));
  expect(await saved()).toEqual([['2027-10',20000]]);
  await adjust.click();
  await expect(budget(page).getByRole('status')).toContainText('すでに全カードがOBIC実績と一致しています');
  expect(await saved()).toEqual([['2027-10',20000]]);
  await page.reload();
  await button(page,'予算').click();
  await obic(page).click();
  expect(await saved()).toEqual([['2027-10',20000]]);
  await budget(page).getByLabel('B-104のOBIC会計実績（万円）').fill('1144');
  await budget(page).getByLabel('B-104のOBIC会計実績（万円）').press('Tab');
  await expect(obic(page)).toHaveText('OBIC突合（差異 1）');
});

test('trial changes, immutable snapshots and history persist without touching live tasks',async ({page})=>{
  test.setTimeout(70000);
  await openBudget(page);
  const screen = budget(page);
  await button(screen,'版比較・履歴').click();
  const versions = screen.locator('[data-budget-history]');
  await expect(versions).toContainText('期初承認版');
  const saved = () => page.evaluate(() => MockHub.reservationBudget.snapshots().filter(row=>row.mode==='trial'));
  const original = () => page.evaluate(() => ({
    pa:MockHub.state.reservationBudget.executions.find(row=>row.id==='E-009').pa,
    tasks:MockHub.state.rows.length,
    actual:MockHub.reservationBudget.obicActual('B-104'),
  }));
  const before = await original();
  await button(screen,'試算モードで編集').click();
  await expect(screen.locator('[data-budget-mode-note]')).toBeVisible();
  const row = screen.locator('[data-exec-id="E-009"]');
  await expect(button(row,'タスク完了で確定')).toBeDisabled();
  await row.locator('[data-exec-field="pa"]').fill('130');
  await row.locator('[data-exec-field="pa"]').press('Tab');
  await button(screen,'Excel / CSV一括登録').click();
  const dialog=screen.getByRole('dialog');
  await dialog.getByLabel('CSVまたはExcelから貼り付け').fill('L-104A,架空の試算追加,取引先,2028-02,3');
  await button(dialog,'一括登録').click();
  await expect(dialog.getByRole('status')).toContainText('1件を登録');
  await button(dialog,'閉じる').click();
  await button(screen,'版比較・履歴').click();
  await expect(screen.locator('[data-trial-change="E-009"]')).toContainText('130');
  await expect(screen.locator('[data-trial-change]').filter({hasText:'架空の試算追加'})).toContainText('追加');
  await expect(versions.getByRole('table',{name:'変更履歴'}).locator('tbody tr').first()).toContainText('130');
  await button(screen,'スナップショット保存').click();
  await expect(versions.locator('[data-budget-snapshot]')).toHaveCount(3);
  const snapshot = await saved();
  expect(snapshot).toHaveLength(1);
  await obic(page).click();
  await expect(button(screen,'差異を突合調整行として反映')).toBeDisabled();
  expect(await page.evaluate(() => MockHub.updateIssue(822,{status:'完了'}))).toBe(false);
  await screen.getByLabel('登録区分').selectOption('live');
  expect(await original()).toEqual(before);
  await page.reload();
  await button(page,'予算').click();
  await button(screen,'版比較・履歴').click();
  await expect(screen.locator('[data-trial-change="E-009"]')).toContainText('130');
  expect(await saved()).toEqual(snapshot);
  await page.locator('#actor').selectOption('佐藤 花子');
  await expect(button(screen,'スナップショット保存')).toBeDisabled();
  await expect(versions.locator('[data-budget-snapshot]')).toHaveCount(2);
  await obic(page).click();
  await expect(button(screen,'差異を突合調整行として反映')).toBeDisabled();
});
