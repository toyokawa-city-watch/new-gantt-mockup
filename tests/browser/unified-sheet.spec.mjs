import { expect, test } from '@playwright/test';

test('task save commits attributes, status and the reason in one journal', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  const id = await page.evaluate(() => window.MockHub.addIssue({
    p: 1, subject: '単票一括保存の確認', requester: '山田 太郎', who: '佐藤 花子', status: '承認待ち',
  }).id);
  await page.goto('/?issue=' + id);
  const sheet = page.locator('#issueModal');
  const title = sheet.locator('#imTitle');
  const status = sheet.getByLabel('状態更新', {exact: true});
  const comment = sheet.getByLabel('コメントを入力');
  const save = sheet.getByRole('button', {name: '変更とコメントをまとめて保存'});
  const read = () => page.evaluate(id => {
    const { rows, journals } = window.MockHub.state;
    return {row: rows.find(row => row.id === id), journals: journals[id]};
  }, id);
  const before = await read();
  await title.fill('単票一括保存後');
  await status.selectOption('差し戻し');
  await save.click();
  await expect(sheet.getByRole('alert')).toContainText('差し戻し理由');
  expect(await read()).toEqual(before);
  await comment.fill('資料を追加してください');
  const privateBox=sheet.getByLabel('非公開',{exact:true});
  const privateLabel=sheet.locator('label.ck:has(#imCmtPriv)').getByText('非公開',{exact:true});
  await privateLabel.click();
  await expect(privateBox).toBeChecked();
  await save.click();
  await expect(sheet.getByRole('alert')).toContainText('公開コメント');
  expect(await read()).toEqual(before);
  await privateLabel.click();
  await expect(privateBox).not.toBeChecked();
  await page.evaluate(() => {
    window.originalSetItem = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new Error('fixture-save-failure'); };
  });
  await save.click();
  await expect(sheet.getByRole('alert')).toContainText('保存できませんでした');
  expect(await read()).toEqual(before);
  await expect(comment).toHaveValue('資料を追加してください');
  await page.evaluate(() => { Storage.prototype.setItem = window.originalSetItem; });
  await save.click();
  const result = await read();
  expect(result.row).toMatchObject({subject: '単票一括保存後', status: '差し戻し'});
  expect(result.journals).toHaveLength(before.journals.length + 1);
  expect(result.journals.at(-1)).toMatchObject({action: '差し戻し', text: '資料を追加してください'});
  expect(result.journals.at(-1).changes).toContain('状態：承認待ち → 差し戻し');
  await page.reload();
  await expect(title).toHaveValue('単票一括保存後');
  await expect(sheet).toContainText('資料を追加してください');
});

for (const width of [1440, 820]) {
  test('sheet navigation keeps the frame and uses explicit history at ' + width + 'px', async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({width,height:940});
    await page.goto('/');
    const id = await page.evaluate(() => {
      const hub = window.MockHub;
      const unit = hub.addVersion({p:1,name:'単票の移動確認用ユニット'});
      return hub.addIssue({p:1,v:unit.id,subject:'単票の移動確認用タスク'}).id;
    });
    await page.goto('/?issue=' + id);
    const sheet = page.locator('#issueModal');
    const panel = sheet.locator('.im-panel');
    const target = page.locator('#mgDialog');
    const back = container => container.getByRole('button', {name:'← 戻る'});
    const frame = await panel.boundingBox();
    expect(frame).not.toBeNull();
    const sameBounds = async () => {
      const current = await target.boundingBox();
      for (const key of ['x','y','width','height']) expect(Math.abs(current[key] - frame[key])).toBeLessThanOrEqual(1);
    };
    await expect(sheet.locator('input[type=range]')).toHaveCount(0);
    await expect(back(sheet)).toHaveCount(0);
    await sheet.getByRole('button',{name:'単票の移動確認用ユニット ↗'}).click();
    await expect(target).toBeVisible();
    await sameBounds();
    await expect(target.getByRole('complementary')).toHaveCount(0);
    await target.locator('[data-sheet-project]').click();
    await expect(target.locator('[data-project-sheet]')).toBeVisible();
    await sameBounds();
    await back(target).click();
    await back(target).click();
    await expect(panel).toBeVisible();
    await expect(sheet.locator('#imTitle')).toHaveValue('単票の移動確認用タスク');
    await page.mouse.move(frame.x + 10, frame.y + 50);
    await page.mouse.down();
    await page.mouse.move(1,1);
    await page.mouse.up();
    await expect(panel).toBeVisible();
    await page.mouse.click(1,1);
    await expect(panel).toBeHidden();
    await page.goto('/?issue=' + id);
    await page.keyboard.press('Escape');
    await expect(panel).toBeHidden();
    await page.goto('/?issue=' + id);
    await sheet.getByRole('button',{name:'閉じる',exact:true}).first().click();
    await expect(panel).toBeHidden();
  });
}

