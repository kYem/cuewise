# @cuewise/macos

## 0.16.0

### Minor Changes

- 81fde71: Complete exports now include your settings, quick links, reminders, concept cards and quote collections, and importing one restores them.
- 09398f7: The focus timer can now run as a plain timer or a stopwatch instead of Pomodoro.

### Patch Changes

- 81eae9a: Insights drops passive counts and shows weekly focus time in hours, and timers, sounds and due reminders no longer pulse.
- 9fea3be: The focus timer finishes on time in a background tab and no longer undoes a pause or reset made as the session ends.
- 841e2d0: The focus timer now keeps counting down on every page, not just Home and Pomodoro.

## 0.15.0

### Minor Changes

- 29d7e06: New Drawn background: a calm illustrated landscape, drawn fresh each time and matched to your theme.
- 4f108b6: The menu has a Help list, and a dot on it points to what's new after a notable update.
- dfe9cd3: Hover a Resend email to mark it read or delete it.
- 01dcd5c: Choose whether the inbox badge counts new mail or all unread mail, in Settings → Inbox.
- efd58c2: Cmd/Ctrl+K now finds settings too, and Settings shows the shortcut in its search box.
- c4e0c88: The Quotes page is now a compact list, with undo for hiding and deleting.
- 97460e7: Settings → Inbox no longer lists emails; the Resend row names the inboxes that notify you.

### Patch Changes

- 8ad64d6: Resend and Notion offer a Sign in button that opens the renamed Account & Sync settings.
- 9214a02: Simplify Insights with one card of today's figures, a days-first focus heatmap and plain empty states, and fix "View in Insights" on habit cards.
- 865c52b: Reminders that came due while you were away open as a calm "Missed" card, or just the bell badge for interval nudges, instead of a pulsing alert.
- 784c13c: Richer Glass now tints the new-tab icon buttons like the other buttons beside them.
- cdb54ad: Keyboard focus and screen readers no longer reach the new-tab toolbar while it's faded out.
- 74b609a: Mail, weather, Notion goals and the calendar catch up as soon as the network comes back.
- a4bd28a: Every device now asks you to reconnect a refused inbox.
- a63ef1a: Clicking a Mac notification now opens Cuewise, even when it's hidden in the menu bar.
- 525b265: A new Mac inbox summary now replaces the previous one instead of piling up.
- 8fb6a64: Notification sounds now use recorded instruments, and new mail plays a longer Arrival sound by default.
- 380e570: Ticking a Notion task plays the tick before the task moves to completed.
- 3732863: A Pomodoro timer that has never run shows its full length instead of 00:00.
- f955f29: Each connected inbox keeps its line in the toolbar popup, and an empty Gmail shows its account address there and in the Inbox widget.
- e49c631: Deleting quotes another device already removed no longer shows a storage error.
- 51ae845: A quote deleted just before closing the tab is no longer lost.
- 1855769: The Collections tab matches the Quotes list, toasts fit the Glass theme, and bulk Delete only removes your own quotes.
- ace46a8: The recovery code dialog highlights the group to retype, and its download names your account.
- 4b7ded4: Fixed a reminder's Mark done button sometimes ignoring a click.
- 2abc201: The version link in Settings opens a plain-language list of what's new.
- 1dd5f57: Every corner widget can switch sides in Settings › Home screen, and weather and inbox now start on the right.
- Updated dependencies [8ad64d6]
- Updated dependencies [9214a02]
- Updated dependencies [865c52b]
- Updated dependencies [29d7e06]
- Updated dependencies [95a0fc1]
- Updated dependencies [b49b08f]
- Updated dependencies [784c13c]
- Updated dependencies [4d244f3]
- Updated dependencies [4f108b6]
- Updated dependencies [cdb54ad]
- Updated dependencies [74b609a]
- Updated dependencies [a4bd28a]
- Updated dependencies [dfe9cd3]
- Updated dependencies [01dcd5c]
- Updated dependencies [8fb6a64]
- Updated dependencies [380e570]
- Updated dependencies [efd58c2]
- Updated dependencies [3732863]
- Updated dependencies [f955f29]
- Updated dependencies [e49c631]
- Updated dependencies [51ae845]
- Updated dependencies [1855769]
- Updated dependencies [c4e0c88]
- Updated dependencies [ace46a8]
- Updated dependencies [4b7ded4]
- Updated dependencies [97460e7]
- Updated dependencies [2abc201]
- Updated dependencies [1dd5f57]
  - @cuewise/app@1.30.0
  - @cuewise/shared@1.32.0
  - @cuewise/ui@1.32.0
  - @cuewise/storage@1.32.0
  - @cuewise/sync-client@0.3.5
  - @cuewise/sync-engine@0.5.3

