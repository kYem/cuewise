import type { ResendNotice } from '@cuewise/shared';
import { defaultSettings } from '@cuewise/test-utils';
import { render } from '@testing-library/react';
import { vi } from 'vitest';
import type { ResendInboxApi } from '../../../resend/resend-inbox-host';
import { FakeSyncController } from '../../../sync/__fixtures__/fake-sync-controller';
import { SyncControllerContext, type SyncUiStatus } from '../../../sync/sync-controller';
import { createResendInboxSettingsSection } from '../ResendInboxSettingsSection';

export function resendNotice(id: string): ResendNotice {
  return {
    id,
    sender: `${id}@example.com`,
    subject: `Subject ${id}`,
    receivedAt: 0,
    url: `https://resend.com/emails/receiving/${id}`,
  };
}

export function fakeResendApi(feed: ResendNotice[] | null = null, keyAccepted = true) {
  return {
    connectResend: vi.fn<ResendInboxApi['connectResend']>(async () => keyAccepted),
    disconnectResend: vi.fn<ResendInboxApi['disconnectResend']>(async () => {}),
    listResendEmails: vi.fn<ResendInboxApi['listResendEmails']>(async () => feed),
  };
}

/** An error shaped like the API client's, carrying a problem code. */
export function apiProblem(code: string): Error {
  return Object.assign(new Error(code), { code });
}

export function renderResendInboxSection(api: ResendInboxApi, status: SyncUiStatus = 'active') {
  const controller = new FakeSyncController();
  controller.setStatus(status);
  const Section = createResendInboxSettingsSection(api).component;
  return render(
    <SyncControllerContext.Provider value={controller}>
      <Section
        s={defaultSettings}
        set={vi.fn()}
        filter=""
        onReset={vi.fn()}
        onOpenSoundsPanel={vi.fn()}
      />
    </SyncControllerContext.Provider>
  );
}
