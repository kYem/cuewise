import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { SITE } from '../src/lib/site';
import { siteBuildDir } from './site-build';

test('no page links to the store without saying which page it came from', () => {
  const dir = siteBuildDir();
  const untagged = readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('.html') && !file.startsWith('demo'))
    .filter((file) =>
      readFileSync(path.join(dir, file), 'utf8').includes(`href="${SITE.storeUrl}"`)
    );

  expect(untagged).toEqual([]);
});
