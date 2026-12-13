import type { JourneyContext } from '../drive.mts';

export async function run({ session, expect, openNewTab, shot }: JourneyContext) {
  const page = await openNewTab(session);
  await page.getByRole('button', { name: 'Menu' }).last().click();
  await page.getByRole('menuitem', { name: 'Settings', exact: true }).last().click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  const search = dialog.getByRole('textbox', { name: 'Search settings' });

  await search.fill('short break');
  await expect(dialog.getByRole('button', { name: 'Increase short break' })).toBeVisible();
  await shot(page, '1-search-match');

  await search.fill('zzzz');
  await expect(dialog.getByText('No settings match “zzzz”')).toBeVisible();
  await shot(page, '2-search-empty');

  await dialog.getByRole('button', { name: 'Clear search' }).click();
  await expect(search).toHaveValue('');
  return {};
}
