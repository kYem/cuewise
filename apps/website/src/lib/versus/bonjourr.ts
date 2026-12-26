import { CHECKED, US_PERMISSIONS } from './shared';
import type { Versus } from './types';

export const BONJOURR: Versus = {
  slug: 'bonjourr',
  name: 'Bonjourr',
  title: 'Cuewise vs Bonjourr: productivity or minimalism? (2026)',
  description:
    "Cuewise vs Bonjourr: goals, Pomodoro history, reminders and insights against Bonjourr's minimalist design, browser support and customization.",
  checked: CHECKED,
  beats: {
    newTab: { side: 'both', us: 'Both open on a calm photo, with the weather and your links.' },
    today: {
      side: 'us',
      them: 'Bonjourr has checkboxes inside a single note.',
      us: 'Cuewise moves what you didn’t finish into today.',
    },
    quotes: {
      side: 'us',
      them: 'Bonjourr has six quote sources, or your own list.',
      us: 'Cuewise adds favorites and collections.',
    },
    focus: {
      side: 'us',
      them: 'Bonjourr’s Pomodoro counts your sessions.',
      us: 'Cuewise keeps each one and shows when you focus best.',
    },
    backgrounds: {
      side: 'them',
      them: 'Bonjourr has video backgrounds that follow the time of day.',
      us: 'Cuewise picks a photo a day.',
    },
    recall: {
      side: 'only',
      them: 'Bonjourr has nothing like it.',
      us: 'Cuewise brings back what you saved, when it’s due.',
    },
    reminders: {
      side: 'only',
      them: 'Bonjourr has no reminders.',
      us: 'Cuewise repeats them, inside your active hours.',
    },
  },
  losses: [
    {
      name: 'Design and customization',
      text: 'A dozen clock faces and hand styles, video backgrounds that follow the time of day, movable widgets, your own fonts and custom CSS. Cuewise has four themes and three density modes.',
    },
    {
      name: 'Firefox, Vivaldi and Safari',
      text: 'Bonjourr runs on Chrome, Firefox, Edge, Brave and Vivaldi, and works in Safari as a web homepage. Cuewise runs on Chrome, Edge and Brave.',
    },
    {
      name: '40 languages',
      text: 'Bonjourr is translated into more than 40. Cuewise is English only for now.',
    },
    {
      name: 'A search bar and a lighter install',
      text: 'Bonjourr has a search bar and imports bookmarks into link groups. It asks for storage at install and nothing else until you turn on a feature that needs more.',
    },
  ],
  stay: {
    lead: 'Want the new tab to stay out of your way?',
    text: 'Then keep Bonjourr. Minimalism is its point. Still deciding? Compare the rest.',
    links: [
      { href: '/cuewise-vs-tabliss/', label: 'Cuewise vs Tabliss' },
      { href: '/cuewise-vs-mue/', label: 'Cuewise vs Mue' },
      { href: '/momentum-alternatives/', label: 'All Momentum alternatives' },
    ],
  },
  rows: [
    { aspect: 'Price', them: 'Free, donation-funded', us: 'Free, every feature' },
    { aspect: 'Open source', them: 'GPL-3.0', us: 'MIT' },
    { aspect: 'Account required', them: 'Never', us: 'Only for Cloud Sync, Notion and Resend' },
    {
      aspect: 'Browsers',
      them: 'Chrome, Firefox, Edge, Brave, Vivaldi; Safari as a web homepage',
      us: 'Chrome, Edge, Brave',
      winner: 'them',
    },
    { aspect: 'Languages', them: '40+', us: 'English', winner: 'them' },
    {
      aspect: 'Look &amp; customization',
      them: 'Many clock faces, custom CSS &amp; fonts, movable widgets, video backgrounds',
      us: '4 themes incl. Glass, 3 density modes, daily photos or your own image',
      winner: 'them',
    },
    {
      aspect: 'Tasks &amp; goals',
      them: 'Checkboxes inside a single note',
      us: "Today's Focus with subtasks, history and unfinished-task carry-over",
      winner: 'us',
    },
    {
      aspect: 'Focus timer',
      them: 'Pomodoro with today / week / month counts',
      us: 'Pomodoro with custom intervals, session history and heatmaps',
      winner: 'us',
    },
    {
      aspect: 'Analytics',
      them: 'None beyond Pomodoro counts',
      us: 'Streaks, charts, Pomodoro heatmaps',
      winner: 'us',
    },
    {
      aspect: 'Quotes',
      them: 'Six built-in sources, or your own list',
      us: '10 categories, favorites, collections, custom quotes, CSV import',
      winner: 'us',
    },
    {
      aspect: 'Reminders',
      them: 'None',
      us: 'Repeating reminders with active hours',
      winner: 'us',
    },
    {
      aspect: 'Learning &amp; recall',
      them: 'None',
      us: 'Spaced-repetition concept cards on the new tab',
      winner: 'us',
    },
    {
      aspect: 'Sounds',
      them: 'Pomodoro alarm',
      us: 'Ambient soundscapes + YouTube focus music',
      winner: 'us',
    },
    {
      aspect: 'Calendar',
      them: 'None',
      us: 'Google Calendar agenda (read-only, optional)',
      winner: 'us',
    },
    {
      aspect: 'Search, links &amp; weather',
      them: 'Search bar, link groups with bookmark import, weather',
      us: 'Quick links and weather; no search bar',
      winner: 'them',
    },
    {
      aspect: 'Sync',
      them: 'Your browser’s sync, a GitHub Gist, or a settings file',
      us: 'Optional end-to-end encrypted cloud sync',
    },
    {
      aspect: 'Permissions at install',
      them: 'Storage only',
      us: US_PERMISSIONS,
      winner: 'them',
    },
  ],
  faqs: [
    {
      q: 'Is Cuewise or Bonjourr better?',
      a: 'They do different jobs. Bonjourr is a calm, beautiful start page: a clock, a background, a few widgets. Cuewise is a small productivity system on the new tab: goals with history, a Pomodoro with heatmaps, reminders, insights and spaced-repetition cards. If you want the new tab to stay out of your way, pick Bonjourr; if you want it to help you plan and focus, pick Cuewise.',
    },
    {
      q: 'Does Bonjourr work in Safari?',
      a: 'Not as an extension anymore. Its Safari app was discontinued in May 2026. On a Mac you can set the web version, online.bonjourr.fr, as your Safari homepage. Cuewise does not support Safari.',
    },
    {
      q: 'Can I move my Bonjourr setup to Cuewise?',
      a: "There's no importer. Quick links and custom quotes take a minute to re-add, and Cuewise can bulk-import quotes from a CSV file.",
    },
    {
      q: 'Do Bonjourr and Cuewise collect my data?',
      a: "Neither needs an account and both state that they don't collect what you create. Both fetch weather through their own servers so your browser never talks to a weather company. Cuewise's optional sync is end-to-end encrypted, so its server stores only ciphertext.",
    },
  ],
};
