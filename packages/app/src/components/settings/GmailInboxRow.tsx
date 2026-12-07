import { type InboxNotice, logger } from '@cuewise/shared';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import type { GmailConnectResult, GmailInboxHost } from '../../gmail/gmail-inbox-host';
import { markInboxReauth } from '../../inbox/inbox-watcher';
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

const CONNECT_PROBLEM: Record<Exclude<GmailConnectResult, 'connected'>, string> = {
  declined: 'Gmail was not connected. Connect again whenever you like.',
  offline: "Couldn't reach Google. Check your connection and try again.",
  failed: "Google didn't let Cuewise connect. Check that Chrome is signed in to Google.",
};

const RECONNECT_PROBLEM = "Google stopped accepting Cuewise's access. Checks are paused.";

const GMAIL_HELP =
  'Get a notification for new mail in your Gmail inbox. Read-only: Cuewise sees the sender and subject, never the message.';
export const gmailSearchRow = { label: LABEL, keywords: KEYWORDS, help: GMAIL_HELP };

function helpFor(view: GmailView): string {
  switch (view.status) {
    case 'loading':
      return 'Checking your Gmail connection…';
    case 'failed':
      return "Couldn't read your Gmail inbox.";
    case 'disconnected':
      return GMAIL_HELP;
    case 'reconnect':
      return view.email;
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
  const disconnectRef = useRef<HTMLButtonElement>(null);
  const focusDisconnect = useRef(false);

  useEffect(() => {
    if (view.status === 'connected' && focusDisconnect.current) {
      focusDisconnect.current = false;
      disconnectRef.current?.focus();
    }
  }, [view]);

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
      const feed = await host.listUnread();
      if (feed.kind === 'emails') {
        return { status: 'connected', email: account.email, recent: feed.emails };
      }
      // Gmail answers "reauth" once; record it so the watcher doesn't wait for another.
      if (feed.kind === 'reauth') {
        await markInboxReauth('gmail');
      }
      return { status: 'reconnect', email: account.email };
    };
    const adopt = (next: GmailView): void => {
      if (live) {
        setView(next);
      }
    };
    load().then(adopt, (error: unknown) => {
      logger.warn('Could not read the Gmail inbox', { error });
      adopt({ status: 'failed' });
    });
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
      focusDisconnect.current = true;
      setAttempt((n) => n + 1);
      return;
    }
    setProblem(CONNECT_PROBLEM[result]);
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

  const handleConnect = () => {
    connect().catch((error: unknown) => logger.error('Gmail connect failed', error));
  };

  const handleDisconnect = () => {
    disconnect().catch((error: unknown) => logger.error('Gmail disconnect failed', error));
  };

  const disconnectButton = (
    <button
      ref={disconnectRef}
      type="button"
      aria-label="Disconnect Gmail"
      className={BUTTON}
      disabled={busy}
      onClick={handleDisconnect}
    >
      Disconnect
    </button>
  );

  let controls: React.ReactNode = null;
  if (view.status === 'disconnected') {
    controls = (
      <button type="button" className={BUTTON} disabled={busy} onClick={handleConnect}>
        Connect Gmail
      </button>
    );
  } else if (view.status === 'reconnect') {
    controls = (
      <div className="flex gap-2">
        <button type="button" className={BUTTON} disabled={busy} onClick={handleConnect}>
          Reconnect
        </button>
        {disconnectButton}
      </div>
    );
  } else if (view.status === 'connected') {
    controls = disconnectButton;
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
      help={helpFor(view)}
      error={problem ?? (view.status === 'reconnect' ? RECONNECT_PROBLEM : null)}
      keywords={KEYWORDS}
      filter={filter}
      below={
        view.status === 'connected' &&
        view.recent.length > 0 && <InboxRecentEmails caption="Unread" emails={view.recent} />
      }
    >
      {controls}
    </SettingRow>
  );
};
