import type { Server } from 'node:http';
import { expect, test } from './__fixtures__/home-demo.fixtures';
import { siteBuildDir } from './site-build';
import { startSite } from './static-server';

const port = 4559;
let server: Server;

test.beforeAll(async () => {
  server = await startSite(siteBuildDir(), port);
});

test.afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test('all chapter labels fit one row at tablet width', async ({ page }) => {
  await page.setViewportSize({ width: 878, height: 994 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`http://localhost:${port}/`);
  const chapters = page.getByRole('group', { name: 'Jump to a part of the walkthrough' });
  await expect(page.getByRole('button', { name: 'Play walkthrough' })).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await expect(chapters.getByText('Today')).toBeVisible();
  const rows = await chapters
    .getByRole('button')
    .evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().top));
  expect(new Set(rows).size).toBe(1);
  await expect(chapters.getByRole('button', { name: 'Reminders' })).toBeInViewport({ ratio: 1 });
});

test('a missing wallpaper does not prevent the walkthrough from starting', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.route('**/ocean-sunset-*.webp', (route) => route.abort());
  await page.goto(`http://localhost:${port}/`);
  const promo = page.frameLocator('[data-promo] iframe');
  await expect(promo.locator('#home')).toBeVisible();
  await page.locator('[data-promo]').getByRole('button', { name: 'Backgrounds' }).click();
  await expect(promo.locator('#focus')).toBeVisible();
  await expect(promo.locator('#ocean')).toBeHidden();
});

test('a favorite quote stays with the task when the walkthrough resumes in focus mode', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto(`http://localhost:${port}/`);
  const promo = page.frameLocator('[data-promo] iframe');
  await expect(promo.locator('#stage')).toBeVisible();
  await page.getByRole('button', { name: 'Pause walkthrough' }).click();
  await page.locator('[data-promo]').getByRole('button', { name: 'Quotes' }).click();
  const quote = promo.locator('#second');
  await expect(quote).toContainText('A journey of a thousand miles');
  await expect(quote.locator('#completion')).toContainText('begins with a single step.');
  await expect(quote.locator('#completion')).toHaveCSS('opacity', '1');
  await expect(quote.locator('footer')).toContainText('Lao Tzu');
  await expect(quote).toHaveCSS('opacity', '1');
  await expect(promo.locator('#favorite')).toHaveClass(/saved/);
  await page.getByRole('button', { name: 'Play walkthrough' }).click();
  await expect(promo.locator('#focus')).toHaveCSS('opacity', '1');
  await expect(quote).toBeInViewport();
  await expect(quote).toHaveCSS('opacity', '1');
  await page.locator('[data-promo]').getByRole('button', { name: 'Backgrounds' }).click();
  await expect(promo.locator('#photo-tip')).toHaveCSS('opacity', '1');
  await expect(promo.locator('#ocean')).toHaveCSS('opacity', '1');
  await expect(promo.locator('#mountains')).toHaveCSS('opacity', '1');
  await expect(page.locator('[data-promo-caption]')).toContainText('Check off');
});

test('on a phone with reduced motion, chapters open on stills without scrolling the page', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`http://localhost:${port}/`);
  const promo = page.frameLocator('[data-promo] iframe');
  await expect(page.getByRole('button', { name: 'Play walkthrough' })).toBeVisible();
  await expect(promo.locator('#home')).toHaveCSS('opacity', '1');
  const stage = page.locator('[data-promo]');
  await stage.getByRole('button', { name: 'Backgrounds' }).click();
  await expect(promo.locator('#ocean')).toHaveCSS('opacity', '1');
  await expect(promo.locator('#mountains')).toHaveCSS('opacity', '0');
  await stage.getByRole('button', { name: 'Reminders' }).click();
  await expect(page.locator('[data-promo-caption]')).toContainText('Snooze');
  await expect(promo.locator('#reminders')).toHaveCSS('opacity', '1');
  await expect(promo.locator('#prompt')).toContainText('Send the proposal');
  await expect(promo.locator('#snooze')).toHaveText('5m');
  await expect(page.getByRole('button', { name: 'Play walkthrough' })).toBeInViewport();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  await page.getByRole('button', { name: 'Play walkthrough' }).click();
  await expect(promo.locator('#outro')).toHaveCSS('opacity', '1');
  await expect(stage.locator('[data-promo-caption]')).toBeEmpty();
  await expect(stage.getByRole('button', { name: 'New tab', pressed: true })).toBeVisible();
  await expect(stage.locator('[data-promo-caption]')).toContainText('Open a new tab');
});

test('the opening frame shows while the walkthrough is still loading', async ({ page }) => {
  await page.route('**/promo/promo.js', () => {});
  await page.goto(`http://localhost:${port}/`, { waitUntil: 'commit' });
  const poster = page.locator('[data-promo-poster]');
  await expect(poster).toBeInViewport();
  await expect
    .poll(() => poster.evaluate((img: HTMLImageElement) => img.naturalWidth))
    .toBeGreaterThan(0);
  await expect(page.locator('[data-promo] iframe')).toHaveCSS('opacity', '0');
});

test('the walkthrough starts before its later wallpapers arrive', async ({ page }) => {
  await page.route(/\/(ocean-sunset|weisshorn)-.*\.webp/, () => {});
  await page.goto(`http://localhost:${port}/`, { waitUntil: 'commit' });
  await expect(page.locator('[data-promo] iframe')).toHaveCSS('opacity', '1');
  await expect(page.frameLocator('[data-promo] iframe').locator('#stage')).toBeVisible();
});
