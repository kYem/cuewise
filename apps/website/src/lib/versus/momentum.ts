import { SITE } from '../site';
import { CHECKED } from './shared';
import type { Versus } from './types';

const rows: Versus['rows'] = [
  {
    aspect: 'Goals &amp; tasks',
    themHas: 'limited',
    them: 'A to-do list; more lists and color labels on Plus',
    usHas: 'included',
    us: "Goals with subtasks, yesterday's unfinished tasks moved to today, full history",
  },
  {
    aspect: 'Pomodoro timer',
    themHas: 'paid',
    them: 'Focus Mode time is limited on Free; Pomodoro and unlimited focus on Plus',
    usHas: 'included',
    us: 'Custom intervals and presets, with due concept cards to review on breaks',
  },
  {
    aspect: 'Stats',
    themHas: 'limited',
    them: 'Focus Stats; connected metrics on Plus',
    usHas: 'included',
    us: 'Weekly focus heatmap, goal and habit streaks',
  },
  {
    aspect: 'Spaced repetition',
    themHas: 'none',
    them: 'No flashcards or review',
    usHas: 'included',
    us: 'Concept cards with active recall and ten starter packs; save any selection with Alt+Shift+C',
  },
  {
    aspect: 'Quotes',
    themHas: 'limited',
    them: 'A daily quote; your own quotes and skipping on Plus',
    usHas: 'included',
    us: '10 categories, favorites, your own quotes, collections',
  },
  {
    aspect: 'Backgrounds',
    themHas: 'limited',
    them: 'Curated daily photos; your own photos on Plus',
    usHas: 'included',
    us: 'Daily photos from 14 themes, or your own image',
  },
  {
    aspect: 'Themes',
    themHas: 'limited',
    them: 'Custom colors, fonts and Photo Match on Plus',
    usHas: 'included',
    us: '4 color themes including Glass, 3 layout densities',
  },
  {
    aspect: 'Focus sounds',
    themHas: 'paid',
    them: 'Soundscapes, Spotify and YouTube',
    usHas: 'included',
    us: 'Ambient soundscapes and YouTube focus music',
  },
  {
    aspect: 'Widgets',
    themHas: 'paid',
    them: 'World clocks, notes and countdowns',
    usHas: 'included',
    us: 'World clock, notes, quick links and a 14-day forecast',
  },
  {
    aspect: 'Calendar',
    themHas: 'included',
    them: 'Google or Outlook',
    usHas: 'included',
    us: 'Google Calendar only, read-only',
    winner: 'them',
  },
  {
    aspect: 'Task apps',
    themHas: 'paid',
    them: 'Todoist, Asana, Trello, Microsoft To Do and more',
    usHas: 'limited',
    us: 'Notion tasks only, ticked off in both places',
  },
  {
    aspect: 'Price',
    them: 'Free, or Plus at $39.95/year',
    us: 'Free, with no paid tier',
    winner: 'us',
  },
  {
    aspect: 'Account',
    them: 'Optional on Free; required for Plus',
    us: 'Only for Cloud Sync, Notion and Resend',
  },
  {
    aspect: 'Sync',
    them: 'With an account',
    us: 'Optional, end-to-end encrypted',
    winner: 'us',
  },
  {
    aspect: 'Open source',
    them: 'Proprietary',
    us: `MIT, code on <a href="${SITE.githubUrl}" target="_blank" rel="noopener noreferrer">GitHub</a>`,
    winner: 'us',
  },
  {
    aspect: 'Browsers',
    them: 'Chrome, Edge, Firefox, Safari, plus an iOS app',
    us: 'Chrome, Edge, Brave and other Chromium browsers',
    winner: 'them',
  },
];

export const MOMENTUM: Versus = {
  slug: 'momentum',
  name: 'Momentum',
  title: 'Cuewise vs Momentum: the free, open-source alternative (2026)',
  description:
    'Looking for a free Momentum alternative? Compare Cuewise vs Momentum: goals, Pomodoro, spaced repetition, integrations, themes and privacy. Free and open source.',
  checked: CHECKED,
  beats: {
    newTab: { side: 'both', us: 'Both open on a daily photo and a quote.' },
    today: {
      side: 'us',
      them: 'Momentum has a to-do list, with more lists on Plus.',
      us: 'Cuewise moves what you didn’t finish into today.',
    },
    quotes: {
      side: 'free',
      them: 'Momentum shows a daily quote. Your own quotes need Plus.',
      us: 'In Cuewise they’re free.',
    },
    focus: {
      side: 'free',
      them: 'Momentum caps Focus Mode on Free and keeps Pomodoro for Plus.',
      us: 'Cuewise has no cap.',
    },
    backgrounds: {
      side: 'them',
      them: 'Momentum’s photo curation is the best there is.',
      us: 'Cuewise shows a daily photo from 14 themes.',
    },
    recall: {
      side: 'only',
      them: 'Momentum has no flashcards or review.',
      us: 'Cuewise brings back what you saved, when it’s due.',
    },
    reminders: {
      side: 'us',
      them: 'Momentum counts down to a date, on Plus.',
      us: 'Cuewise repeats reminders, inside your active hours.',
    },
  },
  losses: [
    {
      name: 'The best daily photo',
      text: "Momentum's photo curation is the best there is. Cuewise shows a daily photo from 14 themes, or your own image.",
    },
    {
      name: 'Your task app',
      text: 'Momentum Plus connects Todoist, Asana, Trello, Microsoft To Do and more. Cuewise connects Notion only.',
    },
    {
      name: 'Outlook, Firefox, Safari and iPhone',
      text: 'Momentum reads Google or Outlook calendars and runs on Chrome, Edge, Firefox and Safari, plus an iOS app. Cuewise reads Google Calendar only, on Chromium browsers.',
    },
    {
      name: 'Polish since 2013',
      text: 'Momentum has been refined for more than a decade, and it shows.',
    },
  ],
  stay: {
    lead: 'Weighing more than these two?',
    text: "Our roundup covers the best Momentum alternatives, including the ones we don't make.",
    links: [
      { href: '/momentum-alternatives/', label: 'Best Momentum alternatives' },
      { href: '/cuewise-vs-bonjourr/', label: 'Cuewise vs Bonjourr' },
      { href: '/cuewise-vs-mue/', label: 'Cuewise vs Mue' },
    ],
  },
  paidLabel: 'Plus',
  rows,
  faqs: [
    {
      q: 'Is Cuewise really a free Momentum alternative?',
      a: 'Yes. Every Cuewise feature is free, and there is no paid tier to upsell. Cuewise is MIT-licensed open source. If you pay for Momentum Plus, everything comparable in Cuewise costs nothing.',
    },
    {
      q: 'Does Cuewise have daily background photos like Momentum?',
      a: "Yes. The Glass theme and Focus Mode show a fresh photo each day from 14 themes, from nature and ocean to space and anime. You can swap the photo any time or use your own image. Momentum's curation is excellent, but your own photos need Plus there; in Cuewise they're free.",
    },
    {
      q: 'Can I import my Momentum to-dos?',
      a: "There's no importer yet. Goals take seconds to add, and you can bulk-import your own quotes from a CSV file.",
    },
    {
      q: 'Does Cuewise work on Edge or Brave?',
      a: 'Yes. Cuewise runs on any Chromium browser: Chrome, Edge, Brave and others. Firefox support is on the roadmap.',
    },
  ],
};
