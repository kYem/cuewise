import shots from './shots.json' with { type: 'json' };

export interface FeaturePoint {
  title: string;
  text: string;
}

export interface Feature {
  slug: string;
  name: string;
  title: string;
  summary: string;
  intro: string;
  /** File name in src/assets/demo/, without the extension; absent when there is no real screenshot. */
  shot?: string;
  shotAlt?: string;
  /** The features page's card image, when it is on the assets bucket instead of in src/assets/demo/. */
  cardShot?: { src: string; width: number; height: number };
  /** True when src/pages/features/<slug>.astro lays the page out instead of the shared template. */
  ownPage?: boolean;
  points: readonly FeaturePoint[];
  faqs: readonly { q: string; a: string }[];
}

export const FEATURES: readonly Feature[] = [
  {
    slug: 'to-do-list',
    name: 'New tab to-do list',
    title: 'To-do list on your new tab — Cuewise',
    summary: "Today's tasks and their subtasks, in front of you every time you open a tab.",
    intro:
      'Cuewise puts a to-do list on your new tab. Write down what matters today, and see it every time you open one.',
    cardShot: shots['todo-card'],
    ownPage: true,
    points: [
      {
        title: 'Type it, press Enter',
        text: 'Your task is on the list. Tick it off, reorder it or click the text to change it, all without leaving the new tab.',
      },
      {
        title: 'Break big tasks down',
        text: 'Add subtasks and see how many are done. Tick the last one and the whole task is ticked too.',
      },
      {
        title: 'Plan for later',
        text: "Give a task a due date and it moves into today's list when that day comes.",
      },
      {
        title: 'Work towards something',
        text: 'Link tasks to a bigger goal with its own deadline, and watch its progress grow.',
      },
    ],
    faqs: [
      {
        q: 'Is the to-do list free?',
        a: 'Yes. Every Cuewise feature is free, and the to-do list works without an account.',
      },
      {
        q: 'What happens to tasks I did not finish?',
        a: 'A task with a due date moves to today when that day comes, unless you turn that off. Other tasks stay on the day you added them. Choose “Show unfinished” to see the last 14 days and move any of them to today.',
      },
      {
        q: 'Where are my tasks stored?',
        a: 'In your browser, on your device. Sync between devices is optional and encrypted.',
      },
      {
        q: 'Can I use my Notion tasks instead?',
        a: 'Yes. Sign in, connect Notion and choose a table, and your tasks from it appear on the new tab.',
      },
      {
        q: 'What can it not do?',
        a: 'Tasks do not repeat, though reminders do. There is no Todoist or Google Tasks import, and Cuewise is for Chrome, Edge and Brave on a computer, not Firefox or phones.',
      },
    ],
  },
  {
    slug: 'pomodoro',
    name: 'Pomodoro timer',
    title: 'Pomodoro timer on your new tab — Cuewise',
    summary: 'A Pomodoro timer with soundscapes that lives on every new tab.',
    intro:
      'Start a 25-minute session from any new tab, then take a 5-minute break. Every fourth break is a longer one. Pick a soundscape, and pop the timer out so it floats over the tab you are working in.',
    shot: 'pomodoro',
    shotAlt: 'Cuewise Pomodoro timer paused at 24:16 beside a quote',
    points: [
      {
        title: 'Your rhythm',
        text: 'Work sessions from 1 to 60 minutes, breaks from 1 to 30, and a long break after as many sessions as you like. Breaks can start on their own.',
      },
      {
        title: 'Six soundscapes',
        text: 'Rain, ocean, forest, cafe, white noise and brown noise, or a focus playlist from YouTube.',
      },
      {
        title: 'Pop it out',
        text: 'The timer opens in a small floating window, so you can see it while you work in another tab.',
      },
      {
        title: 'Review on breaks',
        text: 'A break can offer up to three concept cards that are due, so you rest and review at once.',
      },
    ],
    faqs: [
      {
        q: 'Is the Pomodoro timer free?',
        a: 'Yes. Every Cuewise feature is free, with no paid tier and no account.',
      },
      {
        q: 'Can I change the 25 and 5 minute lengths?',
        a: 'Yes. Set work, break and long-break lengths in the Pomodoro settings, and how many sessions come before a long break.',
      },
      {
        q: 'Does the timer keep running if I close the tab?',
        a: 'Yes. It keeps counting while the tab is closed and picks up at the right time on the next new tab you open.',
      },
      {
        q: 'Can I see beside the timer what is next on my calendar?',
        a: 'Yes. Connect Google Calendar and set the companion beside the timer to Calendar or Both.',
      },
    ],
  },
  {
    slug: 'spaced-repetition',
    name: 'Spaced repetition',
    title: 'Spaced repetition flashcards in your new tab — Cuewise',
    summary: 'Concept cards that come back on a spaced-repetition schedule, right on your new tab.',
    intro:
      "Save an idea as a concept card and Cuewise brings it back on your new tab when it's due. Bring the answer to mind, reveal it, and grade yourself. Each grade sets when you see the card next.",
    shot: 'recall',
    shotAlt: 'Cuewise new tab showing a concept card to recall',
    points: [
      {
        title: 'Again, Good, Easy',
        text: 'Again brings a card back in ten minutes. Good spaces it out from a day to six days and further. Easy jumps further still.',
      },
      {
        title: 'Ten starter packs',
        text: 'Begin with packs like Cognitive Biases, Study Skills, World Geography or Computer Science Basics, or write your own cards.',
      },
      {
        title: 'Capture from any page',
        text: 'Select text on a page, right-click, and save it as a concept. It comes back as a card when it is due.',
      },
      {
        title: 'Never lost',
        text: 'Intervals stop at about a year, so even cards you know well keep coming back.',
      },
    ],
    faqs: [
      {
        q: 'Is this like Anki?',
        a: 'It uses the same idea: cards you recall well come back less often. The difference is that Cuewise shows them on your new tab, so you review without opening another app.',
      },
      {
        q: 'Do I have to review every day?',
        a: 'No. Due cards wait on your new tab until you get to them, and you can always skip one.',
      },
      {
        q: 'Can I make my own cards?',
        a: 'Yes. Write a card from the Concepts page, or save one from any web page with right-click.',
      },
    ],
  },
  {
    slug: 'focus-mode',
    name: 'Focus mode',
    title: 'Focus mode for your new tab — Cuewise',
    summary: 'One goal, one timer and a quiet photo, with nothing else on screen.',
    intro:
      'Press F on your new tab and everything else steps aside: the goal you are working on, the timer and a calm background photo. Press Escape to come back.',
    shot: 'focus',
    shotAlt: 'Cuewise Focus mode with one goal and a full-screen timer',
    points: [
      {
        title: 'One goal',
        text: 'The goal you picked for now sits in the middle of the screen, so you know what this session is for.',
      },
      {
        title: 'The timer, big',
        text: 'Your Pomodoro session runs full screen, with the time left easy to read from across the room.',
      },
      {
        title: 'In and out by keyboard',
        text: 'F opens Focus mode from the new tab, and Escape closes it.',
      },
    ],
    faqs: [
      {
        q: 'Does Focus mode block websites?',
        a: 'No. It clears your new tab of everything but your goal and timer. It does not block other sites.',
      },
      {
        q: 'Which photo does it show?',
        a: 'The background photo of the day, from the category you picked in settings.',
      },
    ],
  },
  {
    slug: 'reminders',
    name: 'Reminders and habits',
    title: 'Reminders and habits on your new tab — Cuewise',
    summary: 'Reminders you can snooze, repeating nudges, and streaks for habits.',
    intro:
      'Set a reminder for a time, or one that repeats daily, weekly, monthly or every so many minutes. Cuewise shows a notification when it is due, and keeps a streak for the habits you track.',
    points: [
      {
        title: 'Repeat the way you need',
        text: 'Daily, weekly or monthly, or every 30, 45, 60 or 90 minutes within the hours you choose.',
      },
      {
        title: 'Snooze',
        text: 'Not now? Snooze a reminder for five minutes and it comes back.',
      },
      {
        title: 'Ready-made habits',
        text: 'Start from templates like Drink Water, Stretch Break, Eye Rest, Daily Standup or Weekly Review.',
      },
      {
        title: 'Streaks',
        text: 'Each habit keeps a streak and a year of history, so you can see how often you kept it.',
      },
    ],
    faqs: [
      {
        q: 'Do reminders work when no new tab is open?',
        a: 'Yes. Reminders fire from the extension in the background and show as a system notification.',
      },
      {
        q: 'Can a reminder nag me every hour during work?',
        a: 'Yes. Make it repeat every 60 minutes and set the hours it is active, such as 9 to 5.',
      },
    ],
  },
];
