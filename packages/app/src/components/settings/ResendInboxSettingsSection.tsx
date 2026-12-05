import type { ResendNotice } from '@cuewise/shared';
import { Mail } from 'lucide-react';
import type React from 'react';
import { useEffect, useState } from 'react';
import { useSyncSignedIn } from '../../hooks/useSyncSignedIn';
import type { ResendInboxApi } from '../../resend/resend-inbox-host';
import { resetResendInboxWatch } from '../../resend/resend-inbox-watcher';
import { SettingRow } from './SettingControls';
import type { SettingsSection } from './SettingsSections';
import type { SettingsSectionProps } from './settings-types';

export const RESEND_INBOX_SECTION_ID = 'resend-inbox';
const LABEL = 'Resend inbox';
const KEYWORDS = 'resend email inbox notifications api key received mail';
const RECENT_SHOWN = 5;
const BUTTON =
  'rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-primary transition-colors hover:bg-surface-variant disabled:cursor-not-allowed disabled:opacity-50';
const INPUT =
  'w-56 rounded-lg border border-border bg-surface px-3 py-2 text-xs text-primary placeholder:text-secondary';

type View = 'loading' | 'failed' | 'disconnected' | 'connected';

const HELP: Record<View, string> = {
  loading: 'Checking your Resend connection…',
  failed: "Couldn't reach Cuewise to check your Resend connection.",
  disconnected:
    'Get a notification when an email arrives in Resend. Paste a full-access API key; Cuewise stores it encrypted.',
  connected: 'Notifying you about new emails in Resend.',
};
const INVALID_KEY =
  'Resend refused that key. It needs full access, since sending-only keys cannot read mail.';
const UNREACHABLE = "Couldn't save the key. Check your connection and try again.";

const RecentEmails: React.FC<{ emails: ResendNotice[] }> = ({ emails }) => (
  <ul className="mt-2 flex flex-col gap-1 text-xs">
    {emails.slice(0, RECENT_SHOWN).map((email) => (
      <li key={email.id} className="truncate">
        <a
          href={email.url}
          target="_blank"
          rel="noreferrer"
          className="text-primary hover:underline"
        >
          <span className="font-semibold">{email.sender}</span> · {email.subject}
        </a>
      </li>
    ))}
  </ul>
);

const ResendInboxSettings: React.FC<{ api: ResendInboxApi; filter: string }> = ({
  api,
  filter,
}) => {
  const signedIn = useSyncSignedIn();
  const [view, setView] = useState<View>('loading');
  const [recent, setRecent] = useState<ResendNotice[]>([]);
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    if (!signedIn) {
      return;
    }
    let live = true;
    api
      .listResendEmails()
      .then((emails) => {
        if (live) {
          setView(emails === null ? 'disconnected' : 'connected');
          setRecent(emails ?? []);
        }
      })
      .catch(() => live && setView('failed'));
    return () => {
      live = false;
    };
  }, [api, signedIn]);

  if (!signedIn) {
    return (
      <SettingRow
        label={LABEL}
        help="Turn on Cloud Sync to connect Resend."
        keywords={KEYWORDS}
        filter={filter}
      >
        {null}
      </SettingRow>
    );
  }

  // Every action shows its own failure in the help line, so none rejects out of the click.
  const act = async (action: () => Promise<void>, failure: string): Promise<void> => {
    setBusy(true);
    setProblem(null);
    try {
      await action();
    } catch {
      setProblem(failure);
    } finally {
      setBusy(false);
    }
  };

  const connect = () =>
    act(async () => {
      if (!(await api.connectResend(apiKey.trim()))) {
        setProblem(INVALID_KEY);
        return;
      }
      await resetResendInboxWatch();
      setApiKey('');
      setView('connected');
    }, UNREACHABLE);

  const disconnect = () =>
    act(async () => {
      await api.disconnectResend();
      await resetResendInboxWatch();
      setRecent([]);
      setView('disconnected');
    }, "Couldn't disconnect. Try again.");

  let controls: React.ReactNode = null;
  if (view === 'disconnected') {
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
        <button type="submit" className={BUTTON} disabled={busy || apiKey.trim() === ''}>
          Connect
        </button>
      </form>
    );
  } else if (view === 'connected') {
    controls = (
      <div>
        <button type="button" className={BUTTON} disabled={busy} onClick={() => void disconnect()}>
          Disconnect
        </button>
        {recent.length > 0 && <RecentEmails emails={recent} />}
      </div>
    );
  }

  return (
    <SettingRow
      label={LABEL}
      help={problem ?? HELP[view]}
      keywords={KEYWORDS}
      filter={filter}
      stack={view !== 'loading' && view !== 'failed'}
    >
      {controls}
    </SettingRow>
  );
};

/** Built once per client, at startup: a section made per render would remount and reload each time. */
export function createResendInboxSettingsSection(api: ResendInboxApi): SettingsSection {
  const Section: React.FC<SettingsSectionProps> = ({ filter }) => (
    <ResendInboxSettings api={api} filter={filter} />
  );
  return {
    id: RESEND_INBOX_SECTION_ID,
    label: LABEL,
    icon: Mail,
    component: Section,
    terms: KEYWORDS,
  };
}
