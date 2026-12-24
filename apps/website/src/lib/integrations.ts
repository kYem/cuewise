import clips from './clips.json' with { type: 'json' };
import type { ShotName } from './shot-image';

export interface Integration {
  slug: string;
  name: string;
  title: string;
  status: 'live' | 'soon';
  summary: string;
  intro: string;
  steps: string[];
  privacy: string;
  faqs: { q: string; a: string }[];
  /** Absent when there is no real screenshot. */
  shot?: ShotName;
  shotAlt?: string;
  /** Plays in place of the screenshot, which is its poster unless `poster` names another. */
  clip?: { src: string; label: string; poster?: ShotName };
}

export const INTEGRATIONS: readonly Integration[] = [
  {
    slug: 'google-calendar',
    name: 'Google Calendar',
    title: 'Google Calendar on your new tab — Cuewise',
    status: 'live',
    summary: "See today's events under your goals and beside the Pomodoro timer.",
    intro:
      "Connect Google Calendar and your new tab shows today's events, with a line marking the time now. On the Pomodoro page it can sit beside the timer, so you know what's next before you start a session.",
    steps: [
      'Open the widgets menu on your new tab and turn on Calendar.',
      "Click Connect Google Calendar and allow read-only access in Google's window.",
      "Today's events appear under your goals. To see them beside the timer, set Companion to Calendar or Both in the Pomodoro settings.",
    ],
    privacy:
      'Cuewise asks for read-only access, and only when you click Connect. The extension talks to Google directly, so your events never pass through a Cuewise server, and they are kept only on this device. Disconnecting revokes the access.',
    faqs: [
      {
        q: 'Can Cuewise change my calendar?',
        a: "No. It asks Google for read-only access, so it can see your events but can't add, edit or delete them.",
      },
      {
        q: 'Which calendar does it show?',
        a: 'Your primary Google Calendar, for today.',
      },
      {
        q: 'Does it work with Outlook or Apple Calendar?',
        a: 'Not yet. Google Calendar is the only calendar Cuewise connects to today.',
      },
      {
        q: 'How do I disconnect?',
        a: 'Open the menu on the calendar card and choose Disconnect. Cuewise revokes its access and gives back the permission it asked for.',
      },
    ],
    shot: 'integrations/google-calendar',
    shotAlt:
      "Cuewise new tab with today's goals and a Google Calendar card listing the day's events",
    clip: {
      src: clips.calendar,
      poster: 'demo/calendar',
      label:
        "Today's events under the goals on the Cuewise new tab, then beside the timer after clicking Pomodoro",
    },
  },
  {
    slug: 'resend',
    name: 'Resend',
    title: 'Resend inbox notifications on your new tab — Cuewise',
    status: 'live',
    summary: 'New mail from your Resend inbox, on your new tab and as a notification.',
    intro:
      'Connect your Resend account, and Cuewise checks your inboxes every minute while you are at your computer. New mail shows in the Inbox list on your new tab and in the toolbar popup, and each new email gets a notification with its sender and subject.',
    steps: [
      'Create a free Resend account and turn on receiving.',
      'In Cuewise, turn on Cloud Sync, open Settings, then Inbox, and click Connect next to Resend.',
      "On Resend's screen, pick the team and keep Full access. Resend has no read-only access.",
    ],
    privacy:
      "Resend connects through Cuewise's server, which keeps the access Resend grants encrypted and asks Resend for your newest emails. Cuewise keeps only the sender and subject, never the email itself. Disconnecting, or deleting your Cuewise account, ends the access at Resend and deletes it.",
    faqs: [
      {
        q: 'Do I need an account?',
        a: 'Yes, the optional Cuewise sign-in that also turns on sync. It lets one connection work in Chrome and on your Mac.',
      },
      {
        q: 'Which emails show?',
        a: "Unread threads from up to five of your Resend inboxes. Mail you've read in Resend leaves the list.",
      },
      {
        q: 'Can Cuewise send email as me?',
        a: "Resend only offers full access, so the access you grant could send email. Cuewise only reads your inbox list. If that matters to you, connect a separate Resend team that's only for receiving.",
      },
      {
        q: 'How do I disconnect?',
        a: 'Open Settings, then Inbox, and click Disconnect next to Resend.',
      },
    ],
    shot: 'integrations/resend',
    shotAlt:
      'Cuewise new tab in focus view with the Inbox list open, showing three emails from a Resend inbox',
    clip: {
      src: clips['resend-zoom'],
      label:
        'A new email arrives, the Inbox list opens under the mail icon, and the view zooms in on the Resend inbox with the new email at the top',
    },
  },
  {
    slug: 'notion',
    name: 'Notion',
    title: 'Notion tasks on your new tab — Cuewise',
    status: 'live',
    summary: 'Bring the tasks from one Notion table into your new tab.',
    intro:
      "Connect a Notion table and its open tasks show where your goals are, so the list you already keep in Notion is the first thing you see. Tick a task off and it's marked done in Notion too.",
    steps: [
      'Turn on Cloud Sync in Settings. Notion needs the optional Cuewise sign-in.',
      "Click Connect Notion and share one table with Cuewise in Notion's window.",
      'Pick that table, then switch your goals card from My goals to Notion. Its open tasks appear on your new tab.',
    ],
    privacy:
      "Notion connects through Cuewise's server, which keeps your Notion access token encrypted and calls Notion for you. Cuewise can see only what you share with it in Notion, and reads tasks only from the table you pick. Disconnecting, or deleting your Cuewise account, removes the connection.",
    faqs: [
      {
        q: 'Can Cuewise change my Notion pages?',
        a: 'Only to mark a task in your chosen table done or not done when you tick it. It never creates, renames or deletes anything.',
      },
      {
        q: 'Which tables work?',
        a: 'A Notion database with a Complete status or a Done checkbox, so Cuewise knows which tasks are finished.',
      },
      {
        q: 'Do I need an account?',
        a: 'Yes, the optional Cuewise sign-in that also turns on sync. Everything else in Cuewise works without one.',
      },
      {
        q: 'How do I disconnect?',
        a: 'Open Settings, then Integrations, and click Disconnect next to Notion.',
      },
    ],
    shot: 'integrations/notion',
    shotAlt: "Cuewise new tab with the Today's Focus card listing open tasks from a Notion table",
    clip: {
      src: clips['notion-fuji'],
      label:
        'Tasks from a Notion table on the Cuewise new tab; ticking the first one moves it to completed',
    },
  },
];
