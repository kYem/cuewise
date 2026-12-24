import type { ComparisonRow } from '../comparison';
import type { ShotName } from '../shot-image';

export interface Crop {
  x: number;
  y: number;
  width: number;
}

export interface Gain {
  title: string;
  text: string;
  them: string;
  shot: ShotName;
  alt: string;
  crop: Crop;
}

export interface Loss {
  name: string;
  text: string;
}

export interface Moment {
  when: string;
  us: string;
  them: string;
  shot: ShotName;
  alt: string;
}

export const TABLISS = {
  name: 'Tabliss',
  path: '/cuewise-vs-tabliss/',
  checked: 'December 2026',
  verdict: { them: 'Tabliss gives you a view.', us: 'Cuewise gives you a plan.' },
  sub: 'Both are free and open source. Tabliss is lighter and runs on Firefox. Cuewise adds goals, a focus timer and review cards, and it still ships updates.',
  trade: {
    keep: {
      line: 'You keep the photo, the clock, the weather and your links.',
      more: 'Still free, still open source, still no account.',
    },
    gain: {
      line: 'You gain goals that carry over, a focus timer and review cards.',
      more: 'Plus reminders, quotes that still load, and regular updates.',
    },
    lose: {
      line: 'You give up Firefox, 40 languages and the literature clock.',
      more: 'And an install that asks for one permission.',
    },
  },
  gains: [
    {
      title: "Yesterday's unfinished goals are waiting.",
      text: "Today's Focus keeps subtasks and history, and moves what you didn't finish to today.",
      them: 'Tabliss has a simple to-do list.',
      shot: 'demo/today',
      alt: "Today's Focus on the Cuewise new tab: one goal done and two to go, above a quote",
      crop: { x: 380, y: 120, width: 680 },
    },
    {
      title: 'A focus timer that keeps count.',
      text: 'A full Pomodoro with soundscapes, and a heatmap of the hours you focus best.',
      them: 'Tabliss counts down to the end of your work hours.',
      shot: 'demo/pomodoro',
      alt: 'The Cuewise Pomodoro timer paused at 24:16, beside a quote',
      crop: { x: 300, y: 110, width: 760 },
    },
    {
      title: 'What you read comes back.',
      text: "Save a line from any page. It returns as a card when it's due for review.",
      them: 'Tabliss has nothing like it.',
      shot: 'demo/recall',
      alt: 'A Cuewise concept card asking you to recall confirmation bias',
      crop: { x: 420, y: 375, width: 580 },
    },
  ] satisfies Gain[],
  also: 'Also new to you: reminders with active hours, quotes that depend on no one else\u2019s service, optional end-to-end encrypted sync, and no crash reports sent.',
  losses: [
    {
      name: 'Firefox',
      text: 'Tabliss runs on Firefox, Chrome, Edge and the web. Cuewise runs on Chrome, Edge and Brave.',
    },
    {
      name: '40 languages',
      text: 'Tabliss is translated into more than 40. Cuewise is English only for now.',
    },
    {
      name: 'The playful widgets',
      text: 'A literature clock that tells the time in book quotes, GIPHY backgrounds, a search box and custom CSS.',
    },
    {
      name: 'A one-permission install',
      text: 'Tabliss asks for storage only. Cuewise also asks for notifications, alarms and a right-click menu, for reminders, the timer and saving text.',
    },
  ] satisfies Loss[],
  fork: {
    lead: 'Want Tabliss as it was, only maintained?',
    text: 'TablissNG is a community fork for Chrome, Firefox and Edge that kept shipping updates in 2026.',
    href: 'https://github.com/BookCatKid/TablissNG',
    label: 'TablissNG on GitHub',
  },
  moments: [
    {
      when: 'You open a new tab.',
      us: "Today's goals are already there, with whatever you didn't finish yesterday.",
      them: 'A to-do list, if you add the widget. No history.',
      shot: 'demo/today',
      alt: "The Cuewise new tab with today's three goals over a photo of El Capitan",
    },
    {
      when: 'You sit down to work.',
      us: 'Focus mode clears the page to one goal and one timer.',
      them: 'A countdown to the end of your work hours.',
      shot: 'demo/focus',
      alt: 'Cuewise Focus mode: a 24:16 timer and the current goal',
    },
    {
      when: 'You read something worth keeping.',
      us: "Save the line. It comes back as a card when it's due.",
      them: 'Nothing like it.',
      shot: 'demo/recall',
      alt: 'A Cuewise concept card asking you to recall confirmation bias',
    },
    {
      when: 'The week ends.',
      us: 'Insights shows your streak and the hours you focused best.',
      them: 'No stats.',
      shot: 'demo/insights',
      alt: 'Cuewise Insights: a 17-day streak and a focus heatmap',
    },
  ] satisfies Moment[],
  stayIf: [
    'You use Firefox.',
    'You need another language. Tabliss has over 40.',
    'You love the literature clock, GIPHY or custom CSS.',
    'You want an install that asks for one permission.',
  ],
  switchIf: [
    'You want goals that carry over to tomorrow.',
    'You want a real focus timer, with history.',
    'You want what you read to come back as review cards.',
    'You want an extension that still ships updates.',
  ],
  rows: [
    { aspect: 'Price', them: 'Free', us: 'Free, every feature' },
    { aspect: 'Open source', them: 'GPL-3.0', us: 'MIT' },
    { aspect: 'Account required', them: 'Never', us: 'Only for Cloud Sync, Notion and Resend' },
    {
      aspect: 'Last update',
      them: 'April 2022 (store builds); no code changes since January 2024',
      us: 'Regular releases',
      winner: 'us',
    },
    {
      aspect: 'Browsers',
      them: 'Chrome, Firefox, Edge, plus a web version',
      us: 'Chrome, Edge, Brave',
      winner: 'them',
    },
    { aspect: 'Languages', them: '40+', us: 'English', winner: 'them' },
    {
      aspect: 'Backgrounds',
      them: 'Unsplash, GIPHY, your own images, colors and gradients',
      us: 'Curated daily photos, your own image, swap any time',
      winner: 'them',
    },
    {
      aspect: 'Widgets',
      them: 'Clocks incl. a literature clock, search box, links, notes, to-dos, weather, custom CSS and more',
      us: "Quick links, weather, notes, Today's Focus, calendar agenda",
      winner: 'them',
    },
    {
      aspect: 'Quotes',
      them: 'Most built-in sources stopped loading after the quote API went paid',
      us: '10 categories, favorites, collections, custom quotes, CSV import',
      winner: 'us',
    },
    {
      aspect: 'Tasks &amp; goals',
      them: 'Simple to-do list',
      us: 'Goals with subtasks, history and unfinished-task carry-over',
      winner: 'us',
    },
    {
      aspect: 'Focus timer',
      them: 'Work-hours countdown only',
      us: 'Full Pomodoro with history and heatmaps',
      winner: 'us',
    },
    { aspect: 'Analytics', them: 'None', us: 'Streaks, charts, focus heatmaps', winner: 'us' },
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
      aspect: 'Sync',
      them: 'None of its own',
      us: 'Optional end-to-end encrypted cloud sync',
      winner: 'us',
    },
    {
      aspect: 'Permissions at install',
      them: 'Storage only, with no install warning',
      us: 'Storage, notifications, alarms, context menu, active-tab, scripting, idle and offscreen access, plus Unsplash and cuewise.app',
      winner: 'them',
    },
    {
      aspect: 'Crash reports',
      them: 'Always sent to Sentry, no opt-out',
      us: 'None sent',
      winner: 'us',
    },
  ] satisfies ComparisonRow[],
  faqs: [
    {
      q: 'Is Tabliss still maintained?',
      a: "Not actively. The Chrome, Firefox and Edge builds were last updated in April 2022, and the last code change on GitHub was January 2024. It still installs and runs today, but don't expect fixes when something it depends on breaks. TablissNG, a separate community fork, is maintained.",
    },
    {
      q: 'What is TablissNG?',
      a: 'A community fork of Tabliss for Chrome, Firefox and Edge, with updates through 2026, extra widgets and backgrounds, and the same GPL-3.0 license. If you like Tabliss and just want it maintained, it is the closest replacement.',
    },
    {
      q: "Why don't Tabliss quotes load anymore?",
      a: 'Most of its quote categories came from the They Said So API, which went paid. Users reported the breakage in 2025 and it has not been fixed. Cuewise ships its own quote library, so nothing depends on a third-party quote service.',
    },
    {
      q: 'Does Tabliss collect any data?',
      a: "It needs no account and keeps your settings in the browser. Its privacy policy does note one exception: release builds send error reports to Sentry, and there's no setting to turn that off. Cuewise sends no crash or usage reports.",
    },
    {
      q: 'Can I keep my Tabliss setup when switching?',
      a: "There's no importer. Quick links and to-dos take a minute to re-add, and Cuewise can bulk-import quotes from a CSV file.",
    },
  ],
};
