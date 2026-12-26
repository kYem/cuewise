import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { ReminderActivityEntry } from '@cuewise/app/reminder-activity';
import { type BrowserContext, chromium, expect, type Page, type Worker } from '@playwright/test';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const EXTENSION_ROOT = path.resolve(__dirname, '..');
const E2E_BUILD_ENV = 'CUEWISE_E2E_EXTENSION_DIR';

/** The default build, made once by global-setup in a temp dir so it never overwrites `dist`. */
export function e2eBuildDir(): string {
  const dir = process.env[E2E_BUILD_ENV];
  if (!dir) {
    throw new Error(`${E2E_BUILD_ENV} is unset: run the specs through playwright.config.ts`);
  }
  return dir;
}

export function setE2eBuildDir(dir: string): void {
  process.env[E2E_BUILD_ENV] = dir;
}

/**
 * `env` reaches the vite build, e.g. VITE_PLAYER_ORIGIN. Development mode lets the manifest reach a
 * local VITE_SYNC_API_BASE_URL; `outDir` keeps such a build out of dist.
 */
export function buildExtension(
  env: NodeJS.ProcessEnv = {},
  { mode, outDir }: { mode?: 'development'; outDir?: string } = {}
): void {
  const viteArgs = [
    ...(mode ? ['--mode', mode] : []),
    // Specs build in parallel, which Vite refuses per project even when the output folders differ.
    ...(outDir ? ['--outDir', outDir, '--bypass-lock'] : []),
  ];
  execFileSync('pnpm', ['--filter', '@cuewise/browser-extension', 'build', ...viteArgs], {
    cwd: EXTENSION_ROOT,
    stdio: 'inherit',
    env: { ...process.env, ...env },
  });
}

export interface ExtensionSession {
  context: BrowserContext;
  worker: Worker;
  /** Derived by Chrome from the extension's path, so stable across launches of the same dir. */
  extensionId: string;
}

/**
 * An empty `profileDir` is a fresh temp profile. The `chromium` channel is full Chrome in new
 * headless mode; the default headless shell can't load extensions.
 */
export async function launchExtension(
  options: { extensionDir?: string; profileDir?: string } = {}
): Promise<ExtensionSession> {
  const extensionDir = options.extensionDir ?? e2eBuildDir();
  const context = await chromium.launchPersistentContext(options.profileDir ?? '', {
    channel: 'chromium',
    headless: true,
    // Headless Chrome still hands notifications to macOS; without this, test mail pops up on the desktop.
    args: [
      `--disable-extensions-except=${extensionDir}`,
      `--load-extension=${extensionDir}`,
      '--disable-features=SystemNotifications,NativeNotifications',
    ],
  });
  let [worker] = context.serviceWorkers();
  if (!worker) {
    worker = await context.waitForEvent('serviceworker');
  }
  return { context, worker, extensionId: new URL(worker.url()).host };
}

/** The new-tab page. A profile shows the welcome dialog once, so only its first visit closes it with Done. */
export async function openNewTab(
  session: ExtensionSession,
  { firstVisit = true }: { firstVisit?: boolean } = {}
): Promise<Page> {
  const page = session.context.pages()[0] ?? (await session.context.newPage());
  await page.goto(`chrome-extension://${session.extensionId}/index.html`);
  if (firstVisit) {
    await page
      .getByRole('dialog', { name: 'Welcome to Cuewise' })
      .getByRole('button', { name: 'Done', exact: true })
      .click();
  }
  return page;
}

/** A copy of dist to mutate — its manifest version can be bumped to stage an update. */
export function copyDist(): string {
  const dir = mkdtempSync(path.join(tmpdir(), 'cuewise-ext-'));
  cpSync(e2eBuildDir(), dir, { recursive: true });
  return dir;
}

export function tempProfileDir(): string {
  return mkdtempSync(path.join(tmpdir(), 'cuewise-profile-'));
}

