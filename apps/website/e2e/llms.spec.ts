import { execFileSync } from 'node:child_process';
import type { Server } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { expect, test } from '@playwright/test';
import { SITE } from '../src/lib/site';
import { startSite } from './static-server';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = 4533;
const BASE = `http://localhost:${PORT}`;

let server: Server;

test.beforeAll(async () => {
  execFileSync('pnpm', ['--filter', '@cuewise/website', 'build'], { cwd: ROOT, stdio: 'inherit' });
  server = await startSite(path.join(ROOT, 'dist'), PORT);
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
