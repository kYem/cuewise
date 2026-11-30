// Run with pnpm exec tsx apps/website/scripts/wallpaper-contrast.mts from the repo root.
import { writeFile } from 'node:fs/promises';
import sharp from 'sharp';
import { HOSTED_ART, hostedArtUrl } from '../../../packages/app/src/utils/hosted-art';
import { unsplashImageUrl } from '../../../packages/app/src/utils/unsplash';
import { CURATED_PHOTOS } from '../../../packages/app/src/utils/unsplash-catalog';

const urls = new Set([
  ...Object.values(CURATED_PHOTOS)
    .flat()
    .map(({ id }) => unsplashImageUrl(id, 'w=1920&h=1080&fit=crop&auto=format')),
  ...HOSTED_ART.anime.map((slug) => hostedArtUrl('anime', slug)),
]);
const linear = Array.from({ length: 256 }, (_, i) => {
  const s = i / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
});

async function profile(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(60000) });
  if (!response.ok) {
    throw new Error(`${url} ${response.status}`);
  }
  const {
    data,
    info: { width, height },
  } = await sharp(Buffer.from(await response.arrayBuffer()))
    .toColourspace('srgb')
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  // Bin peak brightness by the attenuation needed for white text, then use that bin to choose a glyph shadow.
  const cells = Array<number>(16 * 9).fill(0);
  const tones = [1, 0.76, 0.6].map((factor) => linear.map((_, i) => linear[Math.ceil(i * factor)]));
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const cell = Math.floor((y * 9) / height) * 16 + Math.floor((x * 16) / width);
      const p = (y * width + x) * 3;
      const luminance = (table: number[]) =>
        table[data[p]] * 0.2126 + table[data[p + 1]] * 0.7152 + table[data[p + 2]] * 0.0722;
      let strength = cells[cell];
      while (strength < tones.length && 1.05 / (luminance(tones[strength]) + 0.05) < 4.6) {
        strength++;
      }
      cells[cell] = strength;
    }
  }
  return { width, height, cells: cells.join('') };
}

const profiles: Record<string, Awaited<ReturnType<typeof profile>>> = {};
const pending = [...urls].sort();
for (let start = 0; start < pending.length; start += 6) {
  await Promise.all(
    pending.slice(start, start + 6).map(async (url) => {
      profiles[new URL(url).pathname] = await profile(url);
    })
  );
}
const sorted = Object.fromEntries(Object.entries(profiles).sort(([a], [b]) => a.localeCompare(b)));
await writeFile(
  'packages/app/src/utils/wallpaper-contrast.json',
  `${JSON.stringify(sorted, null, 2)}\n`
);
console.log('Profiled', pending.length, 'wallpapers');
