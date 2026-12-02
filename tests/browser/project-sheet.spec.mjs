import {expect,test} from '@playwright/test';

const appTab=(page,name)=>page.locator('#app-header').getByRole('button',{name,exact:true});
const sheet=page=>page.locator('#mgDialog');
const task=page=>page.locator('#issueModal');
const openProject=(page,id)=>page.locator(`#tbl [data-sheet-project="${id}"]`).click();
const tab=(page,name)=>sheet(page).getByRole('button',{name,exact:true});
const close=page=>sheet(page).getByRole('button',{name:'閉じる',exact:true}).first().click();
const back=target=>target.getByRole('button',{name:'← 戻る'}).click();

async function setup(page){
  await page.goto('/');
  return page.evaluate(()=>{
    const hub=window.MockHub;
    const p=937;
    const folder=hub.state.projects.find(project=>project.organizingFolder)?.id??101;
    hub.state.projects.push({id:p,parent:folder,name:'架空のプロジェクト単票テスト',dept:'システムG',public:false,
      members:[hub.who()],managers:[hub.who()],color:'#246fc4'});
    const unit=hub.addVersion({p,name:'架空の工程A',due:'2027-11-22'});
    const issue=hub.addIssue({p,v:unit.id,subject:'架空の単票配下タスク',who:'佐藤 花子',
      status:'差し戻し',s:'2027-11-11',d:'2027-11-22'});
    const outside=hub.addIssue({p,v:null,subject:'ユニット外の架空PJタスク',who:hub.who()});
    outside.v=99999; // Legacy saved affiliation points to a unit that no longer exists.
    hub.state.entries.push({uid:'sheet-project-activity',user:'佐藤 花子',p,id:issue.id,date:'2027-11-16',
      kind:'act',s:540,e:630,t:'架空の記録',cat:'確認',scopeType:'project'});
    hub.notify('架空の単票検証データ');
    return {project:p,unit:unit.id,issue:issue.id,outside:outside.id};
  });
}

for(const width of [1440,820]){
  test('unit and project show the same complete sheet frame at '+width+'px',async({page})=>{
    test.setTimeout(85_000);
    await page.setViewportSize({width,height:930});
    const ids=await setup(page);
    await page.goto('/?issue='+ids.issue);
    const baseline=await task(page).locator('.im-panel').boundingBox();
    await task(page).locator('[data-sheet-unit]').click();
    await expect(sheet(page).locator('[data-version-summary]')).toBeVisible();
    const dimensions=async()=>{
      const current=await sheet(page).boundingBox();
      expect(current).not.toBeNull();
      for(const key of ['x','y','width','height'])expect(Math.abs(current[key]-baseline[key])).toBeLessThanOrEqual(1);
      await expect(sheet(page).getByRole('complementary')).toHaveCount(0);
    };
    await dimensions();
    await expect(tab(page,'ユーザー')).toHaveCount(0);
    const gantt=sheet(page).getByRole('region',{name:'配下のガント'});
    await expect(gantt.getByRole('button',{name:/架空の単票配下タスク.*↘/})).toBeVisible();
    await expect(gantt.locator('.mg-summary-task-bar')).toHaveAttribute('data-status','差し戻し');
    await expect(gantt.getByRole('button',{name:/ユニット外の架空PJタスク/})).toHaveCount(0);
    await gantt.getByRole('row',{name:/架空の単票配下タスク/}).getByRole('cell',{name:'差し戻し'}).click();
    await expect(task(page).locator('#imTitle')).toHaveValue('架空の単票配下タスク');
    await back(task(page));
    await tab(page,'活動').click();
    await expect(sheet(page).getByRole('region',{name:'活動',exact:true})).toContainText('1.5時間');
    await expect(sheet(page).getByRole('region',{name:'活動',exact:true})).toContainText('架空の記録');
    await tab(page,'予算').click();
    const budget=sheet(page).getByRole('region',{name:'予算',exact:true});
    await expect(budget).toContainText('確定実績');
    await expect(budget).not.toContainText('承認予算');
    await sheet(page).locator('[data-sheet-project]').click();
    await expect(sheet(page).locator('[data-project-sheet]')).toBeVisible();
    await dimensions();
    await expect(tab(page,'ユーザー')).toBeVisible();
    await expect(gantt.getByRole('button',{name:/ユニット外の架空PJタスク/})).toBeVisible();
    await gantt.getByRole('button',{name:'架空の工程A',exact:true}).click();
    await expect(sheet(page).locator('[data-version-summary]')).toBeVisible();
    await back(sheet(page));
    await expect(sheet(page).locator('[data-project-sheet]')).toBeVisible();
    await back(sheet(page));
    await expect(tab(page,'予算')).toHaveAttribute('aria-pressed','true');
  });
}

