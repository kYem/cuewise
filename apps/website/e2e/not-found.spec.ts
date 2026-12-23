import { existsSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { siteBuildDir } from './site-build';

// Cloudflare Pages answers an unknown address with the homepage and a 200 unless this file exists.
test('the build has a page for unknown addresses', () => {
  expect(existsSync(path.join(siteBuildDir(), '404.html'))).toBe(true);
});
