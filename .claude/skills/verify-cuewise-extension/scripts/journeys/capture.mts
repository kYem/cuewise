import type { JourneyContext } from '../drive.mts';

const PAGE_URL = 'https://example.com/glossary';

export async function run({ session, expect, openNewTab, shot, stored }: JourneyContext) {
  // The native context-menu click can't be automated; seed the draft it leaves, retrying until
  // the worker has storage.
  const seed = (draft: Record<string, string>) =>
    expect(async () => {
      await session.worker.evaluate((v) => chrome.storage.session.set({ captureDraft: v }), draft);
    }).toPass({ timeout: 5_000 });
  const openPopup = async () => {
    const popup = await session.context.newPage();
    await popup.goto(`chrome-extension://${session.extensionId}/popup.html`);
    return popup;
  };

  const tab = await openNewTab(session);
  await tab.goto(`chrome-extension://${session.extensionId}/index.html#concepts`);
  await expect(tab.getByText('No concepts yet')).toBeVisible();

  await seed({
    kind: 'concept',
    text: 'Idempotence\nSame effect however many times it runs.',
    pageUrl: PAGE_URL,
    pageTitle: 'Glossary',
  });
  const concept = await openPopup();
  await expect(concept.getByLabel('Term')).toBeFocused();
  await expect(concept.getByText(/From: example\.com/)).toBeVisible();
  await shot(concept, '1-concept-form');
  await concept.keyboard.type('Idempotency');
  await concept.getByRole('button', { name: 'Save' }).click();
  await expect(concept.getByRole('button', { name: 'Saved' })).toBeVisible();
  await shot(concept, '2-concept-saved');
  await expect(tab.getByText('Idempotency')).toBeVisible();
  await shot(tab, '3-concepts-page-live');
  await tab.reload();
  await expect(tab.getByText('Idempotency')).toBeVisible();

  await seed({
    kind: 'quote',
    text: 'Be yourself; everyone else is already taken.\n— Oscar Wilde',
    pageUrl: PAGE_URL,
    pageTitle: 'Wilde',
  });
  const quote = await openPopup();
  await expect(quote.getByLabel('Author')).toHaveValue('Oscar Wilde');
  await quote.getByLabel('Author').press('Enter');
  await expect(quote.getByRole('button', { name: 'Saved' })).toBeVisible();
  await shot(quote, '4-quote-saved');

  const cards = (await stored<{ term: string; sourceUrl?: string }[]>('conceptCards')) ?? [];
  const quotes = (await stored<{ author: string; isCustom?: boolean }[]>('customQuotes')) ?? [];
  expect(cards.map((c) => c.term)).toContain('Idempotency');
  expect(quotes.map((q) => q.author)).toContain('Oscar Wilde');
  const draft = await session.worker.evaluate(() => chrome.storage.session.get('captureDraft'));
  expect(draft).toEqual({});
  return { cards: cards.length, quotes: quotes.length };
}
