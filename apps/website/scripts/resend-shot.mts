#!/usr/bin/env -S node
/**
 * Captures the Resend media from a real extension release with sample mail: the new tab with the
 * Inbox widget (blog post, integrations page and a homepage crop), the toolbar popup, and a clip
 * of new mail arriving, whole and cropped for the homepage.
 *
 * Usage (from apps/website):
 *   pnpm demo:resend-shot [version]
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { buildDemoSeed, dailyBackgroundFor } from '../public/scripts/demo-seed.js';
import { homeCrop, homeFrame, publishClip, startClip } from './lib/clip.mts';
import { downloadRelease, sha256Hex, verifySha256 } from './lib/demo-artifact.mts';
import { readLock } from './lib/demo-install.mts';
import { extractZip } from './lib/unzip.mts';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'src', 'assets', 'blog', 'resend');
const homeFile = path.join(root, 'src', 'assets', 'demo', 'inbox.webp');
const INBOX = 'hi@acme.dev';
const MINUTE_MS = 60 * 1000;
const SETTLE_MS = 4000;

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
    mail(now, 'th_1', 'Maya Chen <maya@studio.design>', 'Logo files for the launch page', 2),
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

async function writeWebp(png: Buffer, file: string) {
  const out = await sharp(png).webp({ quality: 82 }).toBuffer();
  writeFileSync(file, out);
  console.log(`${path.relative(root, file)} ${(out.length / 1024).toFixed(0)} KB`);
}

function webp(png: Buffer, file: string) {
  return writeWebp(png, path.join(outDir, file));
}

async function main() {
  const lock = readLock(root);
  const version = process.argv[2] ?? lock.version;
  const zip = await downloadRelease(version);
  if (version === lock.version) {
    verifySha256(zip, lock.sha256);
  } else {
    console.log(`${version} sha256 ${sha256Hex(zip)}`);
  }
  const extensionDir = unpackRelease(zip);
  mkdirSync(outDir, { recursive: true });

  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    viewport: { width: 1440, height: 810 },
    deviceScaleFactor: 2,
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
      // Focus view and a right-hand Inbox keep the mail list clear of the goals.
      'settings.goalViewMode': 'focus',
      'settings.inboxPosition': 'right',
      inboxWidgetSeenAt: now - 30 * MINUTE_MS,
      'inboxWatch:resend': watch(now, sampleMail(now)),
    });

    const page = await context.newPage();
    await page.goto(`chrome-extension://${id}/index.html`);
    await page.getByRole('button', { name: /^Inbox/ }).click();
    await page.getByText('Logo files for the launch page').waitFor();
    await page.mouse.move(1400, 780);
    await page.waitForTimeout(SETTLE_MS);
    const newTab = await page.screenshot({ type: 'png' });
    await webp(newTab, 'new-tab-inbox.webp');
    await writeWebp(newTab, path.join(root, 'src', 'assets', 'integrations', 'resend.webp'));
    // The homepage shows the right part of the tab, where the goal and the mail list sit.
    await writeWebp(
      await sharp(newTab)
        .extract({ left: 900, top: 0, width: 1980, height: 1300 })
        .png()
        .toBuffer(),
      homeFile
    );

    const popup = await context.newPage();
    await popup.setViewportSize({ width: 380, height: 300 });
    await popup.goto(`chrome-extension://${id}/popup.html`);
    await popup.getByText('Logo files for the launch page').waitFor();
    await popup.waitForTimeout(1000);
    // The unpacked release shows a "Reload extension" footer that store installs hide.
    const list = await popup.getByRole('list').first().boundingBox();
    await webp(
      await popup.screenshot({
        type: 'png',
        clip: {
          x: 0,
          y: 0,
          width: 380,
          height: Math.ceil((list?.y ?? 0) + (list?.height ?? 240) + 8),
        },
      }),
      'popup.webp'
    );
    await popup.close();
    await page.close();

    await worker.evaluate((entries) => chrome.storage.local.set(entries), {
      inboxWidgetSeenAt: Date.now(),
      'inboxWatch:resend': watch(Date.now(), sampleMail(Date.now())),
    });
    await context.clock.install({ time: Date.now() });
    const clipPage = await context.newPage();
    await clipPage.goto(`chrome-extension://${id}/index.html`);
    await clipPage.getByText('Review two pull requests').waitFor();
    await clipPage.waitForTimeout(SETTLE_MS);
    const from = { x: 900, y: 560 };
    const clip = await startClip(clipPage, { from, frame: homeFrame(900) });
    try {
      await clip.hold(0.8);
      const arrived = Date.now();
      feed = [ARRIVING(arrived), ...sampleMail(arrived)];
      await worker.evaluate((entries) => chrome.storage.local.set(entries), {
        'inboxWatch:resend': watch(arrived, [ARRIVING(arrived), ...sampleMail(arrived)]),
      });
      await clip.hold(0.6);
      const target = await clip.centerOf(clipPage.getByRole('button', { name: /^Inbox/ }));
      // The mail list is placed from the button's on-screen box, so the camera holds still while it's open.
      await clip.to({
        point: target,
        zoom: 1.3,
        focus: { x: target.x - 120, y: target.y + 130 },
        seconds: 1.3,
      });
      await clip.hold(0.15);
      await clip.click();
      await clip.hold(0.3);
      const newest = await clip.centerOf(
        clipPage.getByText('Re: Can we try it with our team?').filter({ visible: true })
      );
      await clip.to({ point: newest, seconds: 0.9 });
      await clip.hold(1.6);
      await clip.to({ point: from, zoom: 1, focus: clip.home, seconds: 1.2 });
      await clip.hold(0.6);
      publishClip(clip.files, [
        ['scale=1440:-2:flags=lanczos', 'resend-new-mail'],
        [homeCrop(900), 'new-mail'],
      ]);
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
