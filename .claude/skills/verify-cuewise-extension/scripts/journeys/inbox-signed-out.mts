import type { JourneyContext } from '../drive.mts';

export async function run({ session, expect, openNewTab, shot }: JourneyContext) {
  const page = await openNewTab(session);
  // The page renders two Menu buttons and the first sits outside the viewport.
  await page.getByRole('button', { name: 'Menu' }).last().click();
  await page.getByRole('menuitem', { name: 'Settings', exact: true }).last().click();
  const dialog = page.getByRole('dialog', { name: 'Settings' });
  await expect(dialog).toBeVisible();
  const nav = dialog.getByRole('navigation', { name: 'Settings sections' });
  const sections = await nav.innerText();
  const signIns: string[] = [];

  for (const [section, service] of [
    ['Inbox', 'Resend'],
    ['Integrations', 'Notion'],
  ]) {
    if (!sections.includes(section)) {
      continue;
    }
    await nav.getByText(section, { exact: true }).click();
    await expect(dialog.getByText('Needs a Cuewise account.')).toBeVisible();
    await shot(page, `${signIns.length * 2 + 1}-${section.toLowerCase()}-signed-out`);
    await dialog.getByRole('button', { name: `Sign in to connect ${service}` }).click();
    await expect(dialog.getByRole('heading', { name: 'Account & Sync' })).toBeVisible();
    await shot(page, `${signIns.length * 2 + 2}-${section.toLowerCase()}-to-cloud-sync`);
    signIns.push(service);
  }
  expect(signIns.length, 'no account rows were shown').toBeGreaterThan(0);
  return { sections, signIns };
}
