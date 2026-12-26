const IN_A_DAY = new Date(Date.now() + 24 * 60 * 60_000).toISOString();

/** What a used install has in storage, by storage key. */
export const USED_INSTALL = {
  reminders: [
    {
      id: 'backup-reminder',
      text: 'Backup probe',
      dueDate: IN_A_DAY,
      completed: false,
      notified: false,
    },
  ],
  quickLinks: [{ id: 'backup-link', title: 'Example', url: 'https://example.com/' }],
  collections: [
    { id: 'backup-collection', name: 'Mornings', createdAt: '2026-12-01T00:00:00.000Z' },
  ],
  conceptCards: [
    {
      id: 'backup-concept',
      term: 'Entropy',
      definition: 'A measure of disorder',
      createdAt: '2026-12-01T00:00:00.000Z',
      schedule: { dueDate: '2099-01-01', interval: 0, easeFactor: 2.5, repetitions: 0, lapses: 0 },
    },
  ],
  'settings.colorTheme': 'forest',
};
