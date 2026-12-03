import { openUnitBudgetTools } from './budget-tools.mjs';
import { readFile } from 'node:fs/promises';
import { expect, test } from '@playwright/test';

test('copies a project budget template with fresh IDs and a selected external dependency', async ({ page }) => {
  test.setTimeout(70_000);
  await page.goto('/');
  const fixture = await page.evaluate(() => {
    const hub = window.MockHub;
    const version = hub.addVersion({ p: 1, name: '雛形の年度事業' });
    const root = hub.addIssue({ p: 1, v: version.id, subject: '再利用の親', s: '2027-04-01', status: '完了', done: 100 });
    const child = hub.addIssue({ p: 1, v: version.id, subject: '再利用の子', d: '2027-04-03', parent: root.id });
    const external = hub.addIssue({ p: 1, subject: '本年度の外部依存' });
    const next = hub.addIssue({ p: 4, subject: '翌年度の外部依存' });
    hub.state.workingPlans[hub.who()] = { rows: [{ id: next.id + 1, p: 1, isNew: true, subject: '作業中の仮登録' }] };
    hub.editBlockRelation(external.id, root.id);
    hub.state.relations.push([root.id, child.id]);
    hub.budgets.saveCard('live', { versionId: version.id, fiscalYear: 2027, amount: 5000000, name: '雛形の概算',
      decisionUrl: 'https://example.invalid/old-approval' });
    return { version: version.id, parent: root.id, outer: external.id, next: next.id, draftId: next.id + 1 };
  });
  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  await openUnitBudgetTools(page, fixture.version);
  const dialog = page.locator('#mgDialog');
  await dialog.getByLabel('対象ユニット').selectOption(String(fixture.version));
  await dialog.getByRole('button', { name: '案件テンプレート' }).click();
  await dialog.getByLabel('範囲').selectOption('version');
  await dialog.getByLabel('元の対象').selectOption(String(fixture.version));
  await dialog.getByLabel(/雛形の概算/).check();
  await dialog.getByLabel('テンプレート名').fill('翌年度へ再利用');
  await dialog.getByRole('button', { name: '編集用コピーを保存' }).click();
  await dialog.getByLabel('作成先プロジェクト').selectOption('4');
  await dialog.getByLabel('基準日', { exact: true }).fill('2028-04-01');
  await dialog.getByLabel('会計年度').fill('2028');
  await dialog.getByLabel('概算の初期単価（円／時間）').fill('4200');
  await dialog.locator(`[name="connect-${fixture.outer}"]`).selectOption(String(fixture.next));
  await dialog.getByRole('button', { name: '新規作成', exact: true }).click();
  await expect(dialog).not.toBeVisible();
  await page.reload();
  const copy = await page.evaluate(({ parent, next, draftId }) => {
    const { state } = window.MockHub;
    const root = state.rows.find(row => row.p === 4 && row.subject === '再利用の親');
    const child = state.rows.find(row => row.p === 4 && row.subject === '再利用の子');
    const card = state.budgetCards.find(row => row.versionId === root.v);
    return {
      status: root.status, done: root.done, start: root.s, end: child.d, internal: child.parent === root.id &&
        state.relations.some(([from, to]) => from === root.id && to === child.id),
      external: state.blockRelations.some(edge => edge.from === next && edge.to === root.id),
      draftPreserved: !state.rows.some(row => row.id === draftId) &&
        state.workingPlans[state.actor]?.rows.some(row => row.id === draftId && row.subject === '作業中の仮登録'),
      sourceStatus: state.rows.find(row => row.id === parent).status,
      amount: card.amount, fiscalYear: card.fiscalYear, decisionUrl: card.decisionUrl, rate: card.templateUnitRate
    };
  }, fixture);
  expect(copy).toEqual({ status: '新規', done: 0, start: '2028-04-01', end: '2028-04-03',
    internal: true, external: true, draftPreserved: true, sourceStatus: '完了', amount: 5000000, fiscalYear: 2028, decisionUrl: '', rate: 4200 });
});

