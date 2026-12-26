import chapters from './student-chapters.json' with { type: 'json' };

export type StudyMomentKey = 'plan' | 'classes' | 'focus' | 'recall';

export interface StudyMoment {
  key: StudyMomentKey;
  label: string;
  /** The part of Cuewise the clip shows here. */
  part: string;
  line: string;
  /** Seconds into the clip where this moment starts. */
  at: number;
  /** Seconds from its start to a frame that reads on its own when the clip is paused. */
  still: number;
}

export const STUDY_MOMENTS: readonly StudyMoment[] = [
  {
    key: 'plan',
    label: 'Plan',
    part: "Today's list",
    line: 'Break the lab report into steps, and tick them off.',
    at: chapters.plan,
    still: 4.4,
  },
  {
    key: 'classes',
    label: 'Check your classes',
    part: 'Google Calendar',
    line: 'See how long you have before the next one.',
    at: chapters.classes,
    still: 2,
  },
  {
    key: 'focus',
    label: 'Study',
    part: 'Pomodoro',
    line: 'Work for 25 minutes, with your day beside the timer.',
    at: chapters.focus,
    still: 4,
  },
  {
    key: 'recall',
    label: 'Take a break',
    part: 'Flashcards',
    line: 'Go over a card or two, or just rest.',
    at: chapters.recall,
    still: 3.4,
  },
];

export const STUDENTS = {
  path: '/for-students/',
  title: 'Study dashboard for students on your new tab — Cuewise',
  summary:
    "A study dashboard on your new tab: today's tasks, your next class, a Pomodoro timer and flashcards on your breaks.",
  headline: 'Your next study session starts in a new tab.',
  clipLabel:
    "A study session in Cuewise: ticking off a step of a lab report, checking today's classes, starting a 25-minute timer, then answering a flashcard on the break",
  setup: [
    {
      title: "Add this week's work",
      text: "Type a task and press Enter. Give it subtasks and a due date, and it moves into today's list when that day comes.",
    },
    {
      title: 'Show your classes',
      text: 'Turn on Calendar in the widgets menu and connect Google. In the Pomodoro settings, set Companion to Calendar to see it beside the timer.',
    },
    {
      title: 'Pick a sound',
      text: 'On the Pomodoro page, open the sounds panel and choose rain, ocean, forest, cafe, white noise or brown noise.',
    },
    {
      title: 'Start a deck',
      text: 'Choose Concepts in the menu and add the Study Skills pack, or write your own cards. Due cards show up on your breaks.',
    },
  ],
  faqs: [
    {
      q: 'Is it free for students?',
      a: "It's free for everyone, with every feature included and no student plan to apply for. Tasks, the timer, flashcards and Google Calendar all work without a Cuewise account.",
    },
    {
      q: 'Can I make flashcards from my reading?',
      a: 'Yes. Select text on a web page, right-click and save it as a concept. It comes back as a card when it is due.',
    },
    {
      q: 'Can I import my Anki decks?',
      a: 'No. Cuewise has ten starter packs and the cards you write or save yourself. For large decks, Anki is the better tool.',
    },
    {
      q: 'Will it show my whole timetable?',
      a: "It shows today's events from your primary Google Calendar, not a week view or shared calendars. The calendar needs Google Chrome.",
    },
    {
      q: 'Does it block distracting sites?',
      a: 'No. Focus mode clears your new tab down to one goal and the timer, but other sites stay open to you.',
    },
    {
      q: 'Does it work on my phone or tablet?',
      a: 'No. Cuewise runs in Chrome, Edge and Brave on a computer, and is in English only for now.',
    },
  ],
} as const;
