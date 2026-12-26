import type { Server } from 'node:http';
import { expect, test } from '@playwright/test';
import { STUDENTS, STUDY_MOMENTS } from '../src/lib/students';
import { siteBuildDir } from './site-build';
import { startSite } from './static-server';

const PORT = 4542;
const PAGE = `http://localhost:${PORT}${STUDENTS.path}`;
const [plan, , , recall] = STUDY_MOMENTS;

let server: Server;

test.beforeAll(async () => {
  server = await startSite(siteBuildDir(), PORT);
});

test.afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test('the students page opens on planning the session', async ({ page }) => {
  await page.goto(PAGE);

  await expect(page.locator('h1')).toHaveText(STUDENTS.headline);
  await expect(page.getByText(plan.line)).toBeVisible();
  await expect(page.getByText(recall.line)).toBeHidden();
});

test('the session waits for visitors who prefer less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(PAGE);

  await expect(page.getByRole('button', { name: 'Play clip' })).toBeVisible();
  await expect(page.locator('[data-session] video')).toHaveJSProperty('paused', true);
});
