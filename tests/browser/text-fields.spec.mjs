import { expect, test } from '@playwright/test';
import { expectSquareTextField } from './text-field-assertions.mjs';

test('狭幅の別テーマでも題名欄の四隅と編集の取消を確認できる', async ({ page }) => {
  test.setTimeout(90_000);
  await page.setViewportSize({ width: 390, height: 900 });
  await page.addInitScript(() => localStorage.setItem('new-gantt-mockup-design-lab-v2',
    JSON.stringify({ version: 2, config: { theme: 'current' } })));
  await page.goto('/?issue=7102');
  await expect(page.locator('html')).toHaveAttribute('data-ng-theme', 'current');
  const title = page.getByPlaceholder('タスクの題名');
  await expectSquareTextField(title);
  const storedTitle = await title.inputValue();
  await title.press('Tab');
  await page.keyboard.press('Shift+Tab');
  await expect(title).toBeFocused();
  await expect(title).not.toHaveCSS('box-shadow', 'none');
  await title.fill('保存しない架空の題名');
  await page.locator('#imCloseFoot').click();
  await expect(page.locator('#issueModal')).not.toHaveClass(/\bopen\b/);
  await page.goto('/?issue=7102');
  await expect(title).toHaveValue(storedTitle);
});
