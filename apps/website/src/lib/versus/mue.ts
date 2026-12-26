import { CHECKED, US_PERMISSIONS } from './shared';
import type { Versus } from './types';

export const MUE: Versus = {
  slug: 'mue',
  name: 'Mue',
  title: 'Cuewise vs Mue: which Momentum alternative? (2026)',
  description:
    "Compare Cuewise vs Mue: Mue's Momentum-style look and marketplace against Cuewise's goals, Pomodoro, reminders and insights. Both free and open source.",
  checked: CHECKED,
  beats: {
    newTab: { side: 'both', us: 'Both open on a photo and a quote.' },
    today: {
      side: 'us',
      them: 'Mue keeps a simple to-do list.',
      us: 'Cuewise moves what you didn’t finish into today.',
    },
    quotes: {
      side: 'us',
      them: 'Mue’s quotes come from marketplace packs or your own list.',
      us: 'Cuewise has ten categories built in.',
    },
    focus: {
      side: 'only',
      them: 'Mue has no focus timer.',
      us: 'Cuewise runs a full Pomodoro and keeps the history.',
    },
    backgrounds: {
      side: 'them',
      them: 'Mue has more: photo packs, Unsplash, Pexels and video.',
      us: 'Cuewise picks a photo a day.',
    },
    recall: {
      side: 'only',
      them: 'Mue has nothing like it.',
      us: 'Cuewise brings back what you saved, when it’s due.',
    },
    reminders: {
      side: 'only',
      them: 'Mue has no reminders.',
      us: 'Cuewise repeats them, inside your active hours.',
    },
  },
  losses: [
    {
      name: 'Backgrounds and the marketplace',
      text: 'Mue draws from its own photo library, Unsplash, Pexels and community packs, plays video backgrounds, and maps where each photo was taken. Its marketplace adds quote packs and whole preset looks.',
    },
    {
      name: 'Firefox and Whale',
      text: 'Mue runs on Firefox and Whale as well as Chrome and Edge. Cuewise runs on Chrome, Edge and Brave.',
    },
    {
      name: '30 languages',
      text: 'Mue has more than 30 translations. Cuewise is English only for now.',
    },
    {
      name: 'A lighter install',
      text: 'On Chrome, Mue asks for the search permission only, and its offline mode blocks every outside request. Cuewise also asks for storage, notifications, alarms and a right-click menu.',
    },
  ],
  stay: {
    lead: 'Mue is still maintained.',
    text: 'It shipped 7.6.0 in January 2026, so staying is a safe choice. Still deciding? Compare the rest.',
    links: [
      { href: '/cuewise-vs-bonjourr/', label: 'Cuewise vs Bonjourr' },
      { href: '/cuewise-vs-tabliss/', label: 'Cuewise vs Tabliss' },
      { href: '/momentum-alternatives/', label: 'All Momentum alternatives' },
    ],
  },
  rows: [
    { aspect: 'Price', them: 'Free, sponsor-funded', us: 'Free, every feature' },
    { aspect: 'Open source', them: 'BSD-3-Clause', us: 'MIT' },
    { aspect: 'Account required', them: 'Never', us: 'Only for Cloud Sync, Notion and Resend' },
    {
      aspect: 'Browsers',
      them: 'Chrome, Firefox, Edge (an older build), Whale',
      us: 'Chrome, Edge, Brave',
      winner: 'them',
    },
    { aspect: 'Languages', them: '30+ translations', us: 'English', winner: 'them' },
    {
      aspect: 'Backgrounds',
      them: 'Photo packs, Unsplash, Pexels, video, your own images, photo map and credits',
      us: 'Curated daily photos, your own image, swap any time',
      winner: 'them',
    },
    {
      aspect: 'Marketplace',
      them: 'Community photo packs, quote packs and presets',
      us: 'None',
      winner: 'them',
    },
    {
      aspect: 'Quotes',
      them: 'From marketplace packs or your own list',
      us: '10 built-in categories, favorites, collections, custom quotes, CSV import',
      winner: 'us',
    },
    {
      aspect: 'Tasks &amp; goals',
      them: 'Simple to-do list and notes',
      us: 'Goals with subtasks, history and unfinished-task carry-over, plus notes',
      winner: 'us',
    },
    {
      aspect: 'Focus timer',
      them: 'None',
      us: 'Full Pomodoro with history and heatmaps',
      winner: 'us',
    },
    {
      aspect: 'Analytics',
      them: 'A tab counter and achievements',
      us: 'Streaks, charts, focus heatmaps',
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
      us: 'Spaced-repetition concept cards',
      winner: 'us',
    },
    {
      aspect: 'Sounds',
      them: 'None',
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
      aspect: 'Sync',
      them: 'Settings file export only',
      us: 'Optional end-to-end encrypted cloud sync',
      winner: 'us',
    },
    {
      aspect: 'Permissions at install',
      them: 'Search only',
      us: US_PERMISSIONS,
      winner: 'them',
    },
    {
      aspect: 'Crash reports',
      them: 'Sent to Sentry unless offline mode is on',
      us: 'None sent',
      winner: 'us',
    },
  ],
  faqs: [
    {
      q: 'Is Mue a good Momentum alternative?',
      a: "If you want Momentum's look for free, yes: a photo, a greeting, a clock and a quote, plus a marketplace of community photo and quote packs. If you want Momentum's productivity side, Mue has no focus timer, just a simple to-do list, and only a tab counter and achievements for stats. Cuewise has a timer, goals and stats.",
    },
    {
      q: 'Is Mue still maintained?',
      a: 'Yes. It shipped 7.6.0 in January 2026 and 7.6.1 on GitHub in April 2026. Its Edge build is still on 7.1.1 from June 2024.',
    },
    {
      q: 'Does Mue collect any data?',
      a: 'It needs no account and keeps your settings in the browser. It does fetch photos, weather and marketplace items from its own API (weather sends your city or coordinates), and it reports errors to Sentry. An offline mode blocks all of those requests. Cuewise sends no crash or usage reports.',
    },
    {
      q: 'Can I bring my Mue quotes to Cuewise?',
      a: 'Not directly, but Cuewise imports custom quotes from a CSV file, so you can paste the list you kept in Mue into a spreadsheet and bring it over in one go. Quick links take a minute to re-add.',
    },
  ],
};
