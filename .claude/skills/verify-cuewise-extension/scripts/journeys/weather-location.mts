import type { JourneyContext } from '../drive.mts';

/** Picks a city from the widget picker, then changes it from the weather popover header. */
export async function run({ session, expect, openNewTab, shot }: JourneyContext) {
  const page = await openNewTab(session);
  await page.getByRole('button', { name: /add a widget|widgets/i }).first().click();
  const weather = page.getByRole('checkbox', { name: 'Weather' });
  if (!(await weather.isChecked())) {
    await weather.click({ force: true });
  }
  await page.getByLabel('Search for a city').fill('Da Nang');
  await page.getByRole('option', { name: /^Da Nang/ }).first().click();
  const line = page.getByRole('button', { name: /^Change location/ });
  await expect(line).toBeVisible();
  await shot(page, '1-picker-one-line');
  await line.click();
  await expect(page.getByLabel('Search for a city')).toBeFocused();
  await shot(page, '2-picker-editing');
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await page.reload();
  await page.getByRole('button', { name: /Da Nang/ }).first().click();
  const header = page.getByRole('dialog', { name: 'Weather details' }).getByRole('button', { name: /^Change location/ });
  await expect(header).toBeVisible();
  await shot(page, '3-popover');
  await header.click();
  await page.getByLabel('Search for a city').fill('Vilnius');
  await expect(page.getByRole('option', { name: /^Vilnius/ }).first()).toBeVisible();
  await shot(page, '4-popover-search');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog', { name: 'Weather details' }).getByRole('button', { name: /^Change location, now Vilnius/ })).toBeVisible();
  await shot(page, '5-popover-picked-with-enter');
}
