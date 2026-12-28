// Runs one journey against a fresh headless Chrome with the built extension loaded.
// Usage: node drive.mts <journey> [ext-dir]   journeys live in ./journeys/<journey>.mts
// Evidence (screenshots, journey.json) goes to $TMPDIR/cuewise-verify/evidence/<journey>-<time>/.
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  type ExtensionSession,
  launchExtension,
  openNewTab,
  tempProfileDir,
} from '../../../../apps/browser-extension/e2e/extension-harness.ts';

// Bare imports resolve from the file's folder, and this skill folder has no node_modules.
const extensionRequire = createRequire(new URL('../../../../apps/browser-extension/package.json', import.meta.url));
const { expect } = extensionRequire('@playwright/test') as typeof import('@playwright/test');

export interface JourneyContext {
  session: ExtensionSession;
  expect: typeof expect;
  /** The new-tab page; closes the first-visit welcome dialog. */
  openNewTab: typeof openNewTab;
  /** Opens Settings from the page's menu and returns the Settings dialog. */
  openSettings(page: import('@playwright/test').Page): Promise<import('@playwright/test').Locator>;
  evidenceDir: string;
  /** Saves a full-page screenshot of `page` as <evidenceDir>/<step>.png. */
  shot(page: import('@playwright/test').Page, step: string): Promise<void>;
  /** Records `page` to <evidenceDir>/video.webm until the journey ends. Set the viewport first. */
  record(page: import('@playwright/test').Page): Promise<void>;
  /** Reads a chrome.storage.local key through the service worker. */
  stored<T>(key: string): Promise<T | undefined>;
}

// The home page fades in after load; captured mid-fade it shows only the background.
async function settled(page: import('@playwright/test').Page): Promise<void> {
  await page.waitForFunction(() =>
    document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getTiming().iterations === Infinity)
  );
}

const here = path.dirname(fileURLToPath(import.meta.url));
const [journey, extDirArg] = process.argv.slice(2);
if (!journey) {
  console.error('usage: node drive.mts <journey> [ext-dir]');
  process.exit(2);
}
const extensionDir = extDirArg ?? path.join(tmpdir(), 'cuewise-verify', 'ext');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const evidenceDir = path.join(tmpdir(), 'cuewise-verify', 'evidence', `${journey}-${stamp}`);
mkdirSync(evidenceDir, { recursive: true });

let recorded: import('@playwright/test').Page | undefined;
const profileDir = tempProfileDir();
const session = await launchExtension({ extensionDir, profileDir });
if (process.env.CUEWISE_SAME_PICKS) {
  await session.context.addInitScript(() => {
    Math.random = () => 0.42;
  });
}
const ctx: JourneyContext = {
  session,
  expect,
  openNewTab,
  openSettings: async (page) => {
    // The page renders two Menu buttons and the first sits outside the viewport.
    await page.getByRole('button', { name: 'Menu' }).last().click();
    await page.getByRole('menuitem', { name: 'Settings', exact: true }).last().click();
    return page.getByRole('dialog', { name: 'Settings' });
  },
  evidenceDir,
  shot: async (page, step) => {
    await settled(page);
    await page.screenshot({ path: path.join(evidenceDir, `${step}.png`), fullPage: true });
  },
  record: async (page) => {
    await settled(page);
    const size = page.viewportSize() ?? { width: 1280, height: 800 };
    await page.setViewportSize(size);
    // Headless Chrome paints only its window, less 144 px for its toolbar; the rest records as a grey band.
    const cdp = await session.context.newCDPSession(page);
    const { windowId } = await cdp.send('Browser.getWindowForTarget');
    await cdp.send('Browser.setWindowBounds', {
      windowId,
      bounds: { width: size.width, height: size.height + 144 },
    });
    await page.screencast.start({ path: path.join(evidenceDir, 'video.webm'), size });
    await page.screencast.showActions({ duration: 700, style: { title: 'display: none' } });
    recorded = page;
  },
  stored: (key) =>
    session.worker.evaluate(async (k) => (await chrome.storage.local.get(k))[k], key) as never,
};

let ok = false;
try {
  const { run } = (await import(path.join(here, 'journeys', `${journey}.mts`))) as {
    run: (c: JourneyContext) => Promise<unknown>;
  };
  const result = await run(ctx);
  await recorded?.screencast.stop();
  writeFileSync(path.join(evidenceDir, 'journey.json'), JSON.stringify({ journey, ok: true, result }, null, 2));
  ok = true;
} catch (error) {
  writeFileSync(
    path.join(evidenceDir, 'journey.json'),
    JSON.stringify({ journey, ok: false, error: String(error) }, null, 2)
  );
  console.error(error);
} finally {
  await session.context.close();
  rmSync(profileDir, { recursive: true, force: true });
}
console.log(`${ok ? 'PASS' : 'FAIL'} ${journey} — evidence: ${evidenceDir}`);
process.exit(ok ? 0 : 1);
