import type { JourneyContext } from '../drive.mts';

const MIN = 60_000;

function emails(provider: string, to: string, now: number, rows: [string, string, number][]) {
  return rows.map(([sender, subject, minutesAgo], index) => ({
    id: `${provider}-${index}`,
    sender,
    subject,
    receivedAt: now - minutesAgo * MIN,
    url: `https://example.com/${provider}/${index}`,
    to,
  }));
}

/**
 * Seeds what the watcher and a reminder fire leave behind, then opens popup.html as a page:
 * a toolbar click can't be automated, and with no selection it lands on the same overview.
 */
export async function run({ session, expect, shot }: JourneyContext) {
  const now = Date.now();
  const dueDate = new Date(now - 5 * MIN).toISOString();
  await session.worker.evaluate((entries) => chrome.storage.local.set(entries), {
    inboxWidgetSeenAt: now - 60 * MIN,
    'inboxWatch:gmail': {
      status: 'watching',
      links: {},
      newestAt: now,
      recent: emails('gmail', 'sam.taylor@gmail.com', now, [
        ['Maya Chen <maya@example.com>', 'Notes from Thursday’s design review', 4],
        ['GitHub <notifications@github.com>', '[cuewise] PR #526 merged', 38],
        ['alerts@cloudflare.com', 'Weekly analytics digest', 52],
        ['Linear <linear@example.com>', 'ENG-220 was assigned to you', 55],
      ]),
    },
    'inboxWatch:resend': {
      status: 'watching',
      links: {},
      newestAt: now,
      recent: emails('resend', 'info@example.app', now, [
        ['Faheem Ahmed <faheem@example.com>', 'Re: interview slot on Tuesday', 12],
        ['noreply@stripe.com', 'Your payout is on its way', 300],
      ]),
    },
    reminders: [
      { id: 'water', text: 'Time to drink water', dueDate, completed: false, notified: true },
    ],
    reminderPrompts: [
      { reminderId: 'water', firedAt: new Date(now - 5 * MIN).toISOString(), dueDate },
    ],
  });

  const badge = () => session.worker.evaluate(() => chrome.action.getBadgeText({}));
  await expect.poll(badge).toBe('5');

  const page = await session.context.newPage();
  await page.setViewportSize({ width: 360, height: 620 });
  await page.goto(`chrome-extension://${session.extensionId}/popup.html`);
  await expect(page.getByRole('button', { name: 'Snooze 15 minutes' })).toBeVisible();
  await expect(page.getByRole('link', { name: 'More in Gmail' })).toBeVisible();
  await shot(page, '1-overview');
  await expect.poll(badge).toBe('');

  await page.getByRole('button', { name: 'Snooze 15 minutes' }).click();
  await expect(page.getByText(/snoozed until/)).toBeVisible();
  await shot(page, '2-snoozed');

  await page.getByRole('button', { name: 'Save a concept or quote' }).click();
  await expect(page.getByLabel('Term')).toBeFocused();
  await shot(page, '3-capture');
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByText(/snoozed until/)).toBeVisible();

  await page.reload();
  await expect(page.getByText('All clear')).toBeVisible();
  await shot(page, '4-all-clear');
}
