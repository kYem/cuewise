#!/usr/bin/env -S node
/**
 * Uploads a screenshot to the assets bucket under a content-hashed name and records its URL and
 * size in src/lib/shots.json, so pages load it from the CDN instead of the repo.
 *
 * Usage (from apps/website):
 *   pnpm shot:publish <name> <file.webp>
 */

import { publishShot } from './lib/shots.mts';

const [name, file] = process.argv.slice(2);
if (!name || !file) {
  console.error('Usage: pnpm shot:publish <name> <file.webp>');
  process.exit(1);
}

console.log(`${name} -> ${await publishShot(name, file)}`);
