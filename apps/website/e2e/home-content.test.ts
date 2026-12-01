import { describe, expect, it } from 'vitest';
import { DEMO_STEPS } from '../public/scripts/demo-remote.js';
import { ALSO_INSIDE, CAPTURE, DOCK_STEPS } from '../src/lib/home-content';

describe('home content', () => {
  it('has one dock step per demo step, in the same order', () => {
    expect(DOCK_STEPS.map((step) => step.key)).toEqual([...DEMO_STEPS]);
  });

  it('describes both capture screenshots', () => {
    expect(CAPTURE.captureAlt).not.toBe('');
    expect(CAPTURE.recallAlt).not.toBe('');
  });

  it('keeps the terms the old homepage already used', () => {
    const copy = JSON.stringify([DOCK_STEPS, CAPTURE, ALSO_INSIDE]).toLowerCase();
    for (const term of ['starter packs', 'favorite', 'trends', 'soundscapes', 'command palette']) {
      expect(copy).toContain(term);
    }
  });
});
