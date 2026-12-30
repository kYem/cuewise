// Quote categories
export type QuoteCategory =
  | 'inspiration'
  | 'learning'
  | 'productivity'
  | 'mindfulness'
  | 'success'
  | 'creativity'
  | 'resilience'
  | 'leadership'
  | 'health'
  | 'growth';

// Quote interface
export interface Quote {
  id: string;
  text: string;
  author: string;
  category: QuoteCategory;
  isCustom: boolean;
  isFavorite: boolean;
  isHidden: boolean;
  viewCount: number;
  lastViewed?: string; // ISO date string
  source?: string; // Book, URL, or other reference
  sourceUrl?: string; // absolute http(s) page the quote was captured from
  notes?: string; // Personal notes about the quote
  collectionIds?: string[]; // Collections this quote belongs to
}

// Quote collection for organizing quotes
export interface QuoteCollection {
  id: string;
  name: string;
  description?: string;
  createdAt: string; // ISO date string
  updatedAt?: string; // ISO date string
}

// Goal type - 'task' (default) or 'objective' for longer-term goals
export type GoalType = 'task' | 'objective';

// Subtask - lightweight checklist item embedded within a task
export interface Subtask {
  id: string;
  text: string;
  completed: boolean;
}

// Goal interface - supports both daily tasks and objectives
export interface Goal {
  id: string;
  text: string;
  completed: boolean;
  createdAt: string; // ISO date string
  date: string; // YYYY-MM-DD (assignment date - the day this task belongs to)

  // Optional type - defaults to 'task' if not set (backward compatible)
  type?: GoalType;

  // Task-specific (optional)
  parentId?: string; // Links task to parent objective
  transferCount?: number; // Number of times goal was transferred to next day
  dueDate?: string; // YYYY-MM-DD deadline (distinct from date which is assignment date)
  sortOrder?: number; // Position within its list, 0-based
  subtasks?: Subtask[]; // Embedded checklist items within a task

  // Objective-specific (optional)
  description?: string; // Longer description for objectives
}

// Goal progress information
export interface GoalProgress {
  total: number;
  completed: number;
  percent: number;
  tasks: Goal[];
  daysRemaining: number | null;
  isOverdue: boolean;
}

// Reminder category for templates and context-aware suggestions
export type ReminderCategory = 'health' | 'productivity' | 'personal';

// Reminder frequency for recurring reminders and templates
export type ReminderFrequency = 'daily' | 'weekly' | 'monthly' | 'interval';

/**
 * The daily window an interval reminder may fire in, local `HH:MM`. An `end` at or before
 * `start` crosses midnight and counts toward the day it opened. `days`: 0 = Sunday; none = all.
 */
export interface ReminderActiveHours {
  start: string;
  end: string;
  days?: number[];
}

// Recurrence cadence. The union ties intervalMinutes to the 'interval' arm: an
// interval cadence always carries it; calendar cadences never do.
export type ReminderRecurrence =
  | { frequency: 'daily' | 'weekly' | 'monthly' }
  | {
      frequency: 'interval';
      intervalMinutes: number;
      activeHours?: ReminderActiveHours;
      /** Once this many are marked done in a day, it stays quiet until the next day's window. */
      dailyTarget?: number;
    };

// Reminder interface
export interface Reminder {
  id: string;
  text: string;
  dueDate: string; // ISO date string
  completed: boolean;
  notified: boolean;
  recurring?: ReminderRecurrence;
  paused?: boolean; // true when a recurring reminder is paused (won't fire)
  /** Times marked done on `date` (local YYYY-MM-DD), toward an interval's daily target. */
  doneToday?: { date: string; count: number };
  // Context-aware suggestions
  category?: ReminderCategory; // Optional category for suggestions
  completedAt?: string; // ISO timestamp when marked complete (for suggestions)
}

/** Times an interval habit was done on one day; per-day entities keep sync conflicts to that day. */
export interface HabitDay {
  id: string; // `${reminderId}:${date}`
  reminderId: string;
  date: string; // YYYY-MM-DD, the day the habit's window opened
  count: number;
}

// Reminder template for quick creation
export interface ReminderTemplate {
  id: string;
  name: string;
  text: string;
  defaultTime: string; // HH:MM format (e.g., "09:00")
  frequency: ReminderFrequency;
  category: ReminderCategory;
  intervalMinutes?: number; // for 'interval' templates
  activeHours?: ReminderActiveHours;
  dailyTarget?: number;
}

