import { expect, test } from '@playwright/test';

async function openBudget(page, versionId) {
  await page.locator('#mgBudgetSheet').click();
  const dialog = page.locator('#mgDialog');
  await dialog.getByLabel('対象バージョン').selectOption(String(versionId));
  return dialog;
}

test('revises canceled October onwards, keeps confirmed months and reports quota errors', async ({ page }) => {
  test.setTimeout(100_000);
  await page.goto('/');
  const versionId = await page.evaluate(() => window.MockHub.addVersion({ p: 4, name: '施設の月次保守' }).id);
  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  const dialog = await openBudget(page, versionId);
  await dialog.getByRole('button', { name: '月次保守', exact: true }).click();
  await dialog.getByRole('button', { name: '月次テンプレートを作成' }).click();
  await dialog.getByLabel('テンプレート名').fill('施設設備');
  await dialog.getByLabel('年枠（円）').fill('1200000');
  await dialog.getByLabel('月額（円）').fill('100000');
  await dialog.getByRole('button', { name: '予定を生成' }).click();

  const ids = await page.evaluate(id => {
    const hub = window.MockHub, recurring = hub.budgets.recurring;
    const { id: seriesId } = recurring.list(id)[0];
    const months = recurring.read(seriesId).months;
    for (const month of months.slice(0, 6)) {
      const serviceMonth = '2026-' + String(month.month).padStart(2, '0');
      const paidOn = serviceMonth + '-28';
      const issue = hub.payments.create(month.cardId, id, { who: hub.who(), due: paidOn });
      if (!hub.payments.confirm(issue.id, { inspectedOn: paidOn, serviceMonth, paidOn })) throw new Error('上期の確定に失敗');
    }
    const october = hub.addIssue({ p: 4, v: id, subject: '10月保守支払い', d: '2026-10-30' });
    const stageDates = { serviceMonth: '2026-10', paidOn: '2026-10-30' };
    if (!hub.payments.linkExisting(october.id, { ...stageDates, lines: [{ cardId: months[6].cardId, amount: 100000 }] })) {
      throw new Error('10月の配分に失敗');
    }
    const apply = (kind, operationId) => {
      const stage = hub.payments.read(october.id).allocations[0];
      if (!hub.payments.allocationEvent(october.id, stage.id, {
        kind, operationId, ...stageDates, inspectedOn: '2026-10-28', reason: '検算用の取消'
      }, JSON.stringify(stage))) throw new Error('10月の支払操作に失敗');
    };
    apply('confirm', 'oct-confirm');
    apply('cancel', 'oct-cancel');
    return { seriesId, octoberId: october.id, cardIds: months.map(month => month.cardId) };
  }, versionId);
  await dialog.getByRole('button', { name: '開始月を指定して改定' }).click();
  await dialog.getByLabel('改定の開始月').selectOption('10');
  await dialog.getByLabel('月額（円）').fill('120000');
  await dialog.getByRole('button', { name: '改定を保存' }).click();
  const report = dialog.locator('[data-recurring-report]');
  await expect(report).toContainText('年枠 1,200,000円');
  await expect(report).toContainText('月別見込計 1,320,000円');
  await expect(report).toContainText('確定実績計 600,000円');
  await expect(report.getByRole('row').filter({ has: page.getByRole('button', { name: '10月', exact: true }) })).toContainText('120,000円');
  await dialog.getByRole('button', { name: '再生成' }).click();
  await page.evaluate(() => {
    window.restoreBudgetStorage = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new DOMException('test quota', 'QuotaExceededError'); };
  });
  await dialog.getByRole('button', { name: '再生成' }).click();
  await expect(dialog.locator('#mgDialogError')).toContainText('ブラウザに保存できませんでした');
  await page.evaluate(() => { Storage.prototype.setItem = window.restoreBudgetStorage; });
  await page.reload();
  const restored = await page.evaluate(({ seriesId, versionId, octoberId }) => {
    const hub = window.MockHub;
    return { report: hub.budgets.recurring.read(seriesId), rollup: hub.budgets.rollup({ type: 'live' }, { versionId }),
      history: hub.payments.read(octoberId).allocations[0].events.map(item => item.kind) };
  }, { ...ids, versionId });
  expect(restored.report.months.map(month => month.cardId)).toEqual(ids.cardIds);
  expect(restored.report.months[0]).toMatchObject({ month: 4, amount: 100000, actual: 100000 });
  expect(restored.report.months).toHaveLength(12);
  expect(restored.report.months.slice(6).map(row => row.amount)).toEqual(Array(6).fill(120000));
  expect(restored.report.months[6].actual).toBeNull();
  expect(restored.rollup.totalAmount).toBe(1320000);
  expect(restored.rollup.totalAmount - restored.report.confirmed).toBe(720000);
  expect(restored.history).toEqual(['confirm', 'cancel']);
});

