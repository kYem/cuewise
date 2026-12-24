import { CHECKED, CROPS, STILL_FREE, US_PERMISSIONS } from './shared';
import type { Versus } from './types';

export const TABLISS: Versus = {
  slug: 'tabliss',
  name: 'Tabliss',
  title: 'Cuewise vs Tabliss: a maintained Tabliss alternative (2026)',
  description:
    "Tabliss's store builds date from 2022. Compare it with Cuewise: goals, Pomodoro, reminders, insights and working quotes, free and open source.",
  checked: CHECKED,
  verdict: { them: 'Tabliss gives you a view.', us: 'Cuewise gives you a plan.' },
  sub: 'Both are free and open source. Tabliss is lighter and runs on Firefox. Cuewise adds goals, a focus timer and review cards, and it still ships updates.',
  stage: {
    shot: 'demo/backgrounds-mountains',
    alt: "The Cuewise new tab: today's goals and a quote over a photo of snowy mountains",
  },
  trade: {
    keep: {
      line: 'You keep the photo, the clock, the weather and your links.',
      more: STILL_FREE,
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
      crop: CROPS.today,
    },
    {
      title: 'A focus timer that keeps count.',
      text: 'A full Pomodoro with soundscapes, and a heatmap of the hours you focus best.',
      them: 'Tabliss counts down to the end of your work hours.',
      shot: 'demo/pomodoro',
      alt: 'The Cuewise Pomodoro timer paused at 24:16, beside a quote',
      crop: CROPS.pomodoro,
    },
    {
      title: 'What you read comes back.',
      text: "Save a line from any page. It returns as a card when it's due for review.",
      them: 'Tabliss has nothing like it.',
      shot: 'demo/recall',
      alt: 'A Cuewise concept card asking you to recall confirmation bias',
      crop: CROPS.recall,
    },
  ],
  also: 'Also new to you: reminders with active hours, quotes that ship with the extension and depend on no one else’s service, optional end-to-end encrypted sync, and no crash reports sent.',
  losses: [
    {
      name: 'Firefox',
      text: "Tabliss runs on Firefox, where it's still a Recommended extension, and on Chrome, Edge and the web. Cuewise runs on Chrome, Edge and Brave.",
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
      text: 'Tabliss asks for storage only, which Chrome installs without a warning. Cuewise also asks for notifications, alarms and a right-click menu, for reminders, the timer and saving text.',
    },
  ],
  stay: {
    lead: 'Want Tabliss as it was, only maintained?',
    text: 'TablissNG is a community fork for Chrome, Firefox and Edge that kept shipping updates in 2026.',
    links: [
      { href: 'https://github.com/BookCatKid/TablissNG', label: 'TablissNG on GitHub' },
      { href: '/tabliss-alternatives/', label: 'More Tabliss alternatives' },
      { href: '/cuewise-vs-bonjourr/', label: 'Cuewise vs Bonjourr' },
      { href: '/cuewise-vs-mue/', label: 'Cuewise vs Mue' },
    ],
  },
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
      us: US_PERMISSIONS,
      winner: 'them',
    },
    {
      aspect: 'Crash reports',
      them: 'Always sent to Sentry, no opt-out',
      us: 'None sent',
      winner: 'us',
    },
  ],
  faqs: [
    {
      q: 'Is Tabliss still maintained?',
      a: "Not actively. The Chrome, Firefox and Edge builds were last updated in April 2022, and the last code change on GitHub was January 2024. Issues are still being filed, but none have been fixed since. It still installs and runs today, and its Chrome build already uses Manifest V3, but don't expect fixes when something it depends on breaks. TablissNG, a separate community fork, is maintained.",
    },
    {
      q: 'What is TablissNG?',
      a: 'A community fork of Tabliss for Chrome, Firefox and Edge, with updates through 2026, extra widgets and backgrounds, and the same GPL-3.0 license. If you like Tabliss and just want it maintained, it is the closest replacement.',
    },
    {
      q: "Why don't Tabliss quotes load anymore?",
      a: 'Most of its quote categories came from the They Said So API, which went paid. Users reported the breakage in 2025 and it has not been fixed. Some Unsplash topics it offered were retired too, so those backgrounds come back random. Cuewise ships its own quote library, so nothing depends on a third-party quote service.',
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
