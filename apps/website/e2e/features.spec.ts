import type { Server } from 'node:http';
import { expect, test } from '@playwright/test';
import { FEATURES } from '../src/lib/features';
import { siteBuildDir } from './site-build';
import { startSite } from './static-server';

const PORT = 4537;
const BASE = `http://localhost:${PORT}`;

let server: Server;

test.beforeAll(async () => {
  server = await startSite(siteBuildDir(), PORT);
});

test.afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

for (const feature of FEATURES) {
  test(`the ${feature.name} page leads with its headline`, async ({ page }) => {
    const response = await page.goto(`${BASE}/features/${feature.slug}/`);

    expect(response?.status()).toBe(200);
    await expect(page.locator('h1')).toHaveText(feature.headline);
  });
}

test('the features index links every feature page', async ({ page }) => {
  await page.goto(`${BASE}/features/`);

  for (const feature of FEATURES) {
    await expect(page.getByRole('link', { name: feature.name, exact: true })).toHaveAttribute(
      'href',
      `/features/${feature.slug}/`
    );
  }
});
