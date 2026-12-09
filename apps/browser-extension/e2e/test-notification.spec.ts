import { expect, test } from '@playwright/test';
import {
  buildExtension,
  launchExtension,
  openNewTab,
  shownNotificationIds,
} from './extension-harness';

// ENG-119: the Settings "Send test" button creates a real chrome.notifications entry in the
// REAL built extension — the closest an automated check gets to the OS drawing it.
test.beforeAll(() => {
  buildExtension();
});

test('Send test creates a notification the worker can see', async () => {
  const session = await launchExtension();
  const { context, worker, extensionId } = session;
  const page = await openNewTab(session);

  await page.goto(`chrome-extension://${extensionId}/index.html#settings`);
  await page.getByPlaceholder('Search settings…').fill('test notification');
  await page.getByRole('button', { name: 'Send test' }).click();

  await expect(page.getByText(/^Sent\./)).toBeVisible();
  await expect(async () => {
    expect(await shownNotificationIds(worker)).toContain('reminder-test');
  }).toPass({ timeout: 5_000 });

  await context.close();
});
