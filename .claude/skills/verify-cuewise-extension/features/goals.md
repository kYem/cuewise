# Today's goals

The new tab's "Today's Focus" card lists today's goals; the user adds one by typing and pressing Enter and ticks it off.

## Sub-features

- `goals.add`: add a goal from the card's input.
- `goals.complete`: tick a goal; the progress ring reads `1/1`.
- `goals.persist`: goals survive a reload and are stored under `goals`.
- `goals.transfer`: "Transfer to tomorrow" on an open goal row, shown only after `goalTransferTime` (20:00 by default).

## How to get to it (user POV)

- Open a new tab. The card is centred on the home page.
- The Goals button (top left) opens a dropdown of objectives; the full goals page is Menu › Goals (`#goals`).

## Driving it with drive.mts

Preconditions: fresh profile.

- Journey: `node scripts/drive.mts goals` covers add, persist and complete.
- Add: `page.getByRole('textbox', { name: 'Add a goal' }).first()`, fill and press Enter.
- Persist: `stored('goals')` holds `{ id, text, completed: false, date }`; after `page.reload()` the text is still visible.
- Complete: click `getByRole('button', { name: 'Mark as complete' })`; expect `getByRole('img', { name: '1 of 1 goals completed' })`.

## Gotchas

- The progress ring only renders once there is a goal.
- Transfer depends on the clock; set `goalTransferTime` earlier in Settings before driving it.
- The page fades in after load; `ctx.shot` waits for animations, a bare `page.screenshot` may capture only the background.
