import { DEMO_PHOTOS } from '../public/scripts/demo-seed.js';
import type { StepKey } from '../src/lib/home-content';
import { STAGE_NOTES } from '../src/lib/home-content';
import { SITE } from '../src/lib/site';
import { STUDENTS } from '../src/lib/students';
import {
  collectDemoWarnings,
  type DemoSites,
  demoFrameOf,
  demoIframeOf,
  dockButtonOf,
  expect,
  liveLayerOf,
  openLiveHomepage,
  photoOf,
  STEP_TIMEOUT,
  STEPS,
  selectStep,
  shotOf,
  stageOf,
  startDemoSites,
  startLiveDemo,
  test,
  WITH_DEMO,
  WITHOUT_DEMO,
  waitForUpgradeDecision,
} from './__fixtures__/home-demo.fixtures';

const ALLOWED_HOSTS = new Set([
  'localhost',
  'fonts.googleapis.com',
  'fonts.gstatic.com',
  'images.unsplash.com',
  'api.cuewise.app',
  'assets.cuewise.app',
]);
const MISSING_DEMO_WAIT_MS = 8000;

let sites: DemoSites | undefined;

test.beforeAll(async () => {
  test.setTimeout(300_000);
  sites = await startDemoSites();
});

test.afterAll(async () => {
  await sites?.stop();
});

test('the homepage can be indexed and is in the sitemap', async ({ page, request }) => {
  const response = await page.goto(`${WITH_DEMO}/`);

  expect(response?.headers()['x-robots-tag']).toBeUndefined();
  await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
  const sitemap = await (await request.get(`${WITH_DEMO}/sitemap-0.xml`)).text();
  expect(sitemap).toContain(`<loc>${SITE.url}/</loc>`);
  expect(sitemap).not.toContain('/next/');
});

test('runs the released extension in the frame', async ({ page }) => {
  await openLiveHomepage(page);
  await expect(demoFrameOf(page).getByText("Today's Focus")).toBeVisible();
  await expect(demoFrameOf(page).getByText('1/3')).toBeVisible();
  await expect(page.locator('[data-stage-note]')).toHaveText(/This is the extension itself/);
  await expect(page.locator('[data-stage-cta]')).toHaveText('Try it right here');
  await expect(liveLayerOf(page)).toHaveJSProperty('inert', false);
});

test('the dock steers the running app', async ({ page }) => {
  test.setTimeout(120_000);
  const frame = demoFrameOf(page);
  const arrivals: [StepKey, () => Promise<void>][] = [
    [
      'pomodoro',
      async () => {
        await expect(frame.getByText('Focus Session').first()).toBeVisible(STEP_TIMEOUT);
        await expect(frame.getByText('24:16').first()).toBeVisible(STEP_TIMEOUT);
      },
    ],
    [
      'focus',
      async () => {
        await expect(frame.locator('[role=dialog][aria-label="Focus mode"]')).toBeVisible(
          STEP_TIMEOUT
        );
      },
    ],
    [
      'recall',
      async () => {
        await expect(frame.getByText('Confirmation bias').first()).toBeVisible(STEP_TIMEOUT);
        await expect(frame.getByText('Bring it to mind, then reveal').first()).toBeVisible(
          STEP_TIMEOUT
        );
      },
    ],
    [
      'insights',
      async () => {
        await expect(frame.getByText('Current Streak').first()).toBeVisible(STEP_TIMEOUT);
      },
    ],
    [
      'backgrounds',
      async () => {
        await expect(photoOf(frame, DEMO_PHOTOS.ocean)).toHaveCSS('opacity', '1', STEP_TIMEOUT);
        await expect(frame.getByText("Today's Focus").first()).toBeVisible(STEP_TIMEOUT);
        await expect(frame.getByText('Current Streak')).toHaveCount(0);
      },
    ],
    [
      'today',
      async () => {
        await expect(photoOf(frame, DEMO_PHOTOS.nature)).toHaveCSS('opacity', '1', STEP_TIMEOUT);
        await expect(frame.getByText("Today's Focus").first()).toBeVisible(STEP_TIMEOUT);
      },
    ],
  ];

  await openLiveHomepage(page);
  for (const [step, arrive] of arrivals) {
    await dockButtonOf(page, step).click();
    await arrive();
    await expect(stageOf(page)).not.toHaveClass(/is-fallback/, STEP_TIMEOUT);
  }
});

