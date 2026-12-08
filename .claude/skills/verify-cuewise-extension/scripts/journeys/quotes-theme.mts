import type { JourneyContext } from '../drive.mts';

export async function run({ session, expect, openNewTab, shot }: JourneyContext) {
  const page = await openNewTab(session);
  for (const theme of ['purple', 'forest']) {
    await session.worker.evaluate(async (value) => {
      await chrome.storage.local.set({ 'settings.colorTheme': value });
      await chrome.storage.sync.set({ 'settings.colorTheme': value });
    }, theme);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(page.url().replace(/#.*$/, '') + '#quotes');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Quotes', level: 1 })).toBeVisible();
    await page.getByRole('listitem').nth(2).hover();
    await shot(page, `${theme}-desktop`);
    await page.getByRole('button', { name: /^Favorites/ }).click();
    await shot(page, `${theme}-empty-favorites`);
    await page.getByRole('button', { name: /^All/ }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await shot(page, `${theme}-phone`);
  }
  return {};
}
