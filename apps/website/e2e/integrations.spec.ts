import { execFileSync } from 'node:child_process';
import type { Server } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { INTEGRATIONS } from '../src/lib/integrations';
import { SITE } from '../src/lib/site';
import { startSite } from './static-server';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 4532;
const BASE = `http://localhost:${PORT}`;
const PATHS = ['/integrations/', ...INTEGRATIONS.map(({ slug }) => `/integrations/${slug}/`)];

let server: Server;

test.beforeAll(async () => {
  execFileSync('pnpm', ['--filter', '@cuewise/website', 'build'], { cwd: ROOT, stdio: 'inherit' });
  server = await startSite(path.join(ROOT, 'dist'), PORT);
});

test.afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

for (const integration of INTEGRATIONS) {
  test(`the ${integration.name} page names the integration`, async ({ page }) => {
    const response = await page.goto(`${BASE}/integrations/${integration.slug}/`);

    expect(response?.status()).toBe(200);
    await expect(page.locator('h1')).toHaveText(`${integration.name} + Cuewise`);
  });
}

test('the index lists every integration and marks Notion as coming soon', async ({ page }) => {
  await page.goto(`${BASE}/integrations/`);

  for (const { name } of INTEGRATIONS) {
    await expect(page.getByRole('link', { name })).toBeVisible();
  }
  await expect(page.locator('li', { hasText: 'Notion' })).toContainText('Coming soon');
});

test('the sitemap lists every integration page', async ({ request }) => {
  const sitemap = await (await request.get(`${BASE}/sitemap-0.xml`)).text();

  for (const pagePath of PATHS) {
    expect(sitemap).toContain(`<loc>${SITE.url}${pagePath}</loc>`);
  }
});

test('the Notion page offers no install button', async ({ page }) => {
  await page.goto(`${BASE}/integrations/notion/`);

  await expect(page.locator(`main a[href="${SITE.storeUrl}"]`)).toHaveCount(0);
});

test('nothing in the header or footer links to the integrations pages yet', async ({ page }) => {
  await page.goto(`${BASE}/`);

  await expect(
    page.locator('header a[href*="/integrations"], footer a[href*="/integrations"]')
  ).toHaveCount(0);
});
