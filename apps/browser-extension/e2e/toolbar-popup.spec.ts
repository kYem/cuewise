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

// popup.html opened as a page, so it can be reloaded; capture.spec.ts covers the real toolbar popup.
async function openPopupPage(): Promise<Page> {
  const page = await session.context.newPage();
  await page.setViewportSize({ width: 360, height: 620 });
  await page.goto(`chrome-extension://${session.extensionId}/popup.html`);
  return page;
}

test('due reminders are snoozed and done from the popup, and stay that way', async () => {
  const now = Date.now();
  await seed(session.worker, {
    inboxWidgetSeenAt: now - 60 * MIN,
    'inboxWatch:gmail': gmailWatch(now, [
      ['Maya Chen <maya@example.com>', 'Design review notes', 4],
    ]),
    ...dueReminders(now),
  });
  const badge = () => session.worker.evaluate(() => chrome.action.getBadgeText({}));
  await expect.poll(badge).not.toBe('');

  const page = await openPopupPage();
  await expect(page.getByRole('link', { name: /Maya Chen/ })).toBeVisible();
  await expect.poll(badge).toBe('');

  await page
    .getByRole('region', { name: 'Time to drink water' })
    .getByRole('button', { name: 'Snooze 15 minutes' })
    .click();
  await expect(page.getByText(/snoozed until/)).toBeVisible();
  await page
    .getByRole('region', { name: 'Send the invoice' })
    .getByRole('button', { name: 'Done' })
    .click();
  await expect(page.getByRole('region', { name: 'Send the invoice' })).toHaveCount(0);

  const stored = await session.worker.evaluate(() =>
    chrome.storage.local.get(['reminders', 'reminderPrompts'])
  );
  const byId = Object.fromEntries(
    (stored.reminders as { id: string; dueDate: string; completed: boolean }[]).map((r) => [
      r.id,
      r,
    ])
  );
  expect(stored.reminderPrompts).toEqual([]);
  expect(Date.parse(byId.water.dueDate)).toBeGreaterThan(now + 14 * MIN);
  expect(byId.invoice.completed).toBe(true);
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
