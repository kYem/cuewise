#!/usr/bin/env -S node
/**
 * Shoots the students page's screens from a local build of this checkout: today's list with the
 * day's classes, a flashcard on a break, and focus mode's timer on its own.
 *
 * Usage (from apps/website):
 *   pnpm demo:student-shots            # uploads them and updates src/lib/shots.json
 *   pnpm demo:student-shots <folder>   # writes the WebP files there and uploads nothing
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Page } from '@playwright/test';
import sharp from 'sharp';
import { dayKey } from '../public/scripts/demo-seed.js';
import shots from '../src/lib/shots.json' with { type: 'json' };
import { buildExtension, CLOCK, launchExtension } from './lib/extension.mts';
import { publishShot } from './lib/shots.mts';

const WEBSITE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const MOUNTAINS = path.join(WEBSITE, 'src/assets/photos/kluane-mountains.jpg');
const MINUTE_MS = 60 * 1000;
const SETTLE_MS = 2500;
const TIMER = { width: 640, height: 360 };
const ESSAY = 'History essay';

type Save = (name: string, webp: Buffer) => Promise<void>;

async function bucketPhoto(name: 'students/forest' | 'students/ocean') {
  const { src } = shots[name];
  const response = await fetch(src);
  if (!response.ok) {
    throw new Error(`${src} answered ${response.status}`);
  }
  return Buffer.from(await response.arrayBuffer());
}

async function photoUrl(photo: string | Buffer) {
  const jpeg = await sharp(photo).resize(2400).jpeg({ quality: 80 }).toBuffer();
  return `data:image/jpeg;base64,${jpeg.toString('base64')}`;
}

function daysFromToday(days: number) {
  const day = new Date(CLOCK);
  day.setDate(day.getDate() + days);
  return dayKey(day);
}

function sampleGoals() {
  const goal = (id: string, text: string) => ({
    id,
    text,
    completed: false,
    createdAt: CLOCK.toISOString(),
    date: dayKey(CLOCK),
    type: 'task',
  });
  return [
    {
      ...goal('student-1', ESSAY),
      dueDate: daysFromToday(3),
      subtasks: [
        { id: 'student-1-a', text: 'Find three sources', completed: true },
        { id: 'student-1-b', text: 'Write the first paragraph', completed: false },
        { id: 'student-1-c', text: 'Outline the argument', completed: false },
      ],
    },
  ];
}

function sampleEvents() {
  const event = (id: string, title: string, hour: number, minutes: number, color: string) => {
    const start = new Date(CLOCK);
    start.setHours(hour, 0, 0, 0);
    const end = new Date(start.getTime() + minutes * MINUTE_MS);
    return { id, title, allDay: false, start: start.toISOString(), end: end.toISOString(), color };
  };
  return [
    event('student-e1', 'History lecture', 9, 60, '#33b679'),
    event('student-e2', 'Statistics seminar', 13, 90, '#039be5'),
    event('student-e3', 'Study group', 16, 60, '#f6bf26'),
  ];
}

/** Two cards from the Study Skills starter pack, both due. */
function sampleCards() {
  const card = (id: string, term: string, definition: string) => ({
    id,
    term,
    definition,
    tags: ['study-skills'],
    createdAt: new Date(CLOCK.getTime() - 3 * 24 * 60 * MINUTE_MS).toISOString(),
    schedule: { dueDate: dayKey(CLOCK), interval: 0, easeFactor: 2.5, repetitions: 0, lapses: 0 },
  });
  return [
    card(
      'student-c1',
      'Active recall',
      'Testing yourself to pull information from memory, which strengthens it far more than rereading.'
    ),
    card(
      'student-c2',
      'Interleaving',
      'Mixing different topics or problem types in one session instead of practicing one thing at a time.'
    ),
  ];
}

