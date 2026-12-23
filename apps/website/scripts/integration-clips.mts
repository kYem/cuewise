#!/usr/bin/env -S node
/**
 * Records the homepage clips for Google Calendar and Notion from a local build of this checkout,
 * with sample events and a sample Notion table served by a stand-in API. The Gmail clip is only
 * written to a local file until Gmail ships, so it is recorded only when named.
 *
 * Usage (from apps/website):
 *   pnpm demo:integration-clips [calendar|notion|notion-fuji|gmail]
 */

import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type BrowserContext, chromium, type Worker } from '@playwright/test';
import { buildDemoSeed, dayKey } from '../public/scripts/demo-seed.js';
import {
  encodeClip,
  homeCrop,
  homeFrame,
  type Point,
  publishClip,
  startClip,
  writeHomePoster,
} from './lib/clip.mts';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const posterDir = path.join(root, 'src', 'assets', 'demo');
// Below the toolbar, so no button shows cut in half at the crop's edge.
const CROP = { left: 450, top: 160 };
// The goals card with Mount Fuji below it.
const FUJI_CROP = { left: 260, top: 160 };
// Keeps the summit in view while the camera is zoomed in.
const FUJI_VIEW = { zoom: 1.15, focus: { x: 600, y: 400 } };
const FUJI_PHOTO =
  'https://images.unsplash.com/photo-1525635569544-610f9540664a?w=1920&h=1080&fit=crop&auto=format';
// A fixed morning, so the sample day reads like a working day whenever this runs.
const CLOCK = new Date('2026-12-08T10:20:00');
const HOUR_MS = 60 * 60 * 1000;
const MINUTE_MS = 60 * 1000;
const GMAIL_ADDRESS = 'you@gmail.com';
const SETTLE_MS = 4000;

interface NotionItem {
  pageId: string;
  text: string;
  done: boolean;
}

let notionItems: NotionItem[] = [];

function sampleNotionItems(): NotionItem[] {
  return [
    { pageId: 'p1', text: 'Review the onboarding flow', done: false },
    { pageId: 'p2', text: '30-minute walk at lunch', done: false },
    { pageId: 'p3', text: 'Draft the Q1 planning doc', done: false },
    { pageId: 'p4', text: 'Reply to the design feedback', done: true },
  ];
}

function sampleEvents(now: Date) {
  const hour = new Date(now);
  hour.setMinutes(0, 0, 0);
  const event = (id: string, title: string, startsIn: number, minutes: number, color: string) => {
    const start = new Date(hour.getTime() + startsIn * HOUR_MS);
    const end = new Date(start.getTime() + minutes * 60 * 1000);
    return { id, title, allDay: false, start: start.toISOString(), end: end.toISOString(), color };
  };
  return [
    event('demo-e1', 'Team standup', -3, 15, '#039be5'),
    event('demo-e2', 'Design review', -1, 45, '#33b679'),
    event('demo-e3', 'Call with Sam', 1, 30, '#f6bf26'),
  ];
}

function startApi() {
  const server = createServer((req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.setHeader('Access-Control-Allow-Methods', '*');
    if (req.method === 'OPTIONS') {
      res.writeHead(204).end();
      return;
    }
    const send = (body: unknown) => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    const url = req.url ?? '';
    if (url.startsWith('/v1/changes')) {
      send(req.method === 'GET' ? { records: [], cursor: 0 } : { accepted: [], rejected: [] });
      return;
    }
    if (url === '/v1/integrations/notion') {
      send({ workspace: 'Acme', dataSourceId: 'demo', tableName: 'Today' });
      return;
    }
    if (url === '/v1/integrations/notion/items') {
      send({ workspace: 'Acme', items: notionItems, truncated: false });
      return;
    }
    const item = url.match(/^\/v1\/integrations\/notion\/items\/(.+)$/);
    if (item && req.method === 'PATCH') {
      let body = '';
      req.on('data', (chunk) => {
        body += chunk;
      });
      req.on('end', () => {
        const { done } = JSON.parse(body) as { done: boolean };
        notionItems = notionItems.map((entry) =>
          entry.pageId === decodeURIComponent(item[1]) ? { ...entry, done } : entry
        );
        res.writeHead(204).end();
      });
      return;
    }
    res.writeHead(404).end();
  });
  return new Promise<typeof server>((resolve) =>
    server.listen(0, '127.0.0.1', () => resolve(server))
  );
}

