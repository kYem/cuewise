import type { Server } from 'node:http';
import { expect, test } from '@playwright/test';
import { siteBuildDir } from './site-build';
import { startSite } from './static-server';

const PORT = 4539;
const PAGE = `http://localhost:${PORT}/integrations/notion/`;

let server: Server;

test.beforeAll(async () => {
  server = await startSite(siteBuildDir(), PORT);
});

test.afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test('an integration clip loops on its own', async ({ page }) => {
  await page.goto(PAGE);

  await expect(page.locator('[data-motion-clip]')).toHaveJSProperty('autoplay', true);
});

test('an integration clip waits for the visitor when they prefer less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(PAGE);
  const clip = page.locator('[data-motion-clip]');

  await expect(clip).toHaveJSProperty('autoplay', false);
  await expect(clip).toHaveJSProperty('controls', true);
});