// Pomodoro session interface
export interface PomodoroSession {
  id: string;
  startedAt: string; // ISO date string
  completedAt?: string; // ISO date string
  interrupted: boolean;
  duration: number; // minutes (25 for work, 5 for break, 15 for long break)
  type: 'work' | 'break' | 'longBreak';
  goalId?: string; // Optional goal this session is associated with
}

// Posture tracking (macOS): a derived reading from the on-device posture sidecar.
// This is the integration contract — it mirrors PostureKit's `PostureSample` Swift
// struct verbatim. Never an image; only numbers. Optional metrics are absent when
// no face is detected (the Swift encoder omits nil keys).
export type PostureStatus = 'good' | 'mild' | 'poor' | 'absent';

export interface PostureSample {
  id: string;
  timestamp: string; // ISO-8601
  status: PostureStatus;
  present: boolean; // Was a face detected this tick?
  screenDistanceRatio?: number; // Face height / frame height; larger = closer
  neckDeviation?: number; // Signed deviation of the tech-neck metric from baseline (0 = baseline)
  headTiltDegrees?: number; // Head roll; chronic lean
}

// The sidecar's sample cadence — converts stat counts into tracked time. Keep
// in sync with `sampleInterval` (posture-sidecar main.swift), the real source.
export const POSTURE_SAMPLE_INTERVAL_SECONDS = 2;

// One local calendar day of posture tracking, rolled up by status. Raw samples
// are never persisted — they arrive every 2s, up to ~43k/day.
export interface PostureDailyStat {
  date: string; // YYYY-MM-DD (local)
  counts: Record<PostureStatus, number>;
}

// Customization types
export type ColorTheme = 'purple' | 'forest' | 'rose' | 'glass';
export type LayoutDensity = 'compact' | 'comfortable' | 'spacious';
export type SettingsLogLevel = 'none' | 'error' | 'warn' | 'info' | 'debug';
export type GoalViewMode = 'full' | 'compact' | 'focus';

/** Which list Today's Focus shows: the user's own goals or the connected Notion table. */
export type GoalsSource = 'cuewise' | 'notion';

// Where the calendar sits relative to goals when it's shown on the new tab.
export type NewTabCalendarPosition = 'above' | 'below';
export type TimeFormat = '12h' | '24h';
export type QuoteDisplayMode = 'normal' | 'compact' | 'bottom' | 'hidden';
export type ReminderPanelLayout = 'composed' | 'agenda';
export type FocusPosition = 'top' | 'center' | 'bottom';
export type TimerMode = 'pomodoro' | 'timer' | 'stopwatch';
// What shows beside the Pomodoro timer
export type PomodoroCompanion = 'quote' | 'calendar' | 'both';

export const NOTIFICATION_SOUND_IDS = ['none', 'chime', 'bell', 'digital', 'gentle'] as const;
export type NotificationSoundType = (typeof NOTIFICATION_SOUND_IDS)[number];

export const INBOX_SOUND_IDS = [...NOTIFICATION_SOUND_IDS, 'arrival'] as const;
export type InboxSoundType = (typeof INBOX_SOUND_IDS)[number];

// Focus mode image categories for Unsplash backgrounds; order is the settings picker's order
export const FOCUS_IMAGE_CATEGORY_IDS = [
  'festive',
  'nature',
  'forest',
  'ocean',
  'mountains',
  'minimal',
  'dark',
  'countryside',
  'cars',
  'ai',
  'classical',
  'anime',
  'drawn',
  'japan',
  'space',
] as const;
export type FocusImageCategory = (typeof FOCUS_IMAGE_CATEGORY_IDS)[number];

// YouTube playlist for Pomodoro music
export interface YoutubePlaylist {
  id: string; // Unique ID (generated for custom, fixed for curated)
  name: string; // Display name
  playlistId: string; // YouTube playlist ID (e.g., "PLrAXtmErZgOeiKm4sgNOknGvNjby9efdf")
  thumbnailUrl?: string; // Optional thumbnail URL
  firstVideoId?: string; // First video ID for embedding (YouTube requires video ID + list for embeds)
  isCustom: boolean; // User-added vs pre-built curated playlist
}

