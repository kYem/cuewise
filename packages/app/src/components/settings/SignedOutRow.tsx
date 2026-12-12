import type React from 'react';
import { useSyncStatus } from '../../hooks/useSyncSignedIn';
import type { SyncUiStatus } from '../../sync/sync-controller';
import { SettingRow } from './SettingControls';
import { CLOUD_SYNC_SECTION_ID } from './SyncSettingsSection';

export const NEEDS_ACCOUNT_HELP = 'Needs a Cuewise account.';
export const SIGN_IN_EXPIRED_HELP = 'Your Cuewise sign-in has expired.';
/** The row's own call lost the session while sync still reports one, so Account & Sync has no sign-in to open yet. */
export const SESSION_GONE_HELP = `${SIGN_IN_EXPIRED_HELP} Sign in again under Account & Sync.`;

/** Help for a row that needs a Cuewise account, while sync reports no live session. */
function signedOutHelp(status: SyncUiStatus): string {
  if (status === 'needs_reauth') {
    return SIGN_IN_EXPIRED_HELP;
  }
  if (status === 'connecting') {
    return 'Signing in to Cuewise…';
  }
  return NEEDS_ACCOUNT_HELP;
}

/** Opens Account & Sync, where the sign-in lives; nothing to offer while a sign-in is under way. */
const SignInButton: React.FC<{
  status: SyncUiStatus;
  service: string;
  onOpenSection: (id: string, service?: string) => void;
}> = ({ status, service, onOpenSection }) => {
  if (status === 'connecting') {
    return null;
  }
  const again = status === 'needs_reauth';
  return (
    <button
      type="button"
      aria-label={`${again ? 'Sign in again' : 'Sign in'} to connect ${service}`}
      className="rounded-lg bg-primary-fill px-3 py-2 text-xs font-semibold text-on-primary-fill transition-colors hover:bg-primary-fill-hover"
      onClick={() => onOpenSection(CLOUD_SYNC_SECTION_ID, service)}
    >
      {again ? 'Sign in again…' : 'Sign in…'}
    </button>
  );
};

export const SignedOutRow: React.FC<{
  label: string;
  /** What the integration does, kept so the row still says why an account is worth it. */
  purpose: string;
  keywords: string;
  filter: string;
  onOpenSection: (id: string, service?: string) => void;
}> = ({ label, purpose, keywords, filter, onOpenSection }) => {
  const status = useSyncStatus();
  return (
    <SettingRow
      label={label}
      help={`${purpose} ${signedOutHelp(status)}`}
      keywords={keywords}
      filter={filter}
    >
      <SignInButton status={status} service={label} onOpenSection={onOpenSection} />
    </SettingRow>
  );
};