## 0.14.0

### Minor Changes

- 262facc: New-mail notifications and sounds wait until your Pomodoro work session ends.
- c43b68c: Play a sound when new mail arrives, chosen in Settings › Inbox.
- 0948472: Add an Inbox widget to the new tab that lists your latest emails from Resend.
- 7da59f6: Get a notification for each new email in your Resend inbox, with Cloud Sync on.
- f08d6db: Connect Resend with a Connect button and Resend's own approval screen instead of pasting an API key.
- 0948472: Move Quick links, Notes and Inbox to either top corner from the widget picker.

### Patch Changes

- f6ccafe: The background credit shows just the place or the photographer, with the full Unsplash credit on hover.
- 100ed3a: Pressing Again on a concept card brings it back after ten minutes.
- e1fefde: Resend now sits in a new Settings › Inbox section, ready for more inboxes.
- 093a1bd: Find settings by label or description, navigate the modal by keyboard, and customize timer presets on demand.
- f6ccafe: Backgrounds download at your screen's resolution, so they're sharp on Retina and 4K displays.
- c43b68c: Timer and new-mail sounds are softer.
- 5ca3f24: Change the weather city from one line in the widget picker, Settings and the weather popover.

## 0.13.0

### Minor Changes

- a9085d5: Quotes and concept cards are set in Newsreader, a serif; headings and numbers use Inter.

### Patch Changes

- 27ba7f8: The focus-view goal prompt stays readable over bright wallpapers.
- 7ea91ad: The pairing request card shows one main action per step, so Approve only appears once there's a code to compare.
- Updated dependencies [27ba7f8]
- Updated dependencies [7ea91ad]
- Updated dependencies [a9085d5]
  - @cuewise/app@1.28.0
  - @cuewise/ui@1.30.0

## 0.12.0

### Minor Changes

- f7f7b2d: Seven new background themes (Anime, Japan, Space, Countryside, Cars, AI and Classical) and fresh photos for the original six.

### Patch Changes

- 2ccbd14: Approving a new sync device unlocks sooner, with a spinner while waiting for it to confirm.
- 7986a21: Searching settings for a home widget, such as weather or notes, now finds it.
- 03e0463: The menu's sync row shows your account and last sync time instantly, and keeps the time current while open.
- Updated dependencies [f7f7b2d]
- Updated dependencies [035f823]
- Updated dependencies [2ccbd14]
- Updated dependencies [7986a21]
- Updated dependencies [03e0463]
- Updated dependencies [b0c65d9]
  - @cuewise/app@1.27.0
  - @cuewise/shared@1.29.0
  - @cuewise/sync-engine@0.5.2
  - @cuewise/storage@1.29.0
  - @cuewise/sync-client@0.3.4

## 0.11.1

### Patch Changes

- b8672c5: Compact goals view has a + button to add another goal, and any goal expands to add a subtask.
- db251cf: A habit turned into a scheduled reminder drops its streak history, and history older than a year is cleared.
- cddfb47: Habits keep recording days when their stored history has become unreadable.
- 436f6d6: Sync stops keeping bookkeeping for items deleted more than 90 days ago.
- 81cd8eb: A new device's first sync writes each page of pulled items at once, so large histories land much faster.
- d449ce0: World clock cities show their country's flag.
- Updated dependencies [b8672c5]
- Updated dependencies [db251cf]
- Updated dependencies [cddfb47]
- Updated dependencies [436f6d6]
- Updated dependencies [81cd8eb]
- Updated dependencies [d449ce0]
  - @cuewise/app@1.26.1
  - @cuewise/shared@1.28.1
  - @cuewise/storage@1.28.1
  - @cuewise/sync-engine@0.5.1
  - @cuewise/sync-client@0.3.3

