import type { JourneyContext } from '../drive.mts';

export async function run({ session, expect, openNewTab, shot }: JourneyContext) {
  const page = await openNewTab(session);
  await page.getByRole('button', { name: 'Menu' }).last().click();
  await page.getByRole('menuitem', { name: 'Settings' }).last().click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  const nav = dialog.getByRole('navigation', { name: 'Settings sections' });
  await nav.getByText('Home screen', { exact: true }).click();

  for (const name of ['Weather', 'Inbox']) {
    const toggle = dialog.getByRole('checkbox', { name, exact: true });
    if ((await toggle.count()) && !(await toggle.isChecked())) {
      await toggle.focus();
      await page.keyboard.press('Space');
      await expect(toggle).toBeChecked();
    }
  }
  const result: Record<string, string | null> = {};
  for (const name of ['Quick links', 'Notes', 'Inbox', 'Weather']) {
    const group = dialog.getByRole('group', { name: `${name} position` });
    if (await group.count()) {
      result[name] = (await group.getByRole('button', { pressed: true }).textContent()) ?? null;
    }
  }
  await shot(page, '1-home-screen-positions');

  const notes = dialog.getByRole('group', { name: 'Notes position' });
  await notes.getByRole('button', { name: 'Right' }).click();
  await expect(notes.getByRole('button', { name: 'Right' })).toHaveAttribute('aria-pressed', 'true');
  await shot(page, '2-notes-moved-right');

  const search = dialog.getByRole('textbox', { name: 'Search settings' });
  await search.fill('corner');
  await expect(dialog.getByRole('group', { name: 'Notes position' })).toBeVisible();
  await shot(page, '3-search-corner');
  await search.fill('weather');
  await expect(dialog.getByRole('group', { name: 'Weather position' })).toBeVisible();
  await search.fill('');

  await page.keyboard.press('Escape');
  await page.reload();
  await page.waitForTimeout(800);
  await shot(page, '4-new-tab-after-reload');
  return result;
}