// YouTube video progress for timestamp memory
export interface VideoProgress {
  videoId: string; // YouTube video ID
  timestamp: number; // Playback position in seconds
  updatedAt: string; // ISO timestamp of last update
}

// YouTube playlist progress (tracks current video and timestamps)
export interface PlaylistProgress {
  playlistId: string; // YouTube playlist ID
  currentVideoId?: string; // Currently playing video ID
  videoProgress: VideoProgress[]; // Timestamps for videos in this playlist
}

// Sound source type (mutually exclusive - only one can play at a time)
export type SoundSource = 'none' | 'ambient' | 'youtube';

// Soundscape tile configuration for the sounds panel
export interface SoundscapeTile {
  id: string; // Matches AmbientSoundType (e.g., 'rain', 'ocean')
  name: string; // Display name
  icon: string; // Lucide icon name
}

// Quick link shortcut tile (pinned site on the new tab)
export interface QuickLink {
  id: string;
  title: string;
  url: string; // normalized absolute URL (http/https)
}

// Spaced-repetition (SM-2) schedule state for a concept card
export interface ConceptSchedule {
  dueDate: string; // yyyy-MM-dd — when the card next surfaces
  interval: number; // days until next review (0 = new/relearning)
  easeFactor: number; // SM-2 EF, starts 2.5, floor 1.3
  repetitions: number; // consecutive non-"again" reviews
  lapses: number; // times graded "again"
  relearnAt?: string; // ISO; after "again", not due again until this passes
  lastReviewedAt?: string; // ISO timestamp of the last grade
}

// A user-created concept/definition card reviewed via active recall
export interface ConceptCard {
  id: string;
  term: string; // the prompt, e.g. "Saga pattern"
  definition: string; // the reveal/answer
  details?: string; // optional "how it works" / example
  tags?: string[]; // optional learning-topic grouping
  source?: string; // optional reference
  sourceUrl?: string; // absolute http(s) page the card was captured from
  isFavorite?: boolean; // starred from the recall toolbar
  createdAt: string; // ISO
  schedule: ConceptSchedule;
}

// One day in the 7-day due forecast (index 0 = today, which also carries overdue)
export interface ConceptDueForecastDay {
  date: string; // YYYY-MM-DD
  count: number; // cards due that day
}

// Aggregate stats for a deck of concept cards (Insights view), derived from each
// card's schedule. newCount + learning + mastered === total.
export interface ConceptStats {
  total: number;
  due: number; // dueDate <= today (incl. overdue); equals dueForecast[0].count
  newCount: number; // never reviewed
  learning: number; // reviewed, interval < 21d (includes relearning)
  mastered: number; // interval >= 21d
  retentionPct: number | null; // 0-100 over reviewed cards; null when none reviewed
  avgEase: number | null; // mean ease over reviewed cards; null together with retentionPct
  needsAttention: ConceptCard[]; // lapses >= 2, sorted desc
  dueForecast: ConceptDueForecastDay[]; // 7 days starting today
}

export type ConceptGrade = 'again' | 'good' | 'easy';

// How often a due concept surfaces in the blended rotation ("1 in N tabs" feel)
export type ConceptCadence = 'every' | 'third' | 'ten' | 'off';
// Calm occasional nudge vs an explicit "N due today" review pile
export type ConceptFraming = 'ambient' | 'queue';
// A card's difficulty bucket for the deck UI (derived by getConceptDifficulty)
export type ConceptDifficulty = 'new' | 'struggling' | 'solid' | 'strong';

// One card inside a starter template pack — just the content; the id, createdAt,
// and review schedule are minted when the user adds the pack to their deck.
export interface ConceptTemplateCard {
  term: string;
  definition: string;
  details?: string; // optional "how it works" / example
}

// A curated topic pack (~10 cards) for one-click deck seeding, e.g. "System
// Design". Every card in the pack is tagged with `tag` on import.
export interface ConceptTemplate {
  id: string;
  name: string; // display name, e.g. "System Design"
  description: string; // one-line summary of the pack
  tag: string; // learning-topic tag applied to every card on import
  cards: ConceptTemplateCard[];
}

