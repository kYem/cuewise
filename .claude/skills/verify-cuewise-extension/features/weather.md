# Weather widget location

The Weather widget shows conditions for a chosen city. The city is picked in the widget picker and changed from the weather popover header.

## Sub-features

- `weather.pick`: search a city in the widget picker; the picker collapses to one "Change location" line.
- `weather.change`: the "Weather details" popover's "Change location" button reopens the search; Enter picks the first match.

## How to get to it (user POV)

- "Add a widget" on the home page, tick Weather, search a city. Click the city on the home page to open the popover.

## Driving it with drive.mts

Preconditions: fresh profile; the city search needs network.

- Journey: `node scripts/drive.mts weather-location`.
- Search: `getByLabel('Search for a city')`, options `getByRole('option', { name: /^<city>/ })`.
- Done: the header button's name becomes `Change location, now <city>`.

## Gotchas

- The Weather checkbox may already be on; check before clicking.
- The journey presses Escape twice to close the picker before reloading.
