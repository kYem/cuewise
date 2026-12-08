import type React from 'react';
import { CLOUD_SYNC_SECTION_ID } from './SyncSettingsSection';

/** For a row that needs a Cuewise account: opens Cloud Sync, where the sign-in lives. */
export const SignInButton: React.FC<{
  onOpenSection: (id: string) => void;
  again?: boolean;
  service: string;
}> = ({ onOpenSection, again = false, service }) => (
  <button
    type="button"
    aria-label={`${again ? 'Sign in again' : 'Sign in'} to connect ${service}`}
    className="rounded-lg bg-primary-600 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-primary-700"
    onClick={() => onOpenSection(CLOUD_SYNC_SECTION_ID)}
  >
    {again ? 'Sign In Again' : 'Sign In'}
  </button>
);
