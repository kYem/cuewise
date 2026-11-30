import { describe, expect, it } from 'vitest';
import { HOSTED_ART, hostedArtUrl } from './hosted-art';
import { getRandomImageUrl } from './unsplash';
import { CURATED_PHOTOS } from './unsplash-catalog';
import { chooseGoalContrast, getWallpaperProfile } from './wallpaper-contrast';

describe('goal wallpaper contrast', () => {
  it('covers every selectable catalog image', () => {
    const catalog = { ...CURATED_PHOTOS, ...HOSTED_ART };
    for (const category of Object.keys(catalog) as (keyof typeof catalog)[]) {
      for (const index of catalog[category].keys()) {
        const profile = getWallpaperProfile(getRandomImageUrl(category, index));
        expect(profile?.cells).toMatch(/^[0-3]{144}$/);
      }
    }
  });

  it('accounts for the centered cover crop on a narrow viewport', () => {
    const profile = getWallpaperProfile(hostedArtUrl('anime', 'neon-transit'));
    expect.assert(profile);
    expect(chooseGoalContrast(profile, new DOMRect(5, 415, 150, 40), 1600, 900)).toBe('plain');
    expect(chooseGoalContrast(profile, new DOMRect(5, 415, 150, 40), 400, 900)).not.toBe('plain');
  });

  it('strengthens the glyph shadow over bright clouds and mixed water reflections', () => {
    const clouds = getWallpaperProfile(hostedArtUrl('anime', 'above-the-cloudline'));
    const water = getWallpaperProfile(hostedArtUrl('anime', 'moonlit-tidal-flats'));
    expect.assert(clouds);
    expect.assert(water);
    const center = new DOMRect(650, 415, 260, 55);
    expect(chooseGoalContrast(clouds, center, 1600, 900)).toBe('strong');
    expect(chooseGoalContrast(water, center, 1600, 900)).toBe('strong');
  });
});
