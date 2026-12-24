import { CHECKED, CROPS, STILL_FREE, US_PERMISSIONS } from './shared';
import type { Versus } from './types';

export const BONJOURR: Versus = {
  slug: 'bonjourr',
  name: 'Bonjourr',
  title: 'Cuewise vs Bonjourr: productivity or minimalism? (2026)',
  description:
    "Cuewise vs Bonjourr: goals, Pomodoro history, reminders and insights against Bonjourr's minimalist design, browser support and customization.",
  checked: CHECKED,
  verdict: { them: 'Bonjourr greets the day.', us: 'Cuewise helps you plan it.' },
  sub: 'Both are free, open source and need no account. Bonjourr is one of the best-looking new tabs there is, and far more customizable. Cuewise adds goals with history, insights and reminders.',
  stage: {
    shot: 'demo/today',
    alt: "The Cuewise new tab: today's three goals and a quote over a photo of El Capitan",
  },
  trade: {
    keep: {
      line: 'You keep a photo, a Pomodoro, quotes, links and the weather.',
      more: STILL_FREE,
    },
    gain: {
      line: 'You gain goals that carry over, focus history and reminders.',
      more: 'Plus review cards, soundscapes, a calendar agenda and encrypted sync.',
    },
    lose: {
      line: 'You give up the clock faces, custom CSS, Firefox and 40 languages.',
      more: 'And the search bar, and an install that asks for one permission.',
    },
  },
  gains: [
    {
      title: "Yesterday's unfinished goals are waiting.",
      text: "Today's Focus holds goals with subtasks. What you didn't finish shows up the next day, with one click to move it all to today.",
      them: "Bonjourr's to-do is a set of checkboxes inside a single note.",
      shot: 'demo/today',
      alt: "Today's Focus on the Cuewise new tab: one goal done and two to go, above a quote",
      crop: CROPS.today,
    },
    {
      title: 'A Pomodoro that remembers.',
      text: 'Every session is kept, so Insights can show your focus trends and the hours and weekdays you focus most.',
      them: "Bonjourr's Pomodoro counts your sessions today, this week and this month.",
      shot: 'demo/insights',
      alt: 'Cuewise Insights: a 17-day streak, 4 Pomodoros and 1h 40m of focus today, above the focus heatmap',
      crop: CROPS.insights,
    },
    {
      title: 'What you read comes back.',
      text: "Concept cards resurface what you're learning when it's due for review.",
      them: 'Bonjourr has nothing like it.',
      shot: 'demo/recall',
      alt: 'A Cuewise concept card asking you to recall confirmation bias',
      crop: CROPS.recall,
    },
  ],
  also: "Also new to you: reminders on a schedule, ambient soundscapes and focus music, a read-only Google Calendar agenda, and sync that is end-to-end encrypted where Bonjourr uses your browser's sync or a GitHub Gist.",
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
