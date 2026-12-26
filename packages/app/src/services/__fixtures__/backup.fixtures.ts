import type { ExportData, HabitDay, QuickLink, QuoteCollection } from '@cuewise/shared';

export const EMPTY_BACKUP: ExportData = {
  version: '1.0.0',
  formatVersion: 1,
  exportDate: '2026-12-01T00:00:00.000Z',
  insights: null,
  analytics: null,
  goals: [],
  quotes: [],
  pomodoroSessions: [],
  collections: [],
  reminders: [],
  habitHistory: [],
  conceptCards: [],
  quickLinks: [],
  settings: {},
};

export const COLLECTION: QuoteCollection = {
  id: 'collection-1',
  name: 'Mornings',
  createdAt: '2026-12-01T00:00:00.000Z',
};

export const HABIT_DAY: HabitDay = {
  id: 'habit-1:2026-12-01',
  reminderId: 'habit-1',
  date: '2026-12-01',
  count: 2,
};

export function quickLinks(count: number, prefix = 'link'): QuickLink[] {
  return Array.from({ length: count }, (_, i) => ({
    id: `${prefix}-${i}`,
    title: `${prefix} ${i}`,
    url: `https://${prefix}-${i}.example.com/`,
  }));
}
