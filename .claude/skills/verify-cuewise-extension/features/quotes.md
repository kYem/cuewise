# Quotes

The new tab shows a quote; the Quotes page (`#quotes`) lists them with filters (All, Mine, Favorites, Hidden), collections and bulk actions.

## Sub-features

- `quotes.add`: "Add Quote" form; the quote appears under Mine.
- `quotes.collections`: create a collection on the Collections tab, add quotes with the bulk bar's "Add to collection".
- `quotes.edit`: "Edit quote" on a row opens the Edit Quote dialog.
- `quotes.delete`: "Delete quote" shows a "Deleting quote" toast with Undo; the delete is stored only after the toast ends.
- `quotes.hide`: "Hide from new tab" moves a quote to Hidden, with Undo.
- `quotes.reset`: Settings › "Reset quotes", tapped twice.

## How to get to it (user POV)

- The quote is on the home page; the full page is Menu › Quotes, or `#quotes`.

## Driving it with drive.mts

Preconditions: fresh profile (built-in quotes only).

- `quotes-flows`: add, collection, edit, delete with Undo, delete for real, reset, and shoots the page headers on other routes.
- `quotes-critique`: layout at 1440, 1024 and phone, selection, hide and Undo.
- `quotes-theme`: the page in the purple and forest themes, including the empty Favorites state.
- Row actions show on hover: `row.hover()` before clicking them.
- Persistence: `stored('customQuotes')` after the toast window (about 6 seconds).

## Gotchas

- The select-all checkbox is visually hidden; use `check({ force: true })`.
- Filter buttons carry their count in the name (`Mine 1`); match with `/^Mine/`.