test('compares approved and revised budgets without replacing the saved point in time', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  const ids = await page.evaluate(() => {
    const hub = window.MockHub;
    const version = hub.addVersion({ p: 1, name: '光回線設備の更新の比較' });
    const card = hub.budgets.saveCard('live', {
      name: '工事の概算', versionId: version.id, fiscalYear: 2027, amount: 5000000
    });
    return { versionId: version.id, cardId: card.id };
  });
  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  const dialog = page.locator('#mgDialog');
  async function compare() {
    await openUnitBudgetTools(page, ids.versionId);
    await dialog.getByLabel('対象ユニット').selectOption(String(ids.versionId));
    await dialog.getByRole('button', { name: '予算版を比較' }).click();
  }
  async function save(stage, label) {
    await dialog.getByRole('button', { name: '現在を予算版として保存' }).click();
    await dialog.getByLabel('段階').selectOption(stage);
    await dialog.getByLabel('版の名前').fill(label);
    await dialog.getByLabel('変更理由').fill('部材の見積を確認');
    await dialog.getByRole('button', { name: '保存', exact: true }).click();
  }
  await compare();
  await save('approval', '光回線設備の更新の承認版');
  await expect(dialog.getByRole('heading', { name: '光回線設備の更新の承認版' })).toBeVisible();
  await page.evaluate(({ versionId, cardId }) => {
    const hub = window.MockHub;
    hub.updateVersion(versionId, { name: '光回線設備の更新の比較（改名後）' });
    const card = hub.budgets.read({ type: 'live' }).cards.find(item => item.id === cardId);
    hub.budgets.saveCard('live', { ...card, amount: 4800000 }, cardId);
  }, ids);
  await page.reload();
  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  await compare();
  const result = dialog.locator('[data-revision-result]');
  await expect(result).toContainText('配下合計 -200,000円');
  await expect(result).toContainText('光回線設備の更新の比較 #');
  await expect(result).toContainText('光回線設備の更新の比較（改名後）');
  await expect(result).toContainText('部材の見積を確認');
  await save('revision', '光回線設備の更新の修正予算');
  await dialog.getByLabel('比較元').selectOption({ label: '承認 · 光回線設備の更新の承認版' });
  await dialog.getByLabel('比較先').selectOption({ label: '修正予算 · 光回線設備の更新の修正予算' });
  await expect(result).toContainText('配下合計 -200,000円');
});