test('project member edits persist and the viewer role gates task and unit writes',async({page})=>{
  test.setTimeout(100_000);
  const ids=await setup(page);
  await page.locator('#f-portal').getByRole('button',{name:'管理対象',exact:true}).click();
  await page.locator('#f-portal').getByRole('button',{name:'架空のプロジェクト単票テスト',exact:true}).click();
  await expect(sheet(page).locator('[data-project-sheet]')).toBeVisible();
  await tab(page,'ユーザー').click();
  await tab(page,'＋ グループから追加').click();
  await sheet(page).getByLabel('所属グループ',{exact:true}).selectOption('システムG');
  await tab(page,'追加').click();
  const role=sheet(page).getByLabel('佐藤 花子のロール',{exact:true});
  await expect(role).toHaveValue('contributor');
  await role.selectOption('viewer');
  await sheet(page).getByLabel('佐藤 花子の役割メモ',{exact:true}).fill('架空の閲覧担当');
  await tab(page,'佐藤 花子のロールと役割メモを保存').click();
  await tab(page,'＋ ユーザー追加').click();
  await sheet(page).getByLabel('追加するユーザー').selectOption('伊藤 美咲');
  await tab(page,'追加').click();
  await tab(page,'岡田 航を外す').click();
  await back(sheet(page));
  await expect(page.locator('#f-portal')).toBeVisible();

  await page.reload();
  await appTab(page,'タスク').click();
  await openProject(page,ids.project);
  await tab(page,'ユーザー').click();
  await expect(role).toHaveValue('viewer');
  await expect(sheet(page).getByLabel('佐藤 花子の役割メモ',{exact:true})).toHaveValue('架空の閲覧担当');
  await expect(sheet(page).getByLabel('伊藤 美咲のロール',{exact:true})).toHaveValue('contributor');
  await expect(sheet(page).getByLabel('岡田 航のロール',{exact:true})).toHaveCount(0);
  await tab(page,'タスク').click();
  await tab(page,'＋ タスク追加').click();
  await task(page).locator('#imTitle').fill('PJ単票から作成した架空タスク');
  await task(page).getByRole('button',{name:'作成',exact:true}).click();
  await expect(task(page).locator('#imTitle')).toHaveValue('PJ単票から作成した架空タスク');
  expect(await page.evaluate(project=>window.MockHub.state.rows.some(row=>
    row.p===project&&row.subject==='PJ単票から作成した架空タスク'),ids.project)).toBe(true);
  await back(task(page));
  await expect(sheet(page).locator('[data-project-sheet]')).toBeVisible();
  await close(page);

  await page.locator('#actor').selectOption('佐藤 花子');
  await openProject(page,ids.project);
  await expect(tab(page,'＋ タスク追加')).toHaveCount(0);
  await tab(page,'ユーザー').click();
  await expect(tab(page,'＋ ユーザー追加')).toHaveCount(0);
  await expect(sheet(page).getByRole('row',{name:/佐藤 花子/})).toContainText('閲覧');
  await tab(page,'タスク').click();
  await tab(page,'架空の工程A').click();
  await expect(tab(page,'ユニットを編集')).toHaveCount(0);
  await sheet(page).getByRole('button',{name:/架空の単票配下タスク.*↘/}).click();
  await expect(task(page).locator('#imTitle')).toHaveValue('架空の単票配下タスク');
  await expect(task(page).locator('#imTitle')).toBeDisabled();
  expect(await page.evaluate(({issue})=>{
    const hub=window.MockHub;
    return hub.updateIssue(issue,{subject:'拒否される変更'});
  },ids)).toBe(false);
});

test('a second tab cannot overwrite a saved roster change',async({page,context})=>{
  test.setTimeout(85_000);
  const ids=await setup(page);
  const second=await context.newPage();
  await second.goto('/');
  const editMember=(tab,name)=>tab.evaluate(({project,name})=>{
    const members=window.MockHub.projectMembers;
    return members.change(project,{type:'user',name},members.read(project));
  },{project:ids.project,name});
  expect(await editMember(page,'佐藤 花子')).toBe(true);
  expect(await page.evaluate(project=>{
    const hub=window.MockHub;
    hub.state.actor='佐藤 花子';
    hub.undo();
    const result={actor:hub.who(),members:hub.projectMembers.read(project).map(row=>row.name)};
    hub.state.actor='山田 太郎';
    return result;
  },ids.project)).toEqual({actor:'佐藤 花子',members:['山田 太郎','佐藤 花子']});
  expect(await editMember(second,'伊藤 美咲')).toContain('別のタブ');
  expect(await second.evaluate(id=>Boolean(window.MockHub.updateIssue(id,{subject:'古いタブの書き込み'})),ids.issue)).toBe(false);
  await second.reload();
  await expect.poll(()=>second.evaluate(id=>window.MockHub.projectMembers.read(id).map(row=>row.name),ids.project))
    .toEqual(['山田 太郎','佐藤 花子']);
  expect(await editMember(second,'伊藤 美咲')).toBe(true);
});
