#!/usr/bin/env -S node
/**
 * Records the homepage clips for Google Calendar and Notion from a local build of this checkout,
 * with sample events and a sample Notion table served by a stand-in API.
 *
 * Usage (from apps/website):
 *   pnpm demo:integration-clips
 */

import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium, type Locator } from '@playwright/test';
import { buildDemoSeed } from '../public/scripts/demo-seed.js';
import { encodeClip, homeCrop, startClip, writeHomePoster } from './lib/clip.mts';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const homeDir = path.join(root, 'public', 'home');
const posterDir = path.join(root, 'src', 'assets', 'demo');
// Below the toolbar, so no button shows cut in half at the crop's edge.
const CROP = { left: 450, top: 160 };
// A fixed morning, so the sample day reads like a working day whenever this runs.
const CLOCK = new Date('2026-12-08T10:20:00');
const HOUR_MS = 60 * 60 * 1000;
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

async function launch(extensionDir: string, seed: Record<string, unknown>, route = '') {
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    viewport: { width: 1440, height: 810 },
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
    args: [`--disable-extensions-except=${extensionDir}`, `--load-extension=${extensionDir}`],
  });
  await context.clock.install({ time: CLOCK });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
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
  return { context, page };
}

async function center(locator: Locator) {
  const box = await locator.boundingBox();
  if (box === null) {
    throw new Error('Nothing to point at');
  }
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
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
  try {
    await page.getByText('Call with Sam').waitFor();
    await page.waitForTimeout(SETTLE_MS);
    const clip = await startClip(page, { x: 1000, y: 650 });
    await clip.grab(12);
    const start = page.getByTitle('Start timer');
    await clip.move(await center(start));
    await start.click();
    await clip.grab(45);
    encodeClip(clip.frames, [[homeCrop(CROP.left, CROP.top), path.join(homeDir, 'calendar.mp4')]]);
    await writeHomePoster(clip.frames, CROP, path.join(posterDir, 'calendar.webp'));
  } finally {
    await context.close();
  }
}

async function notionClip(extensionDir: string) {
  notionItems = sampleNotionItems();
  const { context, page } = await launch(extensionDir, {
    syncSession: 'demo',
    // The page reads the sign-in from the status the worker's engine would have written.
    'cuewise.sync.status': 'active',
    'settings.goalsSource': 'notion',
  });
  try {
    const first = page.getByText('Review the onboarding flow');
    await first.waitFor();
    await page.waitForTimeout(SETTLE_MS);
    const clip = await startClip(page, { x: 1000, y: 650 });
    await clip.grab(12);
    const tick = page.getByRole('button', { name: 'Mark as complete: Review the onboarding flow' });
    await clip.move(await center(tick));
    await tick.click();
    await page.waitForTimeout(1500);
    await clip.grab(45);
    encodeClip(clip.frames, [[homeCrop(CROP.left, CROP.top), path.join(homeDir, 'notion.mp4')]]);
    await writeHomePoster(clip.frames, CROP, path.join(posterDir, 'notion.webp'));
  } finally {
    await context.close();
  }
}

async function main() {
  const api = await startApi();
  const { port } = api.address() as AddressInfo;
  const extensionDir = mkdtempSync(path.join(tmpdir(), 'cuewise-clips-'));
  try {
    execFileSync(
      'pnpm',
      [
        '--filter',
        '@cuewise/browser-extension',
        'build',
        '--mode',
        'development',
        '--outDir',
        extensionDir,
      ],
      {
        stdio: 'inherit',
        env: {
          ...process.env,
          VITE_SYNC_API_BASE_URL: `http://127.0.0.1:${port}`,
          VITE_NOTION_CLIENT_ID: 'demo',
          VITE_GOOGLE_OAUTH_CLIENT_ID: 'demo.apps.googleusercontent.com',
        },
      }
    );
    await calendarClip(extensionDir);
    await notionClip(extensionDir);
  } finally {
    api.close();
    rmSync(extensionDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
