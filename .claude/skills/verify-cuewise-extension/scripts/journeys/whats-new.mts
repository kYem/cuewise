import { LATEST_RELEASE } from '../../../../../packages/shared/src/whats-new.ts';
import type { JourneyContext } from '../drive.mts';

export async function run({ session, expect, openNewTab, shot, stored }: JourneyContext) {
  const page = await openNewTab(session);
  const announced = page.getByRole('button', { name: "Menu, what's new" }).last();
  const menu = page.getByRole('button', { name: 'Menu', exact: true }).last();
  await expect(menu).toBeVisible();
  await shot(page, '1-fresh-install-no-dot');
  const freshSeenVersion = await stored<string>('settings.whatsNewSeenVersion');
  expect(freshSeenVersion, 'fresh install not recorded as up to date').toMatch(/^\d+\.\d+$/);

  // Stands in for a Chrome update: this user last saw an older release.
  await session.worker.evaluate(() =>
    chrome.storage.local.set({ 'settings.whatsNewSeenVersion': '1.0' })
  );
  await page.reload();
  if (!LATEST_RELEASE.announce) {
    await expect(menu).toBeVisible();
    await expect
      .poll(() => stored<string>('settings.whatsNewSeenVersion'))
      .toBe(LATEST_RELEASE.version);
    await expect(announced).toHaveCount(0);
    await shot(page, '2-quiet-release-no-dot');
    return { announced: false };
  }
  await expect(announced).toBeVisible();
  await shot(page, '2-after-update-dot');

  await announced.click();
  await shot(page, '3-menu-with-release');
  await page.getByRole('menuitem', { name: 'Help', exact: true }).last().click();
  await shot(page, '4-help');
  await page.getByRole('menuitem', { name: 'Back to menu' }).last().click();

  const opened = session.context.waitForEvent('page');
  await page.getByRole('menuitem', { name: /^What's new/ }).last().click();
  const releasePage = await opened;
  await releasePage.waitForURL('https://cuewise.app/whats-new/', { waitUntil: 'commit' });
  await releasePage.close();

  await page.reload();
  await expect(menu).toBeVisible();
  await shot(page, '5-read-dot-gone');
  expect(await stored<string>('settings.whatsNewSeenVersion')).toBe(freshSeenVersion);
  return { freshSeenVersion };
}
