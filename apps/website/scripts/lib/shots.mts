import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { uploadAsset } from './assets.mts';

const MANIFEST = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  '../../src/lib/shots.json'
);

/** Uploads a WebP screenshot to the assets bucket and records its URL and size in shots.json. */
export async function publishShot(name: string, webp: Buffer): Promise<void> {
  const { width, height } = await sharp(webp).metadata();
  const dir = mkdtempSync(path.join(tmpdir(), 'cuewise-shot-'));
  try {
    const file = path.join(dir, 'shot.webp');
    writeFileSync(file, webp);
    const src = uploadAsset('website/shots', name, file, 'image/webp');
    const manifest: Record<string, unknown> = JSON.parse(readFileSync(MANIFEST, 'utf8'));
    manifest[name] = { src, width, height };
    writeFileSync(MANIFEST, `${JSON.stringify(manifest, null, 2)}\n`);
    console.log(`${name} ${(webp.length / 1024).toFixed(0)} KB -> ${src}`);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
