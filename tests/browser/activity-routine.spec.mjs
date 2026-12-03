import { expect, test } from '@playwright/test';

test('shows routine concentration, hides zero rows, and keeps the operator first', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  await page.evaluate(() => {
    const hub = window.MockHub;
    const state = hub.state;
    const entry = {kind:'act', date:'2027-11-16', cat:'未分類', t:'架空の検証記録'};
    state.entries = state.entries.filter(item => item.kind !== 'act' || item.date !== entry.date);
    state.entries.push(
      {...entry, uid:'routine-load', scopeType:'group', scopeId:'システムG', user:'山田 太郎', s:510, e:1005, duration:8.25},
      {...entry, uid:'case-load', scopeType:'project', scopeId:1, p:1, id:7101, user:'佐藤 花子', s:600, e:720, duration:2},
    );
    state.projects.push({id:999, name:'閲覧できない架空案件', public:false, members:[], dept:'別部署'});
    state.rows.push({id:9990, p:999, subject:'閲覧できない作業題名', status:'進行中', who:'佐藤 花子'});
    state.entries.push({...entry, date:'2027-11-15', uid:'hidden-load', scopeType:'project', scopeId:999, p:999,
      id:9990, user:'佐藤 花子', s:540, e:600, duration:1, t:'閲覧できない作業内容'});
    hub.notify('fixture-activity-routine');
  });
  await page.getByRole('button', {name:'活動', exact:true}).click();
  const activity = page.locator('#f-kousu');
  await activity.getByRole('button', {name:'業務分担', exact:true}).click();
  const assignment = activity.locator('#activity-assignment');
  await assignment.getByRole('combobox', {name:'粒度'}).selectOption('day');
  const zero = assignment.locator('[data-assignment-actual-only]');
  const namedRows = assignment.locator('[data-assignment-row]');
  await expect(zero).toBeChecked();
  await expect(assignment.getByText('案件 19.5% ／ 定常活動 80.5%')).toBeVisible();
  await expect(assignment.locator('td.assignment-concentrated')).toContainText('⚠');
  await expect(assignment.locator('.assignment-concentration')).toContainText('山田 太郎に100%集中');
  const visible = await namedRows.count();
  const hidden = Number((await zero.locator('..').textContent()).match(/0h (\d+)行/)[1]);
  expect(hidden).toBeGreaterThan(0);
  await zero.uncheck();
  await expect(namedRows).toHaveCount(visible + hidden);
  await zero.check();
  await expect(namedRows).toHaveCount(visible);
  const sort = assignment.getByRole('combobox', {name:'行の並び'});
  const projectGrip = assignment.locator('[data-drag-type="project"]');
  await expect(projectGrip).toHaveCount(0);
  await sort.selectOption('saved');
  await expect(projectGrip.first()).toBeVisible();
  await sort.selectOption('hours');
  await expect(projectGrip).toHaveCount(0);

  await activity.getByRole('button', {name:'活動記録', exact:true}).click();
  const first = activity.locator('#grid tr.lv0').first();
  await expect(first).toContainText('山田 太郎');
  await expect(first).toContainText('自分');
  await expect(activity.getByRole('columnheader', {name:'内・定常'})).toBeVisible();
  await expect(activity.locator('#activityAlerts')).toContainText('超過稼働 山田 太郎 1日');
  await expect(activity.locator('#activityAlerts')).toContainText('定常活動60%以上');
  await activity.locator('button[data-open="山田 太郎|dc|D2027-11-16"]').click();
  await activity.locator('[data-entry="routine-load"]').click();
  const record = page.locator('#entryDlg.show');
  await expect(record).toBeVisible();
  await expect(record.getByRole('button', {name:'活動原価', exact:true})).toHaveCount(0);
  await record.getByRole('button', {name:'閉じる', exact:true}).click();
  await activity.getByRole('button', {name:'タスク別'}).click();
  await expect(activity.locator('#grid')).toContainText('閲覧できない架空案件');
  await expect(activity.locator('#grid')).not.toContainText('閲覧できない作業題名');
  await expect(activity.locator('#grid')).not.toContainText('閲覧できない作業内容');
  await first.getByRole('button', {name:'山田 太郎の1週間カレンダーを開く'}).click();
  await expect(activity.locator('#calpane')).toBeVisible();
  await activity.getByRole('button', {name:'前の週'}).click();
  await expect(activity.locator('#activityAlerts')).toContainText('表示週');
  await activity.getByRole('button', {name:'今週', exact:true}).click();
  const actor = page.getByLabel('操作する人');
  await actor.selectOption(await actor.locator('option').filter({hasText:'システムG 佐藤 花子'}).getAttribute('value'));
  await expect(first).toContainText('佐藤 花子', { timeout: 15_000 });
  await expect(first).toContainText('自分');

  await expect(activity.getByRole('button', {name:'活動原価', exact:true})).toHaveCount(0);
  await expect(activity.locator('.rulespanel')).toHaveCount(0);
  const help = page.getByRole('button', {name:'操作ガイド'});
  await help.click();
  await expect(page.locator('#app-guide')).toContainText('定常活動カテゴリで3h以上');
  await help.click();
  await expect(page.locator('#app-guide')).toBeHidden();
});

test('390pxで活動記録と業務分担をポインターで往復できる', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/');
  await page.getByRole('button', { name: '活動', exact: true }).click();
  const activity = page.locator('#f-kousu');
  const record = activity.getByRole('button', { name: '活動記録', exact: true });
  const assignment = activity.getByRole('button', { name: '業務分担', exact: true });
  await assignment.click();
  await expect(assignment).toHaveAttribute('aria-pressed', 'true');
  await expect(activity.locator('#activity-assignment')).toBeVisible();
  await record.click({ timeout: 5_000 });
  await expect(record).toHaveAttribute('aria-pressed', 'true');
  await expect(activity.locator('#grid')).toBeVisible();
});
