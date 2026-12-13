import type { JourneyContext } from '../drive.mts';

export async function run({ session, expect, openNewTab, shot }: JourneyContext) {
  const page = await openNewTab(session);
  await page.setViewportSize({ width: 1440, height: 900 });
  await session.worker.evaluate(async () => {
    await chrome.storage.local.set({ 'settings.colorTheme': 'glass', 'settings.theme': 'light' });
    await chrome.storage.sync.set({ 'settings.colorTheme': 'glass', 'settings.theme': 'light' });
  });
  await page.reload();

  await page.getByRole('button', { name: 'Menu' }).last().click();
  await page.getByRole('menuitem', { name: 'Settings', exact: true }).last().click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await dialog.getByRole('navigation', { name: 'Settings sections' }).getByText('Background', { exact: true }).click();
  await dialog.getByRole('button', { name: 'Drawn' }).click();
  await expect(dialog.getByRole('button', { name: 'Drawn', pressed: true })).toBeVisible();
  await shot(page, 'picker');
  await page.keyboard.press('Escape');

  const credit = page.getByRole('button', { name: 'New background' });
  await expect(credit).toBeVisible({ timeout: 15_000 });
  await page.waitForTimeout(1200);
  await shot(page, 'home-1');
  const captions: string[] = [];
  for (let i = 2; i <= 4; i++) {
    await credit.click();
    await page.waitForTimeout(1500);
    captions.push((await credit.locator('xpath=preceding-sibling::p').textContent()) ?? '');
    await shot(page, `home-${i}`);
  }

  await session.worker.evaluate(async () => {
    await chrome.storage.local.set({ 'settings.theme': 'dark' });
    await chrome.storage.sync.set({ 'settings.theme': 'dark' });
  });
  // No reload or refresh: the open tab must redraw the scene for dark on its own.
  await expect(credit.locator('xpath=preceding-sibling::p')).toHaveText(
    /Starlit ridges|Northern lights|Rose night|Clear night/,
    { timeout: 10_000 }
  );
  await page.waitForTimeout(1200);
  await shot(page, 'home-dark');
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, 'phone-dark');
  return { captions };
}
