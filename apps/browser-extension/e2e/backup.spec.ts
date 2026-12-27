import { rmSync } from 'node:fs';
import path from 'node:path';
import { expect, type Page, test } from '@playwright/test';
import { USED_INSTALL } from './__fixtures__/backup.fixtures';
import {
  type ExtensionSession,
  launchExtension,
  openNewTab,
  tempProfileDir,
} from './extension-harness';

let downloadDir: string;

test.beforeAll(() => {
  downloadDir = tempProfileDir();
});

test.afterAll(() => {
  rmSync(downloadDir, { recursive: true, force: true });
});

async function openExports(session: ExtensionSession): Promise<Page> {
  const page = await openNewTab(session);
  await page.goto(`chrome-extension://${session.extensionId}/index.html#insights`);
  await page.getByRole('button', { name: 'Exports', exact: true }).click();
  return page;
}

async function exportFromUsedInstall(): Promise<string> {
  const session = await launchExtension();
  await session.worker.evaluate((data) => chrome.storage.local.set(data), USED_INSTALL);
  const page = await openExports(session);
  const downloading = page.waitForEvent('download');
  await page.getByRole('button', { name: /Complete Export/ }).click();
  const file = path.join(downloadDir, 'backup.json');
  await (await downloading).saveAs(file);
  await session.context.close();
  return file;
}

test('a complete export brings a fresh install back to where the old one was', async () => {
  test.setTimeout(90_000);
  const backup = await exportFromUsedInstall();

  const fresh = await launchExtension();
  const page = await openExports(fresh);
  await page.locator('input[type="file"]').setInputFiles(backup);
  await page.getByRole('button', { name: 'Import Selected' }).click();

  await expect(async () => {
    const stored = await fresh.worker.evaluate(
      (keys) => chrome.storage.local.get(keys),
      Object.keys(USED_INSTALL)
    );
    expect(stored).toEqual(USED_INSTALL);
  }).toPass({ timeout: 10_000 });
  const alarms = await fresh.worker.evaluate(async () =>
    (await chrome.alarms.getAll()).map((alarm) => alarm.name)
  );
  expect(alarms).toContain('reminder-backup-reminder');
  await fresh.context.close();
});
