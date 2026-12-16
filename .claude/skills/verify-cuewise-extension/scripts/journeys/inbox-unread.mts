import type { JourneyContext } from '../drive.mts';

const MIN = 60_000;

/** Picks "All unread" in settings, then opens the popup and checks the count stays. */
export async function run({ session, expect, openNewTab, openSettings, shot }: JourneyContext) {
  const now = Date.now();
  const recent = ['Maya Chen', 'Linear', 'Priya Nair'].map((sender, index) => ({
    id: `g${index}`,
    sender,
    subject: 'Notes from Thursday',
    receivedAt: now - (index + 4) * MIN,
    url: `https://example.com/gmail/${index}`,
    to: 'sam.taylor@gmail.com',
  }));
  await session.worker.evaluate((entries) => chrome.storage.local.set(entries), {
    'settings.showInbox': true,
    inboxWidgetSeenAt: now,
    'inboxWatch:gmail': {
      status: 'watching',
      links: {},
      newestAt: now,
      recent,
      unread: { count: 20, more: true },
    },
  });
  const badge = () => session.worker.evaluate(() => chrome.action.getBadgeText({}));
  const page = await openNewTab(session);
  const dialog = await openSettings(page);
  await dialog.getByRole('navigation', { name: 'Settings sections' }).getByText('Inbox', { exact: true }).click();
  const select = page.getByRole('combobox', { name: 'Count on the badge' });
  await select.scrollIntoViewIfNeeded();
  await shot(page, '1-setting');
  expect(await badge()).toBe('');
  await select.selectOption({ label: 'All unread' });
  await expect.poll(badge).toBe('20+');
  await shot(page, '2-all-unread');
  const popup = await session.context.newPage();
  await popup.setViewportSize({ width: 360, height: 420 });
  await popup.goto(`chrome-extension://${session.extensionId}/popup.html`);
  await expect(popup.getByText('20+ unread')).toBeVisible();
  await shot(popup, '3-popup');
  expect(await badge()).toBe('20+');
  await popup.close();
  await page.goto(`chrome-extension://${session.extensionId}/index.html`);
  await page.reload();
  await page.getByRole('button', { name: 'Inbox, 20+ unread' }).click();
  await shot(page, '4-widget');
  return { badge: await badge() };
}
