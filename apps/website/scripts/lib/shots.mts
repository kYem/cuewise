import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { uploadAsset } from './assets.mts';

const MANIFEST = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../src/lib/shots.json'
);

/** Uploads a WebP screenshot to the assets bucket and records its URL and size in shots.json. */
export async function publishShot(name: string, file: string): Promise<string> {
  const { width, height } = await sharp(file).metadata();
  const src = uploadAsset('website/shots', name, file, 'image/webp');
  const manifest: Record<string, unknown> = JSON.parse(readFileSync(MANIFEST, 'utf8'));
  manifest[name] = { src, width, height };
  writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
  return src;
}
