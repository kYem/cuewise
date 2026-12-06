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
 * Seeds what the watcher and a reminder fire leave behind, then opens popup.html as a page so the
 * viewport and reloads can be controlled; capture.spec.ts covers the real popup via openPopup().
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
      { id: 'invoice', text: 'Send the invoice', dueDate, completed: false, notified: true },
    ],
    reminderPrompts: ['water', 'invoice'].map((reminderId) => ({
      reminderId,
      firedAt: new Date(now - 5 * MIN).toISOString(),
      dueDate,
    })),
  });

  const badge = () => session.worker.evaluate(() => chrome.action.getBadgeText({}));
  await expect.poll(badge).toBe('5');

  const page = await session.context.newPage();
  await page.setViewportSize({ width: 360, height: 620 });
  await page.goto(`chrome-extension://${session.extensionId}/popup.html`);
  await expect(page.getByRole('button', { name: 'Snooze 15 minutes' }).first()).toBeVisible();
  await expect(page.getByRole('link', { name: 'More in Gmail' })).toBeVisible();
  await shot(page, '1-overview');
  await expect.poll(badge).toBe('');

  const water = page.getByRole('region', { name: 'Time to drink water' });
  await water.getByRole('button', { name: 'Snooze 15 minutes' }).click();
  await expect(page.getByText(/snoozed until/)).toBeVisible();
  await page
    .getByRole('region', { name: 'Send the invoice' })
    .getByRole('button', { name: 'Done' })
    .click();
  await expect(page.getByRole('region', { name: 'Send the invoice' })).toHaveCount(0);
  await shot(page, '2-snoozed-and-done');
  const stored = await session.worker.evaluate(() =>
    chrome.storage.local.get(['reminders', 'reminderPrompts'])
  );
  const byId = Object.fromEntries(
    (stored.reminders as { id: string; dueDate: string; completed: boolean }[]).map((r) => [r.id, r])
  );
  expect(stored.reminderPrompts).toEqual([]);
  expect(Date.parse(byId.water.dueDate)).toBeGreaterThan(now + 14 * MIN);
  expect(byId.invoice.completed).toBe(true);

  await page.getByRole('button', { name: 'Save a concept or quote' }).click();
  await expect(page.getByLabel('Term')).toBeFocused();
  await shot(page, '3-capture');
  await page.getByRole('button', { name: 'Back' }).click();
  await expect(page.getByText(/snoozed until/)).toBeVisible();

  await page.reload();
  await expect(page.getByRole('link', { name: /Maya Chen/ })).toBeVisible();
  await expect(page.getByText(/\d+\+? new/)).toHaveCount(0);
  await shot(page, '4-reopened-mail-seen');

  await session.worker.evaluate((keys) => chrome.storage.local.remove(keys), [
    'inboxWatch:gmail',
    'inboxWatch:resend',
  ]);
  await page.reload();
  await expect(page.getByText('All clear')).toBeVisible();
  await shot(page, '5-all-clear');
}
