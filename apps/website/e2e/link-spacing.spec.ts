import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { expect, test } from '@playwright/test';
import { siteBuildDir } from './site-build';

const JOINED_LINK = /[a-z,.]<a [^>]*>[^<]*|<\/a>[a-z][^<]{0,20}/g;

test('no link is joined to the word beside it', () => {
  const dir = siteBuildDir();
  const joined = readdirSync(dir, { recursive: true, encoding: 'utf8' })
    .filter((file) => file.endsWith('index.html') && !file.startsWith('demo'))
    .flatMap((file) =>
      [...readFileSync(path.join(dir, file), 'utf8').matchAll(JOINED_LINK)].map(
        ([match]) => `${file}: ${match}`
      )
    );

  expect(joined).toEqual([]);
});
