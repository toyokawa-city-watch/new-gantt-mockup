import { expect, test } from '@playwright/test';

test('keeps an empty version estimate isolated in a history and a working draft', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  const ids = await page.evaluate(() => {
    const hub = window.MockHub;
    const version = hub.addVersion({ p: 1, name: '庁舎改修の概算' });
    const card = hub.budgets.saveCard('live', {
      name: '工事の概算', amount: 5000000, fiscalYear: 2026, versionId: version.id
    });
    return { version: version.id, card: card.id };
  });
  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  await page.locator('#mgSavePlan').click();
  await page.locator('.mg-field input[name="name"]').fill('庁舎改修の固定版');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await page.evaluate(({ version, card }) => {
    const hub = window.MockHub;
    hub.updateVersion(version, { name: '庁舎改修 第1期' });
    const estimate = hub.budgets.read({ type: 'live' }).cards.find(item => item.id === card);
    hub.budgets.saveCard('live', { ...estimate, amount: 4800000 }, card);
  }, ids);
  await page.locator('[data-mode="draft"]').click();
  await page.evaluate(({ card }) => {
    const hub = window.MockHub;
    const estimate = hub.budgets.read({ type: 'working' }).cards.find(item => item.id === card);
    hub.budgets.saveCard('working', { ...estimate, amount: 4900000 }, card);
  }, ids);
  await page.reload();
  const read = () => page.evaluate(({ version, card }) => {
    const hub = window.MockHub;
    const id = hub.state.histories.find(record => record.name === '庁舎改修の固定版').id;
    return [{ type: 'live' }, { type: 'working' }, { type: 'history', id }].map(options => {
      const { versions, cards } = hub.budgets.read(options);
      return [versions.find(item => item.id === version)?.name, cards.find(item => item.id === card)?.amount];
    });
  }, ids);
  const current = ['庁舎改修 第1期', 4800000];
  const fixed = ['庁舎改修の概算', 5000000];
  expect(await read()).toEqual([current, ['庁舎改修 第1期', 4900000], fixed]);
  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  await page.locator('[data-mode="draft"]').click();
  await expect(page.locator('#draftcount')).toContainText('予算カード1');
  await page.locator('#worldBtn').click();
  await page.getByRole('button', { name: /履歴「庁舎改修の固定版」/ }).click();
  await page.locator('#mgLoadPlan').click();
  await expect(page.locator('#mgDialog input[name="replace"]')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.locator('#worldBtn').click();
  await page.locator('[data-world="draft"]').click();
  await page.locator('#discard').click();
  await page.locator('#mgDialog').getByRole('button', { name: '破棄', exact: true }).click();
  expect(await read()).toEqual([current, current, fixed]);
});

test('publishing a new draft version retains its pending estimate under the published ID', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  await page.locator('[data-mode="draft"]').click();
  const cardId = await page.evaluate(() => {
    const hub = window.MockHub;
    hub.state.workingPlans[hub.who()].versions.push({ id: -1, p: 1, name: '次の改修', isNew: true });
    return hub.budgets.saveCard('working', {
      name: '見積', versionId: -1, fiscalYear: 2026, amount: 4900000
    }).id;
  });
  await expect(page.locator('#draftcount')).toContainText('予算カード1');
  await page.locator('#review').click();
  await page.getByRole('button', { name: '選んだ変更を本登録', exact: true }).click();
  await page.reload();
  const actual = await page.evaluate(id => {
    const hub = window.MockHub;
    const live = hub.budgets.read({ type: 'live' });
    const draft = hub.budgets.read({ type: 'working' });
    return {
      publishedId: live.versions.find(version => version.name === '次の改修')?.id,
      current: live.cards.find(card => card.id === id),
      pending: draft.cards.find(card => card.id === id)
    };
  }, cardId);
  expect(actual.publishedId).toBeGreaterThan(0);
  expect(actual.current).toBeUndefined();
  expect(actual.pending).toMatchObject({ versionId: actual.publishedId, amount: 4900000 });
});
