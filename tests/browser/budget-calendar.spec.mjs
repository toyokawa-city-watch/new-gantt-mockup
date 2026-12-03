import {expect,test} from '@playwright/test';

const screen=page=>page.locator('#f-budget');
const button=(scope,name)=>scope.getByRole('button',{name,exact:true});

test('monthly rows open the source card in the common frame and restore the list position',async({page})=>{
  await page.setViewportSize({width:820,height:930});
  await page.goto('/');
  await button(page,'予算').click();
  const budget=screen(page);
  await button(budget,'月次予実').click();
  const scroll=budget.getByRole('region',{name:'予算の表'});
  const card=budget.locator('[data-budget-open="cards"][data-id="B-104"]').first();
  await card.focus();
  await scroll.evaluate(node=>{node.scrollLeft=280;});
  const before=await scroll.evaluate(node=>node.scrollLeft);
  expect(before).toBeGreaterThan(0);
  await page.keyboard.press('Enter');
  const sheet=page.locator('#mgDialog');
  await expect(sheet).toHaveAccessibleName(/予算カード単票.*B-104/);
  await button(sheet,'執行一覧').click();
  await expect(sheet.locator('[data-exec-id="E-009"]')).toContainText('11月度通信費確認');
  await sheet.getByRole('button',{name:'閉じる',exact:true}).first().click();
  await expect(button(budget,'月次予実')).toHaveAttribute('aria-pressed','true');
  expect(await scroll.evaluate(node=>node.scrollLeft)).toBeCloseTo(before,0);
});

test('monthly headers stay fixed on the tablet grid and filters can show an empty budget',async({page})=>{
  await page.setViewportSize({width:820,height:930});
  await page.goto('/');
  await button(page,'予算').click();
  const budget=screen(page);
  await budget.getByRole('combobox',{name:'部署',exact:true}).selectOption('');
  await button(budget,'月次予実').click();
  const scroll=budget.getByRole('region',{name:'予算の表'});
  const header=budget.locator('thead th').first();
  const before=await header.boundingBox();
  const position=await scroll.evaluate(node=>{node.scrollTop=200;node.scrollLeft=240;return [node.scrollLeft,node.scrollTop];});
  expect(position.every(value=>value>0)).toBe(true);
  const after=await header.boundingBox();
  expect(Math.abs(after.x-before.x)).toBeLessThanOrEqual(2);
  expect(Math.abs(after.y-before.y)).toBeLessThanOrEqual(2);
  await budget.getByRole('combobox',{name:'部署',exact:true}).selectOption('放送制作部');
  await budget.getByRole('combobox',{name:'区分',exact:true}).selectOption('capex');
  await expect(budget.getByText('条件に一致する予算はありません')).toBeVisible();
});
