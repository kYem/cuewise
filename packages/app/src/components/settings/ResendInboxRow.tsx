import { logger, type ResendNotice } from '@cuewise/shared';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { isSyncSignedIn, useSyncStatus } from '../../hooks/useSyncSignedIn';
import { useTapToConfirm } from '../../hooks/useTapToConfirm';
import { inboxNeedsReauth, markInboxReauth, resetInboxWatch } from '../../inbox/inbox-watcher';
import { type ConnectOutcome, connectIntegration } from '../../integrations/connect-integration';
import type { ResendInboxHost } from '../../resend/resend-inbox-host';
import { isNoSessionProblem, problemCode } from '../../utils/problem-code';
import { InboxRecentEmails } from './InboxRecentEmails';
import { SettingRow } from './SettingControls';
import {
  NEEDS_ACCOUNT_HELP,
  SIGN_IN_EXPIRED_HELP,
  SignInButton,
  signedOutHelp,
} from './SignInButton';

const LABEL = 'Resend';
const KEYWORDS = 'resend email inbox notifications connect received mail';
const BUTTON =
  'rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-primary transition-colors hover:bg-surface-variant disabled:cursor-not-allowed disabled:opacity-50';
const CONFIRMING_BUTTON =
  'rounded-lg border border-error bg-error px-3 py-2 text-xs font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-50';

type ResendView =
  | { status: 'loading' }
  /** The feed could not be read; the section offers a retry. */
  | { status: 'failed' }
  /** The Cuewise session is gone, and every Resend call needs one. */
  | { status: 'unavailable' }
  | { status: 'disconnected' }
  /** Resend stopped accepting Cuewise's access, so the API dropped the grant. */
  | { status: 'reauth' }
  | { status: 'connected'; recent: ResendNotice[] };

const HELP: Record<ResendView['status'], string> = {
  loading: 'Checking your Resend connection…',
  failed: "Couldn't reach Cuewise to check your Resend connection.",
  unavailable: SIGN_IN_EXPIRED_HELP,
  disconnected:
    'Get a notification when an email arrives in Resend. Resend asks for full access, the only kind that can read received mail.',
  reauth: 'Connect Resend again to keep getting notified.',
  connected: 'Notifying you about new emails in Resend.',
};
export const resendSearchRow = {
  label: LABEL,
  keywords: KEYWORDS,
  help: [NEEDS_ACCOUNT_HELP, ...Object.values(HELP)].join(' '),
};
const REAUTH_PROBLEM = "Resend stopped accepting Cuewise's access.";
const NARROWED = "Choose Full access on Resend's screen. Sending access can't read mail.";
const CONNECT_FAILED = "Couldn't connect Resend. Check your connection and try again.";
const DISCONNECT_FAILED = "Couldn't disconnect. Check your connection and try again.";

function viewForFault(error: unknown): ResendView | null {
  if (isNoSessionProblem(error)) {
    return { status: 'unavailable' };
  }
  if (problemCode(error) === 'provider_reauth_required') {
    return { status: 'reauth' };
  }
  return null;
}

