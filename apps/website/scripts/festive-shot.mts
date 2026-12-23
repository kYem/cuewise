#!/usr/bin/env -S node
/**
 * Captures the festive blog post's images from the 1.32 release, loaded as a real extension: the
 * new tab on a Festive photo and on a Drawn landscape, and Insights.
 * The Festive photo comes from images.unsplash.com, so that shot needs network access to it.
 *
 * Usage (from apps/website):
 *   pnpm demo:festive-shot [festive|drawn|insights ...]
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { type BrowserContext, chromium, type Page } from '@playwright/test';
import sharp from 'sharp';
import { buildDemoSeed, dayKey } from '../public/scripts/demo-seed.js';
import { downloadRelease, verifySha256 } from './lib/demo-artifact.mts';
import { extractZip } from './lib/unzip.mts';

const RELEASE = {
  version: '1.32.0',
  sha256: '188df84198f8ac041ea10c743d2b41bd56e3099622170fa94be73cabfa1dec44',
};
const PHOTO_HOST = 'https://images.unsplash.com';
// Riga's Dome Square market, the photo the Festive theme shows in the picker.
const FESTIVE_PHOTO = `${PHOTO_HOST}/photo-1575659458448-27b1d2836de2?w=1920&h=1080&fit=crop&auto=format`;
const VIEWPORT = { width: 1440, height: 810 };
const SETTLE_MS = 4000;
// Ends the Insights shot below the heatmap, before sections the sample data leaves empty.
const INSIGHTS_HEIGHT = 650;

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'src', 'assets', 'blog', 'festive');

type Seed = Record<string, unknown>;

interface Shot {
  route: string;
  height?: number;
  seed: (now: Date) => Seed;
  ready: (page: Page) => Promise<unknown>;
}

const goalsShown = (page: Page) => page.getByText('Review two pull requests').waitFor();

const SHOTS: Record<string, Shot> = {
  festive: {
    route: '',
    seed: (now) => ({
      dailyBackground: { url: FESTIVE_PHOTO, category: 'festive', date: dayKey(now) },
      'settings.focusModeImageCategory': 'festive',
    }),
    ready: async (page) => {
      const photo = await page.request.get(FESTIVE_PHOTO);
      if (!photo.ok()) {
        throw new Error(`The Festive photo answered ${photo.status()}`);
      }
      await goalsShown(page);
    },
  },
  drawn: {
    route: '',
    seed: () => ({ dailyBackground: null, 'settings.focusModeImageCategory': 'drawn' }),
    ready: goalsShown,
  },
  insights: {
    route: '#insights',
    height: INSIGHTS_HEIGHT,
    seed: () => ({}),
    ready: (page) => page.getByRole('heading', { name: 'Insights' }).first().waitFor(),
  },
};

function unpackRelease(zip: Uint8Array): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'cuewise-release-'));
  for (const [name, bytes] of extractZip(zip, () => true)) {
    const target = path.join(dir, name);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, bytes);
  }
  return dir;
}

async function capture(context: BrowserContext, name: string, shot: Shot) {
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  const now = new Date();
  await worker.evaluate(
    async (entries) => {
      await chrome.storage.local.clear();
      await chrome.storage.local.set(entries);
    },
    {
      ...buildDemoSeed(now),
      'settings.showWeather': false,
      'settings.whatsNewSeenVersion': '1.32',
      ...shot.seed(now),
    }
  );
  const page = await context.newPage();
  await page.goto(`chrome-extension://${new URL(worker.url()).host}/index.html${shot.route}`);
  await shot.ready(page);
  await page.waitForTimeout(SETTLE_MS);
  const webp = await sharp(
    await page.screenshot({
      type: 'png',
      clip: { x: 0, y: 0, width: VIEWPORT.width, height: shot.height ?? VIEWPORT.height },
    })
  )
    .webp({ quality: 82 })
    .toBuffer();
  writeFileSync(path.join(outDir, `${name}.webp`), webp);
  console.log(`${name}.webp ${RELEASE.version} ${(webp.length / 1024).toFixed(0)} KB`);
  await page.close();
}

async function main() {
  const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(SHOTS);
  const zip = await downloadRelease(RELEASE.version);
  verifySha256(zip, RELEASE.sha256);
  const extensionDir = unpackRelease(zip);
  mkdirSync(outDir, { recursive: true });

  const context = await chromium.launchPersistentContext('', {
    ...(process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : { channel: 'chromium' }),
    headless: true,
    viewport: VIEWPORT,
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
    args: [`--disable-extensions-except=${extensionDir}`, `--load-extension=${extensionDir}`],
  });
  try {
    for (const name of names) {
      const shot = SHOTS[name];
      if (shot === undefined) {
        throw new Error(`No shot "${name}"; pick from ${Object.keys(SHOTS).join(', ')}`);
      }
      await capture(context, name, shot);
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
