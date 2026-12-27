import { describe, expect, it } from 'vitest';
import { CONCEPT_CARD, QUOTE, REMINDER } from './__fixtures__/import-sections.fixtures';
import { parseImportData } from './import-validation';

function parse(sections: Record<string, unknown>) {
  return parseImportData(
    JSON.stringify({ formatVersion: 1, goals: [], quotes: [], pomodoroSessions: [], ...sections })
  );
}

describe('backup sections', () => {
  it('reads an export made before these sections existed without a warning', () => {
    const result = parse({});

    expect(result.isValid).toBe(true);
    expect(result.warnings).toEqual([]);
    expect(result.data?.reminders).toEqual([]);
  });

  it('skips a section that is not a list and keeps the rest', () => {
    const result = parse({ conceptCards: 'garbage', reminders: [REMINDER] });

    expect(result.data?.conceptCards).toEqual([]);
    expect(result.data?.reminders).toHaveLength(1);
  });

  it('skips a reminder whose date cannot be read', () => {
    const result = parse({ reminders: [{ ...REMINDER, dueDate: 'soon' }] });

    expect(result.data?.reminders).toEqual([]);
    expect(result.warnings).toHaveLength(1);
  });

  it('skips a quick link that is not a web address', () => {
    const result = parse({ quickLinks: [{ id: 'l1', title: 'x', url: 'javascript:alert(1)' }] });

    expect(result.data?.quickLinks).toEqual([]);
  });

  it('drops a concept source that is not a web address but keeps the card', () => {
    const card = { ...CONCEPT_CARD, sourceUrl: 'javascript:alert(1)' };

    const result = parse({ conceptCards: [card] });

    expect(result.data?.conceptCards).toHaveLength(1);
    expect(result.data?.conceptCards[0].sourceUrl).toBeUndefined();
  });

  it('keeps the page a quote was captured from', () => {
    const quote = { ...QUOTE, sourceUrl: 'https://example.com/post' };

    expect(parse({ quotes: [quote] }).data?.quotes[0].sourceUrl).toBe('https://example.com/post');
  });
});

describe('backup settings', () => {
  it('keeps the usable values around one it cannot use', () => {
    const result = parse({ settings: { theme: 'dark', colorTheme: 'plaid', fromTheFuture: 1 } });

    expect(result.data?.settings).toEqual({ theme: 'dark' });
    expect(result.warnings).toEqual(['2 settings were not recognised and were skipped']);
  });

  it('ignores settings that belong to one device', () => {
    const result = parse({ settings: { syncEnabled: true } });

    expect(result.data?.settings).toEqual({});
  });
});
