import type { Server } from 'node:http';
import { expect, test } from '@playwright/test';
import { SCENES, STUDENTS } from '../src/lib/students';
import { siteBuildDir } from './site-build';
import { startSite } from './static-server';

const PORT = 4542;
const PAGE = `http://localhost:${PORT}${STUDENTS.path}`;

let server: Server;

test.beforeAll(async () => {
  server = await startSite(siteBuildDir(), PORT);
});

test.afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test('choosing a place shows its photo and offers its sound', async ({ page }) => {
  await page.goto(PAGE);

  await page.getByRole('button', { name: 'Ocean' }).click();

  await expect(page.locator('[data-photo="ocean"]')).toHaveCSS('opacity', '1');
  await expect(page.getByRole('button', { name: 'Ambient sound' })).toHaveText('Waves');
});

test('choosing a place leaves the sound off until it is asked for', async ({ page }) => {
  await page.goto(PAGE);
  const sound = page.getByRole('button', { name: 'Ambient sound' });

  await page.getByRole('button', { name: 'Forest' }).click();
  await expect(sound).toHaveAttribute('aria-pressed', 'false');

  await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'true');
});

test('every scene says what it shows', async ({ page }) => {
  await page.goto(PAGE);

  for (const scene of SCENES) {
    await expect(page.getByRole('heading', { name: scene.title })).toBeVisible();
  }
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('shows the timer as a picture, without loading the extension', async ({ page }) => {
    await page.goto(PAGE);

    await expect(page.getByRole('img', { name: STUDENTS.timerAlt })).toBeVisible();
    await expect(page.locator('[data-stage] iframe')).toHaveCount(0);
  });

  test('offers the link for a laptop in place of an install button', async ({ page }) => {
    await page.goto(PAGE);
    const hero = page.locator('[data-study-place]');

    await expect(hero.getByRole('button', { name: 'Copy the link for your laptop' })).toBeVisible();
    await expect(hero.getByRole('link', { name: 'Add to Chrome — Free' })).toBeHidden();
  });
});
