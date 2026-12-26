import type { ShotName } from './shot-image';

export type PlaceKey = 'mountains' | 'forest' | 'ocean';

export interface Place {
  key: PlaceKey;
  label: string;
  /** The app's ambient sound for this place, and what its button calls it. */
  sound: 'rain' | 'forest' | 'ocean';
  soundLabel: string;
}

export const PLACES: readonly Place[] = [
  { key: 'mountains', label: 'Mountains', sound: 'rain', soundLabel: 'Rain' },
  { key: 'forest', label: 'Forest', sound: 'forest', soundLabel: 'Wind' },
  { key: 'ocean', label: 'Ocean', sound: 'ocean', soundLabel: 'Waves' },
];

export interface Scene {
  shot: ShotName;
  phoneShot: ShotName;
  alt: string;
  credit: { by: string; href: string };
  title: string;
  text: string;
  link: { href: string; label: string };
}

export const SCENES: readonly Scene[] = [
  {
    shot: 'students/desk',
    phoneShot: 'students/desk-phone',
    alt: "A Cuewise new tab over a forest: a history essay due Friday, split into three steps, above today's classes",
    credit: { by: 'Sebastian Unrau', href: 'https://unsplash.com/@sebastian_unrau' },
    title: 'Sit down to one small step.',
    text: "Split the essay into pieces you could start now. In Google Chrome, today's classes from Google Calendar sit right below.",
    link: { href: '/features/to-do-list/', label: 'How tasks work' },
  },
  {
    shot: 'students/break',
    phoneShot: 'students/break-phone',
    alt: 'A Cuewise break by the ocean: a five-minute timer beside an answered flashcard on active recall',
    credit: { by: 'Shifaaz Shamoon', href: 'https://unsplash.com/@sotti' },
    title: 'Get up knowing one more thing.',
    text: 'Breaks bring back a flashcard or two, or you can just rest. Make a card from anything you read: select it, right-click, save.',
    link: { href: '/features/spaced-repetition/', label: 'How flashcards work' },
  },
];

export const STUDENTS = {
  path: '/for-students/',
  title: 'Study dashboard for students on your new tab — Cuewise',
  summary:
    "A free browser extension that turns your new tab into a quiet place to study, with today's tasks, a timer, ambient sound and flashcards.",
  headline: "A quiet place to study. It's your new tab.",
  lede: 'Cuewise is a free browser extension that replaces your new tab page with your next small step, a timer and the sound of rain.',
  timerAlt: 'Cuewise focus mode: 25:00 on the timer, focusing on "Write the first paragraph"',
  statement:
    'You open new tabs all day anyway, so there is no study app to remember. Every one of them brings you back here.',
  closing: 'Pull up a chair.',
  faqs: [
    {
      q: 'Is it free for students?',
      a: "It's free for everyone, with every feature included and no student plan to apply for. Tasks, the timer, flashcards and Google Calendar all work without a Cuewise account.",
    },
    {
      q: 'Can I choose the view and the sound?',
      a: 'Yes. Pick nature, forest, ocean or mountain photos, a drawn scene, or a picture of your own. The sounds are rain, ocean, forest, cafe, white noise and brown noise.',
    },
    {
      q: 'Can I import my Anki decks?',
      a: 'No. Cuewise has ten starter packs and the cards you write or save yourself. For large decks, Anki is the better tool.',
    },
    {
      q: 'Will it show my whole timetable?',
      a: "It shows today's events from your primary Google Calendar, not a week view or shared calendars. The calendar needs Google Chrome.",
    },
    {
      q: 'Does it block distracting sites?',
      a: 'No. Focus mode clears your new tab down to one goal and the timer, but other sites stay open to you.',
    },
    {
      q: 'Does it work on my phone or tablet?',
      a: 'No. Cuewise runs in Chrome, Edge and Brave on a computer, and is in English only for now.',
    },
  ],
} as const;
