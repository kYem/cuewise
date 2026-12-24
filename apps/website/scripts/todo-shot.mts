#!/usr/bin/env -S node
/**
 * Screenshots the pinned demo with a goal's subtasks open and uploads it to the assets bucket in
 * the sizes the site uses. The background comes from src/assets/photos.
 *
 * Usage (from apps/website):
 *   pnpm demo:todo-shot
 */

import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import sharp from 'sharp';
import { startPlainSite } from '../e2e/static-server.ts';
import { lookEntries, lookFor } from '../public/scripts/demo-remote.js';
import { buildDemoSeed, dayKey } from '../public/scripts/demo-seed.js';
import { fetchPinnedDemo } from './lib/demo-install.mts';
import { publishShot } from './lib/shots.mts';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const mountains = path.join(root, 'src', 'assets', 'photos', 'kluane-mountains.jpg');
const MOUNTAINS_TURN = 2;
const PORT = 4611;
const SETTLE_MS = 2500;
const SIZES = {
  todo: { width: 1800, height: 1012 },
  'todo-phone': { width: 675, height: 1012 },
  'todo-card': { width: 720, height: 450 },
};

function sampleGoals(now: Date) {
  const goal = (id: string, text: string, completed: boolean) => ({
    id,
    text,
    completed,
    createdAt: now.toISOString(),
    date: dayKey(now),
    type: 'task',
  });
  const tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  return [
    goal('todo-1', 'Book the dentist', true),
    {
      ...goal('todo-2', 'Prepare the client demo', false),
      dueDate: dayKey(tomorrow),
      subtasks: [
        { id: 'todo-2-a', text: 'Collect feedback from last week', completed: true },
        { id: 'todo-2-b', text: 'Update the slides', completed: false },
        { id: 'todo-2-c', text: 'Do one practice run', completed: false },
      ],
    },
    goal('todo-3', 'Read for 30 minutes', false),
  ];
}

async function main() {
  const { version } = await fetchPinnedDemo(root);
  const server = await startPlainSite(path.join(root, 'public'), PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  const outDir = mkdtempSync(path.join(tmpdir(), 'cuewise-todo-shot-'));
  try {
    const context = await browser.newContext({
      viewport: { width: 1200, height: 675 },
      deviceScaleFactor: 1.5,
      reducedMotion: 'reduce',
    });
    await context.route('https://images.unsplash.com/**', (route) =>
      route.fulfill({ path: mountains, headers: { 'access-control-allow-origin': '*' } })
    );
    const now = new Date();
    const entries = [
      ...Object.entries({
        ...buildDemoSeed(now),
        goals: sampleGoals(now),
        'settings.showWeather': false,
      }),
      ...lookEntries(lookFor('backgrounds', MOUNTAINS_TURN), now),
    ];
    const page = await context.newPage();
    await page.addInitScript((seed) => {
      for (const [key, value] of seed) {
        localStorage.setItem(String(key), JSON.stringify(value));
      }
    }, entries);
    await page.goto(`http://localhost:${PORT}/demo/index.html`);
    await page.getByRole('button', { name: 'Show subtasks' }).click();
    await page.getByText('Update the slides').waitFor();
    await page.mouse.move(0, 0);
    await page.waitForTimeout(SETTLE_MS);

    const png = await page.screenshot({ type: 'png' });
    for (const [name, size] of Object.entries(SIZES)) {
      const file = path.join(outDir, `${name}.webp`);
      const { size: bytes } = await sharp(png).resize(size).webp({ quality: 80 }).toFile(file);
      const src = await publishShot(name, file);
      console.log(`${name} ${version} ${(bytes / 1024).toFixed(0)} KB -> ${src}`);
    }
  } finally {
    rmSync(outDir, { recursive: true, force: true });
    await browser.close();
    server.closeAllConnections();
    server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