// Google Calendar (read-only) — shown beside the Pomodoro timer.
// Discriminated on `allDay` so the two time representations can't be confused:
// timed events carry full ISO datetimes (safe for `new Date(...)`), all-day
// events carry date-only YYYY-MM-DD strings (UTC-parsed — never feed them to
// `new Date()` as instants). Callers must narrow on `allDay` before reading the
// time fields, which makes that mistake unrepresentable.
interface CalendarEventBase {
  id: string;
  title: string;
  color?: string; // accent color (hex) for the strip
  htmlLink?: string; // link to the event in Google Calendar
}
export interface TimedCalendarEvent extends CalendarEventBase {
  allDay: false;
  start: string; // ISO datetime
  end: string; // ISO datetime
}
export interface AllDayCalendarEvent extends CalendarEventBase {
  allDay: true;
  startDate: string; // YYYY-MM-DD
  endDate: string; // YYYY-MM-DD (exclusive)
}
export type CalendarEvent = TimedCalendarEvent | AllDayCalendarEvent;

// Persisted calendar connection + cached events
export interface CalendarState {
  connected: boolean;
  events: CalendarEvent[];
  lastSync: string | null; // ISO timestamp of the last fetch
}

// Weather (ENG-18). 'auto' is resolved client-side, so the server never guesses units
// from request headers.
// Listed as values, not a bare union, so runtime validators can check membership instead
// of asserting a narrowing they never verified.
export const WEATHER_UNITS = ['metric', 'imperial'] as const;
export type WeatherUnits = (typeof WEATHER_UNITS)[number];
export type WeatherUnitsPreference = 'auto' | WeatherUnits;

// Which floating cluster a chip joins on the new tab.
export type CornerPosition = 'left' | 'right';
export type WeatherPosition = CornerPosition;

// World clock (ENG-23). `timezone` is IANA and may be one this engine doesn't know, when synced
// from a newer one — readers go through readZoneClock, which returns null instead of throwing.
export interface WorldClockZone {
  id: string;
  label: string;
  timezone: string;
}

export type WorldClockPosition = CornerPosition;

// `timezone` is the location's own IANA zone — all "today" arithmetic uses it, never the
// device's, so a location abroad shows its own day.
export interface WeatherLocation {
  id: string;
  name: string;
  admin1: string | null; // region/state, when the provider knows one
  country: string;
  countryCode: string;
  latitude: number;
  longitude: number;
  timezone: string;
}

// The proxy maps WMO codes onto these so a provider swap never reaches client code.
export const WEATHER_CONDITION_KINDS = [
  'clear',
  'partly-cloudy',
  'cloudy',
  'fog',
  'drizzle',
  'rain',
  'snow',
  'thunderstorm',
  'unknown',
] as const;
export type WeatherConditionKind = (typeof WEATHER_CONDITION_KINDS)[number];

export interface WeatherHour {
  time: string; // ISO local time in the location's zone, no offset suffix
  temperature: number;
  condition: WeatherConditionKind;
  // Per-hour, from the day's sunrise/sunset: the strip would otherwise draw a sun beside
  // every clear night hour.
  isDay: boolean;
}

export interface WeatherCurrent {
  temperature: number;
  // Null when the provider omitted it. Defaulting to `temperature` would render an
  // invented "feels like" exactly like a measured one — the same fabrication the proxy
  // refuses for the daily high and low.
  apparentTemperature: number | null;
  condition: WeatherConditionKind;
  isDay: boolean;
}

export interface WeatherDayRange {
  high: number;
  low: number;
}

export interface WeatherDay extends WeatherDayRange {
  date: string; // Local calendar date in the location's zone, YYYY-MM-DD
  condition: WeatherConditionKind;
  precipitationProbability?: number; // Peak hourly probability as a percentage
}

// `hours` is one or two whole local days, not a sample: sampling depends on the current minute,
// which would make every edge-cached response stale a minute after it was stored.
export interface WeatherForecast {
  units: WeatherUnits;
  timezone: string; // IANA zone the provider resolved for these coordinates
  current: WeatherCurrent;
  high: number;
  low: number;
  // Optional so a reading cached before this field existed — or one from a proxy not yet
  // redeployed — still validates instead of blanking the widget until the next fetch.
  tomorrow?: WeatherDayRange;
  hours: WeatherHour[];
  // Optional for the same two reasons as `tomorrow`; without it the popover offers no expand.
  daily?: WeatherDay[];
}

export interface WeatherSnapshot extends WeatherForecast {
  location: WeatherLocation;
}