test('contacts only the site, the font hosts, Unsplash, the asset host and the weather API', async ({
  page,
}) => {
  test.setTimeout(120_000);
  const hosts = new Set<string>();
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.protocol.startsWith('http')) {
      hosts.add(url.hostname);
    }
  });

  await openLiveHomepage(page);
  for (const step of STEPS) {
    await selectStep(page, step);
  }

  expect([...hosts].filter((host) => !ALLOWED_HOSTS.has(host))).toEqual([]);
  expect(hosts.has('localhost')).toBe(true);
});

test('falls back to the screenshot when a step fails', async ({ page }) => {
  test.setTimeout(60_000);
  const warnings = collectDemoWarnings(page);
  await openLiveHomepage(page);
  await expect(page.locator('[data-stage-note]')).toHaveText(STAGE_NOTES.live);
  await page.evaluate(() => {
    document
      .querySelector<HTMLIFrameElement>('[data-stage-live] iframe')
      ?.contentWindow?.location.replace('about:blank');
  });

  await dockButtonOf(page, 'insights').click();
  await expect
    .poll(() => warnings, { timeout: 20_000 })
    .toContainEqual(expect.stringContaining('step "insights"'));

  await expect(page.locator('[data-stage-note]')).toHaveText(STAGE_NOTES.screenshots, {
    timeout: 20_000,
  });
  await expect(stageOf(page)).toHaveClass(/is-fallback/);
  await expect(shotOf(page, 'insights')).toHaveClass(/is-on/);
  await expect(liveLayerOf(page)).toHaveJSProperty('inert', true);
});

test('stays on screenshots when the demo is missing', async ({ page }) => {
  const demoRequested = page.waitForRequest(
    (request) => new URL(request.url()).pathname === '/demo/',
    {
      timeout: 15_000,
    }
  );
  await startLiveDemo(page, WITHOUT_DEMO);
  await demoRequested;
  await expect(demoIframeOf(page)).toHaveCount(0);
  await page.waitForTimeout(MISSING_DEMO_WAIT_MS);
  await expect(stageOf(page)).not.toHaveClass(/is-live/);
  await expect(demoIframeOf(page)).toHaveCount(0);
  await expect(liveLayerOf(page)).toBeHidden();
  await expect(page.locator('[data-stage-note]')).toHaveText('Real screenshots of the extension.');
});

test('stays on screenshots when storage is blocked', async ({ page }) => {
  const warnings = collectDemoWarnings(page);
  const demoRequests: string[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/demo/') {
      demoRequests.push(request.url());
    }
  });
  await page.addInitScript(() => {
    Object.defineProperty(window, 'localStorage', {
      get() {
        throw new DOMException('blocked', 'SecurityError');
      },
    });
  });

  await startLiveDemo(page);
  await waitForUpgradeDecision(page);

  await expect(stageOf(page)).not.toHaveClass(/is-live/);
  await expect(demoIframeOf(page)).toHaveCount(0);
  await expect(liveLayerOf(page)).toBeHidden();
  expect(demoRequests).toEqual([]);
  await expect
    .poll(() => warnings)
    .toContainEqual(expect.stringContaining('could not write the sample data'));
});

test('the students page counts down in the released extension', async ({ page }) => {
  const requested = new Set<string>();
  page.on('request', (request) => requested.add(new URL(request.url()).hostname));
  await page.goto(`${WITH_DEMO}${STUDENTS.path}`);

  const timer = page.locator('[data-stage] iframe').contentFrame().locator('[role="dialog"]');

  await expect(timer).toContainText(/24:5\d/, STEP_TIMEOUT);
  expect(requested).not.toContain('images.unsplash.com');
});

test('the students page can pause its timer', async ({ page }) => {
  await page.goto(`${WITH_DEMO}${STUDENTS.path}`);

  await page.getByRole('button', { name: 'Pause timer' }).click(STEP_TIMEOUT);

  await expect(page.getByRole('button', { name: 'Start timer' })).toBeVisible();
});

test('the students page waits for visitors who prefer less motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto(`${WITH_DEMO}${STUDENTS.path}`);

  await expect(page.getByRole('button', { name: 'Start timer' })).toBeVisible(STEP_TIMEOUT);
});

test('the students page keeps its picture of the timer without the demo', async ({ page }) => {
  await page.goto(`${WITHOUT_DEMO}${STUDENTS.path}`);

  await expect(page.getByRole('img', { name: STUDENTS.timerAlt })).toBeVisible();
});
