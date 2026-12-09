import { execFileSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const WEBSITE_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITE_BUILD_ENV = 'CUEWISE_E2E_SITE_DIR';

/** Builds into `outDir`, never `dist`, so a test run leaves a normal build alone. */
export function buildSite(outDir: string): void {
  execFileSync('pnpm', ['--filter', '@cuewise/website', 'build', '--outDir', outDir], {
    cwd: WEBSITE_ROOT,
    stdio: 'inherit',
  });
}

/** The build global-setup made once for every spec. */
export function siteBuildDir(): string {
  const dir = process.env[SITE_BUILD_ENV];
  if (!dir) {
    throw new Error(`${SITE_BUILD_ENV} is unset: run the specs through playwright.config.ts`);
  }
  return dir;
}

export function setSiteBuildDir(dir: string): void {
  process.env[SITE_BUILD_ENV] = dir;
}
