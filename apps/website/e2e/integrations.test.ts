import { describe, expect, it } from 'vitest';
import { INTEGRATIONS } from '../src/lib/integrations';

describe('integrations', () => {
  it('has unique kebab-case slugs', () => {
    const slugs = INTEGRATIONS.map((integration) => integration.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const slug of slugs) {
      expect(slug).toMatch(/^[a-z0-9-]+$/);
    }
  });

  it('fills every field each page renders', () => {
    for (const integration of INTEGRATIONS) {
      expect(integration.name, integration.slug).not.toBe('');
      expect(integration.title.length, integration.slug).toBeLessThanOrEqual(60);
      expect(integration.summary, integration.slug).not.toBe('');
      expect(integration.intro, integration.slug).not.toBe('');
      expect(integration.privacy, integration.slug).not.toBe('');
      expect(integration.steps.length, integration.slug).toBeGreaterThan(0);
      expect(integration.faqs.length, integration.slug).toBeGreaterThanOrEqual(2);
    }
  });
});