## 0.11.0

### Minor Changes

- 0fb4598: Habits show streaks on their pills and in a new Insights section.
- e817e12: Add "Check for Updates…" to the menu bar menu.

### Patch Changes

- 51f01b9: Scheduled reminders with a daily target show today's progress.
- Updated dependencies [0fb4598]
- Updated dependencies [51f01b9]
  - @cuewise/app@1.26.0
  - @cuewise/shared@1.28.0
  - @cuewise/storage@1.28.0
  - @cuewise/sync-engine@0.5.0
  - @cuewise/ui@1.28.0
  - @cuewise/sync-client@0.3.2

## 0.10.0

### Minor Changes

- 13b1c5c: Insights shows a weekly focus heatmap.
- 8871201: Add keyboard shortcuts and a command palette (Cmd/Ctrl+K).
- 9f14aef: Connect a Notion table from Settings in the macOS app.
- 669eb60: Reminders that fire while Cuewise is open show a card with Done and Snooze.
- a3a8983: Add a world clock that shows up to four cities on the new tab.

### Patch Changes

- 1586eff: Focus mode now shows the same photo as a just-refreshed background.
- 053f045: Leaving the Pomodoro page now stops its sound.
- 57ed30f: A device locked out of Cloud Sync can delete the account and start over.
- 6de5aba: Reconnect works on a device that joined Cloud Sync by pairing.
- 5479fba: Cloud sync no longer loses an edit when a save fails.
- Updated dependencies [13b1c5c]
- Updated dependencies [8871201]
- Updated dependencies [9f14aef]
- Updated dependencies [1586eff]
- Updated dependencies [669eb60]
- Updated dependencies [053f045]
- Updated dependencies [57ed30f]
- Updated dependencies [6de5aba]
- Updated dependencies [5479fba]
- Updated dependencies [a3a8983]
  - @cuewise/app@1.25.0
  - @cuewise/shared@1.27.0
  - @cuewise/storage@1.27.0
  - @cuewise/sync-engine@0.4.1
  - @cuewise/sync-client@0.3.1
  - @cuewise/ui@1.27.0

## 0.9.0

### Minor Changes

- 48ddcba: Save a selection from any page as a concept or quote: right-click, the toolbar icon, or Alt+Shift+C.
- 1e93525: Today's Focus shows unfinished tasks from earlier days, with Move all to today.

### Patch Changes

- 48ddcba: Interval reminders can keep to active hours and stop after a daily target.
- 48ddcba: Reminders fire more reliably, and Settings can send a test notification.
- 48ddcba: Cloud sync, concept cards and background photos are more reliable.
- Updated dependencies [48ddcba]
- Updated dependencies [48ddcba]
- Updated dependencies [48ddcba]
- Updated dependencies [48ddcba]
- Updated dependencies [1e93525]
  - @cuewise/app@1.24.0
  - @cuewise/shared@1.26.0
  - @cuewise/storage@1.26.0
  - @cuewise/sync-client@0.3.0
  - @cuewise/sync-engine@0.4.0
  - @cuewise/ui@1.26.0

## 0.8.2

### Patch Changes

- bc13d08: The glass background no longer gives up on a slow connection, so it arrives without a refresh.
- 2b4de6e: Moving between the new tab and another page no longer lets the weather refresh past its own rate limit while the forecast service is down.
- Updated dependencies [bc13d08]
- Updated dependencies [2b4de6e]
  - @cuewise/app@1.23.2

## 0.8.1

### Patch Changes

