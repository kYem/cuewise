#!/usr/bin/env -S node
/**
 * Screenshots the pinned release's new tab with a connected Google Calendar into
 * src/assets/integrations/google-calendar.webp. The calendar shows only in a build with an OAuth
 * client, so the release is loaded as a real extension and given sample events, like the demo's
 * sample goals.
 *
 * Usage (from apps/website):
 *   pnpm demo:integration-shot
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { buildDemoSeed } from '../public/scripts/demo-seed.js';
import { downloadRelease, verifySha256 } from './lib/demo-artifact.mts';
import { readLock } from './lib/demo-install.mts';
import { extractZip } from './lib/unzip.mts';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const outFile = path.join(root, 'src', 'assets', 'integrations', 'google-calendar.webp');
const HOUR_MS = 60 * 60 * 1000;
const SETTLE_MS = 5000;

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

function unpackRelease(zip: Uint8Array): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'cuewise-release-'));
  for (const [name, bytes] of extractZip(zip, () => true)) {
    const target = path.join(dir, name);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, bytes);
  }
  return dir;
}

async function main() {
  const lock = readLock(root);
  const zip = await downloadRelease(lock.version);
  verifySha256(zip, lock.sha256);
  const extensionDir = unpackRelease(zip);

  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    viewport: { width: 1440, height: 810 },
    reducedMotion: 'reduce',
    args: [`--disable-extensions-except=${extensionDir}`, `--load-extension=${extensionDir}`],
  });
  try {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    const now = new Date();
    const seed = {
      ...buildDemoSeed(now),
      calendar: { connected: true, events: sampleEvents(now), lastSync: now.toISOString() },
      'settings.newTabShowCalendar': true,
    };
    await worker.evaluate((entries) => chrome.storage.local.set(entries), seed);

    const page = await context.newPage();
    await page.goto(`chrome-extension://${new URL(worker.url()).host}/index.html`);
    await page.getByText('Call with Sam').waitFor();
    await page.waitForTimeout(SETTLE_MS);

    mkdirSync(path.dirname(outFile), { recursive: true });
    const webp = await sharp(await page.screenshot({ type: 'png' }))
      .webp({ quality: 80 })
      .toBuffer();
    writeFileSync(outFile, webp);
    console.log(`google-calendar.webp ${lock.version} ${(webp.length / 1024).toFixed(0)} KB`);
  } finally {
    await context.close();
    rmSync(extensionDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
