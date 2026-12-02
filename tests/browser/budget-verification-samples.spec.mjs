import { expect, test } from '@playwright/test';

const project = '庁舎改修プロジェクト';
const targetProject = '庁舎改修・翌年度コピー先';
const dialogFor = page => page.locator('#mgDialog');
const closeDialog = page => dialogFor(page).locator('footer').getByRole('button', { name: '閉じる', exact: true }).click();
const taskTab = page => page.getByRole('button', { name: 'タスク', exact: true }).click();
const versionName = (page, name) => page.locator('#tbl').getByRole('button', { name, exact: true });
const marker = (page, name) => page.locator('#tl').getByRole('button', { name: name + 'のユニット単票を開く', exact: true });
const unitBudget=dialog=>dialog.getByRole('button',{name:'予算カード・集計'}).click();
const metric = (dialog, column) => dialog.getByRole('row', { name: /^配下合計/ }).locator('td').nth(column);

async function budgetSheet(page, name) {
  await page.getByRole('button', { name: '予実表', exact: true }).click();
  const dialog = dialogFor(page);
  await dialog.getByLabel('対象ユニット').selectOption({ label: project + ' · ' + name });
  return dialog;
}

test('sample comparison opens current, saved draft, approval and legacy from the documented controls', async ({ page }) => {
  test.setTimeout(110_000);
  await page.goto('/');
  await taskTab(page);
  const dialog = dialogFor(page);
  await marker(page, '庁舎改修・予算比較').click();
  await unitBudget(dialog);
  await expect(metric(dialog, 0)).toHaveText('5,000,000円');
  await expect(metric(dialog, 1)).toHaveText('4,800,000円');
  await closeDialog(page);
  await budgetSheet(page, '庁舎改修・予算比較');
  await dialog.getByRole('button', { name: '予算版を比較' }).click();
  await dialog.getByLabel('比較元').selectOption({ label: '承認 · 承認・庁舎改修' });
  await expect(dialog.locator('[data-revision-result]')).toContainText('配下合計 -200,000円');
  await closeDialog(page);
  async function world(name) {
    await page.locator('#worldBtn').click();
    await page.getByRole('button', { name }).click();
  }
  await world(/ドラフト「庁舎改修・内装190万円案」/);
  await marker(page, '庁舎改修・予算比較').click();
  await unitBudget(dialog);
  await expect(metric(dialog, 1)).toHaveText('4,900,000円');
  await closeDialog(page);
  await world(/履歴「承認・庁舎改修」/);
  await marker(page, '庁舎改修・当初予算比較').click();
  await unitBudget(dialog);
  await expect(metric(dialog, 1)).toHaveText('5,000,000円');
  await dialog.getByRole('button', { name: '内装の概算', exact: true }).click();
  await expect(dialog.getByRole('link', { name: '外部資料' })).toHaveAttribute('href', 'https://example.invalid/verification-budget/interior-approval');
  await dialog.getByRole('button', { name: '← 戻る' }).click();
  await expect(dialog.getByRole('heading', { name: /当初予算比較/ })).toBeVisible();
  await closeDialog(page);
  await world(/履歴「旧履歴・庁舎改修/);
  await versionName(page, '庁舎改修・当初予算比較').click();
  await unitBudget(dialog);
  await expect(metric(dialog, 1)).toHaveText('記録なし');
  await closeDialog(page);
  await page.locator('#actor').selectOption('田中 直樹');
  await expect(versionName(page, '庁舎改修・予算比較')).toHaveCount(0);
  await page.locator('#worldBtn').click();
  await expect(page.getByRole('button', { name: /履歴「承認・庁舎改修」|履歴「旧履歴・庁舎改修/ })).toHaveCount(0);
  await page.goto('/?issue=8850');
  await expect(page.locator('#issueModal')).toHaveAttribute('aria-hidden', 'true');
});