interface GmailMail {
  id: string;
  from: string;
  subject: string;
  receivedAt: number;
}

function gmailMail(id: string, from: string, subject: string, minutesAgo: number): GmailMail {
  return { id, from, subject, receivedAt: CLOCK.getTime() - minutesAgo * MINUTE_MS };
}

function sampleGmail(): GmailMail[] {
  return [
    gmailMail('g1', 'Maya Chen <maya@studio.design>', 'Logo files for the launch page', 2),
    gmailMail('g2', 'Jonas Weber <jonas@example.com>', 'Notes from Thursday’s call', 26),
    gmailMail('g3', 'Lena Park <lena@example.org>', 'Dinner on Friday?', 58),
  ];
}

const ARRIVING_GMAIL = gmailMail(
  'g0',
  'Priya Natarajan <priya@acme.io>',
  'Re: Can we try it with our team?',
  0
);

/** What the extension's poll would have saved, so the page shows the mail before any poll. */
function gmailWatch(mail: GmailMail[]) {
  const recent = mail.map((m) => ({
    id: m.id,
    sender: m.from,
    subject: m.subject,
    receivedAt: m.receivedAt,
    url: `https://mail.google.com/mail/?authuser=${encodeURIComponent(GMAIL_ADDRESS)}#inbox/${m.id}`,
    to: GMAIL_ADDRESS,
    threadId: m.id,
  }));
  return {
    status: 'watching',
    links: Object.fromEntries(recent.map((m) => [m.id, m.url])),
    newestAt: recent[0]?.receivedAt ?? CLOCK.getTime(),
    baselineAt: CLOCK.getTime() - HOUR_MS,
    recent,
    address: GMAIL_ADDRESS,
  };
}

/** Answers the extension's Gmail API calls from `mail()`, as gmail.googleapis.com would. */
async function routeGmail(context: BrowserContext, mail: () => GmailMail[]) {
  await context.route('https://gmail.googleapis.com/**', (route) => {
    const url = new URL(route.request().url());
    const send = (body: unknown) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        headers: { 'Access-Control-Allow-Origin': '*' },
        body: JSON.stringify(body),
      });
    if (url.pathname.endsWith('/profile')) {
      return send({ emailAddress: GMAIL_ADDRESS });
    }
    if (url.pathname.endsWith('/messages')) {
      return send({ messages: mail().map((m) => ({ id: m.id, threadId: m.id })) });
    }
    const found = mail().find((m) => url.pathname.endsWith(`/messages/${m.id}`));
    if (found === undefined) {
      return route.fulfill({ status: 404 });
    }
    return send({
      id: found.id,
      threadId: found.id,
      internalDate: String(found.receivedAt),
      payload: {
        headers: [
          { name: 'From', value: found.from },
          { name: 'Subject', value: found.subject },
        ],
      },
    });
  });
}

async function launch(
  extensionDir: string,
  seed: Record<string, unknown>,
  route = '',
  prepare?: (context: BrowserContext, worker: Worker) => Promise<void>
) {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    viewport: { width: 1440, height: 810 },
    deviceScaleFactor: 2,
    args: [`--disable-extensions-except=${extensionDir}`, `--load-extension=${extensionDir}`],
  });
  await context.clock.install({ time: CLOCK });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  await prepare?.(context, worker);
  await worker.evaluate((entries) => chrome.storage.local.set(entries), {
    ...buildDemoSeed(CLOCK),
    // The extension keeps the timer as a JSON string, unlike the web demo the seed is built for.
    pomodoroState: JSON.stringify({
      state: { status: 'idle', sessionType: 'work', timeRemaining: 1500, totalTime: 1500 },
      version: 0,
    }),
    // Frames are captured slower than real time, so an auto-rotating quote would flicker.
    'settings.quoteChangeInterval': 0,
    ...seed,
  });
  const page = await context.newPage();
  await page.goto(`chrome-extension://${new URL(worker.url()).host}/index.html${route}`);
  return { context, page, worker };
}

