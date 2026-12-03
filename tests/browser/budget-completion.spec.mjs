import { expect, test } from '@playwright/test';

const button = (page, name) => page.getByRole('button', {name, exact:true});
const confirm = page => page.getByRole('dialog', {name:'執行タスクの完了と執行額の確定'});
const resultFor = (page, task) => page.evaluate(id => {
  const hub = MockHub;
  const model = hub.reservationBudget;
  const rows = model.report({year:2027}).cards.find(card => card.id==='B-104');
  return {
    status:hub.state.rows.find(row => row.id===id).status,
    november:rows.totals.months['2027-11'].actual ?? 0,
    future:['2027-12','2028-01','2028-02','2028-03'].reduce((sum,month) => sum + rows.totals.months[month].soft,0),
    closed:model.obicActual('B-104'),
    executions:hub.state.reservationBudget.executions.filter(row => row.taskId===id),
    journals:hub.state.journals[id],
  };
}, task);

test('November drafts and final amounts share the list, task sheet and Gantt completion gate', async ({page}) => {
  test.setTimeout(90000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await button(page,'予算').click();
  await button(page,'執行一覧').click();
  const entry = page.locator('#f-budget [data-exec-id="E-009"]');
  await entry.locator('[data-exec-field="aa"]').fill('121');
  await entry.locator('[data-exec-field="aa"]').press('Tab');
  await expect(entry).toContainText('未確定（下書き済）');
  const before = await resultFor(page,822);
  expect(before.november).toBe(0);
  expect(before.closed).toBe(11410000);
  expect(await page.evaluate(() => MockHub.reservationBudget.report({year:2027}).cards
    .find(row => row.id==='B-104').totals.months['2027-11'].soft)).toBe(1720000);
  expect(await page.evaluate(() => MockHub.updateIssue(822,{status:'完了'}))).toBe(false);
  await entry.getByRole('button',{name:'タスク完了で確定'}).click();
  const modal = confirm(page);
  const amounts = modal.locator('input[type=number]');
  await expect(amounts).toHaveCount(4);
  expect((await amounts.evaluateAll(inputs=>inputs.map(input=>input.value))).sort()).toEqual(['','','','121']);
  await expect(button(modal,'執行額を確定してタスク完了')).toBeDisabled();
  await page.keyboard.press('Escape');

  await entry.getByRole('button',{name:'11月度通信費確認'}).click();
  const sheet = page.locator('#issueModal');
  await expect(sheet.locator('[data-task-budget] [data-exec-id="E-009"]')).toBeVisible();
  await sheet.getByLabel('コメントを入力').fill('保存しないコメント');
  await sheet.getByLabel('状態更新',{exact:true}).selectOption('完了');
  await sheet.locator('#imSave').click();
  await expect(modal).toBeVisible();
  await button(modal,'キャンセル').click();
  expect(await resultFor(page,822)).toEqual(before);
  await sheet.getByLabel('コメントを入力').fill('');
  await sheet.getByLabel('状態更新',{exact:true}).selectOption('');
  await sheet.locator('#imCloseFoot').click();

  await button(page,'タスク').click();
  const ganttStatus = page.locator('#tbl [data-cell="822:status"]');
  await ganttStatus.dblclick();
  await page.locator('[data-set="822:status:完了"]').click({timeout:10000});
  await expect(modal).toBeVisible();
  await button(modal,'すべて予定額を反映').click();
  await modal.locator('input[type=month]').first().fill('2027-10');
  await expect(modal.getByRole('status')).toContainText('月次締済');
  await expect(button(modal,'執行額を確定してタスク完了')).toBeDisabled();
  await modal.locator('input[type=month]').first().fill('2027-11');
  await button(modal,'執行額を確定してタスク完了').click();
  await expect(ganttStatus).toContainText('完了');
  const after = await resultFor(page,822);
  expect(after.november).toBe(1710000);
  expect(after.future).toBe(6840000);
  expect(after.closed).toBe(11410000);
  await page.reload();
  expect(await resultFor(page,822)).toEqual(after);

  await page.evaluate(() => MockHub.openIssue(822,{tab:'budget'}));
  await sheet.getByRole('button',{name:'進行中に戻す',exact:true}).click();
  await expect(sheet).toContainText('下書き済・再確定');
  expect((await resultFor(page,822)).status).toBe('進行中');
  expect((await resultFor(page,822)).executions.every(row=>row.aa!=null)).toBe(true);
  expect(errors).toEqual([]);
});

test('monthly close protects linked dates and adds an auditable open-month correction', async ({page}) => {
  test.setTimeout(75_000);
  await page.goto('/');
  const initial = await page.evaluate(() => {
    const hub = MockHub;
    const initial = hub.reservationBudget.obicActual('B-101');
    const rejected = ['新規','進行中','承認待ち','差し戻し',null,''].map(status => hub.updateIssue(804,{status}));
    hub.updateIssue(804,{id:123456});
    return {initial,rejected,actual:hub.reservationBudget.obicActual('B-101')};
  });
  expect(initial).toEqual({initial:8000000,rejected:Array(6).fill(false),actual:8000000});
  await button(page,'タスク').click();
  const timeline = page.locator('#tlpane');
  await expect.poll(() => timeline.evaluate(pane => pane.scrollLeft)).toBeGreaterThan(0);
  const bar = page.locator('#tl [data-bar="804"]');
  await bar.evaluate(element => {
    const pane = element.closest('#tlpane');
    const viewport = pane.getBoundingClientRect();
    const target = element.getBoundingClientRect();
    pane.scrollLeft += target.left + target.width / 2 - (viewport.left + viewport.width / 2);
    pane.scrollTop += target.top + target.height / 2 - (viewport.top + viewport.height / 2);
  });
  await expect.poll(() => bar.evaluate(element => {
    const {left,top,width,height} = element.getBoundingClientRect();
    return element.contains(document.elementFromPoint(left + width / 2, top + height / 2));
  })).toBe(true);
  const dayWidth = await bar.evaluate(element => parseFloat(getComputedStyle(element.closest('#tl')).getPropertyValue('--day')));
  const {x,y,width,height} = await bar.boundingBox();
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width / 2 + dayWidth * 10, y + height / 2, {steps:5});
  await expect(page.locator('#dragtip')).toContainText('期日 8/4');
  await page.mouse.up();
  const moved = () => page.evaluate(() => ({
    due:MockHub.state.rows.find(row=>row.id===804).d,
    month:MockHub.state.reservationBudget.executions.find(row=>row.id==='E-001').am,
    actual:MockHub.reservationBudget.obicActual('B-101'),
  }));
  await expect.poll(moved).toEqual({due:'2027-08-04',month:'2027-07',actual:8000000});
  await button(page,'予算').click();
  await button(page,'執行一覧').click();
  const row = page.locator('#f-budget [data-exec-id="E-001"]');
  await expect(row.locator('[data-exec-field="aa"]')).toHaveCount(0);
  await row.getByRole('button',{name:'赤黒訂正'}).click();
  const correction = page.getByRole('dialog',{name:'赤黒訂正'});
  await correction.getByLabel('訂正理由').fill('架空の金額訂正');
  await button(correction,'赤黒ペアを起票').click();
  const black = page.locator('#f-budget [data-exec-id]').filter({hasText:'【黒】第1期開発検収'});
  await expect(black).toBeVisible();
  const value = black.locator('[data-exec-field="aa"]');
  await value.fill('810');
  await value.press('Tab');
  await page.reload();
  expect(await page.evaluate(() => MockHub.state.reservationBudget.executions
    .filter(row=>row.correctionOf==='E-001').map(row=>[row.am,row.aa,row.memo]))).toEqual([
      ['2027-11',-8000000,'架空の金額訂正'],['2027-11',8100000,'架空の金額訂正'],
    ]);
});

