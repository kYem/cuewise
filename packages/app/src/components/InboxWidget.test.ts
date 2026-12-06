import { describe, expect, it } from 'vitest';
import { age, shortAddress } from './InboxWidget';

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
});