async function calendarClip(extensionDir: string) {
  const { context, page } = await launch(
    extensionDir,
    {
      calendar: { connected: true, events: sampleEvents(CLOCK), lastSync: CLOCK.toISOString() },
      'settings.newTabShowCalendar': true,
      'settings.pomodoroCompanion': 'calendar',
    },
    '#pomodoro'
  );
  const from = { x: 980, y: 640 };
  await page.getByText('Call with Sam').waitFor();
  await page.waitForTimeout(SETTLE_MS);
  const clip = await startClip(page, { from, frame: homeFrame(CROP.left, CROP.top) });
  try {
    await clip.hold(0.8);
    const start = await clip.centerOf(page.getByTitle('Start timer'));
    const timer = await clip.centerOf(page.getByText('Focus Session'));
    await clip.to({
      point: start,
      zoom: 1.3,
      focus: { x: timer.x, y: start.y - 120 },
      seconds: 1.4,
    });
    await clip.hold(0.15);
    await clip.click();
    await clip.hold(1.4);
    const next = await clip.centerOf(page.getByText('Call with Sam'));
    await clip.to({ point: next, focus: { x: next.x - 200, y: next.y - 60 }, seconds: 1.2 });
    await clip.hold(1.6);
    await clip.to({ point: from, zoom: 1, focus: clip.home, seconds: 1.2 });
    await clip.hold(0.6);
    publishClip(clip.files, [[homeCrop(CROP.left, CROP.top), 'calendar']]);
    await writeHomePoster(clip.files, CROP, path.join(posterDir, 'calendar.webp'));
  } finally {
    clip.cleanup();
    await context.close();
  }
}

interface NotionShot {
  name: 'notion' | 'notion-fuji';
  crop: { left: number; top: number };
  poster: string;
  seed?: Record<string, unknown>;
  /** Holds the camera here instead of following the pointer. */
  view?: { zoom: number; focus: Point };
}

async function recordNotion(extensionDir: string, { name, crop, poster, seed, view }: NotionShot) {
  notionItems = sampleNotionItems();
  const { context, page } = await launch(extensionDir, {
    syncSession: 'demo',
    // The page reads the sign-in from the status the worker's engine would have written.
    'cuewise.sync.status': 'active',
    'settings.goalsSource': 'notion',
    ...seed,
  });
  const from = { x: 980, y: 640 };
  const first = page.getByText('Review the onboarding flow');
  await first.waitFor();
  await page.waitForTimeout(SETTLE_MS);
  const clip = await startClip(page, { from, frame: homeFrame(crop.left, crop.top) });
  try {
    await clip.hold(0.8);
    const tick = await clip.centerOf(
      page.getByRole('button', { name: 'Mark as complete: Review the onboarding flow' })
    );
    const row = await clip.centerOf(first);
    await clip.to({
      point: tick,
      zoom: view?.zoom ?? 1.4,
      focus: view?.focus ?? { x: (tick.x + row.x) / 2, y: tick.y + 40 },
      seconds: 1.4,
    });
    await clip.hold(0.2);
    await clip.click();
    // Off the checkbox, so its tick plays in view.
    await clip.to({ point: { x: tick.x + 64, y: tick.y + 12 }, seconds: 0.35 });
    await clip.hold(0.8);
    const completed = await clip.centerOf(page.getByRole('button', { name: /^Show completed/ }));
    await clip.to({
      point: completed,
      focus: view?.focus ?? { x: row.x, y: completed.y },
      seconds: 0.9,
    });
    await clip.hold(0.15);
    await clip.click();
    await clip.hold(1.8);
    await clip.to({ point: from, zoom: 1, focus: clip.home, seconds: 1.2 });
    await clip.hold(0.6);
    publishClip(clip.files, [[homeCrop(crop.left, crop.top), name]]);
    await writeHomePoster(clip.files, crop, poster);
  } finally {
    clip.cleanup();
    await context.close();
  }
}

async function notionClip(extensionDir: string) {
  await recordNotion(extensionDir, {
    name: 'notion',
    crop: CROP,
    poster: path.join(posterDir, 'notion.webp'),
  });
}

/** The same steps for the Notion page, over the Mount Fuji photo. */
async function notionFujiClip(extensionDir: string) {
  await recordNotion(extensionDir, {
    name: 'notion-fuji',
    crop: FUJI_CROP,
    poster: path.join(root, 'src', 'assets', 'integrations', 'notion.webp'),
    seed: {
      dailyBackground: { url: FUJI_PHOTO, category: 'japan', date: dayKey(CLOCK) },
      'settings.focusModeImageCategory': 'japan',
      'settings.quoteDisplayMode': 'hidden',
    },
    view: FUJI_VIEW,
  });
}

