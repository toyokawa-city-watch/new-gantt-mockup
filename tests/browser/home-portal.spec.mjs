import { expect, test } from '@playwright/test';

const home = page => page.getByRole('navigation', { name: 'ホームの表示' });
const portal = page => page.locator('#f-portal');
const top = (page, name) => page.locator('#app-header').getByRole('button', { name, exact: true });

test('自分の検収待ちは全て既読の後も残り、差し戻しと再提出が担当者に反映される', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await expect(home(page).getByRole('button')).toHaveText(['ポータル', 'カレンダー', /^Inbox/]);
  await expect(portal(page)).toBeVisible();
  await expect(portal(page).getByRole('heading', { name: '予算', exact: true })).toHaveCount(0);
  const actor = page.locator('#actor');
  await actor.selectOption('佐藤 花子');
  const returned = portal(page).locator('[data-portal-count="returned"]');
  const initial = Number((await returned.innerText()).replace('件', ''));
  await expect(portal(page).getByRole('button', { name: '管理対象', exact: true })).toBeHidden();
  await actor.selectOption('山田 太郎');
  const issue = await page.evaluate(() => {
    const hub = window.MockHub;
    const added = hub.addIssue({ p: 1, subject: 'ポータル検証用の架空の検収', who: '佐藤 花子', requester: '山田 太郎', d: '2026-11-20' });
    hub.state.rows.find(row => row.id === added.id).status = '承認待ち';
    hub.state.journals[added.id] = [{ uid: 'portal-review', at: '2026-11-17 10:39', by: '佐藤 花子', text: '検収をお願いします', action: '復命', private: false }];
    hub.notify('ポータルの検証用データ');
    return added.id;
  });
  const inspection = portal(page).locator('[data-portal-inspections]').getByRole('button', { name: /ポータル検証用の架空の検収/ });
  await expect(inspection).toBeVisible();
  await home(page).getByRole('button', { name: /^Inbox/ }).click();
  const inbox = page.locator('#f-inbox');
  await inbox.getByRole('button', { name: '全て既読' }).click();
  await expect(home(page).getByRole('button', { name: 'Inbox', exact: true })).toBeVisible();
  await home(page).getByRole('button', { name: 'ポータル', exact: true }).click();
  await expect(inspection).toBeVisible();
  await home(page).getByRole('button', { name: 'Inbox', exact: true }).click();
  await inbox.getByRole('button', { name: /^すべて/ }).click();
  await inbox.getByRole('button', { name: /ポータル検証用の架空の検収/ }).click();
  await inbox.getByRole('link', { name: 'タスク #' + issue + ' の単票を開く' }).click();
  await page.locator('[data-mg-workflow="return"]').click();
  const dialog = page.locator('#mgDialog');
  await dialog.getByRole('textbox', { name: '差し戻し理由' }).fill('検証用の差し戻し理由');
  await dialog.getByRole('button', { name: '差し戻し', exact: true }).click();
  await page.locator('#imCloseFoot').click();
  await home(page).getByRole('button', { name: 'ポータル', exact: true }).click();
  await actor.selectOption('佐藤 花子');
  await expect(returned).toHaveText((initial + 1) + '件');
  await portal(page).getByRole('button', { name: /ポータル検証用の架空の検収/ }).click();
  await page.locator('[data-mg-workflow="report"]').click();
  await dialog.getByRole('textbox', { name: '成果・対応内容' }).fill('確認済みです');
  await dialog.getByRole('button', { name: '承認依頼', exact: true }).click();
  await page.locator('#imCloseFoot').click();
  await expect(returned).toHaveText(initial + '件');
  await actor.selectOption('山田 太郎');
  await inspection.click();
  await page.locator('[data-mg-workflow="return"]').click();
  await dialog.getByRole('textbox', { name: '差し戻し理由' }).fill('単票から再確認を依頼');
  await dialog.getByRole('button', { name: '差し戻し', exact: true }).click();
  await page.locator('#imCloseFoot').click();
  await actor.selectOption('佐藤 花子');
  await expect(returned).toHaveText((initial + 1) + '件');
  await portal(page).getByRole('button', { name: /ポータル検証用の架空の検収/ }).click();
  await page.locator('[data-im-f="status"]').selectOption('進行中');
  await page.locator('.im-panel').getByRole('button', { name: '保存', exact: true }).click();
  await page.locator('#imCloseFoot').click();
  await expect(returned).toHaveText(initial + '件');
  expect(errors).toEqual([]);
});

