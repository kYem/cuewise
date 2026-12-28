import type { OpeningScene, Scene } from './scenes';
import type { ShotName } from './shot-image';

export interface Feature {
  slug: string;
  name: string;
  title: string;
  summary: string;
  headline: string;
  lede: string;
  /** The features index shows this. Absent when there is no real screenshot. */
  shot?: ShotName;
  shotAlt?: string;
  opening: OpeningScene;
  scenes: readonly Scene[];
  faqs: readonly { q: string; a: string }[];
}

export const FEATURES: readonly Feature[] = [
  {
    slug: 'to-do-list',
    name: 'New tab to-do list',
    title: 'To-do list on your new tab — Cuewise',
    summary: "Today's tasks and their subtasks, in front of you every time you open a tab.",
    shot: 'todo',
    shotAlt:
      "Cuewise new tab with Today's Focus: three tasks, one of them open to show three subtasks and due tomorrow",
    headline: 'A to-do list on every new tab.',
    lede: 'Write down what matters today, and see it every time you open a tab.',
    opening: {
      clip: 'to-do-list/add',
      shows:
        'A task is typed into the Cuewise new tab and added to the list, then another is ticked off',
    },
    scenes: [
      {
        clip: 'to-do-list/steps',
        shows: 'A task opens to show three subtasks, and the second is ticked',
        title: 'Break big tasks down.',
        text: 'Add subtasks and see how many are done. Tick the last one and the whole task is ticked too.',
      },
      {
        clip: 'to-do-list/goal',
        shows: 'The Goals view shows a goal with a deadline and the tasks linked to it',
        title: 'Work towards something.',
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
    shot: 'demo/pomodoro',
    shotAlt: 'Cuewise Pomodoro timer paused at 24:16 beside a quote',
    headline: 'A Pomodoro timer on every new tab.',
    lede: 'Open a tab and press start. There is no app to remember to open.',
    opening: {
      clip: 'pomodoro/start',
      shows: 'The Cuewise Pomodoro timer is started and counts down from 25 minutes',
    },
    scenes: [
      {
        clip: 'pomodoro/rhythm',
        shows: 'The session lengths open and Deep work is chosen, setting the timer to 50 minutes',
        title: 'Set your own rhythm.',
        text: 'Classic 25 and 5, deep work at 50 and 10, a quick 15, or any lengths you choose.',
      },
      {
        clip: 'pomodoro/sound',
        shows: 'The sounds panel opens beside the timer, and Rain is switched on, then Forest',
        title: 'Put rain on.',
        text: 'Or ocean, forest, a cafe, white or brown noise. It plays while the timer runs.',
      },
      {
        clip: 'pomodoro/popout',
        shows: 'The timer pops out into a small floating window that keeps counting',
        title: 'Keep it in view.',
        text: 'Pop the timer out and it floats over whatever tab you are working in.',
      },
      {
        clip: 'pomodoro/break',
        shows: 'On a five-minute break, a flashcard is revealed and graded Good',
        title: 'Rest, and keep one thing.',
        text: 'A break can bring back a flashcard that is due. Or you can just rest.',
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
    shot: 'demo/recall',
    shotAlt: 'Cuewise new tab showing a concept card to recall',
    headline: 'Flashcards that come back on your new tab.',
    lede: 'Save an idea as a card. Cuewise brings it back when it is due, a little later each time.',
    opening: {
      clip: 'spaced-repetition/recall',
      shows: 'A flashcard on the Cuewise new tab is revealed and graded Good',
      textAt: 'top',
    },
    scenes: [
      {
        clip: 'spaced-repetition/packs',
        shows: 'The starter packs open and one is added to the deck',
        title: 'Start with a pack.',
        text: 'Ten starter packs, like Study Skills, Cognitive Biases and World Geography. Or write your own cards.',
      },
      {
        clip: 'pomodoro/break',
        shows: 'On a five-minute break, a flashcard is revealed and graded Good',
        title: 'Review on a break.',
        text: 'A Pomodoro break can bring back a card or two that is due, so you rest and review at once.',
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
    shot: 'demo/focus',
    shotAlt: 'Cuewise Focus mode with one goal and a full-screen timer',
    headline: 'One goal and a timer. Nothing else.',
    lede: 'Press F on your new tab and everything else steps aside. Press Escape to come back.',
    opening: {
      clip: 'focus-mode/enter',
      shows: 'The Cuewise new tab clears to one goal and a large timer',
      textAt: 'top',
    },
    scenes: [
      {
        clip: 'focus-mode/run',
        shows: 'In Focus mode the timer is started and counts down, full screen',
        title: 'The timer, big.',
        text: 'Your session runs full screen, with the time left easy to read from across the room.',
        textAt: 'top',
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
    headline: 'Reminders and habits on your new tab.',
    lede: 'Set a reminder for a time, or one that repeats. Cuewise tells you when it is due.',
    opening: {
      clip: 'reminders/list',
      shows: 'The reminders list opens on the Cuewise new tab, with one reminder due now',
      textAt: 'top',
    },
    scenes: [
      {
        clip: 'reminders/due',
        shows: 'A reminder that is due is snoozed for fifteen minutes',
        textAt: 'top',
        title: 'Snooze what can wait.',
        text: 'Not now? Snooze a reminder for 5, 15 or 30 minutes and it comes back.',
      },
      {
        clip: 'reminders/habits',
        shows: 'The Add Reminder window lists ready-made habits, and Drink Water is chosen',
        title: 'Start from a habit.',
        text: 'Templates like Drink Water, Stretch Break and Weekly Review. Each habit keeps a streak.',
        textAt: 'top',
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
