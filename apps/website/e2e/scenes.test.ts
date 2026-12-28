import { describe, expect, it } from 'vitest';
import { FEATURES } from '../src/lib/features';
import { INTEGRATIONS } from '../src/lib/integrations';

const PAGES = [...FEATURES, ...INTEGRATIONS];

describe('scene pages', () => {
  it('says what every clip shows, for visitors who cannot see it', () => {
    for (const page of PAGES) {
      for (const scene of [page.opening, ...page.scenes]) {
        expect(scene.shows, scene.clip).not.toBe('');
      }
    }
  });

  it("opens every page on one of that page's own clips", () => {
    for (const page of PAGES) {
      expect(page.opening.clip.split('/')[0], page.slug).toBe(page.slug);
    }
  });
});
