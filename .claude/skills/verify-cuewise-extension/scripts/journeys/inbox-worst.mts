import type { JourneyContext } from '../drive.mts';

const MIN = 60_000;
const DAY = 24 * 60 * MIN;
type Row = [sender: string, subject: string, ago: number, to: string];

function emails(provider: string, now: number, rows: Row[]) {
  return rows.map(([sender, subject, ago, to], index) => ({
    id: `${provider}-${index}`,
    sender,
    subject,
    receivedAt: now - ago,
    url: `https://example.com/${provider}/${index}`,
    to,
  }));
}

const GMAIL_ACCOUNT = 'aleksandra.wisniewska.kowalczyk@northwind-industries-holdings.example.com';

/** Worst realistic data, seeded where the watcher saves it: Gmail plus a Resend key with three inboxes. */
function worst(now: number) {
  const gmail = emails('gmail', now, [
    ['"Aleksandra Wiśniewska-Kowalczyk" <a.wk@example.com>', 'Re: Re: Fwd: Q3 Board Deck — FINAL (revised) v12 [approved by legal].pdf', -3 * MIN, GMAIL_ACCOUNT],
    ['bartholomew.fitzgerald@northwind-industries-holdings.example.com', 'Benachrichtigungseinstellungen', 2 * MIN, GMAIL_ACCOUNT],
    ['Jo <jo@example.com>', '(no subject)', 59 * MIN, GMAIL_ACCOUNT],
    ['🦊 Fox <fox@example.com>', '<script>alert(1)</script> &amp; **bold**', 23 * 60 * MIN, GMAIL_ACCOUNT],
    ['Đặng Thị Ngọc Hân <han@example.com>', 'Hẹn gặp lại vào thứ Năm nhé', 400 * DAY, GMAIL_ACCOUNT],
  ]);
  const resend = emails('resend', now, [
    ['نور الهدى عبد الرحمن <nour@example.com>', 'طلب عرض سعر للمشروع الجديد', 5 * MIN, 'hello@example.app'],
    ['a@b.test', 'Line one\nLine two', 7 * MIN, 'support@example.app'],
    ['first.last+billing-notifications@example.com', 'Invoice 1284 is overdue', 9 * MIN, 'billing-notifications@ops.sub.department.region.example.app'],
    ['Christopher Alexander Montgomery III <cam@example.com>', 'Quick question', 11 * MIN, 'hello@example.app'],
    ['王秀英 <wang@example.com>', '季度报告', 13 * MIN, 'support@example.app'],
  ]);
  return {
    'inboxWatch:gmail': { status: 'watching', unread: null, links: {}, newestAt: now, recent: gmail },
    'inboxWatch:resend': { status: 'watching', unread: null, links: {}, newestAt: now, recent: resend },
  };
}

/** Each state goes in through storage, the same boundary the watcher writes; the run shoots each one. */
export async function run({ session, expect, openNewTab, shot }: JourneyContext) {
  const now = Date.now();
  const seed = (entries: Record<string, unknown>) =>
    session.worker.evaluate((value) => chrome.storage.local.set(value), entries);
  await seed({ 'settings.showInbox': true, inboxWidgetSeenAt: now - 2 * DAY, ...worst(now) });
  const page = await openNewTab(session);
  const openWidget = async (step: string) => {
    await page.getByRole('button', { name: /^Inbox/ }).focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog')).toBeVisible();
    await page.waitForTimeout(400);
    await shot(page, step);
    const box = await page.getByRole('dialog').boundingBox();
    await page.keyboard.press('Escape');
    return box;
  };
  const boxes: Record<string, unknown> = {};
  boxes.worst = await openWidget('1-worst-1280');
  await page.setViewportSize({ width: 500, height: 640 });
  boxes.chromeMin = await openWidget('2a-worst-500');
  boxes.tileHit = await page.evaluate(() => {
    const tile = [...document.querySelectorAll('button')].find((b) => b.getAttribute('aria-label')?.startsWith('Inbox'));
    const r = tile?.getBoundingClientRect();
    return r ? document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === tile || tile?.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2)) : null;
  });
  await page.setViewportSize({ width: 320, height: 640 });
  boxes.narrow = await openWidget('2-worst-320');
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%'; });
  boxes.zoom = await openWidget('3-worst-text-200');
  await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
  await seed({ 'settings.inboxPosition': 'right' });
  await page.reload();
  boxes.right = await openWidget('4-worst-right');
  await seed({
    'settings.inboxPosition': 'left',
    'inboxWatch:gmail': { status: 'watching', unread: null, links: {}, newestAt: now, recent: [] },
    'inboxWatch:resend': { status: 'watching', unread: null, links: {}, newestAt: now, recent: [] },
  });
  await page.reload();
  await openWidget('5-empty');
  const one = worst(now)['inboxWatch:resend'];
  await seed({
    'inboxWatch:gmail': { status: 'not-connected', until: now + 30 * MIN },
    'inboxWatch:resend': { ...one, recent: one.recent.slice(3, 4) },
  });
  await page.reload();
  const oneTile = await page.getByRole('button', { name: /^Inbox/ }).getAttribute('aria-label');
  await openWidget('6-one');
  await seed({
    ...worst(now),
    'inboxWatch:resend': { status: 'not-connected', until: now + 30 * MIN, reauth: true },
  });
  await page.reload();
  await openWidget('7-worst-reauth');
  return { boxes, oneTile };
}