test('keeps an empty version estimate isolated in a history and a working draft', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  const ids = await page.evaluate(() => {
    const hub = window.MockHub;
    const version = hub.addVersion({ p: 1, name: '光回線設備の更新の概算' });
    const card = hub.budgets.saveCard('live', {
      name: '工事の概算', amount: 5000000, fiscalYear: 2027, versionId: version.id
    });
    return { version: version.id, card: card.id };
  });
  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  await page.locator('#mgSavePlan').click();
  await page.locator('.mg-field input[name="name"]').fill('光回線設備の更新の固定版');
  await page.getByRole('button', { name: '保存', exact: true }).click();
  await page.evaluate(({ version, card }) => {
    const hub = window.MockHub;
    hub.updateVersion(version, { name: '光回線設備の更新 第1期' });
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
    const id = hub.state.histories.find(record => record.name === '光回線設備の更新の固定版').id;
    return [{ type: 'live' }, { type: 'working' }, { type: 'history', id }].map(options => {
      const { versions, cards } = hub.budgets.read(options);
      return [versions.find(item => item.id === version)?.name, cards.find(item => item.id === card)?.amount];
    });
  }, ids);
  const current = ['光回線設備の更新 第1期', 4800000];
  const fixed = ['光回線設備の更新の概算', 5000000];
  expect(await read()).toEqual([current, ['光回線設備の更新 第1期', 4900000], fixed]);
  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  await page.locator('[data-mode="draft"]').click();
  await expect(page.locator('#draftcount')).toContainText('予算カード1');
  await page.locator('#worldBtn').click();
  await page.getByRole('button', { name: /履歴「光回線設備の更新の固定版」/ }).click();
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
      name: '見積', versionId: -1, fiscalYear: 2027, amount: 4900000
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
  await page.goto('/', { timeout: 30_000 });
  await page.evaluate(() => {
    const hub = window.MockHub;
    const parent = hub.addVersion({ p: 1, name: '光回線設備の更新の予算' });
    hub.budgets.saveCard('live', { name: '親の概算', versionId: parent.id, fiscalYear: 2027, amount: 5000000 });
  });
  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  const dialog = page.locator('#mgDialog');
  const parentRow = page.locator('#tbl tr.version').filter({ hasText: '光回線設備の更新の予算' });
  const menu = async (row, name) => {
    const anchor = row.locator('[data-tw]');
    await anchor.scrollIntoViewIfNeeded();
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await anchor.press('Shift+F10');
    await page.getByRole('menuitem', { name, exact: true }).click();
  };
  const save = () => dialog.getByRole('button', { name: '保存', exact: true }).click();
  const close = () => dialog.locator('footer').getByRole('button', { name: '閉じる', exact: true }).click();
  await page.locator('#mgSavePlan').click();
  await dialog.getByLabel('名前').fill('改修予算の固定版');
  await save();
  await menu(parentRow, '子ユニットを追加');
  await dialog.getByLabel('名前', { exact: true }).fill('設計');
  await save();
  await expect(dialog.getByRole('heading', { name: 'ユニット単票 · 設計' })).toBeVisible();
  await dialog.getByRole('button',{name:'← 戻る'}).click();
  await close();
  await menu(parentRow, '子ユニットを追加');
  await dialog.getByLabel('名前', { exact: true }).fill('施工');
  await save();
  await expect(dialog.getByRole('heading', { name: 'ユニット単票 · 施工' })).toBeVisible();
  await dialog.getByRole('button',{name:'← 戻る'}).click();
  await close();
  const designRow = page.locator('#tbl tr.version').filter({ hasText: '設計' }).filter({ has: page.getByText('設計', { exact: true }) });
  const buildRow = page.locator('#tbl tr.version').filter({ hasText: '施工' }).filter({ has: page.getByText('施工', { exact: true }) });
  const openVersion = async row => {
    await row.locator('[data-gantt-version]').click();
    await dialog.getByRole('button',{name:'予算カード・集計'}).click();
  };
  for (const [row, name, amount] of [[designRow, '設計見積', '3000000'], [buildRow, '施工見積', '1800000'], [buildRow, '予備費', '']]) {
    await openVersion(row);
    await dialog.getByRole('button', { name: '予算カードを追加', exact: true }).click();
    await dialog.getByLabel('カード名').fill(name);
    await expect(dialog.getByLabel('直接見込額（円）')).toHaveCSS('border-top-left-radius', '5px');
    if (amount) await dialog.getByLabel('直接見込額（円）').fill(amount);
    await save();
    await close();
  }
  const openRollup = () => openVersion(parentRow);
  const card = name => dialog.getByRole('button', { name, exact: true }).click();
  await openRollup();
  await card('親の概算');
  await dialog.getByLabel('直接見込額（円）').fill('0');
  await save();
  await close();
  await menu(parentRow, 'ユニットを編集');
  await dialog.getByLabel('親ユニット').selectOption({ label: '設計' });
  await save();
  await expect(dialog.locator('#mgDialogError')).toContainText('循環');
  await dialog.getByRole('button', { name: 'キャンセル', exact: true }).click();
  await expect(dialog.getByRole('heading', { name: 'ユニット単票 · 光回線設備の更新の予算' })).toBeVisible();
  await dialog.getByRole('button',{name:'予算カード・集計'}).click();
  await expect(dialog.locator('.mg-hint')).toHaveText('直接額 0円　配下合計 4,800,000円');
  await expect(dialog.getByRole('row', { name: /予備費/ })).toContainText('未入力');
  await close();
  await page.locator('[data-mode="draft"]').click();
  await openRollup();
  await card('施工見積');
  await dialog.getByLabel('直接見込額（円）').fill('1900000');
  await save();
  await expect(dialog.locator('.mg-hint')).toContainText('4,900,000円');
  await close();
  await page.locator('#worldBtn').click();
  await page.getByRole('button', { name: /履歴「改修予算の固定版」/ }).click();
  await openRollup();
  await expect(dialog.locator('.mg-hint')).toContainText('5,000,000円');
  await expect(dialog.getByRole('button', { name: '設計見積', exact: true })).toHaveCount(0);
  await close();
  await page.locator('#actor').selectOption('渡辺 彩');
  await expect(parentRow).toHaveCount(0);
});

