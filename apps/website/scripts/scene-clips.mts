#!/usr/bin/env -S node
/**
 * Records the full-screen clips of the feature and integration pages from a local build of this
 * checkout: one clip per scene, over that scene's photo, as a wide video and a phone-width strip.
 *
 * Usage (from apps/website):
 *   pnpm demo:scene-clips [name…]                  # uploads them and updates src/lib/scene-clips.json
 *   pnpm demo:scene-clips --out <folder> [name…]   # writes them and the manifest there, uploads nothing
 *   pnpm demo:scene-clips --photos <folder> …      # reads <photo name>.jpg there instead of asking Unsplash
 */

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import type { BrowserContext, Locator, Page, Worker } from '@playwright/test';
import sharp from 'sharp';
import { dayKey } from '../public/scripts/demo-seed.js';
import { PHOTOS, type PhotoName, SCENE_PHOTOS, type SceneName } from '../src/lib/scene-photos.ts';
import { uploadAsset } from './lib/assets.mts';
import { encodeClip, startClip } from './lib/clip.mts';
import { buildExtension, CLOCK, launchExtension } from './lib/extension.mts';
import { resetNotionItems, sampleEvents, startApi } from './lib/stand-in-api.mts';

const WEBSITE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const MANIFEST = path.join(WEBSITE, 'src/lib/scene-clips.json');
const KLUANE = path.join(WEBSITE, 'src/assets/photos/kluane-mountains.jpg');
const MINUTE_MS = 60 * 1000;
const DAY_MS = 24 * 60 * MINUTE_MS;
const SETTLE_MS = 3000;
const VIEW = { width: 1440, height: 810 };
/** The width of the screen a phone is shown, in CSS pixels of the recorded page. */
const PHONE_STRIP = 456;
const PIP = { width: 300, height: 190 };
const PIP_SECONDS = 6;
const INBOX = 'hi@acme.dev';

type Clip = Awaited<ReturnType<typeof startClip>>;

interface Take {
  page: Page;
  context: BrowserContext;
  worker: Worker;
  clip: Clip;
  /** Makes the frame shown now the scene's still picture, in place of its last frame. */
  pose: () => void;
}

interface SceneSpec {
  route?: string;
  seed?: Record<string, unknown>;
  /** Where the phone's strip of the screen starts, in CSS pixels. */
  phoneLeft: number;
  /** Runs before the browser opens the page, for requests the scene answers itself. */
  prepare?: (context: BrowserContext) => Promise<void>;
  /** Brings the page to the clip's first frame. */
  ready?: (page: Page) => Promise<void>;
  act: (take: Take) => Promise<void>;
  /** Also records the timer's floating window, as a small clip of its own. */
  inset?: boolean;
  /** Keeps the app's top bar, for a scene that uses a button on it. */
  keepBar?: boolean;
}

interface Published {
  wide: string;
  phone: string;
  poster: string;
  phonePoster: string;
  inset?: { src: string; poster: string };
}

const unsplash = (id: string) =>
  `https://images.unsplash.com/${id}?w=2880&h=1620&fit=crop&auto=format`;

async function photoUrl(name: PhotoName) {
  const photo = PHOTOS[name];
  if ('id' in photo) {
    return unsplash(photo.id);
  }
  const jpeg = await sharp(KLUANE).resize(2880).jpeg({ quality: 82 }).toBuffer();
  return `data:image/jpeg;base64,${jpeg.toString('base64')}`;
}

function at(hour: number, minute = 0) {
  const time = new Date(CLOCK);
  time.setHours(hour, minute, 0, 0);
  return time.toISOString();
}

function daysFromToday(days: number) {
  return dayKey(new Date(CLOCK.getTime() + days * DAY_MS));
}

function task(id: string, text: string, extra: Record<string, unknown> = {}) {
  return {
    id,
    text,
    completed: false,
    createdAt: CLOCK.toISOString(),
    date: dayKey(CLOCK),
    type: 'task',
    ...extra,
  };
}

