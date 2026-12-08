import type { FocusImageCategory } from '@cuewise/shared';
import { isDrawnArtUrl, randomDrawnArtUrl } from './drawn-art';
import { HOSTED_ART, hostedArtUrl, isHostedArtUrl, isHostedCategory } from './hosted-art';
import { CURATED_PHOTOS } from './unsplash-catalog';

/**
 * Focus mode backgrounds: curated images.unsplash.com photos, or our own art on
 * assets.cuewise.app for hosted themes (see hosted-art.ts).
 * Note: source.unsplash.com was deprecated in 2024.
 */

// Track last used index per category to avoid immediate repeats
const lastUsedIndex: Partial<Record<FocusImageCategory, number>> = {};

/** `params` are imgix transforms (w, h, fit, q, auto). */
export function unsplashImageUrl(photoId: string, params: string): string {
  return `https://images.unsplash.com/${photoId}?${params}`;
}

// Unsplash asks attribution links to carry these referral params.
const REFERRAL_PARAMS = 'utm_source=cuewise&utm_medium=referral';
const UNSPLASH_URL = `https://unsplash.com?${REFERRAL_PARAMS}`;

export interface PhotoCreditEntry {
  photographer: string;
  username: string;
  location: string | null;
}

export interface PhotoCredit {
  /** Null when we don't know who shot it — never guess, an invented name is worse than none. */
  photographer: string | null;
  photographerUrl: string | null;
  /** The place the photo was taken; null when its Unsplash page carries no location tag. */
  location: string | null;
  sourceUrl: string;
}

// Derived from the catalog, so a credit can never point at a photo we don't ship.
const CREDIT_INDEX: Record<string, PhotoCreditEntry> = {};
for (const photos of Object.values(CURATED_PHOTOS)) {
  for (const photo of photos) {
    if (photo.photographer !== null && photo.username !== null) {
      CREDIT_INDEX[photo.id] = {
        photographer: photo.photographer,
        username: photo.username,
        location: photo.location,
      };
    }
  }
}

/** Whether this image came from Unsplash — false for a user's own picture, which we must not credit. */
export function isUnsplashUrl(url: string): boolean {
  return url.startsWith('https://images.unsplash.com/');
}

/** Whether this is one of our own background images, Unsplash or hosted, rather than the user's. */
export function isCuratedUrl(url: string): boolean {
  return isUnsplashUrl(url) || isHostedArtUrl(url) || isDrawnArtUrl(url);
}

/** Extracts the `photo-…` CDN id from an Unsplash image URL; null if it isn't one. */
function extractPhotoId(url: string): string | null {
  return /\/(photo-[^/?]+)/.exec(url)?.[1] ?? null;
}

/**
 * Attribution for a background image. Always credits Unsplash; names the photographer
 * only when the catalog actually knows them.
 * @param credits - Override registry, for tests.
 */
export function getPhotoCredit(
  url: string,
  credits: Record<string, PhotoCreditEntry> = CREDIT_INDEX
): PhotoCredit {
  const photoId = extractPhotoId(url);
  const entry = photoId === null ? undefined : credits[photoId];
  if (entry === undefined) {
    return { photographer: null, photographerUrl: null, location: null, sourceUrl: UNSPLASH_URL };
  }
  return {
    photographer: entry.photographer,
    photographerUrl: `https://unsplash.com/@${entry.username}?${REFERRAL_PARAMS}`,
    location: entry.location,
    sourceUrl: UNSPLASH_URL,
  };
}

// A few fixed widths keep the CDN cache warm across screens of slightly different sizes.
const BACKGROUND_WIDTHS = [1920, 2560, 3200, 3840] as const;

// navigator.connection is Chromium-only, so TypeScript's DOM types leave it out.
function prefersSavingData(): boolean {
  const connection: unknown =
    globalThis.navigator === undefined
      ? undefined
      : Reflect.get(globalThis.navigator, 'connection');
  return (
    typeof connection === 'object' &&
    connection !== null &&
    'saveData' in connection &&
    connection.saveData === true
  );
}

