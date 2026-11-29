import { expect, test } from '@playwright/test';

const storageKey = 'new-gantt-municipal-complete-v1';
const region = page => page.getByRole('region', { name: '予算カレンダー' });
const openBudget = page => page.getByRole('button', { name: '予算', exact: true }).click();
const project = (matrix, id) => matrix.getByLabel('プロジェクト').selectOption(String(id));
const metric = (matrix, value) => matrix.getByLabel('指標').selectOption(value);
const month = (matrix, value) => matrix.getByRole('button', { name: value + '月', exact: true }).click();
const monthly = matrix => matrix.getByRole('button', { name: '月別へ戻る' }).click();
const row = (matrix, label) => matrix.getByRole('row', { name: label });
const amount = (record, label) => record.getByRole('button', { name: label });

test('shows the comparison samples and source details from the initial budget tab', async ({ page }) => {
  test.setTimeout(110_000);
  page.setDefaultTimeout(12_000);
  await page.goto('/');
  await openBudget(page);
  const matrix = region(page);
  await project(matrix, 4);
  await expect(matrix.getByText('定額保守・改定済み　1,200,000円')).toBeVisible();
  await matrix.getByRole('button', { name: '保守費', exact: true }).click();
  await month(matrix, 10);
  const octoberMaintenance = row(matrix, /定額保守（改定済み）10月/);
  await expect(amount(octoberMaintenance, /日未定 120,000円/)).toBeVisible();
  await monthly(matrix);

  await project(matrix, 8);
  await expect(amount(row(matrix, '委託料'), /10月 3,000,000円/)).toBeVisible();
  await metric(matrix, 'planned');
  await month(matrix, 11);
  await expect(amount(row(matrix, '委託料'), /20日 3,000,000円/)).toBeVisible();
  await metric(matrix, 'actual');
  await amount(row(matrix, '委託料'), /20日 3,000,000円/).click();
  const detail = page.getByRole('dialog', { name: '集計根拠' });
  await expect(detail).toContainText('i-Front');
  await expect(detail).toContainText('マイページ');
  await expect(detail.getByText(/役務月 2026-10/)).toHaveCount(2);
  await detail.getByRole('button', { name: /#8896/ }).first().click();
  await expect(page.locator('#imTitle')).toHaveValue('電子交付 一社一括支払・返金あり');
  await page.locator('#imCloseFoot').click();
  await matrix.getByRole('button', { name: '次の期間' }).click();
  await expect(amount(row(matrix, '委託料'), /3日 -200,000円/)).toBeVisible();
  await monthly(matrix);

  await project(matrix, 5);
  await metric(matrix, 'planned');
  await month(matrix, 3);
  await expect(amount(row(matrix, '機器費'), /31日 400,000円/)).toBeVisible();
  await matrix.getByRole('button', { name: '次の期間' }).click();
  await expect(amount(row(matrix, '機器費'), /1日 600,000円/)).toBeVisible();
  await expect(matrix.getByRole('spinbutton', { name: '年度' })).toHaveValue('2027');

  await monthly(matrix);
  const year = matrix.getByRole('spinbutton', { name: '年度', exact: true });
  await year.fill('2026');
  await year.press('Tab');
  await project(matrix, 7);
  await metric(matrix, 'forecast');
  await matrix.getByRole('button', { name: '利用料', exact: true }).click();
  await expect(amount(row(matrix, /年度のみの利用料/), /月未定 500,000円/)).toBeVisible();
  await month(matrix, 10);
  await expect(amount(row(matrix, /10月の利用料/), /日未定 120,000円/)).toBeVisible();
  await expect(amount(row(matrix, /無料枠の利用料/), /日未定 0円/)).toBeVisible();
  await expect(amount(row(matrix, /調整中の利用料/), /日未定 金額未定/)).toBeVisible();
});

test('adds the business samples to a saved demo once and preserves later edits and access boundaries', async ({ page }) => {
  test.setTimeout(100_000);
  page.setDefaultTimeout(12_000);
  await page.goto('/');
  await page.evaluate(key => {
    const state = structuredClone(window.MockHub.state);
    const sample = id => String(id).startsWith('sample-budget-calendar-');
    const versionIds = new Set(state.budgetCards.filter(card => sample(card.id)).map(card => card.versionId));
    state.versions = state.versions.filter(version => !versionIds.has(version.id));
    state.rows = state.rows.filter(issue => issue.id < 8890 || issue.id > 8899);
    state.payments = state.payments.filter(item => !sample(item.cardId));
    state.budgetCards = state.budgetCards.filter(item => !sample(item.id));
    state.recurringBudgets = state.recurringBudgets.filter(item => !sample(item.id));
    delete state.budgetCalendarSamplesVersion;
    state.rows.find(issue => issue.id === 8801).subject = '以前の保存で編集した一社一括';
    localStorage.setItem(key, JSON.stringify(state));
  }, storageKey);
  await page.reload();
  await openBudget(page);
  const matrix = region(page);
  await project(matrix, 4);
  await matrix.getByRole('button', { name: '保守費', exact: true }).click();
  await month(matrix, 10);
  const october = row(matrix, /定額保守（改定済み）10月/);
  await amount(october, /日未定 120,000円/).click();
  await page.getByRole('button', { name: '予算カードを開く' }).click();
  const dialog = page.locator('#mgDialog');
  await dialog.getByLabel('直接見込額（円）').fill('130000');
  await dialog.getByRole('button', { name: '保存', exact: true }).click();
  await expect(amount(october, /日未定 130,000円/)).toHaveCount(1);
  await page.reload();
  const restored = await page.evaluate(() => {
    const { state, payments } = window.MockHub;
    const tag = 'sample-budget-calendar-maintenance-10';
    return { edited: state.budgetCards.filter(item => item.id === tag).map(item => item.amount),
      olderIssue: state.rows.find(issue => issue.id === 8801).subject,
      olderAmounts: [payments.read(8801).amount, payments.read(8811).amount],
      olderInstallments: payments.read(8811).allocations.map(stage => stage.amount),
      existingTaskCount: state.rows.filter(issue => issue.id === 8872).length,
      existingTaskPayment: payments.read(8872),
      existingCardAmounts: ['a', 'b'].map(key =>
        state.budgetCards.find(card => card.id === 'sample-budget-verification-payment-' + key).amount) };
  });
  expect(restored).toEqual({ edited: [130000], olderIssue: '以前の保存で編集した一社一括',
    olderAmounts: [3000000, 8000000], olderInstallments: [3000000, 3000000, 6000000],
    existingTaskCount: 1, existingTaskPayment: null,
    existingCardAmounts: [2000000, 1000000] });
  await openBudget(page);
  await project(matrix, 4);
  await page.locator('#actor').selectOption('田中 直樹');
  await expect(matrix.getByLabel('プロジェクト').locator('option[value="4"]')).toHaveCount(0);
  await expect(matrix.getByRole('button', { name: '保守費', exact: true })).toHaveCount(0);
  await expect(matrix.getByLabel('プロジェクト').locator('option[value="7"]')).toHaveCount(1);
});
