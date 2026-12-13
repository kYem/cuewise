import type { JourneyContext } from '../drive.mts';

const SECTIONS = ['Inbox', 'Account & Sync', 'Home screen', 'Advanced', 'Goals & alerts'];

export async function run({ session, expect, openNewTab, shot }: JourneyContext) {
  const page = await openNewTab(session);
  await page.getByRole('button', { name: 'Menu' }).last().click();
  await page.getByRole('menuitem', { name: 'Settings', exact: true }).last().click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await expect(dialog).toBeVisible();
  const nav = dialog.getByRole('navigation', { name: 'Settings sections' });
  for (const [i, name] of SECTIONS.entries()) {
    await nav.getByText(name, { exact: true }).click();
    await page.waitForTimeout(400);
    await shot(page, `${i + 1}-${name.toLowerCase().replace(/[^a-z]+/g, '-')}`);
  }
  return { sections: SECTIONS };
}
