import { expect, type Page, test } from '@playwright/test';
import { launchExtension, openNewTab } from './extension-harness';

async function addQuickLink(page: Page, name: string, url: string): Promise<void> {
  await page.getByTitle(/^(Add a quick link|More quick links)$/).click();
  const menu = page.getByRole('menu').filter({ hasText: 'Quick links' });
  await menu.getByRole('button', { name: /add/i }).click();
  await menu.getByPlaceholder('example.com').fill(url);
  await menu.getByPlaceholder('Name (optional)').fill(name);
  await menu.getByRole('button', { name: 'Add', exact: true }).click();
  await expect(page.getByRole('link', { name, exact: true }).first()).toBeVisible();
  await page.keyboard.press('Escape');
}

test('links added in two open tabs are both kept', async () => {
  const session = await launchExtension();
  const first = await openNewTab(session);
  const second = await session.context.newPage();
  await second.goto(`chrome-extension://${session.extensionId}/index.html`);
  await expect(second.getByTitle('Add a quick link')).toBeVisible();

  await addQuickLink(first, 'Docs', 'docs.example.com');
  await addQuickLink(second, 'Mail', 'mail.example.com');

  await first.reload();
  await expect(first.getByRole('link', { name: 'Mail', exact: true })).toBeVisible();
  await expect(first.getByRole('link', { name: 'Docs', exact: true })).toBeVisible();
  await session.context.close();
});
