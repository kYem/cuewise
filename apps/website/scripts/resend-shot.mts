#!/usr/bin/env -S node
/**
 * Captures the Resend media from a real extension release with sample mail: the new tab with the
 * Inbox widget (blog post, integrations page and a homepage crop), the toolbar popup, and a clip
 * of new mail arriving.
 *
 * Usage (from apps/website):
 *   pnpm demo:resend-shot [version]
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { buildDemoSeed } from '../public/scripts/demo-seed.js';
import { downloadRelease, sha256Hex, verifySha256 } from './lib/demo-artifact.mts';
import { readLock } from './lib/demo-install.mts';
import { extractZip } from './lib/unzip.mts';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'src', 'assets', 'blog', 'resend');
const clipFile = path.join(root, 'public', 'blog', 'resend-new-mail.mp4');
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
  const videoDir = mkdtempSync(path.join(tmpdir(), 'cuewise-clip-'));
  mkdirSync(outDir, { recursive: true });
  mkdirSync(path.dirname(clipFile), { recursive: true });

  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    viewport: { width: 1440, height: 810 },
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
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
      syncSession: 'demo',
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
    const clipPage = await context.newPage();
    await clipPage.goto(`chrome-extension://${id}/index.html`);
    await clipPage.getByText('Review two pull requests').waitFor();
    await clipPage.waitForTimeout(SETTLE_MS);
    const inboxButton = await clipPage.getByRole('button', { name: /^Inbox/ }).boundingBox();
    if (inboxButton === null) {
      throw new Error('No Inbox button on the new tab');
    }
    const target = {
      x: inboxButton.x + inboxButton.width / 2,
      y: inboxButton.y + inboxButton.height / 2,
    };
    // Headless screenshots have no pointer, so the clip draws one, as the promo video does.
    await clipPage.evaluate(() => {
      const cursor = document.createElement('div');
      cursor.id = 'demo-cursor';
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
      svg.setAttribute('width', '26');
      svg.setAttribute('height', '26');
      svg.setAttribute('viewBox', '0 0 24 24');
      const arrow = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      arrow.setAttribute('d', 'M4 2l16 9.5-7 1.6-3.6 6.9z');
      arrow.setAttribute('fill', '#fff');
      arrow.setAttribute('stroke', '#111');
      arrow.setAttribute('stroke-width', '1.4');
      arrow.setAttribute('stroke-linejoin', 'round');
      svg.append(arrow);
      cursor.append(svg);
      Object.assign(cursor.style, {
        position: 'fixed',
        left: '0',
        top: '0',
        zIndex: '2147483647',
        pointerEvents: 'none',
        transform: 'translate(900px, 560px)',
      });
      document.body.append(cursor);
    });
    const moveCursor = (x: number, y: number) =>
      clipPage.evaluate(
        ([cx, cy]) => {
          const cursor = document.getElementById('demo-cursor');
          if (cursor !== null) {
            cursor.style.transform = `translate(${cx - 4}px, ${cy - 2}px)`;
          }
        },
        [x, y]
      );
    const frames: Buffer[] = [];
    const grab = async (count: number, step?: (i: number) => Promise<void>) => {
      for (let i = 0; i < count; i++) {
        await step?.(i);
        frames.push(await clipPage.screenshot({ type: 'png' }));
      }
    };
    await grab(10);
    const arrived = Date.now();
    feed = [ARRIVING(arrived), ...sampleMail(arrived)];
    await worker.evaluate((entries) => chrome.storage.local.set(entries), {
      'inboxWatch:resend': watch(arrived, [ARRIVING(arrived), ...sampleMail(arrived)]),
    });
    const from = { x: 900, y: 560 };
    await grab(20, async (i) => {
      const t = (i + 1) / 20;
      const ease = 1 - (1 - t) ** 3;
      await moveCursor(from.x + (target.x - from.x) * ease, from.y + (target.y - from.y) * ease);
    });
    await clipPage.mouse.click(target.x, target.y);
    await clipPage.getByText('Re: Can we try it with our team?').waitFor();
    await grab(50);
    for (const [i, png] of frames.entries()) {
      writeFileSync(path.join(videoDir, `f${String(i).padStart(3, '0')}.png`), png);
    }
    execFileSync('ffmpeg', [
      '-y',
      '-loglevel',
      'error',
      '-framerate',
      '15',
      '-i',
      path.join(videoDir, 'f%03d.png'),
      '-vf',
      'scale=1440:-2',
      '-c:v',
      'libx264',
      '-pix_fmt',
      'yuv420p',
      '-crf',
      '24',
      '-movflags',
      '+faststart',
      '-an',
      clipFile,
    ]);
    console.log(`resend-new-mail.mp4 ${readdirSync(videoDir).length} frames`);
  } finally {
    await context.close();
    rmSync(extensionDir, { recursive: true, force: true });
    rmSync(videoDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
