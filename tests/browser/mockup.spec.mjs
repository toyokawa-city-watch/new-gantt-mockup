import { expectSquareTextField } from './text-field-assertions.mjs';
import { expect, test } from '@playwright/test';
import { readFile } from 'node:fs/promises';

// Each case gets a fresh browser storage context and uses the built-in fictional seed.
const ticket = 7102;
const titleField = page => page.getByPlaceholder('タスクの題名');
const nav = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' });

test('B01 @smoke starts and switches between shared tabs and the home Inbox', async ({ page, baseURL }) => {
  const errors = [];
  const external = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('request', request => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http') && url.origin !== new URL(baseURL).origin) external.push(url.origin);
  });
  const response = await page.goto('/');
  expect(response.ok()).toBe(true);
  expect(response.headers()['x-robots-tag']).toBe('noindex, nofollow');
  await expect(page.getByRole('heading', { name: 'ポータル', exact: true })).toBeVisible();
  await nav(page, 'タスク').click();
  await expect(page.locator('#f-gantt #tbl tbody tr').first()).toBeVisible();
  await nav(page, '活動').click();
  await expect(page.getByRole('heading', { name: '活動', exact: true })).toBeVisible();
  await nav(page, 'ホーム').click();
  await nav(page, /^Inbox/).click();
  await expect(page.getByRole('heading', { name: '通知一覧', exact: true })).toBeVisible();
  await expect(page.locator('#app-header')).toHaveCSS('background-color','rgb(255, 255, 255)');
  await nav(page, 'ホーム').click();
  await expect(page.getByRole('heading', { name: 'ポータル', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
  expect(external).toEqual([]);
});

test('B02 @smoke saves a directly linked ticket and reflects the same ID in the Gantt and after reload', async ({ page }) => {
  const changedTitle = 'ブラウザ検証用の架空タスク名';
  await page.goto(`/?issue=${ticket}`);
  await expect(page.locator('.im-head .im-num')).toHaveText(`#${ticket}`);
  await expect(titleField(page)).toHaveValue('開通連携の検収項目を調整');
  await expectSquareTextField(titleField(page));
  await titleField(page).fill(changedTitle);
  await page.locator('#imSave').click();
  await expect(titleField(page)).toHaveValue(changedTitle);
  await page.reload();
  await expect(page.locator('.im-head .im-num')).toHaveText(`#${ticket}`);
  await expect(titleField(page)).toHaveValue(changedTitle);
  await page.locator('#imCloseFoot').click();
  await nav(page, 'タスク').click();
  await expect(page.locator(`#f-gantt [data-bar="${ticket}"]`)).toContainText(changedTitle);
});

test('B03 saves an editable TODO and refuses to complete its parent while TODOs remain', async ({ page }) => {
  test.setTimeout(60_000);
  const memo = '試験用の架空メモ';
  await page.goto('/');
  const todoParent = await page.evaluate(()=>{
    const hub=MockHub;
    const row=hub.addIssue({p:1,subject:'設置機器の照合',who:'佐藤 花子',requester:'佐藤 花子',status:'進行中',d:hub.state.today});
    hub.state.issueTodos[row.id]=[
      {id:'facility',who:'山田 太郎',d:hub.state.today,status:'完了',memo:'機器番号を照合済み'},
      {id:'reception',who:'佐藤 花子',d:hub.state.today,status:'進行中',memo:'添付書類を確認中'},
    ];
    hub.notify('検証フィクスチャ');
    return row.id;
  });
  await page.goto(`/?issue=${todoParent}`);
  await expect(page.getByRole('textbox', { name: 'TODO 1のメモ', exact: true })).toBeEditable();
  await expect(page.getByRole('textbox', { name: 'TODO 2のメモ', exact: true })).toHaveCount(0);
  await expect(page.getByRole('cell', { name: '添付書類を確認中', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: /TODOを追加|TODO \d+を削除/ })).toHaveCount(0);
  await page.locator('#imCloseFoot').click();
  await page.getByRole('combobox', { name: '操作する人' }).selectOption('佐藤 花子');
  await page.goto(`/?issue=${todoParent}`);
  await expect(page.locator('.im-head .im-num')).toHaveText(`#${todoParent}`);
  const todoMemo = page.getByRole('textbox', { name: 'TODO 2のメモ', exact: true });
  const readMemo = () => page.evaluate(parent => window.MockHub.issueTodos.rows(parent)[1].memo,todoParent);
  const savedMemo = await readMemo();
  await todoMemo.fill(memo);
  await todoMemo.dispatchEvent('keydown',{key:'Enter',isComposing:true,bubbles:true,cancelable:true});
  expect(await readMemo()).toBe(savedMemo);
  await todoMemo.press('Enter');
  await page.reload();
  await expect(todoMemo).toHaveValue(memo);
  const state = page.getByLabel('状態更新', {exact:true});
  const save = page.locator('#imSave');
  await state.selectOption('承認待ち');
  await page.getByLabel('コメントを入力').fill('ブラウザ検証用の架空の成果');
  await save.click();
  await state.selectOption('完了');
  await save.click();
  await expect(page.getByText('未完了のTODOがあるため、タスクを完了できません', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.locator('[data-issue-state]')).toHaveText('承認待ち');
  await expect(todoMemo).toHaveValue(memo);
  const todoStatuses = page.getByRole('combobox', { name: /^TODO \d+のステータス$/ });
  for (const field of await todoStatuses.all()) await field.selectOption('完了');
  await expect(page.locator('[data-issue-state]')).toHaveText('承認待ち');
  await state.selectOption('完了');
  await save.click();
  await page.reload();
  await expect(page.locator('[data-issue-state]')).toHaveText('完了');
});

test('B04 shows the fixed day result for one person and updates it when the period moves', async ({ page }) => {
  await page.goto('/');
  await nav(page, '活動').click();
  await nav(page, '業務分担').click();
  const panel = page.locator('#activity-assignment');
  await panel.getByRole('combobox', { name: 'グループ' }).selectOption('システムG');
  await panel.getByRole('combobox', { name: '粒度' }).selectOption('day');
  await panel.getByRole('button', { name: '全解除', exact: true }).click();
  await panel.getByRole('checkbox', { name: '山田 太郎', exact: true }).check();
  const total = panel.getByRole('row', { name: /^合計 \(h\)/ });
  await expect(panel.getByText('2027-11-16', { exact: true })).toBeVisible();
  await expect(total.getByRole('cell').first()).toHaveText('2.5');
  await panel.getByRole('button', { name: '次へ' }).click();
  await expect(panel.getByText('2027-11-17', { exact: true })).toBeVisible();
  await expect(total.getByRole('cell').first()).toHaveText('0');
});

test('B05 drags a calendar card one 15-minute step on a 30-minute visual grid', async ({ page }) => {
  await page.goto('/');
  await nav(page, 'カレンダー').click();
  const track = page.locator('#f-cal .track[data-kind="plan"][data-day="16"]');
  const card = track.locator('.ev[data-issue="7102"]');
  await card.scrollIntoViewIfNeeded();
  const [hourSize, ruleSize] = (await track.locator('.grid-lines').evaluate(node => getComputedStyle(node).backgroundSize))
    .split(',').map(layer => parseFloat(layer.trim().split(' ')[1]));
  expect(hourSize).toBeGreaterThan(0);
  expect(ruleSize * 2).toBeCloseTo(hourSize);
  const top = await card.evaluate(node => parseFloat(node.style.top));
  expect((top - 1) / hourSize).toBeCloseTo(12.5);
  const box = await card.boundingBox();
  const x = box.x + box.width / 2;
  const y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + hourSize * 19 / 60, { steps: 5 });
  await page.mouse.up();
  await expect.poll(() => card.evaluate(node => parseFloat(node.style.top))).toBeCloseTo(top + hourSize / 4);
  await page.reload();
  await nav(page, 'カレンダー').click();
  await expect.poll(() => card.evaluate(node => parseFloat(node.style.top))).toBeCloseTo(top + hourSize / 4);
});

test('B06 switches the design theme in place and restores it from storage', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  await nav(page, 'カレンダー').click();
  const root = page.locator('html');
  const settings = page.getByRole('button', {name:'画面設定',exact:true});
  await expect(root).toHaveAttribute('data-ng-theme', 'fluent-teams');
  const box = await settings.boundingBox();
  await settings.hover();
  expect(await settings.boundingBox()).toEqual(box);
  await page.locator('.routine-task-list > summary').click();
  const card = page.locator('#f-cal .task[data-issue]').first();
  await card.hover({position:{x:30,y:15}});
  const cardBox = await card.boundingBox();
  await page.mouse.down();
  await expect(card).toHaveCSS('transform','none');
  expect(await card.boundingBox()).toEqual(cardBox);
  await page.mouse.up();
  await settings.click();
  const theme = page.locator('[data-lab-control="theme"]');
  const record = page.locator('#f-cal .ev[data-issue="7102"]').first();
  await expect(record).toBeAttached();
  await record.evaluate(node => { node.dataset.themeTestSentinel = 'retained'; });
  await theme.selectOption('current');
  await expect(root).toHaveAttribute('data-ng-theme', 'current');
  await expect(record).toHaveAttribute('data-theme-test-sentinel', 'retained');
  await theme.selectOption('fluent-teams');
  await expect(record).toHaveAttribute('data-theme-test-sentinel', 'retained');
  await page.getByRole('tab', {name:'比較・出力'}).click();
  await expect(theme).toBeHidden();
  await nav(page, 'Aを表示').click();
  await expect(root).toHaveAttribute('data-ng-theme', 'current');
  await nav(page, 'Bを表示').click();
  await expect(root).toHaveAttribute('data-ng-theme', 'fluent-teams');
  await expect(record).toHaveAttribute('data-theme-test-sentinel', 'retained');
  await page.getByRole('tab', {name:'表示',exact:true}).click();
  await theme.selectOption('current');
  await page.reload();
  await expect(root).toHaveAttribute('data-ng-theme', 'current');
});

test('B07 exports and imports a Fluent preset with its assessment and effective colors', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  await nav(page, '画面設定').click();
  const accent = page.locator('[data-lab-field="accent"]');
  await accent.locator('input[type="color"]').fill('#123456');
  await expect(accent).toContainText('#123456');
  await accent.getByRole('button', {name:'解除'}).click();
  await expect(accent).toContainText('有効 #5b5fc7');
  await page.getByRole('tab', {name:'比較・出力'}).click();
  await page.locator('[data-lab-name]').fill('Fluent比較');
  await nav(page,'名前を付けて保存').click();
  await page.locator('[data-lab-control="decision"]').selectOption('採用候補');
  await nav(page,'採用判断を記録').click();

  const download = async name => {
    const pending = page.waitForEvent('download');
    await nav(page,name).click();
    return readFile(await (await pending).path(),'utf8');
  };
  const json = await download('JSON出力');
  const spec = JSON.parse(json);
  expect(spec.config.theme).toBe('fluent-teams');
  expect(spec.decision.decision).toBe('採用候補');
  expect(spec.changes).toContainEqual(expect.objectContaining({key:'planned',after:'#e8ebfa'}));
  expect(await download('Markdown出力')).toContain('#e8ebfa');
  await nav(page,'Aを表示').click();
  await page.locator('[data-lab-import]').setInputFiles({
    name:'fluent.json', mimeType:'application/json', buffer:Buffer.from(json)
  });
  await expect(page.locator('html')).toHaveAttribute('data-ng-theme','fluent-teams');
  await page.locator('[data-lab-control="profile"]').selectOption({label:'Fluent比較'});
  await expect(page.locator('[data-lab-control="decision"]')).toHaveValue('採用候補');
});

