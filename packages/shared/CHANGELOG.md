# @cuewise/shared

## 1.32.0

### Minor Changes

- 29d7e06: New Drawn background: a calm illustrated landscape, drawn fresh each time and matched to your theme.
- 95a0fc1: New Festive background theme with Christmas markets, snowy villages and New Year fireworks.

### Patch Changes

- 8fb6a64: Notification sounds now use recorded instruments, and new mail plays a longer Arrival sound by default.
- 1855769: The Collections tab matches the Quotes list, toasts fit the Glass theme, and bulk Delete only removes your own quotes.
- 1dd5f57: Every corner widget can switch sides in Settings › Home screen, and weather and inbox now start on the right.

## 1.29.0

### Minor Changes

- f7f7b2d: Seven new background themes (Anime, Japan, Space, Countryside, Cars, AI and Classical) and fresh photos for the original six.
- 035f823: Pomodoro breaks offer up to three due concept cards beside the timer, with a "Just rest" option.
- b0c65d9: The weather popover expands to a 14-day forecast with each day's chance of rain.

## 1.28.1

### Patch Changes

- db251cf: A habit turned into a scheduled reminder drops its streak history, and history older than a year is cleared.
- d449ce0: World clock cities show their country's flag.

## 1.28.0

### Minor Changes

- 0fb4598: Habits show streaks on their pills and in a new Insights section.

### Patch Changes

- 51f01b9: Scheduled reminders with a daily target show today's progress.

## 1.27.0

### Minor Changes

- a3a8983: Add a world clock that shows up to four cities on the new tab.

### Patch Changes

- 13b1c5c: Insights shows a weekly focus heatmap.
- 669eb60: Reminders that fire while Cuewise is open show a card with Done and Snooze.

## 1.26.0

### Minor Changes

- 48ddcba: Save a selection from any page as a concept or quote: right-click, the toolbar icon, or Alt+Shift+C.
- 48ddcba: Interval reminders can keep to active hours and stop after a daily target.
- 48ddcba: Cloud sync, concept cards and background photos are more reliable.
- 1e93525: Today's Focus shows unfinished tasks from earlier days, with Move all to today.

### Patch Changes

- 48ddcba: Reminders fire more reliably, and Settings can send a test notification.

## 1.25.1

### Patch Changes

- a2e35dc: Requesting a feature no longer needs a GitHub account — Settings now links to a short form on cuewise.app.
- 9786286: The weather popover's hourly strip now rolls into tomorrow instead of emptying out at the end of the day, and a window left open refreshes itself rather than keeping the reading it started with. A reading whose age can no longer be trusted says so and refreshes, instead of claiming it was updated just now — as does the calendar strip when its own last-sync time is unreadable.

## 1.25.0

### Minor Changes

- 641ac48: An account export now includes the wrapped key envelopes, so it is no longer permanently undecryptable. Previously it held ciphertext and no key — unreadable even by the person who exported it.
- 67744a5: A notes scratchpad on the new tab.

## 1.21.0

### Patch Changes

- Cloud Sync now tells you when it isn't working. A sync that fails no longer shows as active with a fresh "Last synced" time, and "Sync now" always reports what actually happened, on both the extension and the Mac app, instead of reporting success for a sync that didn't complete. When something goes wrong you'll see what kind of problem it is — offline, a problem on our side, or something on this device — with your account details and controls still available. A device that can't read its encryption key asks for your recovery code instead of saying your sign-in expired, and stops retrying a sync it cannot complete. When Cuewise can't tell you whether this device synced recently, it says so rather than showing nothing.

  Disconnecting Cloud Sync now stops a sync already in progress. Previously a sync that was mid-download kept writing the disconnected account's goals, quotes and settings onto this device, and could leave behind a bookmark that made the next connection silently skip everything before it. Connecting now always starts from a clean bookmark, so a reconnect can no longer inherit one from a different account. Disconnecting while Cloud Sync is still setting up undoes what setup had started, rather than finishing behind you and switching itself back on — and if it had already created your account, it still shows you the recovery code, which is the only way back into it.

- Fix several ways your data could quietly change behind you. Favouriting a quote could leave an older, unreadable copy of it behind, and that copy could then win on your other devices — the favourited version now replaces it everywhere. If moving your quote library to its new home was interrupted, retrying could overwrite quotes added since; the retry now merges instead, and if Cuewise cannot clear the old storage afterwards it empties it rather than leaving a copy that could bring back a quote you deleted. When Cuewise cannot read some cached calendar events, it refetches your agenda instead of showing the gaps as your real schedule for the rest of the day. A backup now includes quotes you only favourited or hid, which a "complete" export was leaving out.

  Importing a file that uses a category or session type this version does not recognise now tells you it was re-filed, rather than changing your data silently — and says so once per kind ("12 quotes had unrecognised categories…") instead of once per row, with the list capped at five and a count of the rest, so the Import button stays where you can reach it.

  Cuewise also checks its own saved data before showing it. If a note, goal or setting on your device ever ends up in a shape this version cannot read — after a downgrade, or a sync from a newer device — that one item is skipped instead of breaking the page, and a stored list containing a corrupt row no longer stops the whole list being read. Nothing else is touched, and anything a newer version added is left exactly as it was.

