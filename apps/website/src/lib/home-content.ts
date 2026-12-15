import clips from './clips.json' with { type: 'json' };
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
  | 'palette'
  | 'music'
  | 'grid'
  | 'calendar'
  | 'list'
  | 'tag'
  | 'user'
  | 'code'
  | 'globe';

export type BackgroundCategory = 'ocean' | 'forest' | 'mountains';

export const BACKGROUND_ALTS: Record<BackgroundCategory, string> = {
  ocean: 'Cuewise new tab over a photo of ocean waves',
  forest: 'Cuewise new tab over a photo of a misty, sunlit forest',
  mountains: 'Cuewise new tab over a photo of snowy mountains above a forested valley',
};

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
    alt: BACKGROUND_ALTS.ocean,
  },
];

export const HERO_FACTS = 'Free · No account · Open source';

export const HERO_PHOTO = {
  alt: 'Snow-capped mountains above a river valley',
  credit: 'Photo by Kalen Emsley on Unsplash',
  href: 'https://unsplash.com/@kalenemsley',
} as const;

export const BROWSER_SUPPORT =
  'Chrome, Edge and Brave today · Firefox coming soon · English only for now';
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

export interface Connection {
  id: string;
  name: string;
  title: string;
  text: string;
  clip: string;
  alt: string;
}

export const CONNECTIONS: readonly Connection[] = [
  {
    id: 'resend',
    name: 'Resend',
    title: 'Know when mail lands.',
    text: 'Connect your Resend inbox, and new mail shows on your new tab, in the toolbar, and as a notification.',
    clip: clips['new-mail'],
    alt: 'A new email arrives on the Cuewise new tab, and clicking Inbox lists it above three others from a Resend inbox',
  },
  {
    id: 'google-calendar',
    name: 'Google Calendar',
    title: "See what's next.",
    text: "Connect Google Calendar, and today's events sit under your goals and beside the Pomodoro timer.",
    clip: clips.calendar,
    alt: "Today's events under the goals on the Cuewise new tab, then beside the timer after clicking Pomodoro",
  },
  {
    id: 'notion',
    name: 'Notion',
    title: 'Your Notion list, first.',
    text: "Connect a Notion table, and its open tasks show where your goals are. Tick one off and it's done in Notion too.",
    clip: clips.notion,
    alt: 'Tasks from a Notion table on the Cuewise new tab; ticking the first one moves it to completed',
  },
];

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
