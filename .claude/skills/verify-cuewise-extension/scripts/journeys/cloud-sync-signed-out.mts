import type { JourneyContext } from '../drive.mts';

export async function run({ session, expect, openNewTab, shot }: JourneyContext) {
  const page = await openNewTab(session);
  // The page renders two Menu buttons and the first sits outside the viewport.
  await page.getByRole('button', { name: 'Menu' }).last().click();
  await page.getByRole('menuitem', { name: 'Settings', exact: true }).last().click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  const nav = dialog.getByRole('navigation', { name: 'Settings sections' });
  await nav.getByText('Account & Sync', { exact: true }).click();
  await expect(dialog.getByText('Sign in to Cuewise')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Sign in with Google' })).toBeVisible();
  await expect(dialog.getByRole('checkbox', { name: 'Cloud Sync' })).toHaveCount(0);
  await shot(page, '1-cloud-sync-signed-out');
  await dialog.getByRole('button', { name: 'Change device name' }).click();
  await expect(dialog.getByLabel('Device name')).toBeVisible();
  await shot(page, '2-device-name-open');
  return { deviceName: await dialog.getByLabel('Device name').inputValue() };
}
