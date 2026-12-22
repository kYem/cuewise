import { createServer } from 'node:http';
import type { JourneyContext } from '../drive.mts';
import { STUB_PORT } from './inbox-resend-rows.mts';

type Reply = { status: number; body: unknown; delayMs?: number };

const ok = (inboxes: string[], moreInboxes = false): Reply => ({
  status: 200,
  body: { emails: [], inboxes, moreInboxes },
});

/** Worst-case data and faults for the connected Resend row; same build as inbox-resend-rows. */
export async function run({ session, expect, openNewTab, openSettings, shot }: JourneyContext) {
  let reply: Reply = ok(['support@cuewise.app']);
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
  await new Promise<void>((resolve) => server.listen(STUB_PORT, '127.0.0.1', resolve));
  const notes: Record<string, unknown> = {};
  try {
    await session.worker.evaluate(() => chrome.storage.local.set({ syncSession: 'verify-session-token', cloudSyncEnabled: true }));
    const page = await openNewTab(session);
    const openInbox = async () => {
      await page.reload();
      const dialog = await openSettings(page);
      await dialog.getByRole('navigation', { name: 'Settings sections' }).getByText('Inbox', { exact: true }).click();
      return dialog;
    };
    const settle = async (dialog: Awaited<ReturnType<typeof openInbox>>) => {
      await expect(dialog.getByText(/Checking your Resend connection/)).toHaveCount(0, { timeout: 20_000 });
      await page.waitForTimeout(300);
    };
    const resendRowText = () =>
      page.evaluate(() => {
        const label = [...document.querySelectorAll('[data-setting-row]')].find((r) => r.textContent?.startsWith('Resend'));
        const r = label?.getBoundingClientRect();
        const overflow = label ? [...label.querySelectorAll('*')].some((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible') || (label.scrollWidth > label.clientWidth + 1) : null;
        return { text: (label as HTMLElement | undefined)?.innerText ?? null, height: r?.height ?? null, overflow };
      });

    reply = { ...ok(['support@cuewise.app']), delayMs: 4000 };
    let dialog = await openInbox();
    await page.waitForTimeout(500);
    await shot(page, '1-loading');
    notes.loading = await resendRowText();
    await settle(dialog);

    for (const [step, r] of [
      ['2-server-error', { status: 500, body: { code: 'server_error' } }],
      ['3-rate-limited', { status: 429, body: { code: 'rate_limited', retryAfter: 0.01 } }],
      ['4-reauth', { status: 409, body: { code: 'provider_reauth_required' } }],
      ['5-not-connected', { status: 404, body: { code: 'provider_not_connected' } }],
    ] as const) {
      reply = r;
      dialog = await openInbox();
      await settle(dialog);
      await shot(page, step);
      notes[step] = await resendRowText();
    }

    const unicode = ['поддержка@пример.рф', 'サポート@例え.jp', 'دعم@مثال.com', '📬inbox@emoji.example', 'x'.repeat(64) + '@' + 'y'.repeat(40) + '.example'];
    reply = ok(unicode, true);
    dialog = await openInbox();
    await settle(dialog);
    await shot(page, '6-unicode-rtl-unbroken');
    notes.unicode = await resendRowText();
    await page.setViewportSize({ width: 640, height: 800 });
    await shot(page, '7-unicode-640');
    notes.unicode640 = await resendRowText();
    await page.setViewportSize({ width: 1280, height: 720 });

    reply = ok(['support@cuewise.app', 'billing@cuewise.app'], true);
    dialog = await openInbox();
    await settle(dialog);
    const search = dialog.getByRole('searchbox').or(dialog.getByPlaceholder(/Search settings/)).first();
    await search.fill('billing@');
    await page.waitForTimeout(400);
    await shot(page, '8-search-by-address');
    notes.searchHit = await dialog.getByText('Resend', { exact: true }).count();
    await search.fill('');

    await dialog.getByRole('button', { name: /Disconnect/ }).focus();
    await shot(page, '9-disconnect-focus');
    notes.disconnectName = await dialog.getByRole('button', { name: /Disconnect/ }).getAttribute('aria-label');
    return notes;
  } finally {
    server.close();
  }
}
