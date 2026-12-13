import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { expect, test, type Worker } from '@playwright/test';
import {
  buildExtension,
  type ExtensionSession,
  launchExtension,
  openNewTab,
} from './extension-harness';

interface StubEmail {
  id: string;
  sender: string;
  subject: string;
  receivedAt: number;
  url: string;
}

let emails: StubEmail[] = [];
let offline = false;
let server: Server;
let extensionDir: string;

function email(id: string): StubEmail {
  return {
    id,
    sender: `${id}@example.com`,
    subject: `Mail ${id}`,
    receivedAt: Date.now(),
    url: '',
  };
}

test.beforeAll(async () => {
  server = createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', '*');
    if (req.method === 'OPTIONS') {
      res.writeHead(204).end();
      return;
    }
    if (offline) {
      // A tiny retryAfter skips the client's 0.5-2s retry backoff, so a failed poll ends at once.
      res.writeHead(503, { 'Content-Type': 'application/problem+json' });
      res.end(JSON.stringify({ code: 'unavailable', retryAfter: 0.01 }));
      return;
    }
    if (req.url === '/v1/integrations/resend/emails') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ emails: [...emails].reverse() }));
      return;
    }
    res.writeHead(404).end();
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address() as AddressInfo;
  extensionDir = mkdtempSync(path.join(tmpdir(), 'cuewise-ext-hold-'));
  buildExtension(
    { VITE_SYNC_API_BASE_URL: `http://127.0.0.1:${port}` },
    { mode: 'development', outDir: extensionDir }
  );
});

test.afterAll(() => {
  server.close();
  rmSync(extensionDir, { recursive: true, force: true });
});

async function fireInboxWake(worker: Worker): Promise<void> {
  await worker.evaluate(() => chrome.alarms.create('inbox-poll', { when: Date.now() + 50 }));
}

async function inboxNotificationIds(worker: Worker): Promise<string[]> {
  return worker.evaluate(async () =>
    Object.keys(await chrome.notifications.getAll()).filter((id) => id.startsWith('inbox:'))
  );
}

async function chimeAttempted(worker: Worker): Promise<boolean> {
  return worker.evaluate(
    async () =>
      (
        await chrome.runtime.getContexts({
          contextTypes: ['OFFSCREEN_DOCUMENT' as chrome.runtime.ContextType],
        })
      ).length > 0
  );
}

async function watchedIds(worker: Worker): Promise<string[]> {
  return worker.evaluate(async () => {
    const state = (await chrome.storage.local.get('inboxWatch:resend'))['inboxWatch:resend'];
    return state?.status === 'watching' ? Object.keys(state.links) : [];
  });
}

async function badge(worker: Worker): Promise<string> {
  return worker.evaluate(() => chrome.action.getBadgeText({}));
}

async function nextWakeAt(worker: Worker): Promise<number | null> {
  return worker.evaluate(
    async () => (await chrome.alarms.get('inbox-poll'))?.scheduledTime ?? null
  );
}

async function failedPolls(worker: Worker): Promise<number | undefined> {
  return worker.evaluate(
    async () => (await chrome.storage.local.get('inboxFailedPolls')).inboxFailedPolls
  );
}

async function readSavedTimer(worker: Worker): Promise<{ status?: string; sessionType?: string }> {
  return worker.evaluate(async () => {
    const raw = (await chrome.storage.local.get('pomodoroState')).pomodoroState;
    return typeof raw === 'string' ? JSON.parse(raw).state : {};
  });
}

async function startTimerFromPage(session: ExtensionSession) {
  const page = await openNewTab(session);
  await page.goto(`chrome-extension://${session.extensionId}/index.html#pomodoro`);
  await page.getByTitle('Start timer').click();
  await expect.poll(() => readSavedTimer(session.worker)).toMatchObject({ status: 'running' });
  return page;
}

/** The first poll only records what is already there, so every scenario starts from it. */
async function baseline(session: ExtensionSession): Promise<void> {
  emails = [email('old')];
  await fireInboxWake(session.worker);
  await expect.poll(() => watchedIds(session.worker)).toEqual(['old']);
}

async function seedWorkSession(worker: Worker, seconds: number): Promise<number> {
  return worker.evaluate(async (secs) => {
    const lastTickTime = Date.now();
    const state = {
      status: 'running',
      sessionType: 'work',
      timeRemaining: secs,
      totalTime: secs,
      lastTickTime,
      currentSessionId: 'e2e',
    };
    await chrome.storage.local.set({ pomodoroState: JSON.stringify({ state, version: 0 }) });
    return lastTickTime + secs * 1000;
  }, seconds);
}

let session: ExtensionSession;

// Resend is read through the Cuewise API, which the extension only calls while signed in.
async function signIn(worker: Worker): Promise<void> {
  await expect(async () => {
    await worker.evaluate(() => chrome.storage.local.set({ syncSession: 'e2e-session-token' }));
  }).toPass({ timeout: 5_000 });
}

test.beforeEach(async () => {
  offline = false;
  session = await launchExtension({ extensionDir });
  await signIn(session.worker);
});

test.afterEach(async () => {
  await session.context.close();
});

test('the saved timer outlives its tab: still "running" after every page closes', async () => {
  const page = await startTimerFromPage(session);
  await page.close();
  const closed = await readSavedTimer(session.worker);
  await new Promise((resolve) => setTimeout(resolve, 2_000));

  expect(await readSavedTimer(session.worker)).toEqual(closed);
  expect(closed).toMatchObject({ status: 'running', sessionType: 'work' });
});

