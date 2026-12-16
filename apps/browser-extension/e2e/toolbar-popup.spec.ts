import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, type Page, test, type Worker } from '@playwright/test';
import { buildExtension, type ExtensionSession, launchExtension } from './extension-harness';

const MIN = 60_000;
const GMAIL_ADDRESS = 'sam.taylor@gmail.com';

let extensionDir: string;
let session: ExtensionSession;

test.beforeAll(() => {
  extensionDir = mkdtempSync(path.join(tmpdir(), 'cuewise-ext-popup-'));
  buildExtension(
    { VITE_GMAIL_INBOX: 'true', VITE_GOOGLE_OAUTH_CLIENT_ID: 'e2e.apps.googleusercontent.com' },
    { outDir: extensionDir }
  );
});

test.afterAll(() => {
  rmSync(extensionDir, { recursive: true, force: true });
});

test.beforeEach(async () => {
  session = await launchExtension({ extensionDir });
});

test.afterEach(async () => {
  await session.context.close();
});

function gmailWatch(now: number, rows: [string, string, number][]) {
  return {
    status: 'watching',
    links: {},
    newestAt: now,
    address: GMAIL_ADDRESS,
    unread: null,
    recent: rows.map(([sender, subject, minutesAgo], index) => ({
      id: `gmail-${index}`,
      sender,
      subject,
      receivedAt: now - minutesAgo * MIN,
      url: `https://example.com/gmail/${index}`,
      to: GMAIL_ADDRESS,
    })),
  };
}

// Retried: a worker caught mid-startup has no chrome.storage yet.
async function seed(worker: Worker, entries: Record<string, unknown>): Promise<void> {
  await expect(async () => {
    await worker.evaluate((values) => chrome.storage.local.set(values), entries);
  }).toPass({ timeout: 5_000 });
}

function dueReminders(now: number) {
  const dueDate = new Date(now - 5 * MIN).toISOString();
  return {
    reminders: [
      { id: 'water', text: 'Time to drink water', dueDate, completed: false, notified: true },
      { id: 'invoice', text: 'Send the invoice', dueDate, completed: false, notified: true },
    ],
    reminderPrompts: ['water', 'invoice'].map((reminderId) => ({
      reminderId,
      firedAt: new Date(now - 5 * MIN).toISOString(),
      dueDate,
    })),
  };
}

// popup.html opened as a tab so it can be sized and seeded; capture.spec.ts covers the real toolbar popup.
async function openPopupPage(): Promise<Page> {
  const page = await session.context.newPage();
  await page.setViewportSize({ width: 360, height: 620 });
  await page.goto(`chrome-extension://${session.extensionId}/popup.html`);
  return page;
}

async function storedReminder(id: string): Promise<{ dueDate: string; completed: boolean }> {
  const { reminders } = await session.worker.evaluate(() => chrome.storage.local.get('reminders'));
  const found = (reminders as { id: string; dueDate: string; completed: boolean }[]).find(
    (r) => r.id === id
  );
  expect(found).toBeDefined();
  return found as { dueDate: string; completed: boolean };
}

function gmailWithMail(now: number) {
  return gmailWatch(now, [['Maya Chen <maya@example.com>', 'Design review notes', 4]]);
}

test('opening the popup clears the badge for unseen mail', async () => {
  const now = Date.now();
  await seed(session.worker, {
    inboxWidgetSeenAt: now - 60 * MIN,
    'inboxWatch:gmail': gmailWithMail(now),
  });
  const badge = () => session.worker.evaluate(() => chrome.action.getBadgeText({}));
  await expect.poll(badge).not.toBe('');

  const page = await openPopupPage();

  await expect(page.getByRole('link', { name: /Maya Chen/ })).toBeVisible();
  await expect.poll(badge).toBe('');
});

test('counting all unread mail keeps the badge after the popup opens', async () => {
  const now = Date.now();
  await seed(session.worker, {
    'settings.inboxCounts': 'unread',
    inboxWidgetSeenAt: now - 60 * MIN,
    'inboxWatch:gmail': { ...gmailWithMail(now), unread: { count: 7, more: false } },
  });
  const badge = () => session.worker.evaluate(() => chrome.action.getBadgeText({}));

  const page = await openPopupPage();

  await expect(page.getByText('7 unread')).toBeVisible();
  await expect
    .poll(() =>
      session.worker.evaluate(
        async () => (await chrome.storage.local.get('inboxWidgetSeenAt')).inboxWidgetSeenAt
      )
    )
    .toBe(now - 4 * MIN);
  await expect.poll(badge).toBe('7');
});

