import { describe, expect, it } from 'vitest';
import { formatElapsedTime } from './time-format';

describe('formatElapsedTime', () => {
  it.each([
    [0, '00:00'],
    [3599, '59:59'],
    [3600, '1:00:00'],
    [3725, '1:02:05'],
    [14400, '4:00:00'],
  ])('shows %i seconds as %s', (seconds, shown) => {
    expect(formatElapsedTime(seconds)).toBe(shown);
  });
});
