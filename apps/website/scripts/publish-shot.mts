#!/usr/bin/env -S node
/**
 * Uploads a screenshot to the assets bucket under a content-hashed name and records its URL and
 * size in src/lib/shots.json, so pages load it from the CDN instead of the repo.
 *
 * Usage (from apps/website):
 *   pnpm shot:publish <name> <file.webp>
 */

import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { uploadAsset } from './lib/assets.mts';

const MANIFEST = path.join(path.dirname(fileURLToPath(import.meta.url)), '../src/lib/shots.json');

const [name, file] = process.argv.slice(2);
if (!name || !file) {
  console.error('Usage: pnpm shot:publish <name> <file.webp>');
  process.exit(1);
}

const { width, height } = await sharp(file).metadata();
const src = uploadAsset('website/shots', name, file, 'image/webp');
const manifest: Record<string, unknown> = JSON.parse(readFileSync(MANIFEST, 'utf8'));
manifest[name] = { src, width, height };
writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
console.log(`${name} -> ${src}`);
