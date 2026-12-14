import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const BUCKET = 'cuewise-assets';
const ASSETS_ORIGIN = 'https://assets.cuewise.app';
const ACCOUNT_ID = '7bac9e203d10c5fa35794eb8d583609d';

/** Uploads `file` to the assets bucket as `<folder>/<name>-<hash><ext>`, returning its URL. */
export function uploadAsset(
  folder: string,
  name: string,
  file: string,
  contentType: string
): string {
  const hash = createHash('sha256').update(readFileSync(file)).digest('hex').slice(0, 10);
  const key = `${folder}/${name}-${hash}${path.extname(file)}`;
  execFileSync(
    'wrangler',
    [
      'r2',
      'object',
      'put',
      `${BUCKET}/${key}`,
      '--file',
      file,
      '--content-type',
      contentType,
      '--cache-control',
      'public, max-age=31536000, immutable',
      '--remote',
    ],
    { stdio: 'inherit', env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: ACCOUNT_ID } }
  );
  return `${ASSETS_ORIGIN}/${key}`;
}
