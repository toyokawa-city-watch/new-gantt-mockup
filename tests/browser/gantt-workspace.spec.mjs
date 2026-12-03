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
  await gantt.locator('#fpCollapse').click();
  await expect(gantt.locator('#fpBody')).not.toContainText('進捗率');
  await gantt.locator('#fpCollapse').click();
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
  await page.evaluate(() => {
    const toast = document.querySelector('#f-gantt #gantt-toast');
    window.ganttTimelineToast = new Promise(resolve => {
      const observer = new MutationObserver(() => {
        if (!toast.classList.contains('show') || !toast.textContent.includes('タイムラインあり')) return;
        observer.disconnect();
        const { right, top } = toast.getBoundingClientRect();
        resolve({ right, top });
      });
      observer.observe(toast, { attributes: true, childList: true, subtree: true });
    });
  });
  await toggle.locator('..').click();
  await expect(gantt.locator('#tbl th:not(.ckcol)')).toHaveCount(4);
  const position = await page.evaluate(() => window.ganttTimelineToast);
  expect(position.right).toBeGreaterThan(page.viewportSize().width - 50);
  expect(position.top).toBeLessThan(160);
});

test('keeps Gantt controls, statuses, and year boundaries readable', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.getByRole('button', { name: 'タスク', exact: true }).click();
  const gantt = page.locator('#f-gantt');
  const toolbar = gantt.locator('.toolbar').first();
  await expect(toolbar.getByRole('button', { name: '予実表', exact: true })).toHaveCount(0);
  const groups = await toolbar.locator('.gantt-toolbar-group').evaluateAll(nodes =>
    nodes.map(node => {
      const { top, bottom } = node.getBoundingClientRect();
      return { top, bottom };
    }));
  expect(groups).toHaveLength(2);
  expect(groups[1].top).toBeLessThan(groups[0].bottom);
  for (const state of ['承認待ち', '差し戻し']) {
    const cell = gantt.locator('[data-cell$=":status"]').filter({ hasText: state }).first();
    await expect(cell).toBeVisible();
    expect(await cell.evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  }
  const due = gantt.locator('[data-cell$=":due_date"] [title="2028-01-25"]').first();
  await expect(due).toHaveText('28/1/25');
  expect(await due.locator('..').evaluate(node => node.scrollWidth <= node.clientWidth)).toBe(true);
  for (const scale of ['日', '週', '月']) {
    await gantt.locator('#scale').getByRole('button', { name: scale, exact: true }).click();
    const labels = await gantt.locator('.tlhead .m b').evaluateAll(nodes => nodes.map(node => {
      const { left, right } = node.getBoundingClientRect();
      return { left, right };
    }));
    expect(labels.length).toBeGreaterThan(12);
    expect(labels.every((label, index) => index === 0 || label.left >= labels[index - 1].right)).toBe(true);
  }
  await page.setViewportSize({ width: 820, height: 900 });
  const exportButton = await toolbar.getByRole('button', { name: '書き出し' }).boundingBox();
  expect(exportButton.x + exportButton.width).toBeLessThanOrEqual(820);
});
