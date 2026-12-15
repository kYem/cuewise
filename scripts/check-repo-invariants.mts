#!/usr/bin/env -S node
/**
 * Repo invariants Biome cannot express. Runs as part of `pnpm lint`.
 *
 * Usage:
 *   node scripts/check-repo-invariants.mts
 */

import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const failures: string[] = [];

function fail(message: string): void {
  failures.push(message);
}

function workspaceDirs(): string[] {
  return ['apps', 'packages'].flatMap((group) =>
    readdirSync(path.join(root, group), { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join(group, entry.name))
  );
}

function readManifest(dir: string): Record<string, Record<string, string> | undefined> | null {
  try {
    return JSON.parse(readFileSync(path.join(root, dir, 'package.json'), 'utf8'));
  } catch {
    return null;
  }
}

function checkWorkspaceDependencies(): void {
  for (const dir of workspaceDirs()) {
    const manifest = readManifest(dir);
    if (manifest === null) {
      continue;
    }
    for (const field of ['dependencies', 'devDependencies', 'peerDependencies']) {
      for (const [name, spec] of Object.entries(manifest[field] ?? {})) {
        if (name.startsWith('@cuewise/') && spec !== 'workspace:*') {
          fail(`${dir}/package.json: ${name} must be "workspace:*", not "${spec}".`);
        }
      }
    }
  }
}

function checkCryptoHasNoRuntimeDependencies(): void {
  const manifest = readManifest('packages/crypto');
  const runtime = Object.keys(manifest?.dependencies ?? {});
  if (runtime.length > 0) {
    fail(
      `@cuewise/crypto must stay dependency-free (WebCrypto only); found ${runtime.join(', ')}.`
    );
  }
}

function checkDevFakeAuthNeverConfigured(): void {
  const config = readFileSync(path.join(root, 'apps/api/wrangler.jsonc'), 'utf8');
  if (/"DEV_FAKE_AUTH"\s*:/.test(config)) {
    fail(
      'apps/api/wrangler.jsonc sets DEV_FAKE_AUTH: it bypasses auth. Keep it in .dev.vars only.'
    );
  }
}

function checkMigrationNumbering(): void {
  const files = readdirSync(path.join(root, 'apps/api/migrations')).filter((f) =>
    f.endsWith('.sql')
  );
  files.sort().forEach((file, index) => {
    const expected = String(index + 1).padStart(4, '0');
    if (!file.startsWith(`${expected}_`)) {
      fail(`apps/api/migrations/${file}: expected the next migration to be numbered ${expected}.`);
    }
  });
}

function git(args: string[]): string | null {
  const result = spawnSync('git', args, { cwd: root, encoding: 'utf8' });
  return result.status === 0 ? result.stdout.trim() : null;
}

function comparisonBase(): string | null {
  const head = git(['rev-parse', 'HEAD']);
  for (const ref of ['origin/main', 'main']) {
    const base = git(['merge-base', 'HEAD', ref]);
    if (base !== null && base !== head) {
      return base;
    }
  }
  return git(['rev-parse', '--verify', '--quiet', 'HEAD^']);
}

/** Applied migrations and golden crypto vectors are history: a change is a new file, never an edit. */
function checkFrozenFiles(): void {
  const base = comparisonBase();
  if (base === null) {
    console.warn('check-repo-invariants: no git base to compare against; skipped frozen files.');
    return;
  }
  const frozen = ['apps/api/migrations', 'packages/crypto/src/__fixtures__'];
  const changed = git(['diff', '--name-only', '--diff-filter=MDR', base, '--', ...frozen]);
  for (const file of (changed ?? '').split('\n').filter(Boolean)) {
    fail(`${file} is frozen: add a new migration or a new format version instead of editing it.`);
  }
}

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...sourceFiles(full));
    } else if (/\.tsx?$/.test(entry.name)) {
      out.push(full);
    }
  }
  return out;
}