// Its own storage key rather than a Settings field, which makes the location device-local
// by construction (mirroring CALENDAR): a travelling laptop shows where it actually is.
export interface WeatherState {
  location: WeatherLocation | null;
  snapshot: WeatherSnapshot | null;
  lastFetch: string | null; // ISO timestamp of the last successful fetch
}

export type InboxCounts = 'new' | 'unread';

// Settings interface
export interface Settings {
  pomodoroWorkDuration: number; // minutes (default 25)
  pomodoroBreakDuration: number; // minutes (default 5)
  pomodoroLongBreakDuration: number; // minutes (default 15)
  pomodoroLongBreakInterval: number; // number of work sessions before long break (default 4)
  pomodoroAutoStartBreaks: boolean; // auto-cycle between work and breaks continuously (default true)
  timerMode: TimerMode; // 'pomodoro' | 'timer' | 'stopwatch' (default 'pomodoro')
  pomodoroAmbientSound: string; // ambient sound type (default 'none')
  pomodoroAmbientVolume: number; // volume 0-100 (default 50)
  pomodoroStartSound: string;
  pomodoroCompletionSound: string;
  // Pomodoro Music (YouTube integration)
  pomodoroMusicEnabled: boolean; // Enable YouTube music integration (default false)
  pomodoroMusicVolume: number; // volume 0-100 (default 50)
  pomodoroMusicAutoStart: boolean; // Auto-play music when timer starts (default true)
  pomodoroMusicPlaylistId: string; // Selected playlist ID (default '')
  pomodoroMusicPlayDuringBreaks: boolean; // Continue music during breaks (default false)
  // Pomodoro companion (what shows beside the timer)
  pomodoroCompanion: PomodoroCompanion; // 'quote' | 'calendar' | 'both' (default 'quote')
  enableNotifications: boolean;
  theme: 'light' | 'dark' | 'auto';
  quoteChangeInterval: number; // seconds (0 = manual, 1-3600 = auto-refresh every N seconds)
  timeFormat: TimeFormat; // 12-hour (AM/PM) or 24-hour format
  syncEnabled: boolean; // Enable Chrome sync for cross-device synchronization (default false)
  // Customization
  colorTheme: ColorTheme;
  glassEnhanced: boolean; // Opt-in richer Glass surfaces: saturation, lit edges, legibility scrim (default false)
  backgroundDim: number; // Darken the background image; BACKGROUND_EFFECT_BOUNDS (default 0 = unchanged)
  backgroundBlur: number; // Blur the background image in px; BACKGROUND_EFFECT_BOUNDS (default 0 = unchanged)
  layoutDensity: LayoutDensity;
  showThemeSwitcher: boolean; // Show live theme switcher sidebar
  showClock: boolean; // Show clock and date on home page (default false)
  showQuickLinks: boolean; // Show quick-link shortcut tiles on home page (default true)
  showNotes: boolean; // Show the scratchpad pill on home page (default true)
  showInbox: boolean; // New mail from the connected inboxes (default false)
  quickLinksPosition: CornerPosition;
  notesPosition: CornerPosition;
  inboxPosition: CornerPosition;
  inboxSound: InboxSoundType; // Played when new mail is announced; 'none' is silent
  inboxHoldDuringFocus: boolean; // New-mail alerts wait for the end of a running work session (default true)
  inboxCounts: InboxCounts; // Which mail gets the badge and dots (default 'new' = since last opened)
  // Written per-key, so a burst of typing never rewrites a list. The cap is clampNoteLength on
  // the write path, not the schema — a schema .max() would refuse to *read* an oversized note.
  note: string; // The scratchpad's contents (default '')
  notesExpanded: boolean; // Scratchpad opens at the larger size (default false)
  notesPinned: boolean; // Scratchpad stays open until explicitly closed (default false)
  showWeather: boolean; // Show the weather chip on the new tab (default false)
  weatherPosition: WeatherPosition;
  weatherUnits: WeatherUnitsPreference; // 'auto' resolves from locale (default 'auto')
  showWorldClock: boolean; // Show other cities' times on the new tab (default false)
  worldClocks: WorldClockZone[]; // Up to MAX_WORLD_CLOCKS, first one shows on the chip (default [])
  worldClockPosition: WorldClockPosition;
  // Goal Transfer
  enableGoalTransfer: boolean; // Enable goal transfer feature (default true)
  goalTransferTime: number; // Hour (0-23) when transfer button appears (default 20 for 8 PM)
  autoRollDueTasks: boolean; // Move incomplete tasks into Today when their due date arrives (default true)
  // Debug
  logLevel: SettingsLogLevel; // Console log level (default 'error')
  // Onboarding
  hasSeenOnboarding: boolean; // Has user seen the welcome modal (default false)
  // Focus Mode
  focusModeEnabled: boolean; // Enable focus mode feature (default true)
  focusModeImageCategory: FocusImageCategory; // Background image category (default 'nature')
  focusModeShowQuote: boolean; // Show motivational quote overlay (default true)
  focusModeShowGoal: boolean; // Show the current goal under the timer (default true)
  focusModeAutoEnter: boolean; // Auto-enter focus mode when timer starts (default false)
  // Goal View Mode
  goalViewMode: GoalViewMode; // View mode for Today's Focus section (default 'full')
  newTabShowCalendar: boolean; // Show the calendar alongside goals on the new tab (default false)
  newTabCalendarPosition: NewTabCalendarPosition; // Calendar order vs goals when shown (default 'below')
  focusedGoalId: string | null; // Selected goal ID for focus mode (default null)
  showCompletedGoals: boolean; // Show completed tasks in Today's Focus list (default true)
  showIncompleteGoals: boolean; // Unfinished tasks from previous days in the widget (default true)
  showUpcomingGoals: boolean; // Reveal the upcoming (due-soon) section in the widget (default false)
  goalsSource: GoalsSource; // List shown in Today's Focus, per device (default 'cuewise')
  // Quote Display
  quoteDisplayMode: QuoteDisplayMode; // How quotes are displayed on home page (default 'bottom')
  enableQuoteAnimation: boolean; // Enable smart-ticker animation for quotes (default false)
  // Focus Position
  focusPosition: FocusPosition; // Vertical position of focus/goals section (default 'center')
  // Quote Filter Persistence
  quoteFilterEnabledCategories: QuoteCategory[]; // Enabled categories for quote filter (default all)
  quoteFilterShowCustomQuotes: boolean; // Show custom quotes in filter (default true)
  quoteFilterShowFavoritesOnly: boolean; // Show only favorites (default false)
  quoteFilterActiveCollectionIds: string[]; // Active collection IDs for filter (default [])
  // Celebrations
  celebrationsEnabled: boolean; // Play a Lottie burst on pomodoro/goal completion (default true)
  // Reminders
  reminderPanelLayout: ReminderPanelLayout; // Reminders panel layout (default 'composed')
  reminderPanelPinned: boolean; // Panel stays open: no click-away collapse; auto-expands once on load (default false)
  // Store review prompt
  reviewPromptDismissed: boolean; // Never surface the review prompt again (default false)
  reviewPromptCount: number; // Times the review prompt has been shown (default 0)
  reviewPromptLastShownAt: string | null; // yyyy-MM-dd day-string of the last show; drives the 7-day gap (default null)
  whatsNewSeenVersion: string | null; // Newest release whose "What's new" notice was seen or skipped on this device (default null)
  whatsNewFirstShown: { version: string; at: number } | null; // When this device first announced that release (default null)
  // Concept cards (spaced repetition)
  conceptCardsEnabled: boolean; // Master toggle; stays invisible until a card exists (default true)
  conceptCadence: ConceptCadence; // How often a due card surfaces in the rotation (default 'third')
  conceptFraming: ConceptFraming; // 'ambient' calm nudge vs 'queue' explicit due pile (default 'ambient')
  conceptActiveRecall: boolean; // Hide the definition until "Reveal" (true) vs show it upfront (default true)
  conceptBreakRecall: boolean; // Offer due cards beside the timer on Pomodoro breaks (default true)
  conceptNudgeDismissed: boolean; // Discovery nudge permanently dismissed (default false)
  conceptNudgeCount: number; // Times the discovery nudge has been shown (default 0)
  conceptNudgeLastShownAt: string | null; // yyyy-MM-dd of the last nudge show (default null)
}

