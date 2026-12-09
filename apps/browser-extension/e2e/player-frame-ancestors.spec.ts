import { mkdtempSync, rmSync } from 'node:fs';
import type { Server } from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
// Default-import + destructure: Playwright's loader compiles the workspace
// package to CJS, so named ESM imports from it fail at runtime.
import shared from '@cuewise/shared';
import { expect, test } from '@playwright/test';
import { buildSite } from '../../website/e2e/site-build';
import { startSite } from '../../website/e2e/static-server';
import { buildExtension, launchExtension, openNewTab } from './extension-harness';

const { DEFAULT_YOUTUBE_PLAYLISTS } = shared;

// ENG-48: does Chrome actually honor `chrome-extension://<id>` in the player's
// `frame-ancestors`? Drives the REAL built extension (Playwright loads unpacked
// extensions only in Chromium) against the REAL player build+headers, using
// whatever runtime id Chrome assigns this unpacked load — proving the answer
// independently of which id a given local build happens to get, not just that
// the CSP string looks right. Negative control included on purpose: without it
// a green positive proves nothing (same principle as the website's own
// player-frame-ancestors.spec.ts from fea79a9, whose static-server plumbing —
// startSite, now parameterized by frame-ancestors — this spec reuses).
const PLAYER_PORT = 8791;
const PLAYER_ORIGIN = `http://localhost:${PLAYER_PORT}`;
const PLAYER_URL_PATTERN = new RegExp(`localhost:${PLAYER_PORT}/player`);

let extensionId: string;
let extensionDir: string;
let websiteDir: string;
let playerServer: Server;

test.beforeAll(async () => {
  websiteDir = mkdtempSync(path.join(tmpdir(), 'cuewise-site-player-'));
  buildSite(websiteDir);
  // VITE_PLAYER_ORIGIN (ENG-48 override) points the real extension code at our
  // local player instead of https://cuewise.app — see youtube-player.ts.
  extensionDir = mkdtempSync(path.join(tmpdir(), 'cuewise-ext-player-'));
  buildExtension({ VITE_PLAYER_ORIGIN: PLAYER_ORIGIN }, { outDir: extensionDir });

  // Nothing has tried to load the player yet — the allowlist content doesn't matter.
  playerServer = await startSite(websiteDir, PLAYER_PORT, "'none'");

  // A throwaway launch learns the id once; each test then gets a fresh profile, so persisted
  // sounds-panel state cannot leak between them.
  const probe = await launchExtension({ extensionDir });
  extensionId = probe.extensionId;
  await probe.context.close();
});

test.afterAll(async () => {
  await new Promise<void>((resolve) => playerServer.close(() => resolve()));
  rmSync(extensionDir, { recursive: true, force: true });
  rmSync(websiteDir, { recursive: true, force: true });
});

/** Reconfigures the running player server's frame-ancestors allowlist. */
async function setPlayerFrameAncestors(frameAncestors: string): Promise<void> {
  await new Promise<void>((resolve) => playerServer.close(() => resolve()));
  playerServer = await startSite(websiteDir, PLAYER_PORT, frameAncestors);
}

test('allowlisted extension id: the player iframe loads', async () => {
  await setPlayerFrameAncestors(`chrome-extension://${extensionId}`);

  const session = await launchExtension({ extensionDir });
  const { context } = session;
  const page = await openNewTab(session);
  await page.goto(`chrome-extension://${extensionId}/index.html#pomodoro`);
  await page.getByRole('button', { name: 'Open sounds panel' }).click();
  await page.getByRole('button', { name: DEFAULT_YOUTUBE_PLAYLISTS[0].name }).click();
  await expect(page.locator('#youtube-player-iframe')).toHaveAttribute(
    'src',
    new RegExp(`^${PLAYER_ORIGIN}/player`)
  );

  // A blocked frame never navigates to the player document — only an allowed
  // origin reaches its real title (mirrors the website's own assertion).
  await expect(async () => {
    const frame = page.frame({ url: PLAYER_URL_PATTERN });
    expect(await frame?.title().catch(() => null)).toBe('Cuewise Player');
  }).toPass({ timeout: 5000 });

  await context.close();
});

test('a NOT-allowlisted extension id: the player iframe is blocked', async () => {
  await setPlayerFrameAncestors("'none'");

  const session = await launchExtension({ extensionDir });
  const { context } = session;
  const page = await openNewTab(session);
  await page.goto(`chrome-extension://${extensionId}/index.html#pomodoro`);
  await page.getByRole('button', { name: 'Open sounds panel' }).click();
  await page.getByRole('button', { name: DEFAULT_YOUTUBE_PLAYLISTS[0].name }).click();
  await expect(page.locator('#youtube-player-iframe')).toHaveAttribute(
    'src',
    new RegExp(`^${PLAYER_ORIGIN}/player`)
  );
  // Give a would-be-allowed navigation time to complete before asserting absence.
  await page.waitForTimeout(2000);

  const frame = page.frame({ url: PLAYER_URL_PATTERN });
  const title = await frame?.title().catch(() => null);
  expect(
    title,
    `frame-ancestors should have blocked this id, but the frame loaded with title "${title}"`
  ).not.toBe('Cuewise Player');

  await context.close();
});
