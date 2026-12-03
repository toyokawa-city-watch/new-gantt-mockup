import { expectSquareTextField } from './text-field-assertions.mjs';
import { expect, test } from '@playwright/test';

const screen = page => page.locator('#f-cal');
const openCalendar = page => page.getByRole('navigation', { name: 'ホームの表示' }).getByRole('button', { name: 'カレンダー', exact: true }).click();
const button = (page, name) => screen(page).getByRole('button', { name, exact: true });
const routine = page => page.evaluate(() => window.MockHub.state.entries.filter(entry => entry.calendarRoutine));

test('狭幅でも週移動、表示切替、日常活動の登録ができる', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 900 });
  await page.goto('/');
  await openCalendar(page);
  const cal = screen(page);
  await button(page, '週').click();
  const range = cal.locator('.toolbar .range');
  const current = await range.innerText();
  const next = button(page, '次の週');
  const withinCalendar = control => control.evaluate(node => {
    const { left, top, width, height } = node.getBoundingClientRect();
    const hit = document.elementFromPoint(left + width / 2, top + height / 2);
    return node.contains(hit) ? 'button' : hit?.className ?? 'outside viewport';
  });
  await expect.poll(() => withinCalendar(next)).toBe('button');
  await next.click();
  await expect(range).not.toHaveText(current);
  await button(page, '今週').click();
  await expect(range).toHaveText(current);
  const actual = button(page, '実績のみ');
  await expect.poll(() => withinCalendar(actual)).toBe('button');
  await actual.click();
  await expect(actual).toHaveAttribute('aria-pressed', 'true');
  await expect(cal.locator('.ev[data-timeline-entry="plan"], .ev[data-timeline-entry="outlook"]')).toHaveCount(0);
  await cal.locator('[data-routine-add]').first().click();
  await expect.poll(async () => (await routine(page)).length).toBe(1);
  await expect(range).toHaveText(current);
});

test.describe('820pxのカレンダーのタッチ操作', () => {
  test.use({ viewport: { width: 820, height: 900 }, hasTouch: true });

  test('日常活動を着地プレビューと同じ時刻に登録できる', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'タッチジェスチャーの送信に Chromium CDP を使用');
    await page.goto('/');
    await openCalendar(page);
    const cal = screen(page);
    const source = cal.locator('[data-calendar-routine]').first();
    const track = cal.locator('.unified-track');
    const target = await track.evaluate(node => {
      const wrapper = node.closest('.calwrap');
      const halfHour = parseFloat(getComputedStyle(node.querySelector('.grid-lines')).backgroundSize.split(',')[1].trim().split(' ')[1]);
      const offset = 24.5 * halfHour;
      const visible = wrapper.getBoundingClientRect();
      wrapper.scrollTop += node.getBoundingClientRect().top + offset - (visible.top + visible.height * 0.65);
      const rect = node.getBoundingClientRect();
      return { x: rect.left + 40, y: rect.top + offset + 2 };
    });
    const box = await source.boundingBox();
    const touch = await page.context().newCDPSession(page);
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: box.x + 20, y: box.y + box.height / 2 }],
    });
    await touch.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [target] });
    const preview = track.locator('.v68-aligned .paint-badge');
    await expect(preview).toHaveText(/^\d{2}:\d{2}–/);
    const [hours, minutes] = (await preview.innerText()).slice(0, 5).split(':').map(Number);
    expect(minutes % 15).toBe(0);
    await touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(async () => (await routine(page))[0]?.s).toBe(hours * 60 + minutes);
  });
});

