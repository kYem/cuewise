import { rmSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import {
  buildExtension,
  copyDist,
  launchExtension,
  openNewTab,
  tempProfileDir,
} from './extension-harness';

let extensionDir: string;
let profileDir: string;

test.beforeAll(() => {
  buildExtension();
  extensionDir = copyDist();
  profileDir = tempProfileDir();
});

test.afterAll(() => {
  rmSync(extensionDir, { recursive: true, force: true });
  rmSync(profileDir, { recursive: true, force: true });
});

test('Tab never lands on a control of the faded-out toolbar', async () => {
  test.setTimeout(60_000);
  const launched = await launchExtension({ extensionDir, profileDir });
  const page = await openNewTab(launched);
  await expect(page.getByRole('button', { name: 'Menu' }).first()).toBeVisible();

  const hiddenStops: string[] = [];
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Tab');
    // Controls that reveal on keyboard focus fade in; let them finish first.
    await page.waitForTimeout(400);
    const stop = await page.evaluate(() => {
      const el = document.activeElement;
      for (let node = el; node instanceof HTMLElement; node = node.parentElement) {
        if (getComputedStyle(node).opacity === '0') {
          return (
            el?.getAttribute('aria-label') ?? el?.getAttribute('title') ?? el?.textContent ?? ''
          );
        }
      }
      return null;
    });
    if (stop !== null) {
      hiddenStops.push(stop);
    }
  }

  expect(hiddenStops).toEqual([]);
  await launched.context.close();
});
