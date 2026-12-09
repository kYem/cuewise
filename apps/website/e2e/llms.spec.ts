import type { Server } from 'node:http';
import { expect, test } from '@playwright/test';
import { SITE } from '../src/lib/site';
import { siteBuildDir } from './site-build';
import { startSite } from './static-server';

const PORT = 4533;
const BASE = `http://localhost:${PORT}`;

let server: Server;

test.beforeAll(async () => {
  server = await startSite(siteBuildDir(), PORT);
});

test.afterAll(async () => {
  await new Promise((resolve) => server.close(resolve));
});

test('every site page llms.txt links to exists', async ({ request }) => {
  const llms = await (await request.get(`${BASE}/llms.txt`)).text();
  const paths = [...llms.matchAll(new RegExp(`\\(${SITE.url}(/[^)]*)\\)`, 'g'))].map((m) => m[1]);

  expect(paths.length).toBeGreaterThan(10);
  for (const pagePath of paths) {
    expect((await request.get(`${BASE}${pagePath}`)).status(), pagePath).toBe(200);
  }
});
