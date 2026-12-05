import type { InboxNotice } from '@cuewise/shared';
import type React from 'react';
import { useEffect, useState } from 'react';
import type { GmailInboxHost } from '../../gmail/gmail-inbox-host';
import { InboxRecentEmails } from './InboxRecentEmails';
import { SettingRow } from './SettingControls';

const LABEL = 'Gmail';
const KEYWORDS = 'gmail google email inbox notifications unread mail';
const BUTTON =
  'rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-primary transition-colors hover:bg-surface-variant disabled:cursor-not-allowed disabled:opacity-50';

type GmailView =
  | { status: 'loading' }
  | { status: 'failed' }
  | { status: 'disconnected' }
  | { status: 'reconnect'; email: string }
  | { status: 'connected'; email: string; recent: InboxNotice[] };

const DECLINED = 'Gmail was not connected. Connect again whenever you like.';
const CONNECT_FAILED = "Couldn't connect Gmail. Check your connection and try again.";

function helpFor(view: GmailView): string {
  switch (view.status) {
    case 'loading':
      return 'Checking your Gmail connection…';
    case 'failed':
      return "Couldn't read your Gmail inbox.";
    case 'disconnected':
      return 'Get a notification for new mail in your Gmail inbox. Read-only: Cuewise sees the sender and subject, never the message.';
    case 'reconnect':
      return `Google stopped accepting Cuewise's access for ${view.email}. Checks are paused.`;
    case 'connected':
      return view.email;
  }
}

/** Connects the Chrome profile's Google account; the token stays on this device. */
export const GmailInboxRow: React.FC<{ host: GmailInboxHost; filter: string }> = ({
  host,
  filter,
}) => {
  const [view, setView] = useState<GmailView>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    const load = async (): Promise<GmailView> => {
      const account = await host.account();
      if (account === null) {
        return { status: 'disconnected' };
      }
      if (account.needsReconnect) {
        return { status: 'reconnect', email: account.email };
      }
      const feed = await host.listUnread().catch(() => null);
      const recent = feed?.kind === 'emails' ? feed.emails : [];
      return { status: 'connected', email: account.email, recent };
    };
    load()
      .then((next) => live && setView(next))
      .catch(() => live && setView({ status: 'failed' }));
    return () => {
      live = false;
    };
  }, [host, attempt]);

  const connect = async (): Promise<void> => {
    setBusy(true);
    setProblem(null);
    const result = await host.connect().catch(() => 'failed' as const);
    setBusy(false);
    if (result === 'connected') {
      setAttempt((n) => n + 1);
      return;
    }
    setProblem(result === 'declined' ? DECLINED : CONNECT_FAILED);
  };

  const disconnect = async (): Promise<void> => {
    setBusy(true);
    setProblem(null);
    try {
      await host.disconnect();
      setView({ status: 'disconnected' });
    } catch {
      setProblem("Couldn't disconnect Gmail. Try again.");
    } finally {
      setBusy(false);
    }
  };

  let controls: React.ReactNode = null;
  if (view.status === 'disconnected' || view.status === 'reconnect') {
    controls = (
      <button type="button" className={BUTTON} disabled={busy} onClick={() => void connect()}>
        {view.status === 'reconnect' ? 'Reconnect' : 'Connect Gmail'}
      </button>
    );
  } else if (view.status === 'connected') {
    controls = (
      <div>
        <button type="button" className={BUTTON} disabled={busy} onClick={() => void disconnect()}>
          Disconnect
        </button>
        {view.recent.length > 0 && <InboxRecentEmails emails={view.recent} />}
      </div>
    );
  } else if (view.status === 'failed') {
    controls = (
      <button type="button" className={BUTTON} onClick={() => setAttempt((n) => n + 1)}>
        Try again
      </button>
    );
  }

  return (
    <SettingRow
      label={LABEL}
      help={problem ?? helpFor(view)}
      keywords={KEYWORDS}
      filter={filter}
      stack={view.status === 'connected'}
    >
      {controls}
    </SettingRow>
  );
};
