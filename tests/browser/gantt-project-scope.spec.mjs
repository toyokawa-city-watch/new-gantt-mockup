import { expect, test } from '@playwright/test';

test('shows folders in paths, follows a new project, and stores a scope as a saved view', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  await page.getByRole('button', {name:'タスク', exact:true}).click();
  const gantt = page.locator('#f-gantt');
  const picker = gantt.locator('#projectPicker');
  const toggle = picker.locator('summary');
  const rows = gantt.locator('#tbl tr.project');
  await expect(toggle).toHaveText(/PJ：自部署/);
  await expect(rows.filter({hasText:'システムG › 基幹システム刷新'})).toHaveCount(1);
  await expect(rows.filter({hasText:/^システムG\s*未完/})).toHaveCount(0);

  await toggle.click();
  const label = name => picker.getByRole('button', {name, exact:true});
  for (const name of ['全社', '自分が参加', '自分が管理', '自部署']) {
    await label(name).click();
    await expect(toggle).toHaveText(new RegExp(name));
    const count = Number((await toggle.textContent()).match(/（(\d+)件）/)[1]);
    await expect(rows).toHaveCount(count);
  }

  await page.evaluate(() => {
    const hub = window.MockHub;
    hub.state.projects.push(
      {id:900, name:'2027年12月（臨時検証）', dept:'システムG', parent:101, members:[], managers:[]},
      {id:901, name:'秘匿される月次PJ', dept:'システムG', parent:101, public:false, members:[], managers:[]},
    );
    hub.notify('fixture-project-add');
  });
  await expect(rows.filter({hasText:'システムG › 2027年12月（臨時検証）'})).toHaveCount(1);
  await expect(rows.filter({hasText:'秘匿される月次PJ'})).toHaveCount(0);
  await expect(picker.getByText('秘匿される月次PJ')).toHaveCount(0);
  await picker.getByRole('searchbox').fill('システムG');
  await expect(picker.getByRole('checkbox', {name:'2027年12月（臨時検証）'})).toBeVisible();
  const folder = picker.locator('[data-project-folder="101"]');
  await expect(folder).toBeChecked();
  await folder.uncheck();
  await expect(toggle).toHaveText('PJ：カスタム（0件）');
  await picker.getByRole('checkbox', {name:'選択済みのみ'}).check();
  await expect(picker.getByText('該当するプロジェクトはありません。')).toBeVisible();
  await picker.getByRole('checkbox', {name:'選択済みのみ'}).uncheck();
  await folder.check();
  await expect(rows.filter({hasText:'2027年12月（臨時検証）'})).toHaveCount(1);
  await label('自部署').click();
  await toggle.click();

  await gantt.locator('#fpCollapse').click();
  const views = gantt.locator('[data-fk="view"]');
  await views.click();
  await gantt.getByRole('button', {name:'＋ 今の条件を保存ビューにする'}).click();
  await gantt.getByRole('textbox', {name:'保存ビュー名'}).fill('月次PJの条件');
  await gantt.locator('#fpCreate').getByRole('button', {name:'保存', exact:true}).click();
  await views.click();
  await gantt.getByRole('button', {name:'月次PJの条件 を既定にする', exact:true}).click();
  await page.reload();
  await page.getByRole('button', {name:'タスク', exact:true}).click();
  await expect(toggle).toHaveText(/PJ：自部署/);
  await gantt.locator('#fpCollapse').click();
  await expect(views).toHaveText('月次PJの条件');
  const actor = page.getByLabel('操作する人');
  await actor.selectOption(await actor.locator('option').filter({hasText:'設備部 高橋 健一'}).getAttribute('value'));
  await expect(rows.filter({hasText:'2027年12月（臨時検証）'})).toHaveCount(0);
  await toggle.click();
  await expect(picker.getByRole('checkbox', {name:'2027年12月（臨時検証）'})).toHaveCount(0);
});

test('keeps an old department project with direct records visible', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => {
    const hub = window.MockHub;
    const department = hub.state.projects.find(project => project.id === 101);
    delete department.organizingFolder;
    hub.state.versions.push({id:900, p:101, name:'部署直下の既存ユニット'});
    hub.save();
  });
  await page.reload();
  await page.getByRole('button', {name:'タスク', exact:true}).click();
  await expect(page.locator('#tbl tr[data-key="p101"]')).toBeVisible();
  await expect(page.locator('#tbl tr[data-key="v900"]')).toContainText('部署直下の既存ユニット');
});
