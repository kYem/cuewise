import type { Server } from 'node:http';
import { expect, test } from '@playwright/test';
import { INTEGRATIONS } from '../src/lib/integrations';
import { SITE } from '../src/lib/site';
import { siteBuildDir } from './site-build';
import { startSite } from './static-server';

const PORT = 4532;
const BASE = `http://localhost:${PORT}`;
const PATHS = ['/integrations/', ...INTEGRATIONS.map(({ slug }) => `/integrations/${slug}/`)];

let server: Server;

test.beforeAll(async () => {
  server = await startSite(siteBuildDir(), PORT);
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

test('the index lists every integration', async ({ page }) => {
  await page.goto(`${BASE}/integrations/`);

  for (const { name } of INTEGRATIONS) {
    await expect(page.getByRole('link', { name })).toBeVisible();
  }
});

const LIVE = INTEGRATIONS.filter(({ status }) => status === 'live');

for (const { name } of LIVE) {
  test(`the index does not mark ${name} as coming soon`, async ({ page }) => {
    await page.goto(`${BASE}/integrations/`);

    await expect(page.locator('li', { hasText: name }).getByText('Coming soon')).toHaveCount(0);
  });
}

test('the sitemap lists every integration page', async ({ request }) => {
  const sitemap = await (await request.get(`${BASE}/sitemap-0.xml`)).text();

  for (const pagePath of PATHS) {
    expect(sitemap).toContain(`<loc>${SITE.url}${pagePath}</loc>`);
  }
});

for (const { name, slug } of LIVE) {
  test(`the ${name} page offers the install button`, async ({ page }) => {
    await page.goto(`${BASE}/integrations/${slug}/`);

    await expect(page.locator(`main a[href="${SITE.storeUrl}"]`).first()).toBeVisible();
  });
}

test('nothing in the header or footer links to the integrations pages yet', async ({ page }) => {
  await page.goto(`${BASE}/`);

  await expect(
    page.locator('header a[href*="/integrations"], footer a[href*="/integrations"]')
  ).toHaveCount(0);
});
