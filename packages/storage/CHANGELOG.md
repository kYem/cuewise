# @cuewise/storage

## 1.32.0

### Patch Changes

- Updated dependencies [29d7e06]
- Updated dependencies [95a0fc1]
- Updated dependencies [8fb6a64]
- Updated dependencies [1855769]
- Updated dependencies [1dd5f57]
  - @cuewise/shared@1.32.0

## 1.29.0

### Patch Changes

- Updated dependencies [f7f7b2d]
- Updated dependencies [035f823]
- Updated dependencies [b0c65d9]
  - @cuewise/shared@1.29.0

## 1.28.1

### Patch Changes

- db251cf: A habit turned into a scheduled reminder drops its streak history, and history older than a year is cleared.
- cddfb47: Habits keep recording days when their stored history has become unreadable.
- Updated dependencies [db251cf]
- Updated dependencies [d449ce0]
  - @cuewise/shared@1.28.1

## 1.28.0

### Minor Changes

- 0fb4598: Habits show streaks on their pills and in a new Insights section.

### Patch Changes

- Updated dependencies [0fb4598]
- Updated dependencies [51f01b9]
  - @cuewise/shared@1.28.0

## 1.27.0

### Patch Changes

- 669eb60: Reminders that fire while Cuewise is open show a card with Done and Snooze.
- Updated dependencies [13b1c5c]
- Updated dependencies [669eb60]
- Updated dependencies [a3a8983]
  - @cuewise/shared@1.27.0

## 1.26.0

### Patch Changes

- 48ddcba: Reminders fire more reliably, and Settings can send a test notification.
- 48ddcba: Cloud sync, concept cards and background photos are more reliable.
- Updated dependencies [48ddcba]
- Updated dependencies [48ddcba]
- Updated dependencies [48ddcba]
- Updated dependencies [48ddcba]
- Updated dependencies [1e93525]
  - @cuewise/shared@1.26.0

## 1.25.1

### Patch Changes

- Updated dependencies [a2e35dc]
- Updated dependencies [9786286]
  - @cuewise/shared@1.25.1

## 1.25.0

### Minor Changes

- 2d84067: Delete the duplicate copy of your settings that the per-key storage change left behind. A device that cannot finish the move now says so, rather than quietly showing defaults and reading your synced data as empty.
- 67744a5: A notes scratchpad on the new tab.

### Patch Changes

- 93c497f: Stop a quote or collection you edit from erasing one that synced in at the same moment, and stop the new tab showing a quote you hid or edited on another device.
- 7008a7b: Connecting a new device no longer reverts settings you chose on another device to their defaults.
- 3587c5b: Stop an edit and an incoming sync landing at the same moment from erasing each other, for goals and reminders alike.
- Updated dependencies [641ac48]
- Updated dependencies [67744a5]
  - @cuewise/shared@1.25.0

## 1.22.0

### Patch Changes

- b35aca6: Fix goals, quotes and reminders edited on one device being reverted on another. A page that was already open never learned that a sync pull had changed its data, so the next edit made there saved its own stale copy over what arrived — losing a completed task, a changed due date or an added subtask, in either direction. Open pages now pick up changes as they land.

  Also stop a goal, reminder or collection list that cannot be read from being reported as an empty one. Those lists are saved back whole, so a read that failed mid-session could turn into an empty list being saved over real data and synced everywhere. A failed read is now refused, the way quotes already were.

## 1.21.0

### Patch Changes

- Cloud Sync now tells you when it isn't working. A sync that fails no longer shows as active with a fresh "Last synced" time, and "Sync now" always reports what actually happened, on both the extension and the Mac app, instead of reporting success for a sync that didn't complete. When something goes wrong you'll see what kind of problem it is — offline, a problem on our side, or something on this device — with your account details and controls still available. A device that can't read its encryption key asks for your recovery code instead of saying your sign-in expired, and stops retrying a sync it cannot complete. When Cuewise can't tell you whether this device synced recently, it says so rather than showing nothing.

  Disconnecting Cloud Sync now stops a sync already in progress. Previously a sync that was mid-download kept writing the disconnected account's goals, quotes and settings onto this device, and could leave behind a bookmark that made the next connection silently skip everything before it. Connecting now always starts from a clean bookmark, so a reconnect can no longer inherit one from a different account. Disconnecting while Cloud Sync is still setting up undoes what setup had started, rather than finishing behind you and switching itself back on — and if it had already created your account, it still shows you the recovery code, which is the only way back into it.

- Fix several ways your data could quietly change behind you. Favouriting a quote could leave an older, unreadable copy of it behind, and that copy could then win on your other devices — the favourited version now replaces it everywhere. If moving your quote library to its new home was interrupted, retrying could overwrite quotes added since; the retry now merges instead, and if Cuewise cannot clear the old storage afterwards it empties it rather than leaving a copy that could bring back a quote you deleted. When Cuewise cannot read some cached calendar events, it refetches your agenda instead of showing the gaps as your real schedule for the rest of the day. A backup now includes quotes you only favourited or hid, which a "complete" export was leaving out.

  Importing a file that uses a category or session type this version does not recognise now tells you it was re-filed, rather than changing your data silently — and says so once per kind ("12 quotes had unrecognised categories…") instead of once per row, with the list capped at five and a count of the rest, so the Import button stays where you can reach it.

  Cuewise also checks its own saved data before showing it. If a note, goal or setting on your device ever ends up in a shape this version cannot read — after a downgrade, or a sync from a newer device — that one item is skipped instead of breaking the page, and a stored list containing a corrupt row no longer stops the whole list being read. Nothing else is touched, and anything a newer version added is left exactly as it was.

