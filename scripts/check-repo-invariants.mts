#!/usr/bin/env -S node
/**
 * Repo invariants Biome cannot express. Runs as part of `pnpm lint`.
 *
 * Usage:
 *   node scripts/check-repo-invariants.mts
 */

import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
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

function sourceFiles(dir: string, extension: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === 'dist') {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...sourceFiles(full, extension));
    } else if (entry.name.endsWith(extension)) {
      out.push(full);
    }
  }
  return out;
}

function checkNoJsxComments(): void {
  for (const dir of workspaceDirs()) {
    const src = path.join(root, dir, 'src');
    let files: string[];
    try {
      files = sourceFiles(src, '.tsx');
    } catch {
      continue;
    }
    for (const file of files) {
      readFileSync(file, 'utf8')
        .split('\n')
        .forEach((line, index) => {
          if (line.includes('{/*')) {
            fail(
              `${path.relative(root, file)}:${index + 1}: no comments inside JSX; name the value the markup reads instead.`
            );
          }
        });
    }
  }
}

const RULE_CASES: { rule: string; file: string; bad: string; good: string }[] = [
  {
    rule: 'no-catch-in-tests',
    file: 'packages/shared/src/__lint-probe__.test.ts',
    bad: 'export async function f(g: () => Promise<void>) {\n  try {\n    await g();\n  } catch (e) {\n    void e;\n  }\n}\n',
    good: 'export async function f(g: () => Promise<void>, h: () => void) {\n  try {\n    await g();\n  } finally {\n    h();\n  }\n}\n',
  },
  {
    rule: 'ledger-writes-through-update',
    file: 'packages/sync-engine/src/__lint-probe__.ts',
    bad: 'export async function f(s: { save(m: object): Promise<void> }) {\n  await s.save({});\n}\n',
    good: 'export async function f(s: { update(m: () => object): Promise<void> }) {\n  await s.update(() => ({}));\n}\n',
  },
  {
    rule: 'no-cross-package-relative-imports',
    file: 'apps/api/src/__lint-probe__.ts',
    bad: "import { logger } from '../../../packages/shared/src/logger';\nexport const l = logger;\n",
    good: "import { logger } from '@cuewise/shared';\nexport const l = logger;\n",
  },
];

/** A GritQL arm that matches nothing lints clean and enforces nothing, so each rule is exercised. */
function checkLintRulesFire(): void {
  const biome = path.join(root, 'node_modules/.bin/biome');
  for (const { rule, file, bad, good } of RULE_CASES) {
    const message = readFileSync(path.join(root, '.biome', `${rule}.grit`), 'utf8').match(
      /message="([^"]{20})/
    )?.[1];
    if (message === undefined) {
      fail(`.biome/${rule}.grit: could not read its diagnostic message.`);
      continue;
    }
    const target = path.join(root, file);
    for (const [label, source, expected] of [
      ['bad', bad, true],
      ['good', good, false],
    ] as const) {
      writeFileSync(target, source);
      try {
        const { stderr, stdout } = spawnSync(biome, ['lint', '--vcs-use-ignore-file=false', file], {
          cwd: root,
          encoding: 'utf8',
        });
        const fired = `${stdout}${stderr}`.includes(message);
        if (fired !== expected) {
          fail(`.biome/${rule}.grit ${expected ? 'missed' : 'flagged'} its ${label} example.`);
        }
      } finally {
        rmSync(target, { force: true });
      }
    }
  }
}

checkWorkspaceDependencies();
checkCryptoHasNoRuntimeDependencies();
checkDevFakeAuthNeverConfigured();
checkMigrationNumbering();
checkFrozenFiles();
checkNoJsxComments();
checkLintRulesFire();

if (failures.length > 0) {
  for (const message of failures) {
    console.error(`✗ ${message}`);
  }
  process.exit(1);
}
console.log('Repo invariants hold.');