test.describe('Calendar touch placement', () => {
  test.use({hasTouch:true,viewport:{width:1024,height:768}});

  for (const theme of ['fluent-teams','current']) {
    test('B08 places a shelf card at the previewed time by touch in ' + theme, async ({page, context, browserName}) => {
      test.skip(browserName !== 'chromium', 'Native touch injection uses the Chromium DevTools protocol');
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      if (theme === 'current') {
        await page.addInitScript(() => localStorage.setItem('new-gantt-mockup-design-lab-v2',
          JSON.stringify({version:2,config:{theme:'current'}})));
      }
      await page.goto('/');
      await nav(page, 'カレンダー').click();
      await expect(page.locator('html')).toHaveAttribute('data-ng-theme',theme);
      await page.locator('.routine-task-list > summary').tap();
      const shelfCard = page.locator('#f-cal #shelf .task[data-issue="7101"]:visible').first();
      const track = page.locator('#f-cal .track[data-kind="plan"][data-day="16"]');
      const placed = track.locator('.ev[data-timeline-entry="plan"][data-issue="7101"]');
      await expect(placed).toHaveCount(0);
      await expect(shelfCard).toBeVisible();
      await shelfCard.scrollIntoViewIfNeeded();
      await track.evaluate(node => {
        const scroller = node.closest('.calwrap');
        const bounds = scroller.getBoundingClientRect();
        const hour = parseFloat(getComputedStyle(node.querySelector('.grid-lines')).backgroundSize.split(',')[0].trim().split(' ')[1]);
        scroller.scrollTop += node.getBoundingClientRect().top + hour * 12.28 - (bounds.top + bounds.height * 0.75);
      });
      const [source, target] = await Promise.all([shelfCard.boundingBox(),track.boundingBox()]);
      const hour = await track.locator('.grid-lines').evaluate(node =>
        parseFloat(getComputedStyle(node).backgroundSize.split(',')[0].trim().split(' ')[1])
      );
      const start = {x:source.x+30,y:source.y+15};
      const end = {x:target.x+30,y:target.y+hour*12.28};
      const cdp = await context.newCDPSession(page);
      await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]});
      for (let step=1;step<=5;step++) {
        const x=start.x+(end.x-start.x)*step/5, y=start.y+(end.y-start.y)*step/5;
        await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x,y}]});
      }
      expect(errors).toEqual([]);
      const preview = track.locator('.v68-aligned');
      await expect(preview).toBeVisible();
      await expect(preview).toContainText(/\d{1,2}:(00|15|30|45)/);
      const previewTop = await preview.evaluate(node=>parseFloat(node.style.top));
      expect((previewTop - 0.5) / (hour / 4)).toBeCloseTo(Math.round((previewTop - 0.5) / (hour / 4)));
      await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
      await expect(placed).toBeAttached();
      const placedTop = await placed.evaluate(node=>parseFloat(node.style.top));
      expect(Math.abs(placedTop-previewTop)).toBeLessThanOrEqual(1);
      await page.reload();
      await expect(placed).toBeAttached();
      expect(await placed.evaluate(node=>parseFloat(node.style.top))).toBe(placedTop);
    });
  }
});