// Answers for Gmail's sign-in and unread list, which headless Chrome can't reach.
async function stubGmail(ids: string[], receivedAt: number): Promise<void> {
  await session.context.route('https://gmail.googleapis.com/**', (route) => {
    const id = new URL(route.request().url()).pathname.split('/').at(-1);
    return route.fulfill({
      headers: { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': '*' },
      json:
        id === 'messages'
          ? { messages: ids.map((message) => ({ id: message })) }
          : { id, threadId: id, internalDate: String(receivedAt), payload: { headers: [] } },
    });
  });
  await session.worker.evaluate(() => {
    Object.assign(chrome, {
      identity: {
        getAuthToken: (_details: unknown, done: (token: string) => void) => done('token'),
      },
    });
  });
}

test('opening the popup fetches an unread total that was never saved', async () => {
  const now = Date.now();
  await stubGmail(['a', 'b', 'c'], now - 45 * MIN);
  const { unread: _unread, ...savedBeforeTotals } = gmailWithMail(now);
  await seed(session.worker, {
    'settings.inboxCounts': 'unread',
    inboxWidgetSeenAt: now,
    gmailInbox: { email: GMAIL_ADDRESS, needsReconnect: false },
    'inboxWatch:gmail': savedBeforeTotals,
  });

  const page = await openPopupPage();

  await expect(page.getByText('3 unread')).toBeVisible();
  await expect.poll(() => session.worker.evaluate(() => chrome.action.getBadgeText({}))).toBe('3');
});

test('mail seen in the popup is not counted as new when it opens again', async () => {
  const now = Date.now();
  await seed(session.worker, {
    inboxWidgetSeenAt: now - 60 * MIN,
    'inboxWatch:gmail': gmailWithMail(now),
  });
  const page = await openPopupPage();
  await expect(page.getByText(/\d+\+? new/)).toBeVisible();

  await page.reload();

  await expect(page.getByRole('link', { name: /Maya Chen/ })).toBeVisible();
  await expect(page.getByText(/\d+\+? new/)).toHaveCount(0);
});

test('Snooze in the popup pushes the reminder out', async () => {
  const now = Date.now();
  await seed(session.worker, dueReminders(now));
  const page = await openPopupPage();

  await page
    .getByRole('region', { name: 'Time to drink water' })
    .getByRole('button', { name: 'Snooze 15 minutes' })
    .click();

  await expect(page.getByText(/snoozed until/)).toBeVisible();
  await expect
    .poll(async () => Date.parse((await storedReminder('water')).dueDate))
    .toBeGreaterThan(now + 14 * MIN);
});

test('Done in the popup completes the reminder and clears its prompt', async () => {
  await seed(session.worker, dueReminders(Date.now()));
  const page = await openPopupPage();

  await page
    .getByRole('region', { name: 'Send the invoice' })
    .getByRole('button', { name: 'Done' })
    .click();

  await expect(page.getByRole('region', { name: 'Send the invoice' })).toHaveCount(0);
  await expect.poll(async () => (await storedReminder('invoice')).completed).toBe(true);
  const { reminderPrompts } = await session.worker.evaluate(() =>
    chrome.storage.local.get('reminderPrompts')
  );
  expect(reminderPrompts).toEqual([
    { reminderId: 'water', firedAt: expect.any(String), dueDate: expect.any(String) },
  ]);
});

test('going back from capture keeps the snoozed line', async () => {
  const now = Date.now();
  await seed(session.worker, dueReminders(now));
  const page = await openPopupPage();
  await page
    .getByRole('region', { name: 'Time to drink water' })
    .getByRole('button', { name: 'Snooze 15 minutes' })
    .click();
  await expect(page.getByText(/snoozed until/)).toBeVisible();

  await page.getByRole('button', { name: 'Save a concept or quote' }).click();
  await expect(page.getByLabel('Term')).toBeFocused();
  await page.getByRole('button', { name: 'Back' }).click();

  await expect(page.getByText(/snoozed until/)).toBeVisible();
});

test('a connected inbox with no mail keeps its line, with its address', async () => {
  await seed(session.worker, { 'inboxWatch:gmail': gmailWatch(Date.now(), []) });
  const page = await openPopupPage();

  await expect(page.getByText(GMAIL_ADDRESS)).toBeVisible();
  await expect(page.getByText('No new mail', { exact: true })).toBeVisible();
  await expect(page.getByText('No reminders due')).toBeVisible();
});

test('with nothing connected or due, the popup is all clear', async () => {
  const page = await openPopupPage();

  await expect(page.getByText('All clear')).toBeVisible();
  await expect(page.getByText('No new mail or reminders due')).toBeVisible();
});
