/** The photos the scene clips are recorded over, with the credit each page shows. */
export const PHOTOS = {
  kluane: { by: 'Kalen Emsley', user: 'kalenemsley' },
  yosemite: { id: 'photo-1426604966848-d7adac402bff', by: 'Adam Kool', user: 'adamkool' },
  skye: { id: 'photo-1470071459604-3b5ec3a7fe05', by: 'v2osk', user: 'v2osk' },
  forest: {
    id: 'photo-1448375240586-882707db888b',
    by: 'Sebastian Unrau',
    user: 'sebastian_unrau',
  },
  ocean: { id: 'photo-1505142468610-359e7d316be0', by: 'Shifaaz Shamoon', user: 'sotti' },
  fuji: { id: 'photo-1525635569544-610f9540664a', by: 'Daniel Hehn', user: 'katzenbus' },
} as const satisfies Record<string, { id?: string; by: string; user: string }>;

export type PhotoName = keyof typeof PHOTOS;

export const SCENE_PHOTOS = {
  'pomodoro/start': 'kluane',
  'pomodoro/rhythm': 'skye',
  'pomodoro/sound': 'forest',
  'pomodoro/popout': 'fuji',
  'pomodoro/break': 'ocean',
  'to-do-list/add': 'yosemite',
  'to-do-list/steps': 'forest',
  'to-do-list/goal': 'ocean',
  'spaced-repetition/recall': 'skye',
  'spaced-repetition/packs': 'yosemite',
  'focus-mode/enter': 'fuji',
  'focus-mode/run': 'kluane',
  'reminders/due': 'ocean',
  'reminders/list': 'skye',
  'reminders/habits': 'forest',
  'google-calendar/today': 'yosemite',
  'google-calendar/timer': 'kluane',
  'notion/tasks': 'fuji',
  'resend/mail': 'forest',
} as const satisfies Record<string, PhotoName>;

export type SceneName = keyof typeof SCENE_PHOTOS;
