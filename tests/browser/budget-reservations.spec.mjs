import { expect, test } from '@playwright/test';

const key = 'new-gantt-municipal-complete-v1';

for (const previousBudgetSchema of [undefined,2]) {
  test('a previous business seed is replaced once (budget schema '+previousBudgetSchema+')', async ({page})=>{
    await page.addInitScript(({storageKey,previousSchema})=>{
      if(localStorage.getItem('cable-migration-tested'))return;
      localStorage.setItem('cable-migration-tested','true');
      localStorage.setItem('new-gantt-mockup-design-lab-v2',JSON.stringify({version:2,config:{theme:'current'}}));
      localStorage.setItem(storageKey,JSON.stringify({schema:'municipal240-v1',budgetSchemaVersion:previousSchema,
        reservationRevision:'old-budget-revision',projectRosterRevision:'old-roster-revision',
        rows:[{id:1206,subject:'旧シード上の編集'}],entries:[{uid:'old-work'}],payments:[{issueId:1206}]}));
    },{storageKey:key,previousSchema:previousBudgetSchema});
    await page.goto('/');
    const read=()=>page.evaluate(storageKey=>JSON.parse(localStorage.getItem(storageKey)),key);
    const state=await read();
    expect(state.seedVersion).toBe('2026-12-02_1');
    expect(state.budgetSchemaVersion).toBe(2);
    expect(state.company).toBe('凪浜ケーブルネット');
    expect(state.rows.some(row=>row.id===1206)).toBe(false);
    expect(state.entries.some(row=>row.uid==='old-work')).toBe(false);
    expect(state.payments).toBeUndefined();
    expect(state.reservationRevision).not.toBe('old-budget-revision');
    expect(state.projectRosterRevision).not.toBe('old-roster-revision');
    await expect(page.locator('html')).toHaveAttribute('data-ng-theme','current');
    const id=await page.evaluate(()=>{
      const hub=MockHub;
      hub.reservationBudget.put('lines',{id:'L-141',adj:12345});
      const row=hub.addIssue({p:1,subject:'新シードの利用者編集',d:hub.state.today});
      hub.setEntries(hub.who(), [...hub.state.entries.filter(entry=>entry.user===hub.who()),
        {uid:'new-work',user:hub.who(),date:hub.state.today,kind:'act',p:1,id:row.id,s:960,e:990,cat:'資料作成',t:'利用者の記録'}]);
      return row.id;
    });
    await page.reload();
    const current=await read();
    expect(current.reservationBudget.lines.find(row=>row.id==='L-141').adj).toBe(12345);
    expect(current.rows.find(row=>row.id===id).subject).toBe('新シードの利用者編集');
    expect(current.entries.some(row=>row.uid==='new-work')).toBe(true);
    await expect(page.locator('html')).toHaveAttribute('data-ng-theme','current');
  });
}

test('fresh sample confirms the closing months and separates future months from the November task', async ({ page }) => {
  await page.goto('/');
  const evidence = await page.evaluate(() => {
    const model = MockHub.reservationBudget;
    const report = model.report();
    const linked = report.executions.filter(row => row.taskId === 822);
    return {
      closed: model.obicActual('B-104'),
      november: linked.map(row => row.pm),
      december: report.executions.find(row => row.id === 'E-021:2027-12').taskId,
      reserve: report.items.find(row => row.id === 'I-014').totals.frameLeft,
    };
  });
  expect(evidence.closed).toBe(11410000);
  expect(evidence.november).toEqual(Array(4).fill('2027-11'));
  expect(evidence.december).toBeNull();
  expect(evidence.reserve).toBe(-1000000);
});

test('a stale tab cannot overwrite a task saved after the seed replacement', async ({ page, context }) => {
  await page.goto('/');
  const stale = await context.newPage();
  await stale.goto('/');
  const id = await page.evaluate(() => MockHub.addIssue({
    p: 1, subject: '先に保存したタスク', d: MockHub.state.today,
  }).id);
  expect(id).toEqual(expect.any(Number));
  await expect.poll(() => stale.evaluate(({storageKey,id}) => {
    return JSON.parse(localStorage.getItem(storageKey)).rows.some(row=>row.id===id);
  }, {storageKey:key,id})).toBe(true);
  const rejected = await stale.evaluate(() => MockHub.updateIssue(7101,{subject:'保存を拒否する編集'}));
  expect(rejected).toBe(false);
  expect(await stale.evaluate(() => MockHub.state.rows.find(row=>row.id===7101).subject)).not.toBe('保存を拒否する編集');
  await stale.locator('#actor').selectOption('佐藤 花子');
  await expect(stale.locator('#save-label')).toContainText('別のタブで業務データが更新されました');
  await stale.reload();
  expect(await stale.evaluate(id => MockHub.state.rows.find(row => row.id === id)?.subject, id)).toBe('先に保存したタスク');
});
