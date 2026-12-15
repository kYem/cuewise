import path from 'node:path';
import sharp from 'sharp';

export async function blurPreview(asset: string): Promise<string> {
  const preview = await sharp(path.resolve('src/assets', asset))
    .resize(32)
    .webp({ quality: 40 })
    .toBuffer();
  return `url(data:image/webp;base64,${preview.toString('base64')})`;
}
