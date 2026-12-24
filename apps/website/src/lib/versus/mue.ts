import { CHECKED, CROPS, STILL_FREE, US_PERMISSIONS } from './shared';
import type { Versus } from './types';

export const MUE: Versus = {
  slug: 'mue',
  name: 'Mue',
  title: 'Cuewise vs Mue: which Momentum alternative? (2026)',
  description:
    "Compare Cuewise vs Mue: Mue's Momentum-style look and marketplace against Cuewise's goals, Pomodoro, reminders and insights. Both free and open source.",
  checked: CHECKED,
  verdict: { them: 'Mue dresses the new tab.', us: 'Cuewise puts it to work.' },
  sub: 'Both are free, open-source answers to Momentum. Mue recreates its look, with a marketplace of photo and quote packs. Cuewise rebuilds its productivity side.',
  stage: {
    shot: 'demo/backgrounds-ocean',
    alt: "The Cuewise new tab: today's three goals and a quote over a photo of waves on a beach",
  },
  trade: {
    keep: {
      line: 'You keep a daily photo, a quote, your tasks and your notes.',
      more: STILL_FREE,
    },
    gain: {
      line: 'You gain a focus timer, goals with history and reminders.',
      more: 'Plus insights, review cards, focus sounds, a calendar agenda and encrypted sync.',
    },
    lose: {
      line: 'You give up the marketplace, video backgrounds and Firefox.',
      more: 'And 30 languages, and an install that asks for one permission.',
    },
  },
  gains: [
    {
      title: 'A focus timer that keeps count.',
      text: 'A full Pomodoro with session history, ambient sounds and focus music.',
      them: 'Mue has no focus timer.',
      shot: 'demo/pomodoro',
      alt: 'The Cuewise Pomodoro timer paused at 24:16, beside a quote',
      crop: CROPS.pomodoro,
    },
    {
      title: 'See when you focus best.',
      text: 'Insights turns your sessions into focus trends and a heatmap of the hours and weekdays you focus most.',
      them: 'Mue has a tab counter and achievements.',
      shot: 'demo/insights',
      alt: 'Cuewise Insights: a 17-day streak, 4 Pomodoros and 1h 40m of focus today, above the focus heatmap',
      crop: CROPS.insights,
    },
    {
      title: 'Unfinished goals carry forward.',
      text: "Today's Focus keeps subtasks and history, and what you didn't finish is there tomorrow instead of disappearing.",
      them: 'Mue has a simple to-do list.',
      shot: 'demo/today',
      alt: "Today's Focus on the Cuewise new tab: one goal done and two to go, above a quote",
      crop: CROPS.today,
    },
  ],
  also: 'Also new to you: reminders that repeat on your schedule, spaced-repetition cards for what you are learning, a read-only Google Calendar agenda, and end-to-end encrypted sync where Mue has a settings file you export and import by hand.',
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
