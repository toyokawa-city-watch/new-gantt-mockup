import { expect } from '@playwright/test';

export async function expectSquareTextField(field) {
  for (const corner of ['top-left', 'top-right', 'bottom-right', 'bottom-left']) {
    await expect(field).toHaveCSS(`border-${corner}-radius`, '0px');
  }
}
