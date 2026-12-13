import type { JourneyContext } from '../drive.mts';

export async function run({ session, expect, shot }: JourneyContext) {
  const first = await session.context.newPage();
  await first.goto(`chrome-extension://${session.extensionId}/index.html`);
  const welcome = first.getByRole('dialog', { name: 'Welcome to Cuewise' });
  await expect(welcome).toBeVisible();
  await expect(welcome.getByRole('button', { name: 'Sign in to sync' })).toHaveCount(0);
  await welcome.getByRole('button', { name: 'Next' }).click();
  await expect(welcome.getByRole('button', { name: 'Sign in to sync' })).toBeVisible();
  await shot(first, '1-welcome-step-2');
  await welcome.getByRole('button', { name: 'Sign in to sync' }).click();
  await expect(welcome).toHaveCount(0);
  const settings = first.getByRole('dialog', { name: 'Settings' });
  await expect(settings.getByText('Sign in to Cuewise')).toBeVisible();
  await shot(first, '2-welcome-opened-account-sync');

  const page = await session.context.newPage();
  await page.goto(`chrome-extension://${session.extensionId}/index.html`);
  await expect(page.getByRole('dialog', { name: 'Welcome to Cuewise' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Menu' }).last().click();
  const row = page.getByRole('menuitem', { name: /Sign in to sync/ }).last();
  await expect(row).toBeVisible();
  await shot(page, '3-menu-signed-out-row');
  await row.click();
  await expect(page.getByRole('dialog', { name: 'Settings' }).getByText('Sign in to Cuewise')).toBeVisible();
  await shot(page, '4-menu-opened-account-sync');
  return { ok: true };
}
