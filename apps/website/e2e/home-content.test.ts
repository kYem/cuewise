import { describe, expect, it } from 'vitest';
import { DEMO_STEPS } from '../public/scripts/demo-remote.js';
import { DOCK_STEPS, FEATURES, MAKE_IT_YOURS } from '../src/lib/home-content';

describe('home content', () => {
  it('has one dock step per demo step, in the same order', () => {
    expect(DOCK_STEPS.map((step) => step.key)).toEqual([...DEMO_STEPS]);
  });

  it('gives every feature section a screenshot and at least two rows', () => {
    for (const feature of FEATURES) {
      expect(feature.alt).not.toBe('');
      expect(feature.rows.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('keeps the terms the old homepage already used', () => {
    const copy = JSON.stringify([FEATURES, MAKE_IT_YOURS]).toLowerCase();
    for (const term of ['starter packs', 'favorite', 'trends', 'soundscapes', 'command palette']) {
      expect(copy).toContain(term);
    }
  });
});
