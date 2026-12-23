import { describe, expect, it } from 'vitest';
import { SITE, storeLink } from '../src/lib/site';

describe('storeLink', () => {
  it('opens the store listing', () => {
    expect(storeLink('/')).toMatch(`${SITE.storeUrl}?`);
  });

  it.each([
    ['/', 'home'],
    ['/momentum-alternatives/', 'momentum-alternatives'],
    ['/features/pomodoro/', 'features-pomodoro'],
  ])('names %s as the campaign %s', (pathname, campaign) => {
    expect(new URL(storeLink(pathname)).searchParams.get('utm_campaign')).toBe(campaign);
  });
});