export const ResendInboxRow: React.FC<{
  host: ResendInboxHost;
  filter: string;
  onOpenSection: (id: string) => void;
}> = ({ host, filter, onOpenSection }) => {
  const { api } = host;
  const syncStatus = useSyncStatus();
  const signedIn = isSyncSignedIn(syncStatus);
  const [view, setView] = useState<ResendView>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [busy, setBusy] = useState<'connecting' | 'disconnecting' | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const disconnectRef = useRef<HTMLButtonElement>(null);
  const focusDisconnect = useRef(false);
  const mounted = useRef(true);
  const connectPending = useRef(false);
  const confirmDisconnect = useTapToConfirm(() => {
    disconnect().catch((error: unknown) => logger.warn('Resend disconnect failed', { error }));
  });

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      // A flow left pending could otherwise claim the next connect's code with a stale verifier.
      if (connectPending.current) {
        host.cancel?.();
      }
    };
  }, [host]);

  useEffect(() => {
    if (view.status === 'connected' && focusDisconnect.current) {
      focusDisconnect.current = false;
      disconnectRef.current?.focus();
    }
  }, [view]);

  useEffect(() => {
    if (!signedIn) {
      return;
    }
    let live = true;
    setView({ status: 'loading' });
    api
      .listResendEmails()
      .then(async (emails): Promise<ResendView> => {
        if (emails !== null) {
          return { status: 'connected', recent: emails };
        }
        // The API answers "reauth" once, then "not connected"; the watcher may have taken that answer.
        return (await inboxNeedsReauth('resend'))
          ? { status: 'reauth' }
          : { status: 'disconnected' };
      })
      .catch(async (error: unknown): Promise<ResendView> => {
        const fault = viewForFault(error);
        if (fault === null) {
          logger.warn('Could not check the Resend connection', { error });
          return { status: 'failed' };
        }
        if (fault.status === 'reauth') {
          await markInboxReauth('resend').catch((storageError: unknown) => {
            logger.warn('Could not remember the refused Resend grant', { error: storageError });
          });
        }
        return fault;
      })
      .then((next) => {
        if (live) {
          setView(next);
        }
      });
    return () => {
      live = false;
    };
  }, [api, signedIn, attempt]);

  if (!signedIn) {
    return (
      <SettingRow
        label={LABEL}
        help={signedOutHelp(syncStatus)}
        keywords={KEYWORDS}
        filter={filter}
      >
        <SignInButton status={syncStatus} service={LABEL} onOpenSection={onOpenSection} />
      </SettingRow>
    );
  }

  const connect = async (): Promise<void> => {
    connectPending.current = true;
    setBusy('connecting');
    setProblem(null);
    let outcome: ConnectOutcome;
    try {
      outcome = await connectIntegration({
        label: LABEL,
        consent: host,
        start: (returnUri, challenge) => api.startIntegration('resend', returnUri, challenge),
        claim: (code, verifier) => api.claimIntegration('resend', code, verifier),
      });
    } catch (error) {
      const next = viewForFault(error);
      if (next === null) {
        logger.warn('Resend connect failed', { error });
      }
      if (mounted.current) {
        if (next === null) {
          setProblem(CONNECT_FAILED);
        } else {
          setView(next);
        }
      }
      return;
    } finally {
      connectPending.current = false;
      if (mounted.current) {
        setBusy(null);
      }
    }
    if (mounted.current) {
      if (outcome === 'narrowed') {
        setProblem(NARROWED);
      }
      if (outcome === 'failed') {
        setProblem(CONNECT_FAILED);
      }
      if (outcome === 'connected') {
        focusDisconnect.current = true;
        setAttempt((n) => n + 1);
      }
    }
    if (outcome !== 'connected') {
      return;
    }
    await resetInboxWatch('resend').catch((error: unknown) => {
      logger.warn('Could not reset the Resend inbox watch after connecting', { error });
    });
  };

  const disconnect = async (): Promise<void> => {
    setBusy('disconnecting');
    setProblem(null);
    try {
      await api.disconnectIntegration('resend');
    } catch (error) {
      const next = viewForFault(error);
      if (next === null) {
        logger.warn('Resend disconnect failed', { error });
        setProblem(DISCONNECT_FAILED);
      } else {
        setView(next);
      }
      return;
    } finally {
      setBusy(null);
    }
    setView({ status: 'disconnected' });
    await resetInboxWatch('resend').catch((error: unknown) => {
      logger.warn('Could not reset the Resend inbox watch after disconnecting', { error });
    });
  };

  let controls: React.ReactNode = null;
  if (view.status === 'disconnected' || view.status === 'reauth') {
    controls = (
      <div className="flex gap-2">
        <button
          type="button"
          aria-label={view.status === 'reauth' ? 'Reconnect Resend' : 'Connect Resend'}
          className={BUTTON}
          disabled={busy !== null}
          onClick={() => {
            connect().catch((error: unknown) => logger.warn('Resend connect failed', { error }));
          }}
        >
          {view.status === 'reauth' ? 'Reconnect' : 'Connect'}
        </button>
        {busy === 'connecting' && host.cancel !== undefined && (
          <button type="button" className={BUTTON} onClick={() => host.cancel?.()}>
            Cancel
          </button>
        )}
      </div>
    );
  } else if (view.status === 'connected') {
    controls = (
      <button
        ref={disconnectRef}
        type="button"
        aria-label={
          confirmDisconnect.confirming ? 'Tap again to disconnect Resend' : 'Disconnect Resend'
        }
        className={confirmDisconnect.confirming ? CONFIRMING_BUTTON : BUTTON}
        disabled={busy !== null}
        onClick={confirmDisconnect.tap}
      >
        {confirmDisconnect.confirming ? 'Tap again to disconnect' : 'Disconnect'}
      </button>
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
      help={HELP[view.status]}
      error={problem ?? (view.status === 'reauth' ? REAUTH_PROBLEM : null)}
      keywords={KEYWORDS}
      filter={filter}
      below={
        view.status === 'connected' &&
        view.recent.length > 0 && <InboxRecentEmails caption="Recent" emails={view.recent} />
      }
    >
      {controls}
    </SettingRow>
  );
};