- a2e35dc: Requesting a feature no longer needs a GitHub account — Settings now links to a short form on cuewise.app.
- 3993c9b: External links in the macOS app now open in your browser instead of doing nothing.
- 9786286: The weather popover's hourly strip now rolls into tomorrow instead of emptying out at the end of the day, and a window left open refreshes itself rather than keeping the reading it started with. A reading whose age can no longer be trusted says so and refreshes, instead of claiming it was updated just now — as does the calendar strip when its own last-sync time is unreadable.
- Updated dependencies [a2e35dc]
- Updated dependencies [9786286]
  - @cuewise/shared@1.25.1
  - @cuewise/app@1.23.1
  - @cuewise/storage@1.25.1
  - @cuewise/sync-client@0.2.1
  - @cuewise/sync-engine@0.3.1
  - @cuewise/ui@1.25.1

## 0.8.0

### Minor Changes

- b215f72: Connect a new device by approving it from one you already have — no recovery code typing; a short code on both screens confirms it's really your device.
- ed14709: Home widgets are now discoverable from the new tab and during onboarding.
- 67744a5: A notes scratchpad on the new tab.

### Patch Changes

- 7008a7b: Connecting a new device no longer reverts settings you chose on another device to their defaults.
- dc30188: Stop Cloud Sync asking the server about your recovery code every five minutes. The extension re-checked it on every background wake — around 288 requests a day — even though the only thing that reads the answer is a banner in the Cloud Sync settings panel. The check now runs when that panel asks for it, and the background one runs only if this device has actually lost its key, which is the case where the answer changes anything.
- 340e2a5: Device pairing now stops straight away if the other device's key arrives damaged, instead of waiting out the full ten minutes.
- fa44878: Turning the weather widget back on no longer undoes a city you removed or changed at the same moment.
- fa44878: The add-widget panel now stays put while you scroll, is reachable by keyboard, and keeps the weather location control visible after you pick a city.
- 1039e43: Escape no longer ends onboarding while you are typing, Settings lists the same home widgets as the picker, and presets show which one you are on.
- Updated dependencies [93c497f]
- Updated dependencies [b215f72]
- Updated dependencies [2d84067]
- Updated dependencies [7008a7b]
- Updated dependencies [dc30188]
- Updated dependencies [641ac48]
- Updated dependencies [3587c5b]
- Updated dependencies [ed14709]
- Updated dependencies [67744a5]
- Updated dependencies [340e2a5]
- Updated dependencies [fa44878]
- Updated dependencies [fa44878]
- Updated dependencies [1039e43]
  - @cuewise/app@1.23.0
  - @cuewise/storage@1.25.0
  - @cuewise/sync-engine@0.3.0
  - @cuewise/sync-client@0.2.0
  - @cuewise/shared@1.25.0
  - @cuewise/ui@1.25.0

## 0.7.0

### Minor Changes

- 407c43f: Space now moves the new tab along: it reveals a recall card's answer, and gives you a new quote the rest of the time. The reveal button says so on hover. Grading stays on 1/2/3.

### Patch Changes

- Updated dependencies [407c43f]
  - @cuewise/app@1.22.0

## 0.6.0

### Minor Changes

- 9c2e322: Cloud Sync is faster and less silent. Edits now reach your other devices in seconds rather than up to ten minutes, and an edit made while a sync was running is no longer dropped. The quick menu shows your account, when it last synced, and a sync button. Sync now warns you when an account has no recovery code or a sign-in has lost authorisation, instead of looking fine. And a setup that fails after your account has been created now hands you the recovery code it made rather than discarding it — without that code, the account it left behind could never be opened again.

### Patch Changes

- f4b91a3: The Mac app can now be built with a web inspector, for diagnosing sign-in and Cloud Sync. Until now only the development build had one, and the development build can't receive the deep links those features depend on — so the parts most worth inspecting were the parts you couldn't reach. The inspector is off unless a build asks for it, so a released app never carries one.
- Updated dependencies [9c2e322]
  - @cuewise/app@1.21.0
  - @cuewise/sync-engine@0.2.0
  - @cuewise/sync-client@0.1.7

