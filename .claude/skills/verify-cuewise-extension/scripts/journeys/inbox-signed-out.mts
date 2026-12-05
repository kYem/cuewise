import type { JourneyContext } from '../drive.mts';

export async function run({ session, expect, openNewTab, shot }: JourneyContext) {
  const page = await openNewTab(session);
  // The page renders two Menu buttons and the first sits outside the viewport.
  await page.getByRole('button', { name: 'Menu' }).last().click();
  await page.getByRole('menuitem', { name: 'Settings' }).last().click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await expect(dialog).toBeVisible();
  const nav = dialog.getByRole('navigation', { name: 'Settings sections' });
  await nav.getByText('Inbox', { exact: true }).click();
  await expect(dialog.getByText('Turn on Cloud Sync to connect Resend.')).toBeVisible();
  await shot(page, '1-inbox-signed-out');
  return { sections: await nav.innerText() };
}
