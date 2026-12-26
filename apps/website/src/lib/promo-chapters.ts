import type { IconName } from './home-content';

/** Length of the walkthrough film in public/promo/promo.js. */
export const PROMO_SECONDS = 39;

export type PromoChapterKey =
  | 'newTab'
  | 'today'
  | 'quotes'
  | 'focus'
  | 'backgrounds'
  | 'recall'
  | 'reminders';

export interface PromoChapter {
  key: PromoChapterKey;
  label: string;
  icon: IconName;
  at: number;
  /** A legible frame for paused and reduced-motion playback. */
  still: number;
  caption: string;
  followUp?: { at: number; caption: string };
}

export const PROMO_CHAPTERS: readonly PromoChapter[] = [
  {
    key: 'newTab',
    label: 'New tab',
    icon: 'max',
    at: 0,
    still: 4,
    caption: 'Open a new tab and see what’s still on your list.',
  },
  {
    key: 'today',
    label: 'Today',
    icon: 'target',
    at: 5,
    still: 6.5,
    caption: 'Bring yesterday’s unfinished tasks into today.',
  },
  {
    key: 'quotes',
    label: 'Quotes',
    icon: 'quote',
    at: 9.1,
    still: 15.1,
    caption: 'Save the words that keep you going.',
  },
  {
    key: 'focus',
    label: 'Focus',
    icon: 'timer',
    at: 16,
    still: 16.5,
    caption: 'Start a 25-minute timer for one task.',
  },
  {
    key: 'backgrounds',
    label: 'Backgrounds',
    icon: 'image',
    at: 17.95,
    still: 20,
    caption: 'Change the view while your timer runs.',
    followUp: { at: 21.9, caption: 'Check off the proposal right from Focus mode.' },
  },
  {
    key: 'recall',
    label: 'Break recall',
    icon: 'brain',
    at: 26.6,
    still: 29.5,
    caption: 'Review a flashcard on your break, or just rest.',
  },
  {
    key: 'reminders',
    label: 'Reminders',
    icon: 'bell',
    at: 31.6,
    still: 33.2,
    caption: 'Snooze a reminder or mark it done.',
    followUp: { at: 35.5, caption: '' },
  },
];
