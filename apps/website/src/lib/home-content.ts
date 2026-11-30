export type StepKey = 'today' | 'pomodoro' | 'focus' | 'recall' | 'insights' | 'themes';

export type IconName =
  | 'target'
  | 'timer'
  | 'max'
  | 'music'
  | 'brain'
  | 'save'
  | 'bell'
  | 'quote'
  | 'palette'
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
    caption: '25 minutes on, 5 off, with rain or cafe noise if you want it.',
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
    caption: 'Streaks, focus time and the hours you do your best work.',
    alt: 'Cuewise Insights with a 17-day streak and a focus heatmap',
  },
  {
    key: 'themes',
    icon: 'palette',
    label: 'Themes',
    title: 'Four themes.',
    caption: 'Light or dark, in Glass, Purple, Forest or Rose. Pick one in the panel.',
    alt: 'Cuewise new tab in the dark Forest theme, with the theme panel open',
  },
];

export interface Feature {
  id: string;
  title: string;
  text: string;
  shot: 'pomodoro' | 'recall' | 'insights';
  alt: string;
  rows: readonly Row[];
}

export const HERO_FACTS = 'Free · No account · Open source';

export const HERO_PHOTO = {
  alt: 'Snow-capped mountains above a river valley',
  credit: 'Photo by Kalen Emsley on Unsplash',
  href: 'https://unsplash.com/@kalenemsley',
} as const;

export const SUMMARY: readonly { title: string; text: string }[] = [
  { title: 'Plan the day', text: "Every new tab opens on today's goals and your reminders." },
  {
    title: 'Focus on one thing',
    text: 'One click starts a 25-minute timer, with rain or cafe noise if you want it.',
  },
  {
    title: 'Remember what you read',
    text: "Save a line from any page. It comes back as a flashcard when it's due.",
  },
];
export const DESKTOP_NOTE = 'Cuewise installs on desktop Chrome, Edge and Brave.';

export const FEATURES: readonly Feature[] = [
  {
    id: 'focus',
    title: 'Focus.',
    text: 'Pick one thing and give it twenty-five minutes.',
    shot: 'pomodoro',
    alt: 'Cuewise Pomodoro timer paused at 24:16 beside a quote',
    rows: [
      {
        icon: 'timer',
        name: 'Pomodoro',
        line: '25 on, 5 off, or your own rhythm. Pops out to float over other tabs.',
      },
      { icon: 'max', name: 'Focus mode', line: 'One goal, one timer, full screen.' },
      { icon: 'music', name: 'Sounds', line: 'Six soundscapes, or your own YouTube playlists.' },
    ],
  },
  {
    id: 'capture',
    title: 'Keep what you read.',
    text: 'Save a line from any page before the tab closes. It comes back as a card when it is due.',
    shot: 'recall',
    alt: 'Cuewise new tab showing a concept card to recall',
    rows: [
      { icon: 'save', name: 'Capture', line: 'Save a line from any page as a card or a quote.' },
      {
        icon: 'brain',
        name: 'Concept cards',
        line: 'Bring it to mind, reveal, grade. Ten starter packs.',
      },
    ],
  },
  {
    id: 'review',
    title: 'See how the day went.',
    text: 'Streaks, focus time and the hours you do your best work.',
    shot: 'insights',
    alt: 'Cuewise Insights with a 17-day streak and a focus heatmap',
    rows: [
      {
        icon: 'chart',
        name: 'Insights',
        line: 'Streaks, trends, and a heatmap of your focus hours.',
      },
      {
        icon: 'bell',
        name: 'Reminders and habits',
        line: 'Nudges you can snooze, and streaks for habits.',
      },
    ],
  },
];

export const MAKE_IT_YOURS: readonly Row[] = [
  {
    icon: 'palette',
    name: 'Themes',
    line: 'Glass over a daily photo or your own, or Purple, Forest and Rose.',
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

export const PRIVACY_POINTS: readonly { icon: IconName; title: string; text: string }[] = [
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
  },
];

export const FIT_CHECK: readonly { title: string; icon: IconName; items: readonly string[] }[] = [
  {
    title: 'A good fit if you want',
    icon: 'check',
    items: [
      'Goals, a timer, reminders and recall in one tab',
      'Everything free, with no paid tier',
      'Your data on your device',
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
