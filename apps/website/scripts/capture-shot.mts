#!/usr/bin/env -S node
/**
 * Screenshots the capture popup of the pinned release into src/assets/demo/capture.webp. The
 * popup needs chrome.storage.session, so the release is loaded as a real extension, not as a page.
 *
 * Usage (from apps/website):
 *   pnpm demo:capture-shot
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { downloadRelease, verifySha256 } from './lib/demo-artifact.mts';
import { readLock } from './lib/demo-install.mts';
import { extractZip } from './lib/unzip.mts';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const outFile = path.join(root, 'src', 'assets', 'demo', 'capture.webp');

// What "Save as concept" leaves behind for a selection; the term is the demo seed's first card.
const DRAFT = {
  kind: 'concept',
  text: 'Confirmation bias\nThe tendency to seek, interpret, and remember information in a way that confirms what you already believe.',
  pageUrl: 'https://en.wikipedia.org/wiki/Confirmation_bias',
  pageTitle: 'Confirmation bias - Wikipedia',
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

async function main() {
  const lock = readLock(root);
  const zip = await downloadRelease(lock.version);
  verifySha256(zip, lock.sha256);
  const extensionDir = unpackRelease(zip);

  // The chromium channel is full Chrome in new headless mode; the headless shell can't load extensions.
  const context = await chromium.launchPersistentContext('', {
    channel: 'chromium',
    headless: true,
    viewport: { width: 360, height: 460 },
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
    args: [`--disable-extensions-except=${extensionDir}`, `--load-extension=${extensionDir}`],
  });
  try {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    await worker.evaluate((draft) => chrome.storage.session.set({ captureDraft: draft }), DRAFT);

    const popup = await context.newPage();
    await popup.goto(`chrome-extension://${new URL(worker.url()).host}/popup.html`);
    const form = popup.locator('main');
    await popup.getByLabel('Term').waitFor();

    const webp = await sharp(await form.screenshot({ type: 'png' }))
      .webp({ quality: 90 })
      .toBuffer();
    writeFileSync(outFile, webp);
    console.log(`capture.webp ${lock.version} ${(webp.length / 1024).toFixed(0)} KB`);
  } finally {
    await context.close();
    rmSync(extensionDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
