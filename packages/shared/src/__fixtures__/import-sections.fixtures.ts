import type { ConceptCard, Quote, Reminder } from '../types';

export const REMINDER: Reminder = {
  id: 'reminder-1',
  text: 'Stretch',
  dueDate: '2026-12-26T09:00:00.000Z',
  completed: false,
  notified: false,
};

export const CONCEPT_CARD: ConceptCard = {
  id: 'concept-1',
  term: 'Entropy',
  definition: 'A measure of disorder',
  createdAt: '2026-06-01T00:00:00.000Z',
  schedule: { dueDate: '2026-06-16', interval: 0, easeFactor: 2.5, repetitions: 0, lapses: 0 },
};

export const QUOTE: Quote = {
  id: 'quote-1',
  text: 'Begin anywhere.',
  author: 'John Cage',
  category: 'creativity',
  isCustom: true,
  isFavorite: false,
  isHidden: false,
  viewCount: 0,
};
