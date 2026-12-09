# Recall card

The new tab shows a Recall card for concept cards that are due: the term first, then the answer on reveal, then grade buttons.

## Sub-features

- `recall.reveal`: "Reveal answer" shows the definition and the grade buttons.
- `recall.grade`: grade buttons such as "Good" stay on screen at 720px tall.
- `recall.details`: "How it works" expands a card's `details`.

## How to get to it (user POV)

- Open a new tab with at least one concept card due today. The card sits on the home page.

## Driving it with drive.mts

Preconditions: due cards in storage. A fresh profile has none, so seed them.

- Journey: `node scripts/drive.mts recall-card` seeds three due cards, then reveals and opens details at desktop and phone sizes.
- Seed through the worker: `conceptCards` (each with `schedule.dueDate` today), `settings.conceptFraming: 'queue'`, `settings.conceptCadence: 'every'`, then `page.reload()`.
- Ready: `getByRole('heading', { name: <term> })`. Reveal: `getByRole('button', { name: /Reveal answer/ })`.

## Gotchas

- `conceptCadence` defaults to `'third'`, so the card shows on every third tab; `'every'` makes it show on each one.
- Seeding is setup, not the action under test: reveal and grade through the UI.
