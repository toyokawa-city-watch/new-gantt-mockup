export async function openUnitBudgetTools(page, versionId) {
  const unit = page.locator(`#tbl [data-gantt-version="${versionId}"]`);
  const visibleUnit = page.locator('#tbl .version [data-gantt-version]').first();
  await (await unit.count() ? unit : visibleUnit).click();
  const dialog = page.locator('#mgDialog');
  await dialog.locator('[data-scope-tab="budget"]').click();
  await dialog.getByRole('button', { name: '予算の集計・管理' }).click();
  return dialog;
}