async function gmailClip(extensionDir: string) {
  let mail = sampleGmail();
  const { context, page, worker } = await launch(
    extensionDir,
    {
      gmailInbox: { email: GMAIL_ADDRESS, needsReconnect: false },
      'inboxWatch:gmail': gmailWatch(mail),
      inboxWidgetSeenAt: CLOCK.getTime() - MINUTE_MS,
      'settings.showInbox': true,
      'settings.goalViewMode': 'focus',
      'settings.inboxPosition': 'right',
    },
    '',
    async (context, worker) => {
      await routeGmail(context, () => mail);
      // Headless Chromium has no Google account, so the worker gets a stand-in token.
      await worker.evaluate(() => {
        Object.assign(chrome, {
          identity: {
            getAuthToken: (_: unknown, done: (token: string) => void) => done('demo'),
            removeCachedAuthToken: (_: unknown, done: () => void) => done(),
          },
        });
      });
    }
  );
  await page.getByText('Review two pull requests').waitFor();
  await page.waitForTimeout(SETTLE_MS);
  const from = { x: 900, y: 560 };
  const clip = await startClip(page, { from, frame: homeFrame(900) });
  try {
    await clip.hold(0.8);
    mail = [ARRIVING_GMAIL, ...sampleGmail()];
    await worker.evaluate((entries) => chrome.storage.local.set(entries), {
      'inboxWatch:gmail': gmailWatch(mail),
    });
    await clip.hold(0.6);
    const inbox = await clip.centerOf(page.getByRole('button', { name: /^Inbox/ }));
    await clip.to({
      point: inbox,
      zoom: 1.3,
      focus: { x: inbox.x - 120, y: inbox.y + 130 },
      seconds: 1.3,
    });
    await clip.hold(0.15);
    await clip.click();
    await clip.hold(0.3);
    const newest = await clip.centerOf(
      page.getByText(ARRIVING_GMAIL.subject).filter({ visible: true })
    );
    await clip.to({ point: newest, seconds: 0.9 });
    await clip.hold(1.6);
    await clip.to({ point: from, zoom: 1, focus: clip.home, seconds: 1.2 });
    await clip.hold(0.6);
    const out = path.join(tmpdir(), 'cuewise-gmail.mp4');
    encodeClip(clip.files, homeCrop(900), out);
    console.log(`gmail ${clip.files.length} frames -> ${out}`);
  } finally {
    clip.cleanup();
    await context.close();
  }
}

function buildExtension(outDir: string, env: Record<string, string>) {
  execFileSync(
    'pnpm',
    [
      '--filter',
      '@cuewise/browser-extension',
      'build',
      '--mode',
      'development',
      '--outDir',
      outDir,
    ],
    { stdio: 'inherit', env: { ...process.env, ...env } }
  );
}

const CLIPS = {
  calendar: calendarClip,
  notion: notionClip,
  'notion-fuji': notionFujiClip,
  gmail: gmailClip,
};

function isClipName(name: string): name is keyof typeof CLIPS {
  return Object.hasOwn(CLIPS, name);
}

async function main() {
  const api = await startApi();
  const { port } = api.address() as AddressInfo;
  const only = process.argv[2];
  if (only !== undefined && !isClipName(only)) {
    throw new Error(`Unknown clip "${only}"; expected one of ${Object.keys(CLIPS).join(', ')}`);
  }
  const extensionDir = mkdtempSync(path.join(tmpdir(), 'cuewise-clips-'));
  try {
    buildExtension(extensionDir, {
      VITE_SYNC_API_BASE_URL: `http://127.0.0.1:${port}`,
      VITE_NOTION_CLIENT_ID: 'demo',
      VITE_GOOGLE_OAUTH_CLIENT_ID: 'demo.apps.googleusercontent.com',
      ...(only === 'gmail' && { VITE_GMAIL_INBOX: 'true' }),
    });
    const names = only === undefined ? (['calendar', 'notion'] as const) : [only];
    for (const name of names) {
      await CLIPS[name](extensionDir);
    }
  } finally {
    api.close();
    rmSync(extensionDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
