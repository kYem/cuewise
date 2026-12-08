import type { Quote } from '@cuewise/shared';
import { expect, type Page, test, type Worker } from '@playwright/test';
import {
  buildExtension,
  type ExtensionSession,
  launchExtension,
  openNewTab,
} from './extension-harness';

const UNDO_WINDOW_MS = 5_000;

// Inline: Playwright cannot load the CommonJS test-utils factories.
function customQuote(id: string, text: string): Quote {
  return {
    id,
    text,
    author: 'E2E',
    category: 'inspiration',
    isCustom: true,
    isFavorite: false,
    isHidden: false,
    viewCount: 0,
  };
}

test.beforeAll(() => {
  buildExtension();
});

async function readCustomQuotes(worker: Worker): Promise<Quote[]> {
  return worker.evaluate(
    async () => ((await chrome.storage.local.get('customQuotes')).customQuotes ?? []) as Quote[]
  );
}

async function parkedDeleteCount(worker: Worker): Promise<number> {
  return worker.evaluate(
    async () =>
      Object.keys((await chrome.storage.local.get('pendingQuoteDeletes')).pendingQuoteDeletes ?? {})
        .length
  );
}

async function openQuotesWith(
  session: ExtensionSession,
  quote: Quote,
  ...others: Quote[]
): Promise<Page> {
  await expect(async () => {
    await session.worker.evaluate(
      (values) => chrome.storage.local.set({ customQuotes: values }),
      [quote, ...others]
    );
  }).toPass({ timeout: 5_000 });
  const page = await openNewTab(session);
  await page.goto(`chrome-extension://${session.extensionId}/index.html#quotes`);
  await expect(page.getByText(quote.text)).toBeVisible();
  return page;
}

test('a quote deleted just before the tab closes is gone in the next tab', async () => {
  test.setTimeout(60_000);
  const session = await launchExtension();
  const quote = customQuote('e2e-closing', 'Deleted as the tab closes');
  const kept = customQuote('e2e-kept', 'Kept to show the list has loaded');
  const page = await openQuotesWith(session, quote, kept);

  await page
    .getByText(quote.text)
    .locator('xpath=ancestor::*[.//button[@aria-label="Delete quote"]][1]')
    .getByRole('button', { name: 'Delete quote' })
    .click();
  await expect.poll(() => parkedDeleteCount(session.worker)).toBe(1);
  await page.close();

  const next = await openNewTab(session, { firstVisit: false });
  await next.goto(`chrome-extension://${session.extensionId}/index.html#quotes`);
  await expect(next.getByText(kept.text)).toBeVisible();
  await expect(next.getByText(quote.text)).toBeHidden();
  const storedIds = await next.evaluate(async () =>
    ((await chrome.storage.local.get('customQuotes')).customQuotes ?? []).map(
      (q: { id: string }) => q.id
    )
  );
  expect(storedIds).toEqual([kept.id]);
  await session.context.close();
});

test('undo inside the window keeps the quote', async () => {
  test.setTimeout(60_000);
  const session = await launchExtension();
  const quote = customQuote('e2e-undo', 'Kept by undo');
  const page = await openQuotesWith(session, quote);

  await page.getByRole('button', { name: 'Delete quote' }).click();
  await expect(page.getByText(quote.text)).toBeHidden();
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(page.getByText(quote.text)).toBeVisible();
  await page.waitForTimeout(UNDO_WINDOW_MS + 2_000);

  expect((await readCustomQuotes(session.worker)).map((q) => q.id)).toEqual([quote.id]);
  await expect(page.getByText(quote.text)).toBeVisible();
  await session.context.close();
});

test('a delete left to run in an open tab removes the quote for good', async () => {
  test.setTimeout(60_000);
  const session = await launchExtension();
  const quote = customQuote('e2e-open', 'Deleted with the tab open');
  const page = await openQuotesWith(session, quote);

  await page.getByRole('button', { name: 'Delete quote' }).click();

  await expect(page.getByText('Deleted 1 quote')).toBeVisible({ timeout: UNDO_WINDOW_MS + 5_000 });
  expect(await readCustomQuotes(session.worker)).toEqual([]);
  await expect(page.getByText(quote.text)).toBeHidden();
  await session.context.close();
});