## 0.5.0

### Minor Changes

- Colour release: the Pomodoro page follows your theme instead of always showing a photo, hover and placeholder colours start working throughout the app, the background controls get a Settings section of their own, and an edit made on one device stops being reverted by another.

### Patch Changes

- 8b5d67c: The Pomodoro page now follows your colour theme. It was showing a scenic photo on every theme — including Purple, Forest and Rose, where the rest of Cuewise uses your theme's own colours — so picking a plain theme gave you a clean home page and then a full photo the moment you opened the timer. The photo belongs to the Glass theme. On the other themes the timer, the agenda beside it, the music player and the page header now use your theme's colours instead of the white-on-dark styling they needed over a photo — so they stay readable in light mode. Focus mode still shows the photo whichever theme you use, since that's the point of it.

  Three things in the music player start working along the way: the pulsing dot that marks something as playing, the tint behind the ambient sound icon, and the play button's filled state while something is playing. All three were written against a colour Cuewise doesn't define, so they had quietly never rendered at all.

  Elsewhere in the same corners: the page header's navigation tabs and Back button get their hover colour back, the "now" marker in the agenda becomes visible again, and the timer's progress ring and session dots keep enough contrast to read on a light page.

  Two quieter repairs. The Pomodoro page was painting its own copy of the Glass wallpaper on top of the one Cuewise already draws behind every page, so the photo was dimmed and blurred twice over and the readability sliders bit harder there than anywhere else — the Pomodoro page now shows the same photo, at the same strength, as the rest of the app. And focus mode keeps the day's photo instead of picking a new one each time you enter it.

- The background photo, your own image and the readability sliders now have a **Background** section of their own in Settings, instead of sitting under Focus mode. They were never controlled by the Focus mode switch — turning it off left them exactly as they were — and they set the wallpaper you see on the Glass theme, not just the one in focus mode. Focus mode now holds only the things it actually turns on.

  Searching your settings also lands you on a control instead of a blank panel. Words like "format", "breaks", "digital" and "custom" matched a section but nothing inside it, so the section opened empty — and the settings they describe live behind a switch that was turned off, which is exactly when you'd be searching for them. Those searches now land on the switch that reveals them.

- b35aca6: Fix goals, quotes and reminders edited on one device being reverted on another. A page that was already open never learned that a sync pull had changed its data, so the next edit made there saved its own stale copy over what arrived — losing a completed task, a changed due date or an added subtask, in either direction. Open pages now pick up changes as they land.

  Also stop a goal, reminder or collection list that cannot be read from being reported as an empty one. Those lists are saved back whole, so a read that failed mid-session could turn into an empty list being saved over real data and synced everywhere. A failed read is now refused, the way quotes already were.

- 028b733: Hover and placeholder colours around the app start working. Buttons, tabs and links that were meant to brighten as your pointer passes over them had been sitting still, and text you haven't typed yet — search boxes, the quote editor, the goal field — was showing in the browser's own grey rather than your theme's. Both were written correctly; the styling behind them had never been generated.

  The sound panel gets its colour back too: the selected soundscape, the active tab and the "Add" button were all painted in a highlight colour Cuewise never actually defined, so a picked soundscape looked the same as an unpicked one. Each theme's highlight is now the deeper shade of its own colour — violet for Purple, green for Forest, rose for Rose, and a brighter white for Glass.

- Updated dependencies
- Updated dependencies [8b5d67c]
- Updated dependencies
- Updated dependencies [b35aca6]
- Updated dependencies [028b733]
  - @cuewise/app@1.20.0
  - @cuewise/storage@1.22.0
  - @cuewise/sync-engine@0.1.7

## 0.4.0

### Minor Changes

- Reliability release: settings stored one at a time so two devices can no longer overwrite each other, a Cloud Sync panel that says plainly when sync isn't working instead of showing a healthy one, fixes for several ways your quotes, calendar and exports could change behind you, and **C** on the new tab to swap between your quote and a concept card that's due.

