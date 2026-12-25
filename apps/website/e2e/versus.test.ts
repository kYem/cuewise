import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PROMO_SECONDS } from '../src/lib/promo-chapters';
import { VERSUS } from '../src/lib/versus';
import { strongerSide } from '../src/lib/versus/rows';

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

describe('comparison pages', () => {
  it('has unique kebab-case slugs', () => {
    const slugs = VERSUS.map((vs) => vs.slug);

    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) {
      expect(slug).toMatch(/^[a-z0-9-]+$/);
    }
  });

  it('names the competitor in every line that compares the two', () => {
    for (const vs of VERSUS) {
      for (const [part, beat] of Object.entries(vs.beats)) {
        if (beat.side !== 'both') {
          expect(beat.them, `${vs.slug}: ${part}`).toContain(vs.name);
        }
      }
    }
  });

  it('promises a film as long as the one that plays', () => {
    const player = readFileSync(new URL('../public/promo/promo.js', import.meta.url), 'utf8');

    expect(player).toContain(`const duration = ${PROMO_SECONDS};`);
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