- Settings are now stored one at a time rather than as a single record. Changing a setting on one device can no longer overwrite a change arriving from another, and settings you have never touched follow Cuewise's defaults, so improvements to those defaults reach you instead of being frozen at whatever they were when you first changed something. Turning on cloud sync is the exception: it uploads your settings in full so every device starts from the same place, which fixes them at their current values from then on.

  This also fixes settings that could silently revert. Changing two settings in quick succession — nudging a slider while flipping a toggle — could quietly undo the first change, in the moment and on disk. Quote filter preferences were saved by a separate path that never reached cloud sync, so they stayed on one device; they now sync like every other preference. Settings survive a change arriving from another device mid-edit, and a setting changed on another device now appears straight away — the open page used to keep showing the old values until you changed something else or reloaded, so a theme you picked on your laptop looked like it hadn't arrived. If storage is full, saving a setting says so instead of appearing to succeed.

## 1.20.0

### Minor Changes

- b96a7ae: See the weather on your new tab — current conditions and the rest of today's forecast, from a city you pick yourself. Off until you turn it on, no location permission ever requested, and requests go through Cuewise's own proxy so your browser never talks to a weather company.

## 1.19.0

### Patch Changes

- 62e6a93: Dim and blur sliders for the background image, so your quote and goals stay readable over any photo — including your own.
- d5cd0b3: Fix a new tab that could stay stuck on "Brewing your view…" indefinitely when the background image host was slow or blocked. The page now appears promptly and the photo fades in when it arrives.

## 1.18.0

### Minor Changes

- Optional Cloud Sync is now available: sign in to sync your goals, quotes, reminders, and settings across devices. Your data is end-to-end encrypted on your device before it leaves — the server only ever stores ciphertext it cannot read. Off by default; Cuewise stays fully local until you turn it on.

### Patch Changes

- 0559dd2: Credit the Unsplash photo behind the glass theme and add a "New background" control to swap it without waiting for tomorrow
- 328ff4a: Use your own picture as the background — stored on your device, never uploaded.

## 1.17.1

### Patch Changes

- The seeded Pomodoro-music playlists now lead with a CueWise-owned Deep Focus playlist, replacing the broken third-party Lofi Hip Hop default whose first video was removed (grey tile, dead embed). The old third-party Deep Focus entry is gone too; a saved Deep Focus selection rolls onto the new playlist automatically.

## 1.17.0

### Minor Changes

- 374d7a8: Tasks now roll into Today automatically when their due date arrives. Incomplete tasks whose deadline is today or earlier move into the Today list on load and at midnight (including when the machine wakes past midnight), instead of waiting for a manual transfer (tasks you've deliberately scheduled for a future day stay put). A new "Auto-roll due tasks" toggle in goal settings turns it off; manual transfer counts are unaffected.

## 1.15.0

### Minor Changes

- d08c969: feat(glass): opt-in "Enhanced glass" for richer frosted surfaces

  The Glass theme gains an opt-in enhancement (new `glassEnhanced` setting, default
  off) that makes the frosted surfaces feel more like real glass:
  - saturation so the background photo's colour shows through the frost instead of
    graying out
  - a lit top edge + soft drop shadow so cards read as floating glass
  - a text-shadow plus an edge-only top/bottom scrim for legibility over bright
    photos, without dimming the middle of the photo
  - honours `prefers-reduced-transparency`

  Toggle it in the Theme Switcher's **Glass** section (shown only while the Glass
  theme is active). The default Glass look is unchanged.

- 267717b: feat(pomodoro): tap any timer value to open a compact mini-settings popover with one-tap rhythm presets (Classic, Deep work 50/10, Quick sprint) and inline duration editing — no trip to Settings. Pomodoro durations are now clamped to valid ranges whenever settings are saved (shared `POMODORO_DURATION_BOUNDS` + `clampPomodoroDurations`).

## 1.14.0

### Minor Changes