test('週5日が1列ずつ収まり、＋の即実績・別週・選択日・Undoが動作する', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 1280, height: 960 });
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.goto('/');
  await openCalendar(page);
  const cal = screen(page);
  const add = cal.locator('[data-routine-add]').first();
  await add.click();
  await expect.poll(async () => (await routine(page))[0]?.date).toBe('2027-11-16');
  await cal.locator('#toastUndo').click();
  await button(page, '週').click();
  const tracks = cal.locator('.unified-track');
  await expect(tracks).toHaveCount(5);
  const startOverlap = await tracks.first().evaluate(track => {
    const halfHour = parseFloat(getComputedStyle(track.querySelector('.grid-lines')).backgroundSize.split(',')[1].trim().split(' ')[1]);
    const time = track.getBoundingClientRect().top + 17 * halfHour;
    return track.closest('.col').querySelector('.lanes').getBoundingClientRect().bottom - time;
  });
  expect(Math.abs(startOverlap)).toBeLessThanOrEqual(1);
  const edge = await tracks.last().boundingBox();
  const grid = await cal.locator('.calwrap').boundingBox();
  expect(edge.x + edge.width).toBeLessThanOrEqual(grid.x + grid.width + 1);
  await expect(cal.getByRole('heading', { name: '★ 日常活動（常設）' })).toBeVisible();
  await expect(button(page, '会議候補')).toHaveCount(0);
  await add.click();
  await expect.poll(async () => (await routine(page)).length).toBe(1);
  const [today] = await routine(page);
  expect(today).toMatchObject({ date: '2027-11-16', kind: 'act', id: null });
  expect(today.s).toBeGreaterThanOrEqual(645);
  expect(today.s % 15).toBe(0);
  await expect(cal.locator('#toast')).toContainText(/11\/16.*定常活動を登録しました/);
  await expect(cal.locator('.routine-highlight')).toHaveAttribute('data-entry-uid', today.uid);
  expect(await page.evaluate(() => window.MockHub.directoryPerson(window.MockHub.who()).visibleActivity.routine)).toBeGreaterThan(1.25);
  await cal.locator('#toastUndo').click();
  await expect.poll(async () => (await routine(page)).length).toBe(0);

  await button(page, '前の週').click();
  await add.click();
  await expect.poll(async () => (await routine(page))[0]?.date).toBe('2027-11-08');
  await cal.locator('#toastUndo').click();
  await cal.locator('[data-timeline-day="2027-11-11"]').click();
  await expect(tracks).toHaveCount(5);
  await add.click();
  await expect.poll(async () => (await routine(page))[0]?.date).toBe('2027-11-11');
  const [kept] = await routine(page);
  await button(page, '実績のみ').click();
  await expect(cal.locator('.ev[data-timeline-entry="plan"], .ev[data-timeline-entry="outlook"]')).toHaveCount(0);
  await expect(cal.locator('[data-entry-uid="' + kept.uid + '"]')).toBeAttached();
  await page.getByRole('navigation', { name: 'アプリ' }).getByRole('button', { name: '活動', exact: true }).click();
  await page.reload();
  expect(await routine(page)).toEqual([kept]);
  await openCalendar(page);
  await button(page,'週').click();
  await cal.locator('#calendar-weekends').check();
  await cal.locator('[data-timeline-day="2027-11-20"]').click();
  await cal.locator('#calendar-weekends').uncheck();
  await expect(cal.locator('[data-timeline-day="2027-11-16"]')).toHaveAttribute('aria-pressed','true');
  expect(errors).toEqual([]);
});

test('自分の作業予定を昇格し、Outlookは元の予定を保って別実績を作る', async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto('/');
  await openCalendar(page);
  const result = await page.evaluate(() => {
    const hub = window.MockHub;
    const user = hub.who();
    const entries = hub.state.entries.filter(entry => entry.user === user);
    const card = hub.activity.cards('project', 1)[0];
    const common = { user, kind: 'plan', date: hub.state.today, p: 1, granularity: 'time', scopeType: 'project',
      scopeId: '1', activityId: card.activityId, cat: card.cat };
    const plan = { ...common, uid: 'calendar-own-plan-test', id: 7102, s: 480, e: 510, t: '自分の作業予定の試験' };
    const outlook = { ...common, uid: 'calendar-outlook-test', id: null, outlook: true, s: 525, e: 555, t: 'Outlook参照予定の試験' };
    return hub.setEntries(user, [...entries, plan, outlook]);
  });
  expect(result).toBe(true);
  const read = () => page.evaluate(() => window.MockHub.state.entries.filter(entry =>
    entry.uid.startsWith('calendar-') || entry.sourceUid === 'calendar-outlook-test'));
  const outlookBefore = (await read()).find(entry => entry.outlook);
  const cal = screen(page);
  const plan = cal.locator('[data-entry-uid="calendar-own-plan-test"]');
  await plan.getByRole('button', { name: /^実績へ昇格/ }).press('Enter');
  await expect(plan).toHaveAttribute('data-timeline-entry', 'act');
  expect((await read()).find(entry => entry.uid === 'calendar-own-plan-test').kind).toBe('act');
  const outlook = cal.locator('[data-entry-uid="calendar-outlook-test"]');
  await expect(outlook.locator('.rs')).toHaveCount(0);
  await outlook.dblclick({ position: { x: 10, y: 5 } });
  await expect(cal.locator('#entryDlg')).toBeHidden();
  await page.evaluate(() => window.MockHub.openWorkEntry('calendar-outlook-test'));
  const readonly = cal.locator('#entryDlg');
  await expect(readonly).toBeVisible();
  await expect(readonly.locator('#eSave, #eDel')).toHaveCount(0);
  await readonly.getByRole('button', { name: '閉じる', exact: true }).first().click();
  await button(page,'日').click();
  await outlook.getByRole('button', { name: /^別レコードで実績化/ }).click();
  const entry = cal.locator('#entryDlg');
  await expect(entry).toBeVisible();
  await expect(entry.getByLabel('タスク進捗率')).toHaveCount(0);
  await expectSquareTextField(entry.locator('#eT'));
  await expectSquareTextField(entry.locator('#eContent'));
  await entry.locator('#eSave').click();
  await expect(entry).toBeHidden();
  await expect(outlook).toHaveCount(0);
  await cal.locator('#calendar-outlook-overlay').check();
  await expect(outlook).toBeVisible();
  const stored = await read();
  expect(stored.find(entry => entry.outlook)).toEqual(outlookBefore);
  expect(stored.filter(entry => entry.sourceUid === 'calendar-outlook-test').map(entry => entry.kind)).toEqual(['act']);
  await page.reload();
  expect(await read()).toEqual(stored);
});

