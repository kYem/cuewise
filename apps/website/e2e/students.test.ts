import { describe, expect, it } from 'vitest';
import chapters from '../src/lib/student-chapters.json';
import { STUDENTS, STUDY_MOMENTS } from '../src/lib/students';

describe('students page', () => {
  it('keeps its title within 60 characters for search results', () => {
    expect(STUDENTS.title.length).toBeLessThanOrEqual(60);
  });

  it('lists the moments in the order the clip plays them', () => {
    const starts = STUDY_MOMENTS.map((moment) => moment.at);

    expect(starts).toEqual([...starts].sort((a, b) => a - b));
  });

  it('pauses each moment on a frame from that moment', () => {
    for (const [index, moment] of STUDY_MOMENTS.entries()) {
      const end = STUDY_MOMENTS[index + 1]?.at ?? chapters.seconds;

      expect(moment.at + moment.still, moment.key).toBeLessThan(end);
    }
  });
});
