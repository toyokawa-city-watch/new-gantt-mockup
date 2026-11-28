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

test('edits the budget hierarchy and aggregates each point in time', async ({ page }) => {
  test.setTimeout(150_000);
  page.setDefaultTimeout(7000);
  await page.goto('/');
  await page.evaluate(() => {
    const hub = window.MockHub;
    const parent = hub.addVersion({ p: 1, name: '庁舎改修の予算' });
    hub.budgets.saveCard('live', { name: '親の概算', versionId: parent.id, fiscalYear: 2026, amount: 5000000 });
  });
  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  const dialog = page.locator('#mgDialog');
  const parentRow = page.locator('#tbl tr.version').filter({ hasText: '庁舎改修の予算' });
  const menu = async (row, name) => {
    await row.locator('.ckcol').click({ button: 'right' });
    await page.getByRole('menuitem', { name, exact: true }).click();
  };
  const save = () => dialog.getByRole('button', { name: '保存', exact: true }).click();
  await page.locator('#mgSavePlan').click();
  await dialog.getByLabel('名前').fill('改修予算の固定版');
  await save();
  await menu(parentRow, '子バージョンを追加');
  await dialog.getByLabel('名前', { exact: true }).fill('設計');
  await save();
  await menu(parentRow, '子バージョンを追加');
  await dialog.getByLabel('名前', { exact: true }).fill('施工');
  await save();
  const designRow = page.locator('#tbl tr.version').filter({ hasText: '設計' }).filter({ has: page.getByText('設計', { exact: true }) });
  const buildRow = page.locator('#tbl tr.version').filter({ hasText: '施工' }).filter({ has: page.getByText('施工', { exact: true }) });
  for (const [row, name, amount] of [[designRow, '設計見積', '3000000'], [buildRow, '施工見積', '1800000'], [buildRow, '予備費', '']]) {
    await menu(row, '予算カードを追加');
    await dialog.getByLabel('カード名').fill(name);
    if (amount) await dialog.getByLabel('直接見込額（円）').fill(amount);
    await save();
  }
  const openRollup = () => menu(parentRow, '予算カード・集計を開く');
  const card = name => dialog.getByRole('button', { name, exact: true }).click();
  const close = () => dialog.locator('footer').getByRole('button', { name: '閉じる', exact: true }).click();
  await openRollup();
  await card('親の概算');
  await dialog.getByLabel('直接見込額（円）').fill('0');
  await save();
  await menu(parentRow, 'バージョンを編集');
  await dialog.getByLabel('親バージョン').selectOption({ label: '設計' });
  await save();
  await expect(dialog.locator('#mgDialogError')).toContainText('循環');
  await dialog.getByRole('button', { name: 'キャンセル', exact: true }).click();
  await openRollup();
  await expect(dialog.locator('.mg-hint')).toHaveText('直接額 0円　配下合計 4,800,000円');
  await expect(dialog.getByRole('row', { name: /予備費/ })).toContainText('未入力');
  await close();
  await page.locator('[data-mode="draft"]').click();
  await openRollup();
  await card('施工見積');
  await dialog.getByLabel('直接見込額（円）').fill('1900000');
  await save();
  await openRollup();
  await expect(dialog.locator('.mg-hint')).toContainText('4,900,000円');
  await close();
  await page.locator('#worldBtn').click();
  await page.getByRole('button', { name: /履歴「改修予算の固定版」/ }).click();
  await openRollup();
  await expect(dialog.locator('.mg-hint')).toContainText('5,000,000円');
  await expect(dialog.getByRole('button', { name: '設計見積', exact: true })).toHaveCount(0);
  await close();
  await page.locator('#actor').selectOption('田中 直樹');
  await expect(parentRow).toHaveCount(0);
});