test('日常活動とタスクを同じ時間軸へドラッグし、実績と予定に分ける', async ({ page }) => {
  test.setTimeout(75_000);
  await page.goto('/');
  await openCalendar(page);
  const cal = screen(page);
  const track = cal.locator('.unified-track');
  async function dropAt(source, minute) {
    await source.scrollIntoViewIfNeeded();
    const position = center => track.evaluate((node, {minute,center}) => {
      const wrapper = node.closest('.calwrap');
      const hour = parseFloat(getComputedStyle(node.querySelector('.grid-lines')).backgroundSize.split(',')[0].trim().split(' ')[1]);
      const y = minute * hour / 60;
      const visible = wrapper.getBoundingClientRect();
      if (center) wrapper.scrollTop += node.getBoundingClientRect().top + y - (visible.top + visible.height * 0.65);
      const trackRect = node.getBoundingClientRect();
      return { x: trackRect.left + 40, y: trackRect.top + y + 2 };
    }, {minute,center});
    await position(true);
    const box = await source.boundingBox();
    const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    await page.mouse.move(start.x, start.y);
    await page.mouse.down();
    await page.mouse.move(start.x - 10, start.y);
    await expect.poll(async () => {
      const target = await position(false);
      await page.mouse.move(target.x, target.y);
      await page.mouse.move(target.x + 1, target.y);
      await track.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      const current = await position(false);
      const [preview] = await track.locator('.v68-aligned .paint-badge').allTextContents();
      const [hour, minuteOfHour] = preview?.match(/^(\d+):(\d+)/)?.slice(1).map(Number) ?? [];
      return Math.abs(current.y - target.y) < 1 && hour * 60 + minuteOfHour === minute;
    }).toBe(true);
    await page.mouse.up();
  }
  await dropAt(cal.locator('[data-calendar-routine]').nth(1), 735);
  await expect.poll(async () => (await routine(page))[0]?.s).toBe(735);
  expect((await routine(page))[0]).toMatchObject({ kind: 'act', id: null });
  await expect(cal.locator('#entryDlg')).toBeHidden();

  await cal.locator('.routine-task-list > summary').click();
  const shelfCard = cal.locator('#shelf .task[data-issue="7101"]').first();
  await dropAt(shelfCard, 420);
  const planned = cal.locator('.ev[data-timeline-entry="plan"][data-issue="7101"]');
  await expect(planned).toHaveCount(1);
  await expect(cal.locator('#entryDlg')).toBeHidden();
  const uid = await planned.getAttribute('data-entry-uid');
  const card = cal.locator('[data-entry-uid="' + uid + '"]');
  await card.getByRole('button', { name: /^実績へ昇格/ }).click();
  await expect(card).toHaveAttribute('data-timeline-entry', 'act');
});
