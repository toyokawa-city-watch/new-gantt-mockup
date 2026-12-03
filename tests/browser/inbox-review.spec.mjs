import { expectSquareTextField } from './text-field-assertions.mjs';
import { expect, test } from '@playwright/test';

const home = page => page.getByRole('navigation', {name:'ホームの表示'});
const inbox = page => page.locator('#f-inbox');
const detail = page => inbox(page).locator('#mock-inbox-detail');
const openInbox = page => home(page).getByRole('button', {name:/^Inbox/}).click();
const notice = (page, key) => inbox(page).locator(`[data-key="${key}"]`);
const stateOf = (page, issueId, key) => page.evaluate(({issueId,key}) => {
  const hub = window.MockHub;
  return {status:hub.state.rows.find(row=>row.id===issueId).status,
    journals:hub.state.journals[issueId], unread:hub.inbox.item(key)?.unread};
}, {issueId,key});

test('Inboxの未読が0件・1桁・2桁と変わってもタブ幅と選択を保つ', async ({ page, browserName }) => {
  test.setTimeout(browserName === 'webkit' ? 120_000 : 60_000);
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/');
  const tab = home(page).getByRole('button', { name: /^Inbox/ });
  const calendar = home(page).getByRole('button', { name: 'カレンダー', exact: true });
  const portal = home(page).getByRole('button', { name: 'ポータル', exact: true });
  const badge = page.locator('#home-unread');
  const positions = () => Promise.all([portal, calendar, tab].map(control => control.boundingBox()));
  await openInbox(page);
  await expect(badge).toHaveText(/^\([1-9]\d*\)$/);
  const initial = await positions();
  await inbox(page).getByRole('button', { name: '全て既読' }).click();
  await expect(tab).toHaveAccessibleName('Inbox');
  await expect(tab).toHaveAttribute('aria-current', 'page');
  expect(await positions()).toEqual(initial);

  async function appendNotices(first, count) {
    await page.evaluate(({first, count}) => {
      const hub = window.MockHub;
      const row = hub.state.rows.find(item => hub.canViewIssue(item.id));
      const journals = hub.state.journals[row.id] ??= [];
      for (let i = first; i < first + count; i++) {
        journals.push({uid: 'badge-width-' + i, by: '佐藤 花子', action: 'コメント',
          at: hub.state.today + 'T09:00:00+09:00', text: '未読件数を確認する架空通知', recipient: hub.who()});
      }
      hub.notify('未読件数の幅を検証');
    }, {first, count});
  }
  await appendNotices(0, 9);
  await expect(tab).toHaveAccessibleName('Inbox (9)');
  const nine = await positions();
  expect(nine).toEqual(initial);
  await appendNotices(9, 1);
  await expect(tab).toHaveAccessibleName('Inbox (10)');
  expect(await positions()).toEqual(nine);
  expect(await page.evaluate(() => window.MockHub.inbox.query().unreadTotal)).toBe(10);

  await page.setViewportSize({ width: 1440, height: 900 });
  await calendar.press('Enter');
  await expect(calendar).toHaveAttribute('aria-current', 'page');
  await expect(page.locator('#f-cal')).toBeVisible();
  await tab.press('Enter');
  await expect(tab).toHaveAccessibleName('Inbox (10)');
  await expect(tab).toHaveAttribute('aria-current', 'page');
  await expect(inbox(page)).toBeVisible();

  await inbox(page).getByRole('button', { name: '未読 (10)', exact: true }).click();
  await notice(page,'badge-width-9').click();
  await expect(tab).toHaveAccessibleName('Inbox (9)');
  await expect(notice(page,'badge-width-9')).toHaveCount(0);
  await expect(detail(page)).toContainText('開いた通知を既読にしました');
  await expect(detail(page).locator('#mock-inbox-thread')).toContainText('未読件数を確認する架空通知');
  await inbox(page).getByRole('button', { name: '未読 (9)', exact: true }).click();
  await expect(detail(page)).not.toContainText('開いた通知を既読にしました');
});

