import { expect, test } from '@playwright/test';

test('adds a blocker in the issue and preserves its direction after reloading', async ({ page }) => {
  test.setTimeout(60_000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?issue=1214');
  await page.getByRole('button', { name: '関連タスク', exact: true }).click();
  const incoming = page.getByRole('combobox', { name: 'このチケットの完了を妨げているチケット', exact: true });
  const blocker = '2108';
  await incoming.selectOption(blocker);
  await page.locator('[data-block-add="in"]').click();
  await expect(page.locator(`[data-block-remove="${blocker}:1214"]`)).toBeVisible();
  await expect(page.getByRole('button', { name: /ブロック中.*#2108/ })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: '関連タスク', exact: true }).click();
  await page.locator(`[data-block-remove="${blocker}:1214"]`).click();
  await expect(page.locator(`[data-block-remove="${blocker}:1214"]`)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('validates completion in the hub and persists one release notification', async ({ page }) => {
  await page.goto('/');
  const result = await page.evaluate(() => {
    const hub = window.MockHub;
    const add = subject => hub.addIssue({ p: 1, subject, who: hub.who(), requester: hub.who() });
    const first = add('ブロック元 A'), second = add('ブロック元 B'), target = add('ブロック先');
    hub.editBlockRelation(first.id, target.id);
    hub.editBlockRelation(second.id, target.id);
    hub.updateIssue(target.id, { status: '進行中' });
    const refused = hub.updateIssue(target.id, { status: '完了' }) === false;
    hub.updateIssue(first.id, { status: '完了' });
    const afterFirst = (hub.state.journals[target.id] || []).filter(entry => entry.blockRelease).length;
    hub.updateIssue(second.id, { status: '完了' });
    const status = target.status;
    const completed = Boolean(hub.updateIssue(target.id, { status: '完了' }));
    return { target: target.id, refused, afterFirst, status, completed };
  });
  expect(result).toMatchObject({ refused: true, afterFirst: 0, status: '進行中', completed: true });
  await page.reload();
  expect(await page.evaluate(id => window.MockHub.state.journals[id].filter(entry => entry.blockRelease).length, result.target)).toBe(1);
});

test('publishes draft approvals in dependency order', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  const ids = await page.evaluate(() => {
    const hub = window.MockHub;
    const add = subject => hub.addIssue({ p: 1, subject, status: '承認待ち', who: hub.who(), requester: hub.who() });
    // The target has a lower ID, so ordinary row order would try to close it first.
    const target = add('承認するブロック先'), source = add('承認するブロック元');
    hub.editBlockRelation(source.id, target.id);
    return [source.id, target.id];
  });
  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  await page.locator('[data-mode="draft"]').click();
  for (const id of ids) {
    await page.locator(`#f-gantt .idlink[href*="issue=${id}"]`).click();
    await page.getByRole('button', { name: '仮登録で成果を承認', exact: true }).click();
    await page.locator('#imCloseFoot').click();
  }
  expect(await page.evaluate(ids => window.MockHub.state.rows.filter(row => ids.includes(row.id)).map(row => row.status), ids)).toEqual(['承認待ち', '承認待ち']);
  await page.locator('#review').click();
  await page.getByRole('button', { name: '選んだ変更を本登録', exact: true }).click();
  expect(await page.evaluate(ids => window.MockHub.state.rows.filter(row => ids.includes(row.id)).map(row => row.status), ids)).toEqual(['完了', '完了']);
});