test('予算タブの数字の意味がホバーとTabで分かり、0件では数字が出ない', async ({ page }) => {
  test.setTimeout(100_000);
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/?issue=822');
  const sheet = page.locator('#issueModal');
  const tabs = sheet.getByRole('group', { name: 'タスク詳細切替' });
  const budget = tabs.getByRole('button', { name: '予算', exact: true });
  const badge = budget.locator('.im-budget-count');
  const tip = sheet.locator('#im-budget-missing-description');
  await expect(badge).toHaveText('4');
  await expect(budget).toHaveAccessibleDescription('執行額未入力 4件');
  await expect(tip).toBeHidden();
  await badge.scrollIntoViewIfNeeded();
  const position = await budget.boundingBox();
  await badge.hover();
  await expect(tip).toBeVisible();
  await expect(tip).toHaveText('執行額未入力 4件');
  expect(await budget.boundingBox()).toEqual(position);

  await page.mouse.move(2, 2);
  await expect(tip).toBeHidden();
  await tabs.getByRole('button', { name: '活動', exact: true }).press('Tab');
  await expect(budget).toBeFocused();
  await expect(tip).toBeVisible();
  await budget.press('Enter');
  await expect(budget).toHaveAttribute('aria-pressed','true');
  await expect(sheet.locator('[data-task-budget]')).toBeVisible();

  await page.goto('/?issue=7102');
  await expect(budget).toHaveText('予算');
  await expect(badge).toHaveCount(0);
  await expect(tip).toHaveCount(0);
  await tabs.getByRole('button', { name: '活動', exact: true }).press('Tab');
  await expect(budget).toBeFocused();
  await budget.click();
  await expect(budget).toHaveAttribute('aria-pressed','true');
  await expect(sheet.locator('[data-issue-executions]')).toContainText('紐づく執行はありません');
});