### Patch Changes

- Cloud Sync now tells you when it isn't working. A sync that fails no longer shows as active with a fresh "Last synced" time, and "Sync now" always reports what actually happened, on both the extension and the Mac app, instead of reporting success for a sync that didn't complete. When something goes wrong you'll see what kind of problem it is — offline, a problem on our side, or something on this device — with your account details and controls still available. A device that can't read its encryption key asks for your recovery code instead of saying your sign-in expired, and stops retrying a sync it cannot complete. When Cuewise can't tell you whether this device synced recently, it says so rather than showing nothing.

  Disconnecting Cloud Sync now stops a sync already in progress. Previously a sync that was mid-download kept writing the disconnected account's goals, quotes and settings onto this device, and could leave behind a bookmark that made the next connection silently skip everything before it. Connecting now always starts from a clean bookmark, so a reconnect can no longer inherit one from a different account. Disconnecting while Cloud Sync is still setting up undoes what setup had started, rather than finishing behind you and switching itself back on — and if it had already created your account, it still shows you the recovery code, which is the only way back into it.

- Press **C** on the new tab to swap between your quote and a concept card that's due for review, in either direction. Until now a card only appeared when the rotation decided to show one, and the only way back to a quote was to grade it. Your surfacing and cadence settings still work exactly as before — the key just lets you reach either one when you want it. Holding **C** swaps once rather than flickering between the two while the key is down, and the shortcut stays out of the way while you're typing, when a dialog is open, or while the welcome screen is up.
- Fix several ways your data could quietly change behind you. Favouriting a quote could leave an older, unreadable copy of it behind, and that copy could then win on your other devices — the favourited version now replaces it everywhere. If moving your quote library to its new home was interrupted, retrying could overwrite quotes added since; the retry now merges instead, and if Cuewise cannot clear the old storage afterwards it empties it rather than leaving a copy that could bring back a quote you deleted. When Cuewise cannot read some cached calendar events, it refetches your agenda instead of showing the gaps as your real schedule for the rest of the day. A backup now includes quotes you only favourited or hid, which a "complete" export was leaving out.

  Importing a file that uses a category or session type this version does not recognise now tells you it was re-filed, rather than changing your data silently — and says so once per kind ("12 quotes had unrecognised categories…") instead of once per row, with the list capped at five and a count of the rest, so the Import button stays where you can reach it.

  Cuewise also checks its own saved data before showing it. If a note, goal or setting on your device ever ends up in a shape this version cannot read — after a downgrade, or a sync from a newer device — that one item is skipped instead of breaking the page, and a stored list containing a corrupt row no longer stops the whole list being read. Nothing else is touched, and anything a newer version added is left exactly as it was.

- Settings are now stored one at a time rather than as a single record. Changing a setting on one device can no longer overwrite a change arriving from another, and settings you have never touched follow Cuewise's defaults, so improvements to those defaults reach you instead of being frozen at whatever they were when you first changed something. Turning on cloud sync is the exception: it uploads your settings in full so every device starts from the same place, which fixes them at their current values from then on.

  This also fixes settings that could silently revert. Changing two settings in quick succession — nudging a slider while flipping a toggle — could quietly undo the first change, in the moment and on disk. Quote filter preferences were saved by a separate path that never reached cloud sync, so they stayed on one device; they now sync like every other preference. Settings survive a change arriving from another device mid-edit, and a setting changed on another device now appears straight away — the open page used to keep showing the old values until you changed something else or reloaded, so a theme you picked on your laptop looked like it hadn't arrived. If storage is full, saving a setting says so instead of appearing to succeed.

- Updated dependencies
- Updated dependencies
- Updated dependencies [cd561f9]
- Updated dependencies [c011261]
- Updated dependencies
- Updated dependencies
- Updated dependencies
  - @cuewise/app@1.19.0
  - @cuewise/shared@1.21.0
  - @cuewise/storage@1.21.0
  - @cuewise/ui@1.21.0
  - @cuewise/sync-client@0.1.6
  - @cuewise/sync-engine@0.1.6