- Settings are now stored one at a time rather than as a single record. Changing a setting on one device can no longer overwrite a change arriving from another, and settings you have never touched follow Cuewise's defaults, so improvements to those defaults reach you instead of being frozen at whatever they were when you first changed something. Turning on cloud sync is the exception: it uploads your settings in full so every device starts from the same place, which fixes them at their current values from then on.

  This also fixes settings that could silently revert. Changing two settings in quick succession — nudging a slider while flipping a toggle — could quietly undo the first change, in the moment and on disk. Quote filter preferences were saved by a separate path that never reached cloud sync, so they stayed on one device; they now sync like every other preference. Settings survive a change arriving from another device mid-edit, and a setting changed on another device now appears straight away — the open page used to keep showing the old values until you changed something else or reloaded, so a theme you picked on your laptop looked like it hadn't arrived. If storage is full, saving a setting says so instead of appearing to succeed.

- Updated dependencies
- Updated dependencies
- Updated dependencies
  - @cuewise/shared@1.21.0

## 1.20.0

### Minor Changes

- b96a7ae: See the weather on your new tab — current conditions and the rest of today's forecast, from a city you pick yourself. Off until you turn it on, no location permission ever requested, and requests go through Cuewise's own proxy so your browser never talks to a weather company.

### Patch Changes

- Updated dependencies [b96a7ae]
  - @cuewise/shared@1.20.0

## 1.19.0

### Patch Changes

- d5cd0b3: Fix a new tab that could stay stuck on "Brewing your view…" indefinitely when the background image host was slow or blocked. The page now appears promptly and the photo fades in when it arrives.
- Updated dependencies [62e6a93]
- Updated dependencies [d5cd0b3]
  - @cuewise/shared@1.19.0

## 1.18.0

### Minor Changes

- Optional Cloud Sync is now available: sign in to sync your goals, quotes, reminders, and settings across devices. Your data is end-to-end encrypted on your device before it leaves — the server only ever stores ciphertext it cannot read. Off by default; Cuewise stays fully local until you turn it on.

### Patch Changes

- 0559dd2: Credit the Unsplash photo behind the glass theme and add a "New background" control to swap it without waiting for tomorrow
- 328ff4a: Use your own picture as the background — stored on your device, never uploaded.
- Updated dependencies [0559dd2]
- Updated dependencies
- Updated dependencies [328ff4a]
  - @cuewise/shared@1.18.0

## 1.17.1

### Patch Changes

- Updated dependencies
  - @cuewise/shared@1.17.1

## 1.17.0

### Patch Changes

- 2169ac2: Storage-full errors are now recognized on the macOS app (and any localStorage-backed context): a quota failure surfaces as "storage is full" guidance instead of a generic retry suggestion that could never succeed.
- Updated dependencies [374d7a8]
  - @cuewise/shared@1.17.0

## 1.15.0

### Patch Changes

- Updated dependencies [d08c969]
- Updated dependencies [267717b]
  - @cuewise/shared@1.15.0

## 1.14.0

### Minor Changes

- 36db2a1: Add **Concept Cards** — spaced-repetition learning on the new tab. Save a term and its definition (e.g. "Saga pattern") and the new tab resurfaces due cards with active recall: see the term, reveal the answer, then grade it Again / Good / Easy on a simplified SM-2 schedule (with Anki-style 1/2/3 keyboard shortcuts). Cards blend into the quote rotation — a calm "ambient" nudge by default or an explicit "due queue", at a configurable cadence — and a freshly-added due card joins the rotation right away.

  The recall card has a bottom-dock toolbar to browse the due queue (prev · reveal-then-next ring · next), favorite a card, see the due count, and add a concept. The add/edit editor is a two-column form with a live preview of how the card will surface, a tag chip input with suggestions, a searchable source field, character counts, and a delete action.

  Manage your deck from the new **Concepts** page (search, filter by tag, and a left-edge tint showing each card's difficulty), and track progress on the Insights **Concepts** tab — cards due now, the new / learning / mastered split, a retention measure, average ease, a 7-day due forecast, and which cards need attention — with a due-count badge on the nav. Tune everything under Settings → Concept cards; a gentle one-time nudge invites engaged users to try it. Private and local, like the rest of Cuewise.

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

### Patch Changes

- Updated dependencies [36db2a1]
- Updated dependencies [94c3c9b]
- Updated dependencies [94c3c9b]
- Updated dependencies [9ba7be9]
  - @cuewise/shared@1.14.0

## 1.13.0

### Patch Changes

- Updated dependencies [e7fd59b]
  - @cuewise/shared@1.13.0

## 1.9.1

### Patch Changes

- Updated dependencies [b6719ff]
  - @cuewise/shared@1.9.1

## 1.9.0

### Minor Changes

- 541153e: Add quote collections feature for organizing quotes into themed groups
  - Create custom collections with name and description
  - Add individual quotes to collections via CollectionPicker popover
  - Bulk add multiple quotes to a collection
  - View and manage collections in Quote Management page (new Collections tab)
  - Filter quotes by active collection
  - Collection count badges on quote cards
  - Full CRUD operations for collections

### Patch Changes

- Updated dependencies [a403b84]
- Updated dependencies [c8b9d8c]
- Updated dependencies [541153e]
- Updated dependencies [04e9997]
- Updated dependencies [6eddbc7]
  - @cuewise/shared@1.9.0

## 1.8.0

### Patch Changes

- Updated dependencies [ea2b22f]
- Updated dependencies [0c8b323]
- Updated dependencies [e2f24c1]
  - @cuewise/shared@1.8.0
