import type { JourneyContext } from '../drive.mts';

const MIN = 60_000;

function emails(provider: string, to: string | string[], now: number, rows: [string, string, number][]) {
  return rows.map(([sender, subject, minutesAgo], index) => ({
    id: `${provider}-${index}`,
    sender,
    subject,
    receivedAt: now - minutesAgo * MIN,
    url: `https://example.com/${provider}/${index}`,
    to: Array.isArray(to) ? to[index % to.length] : to,
  }));
}

/** Seeds what the watcher saves after a poll; headless Chrome cannot sign in to a real inbox. */
export async function run({ session, expect, openNewTab, shot }: JourneyContext) {
  const now = Date.now();
  const gmail = emails('gmail', 'sam.taylor@gmail.com', now, [
    ['Maya Chen', 'Notes from Thursday’s design review', 4],
    ['Linear', 'ENG-219 was assigned to you', 38],
    ['Priya Nair', 'Lunch Thursday?', 41],
    ['GitHub', '[cuewise] CI passed on main', 47],
    ['Figma', 'Maya commented on Inbox widget', 52],
  ]);
  const resend = emails('resend', ['hello@example.app', 'support@example.app'], now, [
    ['Stripe', 'Your payout of $1,240.00 is on the way', 12],
    ['zeno@updates.example.com', 'BFCM live tracker, a faster API, and more', 95],
    ['Cloudflare', 'Weekly analytics for cuewise.app', 60 * 26],
  ]);
  await session.worker.evaluate(
    (entries) => chrome.storage.local.set(entries),
    {
      'settings.showInbox': true,
      inboxWidgetSeenAt: now - 60 * MIN,
      'inboxWatch:gmail': { status: 'watching', unread: null, links: {}, newestAt: now, recent: gmail },
      'inboxWatch:resend': { status: 'watching', unread: null, links: {}, newestAt: now, recent: resend },
    }
  );
  const page = await openNewTab(session);
  const tile = page.getByRole('button', { name: /^Inbox, \d+\+? new$/ });
  await expect(tile).toBeVisible();
  await page.waitForTimeout(1500);
  await shot(page, '1-tile-with-dot');
  await tile.click();
  await expect(page.getByRole('link', { name: /Maya Chen/ })).toBeVisible();
  await shot(page, '2-open');
  const label = await tile.getAttribute('aria-label');
  await page.keyboard.press('Escape');
  await session.worker.evaluate(
    (entries) => chrome.storage.local.set(entries),
    { 'inboxWatch:resend': { status: 'not-connected', until: now + 30 * MIN, reauth: true } }
  );
  await page.reload();
  const reauthTile = page.getByRole('button', { name: /needs reconnecting/ });
  await expect(reauthTile).toBeVisible();
  await reauthTile.click();
  await expect(page.getByRole('button', { name: 'Reconnect', exact: true })).toBeVisible();
  await shot(page, '3-reauth');
  const reauthLabel = await reauthTile.getAttribute('aria-label');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /add a widget|widgets/i }).first().click();
  const group = page.getByRole('group', { name: 'Inbox position' });
  await expect(group).toBeVisible();
  await group.getByRole('button', { name: 'Right' }).click();
  await shot(page, '4-picker-inbox-right');
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /^Inbox/ }).click();
  await shot(page, '5-inbox-on-right');
  await page.keyboard.press('Escape');
  await session.worker.evaluate(
    (entries) => chrome.storage.local.set(entries),
    {
      'inboxWatch:gmail': { status: 'not-connected', until: now + 30 * MIN },
      'inboxWatch:resend': { status: 'watching', unread: null, links: {}, newestAt: now, recent: resend },
    }
  );
  await page.reload();
  await page.getByRole('button', { name: /^Inbox/ }).click();
  await expect(page.getByRole('link', { name: /Stripe/ })).toBeVisible();
  await shot(page, '6-single-inbox');
  return { tile: label, reauth: reauthLabel };
}
