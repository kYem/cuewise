import { getImage } from 'astro:assets';
import shots from './shots.json';

export type ShotName = keyof typeof shots;

/** A screenshot from the assets bucket, resized at build time and served with the site. */
export function shotImage(name: ShotName, width: number) {
  const shot = shots[name];
  const height = Math.round((width * shot.height) / shot.width);
  return getImage({ src: shot.src, width, height, format: 'webp' });
}
