# Inbox

New mail from connected inboxes (Gmail, Resend): rows in Settings › Inbox to connect each one, and an opt-in widget on the new tab that lists the latest emails per inbox.

## Sub-features

- `inbox.settings-rows`: Gmail and Resend rows in Settings › Inbox, separated by a divider, then "Sound for new mail" and "Hold new mail during focus sessions".
- `inbox.widget`: the Mail tile and its popover. A dot marks unseen mail; a red dot marks an inbox that needs reconnecting.
- `inbox.widget-states`: one inbox (named in the header), several inboxes (a section each), empty, checking, reconnect.
- `inbox.widget-corner`: the widget picker moves the widget to the left or right corner.
- `inbox.toolbar-popup`: clicking the toolbar icon lists due reminders (Done, Snooze) and each inbox's recent mail; the icon's badge counts unseen mail.

## How to get to it (user POV)

- Settings rows: gear, Settings, then `Inbox` in the section nav (a sync build for Resend, or the Gmail flags).
- Widget: the "Add a widget" chip (top left), turn on Inbox; the Mail tile appears beside Notes.
- Toolbar popup: click the Cuewise icon with no text selected.

## Driving it with drive.mts

Preconditions: a sync build for Resend. Gmail needs `VITE_GMAIL_INBOX=true` and any `VITE_GOOGLE_OAUTH_CLIENT_ID` on `build.sh`; without them only Resend appears.

- Settings rows: `inbox-rows` (Connect Gmail, and Resend's signed-out "Sign in…"; needs the Gmail flags), `inbox-signed-out` (Resend's "Sign in…" opens Account & Sync), `inbox-resend-rows` (connected Resend against a stub API: inbox names, many long inboxes at 500px, no inboxes, an old Worker, a broken feed) and `inbox-resend-worst` (slow load, 500/429/409/404, non-Latin, RTL and unbroken addresses, focus); both share `scripts/resend-stub.mts`. Build them with `VITE_SYNC_API_BASE_URL=http://127.0.0.1:48721 pnpm exec vite build --mode development --outDir "$TMPDIR/cuewise-verify/ext" --emptyOutDir` in `apps/browser-extension`: only a development build lets the extension reach 127.0.0.1.
- Widget with sample data: `inbox-widget`. Worst-case data at 1280, 500 and 320px, 200% text, empty, one email and reconnect: `inbox-worst`.
- Open the widget with `getByRole('button', { name: /^Inbox/ })`; its popover is `getByRole('dialog')`.
- Toolbar popup: `apps/browser-extension/e2e/toolbar-popup.spec.ts` seeds mail and fired reminders, opens `popup.html` as a page, snoozes one, marks one done, reads the badge with `chrome.action.getBadgeText({})` in the worker, and checks an empty inbox's line.

## Gotchas

- Headless Chrome can't sign in to Gmail or Resend, so the widget journeys seed `inboxWatch:<provider>` in `chrome.storage.local` with what the watcher saves after a poll. Real polling and the links into the provider are not driven.
- `inboxWidgetSeenAt` decides which rows count as new; opening the widget moves it forward, so seed it before the first open.
- Below about 400px the right-hand nav covers the Mail tile and a click fails with "subtree intercepts pointer events"; focus the tile and press Enter instead.
