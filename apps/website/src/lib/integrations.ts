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
  /** Alt text for src/assets/integrations/<slug>.webp; absent when there is no real screenshot. */
  shotAlt?: string;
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
    shotAlt:
      "Cuewise new tab with today's goals and a Google Calendar card listing the day's events",
  },
  {
    slug: 'notion',
    name: 'Notion',
    title: 'Notion tasks on your new tab — Cuewise',
    status: 'soon',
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
        q: 'When will Notion be available?',
        a: "There's no date yet. It will arrive in a normal extension update.",
      },
      {
        q: 'Which tables work?',
        a: 'A Notion database with a Complete status or a Done checkbox, so Cuewise knows which tasks are finished.',
      },
      {
        q: 'Do I need an account?',
        a: 'Yes, the optional Cuewise sign-in that also turns on sync. Everything else in Cuewise works without one.',
      },
    ],
  },
];