const LINE_RULES: { applies: (file: string) => boolean; pattern: RegExp; message: string }[] = [
  {
    applies: (file) => file.endsWith('.tsx'),
    pattern: /\{\/\*/,
    message: 'no comments inside JSX; name the value the markup reads instead.',
  },
  {
    applies: (file) => /\.test\.tsx?$/.test(file),
    pattern: /\}\s*catch\b/,
    message:
      'no catch in tests; assert with `.rejects.toThrow()` or `toThrow()` (try/finally is fine).',
  },
  {
    applies: (file) =>
      file.startsWith('packages/sync-engine/src/') &&
      !/(\.test\.ts|\/metadata-store\.ts)$/.test(file) &&
      !file.includes('/__fixtures__/'),
    pattern: /\.save\(/,
    message:
      'change the sync ledger through SyncMetadataStore.update with a delta, never load → save.',
  },
  {
    applies: () => true,
    pattern: /from '(\.\.\/){2,}.*(packages|apps)\/[a-z-]+\/src/,
    message: 'import another workspace through its @cuewise/* name, not a relative path.',
  },
  {
    applies: (file) => /^packages\/(app|ui)\/src\/.*\.tsx?$/.test(file),
    pattern: /(?<![\w:/-])(hover:|focus:)?bg-primary-600(?![\w/-])|dark:[\w:-]*-primary-\d/,
    message:
      'fill with bg-primary-fill and text-on-primary-fill (Glass gives the fill its own colour), and skip dark:*-primary-*: the scale already handles dark mode, and a dark: class beats Glass.',
  },
];

/** Plain line scans: GritQL plugins cost Biome several seconds a run for rules this simple. */
function checkSourceLines(): void {
  for (const dir of workspaceDirs()) {
    let files: string[];
    try {
      files = sourceFiles(path.join(root, dir, 'src'));
    } catch {
      continue;
    }
    for (const full of files) {
      const file = path.relative(root, full);
      const rules = LINE_RULES.filter((rule) => rule.applies(file));
      if (rules.length === 0) {
        continue;
      }
      readFileSync(full, 'utf8')
        .split('\n')
        .forEach((line, index) => {
          for (const rule of rules) {
            if (rule.pattern.test(line)) {
              fail(`${file}:${index + 1}: ${rule.message}`);
            }
          }
        });
    }
  }
}

function checkAnnouncedReleaseIsOnTheWebsite(): void {
  const shared = readFileSync(path.join(root, 'packages/shared/src/whats-new.ts'), 'utf8');
  if (/ANNOUNCED_RELEASE: AnnouncedRelease \| null = null;/.test(shared)) {
    return;
  }
  const announced =
    /ANNOUNCED_RELEASE[^=]*= \{\s*version: '([\d.]+)',\s*headline: (['"].*?['"]),?\s*\}/.exec(
      shared
    );
  if (announced === null) {
    fail(
      'packages/shared/src/whats-new.ts: write ANNOUNCED_RELEASE as null or { version, headline }.'
    );
    return;
  }
  const [, version, headline] = announced;
  const page = readFileSync(path.join(root, 'apps/website/src/pages/whats-new.astro'), 'utf8');
  const entry = page
    .split(/(?=version: ')/)
    .find((text) => text.startsWith(`version: '${version}'`));
  if (entry === undefined || !entry.includes(`headline: ${headline}`) || !/\bdate: '/.test(entry)) {
    fail(
      `ANNOUNCED_RELEASE ${version} needs a dated entry with the same headline in apps/website/src/pages/whats-new.astro.`
    );
  }
}

checkWorkspaceDependencies();
checkCryptoHasNoRuntimeDependencies();
checkDevFakeAuthNeverConfigured();
checkMigrationNumbering();
checkFrozenFiles();
checkSourceLines();
checkAnnouncedReleaseIsOnTheWebsite();

if (failures.length > 0) {
  for (const message of failures) {
    console.error(`✗ ${message}`);
  }
  process.exit(1);
}
console.log('Repo invariants hold.');
