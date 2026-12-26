#!/usr/bin/env -S node
/**
 * Records the students page's clip from a local build of this checkout: one sample study session,
 * from the day's list to a flashcard on the break. Writes its poster and chapter times too.
 *
 * Usage (from apps/website):
 *   pnpm demo:student-clip            # records, uploads and updates the manifests
 *   pnpm demo:student-clip <folder>   # writes the MP4 and poster there and uploads nothing
 */

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { drawnArtUrl } from '../../../packages/app/src/utils/drawn-art.ts';
import { dayKey } from '../public/scripts/demo-seed.js';
import { encodeClip, FPS, publishClip, startClip } from './lib/clip.mts';
import { buildExtension, CLOCK, launchExtension } from './lib/extension.mts';
import { publishShot } from './lib/shots.mts';

const CHAPTERS = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../src/lib/student-chapters.json'
);
// Pinned, because the app draws a different landscape each time.
const BACKGROUND = drawnArtUrl('purple', 'dusk', 7);
const FULL_FRAME = { x: 0, y: 0, width: 1440, height: 810 };
const SCALE = 'scale=1600:900:flags=lanczos';
const MINUTE_MS = 60 * 1000;
const SETTLE_MS = 4000;
const LAB_REPORT = 'Finish the biology lab report';

function sampleGoals() {
  const goal = (id: string, text: string, completed: boolean) => ({
    id,
    text,
    completed,
    createdAt: CLOCK.toISOString(),
    date: dayKey(CLOCK),
    type: 'task',
  });
  return [
    {
      ...goal('student-1', LAB_REPORT, false),
      subtasks: [
        { id: 'student-1-a', text: 'Write up the results', completed: true },
        { id: 'student-1-b', text: 'Draw the growth chart', completed: false },
        { id: 'student-1-c', text: 'Check the references', completed: false },
      ],
    },
    goal('student-2', 'Read chapter 6 for statistics', false),
    goal('student-3', 'Email the study group', true),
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
    event('student-e1', 'Biology lecture', 9, 60, '#33b679'),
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

async function record(extensionDir: string, outDir: string | undefined) {
  const { context, page } = await launchExtension(extensionDir, {
    goals: sampleGoals(),
    conceptCards: sampleCards(),
    calendar: { connected: true, events: sampleEvents(), lastSync: CLOCK.toISOString() },
    dailyBackground: { url: BACKGROUND, category: 'drawn', date: dayKey(CLOCK) },
    'settings.focusModeImageCategory': 'drawn',
    'settings.newTabShowCalendar': true,
    'settings.pomodoroCompanion': 'calendar',
    'settings.pomodoroAmbientSound': 'rain',
    'settings.quoteDisplayMode': 'hidden',
    'settings.showWeather': false,
    'settings.enableNotifications': false,
    'settings.whatsNewSeenVersion': '1.32',
  });
  await page.getByText(LAB_REPORT).waitFor();
  await page.waitForTimeout(SETTLE_MS);
  const from = { x: 1010, y: 600 };
  const clip = await startClip(page, { from, frame: FULL_FRAME });
  const elapsed = () => Number((clip.files.length / FPS).toFixed(2));
  try {
    const plan = elapsed();
    await clip.hold(0.9);
    const expand = await clip.centerOf(page.getByRole('button', { name: 'Show subtasks' }));
    await clip.to({ point: expand, zoom: 1.35, focus: { x: 720, y: 270 }, seconds: 1.2 });
    await clip.click();
    await clip.hold(0.6);
    const subtask = await clip.centerOf(
      page.getByRole('button', { name: /Draw the growth chart/ }).first()
    );
    await clip.to({ point: subtask, seconds: 0.8 });
    await clip.click();
    await clip.to({ point: { x: subtask.x + 230, y: subtask.y + 12 }, seconds: 0.4 });
    await clip.hold(1.1);

    const classes = elapsed();
    const seminar = await clip.centerOf(page.getByText('Statistics seminar'));
    await clip.to({
      point: { x: seminar.x + 110, y: seminar.y + 4 },
      focus: { x: 720, y: seminar.y },
      seconds: 1.1,
    });
    await clip.hold(1.8);
    const pomodoro = await clip.centerOf(page.getByTitle('Start Pomodoro Timer').last());
    await clip.to({ point: pomodoro, zoom: 1, focus: clip.home, seconds: 1.2 });

    const focus = elapsed();
    await clip.click();
    await clip.hold(0.6);
    const start = await clip.centerOf(page.getByTitle('Start timer'));
    await clip.to({ point: start, zoom: 1.2, focus: { x: 720, y: 400 }, seconds: 1.1 });
    await clip.click();
    await clip.to({ point: { x: start.x + 40, y: start.y + 130 }, seconds: 0.6 });
    await clip.hold(2.6);

    const recall = elapsed();
    await page.clock.fastForward(25 * MINUTE_MS);
    await page.getByRole('button', { name: /^Reveal answer/ }).waitFor();
    await clip.hold(1.2);
    const reveal = await clip.centerOf(page.getByRole('button', { name: /^Reveal answer/ }));
    await clip.to({ point: reveal, zoom: 1.08, focus: clip.home, seconds: 1 });
    await clip.click();
    await clip.hold(2);
    const good = await clip.centerOf(page.getByRole('button', { name: /^Good/ }));
    await clip.to({ point: good, seconds: 0.7 });
    await clip.click();
    await clip.to({ point: { x: good.x + 60, y: good.y + 110 }, seconds: 0.6 });
    await clip.hold(1.6);

    const poster = await sharp(clip.files[0]).resize(1600, 900).webp({ quality: 84 }).toBuffer();
    if (outDir === undefined) {
      publishClip(clip.files, [[SCALE, 'student-session']]);
      await publishShot('students/session', poster);
    } else {
      mkdirSync(outDir, { recursive: true });
      encodeClip(clip.files, SCALE, path.join(outDir, 'student-session.mp4'));
      writeFileSync(path.join(outDir, 'session.webp'), poster);
    }
    writeFileSync(
      CHAPTERS,
      `${JSON.stringify({ seconds: elapsed(), plan, classes, focus, recall }, null, 2)}\n`
    );
  } finally {
    clip.cleanup();
    await context.close();
  }
}

async function main() {
  const extensionDir = mkdtempSync(path.join(tmpdir(), 'cuewise-student-'));
  try {
    buildExtension(extensionDir, {
      VITE_GOOGLE_OAUTH_CLIENT_ID: 'demo.apps.googleusercontent.com',
    });
    await record(extensionDir, process.argv[2]);
  } finally {
    rmSync(extensionDir, { recursive: true, force: true });
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
