#!/usr/bin/env -S node
/**
 * Compares the assets bucket's website/ folder with the links in this checkout and every pushed
 * branch: lists files nothing links to, and fails when a linked file is missing. Deletes nothing.
 *
 * Usage (from apps/website):
 *   pnpm assets:check
 */

import { execFileSync } from 'node:child_process';
import { listAssets } from './lib/assets.mts';

const FOLDER = 'website/';
const LINK = 'assets\\.cuewise\\.app/website/[A-Za-z0-9_./-]+';

function git(...args: string[]): string {
  return execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
}

function linkedKeys(refs: string[] = []): string[] {
  const output = git('grep', '-hoE', LINK, ...refs, '--', ':/');
  return output
    .split('\n')
    .filter(Boolean)
    .map((link) => link.slice(link.indexOf(FOLDER)));
}

git('fetch', '--quiet', '--prune', 'origin');
const branches = git('for-each-ref', '--format=%(refname)', 'refs/remotes/origin')
  .split('\n')
  .filter((ref) => ref && !ref.endsWith('/HEAD'));
const here = new Set(linkedKeys());
const linked = new Set([...here, ...linkedKeys(branches)]);

const files = await listAssets(FOLDER);
const unused = files.filter((file) => !linked.has(file.key));
const missing = [...here].filter((key) => !files.some((file) => file.key === key));

console.log(`${files.length} files in ${FOLDER}, ${unused.length} unused`);
for (const { key, size, last_modified } of unused) {
  console.log(`  ${key}  ${(size / 1024).toFixed(0)} KB  uploaded ${last_modified.slice(0, 10)}`);
}
if (missing.length > 0) {
  console.error(`Missing from the bucket:\n  ${missing.join('\n  ')}`);
  process.exitCode = 1;
}