// Storage keys
export const STORAGE_KEYS = {
  QUOTES: 'quotes', // Legacy key - kept for migration
  SEED_QUOTES: 'seedQuotes', // Seed quotes (always in local storage)
  CUSTOM_QUOTES: 'customQuotes', // Custom quotes (in sync storage when enabled)
  GOALS: 'goals',
  REMINDERS: 'reminders',
  POMODORO_SESSIONS: 'pomodoroSessions',
  POMODORO_STATE: 'pomodoroState',
  SETTINGS: 'settings',
  // Deliberately outside the `settings.` prefix: `clearSettings` enumerates that prefix and would
  // wipe the flag, re-running the migration and restoring the values the user just reset.
  SETTINGS_MIGRATED: 'settingsMigrated', // Per-key settings migration completed (blob then deleted)
  CURRENT_QUOTE: 'currentQuote',
  CUSTOM_YOUTUBE_PLAYLISTS: 'customYoutubePlaylists', // User-added YouTube playlists
  YOUTUBE_PROGRESS: 'youtubeProgress', // YouTube playback progress (timestamps per video)
  DAILY_BACKGROUND: 'dailyBackground', // Daily background image (changes once per day)
  CUSTOM_BACKGROUND: 'customBackground', // User's own background image, as a data URL
  COLLECTIONS: 'collections', // Quote collections
  QUICK_LINKS: 'quickLinks', // Pinned shortcut tiles on the new tab
  CONCEPT_CARDS: 'conceptCards', // Spaced-repetition concept/definition cards
  CALENDAR: 'calendar', // Google Calendar connection + cached events
  POSTURE_STATS: 'postureStats', // Daily posture rollups (macOS tracking)
  WEATHER: 'weather', // Chosen location + last forecast reading (device-local)
  HABIT_HISTORY: 'habitHistory', // Per-day habit counts (always local; syncs with cloud sync only)
} as const;

