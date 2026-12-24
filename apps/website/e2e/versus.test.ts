import { describe, expect, it } from 'vitest';
import shots from '../src/lib/shots.json';
import { VERSUS } from '../src/lib/versus';
import { freeScore, strongerSide } from '../src/lib/versus/rows';

const CROP_RATIO = 3 / 4;

describe('strongerSide', () => {
  it('follows a row that names its winner', () => {
    const row = { aspect: 'Browsers', them: 'Four', us: 'Three', winner: 'them' as const };

    expect(strongerSide(row)).toBe('them');
  });

  it('picks the only side that includes the feature in full', () => {
    const row = {
      aspect: 'Timer',
      them: 'On Plus',
      us: 'Yes',
      themHas: 'paid' as const,
      usHas: 'included' as const,
    };

    expect(strongerSide(row)).toBe('us');
  });

  it('names no side when neither includes the feature in full', () => {
    const row = {
      aspect: 'Task apps',
      them: 'On Plus',
      us: 'Notion only',
      themHas: 'paid' as const,
      usHas: 'limited' as const,
    };

    expect(strongerSide(row)).toBeUndefined();
  });
});

describe('freeScore', () => {
  it('counts only rows that track availability', () => {
    const rows = [
      { aspect: 'Timer', them: '', us: '', themHas: 'paid' as const, usHas: 'included' as const },
      {
        aspect: 'Calendar',
        them: '',
        us: '',
        themHas: 'included' as const,
        usHas: 'limited' as const,
      },
      { aspect: 'Price', them: '', us: '' },
    ];

    expect(freeScore(rows)).toEqual({ total: 2, them: 1, us: 1 });
  });
});

describe('comparison pages', () => {
  it('has unique kebab-case slugs', () => {
    const slugs = VERSUS.map((vs) => vs.slug);

    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) {
      expect(slug).toMatch(/^[a-z0-9-]+$/);
    }
  });

  it('keeps every crop inside its screenshot', () => {
    for (const vs of VERSUS) {
      for (const gain of vs.gains) {
        const shot = shots[gain.shot];
        const { x, y, width } = gain.crop;

        expect(x + width, `${vs.slug}: ${gain.title}`).toBeLessThanOrEqual(shot.width);
        expect(y + width * CROP_RATIO, `${vs.slug}: ${gain.title}`).toBeLessThanOrEqual(
          shot.height
        );
      }
    }
  });

  it('links only to comparison pages that exist', () => {
    const paths = new Set(VERSUS.map((vs) => `/cuewise-vs-${vs.slug}/`));

    for (const vs of VERSUS) {
      for (const { href } of vs.stay.links.filter((link) => link.href.startsWith('/cuewise-vs-'))) {
        expect(paths.has(href), `${vs.slug}: ${href}`).toBe(true);
      }
    }
  });
});
