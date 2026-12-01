import { SITE } from './site';

export type StepKey = 'today' | 'pomodoro' | 'focus' | 'recall' | 'insights' | 'backgrounds';

export type IconName =
  | 'target'
  | 'timer'
  | 'max'
  | 'brain'
  | 'save'
  | 'bell'
  | 'quote'
  | 'image'
  | 'clock'
  | 'chart'
  | 'cmd'
  | 'lock'
  | 'cloud'
  | 'shield'
  | 'check'
  | 'x';

export interface DockStep {
  key: StepKey;
  icon: IconName;
  label: string;
  title: string;
  caption: string;
  alt: string;
}

export interface Row {
  icon: IconName;
  name: string;
  line: string;
}

export const HERO = {
  title: 'Turn every new tab into a meaningful moment.',
  sub: "Today's goals, a focus timer, and flashcards that come back when it's time to review them.",
  primaryCta: 'Add to Chrome — Free',
  secondaryCta: 'See it in action',
  secondaryCtaLive: 'Try it right here',
} as const;

export const STAGE_NOTES = {
  screenshots: 'Real screenshots of the extension.',
  live: 'This is the extension itself, with sample data that resets on reload. Some features need the installed version.',
} as const;

export const DOCK_STEPS: readonly DockStep[] = [
  {
    key: 'today',
    icon: 'target',
    label: 'Today',
    title: "Today's Focus.",
    caption: 'Type a goal, tick it off, and the ring fills as your day moves.',
    alt: 'Cuewise new tab with three goals for today and a quote',
  },
  {
    key: 'pomodoro',
    icon: 'timer',
    label: 'Pomodoro',
    title: 'Pomodoro.',
    caption: '25 on, 5 off, with six soundscapes. Pops out to float over other tabs.',
    alt: 'Cuewise Pomodoro timer paused at 24:16 beside a quote',
  },
  {
    key: 'focus',
    icon: 'max',
    label: 'Focus mode',
    title: 'Focus mode.',
    caption: 'One goal, one timer, a quiet photo. Nothing else on screen.',
    alt: 'Cuewise Focus mode with one goal and a full-screen timer',
  },
  {
    key: 'recall',
    icon: 'brain',
    label: 'Recall',
    title: 'Concept cards.',
    caption: "Bring it to mind, reveal, grade. It returns when it's due.",
    alt: 'Cuewise new tab showing a concept card to recall',
  },
  {
    key: 'insights',
    icon: 'chart',
    label: 'Insights',
    title: 'Insights.',
    caption: 'Streaks, trends and the hours you do your best work.',
    alt: 'Cuewise Insights with a 17-day streak and a focus heatmap',
  },
  {
    key: 'backgrounds',
    icon: 'image',
    label: 'Backgrounds',
    title: 'A new photo every day.',
    caption:
      'Ocean, forest, mountains, space and more. Pick a category and each day brings a new photo.',
    alt: 'Cuewise new tab over a photo of ocean waves',
  },
];

export const HERO_FACTS = 'Free · No account · Open source';

export const HERO_PHOTO = {
  alt: 'Snow-capped mountains above a river valley',
  credit: 'Photo by Kalen Emsley on Unsplash',
  href: 'https://unsplash.com/@kalenemsley',
} as const;

export const DESKTOP_NOTE = 'Cuewise installs on desktop Chrome, Edge and Brave.';

export const CAPTURE = {
  title: 'Keep what you read.',
  text: "Save a line from any page before the tab closes. It comes back as a card when it's due.",
  captureAlt: 'Cuewise capture popup saving "Confirmation bias" from a Wikipedia page as a concept',
  recallAlt: 'Cuewise new tab asking you to recall the "Confirmation bias" card',
  rows: [
    {
      icon: 'save',
      name: 'Capture',
      line: 'Select text, right-click, and save it as a concept or a quote.',
    },
    {
      icon: 'brain',
      name: 'Recall',
      line: 'Ten starter packs to begin with, or the cards you saved yourself.',
    },
  ],
} as const;

export const ALSO_INSIDE: readonly Row[] = [
  {
    icon: 'bell',
    name: 'Reminders and habits',
    line: 'Nudges you can snooze, and streaks for habits.',
  },
  {
    icon: 'clock',
    name: 'Widgets',
    line: 'Clock, world clock, weather, quick links, notes, calendar.',
  },
  {
    icon: 'quote',
    name: 'Quotes',
    line: 'Ten categories. Favorite them, group them, or add your own.',
  },
  {
    icon: 'cmd',
    name: 'Shortcuts',
    line: 'A command palette, and keys for the things you do most.',
  },
];

export interface PrivacyPoint {
  icon: IconName;
  title: string;
  text: string;
  links?: readonly { label: string; href: string }[];
}

export const PRIVACY_POINTS: readonly PrivacyPoint[] = [
  {
    icon: 'lock',
    title: 'Local first',
    text: 'Goals, cards and history stay in your browser.',
  },
  {
    icon: 'cloud',
    title: 'Sync, if you want it',
    text: 'Off by default, and encrypted on your device before anything leaves.',
  },
  {
    icon: 'shield',
    title: 'Open and signed',
    text: 'The code is public, and every release is reviewed and signed.',
    links: [
      { label: 'Read the code', href: SITE.githubUrl },
      { label: 'How releases are signed', href: '/blog/securing-cuewise-releases/' },
    ],
  },
];

export const FIT_CHECK: readonly { title: string; icon: IconName; items: readonly string[] }[] = [
  {
    title: 'A good fit if you want',
    icon: 'check',
    items: [
      'Goals, a timer, reminders and recall in one tab',
      'Flashcards from the lines you save while reading',
      'Everything free, with no paid tier',
    ],
  },
  {
    title: 'Look elsewhere if you need',
    icon: 'x',
    items: [
      'Firefox or Safari. Cuewise runs on Chrome, Edge, Brave and other Chromium browsers.',
      "Another language. It's English only for now.",
      'Custom CSS, clock faces or video backgrounds',
    ],
  },
];

export const FIT_CTA = { lead: 'Sounds like you?', label: 'Add to Chrome' } as const;
