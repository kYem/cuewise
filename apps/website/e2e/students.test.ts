import { describe, expect, it } from 'vitest';
import shots from '../src/lib/shots.json';
import { SCENES, STUDENTS } from '../src/lib/students';

describe('students page', () => {
  it('keeps its title within 60 characters for search results', () => {
    expect(STUDENTS.title.length).toBeLessThanOrEqual(60);
  });

  it('keeps its summary within 160 characters for search results', () => {
    expect(STUDENTS.summary.length).toBeLessThanOrEqual(160);
  });

  it('gives every scene a phone crop as tall as the wide screenshot', () => {
    for (const scene of SCENES) {
      expect(shots[scene.phoneShot].height, scene.phoneShot).toBe(shots[scene.shot].height);
    }
  });
});
