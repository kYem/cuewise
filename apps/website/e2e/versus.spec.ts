import type { Server } from 'node:http';
import { expect, test } from '@playwright/test';
import { PROMO_SECONDS } from '../src/lib/promo-chapters';
import { VERSUS } from '../src/lib/versus';
import { TABLISS } from '../src/lib/versus/tabliss';
import { siteBuildDir } from './site-build';
import { startSite } from './static-server';

const PORT = 4541;
const BASE = `http://localhost:${PORT}`;

let server: Server;

test.beforeAll(async () => {
  server = await startSite(siteBuildDir(), PORT);
});

test.afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

for (const vs of VERSUS) {
  test(`the ${vs.name} comparison names both products in its headline`, async ({ page }) => {
    const response = await page.goto(`${BASE}/cuewise-vs-${vs.slug}/`);

    expect(response?.status()).toBe(200);
    await expect(page.locator('h1')).toHaveText(
      `Cuewise vs ${vs.name}, in ${PROMO_SECONDS} seconds.`
    );
  });

  test(`the ${vs.name} comparison opens on what both products share`, async ({ page }) => {
    await page.goto(`${BASE}/cuewise-vs-${vs.slug}/`);

    await expect(page.getByText(vs.beats.newTab.us)).toBeVisible();
    await expect(page.getByText(vs.beats.reminders.us)).toBeHidden();
  });

  test(`the ${vs.name} comparison keeps its full table closed until asked`, async ({ page }) => {
    await page.goto(`${BASE}/cuewise-vs-${vs.slug}/`);

    await expect(page.getByRole('columnheader', { name: vs.name })).toBeHidden();
  });
}

test('jumping to a part of the film shows what each product does there', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${BASE}/cuewise-vs-tabliss/`);

  await page.getByRole('button', { name: 'Break recall' }).click();

  await expect(page.getByText(TABLISS.beats.recall.us)).toBeVisible();
  await expect(page.getByText(TABLISS.beats.newTab.us)).toBeHidden();
});

test('"See every row" opens the full table', async ({ page }) => {
  await page.goto(`${BASE}/cuewise-vs-tabliss/`);

  await page.getByRole('link', { name: 'See every row' }).click();

  await expect(page.getByRole('columnheader', { name: 'Tabliss' })).toBeVisible();
});

test('a link straight to the table opens it', async ({ page }) => {
  await page.goto(`${BASE}/cuewise-vs-tabliss/#every-row`);

  await expect(page.getByRole('columnheader', { name: 'Tabliss' })).toBeVisible();
});
