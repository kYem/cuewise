import type { JourneyContext } from '../drive.mts';
import { connected, openResendRow, rowLayout, signIn, startResendStub } from '../resend-stub.mts';

const UNREADABLE = "Couldn't reach Cuewise to check your Resend connection.";
const UNICODE = [
  'поддержка@пример.рф',
  'サポート@例え.jp',
  'دعم@مثال.com',
  '📬inbox@emoji.example',
  `${'x'.repeat(64)}@${'y'.repeat(40)}.example`,
];

/** Worst-case data and faults for the connected Resend row; same build as inbox-resend-rows. */
export async function run({ session, expect, openNewTab, openSettings, shot }: JourneyContext) {
  const stub = await startResendStub({ ...connected(['support@cuewise.app']), delayMs: 4000 });
  try {
    await signIn(session.worker);
    const page = await openNewTab(session);
    const notes: Record<string, unknown> = {};

    await page.reload();
    const dialog = await openSettings(page);
    await dialog.getByRole('navigation', { name: 'Settings sections' }).getByText('Inbox', { exact: true }).click();
    await expect(dialog.getByText('Checking your Resend connection…')).toBeVisible();
    await shot(page, '1-loading');
    await page.keyboard.press('Escape');

    for (const [name, reply, expected] of [
      ['2-server-error', { status: 500, body: { code: 'server_error' } }, UNREADABLE],
      ['3-rate-limited', { status: 429, body: { code: 'rate_limited', retryAfter: 0.01 } }, UNREADABLE],
      ['4-reauth', { status: 409, body: { code: 'provider_reauth_required' } }, "Resend stopped accepting Cuewise's access."],
      ['5-not-connected', { status: 404, body: { code: 'provider_not_connected' } }, 'Resend asks for full access'],
    ] as const) {
      stub.answer(reply);
      const { row } = await openResendRow(page, openSettings);
      await expect(row).toContainText(expected);
      await shot(page, name);
      notes[name] = await rowLayout(row);
      await page.keyboard.press('Escape');
    }

    stub.answer(connected(UNICODE, true));
    for (const [name, width] of [['6-unicode-rtl-unbroken', 1280], ['7-unicode-640', 640]] as const) {
      await page.setViewportSize({ width, height: 800 });
      const { row } = await openResendRow(page, openSettings);
      const layout = await rowLayout(row);
      expect(layout.clipped).toBe(false);
      expect(layout.text.split('\n').slice(1, 1 + UNICODE.length)).toEqual(UNICODE);
      await shot(page, name);
      notes[name] = layout;
      if (name === '7-unicode-640') {
        await expect(row.getByRole('button', { name: 'Disconnect Resend' })).toBeVisible();
        await row.getByRole('button', { name: 'Disconnect Resend' }).focus();
        await shot(page, '8-disconnect-focus');
      }
      await page.keyboard.press('Escape');
    }
    return notes;
  } finally {
    await stub.close();
  }
}
