import { describe, expect, it } from 'vitest';
import { INBOX_SOUND_OPTIONS, SOUND_OPTIONS } from './sound-controls';

describe('sound options', () => {
  it('offers Arrival for new mail', () => {
    expect(INBOX_SOUND_OPTIONS).toContainEqual({ value: 'arrival', label: 'Arrival' });
  });

  it('keeps Arrival out of the Pomodoro sounds', () => {
    expect(SOUND_OPTIONS.map((option) => option.value)).not.toContain('arrival');
  });
});