test('carries the renovation estimate through inspection, revision comparison and next-year copy', async ({ page }) => {
  test.setTimeout(150_000);
  await page.goto('/');
  const fixture = await page.evaluate(() => {
    const hub = window.MockHub, projectId = 1;
    const version = hub.addVersion({ p: projectId, name: '庁舎改修の年度受入' });
    const inspection = hub.addIssue({ p: projectId, v: version.id, subject: '庁舎改修の検収',
      who: hub.who(), s: '2026-11-07', d: '2026-11-25' });
    const card = hub.budgets.saveCard('live', { versionId: version.id, name: '庁舎改修の見積',
      amount: 5000000, fiscalYear: 2026, decisionUrl: 'https://example.invalid/renovation/approval' });
    const fixed = hub.budgets.revisions.save({ projectId, name: '庁舎改修の当初承認', stage: 'approval' });
    hub.budgets.saveCard('live', { ...card, amount: 4800000 }, card.id);
    return { versionId: version.id, issueId: inspection.id, cardId: card.id, fixedId: fixed.id };
  });
  await page.goto('/?issue=' + fixture.issueId);
  const dialog = page.locator('#mgDialog');
  await page.getByRole('button', { name: '承認依頼', exact: true }).click();
  await dialog.getByLabel('成果・対応内容').fill('架空の庁舎改修を完了しました');
  await dialog.getByRole('button', { name: '承認依頼', exact: true }).click();
  await expect(page.locator('select[data-im-f="status"]')).toHaveValue('承認待ち');
  await page.getByRole('button', { name: '成果を承認', exact: true }).click();
  await dialog.getByRole('button', { name: '成果を承認', exact: true }).click();
  await expect(page.locator('select[data-im-f="status"]')).toHaveValue('完了');
  await page.locator('#imCloseFoot').click();
  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  await openBudget(page, fixture.versionId);
  await dialog.getByRole('button', { name: '庁舎改修の見積', exact: true }).click();
  await dialog.getByRole('button', { name: '支払チケットを作成' }).click();
  await dialog.getByLabel('期日').fill('2026-11-30');
  await dialog.getByText('関連タスクを指定', { exact: true }).click();
  await dialog.getByRole('combobox', { name: '検収', exact: true }).selectOption(String(fixture.issueId));
  await dialog.getByRole('button', { name: '作成', exact: true }).click();
  const payment = page.getByRole('region', { name: '支払', exact: true });
  await payment.getByRole('button', { name: '支払実績を確認する' }).click();
  await dialog.getByLabel('検収日').fill('2026-11-25');
  await dialog.getByLabel('役務月').fill('2026-11');
  await dialog.getByLabel('支払日').fill('2026-11-30');
  await dialog.getByRole('button', { name: '実績を登録', exact: true }).click();
  await expect(payment).toContainText('確定実績 4,800,000円');
  await expect(payment.getByRole('link', { name: '決裁資料' })).toHaveAttribute('href', 'https://example.invalid/renovation/approval');
  await payment.getByRole('button', { name: /庁舎改修の検収/ }).click();
  await expect(page.locator('#imTitle')).toHaveValue('庁舎改修の検収');
  await page.locator('#imCloseFoot').click();

  await openBudget(page, fixture.versionId);
  await dialog.getByRole('button', { name: '予算版を比較' }).click();
  await dialog.getByLabel('比較元').selectOption(fixture.fixedId);
  await expect(dialog.locator('[data-revision-result]')).toContainText('配下合計 -200,000円');
  const current = dialog.locator('section').filter({ has: page.getByRole('heading', { name: '現在', exact: true }) });
  await current.getByText('支払・配分').click();
  await expect(current).toContainText('確定 4,800,000円');
  const copy = await page.evaluate(({ versionId, cardId }) => {
    const hub = window.MockHub, templates = hub.budgets.templates;
    const saved = templates.save({ projectId: 1, kind: 'version', targetId: versionId, name: '翌年度用の改修', cardIds: [cardId] });
    const copied = templates.apply(saved.id, { projectId: 4, assignee: hub.who(), baseDate: '2027-11-07', fiscalYear: 2027, rate: '' });
    const card = hub.state.budgetCards.find(item => item.id === copied.cardIds[0]);
    return { fiscalYear: card.fiscalYear, decision: card.decisionUrl, amount: card.amount,
      paymentCount: hub.state.payments.filter(item => copied.issueIds.includes(item.issueId)).length,
      done: hub.state.rows.filter(row => copied.issueIds.includes(row.id)).map(row => row.done) };
  }, fixture);
  expect(copy).toEqual({ fiscalYear: 2027, decision: '', amount: 4800000, paymentCount: 0, done: [0, 0] });
});

