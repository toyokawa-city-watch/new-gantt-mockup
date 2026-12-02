import { expect, test } from '@playwright/test';

test('starts with four columns and a wide, status-only timeline', async ({ page }) => {
  test.setTimeout(60_000);
  for (const width of [1280, 1440]) {
    await page.setViewportSize({ width, height: 960 });
    await page.goto('/');
    await page.getByRole('button', { name: 'タスク', exact: true }).click();
    const gantt = page.locator('#f-gantt');
    await expect(gantt.locator('#tbl th:not(.ckcol)')).toHaveText(['題名', '状態', '期日', '担当']);
    expect((await gantt.locator('#tlpane').boundingBox()).width / width).toBeGreaterThanOrEqual(.45);
    await expect(gantt.locator('#tbl tr.version [style*="undefined"]')).toHaveCount(0);
    await expect(gantt.locator('.gbar .rem, .gbar .lbl')).toHaveCount(0);
    await gantt.getByRole('button', { name: '列 (4)', exact: true }).click();
    await expect(gantt.locator('#pop')).not.toContainText('進捗率');
    await gantt.locator('[data-col="requester"]').locator('..').click();
    await expect(gantt.locator('#tbl th').getByText('依頼者')).toBeVisible();
    await gantt.locator('#resetCols').click();
    await expect(gantt.locator('#tbl th:not(.ckcol)')).toHaveCount(4);
  }
});

test('quick filters count the matching tasks and restore the original set', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  const gantt = page.locator('#f-gantt');
  await gantt.locator('#projectFilterBtn').click();
  await expect(gantt.locator('#fpBody')).not.toContainText('進捗率');
  await gantt.locator('#projectFilterBtn').click();
  const total = await gantt.locator('#cnt').textContent();
  const project = gantt.locator('[data-tw="p1"]');
  await project.click();
  await expect(project).toHaveAttribute('aria-expanded', 'false');
  for (const name of ['超過', '承認待', '未割当']) {
    const chip = gantt.getByRole('button', { name: new RegExp(`^${name} \\d+$`) });
    const count = (await chip.textContent()).trim().split(/\s+/).at(-1);
    await chip.click();
    await expect(chip).toHaveAttribute('aria-pressed', 'true');
    await expect(gantt.locator('#cnt')).toHaveText(count);
    await expect(gantt.locator('#tbl tbody tr[data-key^="i"]')).toHaveCount(Number(count));
    await chip.click();
    await expect(gantt.locator('#cnt')).toHaveText(total);
    await expect(project).toHaveAttribute('aria-expanded', 'false');
  }
});

test('switching the timeline keeps both column sets and puts toasts above the footer', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  const gantt = page.locator('#f-gantt');
  const toggle = gantt.locator('#tlToggle');
  await toggle.locator('..').click();
  await expect(gantt.locator('#tlpane')).toBeHidden();
  await expect(gantt.locator('#tbl th').getByText('番号')).toBeVisible();
  await toggle.locator('..').click();
  await expect(gantt.locator('#tbl th:not(.ckcol)')).toHaveCount(4);
  const toast = gantt.locator('#gantt-toast.show');
  await expect(toast).toBeVisible();
  const position = await toast.boundingBox();
  expect(position.x + position.width).toBeGreaterThan(page.viewportSize().width - 50);
  expect(position.y).toBeLessThan(160);
});
