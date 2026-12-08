import type React from 'react';
import { useSyncStatus } from '../../hooks/useSyncSignedIn';
import type { SyncUiStatus } from '../../sync/sync-controller';
import { SettingRow } from './SettingControls';
import { CLOUD_SYNC_SECTION_ID } from './SyncSettingsSection';

export const NEEDS_ACCOUNT_HELP = 'Needs a Cuewise account.';
export const SIGN_IN_EXPIRED_HELP = 'Your Cuewise sign-in has expired.';
/** For a row whose own call found the session gone while sync still reports one: no button yet. */
export const SESSION_GONE_HELP = `${SIGN_IN_EXPIRED_HELP} Sign in again under Cloud Sync.`;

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

/** Opens Cloud Sync, where the sign-in lives; nothing to offer while a sign-in is under way. */
const SignInButton: React.FC<{
  status: SyncUiStatus;
  service: string;
  onOpenSection: (id: string) => void;
}> = ({ status, service, onOpenSection }) => {
  if (status === 'connecting') {
    return null;
  }
  const again = status === 'needs_reauth';
  return (
    <button
      type="button"
      aria-label={`${again ? 'Sign in again' : 'Sign in'} to connect ${service}`}
      className="rounded-lg bg-primary-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-primary-700"
      onClick={() => onOpenSection(CLOUD_SYNC_SECTION_ID)}
    >
      {again ? 'Sign in again' : 'Sign in'}
    </button>
  );
};

/** The row an account-only integration shows while signed out. */
export const SignedOutRow: React.FC<{
  label: string;
  keywords: string;
  filter: string;
  onOpenSection: (id: string) => void;
}> = ({ label, keywords, filter, onOpenSection }) => {
  const status = useSyncStatus();
  return (
    <SettingRow label={label} help={signedOutHelp(status)} keywords={keywords} filter={filter}>
      <SignInButton status={status} service={label} onOpenSection={onOpenSection} />
    </SettingRow>
  );
};