/** The smallest stocked width that covers this screen in device pixels; 1920 under Data Saver. */
export function backgroundWidth(
  screenWidth = globalThis.screen?.width ?? 0,
  pixelRatio = globalThis.devicePixelRatio ?? 1,
  saveData = prefersSavingData()
): number {
  if (saveData) {
    return BACKGROUND_WIDTHS[0];
  }
  const needed = screenWidth * pixelRatio;
  return BACKGROUND_WIDTHS.find((width) => width >= needed) ?? BACKGROUND_WIDTHS.at(-1) ?? 1920;
}

/**
 * Get a random image URL from our curated collection.
 * Uses random selection but avoids immediate repeats.
 * @param category - The image category
 * @param index - Optional index for specific image (default: random)
 * @returns Unsplash CDN or assets.cuewise.app image URL
 */
export function getRandomImageUrl(category: FocusImageCategory, index?: number): string {
  if (category === 'drawn') {
    return randomDrawnArtUrl();
  }
  // No cache-buster: the image behind a URL never changes, and a fresh URL misses the CDN edge.
  const images = isHostedCategory(category)
    ? HOSTED_ART[category].map((slug) => hostedArtUrl(category, slug))
    : CURATED_PHOTOS[category].map((photo) =>
        unsplashImageUrl(photo.id, `w=${backgroundWidth()}&auto=format&q=80`)
      );
  let selectedIndex: number;

  if (index !== undefined) {
    selectedIndex = index % images.length;
  } else {
    // Random selection that avoids immediate repeats
    const lastIndex = lastUsedIndex[category] ?? -1;
    const availableIndices = images
      .map((_, i) => i)
      .filter((i) => i !== lastIndex || images.length === 1);
    selectedIndex = availableIndices[Math.floor(Math.random() * availableIndices.length)];
    lastUsedIndex[category] = selectedIndex;
  }

  return images[selectedIndex];
}

/** Masks a custom background for logging — it is a data URL of the user's own picture. */
export function describeBackgroundSource(url: string): string {
  if (isDrawnArtUrl(url)) {
    return 'drawn-art';
  }
  return isCuratedUrl(url) ? url : 'custom-background';
}

export class ImageLoadTimeoutError extends Error {
  constructor() {
    super('Image load timeout');
    this.name = 'ImageLoadTimeoutError';
  }
}

/** A timeout rejects but leaves the request running, so a slow image still lands in the cache. */
export function preloadImage(url: string, timeout = 10000): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const timeoutId = setTimeout(() => {
      reject(new ImageLoadTimeoutError());
    }, timeout);

    img.onload = () => {
      clearTimeout(timeoutId);
      resolve(url);
    };

    img.onerror = () => {
      clearTimeout(timeoutId);
      reject(new Error('Failed to load image'));
    };

    img.src = url;
  });
}

// Shorter than the page's own wait because two callers show a spinner for the duration; long
// enough to outlast a slow link, since a second download beside a slow one would only slow both.
const FRESH_PICK_TIMEOUT_MS = 30_000;
const MAX_PICKS = 3;

/** Load an image from our curated collection, moving on to another only when one is dead. */
export async function loadImageWithFallback(category: FocusImageCategory): Promise<string> {
  const tried: string[] = [];
  let lastError: unknown;

  for (let attempt = 0; attempt < MAX_PICKS; attempt++) {
    const imageUrl = getRandomImageUrl(category);
    tried.push(imageUrl);
    try {
      return await preloadImage(imageUrl, FRESH_PICK_TIMEOUT_MS);
    } catch (error) {
      if (error instanceof ImageLoadTimeoutError) {
        throw new Error(
          `Abandoned a ${category} pick still loading after ${FRESH_PICK_TIMEOUT_MS}ms: ${imageUrl}`,
          { cause: error }
        );
      }
      lastError = error;
    }
  }
  throw new Error(`Every ${category} pick failed to load: ${tried.join(', ')}`, {
    cause: lastError,
  });
}