test('cancels execution approval atomically and locks every reopening state after monthly close', async ({ page }) => {
  test.setTimeout(65_000);
  await page.goto('/');
  const id = await page.evaluate(() => {
    const hub = window.MockHub;
    const row = hub.addIssue({p:1,subject:'閉鎖判定用の架空執行',status:'承認待ち',who:hub.who(),requester:hub.who()});
    hub.state.reservationBudget.executions.push({
      id:'sheet-execution',lineId:'L-141',taskId:row.id,name:'架空執行',pa:12000,aa:12000,pm:'2027-11',am:'2027-11'
    });
    hub.save();
    return row.id;
  });
  await page.goto('/?issue=' + id);
  const sheet = page.locator('#issueModal');
  const title = sheet.locator('#imTitle');
  const status = sheet.getByLabel('状態更新',{exact:true});
  const comment = sheet.getByLabel('コメントを入力');
  const save = sheet.locator('#imSave');
  const modal = page.getByRole('dialog',{name:'執行タスクの完了と執行額の確定'});
  const records = () => page.evaluate(id => {
    const { rows, journals } = window.MockHub.state;
    return { row: rows.find(row=>row.id===id), journalCount:journals[id].length };
  },id);
  const original = await records();
  await title.fill('承認と同時に更新');
  await status.selectOption('完了');
  await comment.fill('執行額の確認済み');
  await save.click();
  await expect(modal.locator('input[type=number]')).toHaveValue('1.2');
  await modal.getByRole('button',{name:'キャンセル'}).click();
  expect(await records()).toEqual(original);
  await expect(title).toHaveValue('承認と同時に更新');
  await expect(status).toHaveValue('完了');
  await expect(comment).toHaveValue('執行額の確認済み');
  await save.click();
  await modal.getByRole('button',{name:'執行額を確定してタスク完了'}).click();
  const approved = await records();
  expect(approved.row).toMatchObject({subject:'承認と同時に更新',status:'完了'});
  expect(approved.journalCount).toBe(original.journalCount+1);
  await page.evaluate(() => {
    window.MockHub.state.reservationBudget.closedUntil='2027-11';
    window.MockHub.save();
  });
  await page.reload();
  await expect(sheet).toContainText('月次締済');
  await expect(status).toHaveCount(0);
  const attempts = await page.evaluate(id => {
    const hub = window.MockHub;
    const expected = {...hub.state.rows.find(row=>row.id===id)};
    return ['進行中','承認待ち','差し戻し','新規'].map(status =>
      hub.saveIssueSheet(id,{status},{expected,actor:hub.who(),comment:'架空の解除理由'}));
  },id);
  expect(attempts.every(result=>result.includes('月次締済み'))).toBe(true);
  expect(await records()).toEqual(approved);
});

test('closing an attachment preview keeps the task sheet open', async ({ page }) => {
  await page.goto('/?issue=7102');
  const sheet = page.locator('#issueModal');
  const preview = sheet.locator('#lightbox');
  await sheet.locator('#imAttInput').setInputFiles({
    name:'架空の確認資料.txt', mimeType:'text/plain', buffer:Buffer.from('fictional attachment')
  });
  const attachment = sheet.getByRole('button',{name:'架空の確認資料.txt',exact:true});
  await attachment.click();
  await expect(preview).toHaveClass(/\bopen\b/);
  await preview.getByRole('button',{name:'閉じる'}).click();
  await expect(preview).not.toHaveClass(/\bopen\b/);
  await expect(sheet).toBeVisible();
  await attachment.click();
  await page.keyboard.press('Escape');
  await expect(preview).not.toHaveClass(/\bopen\b/);
  await expect(sheet).toBeVisible();
});
