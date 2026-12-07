import type { JourneyContext } from '../drive.mts';

export async function run({ session, expect, openNewTab, shot }: JourneyContext) {
  const page = await openNewTab(session);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() => {
    location.hash = 'quotes';
  });
  await expect(page.getByRole('heading', { name: 'Quotes', level: 1 })).toBeVisible();
  await shot(page, '1-desktop-top');
  await page.mouse.wheel(0, 900);
  await shot(page, '2-desktop-scrolled');
  await page.mouse.wheel(0, -2000);
  await page.getByRole('tab', { name: /Collections/ }).click();
  await shot(page, '3-collections-tab');
  await page.getByRole('tab', { name: /^Quotes/ }).click();
  await page.getByRole('checkbox').nth(2).check({ force: true });
  await shot(page, '3b-selected');
  await page.getByRole('button', { name: 'Clear selection' }).click();
  const firstRow = page.getByRole('listitem').first();
  const firstText = (await firstRow.locator('p').first().textContent()) ?? '';
  await firstRow.hover();
  await firstRow.getByRole('button', { name: 'Hide from new tab' }).click();
  await expect(page.getByText('Hidden from new tabs')).toBeVisible();
  await expect(page.getByRole('button', { name: /^Hidden 1/ })).toBeVisible();
  await shot(page, '3c-hidden-toast');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByRole('button', { name: /^Hidden 0/ })).toBeVisible();
  await expect(page.getByText(firstText)).toBeVisible();
  await shot(page, '3d-undone');
  await page.reload();
  await expect(page.getByRole('button', { name: /^Hidden 0/ })).toBeVisible();
  await page.setViewportSize({ width: 1024, height: 768 });
  await shot(page, '4-1024');
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, '5-phone');
  return { url: page.url() };
}