## 0.3.0

### Minor Changes

- b96a7ae: See the weather on your new tab — current conditions and the rest of today's forecast, from a city you pick yourself. Off until you turn it on, no location permission ever requested, and requests go through Cuewise's own proxy so your browser never talks to a weather company.

### Patch Changes

- Updated dependencies [b96a7ae]
  - @cuewise/app@1.18.0
  - @cuewise/shared@1.20.0
  - @cuewise/storage@1.20.0
  - @cuewise/ui@1.20.0
  - @cuewise/sync-client@0.1.5
  - @cuewise/sync-engine@0.1.5

## 0.2.3

### Patch Changes

- 00997df: Keep the photo credit and its "new background" button on the home and Pomodoro pages, where the background is the point. Goals, Quotes, Insights and Concepts no longer have it sitting over their content in the bottom-left corner.
- Updated dependencies [00997df]
- Updated dependencies [62e6a93]
- Updated dependencies [d5cd0b3]
- Updated dependencies [ad4039b]
- Updated dependencies
- Updated dependencies [a89fed0]
  - @cuewise/app@1.17.0
  - @cuewise/shared@1.19.0
  - @cuewise/storage@1.19.0
  - @cuewise/ui@1.19.0
  - @cuewise/sync-client@0.1.4
  - @cuewise/sync-engine@0.1.4

## 0.2.2

### Patch Changes

- Updated dependencies [0559dd2]
- Updated dependencies
- Updated dependencies [328ff4a]
  - @cuewise/shared@1.18.0
  - @cuewise/storage@1.18.0
  - @cuewise/ui@1.18.0
  - @cuewise/app@1.16.2
  - @cuewise/sync-client@0.1.3
  - @cuewise/sync-engine@0.1.3

## 0.2.1

### Patch Changes

- The seeded Pomodoro-music playlists now lead with a CueWise-owned Deep Focus playlist, replacing the broken third-party Lofi Hip Hop default whose first video was removed (grey tile, dead embed). The old third-party Deep Focus entry is gone too; a saved Deep Focus selection rolls onto the new playlist automatically.
- Updated dependencies
  - @cuewise/shared@1.17.1
  - @cuewise/app@1.16.1
  - @cuewise/storage@1.17.1
  - @cuewise/sync-client@0.1.2
  - @cuewise/sync-engine@0.1.2
  - @cuewise/ui@1.17.1

## 0.2.0

### Minor Changes

- 374d7a8: Tasks now roll into Today automatically when their due date arrives. Incomplete tasks whose deadline is today or earlier move into the Today list on load and at midnight (including when the machine wakes past midnight), instead of waiting for a manual transfer (tasks you've deliberately scheduled for a future day stay put). A new "Auto-roll due tasks" toggle in goal settings turns it off; manual transfer counts are unaffected.

### Patch Changes

- e83d0b1: Goal edits and data imports now surface storage write failures instead of silently reverting. When a write fails (e.g. storage quota), editing, linking, adding, deleting, transferring, or re-dating a task shows an error toast and keeps the previous state, rather than displaying a change that would vanish on the next reload. Imports no longer report "Successfully imported" when the write never landed — a quota failure now shows the storage-full message and honest partial counts.
- 2169ac2: Storage-full errors are now recognized on the macOS app (and any localStorage-backed context): a quota failure surfaces as "storage is full" guidance instead of a generic retry suggestion that could never succeed.
- Updated dependencies [374d7a8]
- Updated dependencies [e83d0b1]
- Updated dependencies [2169ac2]
  - @cuewise/app@1.16.0
  - @cuewise/shared@1.17.0
  - @cuewise/storage@1.17.0
  - @cuewise/sync-client@0.1.1
  - @cuewise/sync-engine@0.1.1
  - @cuewise/ui@1.17.0

## 0.1.1

### Patch Changes

- Updated dependencies [c81b692]
  - @cuewise/ui@1.16.0
  - @cuewise/app@1.15.1
