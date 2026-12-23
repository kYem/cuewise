import type { InboxNotice } from '@cuewise/shared';
import { defaultSettings } from '@cuewise/test-utils';
import { render } from '@testing-library/react';
import { vi } from 'vitest';
import type { GmailAccount, GmailInboxHost } from '../../../gmail/gmail-inbox-host';
import { createInboxSettingsSection } from '../InboxSettingsSection';

export const GMAIL_EMAIL = 'kes@example.com';

export function gmailNotice(id: string): InboxNotice {
  return {
    id,
    sender: `Sender ${id}`,
    subject: `Subject ${id}`,
    receivedAt: 0,
    url: `https://mail.google.com/mail/?authuser=${GMAIL_EMAIL}#inbox/t_${id}`,
  };
}

/** A host whose account starts as given; connect() flips it to connected. */
export function fakeGmailHost(
  account: GmailAccount | null,
  {
    recent = [],
    connectResult = 'connected',
  }: {
    recent?: InboxNotice[];
    connectResult?: Awaited<ReturnType<GmailInboxHost['connect']>>;
  } = {}
) {
  let current = account;
  return {
    account: vi.fn<GmailInboxHost['account']>(async () => current),
    connect: vi.fn<GmailInboxHost['connect']>(async () => {
      if (connectResult === 'connected') {
        current = { email: GMAIL_EMAIL, needsReconnect: false };
      }
      return connectResult;
    }),
    disconnect: vi.fn<GmailInboxHost['disconnect']>(async () => {
      current = null;
    }),
    listUnread: vi.fn<GmailInboxHost['listUnread']>(async () => ({
      kind: 'emails',
      emails: recent,
    })),
  };
}

/** A host whose connect() waits on the browser until cancel() ends it as declined. */
export function cancellableGmailHost(account: GmailAccount | null = null) {
  let finish: (result: 'declined') => void = () => {};
  return {
    ...fakeGmailHost(account),
    connect: vi.fn<GmailInboxHost['connect']>(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        })
    ),
    cancel: vi.fn(() => finish('declined')),
  };
}

/** A host whose connect() hears back from Google, then waits on the profile fetch. */
export function approvedGmailHost() {
  return {
    ...cancellableGmailHost(),
    connect: vi.fn<GmailInboxHost['connect']>((onApproved) => {
      onApproved?.();
      return new Promise(() => {});
    }),
  };
}

export const connectedAccount: GmailAccount = { email: GMAIL_EMAIL, needsReconnect: false };

export function renderGmailInboxSection(host: GmailInboxHost) {
  const Section = createInboxSettingsSection({ gmail: host }).component;
  return render(
    <Section
      s={defaultSettings}
      set={vi.fn()}
      filter=""
      onReset={vi.fn()}
      onOpenSoundsPanel={vi.fn()}
      onOpenSection={vi.fn()}
      accountSections={[]}
    />
  );
}
