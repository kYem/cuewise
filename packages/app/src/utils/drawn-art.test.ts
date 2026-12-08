import { describe, expect, it } from 'vitest';
import {
  drawnArtUrl,
  drawnSceneSvg,
  getDrawnArtTitle,
  isDrawnArtUrl,
  randomDrawnArtUrl,
} from './drawn-art';
import { describeBackgroundSource, getRandomImageUrl, isCuratedUrl } from './unsplash';

describe('drawn art', () => {
  it('draws the same scene for the same seed', () => {
    expect(drawnSceneSvg('forest', 'dusk', 42)).toBe(drawnSceneSvg('forest', 'dusk', 42));
  });

  it('draws a different scene for another seed', () => {
    expect(drawnSceneSvg('forest', 'dusk', 42)).not.toBe(drawnSceneSvg('forest', 'dusk', 43));
  });

  it('fits in an unquoted CSS url()', () => {
    expect(drawnArtUrl('purple', 'night', 1)).not.toMatch(/[()'"\s]/);
  });

  it('captions a scene by its theme and time of day', () => {
    expect(getDrawnArtTitle(drawnArtUrl('rose', 'dusk', 1))).toBe('Rose evening');
    expect(getDrawnArtTitle(drawnArtUrl('purple', 'night', 1))).toBe('Starlit ridges');
  });

  it('does not take a user-uploaded SVG for drawn art', () => {
    const upload = `data:image/svg+xml,${encodeURIComponent('<svg><title>Mine</title></svg>')}`;

    expect(isDrawnArtUrl(upload)).toBe(false);
    expect(getDrawnArtTitle(upload)).toBeNull();
  });

  it('tints a scene to the colour theme and dark mode the page shows', () => {
    document.documentElement.setAttribute('data-theme', 'forest');
    document.documentElement.classList.add('dark');

    expect(getDrawnArtTitle(randomDrawnArtUrl())).toBe('Northern lights');

    document.documentElement.classList.remove('dark');
    document.documentElement.removeAttribute('data-theme');
  });

  it('gives Glass any palette, since it has no colour of its own', () => {
    document.documentElement.setAttribute('data-theme', 'glass');

    expect(getDrawnArtTitle(randomDrawnArtUrl(() => 0.3))).toBe('Pine valley');

    document.documentElement.removeAttribute('data-theme');
  });

  it('is served by the Drawn category as one of our own backgrounds', () => {
    const url = getRandomImageUrl('drawn');

    expect(isCuratedUrl(url)).toBe(true);
    expect(describeBackgroundSource(url)).toBe('drawn-art');
  });
});
