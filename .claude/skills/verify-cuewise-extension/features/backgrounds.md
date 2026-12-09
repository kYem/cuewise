# Drawn backgrounds and the glass theme

With the glass theme, Settings › Background › Drawn paints a generated scene behind the home page, with a caption and a "New background" button.

## Sub-features

- `background.drawn`: the Drawn option shows as pressed and the scene renders.
- `background.next`: "New background" draws another scene and changes the caption.
- `background.dark`: switching to dark redraws the scene in an open tab, with no reload.

## How to get to it (user POV)

- Menu › Settings › Background › Drawn, with the glass colour theme on.

## Driving it with drive.mts

Preconditions: glass theme. Seed `settings.colorTheme: 'glass'` in both `chrome.storage.local` and `chrome.storage.sync`, then reload.

- Journey: `node scripts/drive.mts drawn-background`.
- Caption: the `<p>` before the "New background" button. Dark captions include "Starlit ridges", "Northern lights", "Rose night" and "Clear night".

## Gotchas

- The journeys seed theme settings in both `local` and `sync`; do the same when seeding.
- The scene takes about a second to paint; wait before shooting.
