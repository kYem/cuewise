import type { Server } from 'node:http';
import { expect, test } from '@playwright/test';
import { FOOTER_COLUMNS } from '../src/lib/footer';
import { siteBuildDir } from './site-build';
import { startSite } from './static-server';

const PORT = 4536;
const BASE = `http://localhost:${PORT}`;
const INTERNAL_PATHS = [
  ...new Set(
    FOOTER_COLUMNS.flatMap((column) => column.links)
      .filter((link) => !link.external)
      .map((link) => new URL(link.href, BASE).pathname)
  ),
];

let server: Server;

test.beforeAll(async () => {
  server = await startSite(siteBuildDir(), PORT);
});

test.afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

for (const path of INTERNAL_PATHS) {
  test(`the footer link to ${path} resolves`, async ({ request }) => {
    const response = await request.get(`${BASE}${path}`);

    expect(response.status()).toBe(200);
  });
}

test('the footer shows every column heading', async ({ page }) => {
  await page.goto(`${BASE}/`);
  const footer = page.getByRole('navigation', { name: 'Footer' });

  for (const column of FOOTER_COLUMNS) {
    await expect(footer.getByRole('heading', { name: column.heading })).toBeVisible();
  }
});
