#!/usr/bin/env -S node
/**
 * Records the Resend integration page clip from a real extension release with sample mail: new
 * mail arrives, the Inbox list opens, and the camera zooms in on it.
 *
 * Usage (from apps/website):
 *   pnpm demo:resend-zoom-clip [version]
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { buildDemoSeed, dailyBackgroundFor } from '../public/scripts/demo-seed.js';
import { FPS, publishClip, startClip } from './lib/clip.mts';
import { downloadRelease, sha256Hex } from './lib/demo-artifact.mts';
import { extractZip } from './lib/unzip.mts';

const INBOX = 'hi@acme.dev';
const MINUTE_MS = 60 * 1000;
const SETTLE_MS = 4000;
const VIEWPORT = { width: 1440, height: 810 };
// Recorded at 3x so the 2x crop still has more pixels than the 1080p output.
const SCALE = 3;
const ZOOM = 2;
const ZOOM_SECONDS = 1.5;

function mail(now: number, id: string, sender: string, subject: string, minutesAgo: number) {
  const at = now - minutesAgo * MINUTE_MS;
  return {
    id: `${id}:${at}`,
    sender,
    subject,
    receivedAt: at,
    url: `https://resend.com/inboxes/${INBOX}/${id}`,
    to: INBOX,
    threadId: id,
  };
}

function sampleMail(now: number) {
  return [
    mail(now, 'th_1', 'Daniel Okoro <daniel@northwind.io>', 'Do you offer annual pricing?', 6),
    mail(now, 'th_2', 'Stripe <notifications@stripe.com>', 'You received a payment of $12.00', 14),
    mail(now, 'th_3', 'Jonas <jonas@example.com>', 'Bug report: export fails on Safari', 47),
  ];
}

const ARRIVING = (now: number) =>
  mail(now, 'th_0', 'Priya Natarajan <priya@acme.io>', 'Re: Can we try it with our team?', 0);

function watch(now: number, recent: ReturnType<typeof sampleMail>) {
  return {
    status: 'watching',
    unread: null,
    links: Object.fromEntries(recent.map((m) => [m.id, m.url])),
    newestAt: recent[0]?.receivedAt ?? now,
    baselineAt: now - 60 * MINUTE_MS,
    recent,
  };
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

const inOutCubic = (x: number) => (x < 0.5 ? 4 * x ** 3 : 1 - (-2 * x + 2) ** 3 / 2);

/**
 * Zooms by cropping finished frames: the Inbox list places itself from the button's on-screen
 * box, so scaling the page while it is open pulls the list away from the button.
 */
async function zoomFrames(
  files: string[],
  { from, focus }: { from: number; focus: { x: number; y: number } }
): Promise<string[]> {
  const dir = mkdtempSync(path.join(tmpdir(), 'cuewise-zoom-'));
  const frames = Math.round(ZOOM_SECONDS * FPS);
  const out: string[] = [];
  for (const [index, file] of files.entries()) {
    const p = inOutCubic(Math.min(1, Math.max(0, (index - from) / frames)));
    const zoom = 1 + (ZOOM - 1) * p;
    const width = VIEWPORT.width / zoom;
    const height = VIEWPORT.height / zoom;
    const cx = VIEWPORT.width / 2 + (focus.x - VIEWPORT.width / 2) * p;
    const cy = VIEWPORT.height / 2 + (focus.y - VIEWPORT.height / 2) * p;
    const left = Math.min(VIEWPORT.width - width, Math.max(0, cx - width / 2));
    const top = Math.min(VIEWPORT.height - height, Math.max(0, cy - height / 2));
    const target = path.join(dir, `f${String(index).padStart(4, '0')}.png`);
    await sharp(file)
      .extract({
        left: Math.round(left * SCALE),
        top: Math.round(top * SCALE),
        width: Math.round(width * SCALE),
        height: Math.round(height * SCALE),
      })
      .resize(1920, 1080, { kernel: 'lanczos3' })
      .toFile(target);
    out.push(target);
  }
  return out;
}

async function main() {
  const version = process.argv[2] ?? '1.31.0';
  const zip = await downloadRelease(version);
  console.log(`${version} sha256 ${sha256Hex(zip)}`);
  const extensionDir = unpackRelease(zip);
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    viewport: VIEWPORT,
    deviceScaleFactor: SCALE,
    args: [`--disable-extensions-except=${extensionDir}`, `--load-extension=${extensionDir}`],
  });
  try {
    let feed = sampleMail(Date.now());
    // The sample sign-in isn't real, so the extension's own inbox checks get the sample mail back.
    await context.route('**/v1/integrations/resend/emails*', (route) =>
      route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({ emails: feed }),
      })
    );
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    const id = new URL(worker.url()).host;
    const now = Date.now();
    await worker.evaluate((entries) => chrome.storage.local.set(entries), {
      ...buildDemoSeed(new Date(now)),
      dailyBackground: dailyBackgroundFor('forest', new Date(now)),
      'settings.focusModeImageCategory': 'forest',
      syncSession: 'demo',
      'cuewise.sync.status': 'active',
      'settings.showInbox': true,
      // Frames are captured slower than real time, so an auto-rotating quote would flicker.
      'settings.quoteChangeInterval': 0,
      'settings.goalViewMode': 'focus',
      'settings.focusPosition': 'bottom',
      'settings.inboxPosition': 'right',
      inboxWidgetSeenAt: now,
      'inboxWatch:resend': watch(now, sampleMail(now)),
    });
    await context.clock.install({ time: Date.now() });
    const page = await context.newPage();
    await page.goto(`chrome-extension://${id}/index.html`);
    await page.getByRole('button', { name: /^Inbox/ }).waitFor();
    await page.waitForTimeout(SETTLE_MS);
    const clip = await startClip(page, {
      from: { x: 760, y: 520 },
      frame: { x: 0, y: 0, ...VIEWPORT },
    });
    try {
      await clip.hold(1.0);
      const arrived = Date.now();
      feed = [ARRIVING(arrived), ...sampleMail(arrived)];
      await worker.evaluate((entries) => chrome.storage.local.set(entries), {
        'inboxWatch:resend': watch(arrived, feed),
      });
      await clip.hold(0.6);
      const button = await clip.centerOf(page.getByRole('button', { name: /^Inbox/ }));
      await clip.to({ point: button, seconds: 1.2 });
      await clip.hold(0.2);
      await clip.click();
      await clip.hold(0.4);
      const newest = await clip.centerOf(
        page.getByText('Re: Can we try it with our team?').filter({ visible: true })
      );
      const oldest = await clip.centerOf(
        page.getByText('Bug report: export fails on Safari').filter({ visible: true })
      );
      const zoomFrom = clip.files.length;
      await clip.to({ point: newest, seconds: ZOOM_SECONDS });
      await clip.hold(2.6);
      const zoomed = await zoomFrames(clip.files, {
        from: zoomFrom,
        focus: { x: newest.x - 20, y: (button.y + oldest.y + 10) / 2 },
      });
      publishClip(zoomed, [['null', 'resend-zoom']]);
      rmSync(path.dirname(zoomed[0] ?? ''), { recursive: true, force: true });
    } finally {
      clip.cleanup();
    }
  } finally {
    await context.close();
    rmSync(extensionDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
