import type { JourneyContext } from '../drive.mts';

export async function run({ session, expect, openNewTab, shot, stored }: JourneyContext) {
  const page = await openNewTab(session);
  const notice = page.getByRole('link', { name: /New in Cuewise/ });
  await expect(page.getByRole('button', { name: 'Hide this quote' })).toBeVisible();
  await expect(notice).toHaveCount(0);
  await shot(page, '1-fresh-install-no-notice');
  const freshSeenVersion = await stored<string>('settings.whatsNewSeenVersion');
  expect(freshSeenVersion, 'fresh install not recorded as up to date').toMatch(/^\d+\.\d+$/);

  // Stands in for a Chrome update: this user last saw an older release.
  await session.worker.evaluate(() =>
    chrome.storage.local.set({ 'settings.whatsNewSeenVersion': '1.0' })
  );
  await page.reload();
  await expect(notice).toBeVisible();
  await shot(page, '2-after-update-line');

  await notice.hover();
  await shot(page, '3-hover-shows-dismiss');
  await page.getByRole('button', { name: "Dismiss what's new" }).click();
  await expect(notice).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Hide this quote' })).toBeVisible();
  await expect(notice).toHaveCount(0);
  await shot(page, '4-seen-stays-gone');
  expect(await stored<string>('settings.whatsNewSeenVersion')).toBe(freshSeenVersion);
  return { freshSeenVersion };
}
