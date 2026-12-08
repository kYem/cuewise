import { describe, expect, it } from 'vitest';
import {
  drawnArtFitsPage,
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

  it('keeps a saved scene that matches the theme and time of day', () => {
    document.documentElement.setAttribute('data-theme', 'rose');

    expect(drawnArtFitsPage(drawnArtUrl('rose', 'dusk', 1))).toBe(true);

    document.documentElement.removeAttribute('data-theme');
  });

  it('drops a saved dusk scene once the page turns dark', () => {
    document.documentElement.setAttribute('data-theme', 'glass');
    document.documentElement.classList.add('dark');

    expect(drawnArtFitsPage(drawnArtUrl('forest', 'dusk', 1))).toBe(false);

    document.documentElement.classList.remove('dark');
    document.documentElement.removeAttribute('data-theme');
  });

  it('drops a saved scene tinted for another colour theme', () => {
    document.documentElement.setAttribute('data-theme', 'purple');

    expect(drawnArtFitsPage(drawnArtUrl('forest', 'dusk', 1))).toBe(false);

    document.documentElement.removeAttribute('data-theme');
  });

  it('is served by the Drawn category as one of our own backgrounds', () => {
    const url = getRandomImageUrl('drawn');

    expect(isCuratedUrl(url)).toBe(true);
    expect(describeBackgroundSource(url)).toBe('drawn-art');
  });
});
