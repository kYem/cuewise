#!/usr/bin/env -S node
/**
 * Screenshots the pinned demo (public/demo) into src/assets/demo/<step>.webp, one per demo step, and
 * backgrounds-<category>.webp, one per category the backgrounds step cycles through.
 * Fetches the pinned release first, so it needs network access for that and its background photo.
 *
 * Usage (from apps/website):
 *   pnpm demo:shots
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { startPlainSite } from '../e2e/static-server.ts';
import {
  BACKGROUND_CATEGORIES,
  DEMO_STEPS,
  lookEntries,
  lookFor,
} from '../public/scripts/demo-remote.js';
import { buildDemoSeed } from '../public/scripts/demo-seed.js';
import { fetchPinnedDemo } from './lib/demo-install.mts';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const publicDir = path.join(root, 'public');
const outDir = path.join(root, 'src', 'assets', 'demo');
const PORT = 4610;
const DEMO_URL = `http://localhost:${PORT}/demo/index.html`;
const SETTLE_MS = 1200;

const SHOTS = DEMO_STEPS.flatMap((step) =>
  step === 'backgrounds'
    ? BACKGROUND_CATEGORIES.map((category, turn) => ({
        step,
        turn,
        name: `backgrounds-${category}`,
      }))
    : [{ step, turn: 0, name: step }]
);

async function main() {
  const { version, files } = await fetchPinnedDemo(root);
  console.log(`demo ${version}: ${files} files`);
  mkdirSync(outDir, { recursive: true });

  const server = await startPlainSite(publicDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 810 },
      deviceScaleFactor: 1,
      reducedMotion: 'reduce',
    });
    // The weather API answers only the cuewise.app origin, so its reply gets the CORS header here.
    await context.route('https://api.cuewise.app/**', async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: { ...response.headers(), 'access-control-allow-origin': '*' },
      });
    });
    const page = await context.newPage();
    await page.addInitScript((seed) => {
      if (localStorage.getItem('goals') !== null) {
        return;
      }
      for (const [key, value] of Object.entries(seed)) {
        localStorage.setItem(key, JSON.stringify(value));
      }
    }, buildDemoSeed(new Date()));

    const ready = async () => {
      await page.getByText("Today's Focus").first().waitFor();
    };
    await page.goto(DEMO_URL);
    await ready();

    for (const { step, turn, name } of SHOTS) {
      // The remote reloads the page to change look, which would end it here, so the look goes first.
      await page.evaluate(
        (entries) => {
          for (const [key, value] of entries) {
            localStorage.setItem(key, JSON.stringify(value));
          }
        },
        lookEntries(lookFor(step, turn), new Date())
      );
      await page.goto(DEMO_URL);
      await ready();
      const done = await page.evaluate(
        async ([stepName, backgroundTurn]) => {
          const { createDemoRemote } = await import('/scripts/demo-remote.js');
          return createDemoRemote(window, localStorage, { backgroundTurn }).go(stepName);
        },
        [step, turn] as const
      );
      if (!done) {
        throw new Error(`Demo shot "${name}" failed.`);
      }
      await page.waitForTimeout(SETTLE_MS);

      const webp = await sharp(await page.screenshot({ type: 'png' }))
        .webp({ quality: 80 })
        .toBuffer();
      writeFileSync(path.join(outDir, `${name}.webp`), webp);
      console.log(`${name}.webp ${(webp.length / 1024).toFixed(0)} KB`);
    }
  } finally {
    await browser.close();
    server.closeAllConnections();
    server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
