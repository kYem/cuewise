import { describe, expect, it } from 'vitest';
import { FEATURES } from '../src/lib/features';

describe('features', () => {
  it('has unique kebab-case slugs', () => {
    const slugs = FEATURES.map((feature) => feature.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) {
      expect(slug).toMatch(/^[a-z0-9-]+$/);
    }
  });

  it('keeps every title within 60 characters for search results', () => {
    for (const feature of FEATURES) {
      expect(feature.title.length, feature.slug).toBeLessThanOrEqual(60);
    }
  });

  it('pairs every screenshot with alt text', () => {
    for (const feature of FEATURES) {
      expect(Boolean(feature.shot), feature.slug).toBe(Boolean(feature.shotAlt));
    }
  });
});
