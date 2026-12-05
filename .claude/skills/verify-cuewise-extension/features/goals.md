# Today's goals

The new tab's "Today's Focus" card lists today's goals; the user adds one by typing and pressing Enter, ticks it off, or moves it to tomorrow.

## Sub-features

- `goals.add`: add a goal from the card's input.
- `goals.complete`: tick a goal; the counter (`0/1`) updates.
- `goals.persist`: goals survive a reload and are stored under `goals`.

## How to get to it (user POV)

- Open a new tab. The card is centred on the home page.
- The Goals button (top left) opens the full goals page.

## Driving it with drive.mts

Preconditions: fresh profile.

- Add: `page.getByRole('textbox', { name: 'Add a goal' }).first()`, fill and press Enter. The goal text is visible.
- Persist: `stored('goals')` holds `{ text, completed: false, date }`; after `page.reload()` the text is still visible.
- Complete: click `getByRole('button', { name: 'Mark as complete' })`; the counter reads `1/1`.
- Journey: `node scripts/drive.mts goals` covers add and persist.

## Gotchas

- Two "Add a goal" textboxes can exist (card and empty state); take `.first()`.
- The page fades in after load; `ctx.shot` waits for animations, a bare `page.screenshot` may capture only the background.
