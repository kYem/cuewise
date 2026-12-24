import type { Crop } from './types';

export const CHECKED = 'December 2026';
export const STILL_FREE = 'Still free, still open source, still no account.';
export const US_PERMISSIONS =
  'Storage, notifications, alarms, context menu, active-tab, scripting, idle and offscreen access, plus Unsplash and cuewise.app';

export const CROPS = {
  today: { x: 380, y: 120, width: 680 },
  pomodoro: { x: 300, y: 110, width: 760 },
  focus: { x: 400, y: 150, width: 640 },
  recall: { x: 420, y: 375, width: 580 },
  insights: { x: 96, y: 180, width: 780 },
} satisfies Record<string, Crop>;