test('keeps actions after read-all, then saves approval and return across the workspace', async ({ page }) => {
  test.setTimeout(100_000);
  await page.goto('/');
  const ids = await page.evaluate(() => {
    const hub = window.MockHub;
    const add = (key, title) => {
      const row = hub.addIssue({p:1, subject:title, status:'承認待ち', who:'佐藤 花子', requester:'山田 太郎', d:hub.state.today});
      hub.state.journals[row.id] = [{uid:key, action:'復命', at:new Date().toISOString(), by:'佐藤 花子', text:'検収をお願いします'}];
      return row.id;
    };
    const result = {approve:add('review-approve','架空の即時検収'), return:add('review-return','架空の即時差し戻し')};
    hub.notify('fixture-inbox-review');
    return result;
  });

  await openInbox(page);
  await expect(inbox(page).getByRole('button', {name:/要アクション/})).toHaveAttribute('aria-pressed','true');
  for (const filter of [/^未読/, /^コメント/, /^すべて/]) await expect(inbox(page).getByRole('button', {name:filter})).toBeVisible();
  await expect(notice(page,'review-approve')).toContainText('検収依頼');
  await expect(notice(page,'review-approve')).toContainText('期日 本日');
  await inbox(page).getByRole('button', {name:'全て既読'}).click();
  await expect(home(page).getByRole('button', {name:'Inbox', exact:true})).toBeVisible();
  await expect(notice(page,'review-approve')).toBeVisible();
  expect(await page.evaluate(() => window.MockHub.inbox.query({type:'action'}).items.some(item => item.key==='review-approve'))).toBe(true);
  await home(page).getByRole('button', {name:'ポータル', exact:true}).click();
  await expect(page.locator('[data-portal-inspections]').getByRole('button', {name:/架空の即時検収/})).toBeVisible();
  await openInbox(page);

  await notice(page,'review-approve').click();
  await expect(detail(page).locator('.inbox-state')).toHaveText('承認待ち');
  const text = detail(page).getByRole('textbox', {name:'検収コメント・差し戻し理由'});
  await expectSquareTextField(text);
  const unread = inbox(page).getByRole('button', { name: '未読 (0)', exact: true });
  const actions = inbox(page).getByRole('button', { name: /要アクション/ });
  await unread.click();
  await expect(detail(page).getByRole('textbox')).toHaveCount(0);
  await expect(detail(page).getByRole('button', {name:/検収完了|差し戻し/})).toHaveCount(0);
  await actions.click();
  await notice(page,'review-approve').click();
  await text.fill('未送信の検収コメント');
  await unread.click();
  await expect(detail(page)).toContainText('一覧の対象外');
  await expect(detail(page)).toContainText('架空の即時検収');
  await expect(text).toHaveValue('未送信の検収コメント');
  await actions.click();
  await expect(detail(page)).not.toContainText('一覧の対象外');
  await expect(text).toHaveValue('未送信の検収コメント');
  const complete = detail(page).getByRole('button', {name:/コメント付きで検収完了/});
  await text.fill('確認して受け入れました');
  const beforeFailure = await stateOf(page,ids.approve,'review-approve');
  await page.evaluate(() => {
    window.mockStorageSet = Storage.prototype.setItem;
    Storage.prototype.setItem = () => { throw new Error('fixture-save-failure'); };
  });
  await complete.click();
  await expect(page.locator('#hub-toast')).toContainText('保存できませんでした');
  expect(await stateOf(page,ids.approve,'review-approve')).toEqual(beforeFailure);
  await page.evaluate(() => { Storage.prototype.setItem = window.mockStorageSet; });
  await complete.click();
  await expect(notice(page,'review-approve')).toHaveCount(0);
  await expect(detail(page)).not.toContainText('架空の即時検収');
  await inbox(page).getByRole('button', {name:/^すべて/}).click();
  await expect(notice(page,'review-approve').locator('.inbox-state')).toHaveText('完了');
  await notice(page,'review-approve').click();
  await expect(detail(page).locator('#mock-inbox-thread')).toContainText('確認して受け入れました');
  await inbox(page).getByRole('button', {name:/要アクション/}).click();
  await expect(page.locator('#issueModal')).not.toHaveClass(/\bopen\b/);
  await page.getByRole('button', {name:'タスク', exact:true}).click();
  await expect(page.locator(`#tbl [data-cell="${ids.approve}:status"]`)).toContainText('完了');
  await page.locator(`#tbl a.idlink[href*="issue=${ids.approve}"]`).click();
  await expect(page.locator('#issueModal')).toContainText('確認して受け入れました');
  await page.locator('#imCloseFoot').click();
  await page.getByRole('button', {name:'ホーム', exact:true}).click();
  await home(page).getByRole('button', {name:'ポータル', exact:true}).click();
  await expect(page.locator('[data-portal-inspections]').getByRole('button', {name:/架空の即時検収/})).toHaveCount(0);
  await openInbox(page);

  await notice(page,'review-return').click();
  const returnButton = detail(page).getByRole('button', {name:'コメント付きで差し戻し'});
  await returnButton.click();
  await expect(detail(page).getByRole('status')).toContainText('差し戻し理由を入力してください');
  await text.fill('添付資料を追加してください');
  await returnButton.click();
  await expect(detail(page)).not.toContainText('架空の即時差し戻し');
  await inbox(page).getByRole('button', {name:/^すべて/}).click();
  await notice(page,'review-return').click();
  await expect(detail(page).locator('.inbox-state')).toHaveText('差し戻し');
  await expect(detail(page).locator('#mock-inbox-thread')).toContainText('添付資料を追加してください');
  await detail(page).getByRole('button', {name:/単票で開く/}).click();
  await expect(page.locator('#imTitle')).toHaveValue('架空の即時差し戻し');
  await page.locator('#imCloseFoot').click();
  await page.reload();
  expect((await stateOf(page,ids.approve,'review-approve')).status).toBe('完了');
  expect((await stateOf(page,ids.return,'review-return')).status).toBe('差し戻し');
  await page.locator('#actor').selectOption('佐藤 花子');
  await openInbox(page);
  await expect(inbox(page).locator('#mock-inbox-list').getByRole('button', {name:/架空の即時差し戻し/})).toContainText('差し戻し');
  await home(page).getByRole('button', {name:'ポータル', exact:true}).click();
  const returned = page.locator('#f-portal').getByRole('button', {name:/架空の即時差し戻し/});
  const returnedCount = page.locator('#f-portal [data-portal-count="returned"]');
  const countBeforeResubmission = Number((await returnedCount.textContent()).replace('件',''));
  await expect(returned).toBeVisible();
  await returned.click();
  await page.getByLabel('状態更新',{exact:true}).selectOption('承認待ち');
  await page.getByLabel('コメントを入力').fill('添付資料を追加しました');
  await page.locator('#imSave').click();
  await page.locator('#imCloseFoot').click();
  await expect(returnedCount).toHaveText(`${countBeforeResubmission - 1}件`);
  await expect(returned.locator('xpath=ancestor::tr').locator('.portal-status')).toHaveText('承認待ち');
});

