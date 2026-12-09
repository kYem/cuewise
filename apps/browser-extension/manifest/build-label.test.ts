import { describe, expect, it } from 'vitest';
import { buildLabel } from './build-label';

describe('buildLabel', () => {
  it('names the commit, a dirty marker and the build time', () => {
    expect(buildLabel(new Date(2026, 11, 9, 20, 31))).toMatch(/^[0-9a-f]{7}\*? · 9 Dec 20:31$/);
  });
});
