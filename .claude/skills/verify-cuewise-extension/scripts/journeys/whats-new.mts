import type { JourneyContext } from '../drive.mts';

export async function run({ session, expect, openNewTab, shot, stored }: JourneyContext) {
  const page = await openNewTab(session);
  const notice = page.getByRole('button', { name: 'See what changed' });
  await expect(notice).toHaveCount(0);
  await shot(page, '1-fresh-install-no-notice');
  const freshSeenVersion = await stored<string>('settings.whatsNewSeenVersion');
  expect(freshSeenVersion, 'fresh install not recorded as up to date').toMatch(/^\d+\.\d+$/);

  // Stands in for a Chrome update: this user last saw an older notice.
  await session.worker.evaluate(() =>
    chrome.storage.local.set({ 'settings.whatsNewSeenVersion': '1.0' })
  );
  await page.reload();
  await expect(notice).toBeVisible();
  await shot(page, '2-after-update-notice');

  await notice.click();
  const panel = page.getByRole('dialog', { name: /What's new in/ });
  await expect(panel).toBeVisible();
  await shot(page, '3-panel');
  await panel.getByRole('link', { name: 'Try it' }).click();
  await expect(page.getByRole('dialog', { name: /Settings/ }).or(page.getByRole('heading', { name: 'Background' })).first()).toBeVisible();
  await shot(page, '4-try-it-opens-background-settings');
  await page.keyboard.press('Escape');
  await expect(notice).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Hide this quote' })).toBeVisible();
  await expect(notice).toHaveCount(0);
  await shot(page, '5-seen-stays-gone');
  expect(await stored<string>('settings.whatsNewSeenVersion')).toBe(freshSeenVersion);
  return { freshSeenVersion };
}
