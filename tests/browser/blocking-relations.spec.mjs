import { expect, test } from '@playwright/test';

test('adds a blocker in the issue and preserves its direction after reloading', async ({ page }) => {
  test.setTimeout(60_000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/?issue=7102');
  await page.getByRole('button', { name: '関連タスク', exact: true }).click();
  const incoming = page.getByRole('combobox', { name: 'このタスクの完了を妨げているタスク', exact: true });
  const blocker = '7101';
  await incoming.selectOption(blocker);
  await page.locator('[data-block-add="in"]').click();
  await expect(page.locator(`[data-block-remove="${blocker}:7102"]`)).toBeVisible();
  await expect(page.locator('.im-panel').getByRole('button', { name: /ブロック中.*#7101/ })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: '関連タスク', exact: true }).click();
  await page.locator(`[data-block-remove="${blocker}:7102"]`).click();
  await expect(page.locator(`[data-block-remove="${blocker}:7102"]`)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('shows the block on Home and opens its reason from the Gantt row', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  await page.getByRole('button', { name: 'カレンダー', exact: true }).click();
  await page.evaluate(() => window.MockHub.editBlockRelation(7101, 7102));
  await expect(page.locator('[data-v59-entry][title*="ブロック中"][title*="#7101"]').first()).toBeVisible();
  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  const lock = page.locator('[data-block-details="7102"]');
  await page.locator('#fpCollapse').click();
  await page.locator('#blockFilter').selectOption('blocked');
  await expect(lock).toBeVisible();
  await page.locator('#blockFilter').selectOption('blocking');
  await expect(lock).toHaveCount(0);
  await page.locator('#blockFilter').selectOption('');
  await page.locator('#colBtn').click();
  const schedule = page.locator('[data-relation-display="schedule"]');
  const blocks = page.locator('[data-relation-display="blocks"]');
  const blockLines = page.locator('#depg path[style*="stroke-dasharray"]');
  await blocks.locator('..').click();
  await expect(schedule).toBeChecked();
  await expect(blockLines).toHaveCount(0);
  await blocks.locator('..').click();
  await expect(blockLines.first()).toBeAttached();
  await page.locator('#colBtn').click();
  await expect(page.locator('#pop.show')).toHaveCount(0);
  await lock.click();
  await expect(page.getByRole('heading', { name: 'ブロック関係', exact: true })).toBeVisible();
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

test('publishing a draft relation resolves a provisional ID reused in live data', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  const ids = await page.evaluate(() => {
    const hub = window.MockHub;
    const target = hub.addIssue({ p: 1, subject: 'ブロック先' });
    const baseRows = hub.state.rows.map(row => ({ ...row }));
    const baseBlockRelations = hub.state.blockRelations.slice();
    const live = hub.addIssue({ p: 1, subject: '後から作成した本登録' });
    hub.editBlockRelation(target.id, live.id);
    hub.state.workingPlans[hub.who()] = {
      rows: [...baseRows, { ...live, subject: '仮登録で作成したブロック元', isNew: true }],
      baseRows, baseBlockRelations,
      blockRelations: [...baseBlockRelations, { type: 'blocks', from: live.id, to: target.id }]
    };
    hub.save();
    return { target: target.id, live: live.id };
  });
  await page.reload();
  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  await page.locator('[data-mode="draft"]').click();
  await page.locator('#review').click();
  await page.getByRole('button', { name: '選んだ変更を本登録', exact: true }).click();
  const edges = await page.evaluate(({ target, live }) => {
    const { rows, blockRelations } = window.MockHub.state;
    const draft = rows.find(row => row.subject === '仮登録で作成したブロック元');
    return {
      draft: draft?.id,
      preserved: blockRelations.some(edge => edge.from === target && edge.to === live),
      added: blockRelations.some(edge => edge.from === draft?.id && edge.to === target)
    };
  }, ids);
  expect(edges.draft).toBeGreaterThan(ids.live);
  expect(edges).toMatchObject({ preserved: true, added: true });
});