- 36db2a1: Add **Concept Cards** — spaced-repetition learning on the new tab. Save a term and its definition (e.g. "Saga pattern") and the new tab resurfaces due cards with active recall: see the term, reveal the answer, then grade it Again / Good / Easy on a simplified SM-2 schedule (with Anki-style 1/2/3 keyboard shortcuts). Cards blend into the quote rotation — a calm "ambient" nudge by default or an explicit "due queue", at a configurable cadence — and a freshly-added due card joins the rotation right away.

  The recall card has a bottom-dock toolbar to browse the due queue (prev · reveal-then-next ring · next), favorite a card, see the due count, and add a concept. The add/edit editor is a two-column form with a live preview of how the card will surface, a tag chip input with suggestions, a searchable source field, character counts, and a delete action.

  Manage your deck from the new **Concepts** page (search, filter by tag, and a left-edge tint showing each card's difficulty), and track progress on the Insights **Concepts** tab — cards due now, the new / learning / mastered split, a retention measure, average ease, a 7-day due forecast, and which cards need attention — with a due-count badge on the nav. Tune everything under Settings → Concept cards; a gentle one-time nudge invites engaged users to try it. Private and local, like the rest of Cuewise.

- 94c3c9b: feat(new tab): show the calendar alongside goals via a toggle

  The home new-tab "Today's Focus" menu gains a **Calendar** toggle: goals always
  show (with their Full / Compact / Focus density), and turning the toggle on
  stacks the Google Calendar "Up next" strip above or below them. The toggle only
  appears when the integration is provisioned.
  - new `newTabShowCalendar` boolean setting (default off); `goalViewMode` stays
    purely goals density
  - a `newTabCalendarPosition` (`above | below`, default `below`) control — an
    up/down arrow on the same toggle row — orders the calendar when it's on
  - `GoalsSection` stacks the goals + calendar blocks ordered by position
  - reuses the existing `CalendarStrip` + calendar store; lazy-inits calendar only
    when the calendar block is shown
  - `CalendarStrip` gains a `variant`: the home page uses a theme-token `surface`
    variant (readable on light themes), while the Pomodoro companion keeps the
    white-on-dark `overlay` look on its image background

- 94c3c9b: feat(pomodoro): google calendar "up next" companion (ENG-13)

  Beside the Pomodoro timer you can now show a quote, a Google Calendar agenda, or
  both, chosen via a Quote/Calendar/Both control in Timer settings.
  - new `pomodoroCompanion` setting (quote | calendar | both, default quote)
  - `CalendarStrip` with connect / loading / empty / event-list states + a lean
    "Up next" mode for the stacked Calendar + Quote layout
  - read-only Google Calendar sync via `chrome.identity` + the Calendar API
    (`calendar.readonly`), entirely client-side — no Cuewise backend involved
  - `identity` and the Google API hosts are **optional** permissions (opt-in):
    requested only when the user clicks Connect and released on disconnect, so a
    user who never enables the calendar grants nothing Google-related at install
  - no sample/preview data: the strip shows the Connect prompt until a real Google
    Calendar connection succeeds. An un-provisioned build (no OAuth client id)
    hides the companion entirely rather than fabricating events

  Setup for the OAuth client id is documented in
  `apps/browser-extension/GOOGLE_CALENDAR.md`.

- 9ba7be9: Add a Quick Links widget to the new tab: pin shortcut tiles next to the goals button (top-left), showing up to three favicon icons with a "more" overflow dropdown to add, edit, remove, and reach additional links. Favicons load locally via Chrome's favicon API — no network calls, in keeping with the privacy-first design. Toggle it under Settings → Home page.

## 1.13.0

### Patch Changes

- e7fd59b: Internal type-safety: model `Reminder.recurring` as a discriminated union so an interval cadence always carries `intervalMinutes` and calendar cadences never do — removing defensive fallbacks. No behavior change.

## 1.9.1

### Patch Changes

- b6719ff: Refresh Chrome Web Store listing metadata and default to the glass theme
  - Store title is now "Cuewise: New Tab Quotes, Goals & Pomodoro Timer"
    (keyword-rich for store search, 47 chars per ASO guidance), with
    `short_name` "Cuewise" so browser UI surfaces keep the short name
  - Store search summary rewritten around the queries people actually use
    (new tab, motivational quotes, to-do goals, Pomodoro timer, focus mode)
  - Detailed store description (DESCRIPTION.md) rewritten for the v1.9 feature
    set — subtasks, due dates, reordering, collections, CSV import, focus mode,
    soundscapes — and the stale FAQ corrected (data export shipped, optional
    Chrome sync)
  - New installs now default to the glass color theme; existing users keep
    their saved theme

## 1.9.0

### Minor Changes

- a403b84: Add CSV bulk quote import feature
  - Import quotes from CSV files with drag & drop or file picker
  - CSV parsing with support for quoted fields, escaped quotes, and commas
  - Validation with clear error messages for invalid rows
  - Optional collection assignment for imported quotes
  - Download CSV template with all valid categories listed
  - Comprehensive test coverage for CSV parsing utilities

- c8b9d8c: Persist quote filter settings across browser sessions
  - Remember enabled categories, custom quotes toggle, favorites-only mode
  - Remember active collection filters
  - Filter out deleted collection IDs on load
  - Show warning toast if filter preferences fail to save
  - Persist filter state when deleting collections

- 541153e: Add quote collections feature for organizing quotes into themed groups
  - Create custom collections with name and description
  - Add individual quotes to collections via CollectionPicker popover
  - Bulk add multiple quotes to a collection
  - View and manage collections in Quote Management page (new Collections tab)
  - Filter quotes by active collection
  - Collection count badges on quote cards
  - Full CRUD operations for collections

- 04e9997: Auto-complete a task when all its subtasks are done

  Checking the last open subtask now marks the parent task complete, and
  unchecking a subtask reopens it — a task with subtasks is complete exactly when
  all of them are. Completing the task directly (via its own checkbox) is still
  allowed.

- 6eddbc7: Add task enhancements: subtasks, due dates, reordering, duplication, and an upcoming-tasks view
  - **Subtasks**: add a checklist to any task with add / toggle / remove and a progress indicator
  - **Due dates**: set a per-task due date with a picker; a badge shows the relative day and overdue tasks are highlighted red
  - **Drag-to-reorder**: reorder Today's Focus tasks via a drag handle (keyboard-accessible); order is persisted
  - **Duplicate**: one-click duplicate of a task (copies subtasks and due date, reset to incomplete)
  - **Upcoming**: a collapsible "Upcoming" section on the home list and the Goals page surfaces tasks due within the next 14 days, with inline complete and "move to today"

## 1.8.0

### Minor Changes

- ea2b22f: ## New Features

  ### Configurable Quote Display Mode
  - Add quote display mode setting with four options:
    - **Normal** - Quote displayed at top with full controls
    - **Compact** - Minimized quote display at top
    - **Bottom** - Quote fixed at bottom of screen
    - **Hidden** - Quote completely hidden for distraction-free view

  ### Focus Position Setting
  - Add vertical position setting for goals/focus section when quote is at bottom or hidden
  - Choose between Top, Center, or Bottom alignment
  - Allows customization of workspace layout based on preference

  ### "Add Another" Button in Focus View
  - Add "Add another" button when all tasks are completed in focus/glass mode
  - Allows quickly adding new tasks without switching to full goals view
  - Input auto-focuses when clicking the button for immediate typing

  ## Improvements
  - Show parent objective on hover in focus mode for linked tasks
  - Persist daily background image for glass theme

### Patch Changes

- 0c8b323: ## Smart Ticker Animation

  Add slot-machine style animation for author name and category badge when quotes change, using the `@tombcato/smart-ticker` library.

  ### Features
  - **Animated category badge**: Category name scrolls through characters when transitioning
  - **Animated author name**: Author name uses slot-machine animation on quote changes
  - **Settings toggle**: Enable/disable animation via Settings → Quote Change Interval → "Animate quote transitions"
  - **Disabled by default**: Animation is opt-in to avoid CPU usage on lower-end devices

  ### New Components
  - `AuthorTicker`: Animated author name display with character-level scrolling
  - `CategoryTicker`: Animated category badge with smooth transitions

  ### Settings
  - Added `enableQuoteAnimation` setting (default: `false`)
  - Animation only affects category badge and author name, not the quote text itself

- e2f24c1: ## Goals Section View Modes

  Add three view modes for the Today's Focus section, allowing users to customize how their daily goals are displayed:
  - **Full mode**: Complete view with input field, progress bar, task list, and incomplete section
  - **Compact mode**: Minimal task list with edit controls only - perfect for users who want less visual clutter
  - **Focus mode**: Single task display without container wrapper, designed for glass theme compatibility

  ### Focus Mode Features
  - Settings popover for switching between modes and selecting which goal to focus on
  - Goal selector only appears when multiple tasks exist
  - Seamless integration with glass theme (no container wrapper)
  - View mode preference persists across sessions via Chrome storage

  ### UI Improvements
  - Compact quote controls with uniform button sizing
  - Circular progress ring around refresh button showing countdown to next quote
  - Improved popover/dropdown visibility with frosted glass background (95% opacity + backdrop blur)
  - Fixed reminders panel positioning to open above the bell button without overlapping

  ### Technical Changes
  - Added `GoalViewMode` type (`'full' | 'compact' | 'focus'`) to shared types
  - Added `goalViewMode` and `focusedGoalId` settings for persistence
  - New `GoalFocusView` component for minimal focus display
  - Updated `GoalsSection`, `GoalsList`, `QuoteDisplay`, `CategoryFilter`, `ReminderWidget`, and `SoundsMiniPlayer` components
