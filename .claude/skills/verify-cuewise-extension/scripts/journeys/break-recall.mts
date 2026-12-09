import type { JourneyContext } from '../drive.mts';

const today = new Date().toISOString().slice(0, 10);

const card = (id: string, term: string, definition: string, tags: string[]) => ({
  id,
  term,
  definition,
  tags,
  createdAt: '2026-11-01T00:00:00.000Z',
  schedule: { dueDate: today, interval: 0, easeFactor: 2.5, repetitions: 0, lapses: 0 },
});

const CARDS = [
  card('c1', 'Confirmation bias', 'The tendency to seek, interpret, and remember information in a way that confirms what you already believe.', ['psychology']),
  card('c2', 'Idempotency', 'An operation that has the same effect whether it runs once or many times.', ['distributed-systems']),
  card('c3', 'Opportunity cost', 'The value of the best alternative you give up when you make a choice.', ['economics']),
];

/** Seeds three due cards, skips the Pomodoro timer to a break, and shoots the recall card beside the timer. */
export async function run({ session, expect, openNewTab, shot }: JourneyContext) {
  const page = await openNewTab(session);
  await session.worker.evaluate(
    async ({ cards }) => {
      await chrome.storage.local.set({ conceptCards: cards });
    },
    { cards: CARDS }
  );
  await page.setViewportSize({ width: 1440, height: 810 });
  await page.goto(`chrome-extension://${session.extensionId}/index.html#pomodoro`);
  await page.getByTitle('Skip to break').click();
  await expect(page.getByText('Just rest')).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(3000);
  await shot(page, '1-break-recall');
  await page.getByRole('button', { name: /Reveal answer/ }).click();
  await page.waitForTimeout(800);
  await shot(page, '2-break-recall-revealed');
}
