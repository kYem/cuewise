import { createServer } from 'node:http';
import type { JourneyContext } from '../drive.mts';

export const STUB_PORT = 48721;

const LONG = [
  'support@cuewise.app',
  'billing-notifications@ops.sub.department.region.example.app',
  'aleksandra.wisniewska.kowalczyk@northwind-industries-holdings.example.com',
  'hello@example.app',
  'no-reply+receipts-and-invoices@mail.example.app',
];

/** Settings › Inbox's Resend row against a stub API; needs a development build pointed at STUB_PORT (see inbox.md). */
export async function run({ session, expect, openNewTab, openSettings, shot }: JourneyContext) {
  let feed: unknown = { emails: [], inboxes: ['support@cuewise.app'], moreInboxes: false };
  const server = createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', '*');
    if (req.method === 'OPTIONS') {
      res.writeHead(204).end();
      return;
    }
    if (req.url === '/v1/integrations/resend/emails') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(feed));
      return;
    }
    res.writeHead(404, { 'Content-Type': 'application/problem+json' });
    res.end(JSON.stringify({ code: 'not_found' }));
  });
  await new Promise<void>((resolve) => server.listen(STUB_PORT, '127.0.0.1', resolve));
  try {
    await session.worker.evaluate(() => chrome.storage.local.set({ syncSession: 'verify-session-token', cloudSyncEnabled: true }));
    const page = await openNewTab(session);
    const results: Record<string, string | null> = {};
    const state = async (step: string, next: unknown) => {
      feed = next;
      await page.reload();
      const dialog = await openSettings(page);
      await dialog.getByRole('navigation', { name: 'Settings sections' }).getByText('Inbox', { exact: true }).click();
      const row = dialog.getByText('Resend', { exact: true }).locator('xpath=ancestor::*[.//button][1]');
      await expect(dialog.getByText(/Checking your Resend connection/)).toHaveCount(0, { timeout: 15_000 });
      await expect(dialog.getByRole('button', { name: /Sign in to connect Resend/ })).toHaveCount(0);
      await page.waitForTimeout(300);
      await shot(page, step);
      results[step] = await row.textContent();
      await page.keyboard.press('Escape');
    };
    await state('1-one-inbox', { emails: [], inboxes: ['support@cuewise.app'], moreInboxes: false });
    await state('2-five-long-more', { emails: [], inboxes: LONG, moreInboxes: true });
    await page.setViewportSize({ width: 500, height: 800 });
    await state('3-five-long-more-500', { emails: [], inboxes: LONG, moreInboxes: true });
    await page.setViewportSize({ width: 1280, height: 720 });
    await state('6-no-inboxes', { emails: [], inboxes: [], moreInboxes: false });
    await state('7-old-worker', { emails: [] });
    await state('8-broken-feed', {});
    return results;
  } finally {
    server.close();
  }
}
