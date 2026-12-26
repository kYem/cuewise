import { execFileSync } from 'node:child_process';
import { type BrowserContext, chromium, type Worker } from '@playwright/test';
import { buildDemoSeed } from '../../public/scripts/demo-seed.js';

// A fixed morning, so the sample day reads like a working day whenever a clip is recorded.
export const CLOCK = new Date('2026-12-08T10:20:00');

/** Opens a built extension's new tab with the demo's sample data, under `seed`. */
export async function launchExtension(
  extensionDir: string,
  seed: Record<string, unknown>,
  route = '',
  prepare?: (context: BrowserContext, worker: Worker) => Promise<void>
) {
  const context = await chromium.launchPersistentContext('', {
    ...(process.env.CHROMIUM_PATH
      ? { executablePath: process.env.CHROMIUM_PATH }
      : { channel: 'chromium' }),
    headless: true,
    viewport: { width: 1440, height: 810 },
    deviceScaleFactor: 2,
    args: [`--disable-extensions-except=${extensionDir}`, `--load-extension=${extensionDir}`],
  });
  await context.clock.install({ time: CLOCK });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
  await prepare?.(context, worker);
  await worker.evaluate((entries) => chrome.storage.local.set(entries), {
    ...buildDemoSeed(CLOCK),
    // The extension keeps the timer as a JSON string, unlike the web demo the seed is built for.
    pomodoroState: JSON.stringify({
      state: { status: 'idle', sessionType: 'work', timeRemaining: 1500, totalTime: 1500 },
      version: 0,
    }),
    // Frames are captured slower than real time, so an auto-rotating quote would flicker.
    'settings.quoteChangeInterval': 0,
    ...seed,
  });
  const page = await context.newPage();
  await page.goto(`chrome-extension://${new URL(worker.url()).host}/index.html${route}`);
  return { context, page, worker };
}

/** Builds this checkout's extension into `outDir`. */
export function buildExtension(outDir: string, env: Record<string, string>) {
  execFileSync(
    'pnpm',
    [
      '--filter',
      '@cuewise/browser-extension',
      'build',
      '--mode',
      'development',
      '--outDir',
      outDir,
    ],
    { stdio: 'inherit', env: { ...process.env, ...env } }
  );
}
