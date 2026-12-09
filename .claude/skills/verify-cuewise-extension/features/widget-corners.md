# Widget corners

Settings › Home screen toggles each widget and sets which side it sits on. The widget picker on the home page shows the same position controls.

## Sub-features

- `corners.toggle`: a widget's checkbox turns it on or off.
- `corners.side`: the `<widget> position` group's Left and Right buttons; Weather and Inbox start on the right.
- `corners.center`: with Clock off, World clock moves to the centre and loses its position group.
- `corners.search`: searching settings for "corner" finds the position controls.

## How to get to it (user POV)

- Menu › Settings › Home screen, or "Add a widget" on the home page.

## Driving it with drive.mts

Preconditions: fresh profile. The Inbox rows only show in a build with the Gmail flags (see `inbox.md`).

- Journey: `node scripts/drive.mts widget-corners`.
- Toggle with focus and Space: `getByRole('checkbox', { name, exact: true }).focus()` then `keyboard.press('Space')`.
- Persistence: `stored('settings.<widget>Position')` is `left` or `right`, and the picker shows the same after a reload.

## Gotchas

- The journey flips and moves Inbox, so build with the Gmail flags or those steps fail.