export function bumpManifestVersion(extensionDir: string): string {
  const manifestPath = path.join(extensionDir, 'manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
  const [major, minor, patch] = String(manifest.version).split('.').map(Number);
  manifest.version = `${major}.${minor}.${patch + 1}`;
  writeFileSync(manifestPath, JSON.stringify(manifest, null, 2));
  return manifest.version;
}

export async function shownNotificationIds(worker: Worker): Promise<string[]> {
  return worker.evaluate(async () => Object.keys(await chrome.notifications.getAll()));
}

export async function readActivity(worker: Worker): Promise<ReminderActivityEntry[]> {
  return worker.evaluate(
    async () =>
      ((await chrome.storage.local.get('reminderActivity')).reminderActivity ??
        []) as ReminderActivityEntry[]
  );
}

// The form parses `${date}T${time}` as local time, and the time input accepts seconds.
function localDateAndTime(when: Date): { date: string; time: string } {
  const pad = (n: number) => String(n).padStart(2, '0');
  const date = `${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}`;
  const time = `${pad(when.getHours())}:${pad(when.getMinutes())}:${pad(when.getSeconds())}`;
  return { date, time };
}

/** Adds a one-off reminder through the bell panel, due `seconds` from now. */
export async function addReminderFromPage(
  page: Page,
  text: string,
  seconds: number
): Promise<void> {
  await page.getByRole('button', { name: /reminders\. Click to expand/ }).click();
  await page.getByRole('button', { name: 'Add reminder' }).click();
  await page.getByRole('button', { name: 'Custom' }).click();
  const { date, time } = localDateAndTime(new Date(Date.now() + seconds * 1000));
  await page.locator('#reminder-text').fill(text);
  await page.locator('#reminder-date').fill(date);
  await page.locator('#reminder-time').fill(time);
  await page.getByRole('dialog').getByRole('button', { name: 'Add reminder' }).click();
}

export async function findReminderId(worker: Worker, text: string): Promise<string> {
  let id: string | undefined;
  await expect(async () => {
    id = await worker.evaluate(async (wanted) => {
      const { reminders = [] } = await chrome.storage.local.get('reminders');
      return (reminders as { id: string; text: string }[]).find((r) => r.text === wanted)?.id;
    }, text);
    expect(id, `reminder "${text}" was not saved`).toBeDefined();
  }).toPass({ timeout: 5_000 });
  return id as string;
}

export async function waitForEvent(
  worker: Worker,
  reminderId: string,
  event: ReminderActivityEntry['event'],
  timeout: number
): Promise<ReminderActivityEntry> {
  let found: ReminderActivityEntry | undefined;
  await expect(async () => {
    const log = await readActivity(worker);
    found = log.find((e) => e.reminderId === reminderId && e.event === event);
    expect(found).toBeDefined();
  }).toPass({ timeout });
  return found as ReminderActivityEntry;
}

export async function readSavedTimer(worker: Worker): Promise<{
  status?: string;
  sessionType?: string;
  timeRemaining?: number;
  currentSessionId?: string;
}> {
  return worker.evaluate(async () => {
    const raw = (await chrome.storage.local.get('pomodoroState')).pomodoroState;
    return typeof raw === 'string' ? JSON.parse(raw).state : {};
  });
}

/** Rewrites the running timer as if it had started long enough ago to have `seconds` left. */
export async function leaveSecondsOnTimer(worker: Worker, seconds: number): Promise<void> {
  await worker.evaluate(
    (left) =>
      navigator.locks.request('cuewise:persist:pomodoroState', async () => {
        const saved = JSON.parse((await chrome.storage.local.get('pomodoroState')).pomodoroState);
        saved.state.lastTickTime = Date.now() - (saved.state.timeRemaining - left) * 1000;
        saved.state.revision += 1;
        await chrome.storage.local.set({ pomodoroState: JSON.stringify(saved) });
      }),
    seconds
  );
}

export async function startTimerFromPage(session: ExtensionSession): Promise<Page> {
  const page = await openNewTab(session);
  await page.goto(`chrome-extension://${session.extensionId}/index.html#pomodoro`);
  await page.getByTitle('Start timer').click();
  await expect.poll(() => readSavedTimer(session.worker)).toMatchObject({ status: 'running' });
  return page;
}
