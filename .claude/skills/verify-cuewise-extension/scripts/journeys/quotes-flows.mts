import type { JourneyContext } from '../drive.mts';

const TEXT = 'Verify: small steps every day add up';
const EDITED = 'Verify: small steps, every single day, add up';
const COLLECTION = 'Verify shelf';

export async function run({ session, expect, openNewTab, shot, stored }: JourneyContext) {
  const page = await openNewTab(session);
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator('blockquote, [data-testid="quote-text"]').first()).toBeVisible();
  await shot(page, '01-home-quote');

  await page.evaluate(() => {
    location.hash = 'quotes';
  });
  await expect(page.getByRole('heading', { name: 'Quotes', level: 1 })).toBeVisible();

  await page.getByRole('button', { name: 'Add Quote', expanded: false }).click();
  await page.getByPlaceholder('Enter the quote...').fill(TEXT);
  await page.getByPlaceholder('Who said this?').fill('Verifier');
  await page.locator('form').getByRole('button', { name: 'Add Quote', exact: true }).click();
  await expect(page.getByRole('button', { name: /^Mine 1/ })).toBeVisible();
  await page.getByRole('button', { name: /^Mine/ }).click();
  const row = page.getByRole('listitem').filter({ hasText: TEXT });
  await expect(row).toBeVisible();
  await shot(page, '02-added-mine');

  await page.getByRole('tab', { name: 'Collections' }).click();
  await page.getByRole('button', { name: /New Collection/ }).click();
  await page.getByPlaceholder('e.g., Morning Motivation').fill(COLLECTION);
  await page.getByRole('button', { name: 'Create Collection' }).click();
  const collectionRow = page.getByRole('button', { name: new RegExp(`^${COLLECTION}\\s*\\d+ quotes?$`) });
  await expect(collectionRow).toBeVisible();

  await page.getByRole('tab', { name: 'Quotes' }).click();
  await page.getByRole('button', { name: /^Mine/ }).click();
  await page.getByRole('checkbox', { name: 'Select all shown quotes' }).check({ force: true });
  const bar = page.getByRole('toolbar', { name: 'Bulk actions' });
  await bar.getByTitle('Add to collection').click();
  await page.getByRole('button', { name: COLLECTION, exact: true }).click();
  await expect(bar.getByText('1 selected')).toBeVisible();
  await shot(page, '03-added-to-collection-selection-kept');
  await bar.getByRole('button', { name: 'Clear selection' }).click();

  await page.getByRole('tab', { name: 'Collections' }).click();
  await collectionRow.click();
  const inCollection = page.getByRole('listitem').filter({ hasText: TEXT });
  await inCollection.hover();
  await inCollection.getByRole('button', { name: 'Edit quote' }).click();
  await expect(page.getByRole('heading', { name: 'Edit Quote' })).toBeVisible();
  await shot(page, '04-edit-in-collection');
  const textArea = page.getByRole('textbox').filter({ hasText: TEXT }).first();
  await textArea.fill(EDITED);
  await page.getByRole('button', { name: /Save/ }).click();
  await expect(page.getByText(EDITED)).toBeVisible();
  await shot(page, '05-edited');

  await page.getByRole('tab', { name: 'Quotes' }).click();
  await page.getByRole('button', { name: /^Mine/ }).click();
  const mine = page.getByRole('listitem').filter({ hasText: EDITED });
  await mine.hover();
  await mine.getByRole('button', { name: 'Delete quote' }).click();
  await expect(mine).toHaveCount(0);
  await expect(page.getByText('Deleting quote')).toBeVisible();
  await shot(page, '06-deleting-toast');
  await page.getByRole('button', { name: 'Undo' }).click();
  await expect(mine).toBeVisible();
  await page.waitForTimeout(6000);
  await expect(mine).toBeVisible();
  type StoredQuote = { text: string };
  const afterUndo = (await stored<StoredQuote[]>('customQuotes')) ?? [];
  expect(afterUndo.some((q) => q.text === EDITED), 'undone quote missing from storage').toBe(true);
  await shot(page, '07-undone-still-there');

  await mine.hover();
  await mine.getByRole('button', { name: 'Delete quote' }).click();
  await page.waitForTimeout(6000);
  const afterDelete = (await stored<StoredQuote[]>('customQuotes')) ?? [];
  expect(afterDelete.some((q) => q.text === EDITED), 'deleted quote still stored').toBe(false);
  await page.reload();
  await expect(page.getByRole('button', { name: /^Mine 0/ })).toBeVisible();
  await shot(page, '08-deleted-after-reload');

  await page.evaluate(() => {
    location.hash = '';
  });
  await page.getByRole('button', { name: 'Menu' }).last().click();
  await page.getByRole('menuitem', { name: 'Settings', exact: true }).last().click();
  const settings = page.getByRole('dialog', { name: 'Settings' });
  await expect(settings).toBeVisible();
  await page.getByPlaceholder('Search settings…').fill('reset quotes');
  await settings.getByRole('button', { name: 'Reset quotes' }).click();
  await shot(page, '09-reset-confirming');
  await settings.getByRole('button', { name: 'Tap again to confirm' }).click();
  await expect(page.getByText('All quotes reset to defaults')).toBeVisible();
  await shot(page, '10-reset-done');

  for (const route of ['goals', 'insights', 'pomodoro']) {
    await page.goto(`${page.url().replace(/#.*$/, '')}#${route}`);
    await page.reload();
    await page.mouse.wheel(0, 600);
    await shot(page, `11-header-${route}`);
  }
  return { afterUndo: afterUndo.length, afterDelete: afterDelete.length };
}
