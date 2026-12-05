import type { ResendNotice } from '@cuewise/shared';
import { render } from '@testing-library/react';
import { vi } from 'vitest';
import { notice } from '../../../inbox/__fixtures__/inbox.fixtures';
import type { ResendInboxApi } from '../../../resend/resend-inbox-host';
import { FakeSyncController } from '../../../sync/__fixtures__/fake-sync-controller';
import { SyncControllerContext, type SyncUiStatus } from '../../../sync/sync-controller';
import { ResendInboxRow } from '../ResendInboxRow';

export function resendNotice(id: string): ResendNotice {
  return notice(id, { receivedAt: 0, url: `https://resend.com/inboxes/support@cuewise.app/${id}` });
}

/** An API whose inbox starts as `feed`; an accepted key connects an empty one. */
export function fakeResendApi(feed: ResendNotice[] | null = null, keyAccepted = true) {
  let current = feed;
  return {
    connectResend: vi.fn<ResendInboxApi['connectResend']>(async () => {
      if (keyAccepted) {
        current = current ?? [];
      }
      return keyAccepted;
    }),
    disconnectResend: vi.fn<ResendInboxApi['disconnectResend']>(async () => {
      current = null;
    }),
    listResendEmails: vi.fn<ResendInboxApi['listResendEmails']>(async () => current),
  };
}

/** An error shaped like the API client's, carrying a problem code. */
export function apiProblem(code: string): Error {
  return Object.assign(new Error(code), { code });
}

export function renderResendInboxRow(api: ResendInboxApi, status: SyncUiStatus = 'active') {
  const controller = new FakeSyncController();
  controller.setStatus(status);
  return render(
    <SyncControllerContext.Provider value={controller}>
      <ResendInboxRow api={api} filter="" />
    </SyncControllerContext.Provider>
  );
}
