import type { JourneyContext } from '../drive.mts';
import { connected, openResendRow, rowLayout, signIn, startResendStub } from '../resend-stub.mts';

const LONG = [
  'support@cuewise.app',
  'billing-notifications@ops.sub.department.region.example.app',
  'aleksandra.wisniewska.kowalczyk@northwind-industries-holdings.example.com',
  'hello@example.app',
  'no-reply+receipts-and-invoices@mail.example.app',
];
const MORE = 'Resend has more inboxes; only these notify you.';

/** Settings › Inbox's Resend row against the stub API (see features/inbox.md for the build). */
export async function run({ session, expect, openNewTab, openSettings, shot }: JourneyContext) {
  const stub = await startResendStub(connected(['support@cuewise.app']));
  try {
    await signIn(session.worker);
    const page = await openNewTab(session);
    const results: Record<string, unknown> = {};
    const step = async (name: string, expectedLines: string[], action: RegExp) => {
      const { row } = await openResendRow(page, openSettings);
      await expect(row.getByRole('button', { name: action })).toBeVisible();
      const layout = await rowLayout(row);
      expect(layout.text.split('\n').slice(1, 1 + expectedLines.length)).toEqual(expectedLines);
      expect(layout.clipped).toBe(false);
      await shot(page, name);
      results[name] = layout;
      await page.keyboard.press('Escape');
    };

    await step('1-one-inbox', ['support@cuewise.app'], /Disconnect/);
    stub.answer(connected(LONG, true));
    await step('2-five-long-more', [...LONG, MORE], /Disconnect/);
    await page.setViewportSize({ width: 500, height: 800 });
    await step('3-five-long-more-500', [...LONG, MORE], /Disconnect/);
    await page.setViewportSize({ width: 1280, height: 720 });
    stub.answer(connected([]));
    await step('4-no-inboxes', ['Notifying you about all mail Resend receives.'], /Disconnect/);
    stub.answer({ status: 200, body: { emails: [] } });
    await step('5-old-worker', ['Notifying you about all mail Resend receives.'], /Disconnect/);
    stub.answer({ status: 200, body: {} });
    await step('6-broken-feed', ["Couldn't reach Cuewise to check your Resend connection."], /Try again/);
    return results;
  } finally {
    await stub.close();
  }
}
