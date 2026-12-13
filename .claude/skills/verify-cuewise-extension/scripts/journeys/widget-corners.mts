import type { JourneyContext } from '../drive.mts';

export async function run({ session, expect, openNewTab, shot, stored }: JourneyContext) {
  const page = await openNewTab(session);
  await page.getByRole('button', { name: 'Menu' }).last().click();
  await page.getByRole('menuitem', { name: 'Settings', exact: true }).last().click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog
    .getByRole('navigation', { name: 'Settings sections' })
    .getByText('Home screen', { exact: true })
    .click();
  const flip = async (name: string) => {
    await dialog.getByRole('checkbox', { name, exact: true }).focus();
    await page.keyboard.press('Space');
  };
  const corner = (name: string) => dialog.getByRole('group', { name: `${name} position` });

  await flip('Weather');
  await flip('Inbox');
  await expect(corner('Weather').getByRole('button', { name: 'Right' })).toHaveAttribute('aria-pressed', 'true');
  await expect(corner('Inbox').getByRole('button', { name: 'Right' })).toHaveAttribute('aria-pressed', 'true');
  await shot(page, '1-defaults-right');

  await corner('Notes').getByRole('button', { name: 'Right' }).click();
  await expect.poll(() => stored('settings.notesPosition')).toBe('right');
  await corner('Inbox').getByRole('button', { name: 'Left' }).click();
  await expect.poll(() => stored('settings.inboxPosition')).toBe('left');
  await shot(page, '2-moved');

  await flip('Clock');
  await flip('World clock');
  await expect(corner('World clock')).toHaveCount(0);
  await expect(dialog.getByText('Center', { exact: true }).first()).toBeVisible();
  await shot(page, '3-world-clock-center');
  await flip('Clock');
  await expect(corner('World clock')).toBeVisible();

  const search = dialog.getByRole('textbox', { name: 'Search settings' });
  await search.fill('corner');
  await expect(corner('Notes')).toBeVisible();
  await shot(page, '4-search-corner');
  await search.fill('');

  await page.keyboard.press('Escape');
  await page.reload();
  await page.getByRole('button', { name: 'Add a widget' }).click();
  await expect(page.getByRole('group', { name: 'Notes position' }).getByRole('button', { name: 'Right' })).toHaveAttribute('aria-pressed', 'true');
  await shot(page, '5-picker-after-reload');
  return {
    notesPosition: await stored('settings.notesPosition'),
    inboxPosition: await stored('settings.inboxPosition'),
  };
}