const LAUNCH_POST = task('scene-t1', 'Write the launch post', {
  parentId: 'scene-o1',
  dueDate: daysFromToday(1),
  subtasks: [
    { id: 'scene-t1-a', text: 'Outline', completed: true },
    { id: 'scene-t1-b', text: 'First draft', completed: false },
    { id: 'scene-t1-c', text: 'Pick a photo', completed: false },
  ],
});
const TASKS = [
  LAUNCH_POST,
  task('scene-t2', 'Review two pull requests', { parentId: 'scene-o1', completed: true }),
  task('scene-t3', 'Read for 30 minutes'),
];
const OBJECTIVE = {
  ...task('scene-o1', 'Ship the new website'),
  type: 'objective',
  date: daysFromToday(10),
};

function dueCard(id: string, term: string, definition: string) {
  return {
    id,
    term,
    definition,
    tags: ['study-skills'],
    createdAt: new Date(CLOCK.getTime() - 3 * DAY_MS).toISOString(),
    schedule: { dueDate: dayKey(CLOCK), interval: 0, easeFactor: 2.5, repetitions: 0, lapses: 0 },
  };
}

const CARDS = [
  dueCard(
    'scene-c1',
    'Active recall',
    'Testing yourself to pull information from memory, which strengthens it far more than rereading.'
  ),
];

const REMINDERS = [
  { id: 'scene-r1', text: 'Drink water', dueDate: at(10, 15), completed: false, notified: true },
  { id: 'scene-r2', text: 'Call the bank', dueDate: at(15), completed: false, notified: false },
];

function mail(id: string, sender: string, subject: string, minutesAgo: number) {
  const receivedAt = CLOCK.getTime() - minutesAgo * MINUTE_MS;
  return {
    id: `${id}:${receivedAt}`,
    sender,
    subject,
    receivedAt,
    url: `https://resend.com/inboxes/${INBOX}/${id}`,
    to: INBOX,
    threadId: id,
  };
}

const MAIL = [
  mail('th_1', 'Daniel Okoro <daniel@northwind.io>', 'Do you offer annual pricing?', 6),
  mail('th_2', 'Stripe <notifications@stripe.com>', 'You received a payment of $12.00', 14),
  mail('th_3', 'Jonas <jonas@example.com>', 'Bug report: export fails on Safari', 47),
];
const ARRIVING_MAIL = mail(
  'th_0',
  'Priya Natarajan <priya@acme.io>',
  'Re: Can we try it with our team?',
  0
);

function inboxWatch(recent: typeof MAIL) {
  return {
    status: 'watching',
    links: Object.fromEntries(recent.map((m) => [m.id, m.url])),
    newestAt: recent[0]?.receivedAt ?? CLOCK.getTime(),
    baselineAt: CLOCK.getTime() - 60 * MINUTE_MS,
    recent,
  };
}

const QUIET_HOME = { 'settings.quoteDisplayMode': 'hidden' };
const CALENDAR = {
  calendar: { connected: true, events: sampleEvents(CLOCK), lastSync: CLOCK.toISOString() },
  'settings.newTabShowCalendar': true,
};
const SIGNED_IN = { syncSession: 'demo', 'cuewise.sync.status': 'active' };

const button = (page: Page, label: string) =>
  page.locator(`button[aria-label^="${label}"], button[title^="${label}"]`).first();

/** Moves the pointer onto `target` and clicks it. */
async function press(clip: Clip, target: Locator, seconds = 0.9) {
  await target.waitFor();
  await clip.to({ point: await clip.centerOf(target), seconds });
  await clip.hold(0.15);
  await clip.click();
}

/** Hides the app's own top bar, which the site's navigation would sit on top of. */
async function hideTopBar(page: Page) {
  await page.evaluate(() => {
    const labels = ['Back to home', 'Start Pomodoro Timer', 'Add a quick link'];
    for (const label of labels) {
      const named = `[aria-label="${label}"], [title="${label}"]`;
      for (let bar of document.querySelectorAll<HTMLElement>(named)) {
        while (bar.parentElement && bar.parentElement.getBoundingClientRect().height < 90) {
          bar = bar.parentElement;
        }
        bar.style.visibility = 'hidden';
      }
    }
  });
}

async function typeText(clip: Clip, page: Page, text: string) {
  for (const letter of text) {
    await page.keyboard.type(letter);
    await clip.hold(0.07);
  }
}

async function startTimer(page: Page) {
  await button(page, 'Start timer').click();
}

