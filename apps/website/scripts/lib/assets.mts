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

export interface BucketFile {
  key: string;
  size: number;
  last_modified: string;
}

/** Every file under `prefix` in the assets bucket. Wrangler can't list objects, so this asks the API. */
export async function listAssets(prefix: string): Promise<BucketFile[]> {
  const login = execFileSync('wrangler', ['auth', 'token', '--json'], { encoding: 'utf8' });
  const { token } = JSON.parse(login.slice(login.indexOf('{'))) as { token?: string };
  if (!token) {
    throw new Error('Wrangler has no login token; run `pnpm exec wrangler login`');
  }
  const files: BucketFile[] = [];
  let cursor: string | undefined;
  do {
    const query = new URLSearchParams({ prefix, per_page: '1000', ...(cursor && { cursor }) });
    const response = await fetch(
      `https://api.cloudflare.com/client/v4/accounts/${ACCOUNT_ID}/r2/buckets/${BUCKET}/objects?${query}`,
      { headers: { Authorization: `Bearer ${token}` } }
    );
    if (!response.ok) {
      throw new Error(`Listing the assets bucket failed with ${response.status}`);
    }
    const page = (await response.json()) as {
      result: BucketFile[];
      result_info?: { cursor?: string; is_truncated?: boolean };
    };
    files.push(...page.result);
    cursor = page.result_info?.is_truncated ? page.result_info.cursor : undefined;
  } while (cursor);
  return files;
}
