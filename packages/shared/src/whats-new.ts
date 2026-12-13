export interface ReleaseNoteItem {
  text: string;
  /** In-app route that shows the change; the new-tab panel links it for the items it lists. */
  tryIt?: { label: string; href: `#${string}` };
}

export interface ReleaseNote {
  version: `${number}.${number}`;
  headline: string;
  /** Absent until the release ships. */
  date?: string;
  items: ReleaseNoteItem[];
}

/** Newest first. The new tab announces the first entry; cuewise.app/whats-new lists the dated ones. */
export const RELEASE_NOTES: readonly [ReleaseNote, ...ReleaseNote[]] = [
  {
    version: '1.32',
    headline: 'Drawn backgrounds and a calmer Insights page',
    items: [
      {
        text: 'A new Drawn background: a calm illustrated landscape, drawn fresh each time and matched to your theme.',
        tryIt: { label: 'Try it', href: '#settings/background' },
      },
      {
        text: 'The Quotes page is a compact list, with undo for hiding and deleting.',
        tryIt: { label: 'Open Quotes', href: '#quotes' },
      },
      {
        text: "Insights is simpler: one card of today's figures, a focus heatmap that starts with your days, and plain messages when there's nothing to show yet.",
        tryIt: { label: 'Open Insights', href: '#insights' },
      },
      {
        text: 'Reminders that came due while you were away open as a calm "Missed" card instead of a pulsing alert.',
      },
      { text: 'Hover a Resend email to mark it read or delete it.' },
      {
        text: 'Every corner widget can switch sides in Settings › Home screen.',
        tryIt: { label: 'Open settings', href: '#settings/home' },
      },
      { text: 'Notification sounds use recorded instruments.' },
      {
        text: 'Mail, weather, Notion goals and the calendar catch up as soon as the network comes back.',
      },
    ],
  },
  {
    version: '1.31',
    headline: 'An inbox on your new tab',
    date: 'December 7, 2026',
    items: [
      {
        text: 'An Inbox widget lists your latest Resend emails, with a notification and a sound for each new one.',
      },
      { text: 'New-mail alerts wait until your Pomodoro work session ends.' },
      { text: 'The toolbar icon counts new mail, and its popup shows new mail and due reminders.' },
      { text: 'Move Quick links, Notes and Inbox to either top corner.' },
      { text: 'Edit your world clock cities right from the world clock.' },
      {
        text: "Backgrounds download at your screen's resolution, so they're sharp on Retina and 4K displays.",
      },
    ],
  },
  {
    version: '1.30',
    headline: 'A clearer Save to Cuewise popup',
    date: 'December 1, 2026',
    items: [
      {
        text: 'The Save to Cuewise popup shows the card you are saving, with the term and definition edited in place.',
      },
      { text: 'Quotes and concept cards are set in Newsreader, a serif.' },
    ],
  },
  {
    version: '1.29',
    headline: 'Seven new background themes',
    date: 'November 25, 2026',
    items: [
      {
        text: 'Seven new background themes: Anime, Japan, Space, Countryside, Cars, AI and Classical.',
      },
      {
        text: 'Pomodoro breaks offer up to three due concept cards beside the timer, with a "Just rest" option.',
      },
      { text: "The weather opens to a 14-day forecast with each day's chance of rain." },
    ],
  },
];

export const LATEST_RELEASE = RELEASE_NOTES[0];

export const WHATS_NEW_MAX_SHOWS = 3;

export type WhatsNewAction = 'show' | 'record' | 'none';

/** Numeric per part, so 1.10 sorts after 1.9. */
function compareVersions(a: string, b: string): number {
  const left = a.split('.').map(Number);
  const right = b.split('.').map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const diff = (left[i] ?? 0) - (right[i] ?? 0);
    if (diff !== 0) {
      return diff;
    }
  }
  return 0;
}

/** `record` marks a user who hasn't onboarded as up to date without announcing anything. */
export function whatsNewAction(params: {
  seenVersion: string | null;
  hasSeenOnboarding: boolean;
  latestVersion: string;
}): WhatsNewAction {
  const { seenVersion, hasSeenOnboarding, latestVersion } = params;
  if (seenVersion !== null && compareVersions(seenVersion, latestVersion) >= 0) {
    return 'none';
  }
  return hasSeenOnboarding ? 'show' : 'record';
}
