import { Mail } from 'lucide-react';
import type React from 'react';
import { useEffect, useState } from 'react';
import type {
  ResendConnectResult,
  ResendInboxHost,
  ResendInboxStatus,
} from '../../resend/resend-inbox-host';
import { SettingRow } from './SettingControls';
import type { SettingsSection } from './SettingsSections';
import type { SettingsSectionProps } from './settings-types';

export const RESEND_INBOX_SECTION_ID = 'resend-inbox';
const LABEL = 'Resend inbox';
const KEYWORDS = 'resend email inbox notifications api key received mail';
const BUTTON =
  'rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-primary transition-colors hover:bg-surface-variant disabled:cursor-not-allowed disabled:opacity-50';
const INPUT =
  'w-56 rounded-lg border border-border bg-surface px-3 py-2 text-xs text-primary placeholder:text-secondary';

type View = ResendInboxStatus | 'loading' | 'failed';

const STATUS_HELP: Record<View, string> = {
  loading: 'Checking your Resend connection…',
  failed: "Couldn't read your Resend connection.",
  disconnected:
    'Get a notification when an email arrives in Resend. Paste a full-access API key; it stays on this device.',
  connected: 'Notifying you about new emails. Click one to open it in Resend.',
  rejected: 'Resend stopped accepting this key. Paste a new one to keep getting notifications.',
};

const CONNECT_HELP: Record<Exclude<ResendConnectResult, 'connected'>, string> = {
  invalid_key:
    'Resend refused that key. It needs full access, since sending-only keys cannot read mail.',
  unreachable: "Couldn't reach Resend. Check your connection and try again.",
  permission_denied: 'Cuewise needs permission to reach api.resend.com to check your inbox.',
};

const ResendInboxSettings: React.FC<{ host: ResendInboxHost; filter: string }> = ({
  host,
  filter,
}) => {
  const [view, setView] = useState<View>('loading');
  const [apiKey, setApiKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    host
      .status()
      .then((status) => live && setView(status))
      .catch(() => live && setView('failed'));
    return () => {
      live = false;
    };
  }, [host]);

  const connect = async (): Promise<void> => {
    setBusy(true);
    setProblem(null);
    try {
      const result = await host.connect(apiKey.trim());
      if (result === 'connected') {
        setApiKey('');
        setView('connected');
      } else {
        setProblem(CONNECT_HELP[result]);
      }
    } catch {
      setProblem(CONNECT_HELP.unreachable);
    } finally {
      setBusy(false);
    }
  };

  const disconnect = async (): Promise<void> => {
    setBusy(true);
    try {
      await host.disconnect();
      setView('disconnected');
    } catch {
      setView('failed');
    } finally {
      setBusy(false);
    }
  };

  const keyForm = (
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
  const disconnectButton = (
    <button type="button" className={BUTTON} disabled={busy} onClick={() => void disconnect()}>
      Disconnect
    </button>
  );

  let controls: React.ReactNode = null;
  if (view === 'disconnected') {
    controls = keyForm;
  } else if (view === 'rejected') {
    controls = (
      <div className="flex flex-wrap gap-2">
        {keyForm}
        {disconnectButton}
      </div>
    );
  } else if (view === 'connected') {
    controls = disconnectButton;
  }

  return (
    <SettingRow
      label={LABEL}
      help={problem ?? STATUS_HELP[view]}
      keywords={KEYWORDS}
      filter={filter}
      stack={view === 'disconnected' || view === 'rejected'}
    >
      {controls}
    </SettingRow>
  );
};

/** Built once per host, at startup: a section made per render would remount and reload each time. */
export function createResendInboxSettingsSection(host: ResendInboxHost): SettingsSection {
  const Section: React.FC<SettingsSectionProps> = ({ filter }) => (
    <ResendInboxSettings host={host} filter={filter} />
  );
  return {
    id: RESEND_INBOX_SECTION_ID,
    label: LABEL,
    icon: Mail,
    component: Section,
    terms: KEYWORDS,
  };
}