test('部署総額は3画面で一致し、非公開プロジェクトの詳細は表示されない', async ({ page }) => {
  test.setTimeout(75_000);
  await page.goto('/');
  const ownActivity = portal(page).getByRole('region', { name: /活動/ });
  const initialActivity = await ownActivity.innerText();
  await page.evaluate(() => {
    const hub = window.MockHub;
    const actor = hub.state.people.find(person => person.name === hub.who());
    actor.managedDepts.push('検算課');
    const project = { parent: 101, dept: '検算課', color: '#246fc4' };
    hub.state.projects.push(
      { ...project, id: 901, name: '公開の検算PJ', public: true, members: [actor.name], managers: [actor.name] },
      { ...project, id: 902, name: '非公開の検算PJ', public: false, members: [], managers: [] },
      { ...project, id: 903, dept: actor.dept, name: '自部署の非公開PJ', public: false, members: [], managers: [] },
    );
    hub.state.versions.push({ id: 9101, p: 901, name: '公開の検算ユニット' }, { id: 9102, p: 902, name: '非公開の検算ユニット' });
    hub.state.budgetCards.push(
      { id: 'portal-public', projectId: 901, versionId: 9101, fiscalYear: 2026, amount: 800000, account: '委託料', name: '公開費目' },
      { id: 'portal-private', projectId: 902, versionId: 9102, fiscalYear: 2026, amount: 200000, account: '委託料', name: '非公開費目' },
    );
    hub.state.rows.push({ ...hub.state.rows[0], id: 9199, p: 902, v: 9102, subject: '閲覧範囲外の検算タスク' });
    hub.state.entries.push({ uid: 'portal-private-act', user: actor.name, date: hub.state.today, kind: 'act',
      p: 903, scopeType: 'project', scopeId: '903', duration: 4, s: 540, e: 780, id: null });
    hub.notify('部署予算の検証用データ');
  });
  await expect(ownActivity).toHaveText(initialActivity, { useInnerText: true });
  const amount = '1,000,000円';
  const group = portal(page).getByRole('row', { name: /検算課/ });
  await portal(page).getByRole('button', { name: '管理対象', exact: true }).click();
  await expect(group).toContainText('部署予算（科目総額・非公開分含む）');
  await expect(group).toContainText(amount);
  await expect(group.getByRole('cell').first()).toHaveText('0 / 0 / 0');
  await expect(portal(page)).not.toContainText('非公開の検算');
  await group.getByRole('button').click();
  const directory = page.locator('#f-users');
  await expect(directory.getByRole('heading', { name: 'グループ単票 · 検算課' })).toBeVisible();
  await expect(directory).toContainText(amount);
  await expect(directory).not.toContainText('閲覧範囲外の検算タスク');
  await directory.getByRole('button', { name: '管理対象へ戻る' }).click();
  await expect(portal(page).getByRole('row', { name: /公開の検算PJ/ })).toContainText('予算枠 —');
  await portal(page).getByRole('button', { name: '公開の検算ユニット', exact: true }).click();
  const sheet = page.locator('#mgDialog');
  await expect(sheet.getByRole('heading', { name: 'ユニット単票 · 公開の検算ユニット' })).toBeVisible();
  await expect(sheet.getByRole('region', { name: '配下タスクの執行' })).toContainText('実績 —');
  await sheet.getByRole('button', { name: '管理対象へ戻る' }).click();
  await top(page, '予算').click();
  await expect(page.locator('[data-budget-departments]')).toContainText('検算課 ' + amount);
  await page.locator('#actor').selectOption('佐藤 花子');
  await expect(page.locator('[data-budget-departments]')).toBeHidden();
  await top(page, 'ホーム').click();
  await expect(portal(page).getByRole('button', { name: '管理対象', exact: true })).toBeHidden();
  await expect(portal(page).getByRole('button', { name: '自分', exact: true })).toHaveAttribute('aria-pressed', 'true');
});