const seedFor = (photo: string) => ({
  goals: sampleGoals(),
  conceptCards: sampleCards(),
  pomodoroSessions: [],
  dailyBackground: { url: photo, category: 'drawn', date: dayKey(CLOCK) },
  // Drawn backgrounds are made on the device, so the shoot never fetches a photo of its own.
  'settings.focusModeImageCategory': 'drawn',
  'settings.focusModeShowQuote': false,
  'settings.pomodoroMusicEnabled': false,
  'settings.quoteDisplayMode': 'hidden',
  'settings.showWeather': false,
  'settings.enableNotifications': false,
  'settings.whatsNewSeenVersion': '1.32',
});

/** `phone` is the strip of the 1440px screen that a phone gets. */
async function saveScene(
  page: Page,
  name: string,
  phone: { left: number; width: number },
  save: Save
) {
  await page.waitForTimeout(SETTLE_MS);
  const png = await page.screenshot({ type: 'png' });
  await save(`students/${name}`, await sharp(png).webp({ quality: 82 }).toBuffer());
  const { height = 0 } = await sharp(png).metadata();
  const strip = sharp(png).extract({
    left: phone.left * 2,
    top: 0,
    width: phone.width * 2,
    height,
  });
  await save(`students/${name}-phone`, await strip.webp({ quality: 80 }).toBuffer());
}

async function shootDesk(extensionDir: string, save: Save) {
  const { context, page } = await launchExtension(extensionDir, {
    ...seedFor(await photoUrl(await bucketPhoto('students/forest'))),
    calendar: { connected: true, events: sampleEvents(), lastSync: CLOCK.toISOString() },
    'settings.newTabShowCalendar': true,
  });
  await page.getByText(ESSAY).waitFor();
  await page.getByRole('button', { name: 'Show subtasks' }).click();
  await page.mouse.move(5, 5);
  await saveScene(page, 'desk', { left: 460, width: 520 }, save);
  await context.close();
}

async function shootBreak(extensionDir: string, save: Save) {
  const { context, page } = await launchExtension(
    extensionDir,
    seedFor(await photoUrl(await bucketPhoto('students/ocean'))),
    '#pomodoro'
  );
  await page.getByTitle('Start timer').click();
  await page.clock.fastForward(25 * MINUTE_MS);
  await page.getByRole('button', { name: /^Reveal answer/ }).click();
  await page.mouse.move(5, 5);
  await saveScene(page, 'break', { left: 551, width: 700 }, save);
  await context.close();
}

/** Shot with every layer behind it hidden, so the page can put it over any of its photos. */
async function shootTimer(extensionDir: string, save: Save) {
  const goals = [{ ...sampleGoals()[0], text: 'Write the first paragraph', subtasks: undefined }];
  const { context, page } = await launchExtension(
    extensionDir,
    { ...seedFor(await photoUrl(MOUNTAINS)), goals },
    '#pomodoro'
  );
  await page.getByRole('button', { name: 'Enter focus mode' }).click();
  await page.getByRole('dialog', { name: 'Focus mode' }).waitFor();
  await page.addStyleTag({ path: path.join(WEBSITE, 'public/student-frame.css') });
  await page.waitForTimeout(SETTLE_MS);
  const png = await page.screenshot({ type: 'png', omitBackground: true });
  const { width = 0, height = 0 } = await sharp(png).metadata();
  const timer = sharp(png).extract({
    left: width / 2 - TIMER.width,
    top: height / 2 - TIMER.height,
    width: TIMER.width * 2,
    height: TIMER.height * 2,
  });
  await save('students/timer', await timer.webp({ quality: 90 }).toBuffer());
  await context.close();
}

async function main() {
  const outDir = process.argv[2];
  const save: Save = async (name, webp) => {
    if (outDir === undefined) {
      await publishShot(name, webp);
      return;
    }
    const file = path.join(outDir, `${name}.webp`);
    mkdirSync(path.dirname(file), { recursive: true });
    writeFileSync(file, webp);
  };
  const extensionDir = mkdtempSync(path.join(tmpdir(), 'cuewise-student-'));
  try {
    buildExtension(extensionDir, {
      VITE_GOOGLE_OAUTH_CLIENT_ID: 'demo.apps.googleusercontent.com',
    });
    await shootDesk(extensionDir, save);
    await shootBreak(extensionDir, save);
    await shootTimer(extensionDir, save);
  } finally {
    rmSync(extensionDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
