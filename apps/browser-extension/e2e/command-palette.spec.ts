import { rmSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { copyDist, launchExtension, openNewTab, tempProfileDir } from './extension-harness';

let extensionDir: string;
let profileDir: string;

test.beforeAll(() => {
  extensionDir = copyDist();
  profileDir = tempProfileDir();
});

test.afterAll(() => {
  rmSync(extensionDir, { recursive: true, force: true });
  rmSync(profileDir, { recursive: true, force: true });
});

test('a settings search from the palette opens Settings on that search', async () => {
  const launched = await launchExtension({ extensionDir, profileDir });
  const page = await openNewTab(launched);

  await page.keyboard.press('ControlOrMeta+k');
  await page.getByRole('combobox', { name: 'Search commands' }).fill('short break');
  await page.getByRole('option', { name: 'Search settings: Timer' }).click();

  const settings = page.getByRole('dialog', { name: 'Settings' });
  await expect(settings.getByRole('textbox', { name: 'Search settings' })).toHaveValue(
    'short break'
  );

  await launched.context.close();
});