// Daily background image data (persisted to change only once per day)
export interface DailyBackground {
  url: string;
  category: FocusImageCategory;
  date: string; // YYYY-MM-DD format
}

// Insights data
export interface InsightsData {
  totalQuotesViewed: number;
  quotesViewedThisWeek: number;
  goalsCompletedToday: number;
  goalsCompletedThisWeek: number;
  goalsCompletedThisMonth: number;
  pomodorosCompletedToday: number;
  focusTimeToday: number; // minutes
  focusTimeThisWeek: number; // minutes
  categoryViewCounts: Record<QuoteCategory, number>;
  streak: {
    current: number;
    longest: number;
    lastActive: string; // YYYY-MM-DD
  };
  // Objective analytics
  activeGoals: number;
  objectivesCompletedThisMonth: number;
  avgGoalProgress: number; // 0-100 percentage
}

// Advanced analytics types

// Daily data point for trend charts
export interface DailyDataPoint {
  date: string; // YYYY-MM-DD
  goalsCompleted: number;
  focusTime: number; // minutes
  pomodorosCompleted: number;
}

// Weekly trend data
export interface WeeklyTrend {
  weekLabel: string; // e.g., "Jan 8-14"
  goalsCompleted: number;
  focusTime: number; // minutes
  pomodorosCompleted: number;
}

// Monthly trend data
export interface MonthlyTrend {
  month: string; // e.g., "January 2025"
  goalsCompleted: number;
  focusTime: number; // minutes
  pomodorosCompleted: number;
}

// Goal completion rate data
export interface GoalCompletionRate {
  totalGoals: number;
  completedGoals: number;
  completionRate: number; // 0-100 percentage
  thisWeek: {
    totalGoals: number;
    completedGoals: number;
    completionRate: number;
  };
  thisMonth: {
    totalGoals: number;
    completedGoals: number;
    completionRate: number;
  };
}

export interface PomodoroHeatmapData {
  weekdayHourDistribution: number[][]; // [weekday 0=Sunday][hour 0-23] -> count
}

export type DayPart = 'morning' | 'afternoon' | 'evening' | 'night';

/** The weekday and part of day holding the most focus sessions. */
export interface FocusPeak {
  weekday: number; // 0=Sunday, 6=Saturday
  dayPart: DayPart;
}

// Complete analytics data
export interface AdvancedAnalytics {
  dailyTrends: DailyDataPoint[]; // Last 30 days
  weeklyTrends: WeeklyTrend[]; // Last 12 weeks
  monthlyTrends: MonthlyTrend[]; // Last 6 months
  goalCompletionRate: GoalCompletionRate;
  pomodoroHeatmap: PomodoroHeatmapData;
}

