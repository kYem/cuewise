import type { Server } from 'node:http';
import { expect, test } from '@playwright/test';
import { FEATURES } from '../src/lib/features';
import { sceneClip } from '../src/lib/scenes';
import { siteBuildDir } from './site-build';
import { startSite } from './static-server';

const PORT = 4543;
const [feature] = FEATURES.filter(({ slug }) => slug === 'pomodoro');
const PAGE = `http://localhost:${PORT}/features/${feature.slug}/`;
const opening = sceneClip(feature.opening.clip);

let server: Server;

test.beforeAll(async () => {
  server = await startSite(siteBuildDir(), PORT);
});

test.afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test('every scene says what it shows', async ({ page }) => {
  await page.goto(PAGE);

  for (const scene of feature.scenes) {
    await expect(page.getByRole('heading', { name: scene.title })).toBeAttached();
  }
});

test('a wide screen gets the wide clip', async ({ page }) => {
  await page.goto(PAGE);

  await expect(page.locator('.scene-clip').first()).toHaveAttribute('src', opening.wide);
});

test('a scene shows its words once it is scrolled to', async ({ page }) => {
  await page.goto(PAGE);
  const second = page.locator('[data-scene]').nth(1);

  await page.mouse.wheel(0, page.viewportSize()?.height ?? 0);

  await expect(second).toHaveAttribute('data-on', '');
});

test('a scroll that stops between two scenes carries on to the next one', async ({ page }) => {
  await page.goto(PAGE);
  const sceneHeight = await page
    .locator('[data-scene]')
    .first()
    .evaluate((el) => el.clientHeight);

  await page.mouse.wheel(0, sceneHeight * 0.3);

  await expect.poll(() => page.evaluate(() => scrollY)).toBe(sceneHeight);
});

test('clips wait for the visitor when they prefer less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(PAGE);
  const clip = page.locator('.scene-clip').first();

  await expect(clip).toHaveJSProperty('controls', true);
  await expect(clip).toHaveJSProperty('paused', true);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });

  test('gets the phone-width clip', async ({ page }) => {
    await page.goto(PAGE);

    await expect(page.locator('.scene-clip').first()).toHaveAttribute('src', opening.phone);
  });

  test('offers the link for a laptop in place of an install button', async ({ page }) => {
    await page.goto(PAGE);
    const first = page.locator('[data-scene]').first();

    await expect(
      first.getByRole('button', { name: 'Copy the link for your laptop' })
    ).toBeVisible();
    await expect(first.getByRole('link', { name: 'Add to Chrome — Free' })).toBeHidden();
  });
});
