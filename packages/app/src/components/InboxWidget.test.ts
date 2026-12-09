import { describe, expect, it } from 'vitest';
import { fakeSource, notice } from '../inbox/__fixtures__/inbox.fixtures';
import type { WatchingInboxEntry } from '../inbox/inbox-widget';
import { age, inboxAddressLabel, shortAddress } from './InboxWidget';

const NOW = new Date(2026, 11, 6, 12, 0).getTime();

describe('inbox widget age', () => {
  it('leaves the year off a date this year', () => {
    expect(age(new Date(2026, 10, 1).getTime(), NOW)).not.toMatch(/2026/);
  });

  it('adds the year to an email from an earlier year', () => {
    expect(age(new Date(2025, 10, 1).getTime(), NOW)).toMatch(/2025/);
  });

  it('reads a time slightly in the future as now', () => {
    expect(age(NOW + 3 * 60_000, NOW)).toBe('now');
  });
});

describe('inbox widget address', () => {
  it('keeps a short address whole', () => {
    expect(shortAddress('hello@example.app')).toBe('hello@example.app');
  });

  it('cuts a long address in the middle so its domain stays', () => {
    expect(
      shortAddress('aleksandra.wisniewska.kowalczyk@northwind-industries-holdings.example.com')
    ).toBe('aleksandra.wis…ldings.example.com');
  });

  function watching(overrides: Partial<WatchingInboxEntry>): WatchingInboxEntry {
    return {
      source: fakeSource([]),
      status: 'watching',
      emails: [],
      checking: false,
      ...overrides,
    };
  }

  it('names the account address when the inbox has no mail', () => {
    expect(inboxAddressLabel(watching({ address: 'kes@example.com' })).label).toBe(
      'kes@example.com'
    );
  });

  it('names the addresses the mail went to over the account address', () => {
    const entry = watching({
      address: 'kes@example.com',
      emails: [notice('e1', { to: 'alias@example.com' })],
    });

    expect(inboxAddressLabel(entry).label).toBe('alias@example.com');
  });
});
