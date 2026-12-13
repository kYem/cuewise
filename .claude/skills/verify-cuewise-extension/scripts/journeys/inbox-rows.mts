import type { JourneyContext } from '../drive.mts';

export async function run({ session, expect, openNewTab, shot }: JourneyContext) {
  const page = await openNewTab(session);
  await page.getByRole('button', { name: 'Menu' }).last().click();
  await page.getByRole('menuitem', { name: 'Settings', exact: true }).last().click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog.getByRole('navigation', { name: 'Settings sections' }).getByText('Inbox', { exact: true }).click();
  const connect = dialog.getByRole('button', { name: 'Connect Gmail' });
  await expect(connect).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Sign in to connect Resend' })).toBeVisible();
  await shot(page, '1-inbox-two-rows');
  return { rows: ['Gmail', 'Resend'] };
}