test('control: with no session, new mail notifies and chimes', async () => {
  await baseline(session);
  emails = [...emails, email('fresh')];
  await fireInboxWake(session.worker);
  await expect.poll(() => inboxNotificationIds(session.worker)).toEqual(['inbox:resend:fresh']);
  await expect.poll(() => chimeAttempted(session.worker)).toBe(true);
});

// Playwright cannot attach to the offscreen document, so its page is opened in a tab instead.
test('the offscreen page plays the bundled arrival sound when asked to chime', async () => {
  const page = await session.context.newPage();
  await page.goto(`chrome-extension://${session.extensionId}/offscreen.html`);
  const soundErrors: string[] = [];
  page.on('console', (message) => {
    if (/Error (loading|playing) notification sound/.test(message.text())) {
      soundErrors.push(message.text());
    }
  });
  await page.evaluate(() => {
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      document.body.dataset.soundStarted = 'true';
      start.apply(this, args);
    };
  });
  const sound = page.waitForResponse((response) => /\/arrival-[^/]+\.mp3$/.test(response.url()));

  await session.worker.evaluate(() =>
    chrome.runtime.sendMessage({ type: 'inbox-chime', sound: 'arrival' })
  );

  expect((await sound).status()).toBe(200);
  await expect
    .poll(() => page.evaluate(() => document.body.dataset.soundStarted), { timeout: 5_000 })
    .toBe('true');
  expect(soundErrors).toEqual([]);
});

test('every bundled sound decodes in an extension page', async () => {
  const bundled = readdirSync(extensionDir, { recursive: true, encoding: 'utf8' }).filter((file) =>
    file.endsWith('.mp3')
  );
  const page = await session.context.newPage();
  await page.goto(`chrome-extension://${session.extensionId}/offscreen.html`);

  const seconds = await page.evaluate(async (files) => {
    const ctx = new AudioContext();
    const decoded = await Promise.all(
      files.map(async (file) => {
        const response = await fetch(`/${file}`);
        return ctx.decodeAudioData(await response.arrayBuffer());
      })
    );
    return decoded.map((buffer) => buffer.duration);
  }, bundled);

  expect(bundled.some((file) => file.includes('arrival'))).toBe(true);
  expect(seconds.every((duration) => duration > 0.5)).toBe(true);
});

test('a session started from the timer holds mail, even after a new tab opens', async () => {
  const { worker } = session;
  await baseline(session);
  await startTimerFromPage(session);
  emails = [...emails, email('held')];
  const another = await session.context.newPage();
  await another.goto(`chrome-extension://${session.extensionId}/index.html`);
  const before = await nextWakeAt(worker);

  await fireInboxWake(worker);
  await expect.poll(() => nextWakeAt(worker)).toBeGreaterThan(before ?? 0);
  await another.waitForTimeout(500);

  expect(await inboxNotificationIds(worker)).toEqual([]);
  expect(await chimeAttempted(worker)).toBe(false);
  expect(await watchedIds(worker)).toEqual(['old']);
  expect(await badge(worker)).toBe('');
});

test('held mail arrives, with its chime and badge, when the session ends', async () => {
  const { worker } = session;
  await baseline(session);
  const endsAt = await seedWorkSession(worker, 8);
  emails = [...emails, email('held')];

  await fireInboxWake(worker);
  await expect.poll(() => nextWakeAt(worker)).toBe(endsAt);
  expect(await inboxNotificationIds(worker)).toEqual([]);

  await expect
    .poll(() => inboxNotificationIds(worker), { timeout: 40_000, intervals: [250] })
    .toEqual(['inbox:resend:held']);
  expect(Date.now() - endsAt).toBeLessThan(10_000);
  await expect.poll(() => chimeAttempted(worker)).toBe(true);
  await expect.poll(() => badge(worker)).toBe('1');
});

test('an inbox connected mid-session is recorded then, so its mail arrives at the end', async () => {
  const { worker } = session;
  const endsAt = await seedWorkSession(worker, 8);
  emails = [email('old')];

  await fireInboxWake(worker);
  await expect.poll(() => watchedIds(worker)).toEqual(['old']);
  emails = [...emails, email('held')];

  await expect
    .poll(() => inboxNotificationIds(worker), { timeout: 40_000, intervals: [250] })
    .toEqual(['inbox:resend:held']);
  expect(Date.now()).toBeGreaterThanOrEqual(endsAt);
});

test('an open page brings a backed-off inbox check forward when the network returns', async () => {
  const { worker } = session;
  offline = true;
  for (let failed = 1; failed <= 4; failed += 1) {
    await fireInboxWake(worker);
    await expect.poll(() => failedPolls(worker), { timeout: 40_000 }).toBe(failed);
  }
  expect(((await nextWakeAt(worker)) ?? 0) - Date.now()).toBeGreaterThan(5 * 60_000);
  const page = await openNewTab(session);
  await page.goto(`chrome-extension://${session.extensionId}/index.html`);
  offline = false;

  await page.evaluate(() => window.dispatchEvent(new Event('online')));

  await expect
    .poll(async () => ((await nextWakeAt(worker)) ?? Number.POSITIVE_INFINITY) - Date.now())
    .toBeLessThanOrEqual(60_000);
});
