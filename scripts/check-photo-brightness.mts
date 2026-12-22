#!/usr/bin/env -S node
/**
 * Photo brightness
 *
 * Fails when a catalog photo is too bright for the white text Glass draws straight on it: Today's
 * Focus across the middle, and the quote along the bottom.
 *
 * Usage:
 *   pnpm photos:check                  photos this branch adds to the catalog
 *   pnpm photos:check photo-123-abc    the given photos, before adding them
 *   pnpm photos:check --all            the whole catalog
 */

import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { CURATED_PHOTOS } from '../packages/app/src/utils/unsplash-catalog.ts';

interface Area {
  left: number;
  top: number;
  width: number;
  height: number;
}

interface Reading {
  id: string;
  focus: number;
  quote: number;
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CATALOG = 'packages/app/src/utils/unsplash-catalog.ts';

/** Average relative luminance, 0 to 1. Flags all 39 photos #600 dropped by eye and 4 of the 209 it kept. */
const MAX_LUMINANCE = 0.45;
const WIDTH = 640;
const HEIGHT = 400;
const FOCUS_AREA: Area = { left: 120, top: 120, width: 400, height: 160 };
const QUOTE_AREA: Area = { left: 120, top: 320, width: 400, height: 80 };
const PARALLEL_DOWNLOADS = 8;

function git(args: string[]): string {
  const result = spawnSync('git', args, {
    cwd: root,
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });
  if (result.status !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${result.stderr.trim()}`);
  }
  return result.stdout.trim();
}

function catalogIds(): string[] {
  return Object.values(CURATED_PHOTOS)
    .flat()
    .map((photo) => photo.id);
}

function addedIds(): string[] {
  const base = git(['merge-base', 'HEAD', 'origin/main']);
  const before = git(['show', `${base}:${CATALOG}`]);
  return catalogIds().filter((id) => !before.includes(`'${id}'`));
}

function linear(channel: number): number {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

function averageLuminance(pixels: Buffer, area: Area): number {
  let total = 0;
  for (let y = area.top; y < area.top + area.height; y += 1) {
    for (let x = area.left; x < area.left + area.width; x += 1) {
      const at = (y * WIDTH + x) * 3;
      total +=
        0.2126 * linear(pixels[at]) +
        0.7152 * linear(pixels[at + 1]) +
        0.0722 * linear(pixels[at + 2]);
    }
  }
  return total / (area.width * area.height);
}

async function read(id: string): Promise<Reading> {
  const url = `https://images.unsplash.com/${id}?w=${WIDTH}&h=${HEIGHT}&fit=crop&q=80`;
  const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
  if (!response.ok) {
    throw new Error(`${id}: Unsplash answered ${response.status}`);
  }
  const pixels = await sharp(Buffer.from(await response.arrayBuffer()))
    .resize(WIDTH, HEIGHT, { fit: 'cover' })
    .toColourspace('srgb')
    .removeAlpha()
    .raw()
    .toBuffer();
  return {
    id,
    focus: averageLuminance(pixels, FOCUS_AREA),
    quote: averageLuminance(pixels, QUOTE_AREA),
  };
}

async function readAll(ids: string[]): Promise<Reading[]> {
  const readings: Reading[] = [];
  for (let start = 0; start < ids.length; start += PARALLEL_DOWNLOADS) {
    readings.push(...(await Promise.all(ids.slice(start, start + PARALLEL_DOWNLOADS).map(read))));
  }
  return readings;
}

function percent(value: number): string {
  return `${(value * 100).toFixed(1)}%`.padStart(6);
}

const args = process.argv.slice(2);
let ids = args;
if (args.includes('--all')) {
  ids = catalogIds();
} else if (args.length === 0) {
  ids = addedIds();
}

if (ids.length === 0) {
  console.log('No photos added to the catalog.');
  process.exit(0);
}

const readings = await readAll(ids);
const tooBright = readings.filter((r) => Math.max(r.focus, r.quote) > MAX_LUMINANCE);
for (const reading of readings) {
  const mark = tooBright.includes(reading) ? '✗' : '✓';
  console.log(
    `${mark} focus ${percent(reading.focus)}  quote ${percent(reading.quote)}  ${reading.id}`
  );
}
if (tooBright.length > 0) {
  console.error(
    `\n${tooBright.length} of ${readings.length} photos are over ${percent(MAX_LUMINANCE).trim()} bright where text sits. Pick darker ones.`
  );
  process.exit(1);
}
console.log(`\n${readings.length} photos are dark enough for text.`);