test('records browser storage, save, reload and undo for four years and eight fixed revisions', async ({ page }, testInfo) => {
  test.setTimeout(70_000);
  await page.goto('/');
  const metrics = await page.evaluate(() => {
    const hub = window.MockHub, recurring = hub.budgets.recurring;
    const version = hub.addVersion({ p: 4, name: '保存計測用の保守' });
    for (let year = 2026; year < 2030; year++) {
      if (!recurring.create({ versionId: version.id, fiscalYear: year, name: '計測用年間保守', annualLimit: 1200000, amount: 100000 })) {
        throw new Error('年次データを保存できませんでした');
      }
      for (const stage of ['approval', 'revision']) {
        const saved = hub.budgets.revisions.save({ projectId: 4, name: `計測 ${year} ${stage}`, stage });
        if (!saved) throw new Error('計測用の固定版を保存できませんでした');
      }
    }
    const key = 'new-gantt-municipal-complete-v1';
    const series = recurring.list(version.id).at(-1);
    let start = performance.now();
    const changed = recurring.revise(series.id, { startMonth: 10, amount: 120000 });
    const saveMs = performance.now() - start;
    start = performance.now();
    hub.undo();
    const undoMs = performance.now() - start;
    return { bytes: new TextEncoder().encode(localStorage.getItem(key)).length, saveMs, undoMs,
      changed: Boolean(changed), seriesId: series.id, afterUndo: recurring.read(series.id).forecast };
  });
  expect(metrics.changed).toBe(true);
  expect(metrics.afterUndo).toBe(1200000);
  const start = performance.now();
  await page.reload();
  const counts = await page.evaluate(seriesId => {
    const hub = window.MockHub;
    return { years: hub.state.recurringBudgets.length, fixedVersions: hub.state.histories.filter(row => row.budgetRevision).length,
      total: hub.budgets.recurring.read(seriesId).forecast };
  }, metrics.seriesId);
  const reloadMs = performance.now() - start;
  expect(counts).toEqual({ years: 4, fixedVersions: 8, total: 1200000 });
  const evidence = { ...counts, storageBytes: metrics.bytes, saveMs: metrics.saveMs, reloadMs, undoMs: metrics.undoMs };
  console.log('Recurring budget storage:', JSON.stringify(evidence));
  await testInfo.attach('recurring-budget-storage.json', { body: JSON.stringify(evidence), contentType: 'application/json' });
});