test('sample copy uses the next-year destination and strips the source approval, file and actuals', async ({ page }) => {
  test.setTimeout(110_000);
  await page.goto('/?issue=8855');
  await expect(page.locator('#imTitle')).toHaveValue('【翌年度コピー】改修案の確定');
  await expect(page.locator('[data-issue-state]')).toHaveText('完了');
  await expect(page.getByText(/架空の旧決裁番号 OLD-GANTT-005/)).toBeVisible();
  await page.locator('#imCloseFoot').click();
  await taskTab(page);
  const dialog = await budgetSheet(page, '翌年度コピー元');
  await dialog.getByRole('button', { name: '翌年度コピー用の概算', exact: true }).click();
  await expect(dialog.getByRole('link', { name: '架空の決裁資料' })).toHaveAttribute('href', /OLD-GANTT-005/);
  await expect(dialog.getByRole('button', { name: '案件固有の証憑-OLD-GANTT-005.txt', exact: true })).toBeVisible();
  await dialog.getByRole('button', { name: '← 戻る' }).click();
  await dialog.getByRole('button', { name: '案件テンプレート' }).click();
  await dialog.getByLabel('範囲').selectOption('version');
  await dialog.getByLabel('元の対象').selectOption({ label: '翌年度コピー元' });
  await dialog.getByLabel(/翌年度コピー用の概算 ·/).check();
  await dialog.getByLabel('テンプレート名').fill('確認用の翌年度コピー');
  await dialog.getByRole('button', { name: '編集用コピーを保存' }).click();
  await dialog.getByLabel('作成先プロジェクト').selectOption({ label: targetProject });
  await dialog.getByLabel('基準日', { exact: true }).fill('2027-11-05');
  await dialog.getByLabel('会計年度').fill('2027');
  await dialog.locator('[name="connect-8858"]').selectOption('8858');
  await dialog.getByRole('button', { name: '新規作成', exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.reload();
  const result = await page.evaluate(name => {
    const { state } = window.MockHub;
    const projectId = state.projects.find(project => project.name === name).id;
    const copied = state.rows.filter(row => row.p === projectId);
    const parent = copied.find(row => row.subject.includes('改修案の確定'));
    const child = copied.find(row => row.subject.includes('現地の数量確認'));
    const review = copied.find(row => row.subject.includes('見積の確認'));
    const card = state.budgetCards.find(row => row.projectId === projectId);
    return { newIds: copied.every(row => row.id >= 9001), dated: parent.s, link: child.parent === parent.id,
      precedence: state.relations.some(([from, to]) => from === parent.id && to === child.id),
      block: state.blockRelations.some(edge => edge.from === child.id && edge.to === review.id),
      external: state.blockRelations.some(edge => edge.from === 8858 && edge.to === child.id),
      oldOriginal: state.rows.find(row => row.id === 8855).status,
      newOriginal: parent.status, newDone: parent.done, description: parent.desc,
      amount: card.amount, decision: card.decisionUrl, files: card.files.length,
      actual: state.payments.some(payment => copied.some(row => row.id === payment.issueId)) };
  }, targetProject);
  expect(result).toEqual({ newIds: true, dated: '2027-11-05', link: true, precedence: true, block: true, external: true,
    oldOriginal: '完了', newOriginal: '新規', newDone: 0, description: '', amount: 400000, decision: '', files: 0, actual: false });
  const copiedId = await page.evaluate(name => {
    const { state } = window.MockHub;
    const target = state.projects.find(row => row.name === name);
    return state.rows.find(row => row.p === target.id && row.subject.includes('改修案の確定')).id;
  }, targetProject);
  await page.goto('/?issue=' + copiedId);
  await page.locator('#imTitle').fill('コピー先だけの件名');
  await page.locator('#imSave').click();
  await page.reload();
  await expect(page.locator('#imTitle')).toHaveValue('コピー先だけの件名');
  await page.goto('/?issue=8855');
  await expect(page.locator('#imTitle')).toHaveValue('【翌年度コピー】改修案の確定');
});

test('sample monthly maintenance retains six actuals and totals 132万円 after October', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  await taskTab(page);
  const dialog = await budgetSheet(page, '月次保守・改定前');
  const open = () => dialog.getByRole('button', { name: '月次保守', exact: true }).click();
  await open();
  const report = dialog.locator('[data-recurring-report]');
  await expect(report).toContainText('年枠 1,200,000円');
  await expect(report).toContainText('月別見込計 1,200,000円');
  await expect(report).toContainText('確定実績計 600,000円');
  await dialog.getByRole('button', { name: '開始月を指定して改定' }).click();
  await dialog.getByLabel('改定の開始月').selectOption('10');
  await dialog.getByLabel('月額（円）').fill('120000');
  await dialog.getByRole('button', { name: '改定を保存' }).click();
  await dialog.getByRole('button', { name: '再生成' }).click();
  await expect(report.locator('tbody tr')).toHaveCount(12);
  await expect(report).toContainText('月別見込計 1,320,000円');
  await expect(report).toContainText('確定実績計 600,000円');
  await page.reload();
  await taskTab(page);
  await budgetSheet(page, '月次保守・改定前');
  await open();
  await expect(report.locator('tbody tr')).toHaveCount(12);
  await expect(report).toContainText('月別見込計 1,320,000円');
  await expect(report).toContainText('確定実績計 600,000円');
});

test('sample payment is linked to the existing ticket and the empty child accepts a card', async ({ page }) => {
  test.setTimeout(115_000);
  await page.goto('/');
  await taskTab(page);
  const dialog = dialogFor(page);
  await marker(page, '支払紐づけ・操作前').click();
  for (const [id, title] of [[8870, '改修作業の親'], [8871, '設備取り付けの子']]) {
    await dialog.locator(`.mg-summary-task-bar[data-gantt-issue="${id}"]`).click();
    await expect(page.locator('#imTitle')).toHaveValue('【支払紐づけ】' + title);
    await page.locator('#issueModal').getByRole('button',{name:'← 戻る'}).click();
  }
  await dialog.locator('[data-summary-link="8872"]').click();
  const editor = dialog.locator('[data-summary-payment-editor]');
  await editor.getByLabel(/カードA・設備支払/).check();
  await editor.getByLabel(/カードB・内装支払/).check();
  await editor.getByRole('button', { name: '紐づけを保存' }).click();
  await unitBudget(dialog);
  await expect(metric(dialog, 2)).toHaveText('0円');
  await dialog.getByRole('button', { name: '支払紐づけ・期日なしの子', exact: true }).first().click();
  await unitBudget(dialog);
  await dialog.getByRole('button', { name: '予算カードを追加', exact: true }).click();
  await dialog.getByLabel('カード名').fill('期日なしの確認用カード');
  await dialog.getByLabel('直接見込額（円）').fill('0');
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(metric(dialog, 1)).toHaveText('0円');
  await dialog.getByRole('button', { name: '← 戻る' }).click();
  await closeDialog(page);
  const child = page.locator('#tl [data-bar="8871"]');
  await child.scrollIntoViewIfNeeded();
  const { x, y, width, height } = await child.boundingBox();
  await page.mouse.move(x + width / 2, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + width / 2 + 30, y + height / 2, { steps: 4 });
  await page.mouse.up();
  await expect(page.locator('#issueModal')).toHaveAttribute('aria-hidden', 'true');
  expect(await page.evaluate(() => window.MockHub.state.rows.find(row => row.id === 8871).d)).not.toBe('2026-11-24');
  await page.goto('/?issue=8872');
  await page.getByRole('button', { name: '関連タスク', exact: true }).click();
  const payment = page.getByRole('region', { name: '支払', exact: true });
  await expect(payment).toContainText('総額 3,000,000円');
  await expect(payment).toContainText('カードA・設備支払　配分 2,000,000円');
  await expect(payment).toContainText('カードB・内装支払　配分 1,000,000円');
  expect(await page.evaluate(() => window.MockHub.state.rows.filter(row => row.id === 8872).length)).toBe(1);
});

test('migrates an existing browser save once and leaves subsequent edits intact', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const hub = window.MockHub, state = hub.state;
    const prefix = 'sample-budget-verification-';
    const sampleIds = new Set(state.rows.filter(row => row.id >= 8850 && row.id <= 8872).map(row => row.id));
    const sampleVersions = new Set(state.rows.filter(row => sampleIds.has(row.id)).map(row => row.v).filter(Boolean));
    const children = state.versions.filter(row => sampleVersions.has(row.parentVersionId)).map(row => row.id);
    children.forEach(id => sampleVersions.add(id));
    state.rows = state.rows.filter(row => !sampleIds.has(row.id));
    state.versions = state.versions.filter(row => !sampleVersions.has(row.id));
    state.projects = state.projects.filter(row => row.name !== '庁舎改修・翌年度コピー先');
    state.histories = state.histories.filter(row => !row.id.startsWith(prefix));
    state.drafts = state.drafts.filter(row => !row.id.startsWith(prefix));
    state.budgetCards = state.budgetCards.filter(row => !row.id.startsWith(prefix));
    state.entries = state.entries.filter(row => !row.uid?.startsWith(prefix));
    state.payments = state.payments.filter(row => !sampleIds.has(row.issueId));
    state.relations = state.relations.filter(([from, to]) => !sampleIds.has(from) && !sampleIds.has(to));
    state.blockRelations = state.blockRelations.filter(row => !sampleIds.has(row.from) && !sampleIds.has(row.to));
    delete state.recurringBudgets;
    delete state.budgetVerificationSamplesVersion;
    hub.addIssue({ p: 1, subject: '先に保存していた利用者タスク' });
  });
  await page.reload();
  await page.evaluate(() => {
    const hub = window.MockHub;
    hub.updateIssue(8850, { subject: '利用者が編集した見積サンプル' });
  });
  await page.reload();
  const after = await page.evaluate(() => {
    const hub = window.MockHub, state = hub.state;
    return { version: state.budgetVerificationSamplesVersion, samples: state.rows.filter(row => row.id === 8850).map(row => row.subject),
      originals: state.rows.filter(row => row.subject === '先に保存していた利用者タスク').length,
      months: state.recurringBudgets[0].cardIds.length,
      one: hub.payments.read(8801).amount, split: state.payments.find(row => row.issueId === 8811).allocations.length };
  });
  expect(after).toEqual({ version: 1, samples: ['利用者が編集した見積サンプル'], originals: 1, months: 12, one: 3000000, split: 3 });
});