// Export/Import metadata
export interface ExportMetadata {
  version: string; // App version that created the export (e.g., "1.2.0")
  formatVersion: number; // Data format version for compatibility (starts at 1)
  exportDate: string; // ISO timestamp
}

/**
 * Current export format version for forward compatibility.
 * Increment when making changes that older app versions cannot safely import
 * (e.g., new required fields, schema changes).
 * The app will reject imports with formatVersion > EXPORT_FORMAT_VERSION.
 */
export const EXPORT_FORMAT_VERSION = 1;

// Export data types
export interface ExportData extends ExportMetadata {
  insights: InsightsData | null;
  analytics: AdvancedAnalytics | null;
  goals: Goal[];
  pomodoroSessions: PomodoroSession[];
  quotes: Quote[];
  collections: QuoteCollection[];
  reminders: Reminder[];
  habitHistory: HabitDay[];
  conceptCards: ConceptCard[];
  quickLinks: QuickLink[];
  settings: Partial<Settings>; // Only what the user chose; an absent key follows the default
}

/** What an import can restore. Habit history has no entry: it travels with its reminders. */
export const IMPORT_SECTIONS = [
  'goals',
  'quotes',
  'collections',
  'pomodoroSessions',
  'reminders',
  'conceptCards',
  'quickLinks',
  'settings',
] as const;
export type ImportSection = (typeof IMPORT_SECTIONS)[number];
export type ImportCounts = Record<ImportSection, number>;

// Import result types
export interface ImportValidationError {
  field: string;
  message: string;
}

export interface ImportResult {
  success: boolean;
  imported: ImportCounts;
  skipped: ImportCounts;
  errors: ImportValidationError[];
}

// Import options
export interface ImportOptions {
  sections: Record<ImportSection, boolean>;
  skipDuplicates: boolean; // Skip items with matching IDs
}

// CSV Import types for bulk quote import
export interface CSVQuoteRow {
  text: string;
  author: string;
  category?: QuoteCategory;
  source?: string;
  notes?: string;
}

export interface CSVParseError {
  row: number;
  message: string;
}

export interface CSVParseResult {
  valid: CSVQuoteRow[];
  errors: CSVParseError[];
  warnings: string[];
}

export interface BulkImportResult {
  success: boolean;
  imported: number;
  failed: number;
  errors: string[];
}

// Cloud sync + E2E key wire types (ENG-43/ENG-44)
export interface PushRecord {
  collection: string;
  entityId: string;
  ciphertext: string;
  clientUpdatedAt: number;
  deleted: boolean;
  /**
   * The server seq this device last saw for the entity, or 0 when it never saw one (matches no
   * row). Omitted only by clients that predate compare-and-set, whose pushes are unconditional.
   */
  baseSeq?: number;
}

export interface SyncRecord extends Omit<PushRecord, 'baseSeq'> {
  seq: number;
}

export interface AppliedRecord {
  collection: string;
  entityId: string;
  /** Absent only when an older server answered a bare cursor: the record landed, seq unknown. */
  seq?: number;
}

/**
 * `applied` landed. `conflicts` were refused because the row moved past their `baseSeq` and carry
 * the row as the server holds it now.
 */
export interface PushResponse {
  cursor: number;
  applied: AppliedRecord[];
  conflicts: SyncRecord[];
}

export interface KeyEnvelopeRecord {
  envelope: string;
  updatedAt: number;
}

export interface KeyEnvelopeExport extends KeyEnvelopeRecord {
  kind: string;
}

/**
 * One live session on the account (ENG-95). A session, not a device: reinstalling without
 * disconnecting leaves the old row live until it expires, so one machine can hold several and
 * `lastUsedAt` is what tells same-named rows apart. `id` is an opaque public handle — never the
 * session token or its hash.
 */
export interface SyncSession {
  id: string;
  deviceName: string;
  createdAt: number;
  lastUsedAt: number | null;
  current: boolean;
}

/**
 * codeVerifier (PKCE): required for apple, present for google bounced-code exchanges (the
 * macOS deep-link flow), absent for google id_token exchanges (extension) and dev.
 */
export type ExchangeTokenRequest =
  | { provider: 'google' | 'dev'; credential: string; deviceName: string }
  | { provider: 'apple' | 'google'; credential: string; deviceName: string; codeVerifier: string };