const SCENES: Record<SceneName, SceneSpec> = {
  'pomodoro/start': {
    route: '#pomodoro',
    phoneLeft: 180,
    act: async ({ page, clip }) => {
      await clip.hold(0.9);
      await press(clip, button(page, 'Start timer'));
      await clip.hold(4.6);
    },
  },
  'pomodoro/rhythm': {
    route: '#pomodoro',
    phoneLeft: 180,
    act: async ({ page, clip }) => {
      await clip.hold(0.7);
      await press(clip, button(page, 'Focus duration'));
      await clip.hold(1.2);
      await press(clip, page.getByText('Deep work', { exact: true }).first());
      await clip.hold(1.8);
      await page.keyboard.press('Escape');
      await clip.hold(1.8);
    },
  },
  'pomodoro/sound': {
    route: '#pomodoro',
    phoneLeft: 0,
    ready: async (page) => {
      await startTimer(page);
      await button(page, 'Open sounds panel').click();
      await page.getByRole('button', { name: 'Sounds', exact: true }).click();
    },
    act: async ({ page, clip }) => {
      await clip.hold(0.6);
      await press(clip, page.getByRole('button', { name: /^Rain/ }));
      await clip.hold(2.4);
      await press(clip, page.getByRole('button', { name: /^Forest/ }));
      await clip.hold(2.2);
    },
  },
  'pomodoro/popout': {
    route: '#pomodoro',
    phoneLeft: 180,
    inset: true,
    ready: startTimer,
    act: async ({ page, clip }) => {
      await clip.hold(0.9);
      await press(clip, button(page, 'Pop out'), 1.2);
      await clip.hold(0.6);
    },
  },
  'pomodoro/break': {
    route: '#pomodoro',
    seed: { conceptCards: CARDS },
    phoneLeft: 560,
    ready: async (page) => {
      await startTimer(page);
      await page.clock.fastForward(25 * MINUTE_MS);
      await page.getByRole('button', { name: /^Reveal answer/ }).waitFor();
    },
    act: async ({ page, clip, pose }) => {
      await clip.hold(1.2);
      await press(clip, page.getByRole('button', { name: /^Reveal answer/ }));
      await clip.hold(2.4);
      pose();
      await press(clip, page.getByRole('button', { name: /^Good/ }));
      await clip.hold(1.8);
    },
  },
  'to-do-list/add': {
    seed: { ...QUIET_HOME, goals: [TASKS[1], TASKS[2]] },
    phoneLeft: 492,
    act: async ({ page, clip }) => {
      await clip.hold(0.8);
      await press(clip, page.getByPlaceholder('Add a task'));
      await clip.hold(0.3);
      await typeText(clip, page, 'Call the landlord');
      await clip.hold(0.4);
      await page.keyboard.press('Enter');
      await clip.hold(1.4);
      await press(
        clip,
        page.getByRole('button', { name: 'Mark as complete', exact: true }).first()
      );
      await clip.hold(1.8);
    },
  },
  'to-do-list/steps': {
    seed: { ...QUIET_HOME, goals: TASKS },
    phoneLeft: 492,
    act: async ({ page, clip }) => {
      await clip.hold(0.8);
      await press(clip, page.getByRole('button', { name: 'Show subtasks' }));
      await clip.hold(1.2);
      await press(clip, page.getByRole('button', { name: /First draft/ }));
      await clip.hold(2.2);
    },
  },
  'to-do-list/goal': {
    route: '#goals',
    seed: { goals: [OBJECTIVE, ...TASKS] },
    phoneLeft: 80,
    act: async ({ page, clip }) => {
      await clip.hold(0.8);
      await press(clip, page.getByRole('button', { name: /^Goals\s*\(/ }));
      await clip.hold(1.0);
      await clip.to({
        point: await clip.centerOf(page.getByText('Ship the new website').first()),
        seconds: 0.9,
      });
      await clip.hold(2.4);
    },
  },
  'spaced-repetition/recall': {
    seed: { conceptCards: CARDS, 'settings.conceptCadence': 'every' },
    phoneLeft: 492,
    act: async ({ page, clip, pose }) => {
      await clip.hold(1.2);
      await press(clip, page.getByRole('button', { name: /^Reveal answer/ }));
      await clip.hold(2.4);
      pose();
      await press(clip, page.getByRole('button', { name: /^Good/ }));
      await clip.hold(1.8);
    },
  },
  'spaced-repetition/packs': {
    route: '#concepts',
    phoneLeft: 250,
    act: async ({ page, clip }) => {
      await clip.hold(0.8);
      await press(clip, page.getByRole('button', { name: 'Starter packs' }));
      await clip.hold(1.4);
      await press(clip, page.getByRole('button', { name: 'Add pack' }).first());
      await clip.hold(2.2);
    },
  },
  'focus-mode/enter': {
    seed: { ...QUIET_HOME, goals: [task('scene-f1', 'Write the launch post')] },
    phoneLeft: 492,
    act: async ({ page, clip }) => {
      await clip.hold(1.4);
      await page.keyboard.press('f');
      await clip.hold(3.6);
    },
  },
  'focus-mode/run': {
    seed: { goals: [task('scene-f1', 'Write the launch post')] },
    phoneLeft: 492,
    ready: async (page) => {
      await page.keyboard.press('f');
      await page.getByRole('dialog', { name: 'Focus mode' }).waitFor();
    },
    act: async ({ page, clip }) => {
      await clip.hold(1.0);
      await press(
        clip,
        page
          .getByRole('dialog', { name: 'Focus mode' })
          .getByRole('button', { name: 'Start timer' })
      );
      await clip.hold(4.4);
    },
  },
  'reminders/due': {
    seed: { ...QUIET_HOME, reminders: REMINDERS },
    phoneLeft: 984,
    act: async ({ page, clip }) => {
      await clip.hold(1.2);
      await press(clip, page.getByRole('button', { name: 'Snooze 15 minutes' }).first());
      await clip.hold(2.4);
    },
  },
  'reminders/list': {
    seed: { ...QUIET_HOME, reminders: REMINDERS },
    phoneLeft: 984,
    act: async ({ page, clip }) => {
      await clip.hold(0.8);
      await press(clip, page.getByRole('button', { name: /reminders?\. Click to expand/ }));
      await clip.hold(3.2);
    },
  },
  'reminders/habits': {
    seed: { ...QUIET_HOME, reminders: [] },
    phoneLeft: 870,
    ready: async (page) => {
      await page.getByRole('button', { name: /reminders?\. Click to expand/ }).click();
    },
    act: async ({ page, clip }) => {
      await clip.hold(0.8);
      await press(clip, page.getByRole('button', { name: 'Add reminder' }));
      await clip.hold(1.4);
      await press(clip, page.getByRole('button', { name: /^Drink Water/ }));
      await clip.hold(2.4);
    },
  },
  'google-calendar/today': {
    seed: { ...QUIET_HOME, ...CALENDAR },
    phoneLeft: 492,
    act: async ({ page, clip }) => {
      await clip.hold(1.0);
      await clip.to({
        point: await clip.centerOf(page.getByText('Call with Sam').first()),
        seconds: 1.2,
      });
      await clip.hold(3.0);
    },
  },
  'google-calendar/timer': {
    route: '#pomodoro',
    seed: { ...CALENDAR, 'settings.pomodoroCompanion': 'calendar' },
    phoneLeft: 180,
    act: async ({ page, clip }) => {
      await clip.hold(0.9);
      await press(clip, button(page, 'Start timer'));
      await clip.hold(1.2);
      await clip.to({
        point: await clip.centerOf(page.getByText('Call with Sam').first()),
        seconds: 1.2,
      });
      await clip.hold(2.4);
    },
  },
  'notion/tasks': {
    seed: { ...QUIET_HOME, ...SIGNED_IN, 'settings.goalsSource': 'notion' },
    phoneLeft: 492,
    ready: async (page) => {
      await page.getByText('Review the onboarding flow').waitFor();
    },
    act: async ({ page, clip }) => {
      await clip.hold(1.0);
      await press(
        clip,
        page.getByRole('button', { name: 'Mark as complete: Review the onboarding flow' }),
        1.2
      );
      await clip.hold(1.2);
      await press(clip, page.getByRole('button', { name: /^Show completed/ }));
      await clip.hold(2.2);
    },
  },
  'resend/mail': {
    seed: {
      ...QUIET_HOME,
      ...SIGNED_IN,
      'settings.showInbox': true,
      'settings.inboxPosition': 'right',
      inboxWidgetSeenAt: CLOCK.getTime(),
      'inboxWatch:resend': inboxWatch(MAIL),
    },
    phoneLeft: 540,
    keepBar: true,
    // The sample sign-in isn't real, so the extension's own inbox checks get the sample mail back.
    prepare: async (context) => {
      await context.route('**/v1/integrations/resend/emails*', (route) =>
        route.fulfill({ json: { emails: [ARRIVING_MAIL, ...MAIL] } })
      );
    },
    ready: async (page) => {
      await page.getByRole('button', { name: /^Inbox/ }).waitFor();
    },
    act: async ({ page, worker, clip }) => {
      await clip.hold(1.0);
      await worker.evaluate((entries) => chrome.storage.local.set(entries), {
        'inboxWatch:resend': inboxWatch([ARRIVING_MAIL, ...MAIL]),
      });
      await clip.hold(0.9);
      await press(clip, page.getByRole('button', { name: /^Inbox/ }), 1.2);
      await clip.hold(3.0);
    },
  },
};

/** The timer's floating window, shot once a second while the scene's clip holds. */
async function recordInset({ context, clip }: Take, opened: Set<Page>, dir: string) {
  // A persistent context starts with a blank page of its own, so "not the new tab" isn't enough.
  const floating = context.pages().find((other) => !opened.has(other));
  if (floating === undefined) {
    throw new Error('The timer did not pop out');
  }
  await floating.setViewportSize(PIP);
  for (let second = 0; second < PIP_SECONDS; second++) {
    writeFileSync(path.join(dir, `p${second}.png`), await floating.screenshot({ type: 'png' }));
    await clip.hold(1);
  }
  const video = path.join(dir, 'inset.mp4');
  const scale = `scale=${PIP.width * 2}:${PIP.height * 2}:flags=lanczos,fps=10`;
  execFileSync('ffmpeg', [
    ...['-y', '-loglevel', 'error', '-framerate', '1', '-i', path.join(dir, 'p%d.png')],
    ...['-vf', scale, '-c:v', 'libx264', '-crf', '20', '-pix_fmt', 'yuv420p'],
    ...['-movflags', '+faststart', '-an', video],
  ]);
  const poster = path.join(dir, 'inset.webp');
  await sharp(path.join(dir, 'p0.png')).webp({ quality: 90 }).toFile(poster);
  return { video, poster };
}

async function record(
  name: SceneName,
  extensionDir: string,
  photos: string | undefined,
  save: (name: string, file: string, type: string) => string
): Promise<Published> {
  const scene = SCENES[name];
  const background = await photoUrl(SCENE_PHOTOS[name]);
  resetNotionItems();
  const { context, page, worker } = await launchExtension(
    extensionDir,
    {
      dailyBackground: {
        url: background,
        category: 'nature',
        date: dayKey(CLOCK),
      },
      conceptCards: [],
      'settings.conceptCadence': 'off',
      'settings.showWeather': false,
      'settings.enableNotifications': false,
      ...scene.seed,
    },
    scene.route,
    async (context) => {
      // Focus mode picks a photo of its own, so every photo request gets the scene's.
      await context.route('https://images.unsplash.com/**', (route) => {
        if (photos !== undefined) {
          return route.fulfill({ path: path.join(photos, `${SCENE_PHOTOS[name]}.jpg`) });
        }
        return background.startsWith('data:')
          ? route.fulfill({ path: KLUANE })
          : route.continue({ url: background });
      });
      await scene.prepare?.(context);
    }
  );
  const dir = mkdtempSync(path.join(tmpdir(), 'cuewise-scene-'));
  try {
    await page.waitForTimeout(SETTLE_MS);
    if (!scene.keepBar) {
      await hideTopBar(page);
    }
    await scene.ready?.(page);
    await page.waitForTimeout(600);
    const clip = await startClip(page, {
      from: { x: scene.phoneLeft + PHONE_STRIP * 0.7, y: 600 },
      frame: { x: 0, y: 0, ...VIEW },
    });
    try {
      let posed: number | undefined;
      const take = {
        page,
        context,
        worker,
        clip,
        pose: () => {
          posed = clip.files.length - 1;
        },
      };
      const opened = new Set(context.pages());
      await scene.act(take);
      const inset = scene.inset ? await recordInset(take, opened, dir) : undefined;
      const strip = `crop=${PHONE_STRIP * 2}:${VIEW.height * 2}:${scene.phoneLeft * 2}:0`;
      const wide = path.join(dir, 'wide.mp4');
      const phone = path.join(dir, 'phone.mp4');
      encodeClip(clip.files, 'scale=1920:1080:flags=lanczos', wide);
      encodeClip(clip.files, `${strip},scale=608:1080:flags=lanczos`, phone);
      const still = readFileSync(clip.files.at(posed ?? -1) ?? '');
      const poster = path.join(dir, 'poster.webp');
      const phonePoster = path.join(dir, 'phone-poster.webp');
      await sharp(still).resize(1920).webp({ quality: 80 }).toFile(poster);
      await sharp(still)
        .extract({
          left: scene.phoneLeft * 2,
          top: 0,
          width: PHONE_STRIP * 2,
          height: VIEW.height * 2,
        })
        .resize(608)
        .webp({ quality: 80 })
        .toFile(phonePoster);
      return {
        wide: save(name, wide, 'video/mp4'),
        phone: save(`${name}-phone`, phone, 'video/mp4'),
        poster: save(name, poster, 'image/webp'),
        phonePoster: save(`${name}-phone`, phonePoster, 'image/webp'),
        ...(inset && {
          inset: {
            src: save(`${name}-window`, inset.video, 'video/mp4'),
            poster: save(`${name}-window`, inset.poster, 'image/webp'),
          },
        }),
      };
    } finally {
      clip.cleanup();
    }
  } finally {
    await context.close();
    rmSync(dir, { recursive: true, force: true });
  }
}

async function main() {
  const { values, positionals } = parseArgs({
    options: { out: { type: 'string' }, photos: { type: 'string' } },
    allowPositionals: true,
  });
  const all = Object.keys(SCENES) as SceneName[];
  const isScene = (name: string): name is SceneName => Object.hasOwn(SCENES, name);
  const unknown = positionals.filter((name) => !isScene(name));
  if (unknown.length > 0) {
    throw new Error(`Unknown scene ${unknown.join(', ')}; expected ${all.join(', ')}`);
  }
  const names = positionals.length > 0 ? positionals.filter(isScene) : all;
  const out = values.out;
  const manifestFile = out === undefined ? MANIFEST : path.join(out, 'scene-clips.json');
  const save = (name: string, file: string, type: string) => {
    if (out === undefined) {
      return uploadAsset(
        path.posix.join('website/scenes', path.posix.dirname(name)),
        path.posix.basename(name),
        file,
        type
      );
    }
    const target = path.join(out, `${name}${path.extname(file)}`);
    mkdirSync(path.dirname(target), { recursive: true });
    writeFileSync(target, readFileSync(file));
    return `/${path.posix.join('scene-clips', `${name}${path.extname(file)}`)}`;
  };
  const readManifest = (): Record<string, Published> => {
    try {
      return JSON.parse(readFileSync(manifestFile, 'utf8'));
    } catch {
      return {};
    }
  };

  const api = await startApi();
  const { port } = api.address() as AddressInfo;
  const extensionDir = mkdtempSync(path.join(tmpdir(), 'cuewise-scenes-'));
  try {
    buildExtension(extensionDir, {
      VITE_SYNC_API_BASE_URL: `http://127.0.0.1:${port}`,
      VITE_NOTION_CLIENT_ID: 'demo',
      VITE_GOOGLE_OAUTH_CLIENT_ID: 'demo.apps.googleusercontent.com',
    });
    for (const name of names) {
      const published = await record(name, extensionDir, values.photos, save);
      // Written after each scene, so a failed run keeps the scenes it finished.
      const manifest = { ...readManifest(), [name]: published };
      const sorted = Object.fromEntries(
        Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b))
      );
      writeFileSync(manifestFile, `${JSON.stringify(sorted, null, 2)}\n`);
      console.log(`${name} -> ${published.wide}`);
    }
  } finally {
    api.close();
    rmSync(extensionDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
