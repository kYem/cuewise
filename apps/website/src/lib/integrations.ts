import clips from './clips.json' with { type: 'json' };
import type { ShotName } from './shot-image';

export interface IntegrationStep {
  title: string;
  text: string;
}

export interface Integration {
  slug: string;
  name: string;
  title: string;
  status: 'live' | 'soon';
  summary: string;
  intro: string;
  steps: readonly IntegrationStep[];
  /** What the connected view shows, and what it leaves out. Both or neither. */
  scope?: { shows: readonly string[]; limits: readonly string[] };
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
      {
        title: 'Turn on Calendar',
        text: 'Open the widgets menu on your new tab and switch Calendar on. A card appears with your goals.',
      },
      {
        title: 'Connect Google',
        text: "Click Connect Google Calendar. Chrome asks for the permission first, then Google asks you to allow read-only access. You don't need a Cuewise account.",
      },
      {
        title: 'Put it where you want it',
        text: 'The view menu on your goals card moves the calendar above or below your goals.',
      },
      {
        title: 'Add it to the timer',
        text: "In the Pomodoro settings, set Companion to Calendar or Both to see what's next beside the timer.",
      },
    ],
    scope: {
      shows: [
        "Today's events from your primary calendar, all-day events included",
        'A line at the time now, with finished events crossed out',
        'A link from each event to Google Calendar',
        'Fresh events when you come back to the tab',
      ],
      limits: [
        'Show a week or month, only today',
        'Show shared or secondary calendars',
        'Add, edit or reply to events',
        'Connect in Microsoft Edge, which lacks the Google sign-in it uses',
      ],
    },
    privacy:
      'Cuewise asks for read-only access, and only when you click Connect. The extension talks to Google directly, so your events never pass through a Cuewise server, and they are kept only on this device. Disconnecting revokes the access.',
    faqs: [
      {
        q: 'Can Cuewise change my calendar?',
        a: "No. It asks Google for read-only access, so it can see your events but can't add, edit or delete them.",
      },
      {
        q: 'Which calendar does it show?',
        a: 'Your primary Google Calendar, for today. Meetings you declined are left out.',
      },
      {
        q: 'Does it work in Edge or Brave?',
        a: "Use Google Chrome for the calendar. Microsoft Edge doesn't support the Google sign-in it uses. Brave needs “Allow Google login for extensions” turned on in its extension settings, and may still block the sign-in. The rest of Cuewise works in both.",
      },
      {
        q: 'Why is an event missing?',
        a: 'Check that it is on your primary calendar, is today, and is not one you declined. If the dot on the card is red, the last sync failed: open the card menu and choose Reconnect.',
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
      {
        title: 'Set up Resend',
        text: 'Create a free Resend account and turn on receiving.',
      },
      {
        title: 'Connect it',
        text: 'In Cuewise, turn on Cloud Sync, open Settings, then Inbox, and click Connect next to Resend.',
      },
      {
        title: 'Allow access',
        text: "On Resend's screen, pick the team and keep Full access. Resend has no read-only access.",
      },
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
      {
        title: 'Check your table',
        text: 'It needs a Status property with a Complete group, which Notion adds by default. If it has no Status property, a checkbox named Done works too.',
      },
      {
        title: 'Sign in to Cuewise',
        text: 'Open Settings, then Account & Sync, and sign in. Notion is one of the few parts of Cuewise that needs an account.',
      },
      {
        title: 'Connect Notion',
        text: "In Settings, open Integrations and click Connect Notion. In Notion's window, tick the table you want to share.",
      },
      {
        title: 'Choose the table',
        text: 'Back in Settings, pick it from the list and click Use this table.',
      },
      {
        title: 'Switch your goals card',
        text: 'Click the icon on your goals card and change it from My goals to Notion. Your open tasks appear.',
      },
    ],
    scope: {
      shows: [
        'Open tasks from one table, with finished ones a click away',
        'A tick that marks the task done in Notion, and unticking that reopens it',
        "The next open task on its own, in the goals card's Focus view",
        'Changes made in Notion, usually within five minutes',
      ],
      limits: [
        'Show due dates, assignees or anything but the task name',
        "Follow your Notion views' filters and sorting, or read past 500 rows",
        'Add or rename tasks',
        'Show whole Notion pages, or more than one table at a time',
      ],
    },
    privacy:
      "Notion connects through Cuewise's server, which keeps your Notion access token encrypted and calls Notion for you. Cuewise can see only what you share with it in Notion, and reads tasks only from the table you pick. Disconnecting, or deleting your Cuewise account, removes the connection.",
    faqs: [
      {
        q: 'Can Cuewise change my Notion pages?',
        a: 'Only to mark a task in your chosen table done or not done when you tick it. It never creates, renames or deletes anything.',
      },
      {
        q: 'Which tables work?',
        a: 'A Notion database whose Status property has a Complete group, so Cuewise knows which tasks are finished. If the database has no Status property, a checkbox named Done works too.',
      },
      {
        q: 'Why is my table not in the list?',
        a: "Cuewise only sees tables you ticked in Notion's window. In Settings, then Integrations, disconnect Notion, connect it again and tick the table.",
      },
      {
        q: 'Can I keep my Cuewise goals too?',
        a: 'Yes. The goals card shows one source at a time, and you can switch between My goals and Notion whenever you like. Neither list is changed.',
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
