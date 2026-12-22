import type { ResendNotice, ResendNotices } from '@cuewise/shared';
import { render } from '@testing-library/react';
import { vi } from 'vitest';
import type { ResendInboxApi, ResendInboxHost } from '../../../resend/resend-inbox-host';
import { FakeSyncController } from '../../../sync/__fixtures__/fake-sync-controller';
import { SyncControllerContext, type SyncUiStatus } from '../../../sync/sync-controller';
import { ResendInboxRow } from '../ResendInboxRow';

export const RESEND_INBOX = 'support@cuewise.app';

export const RESEND_EMAIL: ResendNotice = {
  id: 'th_1:1',
  sender: 'Ada',
  subject: 'Hello',
  receivedAt: 1,
  url: 'https://resend.com/emails/th_1',
  to: RESEND_INBOX,
  threadId: 'th_1',
};

/** A connected account's feed reading the given inboxes. */
export function resendFeed(
  inboxes: string[] = [],
  moreInboxes = false,
  emails: ResendNotice[] = []
): ResendNotices {
  return { emails, inboxes, moreInboxes };
}

export const RESEND_RETURN_URI = 'https://ext.chromiumapp.org/resend';

/** The URL Resend's consent returns to, carrying the query the Worker sets. */
export function returnedWith(query: Record<string, string>): string {
  return `${RESEND_RETURN_URI}?${new URLSearchParams(query)}`;
}

/**
 * A host whose inbox starts as `feed`; consent comes back to `redirect`, and a claim connects
 * an empty inbox.
 */
export function fakeResendHost(
  feed: ResendNotices | null = null,
  redirect: string | null = returnedWith({ code: 'one-time-code' })
) {
  let current = feed;
  const api = {
    startIntegration: vi.fn<ResendInboxApi['startIntegration']>(
      async () => 'https://api.resend.com/oauth/authorize'
    ),
    claimIntegration: vi.fn<ResendInboxApi['claimIntegration']>(async () => {
      current = current ?? resendFeed();
    }),
    disconnectIntegration: vi.fn<ResendInboxApi['disconnectIntegration']>(async () => {
      current = null;
    }),
    listResendEmails: vi.fn<ResendInboxApi['listResendEmails']>(async () => current),
    actOnResendThread: vi.fn<ResendInboxApi['actOnResendThread']>(async () => {}),
  };
  return {
    api,
    authorize: vi.fn<ResendInboxHost['authorize']>(async (start) => {
      await start(RESEND_RETURN_URI);
      return redirect;
    }),
  };
}

/** A host whose consent stays open until `cancel` makes it answer null, as on macOS. */
export function cancellableResendHost() {
  const host = fakeResendHost();
  let abandon: () => void = () => undefined;
  host.authorize.mockImplementation(async (start) => {
    const abandoned = new Promise<null>((resolve) => {
      abandon = () => resolve(null);
    });
    await start(RESEND_RETURN_URI);
    return abandoned;
  });
  return { ...host, cancel: vi.fn(() => abandon()) };
}

/** An error shaped like the API client's, carrying a problem code. */
export function apiProblem(code: string): Error {
  return Object.assign(new Error(code), { code });
}

export function renderResendInboxRow(host: ResendInboxHost, status: SyncUiStatus = 'active') {
  const controller = new FakeSyncController();
  controller.setStatus(status);
  const onOpenSection = vi.fn();
  const rendered = render(
    <SyncControllerContext.Provider value={controller}>
      <ResendInboxRow host={host} filter="" onOpenSection={onOpenSection} />
    </SyncControllerContext.Provider>
  );
  return { onOpenSection, ...rendered };
}