test('opens the same budget and materials from Gantt, the budget sheet, and the issue', async ({ page }) => {
  test.setTimeout(170_000);
  page.setDefaultTimeout(9000);
  page.setDefaultNavigationTimeout(30_000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  const { parentId, cardId } = await page.evaluate(() => {
    const hub = window.MockHub;
    hub.state.projects.find(project => project.id === 1).public = false;
    const version = hub.addVersion({ p: 1, name: '光回線設備の更新' });
    const card = hub.budgets.saveCard('live', { name: '元の工事概算', amount: 5000000, versionId: version.id, fiscalYear: 2027 });
    return { parentId: version.id, cardId: card.id };
  });
  const task = () => page.getByRole('button', { name: 'タスク', exact: true }).click();
  const dialog = page.locator('#mgDialog');
  const gantt = page.locator(`[data-budget-rollup-version="${parentId}"]`);
  const sheet = async () => {
    await openUnitBudgetTools(page, parentId);
    await dialog.getByLabel('対象ユニット').selectOption(String(parentId));
  };
  const cardButton = (name, container = dialog) => container.getByRole('button', { name, exact: true });
  const save = () => dialog.getByRole('button', { name: '保存', exact: true }).click();
  const close = () => dialog.locator('header').getByRole('button', { name: '閉じる', exact: true }).click();
  await task();
  await gantt.click();
  await cardButton('元の工事概算').click();
  await dialog.getByLabel('外部資料URL').fill('https://example.invalid/estimate');
  await cardButton('架空の決裁URLを入力').click();
  await dialog.locator('input[name="budgetFiles"]').setInputFiles({
    name: '架空の見積.txt', mimeType: 'text/plain', buffer: Buffer.from('fictional estimate')
  });
  await expect(cardButton('架空の見積.txt')).toBeVisible();
  await save();
  await page.locator('#mgSavePlan').click();
  await dialog.getByLabel('名前').fill('資料付き固定版');
  await save();
  const { issueId, constructionId } = await page.evaluate(({ parentId, cardId }) => {
    const hub = window.MockHub;
    hub.updateVersion(parentId, { name: '光回線設備の更新 第1期' });
    const card = hub.budgets.read({ type: 'live' }).cards.find(entry => entry.id === cardId);
    hub.budgets.saveCard('live', { ...card, amount: 0 }, cardId);
    const design = hub.addVersion({ p: 1, name: '設計', parentVersionId: parentId });
    const construction = hub.addVersion({ p: 1, name: '施工', parentVersionId: parentId });
    const draftable = hub.budgets.saveCard('live', { name: '施工見積', versionId: construction.id, amount: 1800000, fiscalYear: 2027 });
    hub.budgets.saveCard('live', { name: '設計見積', versionId: design.id, amount: 3000000, fiscalYear: 2027 });
    const issue = hub.addIssue({ p: 1, v: parentId, subject: '見積を確認する' });
    return { issueId: issue.id, constructionId: draftable.id };
  }, { parentId, cardId });
  await expect(gantt).toHaveAccessibleName('光回線設備の更新 第1期の予算集計');
  const total = amount => expect(dialog.locator('[data-budget-rollup] .mg-hint')).toContainText(amount);
  await sheet();
  await total('4,800,000円');
  await cardButton('元の工事概算').click();
  await dialog.getByLabel('根拠').fill('更新した架空の見積根拠');
  await save();
  await gantt.click();
  await cardButton('元の工事概算').click();
  await expect(dialog.getByLabel('根拠')).toHaveValue('更新した架空の見積根拠');
  await close();
  await page.locator(`#tbl .idlink[href*="issue=${issueId}"]`).click();
  await page.locator('#issueModal').getByRole('button', { name: '予算', exact: true }).click();
  await cardButton('元の工事概算', page.locator('.mg-budget-issue')).click();
  await expect(dialog.getByRole('link', { name: '外部資料', exact: true })).toHaveAttribute('href', 'https://example.invalid/estimate');
  await expect(dialog.getByRole('link', { name: '架空の決裁資料', exact: true })).toHaveAttribute('href', /example.invalid\/decision/);
  const downloadEvent = page.waitForEvent('download');
  await cardButton('架空の見積.txt').click();
  const material = await downloadEvent;
  expect(await readFile(await material.path(), 'utf8')).toBe('fictional estimate');
  await close();
  await page.locator('#imCloseFoot').click();
  await page.locator('[data-mode="draft"]').click();
  await page.evaluate(id => {
    const hub = window.MockHub;
    const card = hub.budgets.read({ type: 'working' }).cards.find(entry => entry.id === id);
    hub.budgets.saveCard('working', { ...card, amount: 1900000 }, id);
  }, constructionId);
  await page.reload();
  await task();
  for (const [view, amount] of [['live', '4,800,000円'], ['draft', '4,900,000円'], ['fixed', '5,000,000円']]) {
    if (view === 'draft') await page.locator('[data-mode="draft"]').click();
    if (view === 'fixed') {
      await page.locator('#worldBtn').click();
      await page.getByRole('button', { name: /履歴「資料付き固定版」/ }).click();
    }
    await gantt.click();
    await total(amount);
    await close();
    await sheet();
    await total(amount);
    if (view === 'fixed') {
      await cardButton('元の工事概算').click();
      await expect(dialog.getByLabel('直接見込額（円）')).toBeDisabled();
      await expect(cardButton('架空の見積.txt')).toBeVisible();
    }
    await close();
  }
  const exportPreview = async () => {
    await page.getByRole('button', { name: '書き出し', exact: true }).click();
    await page.locator('#ex-scope').selectOption('all');
    await page.locator('#ex-budget').check();
    return page.locator('#ex-preview');
  };
  await expect(await exportPreview()).toHaveValue(/"totalAmount": 5000000/);
  await expect(page.locator('#ex-preview')).toHaveValue(/架空の見積.txt/);
  await page.locator('#ex-close').click();
  await page.locator('#actor').selectOption('渡辺 彩');
  await expect(gantt).toHaveCount(0);
  await openUnitBudgetTools(page, null);
  await expect(dialog.locator('option').filter({ hasText: '光回線設備の更新' })).toHaveCount(0);
  await expect(cardButton('元の工事概算')).toHaveCount(0);
  await close();
  await expect(await exportPreview()).not.toHaveValue(/元の工事概算|架空の見積.txt|5000000|4800000|4900000/);
  const exportEvent = page.waitForEvent('download');
  await page.locator('#ex-save').click();
  expect(await readFile(await (await exportEvent).path(), 'utf8'))
    .not.toMatch(/元の工事概算|架空の見積.txt|5000000|4800000|4900000/);
  expect(errors).toEqual([]);
});

test('a storage quota failure preserves the current view and the existing working draft', async ({ page }) => {
  test.setTimeout(70_000);
  await page.goto('/');
  const cardId = await page.evaluate(() => {
    const hub = window.MockHub;
    const version = hub.addVersion({ p: 1, name: '容量不足の試験' });
    return hub.budgets.saveCard('live', {
      name: '見積', versionId: version.id, fiscalYear: 2027, amount: 5000000,
      files: [{ name: '架空資料.txt', size: 3, data: 'YWJj' }]
    }).id;
  });
  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  const dialog = page.locator('#mgDialog');
  await page.locator('#mgSavePlan').click();
  await dialog.getByLabel('名前').fill('容量確認用の固定版');
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await page.evaluate(() => {
    window.rejectBudgetDraftWrite = 'any';
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (key, value) {
      if (key === 'new-gantt-municipal-complete-v1') {
        const state = JSON.parse(value);
        const plan = state.workingPlans?.[state.actor];
        if (plan?.budgetCards?.length && (window.rejectBudgetDraftWrite === 'any' || plan.name === window.rejectBudgetDraftWrite)) {
          throw new DOMException('Quota exhausted in fixture', 'QuotaExceededError');
        }
      }
      return original.call(this, key, value);
    };
  });
  await page.locator('[data-mode="draft"]').click();
  await expect(page.locator('#gantt-toast')).toContainText('保存できませんでした');
  await expect(page.locator('#worldName')).toHaveText('現在（本登録）');
  const hasDraft = () => page.evaluate(() => Boolean(window.MockHub.state.workingPlans[window.MockHub.who()]));
  expect(await hasDraft()).toBe(false);
  await page.evaluate(() => { window.rejectBudgetDraftWrite = '容量確認用の固定版'; });
  await page.locator('[data-mode="draft"]').click();
  await page.evaluate(id => {
    const hub = window.MockHub;
    const card = hub.budgets.read({ type: 'working' }).cards.find(item => item.id === id);
    hub.budgets.saveCard('working', { ...card, amount: 4900000 }, id);
  }, cardId);
  await page.locator('#worldBtn').click();
  await page.getByRole('button', { name: /履歴「容量確認用の固定版」/ }).click();
  await page.locator('#mgLoadPlan').click();
  await dialog.locator('input[name="replace"]').check();
  await dialog.getByRole('button', { name: '仮登録へ読み込む', exact: true }).click();
  await expect(dialog.locator('#mgDialogError')).toContainText('保存できませんでした');
  await expect(page.locator('#worldName')).toContainText('履歴');
  const read = () => page.evaluate(id => window.MockHub.budgets.read({ type: 'working' }).cards.find(item => item.id === id)?.amount, cardId);
  expect(await read()).toBe(4900000);
  await dialog.getByRole('button', { name: 'キャンセル', exact: true }).click();
  await page.locator('[data-mode="draft"]').click();
  await page.getByRole('button', { name: 'ホーム', exact: true }).click();
  const opened = await page.evaluate(() => {
    window.rejectBudgetDraftWrite = 'any';
    return window.MockHub.openIssue(1214);
  });
  expect(opened).toBe(false);
  await expect(page.locator('#f-gantt')).not.toHaveClass(/modal-overlay/);
  await expect(page.locator('#f-portal')).not.toHaveAttribute('inert', '');
  await page.reload();
  expect(await read()).toBe(4900000);
});
