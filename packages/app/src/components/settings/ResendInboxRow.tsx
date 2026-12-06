import { logger, type ResendNotice } from '@cuewise/shared';
import type React from 'react';
import { useEffect, useRef, useState } from 'react';
import { useSyncSignedIn } from '../../hooks/useSyncSignedIn';
import { useTapToConfirm } from '../../hooks/useTapToConfirm';
import { inboxNeedsReauth, markInboxReauth, resetInboxWatch } from '../../inbox/inbox-watcher';
import type { ResendInboxApi } from '../../resend/resend-inbox-host';
import { isNoSessionProblem, problemCode } from '../../utils/problem-code';
import { InboxRecentEmails } from './InboxRecentEmails';
import { SettingRow } from './SettingControls';

const LABEL = 'Resend';
const KEYWORDS = 'resend email inbox notifications api key received mail';
const BUTTON =
  'rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-primary transition-colors hover:bg-surface-variant disabled:cursor-not-allowed disabled:opacity-50';
const CONFIRMING_BUTTON =
  'rounded-lg border border-error bg-error px-3 py-2 text-xs font-semibold text-white transition-colors disabled:cursor-not-allowed disabled:opacity-50';
const INPUT =
  'w-56 rounded-lg border border-border bg-surface px-3 py-2 text-xs text-primary placeholder:text-secondary';

type ResendView =
  | { status: 'loading' }
  /** The feed could not be read; the section offers a retry. */
  | { status: 'failed' }
  /** The Cuewise session is gone, and every Resend call needs one. */
  | { status: 'unavailable' }
  | { status: 'disconnected' }
  /** Resend stopped accepting the stored key, so the API dropped it. */
  | { status: 'reauth' }
  | { status: 'connected'; recent: ResendNotice[] };

const HELP: Record<ResendView['status'], string> = {
  loading: 'Checking your Resend connection…',
  failed: "Couldn't reach Cuewise to check your Resend connection.",
  unavailable: 'Your Cuewise sign-in has expired. Sign in again under Cloud Sync.',
  disconnected:
    'Get a notification when an email arrives in Resend. Paste a full-access API key; Cuewise stores it encrypted.',
  reauth: 'Paste a new full-access key to keep getting notified.',
  connected: 'Notifying you about new emails in Resend.',
};
const SIGN_IN_HELP = 'Turn on Cloud Sync to connect Resend.';
export const resendSearchRow = {
  label: LABEL,
  keywords: KEYWORDS,
  help: [SIGN_IN_HELP, ...Object.values(HELP)].join(' '),
};
const REAUTH_PROBLEM = 'Resend stopped accepting your key.';
const INVALID_KEY =
  'Resend refused that key. It needs full access, since sending-only keys cannot read mail.';
const SAVE_FAILED = "Couldn't save the key. Check your connection and try again.";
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

export const ResendInboxRow: React.FC<{ api: ResendInboxApi; filter: string }> = ({
  api,
  filter,
}) => {
  const signedIn = useSyncSignedIn();
  const [view, setView] = useState<ResendView>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const disconnectRef = useRef<HTMLButtonElement>(null);
  const focusDisconnect = useRef(false);
  const confirmDisconnect = useTapToConfirm(() => void disconnect());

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
        if (fault?.status === 'reauth') {
          await markInboxReauth('resend');
        }
        return fault ?? { status: 'failed' };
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
      <SettingRow label={LABEL} help={SIGN_IN_HELP} keywords={KEYWORDS} filter={filter}>
        {null}
      </SettingRow>
    );
  }

  const connect = async (): Promise<void> => {
    setBusy(true);
    setProblem(null);
    try {
      if (!(await api.connectResend(apiKey.trim()))) {
        setProblem(INVALID_KEY);
        return;
      }
    } catch (error) {
      const next = viewForFault(error);
      if (next === null) {
        setProblem(SAVE_FAILED);
      } else {
        setView(next);
      }
      return;
    } finally {
      setBusy(false);
    }
    setApiKey('');
    focusDisconnect.current = true;
    setAttempt((n) => n + 1);
    await resetInboxWatch('resend').catch((error: unknown) => {
      logger.warn('Could not reset the Resend inbox watch after connecting', { error });
    });
  };

  const disconnect = async (): Promise<void> => {
    setBusy(true);
    setProblem(null);
    try {
      await api.disconnectResend();
    } catch (error) {
      const next = viewForFault(error);
      if (next === null) {
        setProblem(DISCONNECT_FAILED);
      } else {
        setView(next);
      }
      return;
    } finally {
      setBusy(false);
    }
    setView({ status: 'disconnected' });
    await resetInboxWatch('resend').catch((error: unknown) => {
      logger.warn('Could not reset the Resend inbox watch after disconnecting', { error });
    });
  };

  let controls: React.ReactNode = null;
  if (view.status === 'disconnected' || view.status === 'reauth') {
    controls = (
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void connect();
        }}
      >
        <input
          type="password"
          aria-label="Resend API key"
          placeholder="re_…"
          autoComplete="off"
          className={INPUT}
          value={apiKey}
          onChange={(event) => setApiKey(event.target.value)}
        />
        <button
          type="submit"
          aria-label="Connect Resend"
          className={BUTTON}
          disabled={busy || apiKey.trim() === ''}
        >
          Connect
        </button>
      </form>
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
        disabled={busy}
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
      stack={view.status === 'disconnected' || view.status === 'reauth'}
      below={
        view.status === 'connected' &&
        view.recent.length > 0 && <InboxRecentEmails caption="Recent" emails={view.recent} />
      }
    >
      {controls}
    </SettingRow>
  );
};
