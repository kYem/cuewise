import type { JourneyContext } from '../drive.mts';

export async function run({ session, expect, openNewTab, shot }: JourneyContext) {
  const page = await openNewTab(session);
  await page.getByRole('button', { name: 'Menu' }).last().click();
  await page.getByRole('menuitem', { name: 'Settings' }).last().click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  const nav = dialog.getByRole('navigation', { name: 'Settings sections' });
  const sections = (await nav.innerText()).split('\n').map((s) => s.trim()).filter(Boolean);
  const expected = [
    sections.includes('Inbox') ? 'Resend' : null,
    sections.includes('Integrations') ? 'Notion' : null,
  ].filter((s): s is string => s !== null);

  await nav.getByText('Account & Sync', { exact: true }).click();
  const benefit = dialog.getByText(/^Connect /);
  if (expected.length === 0) {
    await expect(benefit).toHaveCount(0);
  } else {
    await expect(benefit).toHaveText(`Connect ${new Intl.ListFormat('en', { type: 'conjunction' }).format(expected)}`);
  }
  await expect(dialog.getByText('Connect Resend and Notion')).toHaveCount(expected.length === 2 ? 1 : 0);
  await shot(page, '1-account-sync-benefits');

  const theme = await page.evaluate(() => document.documentElement.getAttribute('data-theme'));
  const checked = dialog.locator('input[type=checkbox].peer:checked').first();
  for (const section of sections) {
    await nav.getByText(section, { exact: true }).click();
    if ((await checked.count()) > 0) {
      break;
    }
  }
  await checked.scrollIntoViewIfNeeded();
  const knob = await checked.evaluate((el) => {
    const track = el.nextElementSibling;
    return track ? getComputedStyle(track, '::after').backgroundColor : null;
  });
  await shot(page, '2-glass-dialog-checked-switch');
  return { sections, expected, benefit: await benefit.allInnerTexts(), theme, knob };
}