test('cancels a linked execution confirmation without saving a status, comment or read marker', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  const id = await page.evaluate(() => {
    const hub = window.MockHub;
    const row = hub.state.rows.find(item => item.id === 822);
    row.who='佐藤 花子'; row.requester='山田 太郎'; row.status='承認待ち';
    hub.state.journals[row.id] = [{uid:'execution-review', action:'復命', at:new Date().toISOString(), by:row.who, text:'執行タスクの検収を依頼します'}];
    hub.notify('fixture-inbox-execution');
    return row.id;
  });
  await openInbox(page);
  const before = await stateOf(page,id,'execution-review');
  expect(before.unread).toBe(true);
  await notice(page,'execution-review').click();
  const textbox = detail(page).getByRole('textbox', {name:'検収コメント・差し戻し理由'});
  await textbox.fill('このコメントはキャンセルします');
  const complete = detail(page).getByRole('button', {name:/コメント付きで検収完了/});
  const confirmation = page.getByRole('dialog', {name:'執行タスクの完了と執行額の確定'});
  for (const dismiss of [
    () => confirmation.getByRole('button', {name:'キャンセル'}).click(),
    () => page.keyboard.press('Escape'),
    () => page.mouse.click(3,3),
  ]) {
    await complete.click();
    await expect(confirmation).toBeVisible();
    await dismiss();
    await expect(confirmation).toBeHidden();
    await expect(textbox).toHaveValue('このコメントはキャンセルします');
    expect(await stateOf(page,id,'execution-review')).toEqual(before);
  }
  await page.reload();
  expect(await stateOf(page,id,'execution-review')).toEqual(before);
  await openInbox(page);
  await notice(page,'execution-review').click();
  await textbox.fill('登録された執行額を確認しました');
  await complete.click();
  await expect(confirmation.getByRole('button', {name:'執行額を確定してタスク完了'})).toBeDisabled();
  await confirmation.getByRole('button', {name:'すべて予定額を反映'}).click();
  await confirmation.getByRole('button', {name:'執行額を確定してタスク完了'}).click();
  await expect(confirmation).toBeHidden();
  await expect(notice(page,'execution-review')).toHaveCount(0);
  await expect(detail(page).getByRole('button', { name:/検収完了/ })).toHaveCount(0);
  expect((await stateOf(page,id,'execution-review')).unread).toBe(false);
  await inbox(page).getByRole('button', {name:/^すべて/}).click();
  await notice(page,'execution-review').click();
  await expect(detail(page).locator('.inbox-state')).toHaveText('完了');
});
