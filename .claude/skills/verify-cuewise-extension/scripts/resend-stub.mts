import { createServer } from 'node:http';
import type { Locator, Page } from '@playwright/test';

export const STUB_PORT = 48721;

export interface StubReply {
  status: number;
  body: unknown;
  delayMs?: number;
}

export const connected = (inboxes: string[], moreInboxes = false): StubReply => ({
  status: 200,
  body: { emails: [], inboxes, moreInboxes },
});

/** A stub Cuewise API answering only the Resend feed; the extension must be a development build pointed at STUB_PORT. */
export async function startResendStub(first: StubReply) {
  let reply = first;
  const server = createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', '*');
    if (req.method === 'OPTIONS') {
      res.writeHead(204).end();
      return;
    }
    if (req.url !== '/v1/integrations/resend/emails') {
      res.writeHead(404, { 'Content-Type': 'application/problem+json' });
      res.end(JSON.stringify({ code: 'not_found' }));
      return;
    }
    const { status, body, delayMs = 0 } = reply;
    setTimeout(() => {
      res.writeHead(status, { 'Content-Type': status === 200 ? 'application/json' : 'application/problem+json' });
      res.end(JSON.stringify(body));
    }, delayMs);
  });
  await new Promise<void>((resolve, reject) => {
    server.once('error', (error) => reject(new Error(`stub API could not listen on ${STUB_PORT}: ${error.message}`)));
    server.listen(STUB_PORT, '127.0.0.1', resolve);
  });
  return {
    answer(next: StubReply) {
      reply = next;
    },
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

/** Reloads, opens Settings › Inbox, and returns the Resend row once it stops checking. */
export async function openResendRow(page: Page, openSettings: (page: Page) => Promise<Locator>) {
  await page.reload();
  const dialog = await openSettings(page);
  await dialog.getByRole('navigation', { name: 'Settings sections' }).getByText('Inbox', { exact: true }).click();
  const row = dialog.locator('[data-setting-row]').filter({ hasText: /^Resend/ });
  await row.getByText(/Checking your Resend connection/).waitFor({ state: 'detached', timeout: 20_000 });
  return { dialog, row };
}

/** What a sighted user reads in the row, and whether anything in it is cut off. */
export function rowLayout(row: Locator) {
  return row.evaluate((el) => ({
    text: (el as HTMLElement).innerText,
    clipped: [el, ...el.querySelectorAll('*')].some((node) => node.scrollWidth > node.clientWidth + 1),
  }));
}

export const signIn = (worker: import('@playwright/test').Worker) =>
  worker.evaluate(() => chrome.storage.local.set({ syncSession: 'verify-session-token', cloudSyncEnabled: true }));
