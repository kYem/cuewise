import type { JourneyContext } from '../drive.mts';

const today = new Date().toISOString().slice(0, 10);

const card = (id: string, term: string, definition: string, tags: string[], details?: string) => ({
  id,
  term,
  definition,
  details,
  tags,
  createdAt: '2026-11-01T00:00:00.000Z',
  schedule: { dueDate: today, interval: 0, easeFactor: 2.5, repetitions: 0, lapses: 0 },
});

const CARDS = [
  card(
    'c1',
    'Variable',
    'A named storage location that holds a value which can change while a program runs.',
    ['computer-science'],
    'Declaring one binds a name to memory; assignment replaces the value it holds.'
  ),
  card('c2', 'Saga pattern', 'A sequence of local transactions where each step publishes an event and failures run compensating actions.', ['architecture']),
  card('c3', 'Idempotency', 'An operation that has the same effect whether it runs once or many times.', ['distributed-systems']),
];

/** Seeds three due cards in queue framing, then shoots the Recall card before and after reveal at desktop and phone sizes. */
export async function run({ session, expect, openNewTab, shot }: JourneyContext) {
  const page = await openNewTab(session);
  await session.worker.evaluate(
    async ({ cards }) => {
      await chrome.storage.local.set({
        conceptCards: cards,
        'settings.conceptFraming': 'queue',
        'settings.conceptCadence': 'every',
      });
    },
    { cards: CARDS }
  );
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Variable' })).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(2500);
  await shot(page, '1-recall-unrevealed');
  await page.getByRole('button', { name: /Reveal answer/ }).click();
  await page.waitForTimeout(800);
  await shot(page, '2-recall-revealed');
  const good = await page.getByRole('button', { name: /^Good/ }).boundingBox();
  expect(good && good.y + good.height).toBeLessThanOrEqual(720);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.waitForTimeout(500);
  await shot(page, '3-recall-revealed-1440');
  await page.getByText('How it works').click();
  await expect(page.getByText(CARDS[0].details ?? '')).toBeVisible();
  await shot(page, '4-details-open-1440');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(500);
  await shot(page, '5-recall-revealed-phone');
}
