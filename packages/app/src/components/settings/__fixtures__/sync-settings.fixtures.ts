import { screen, within } from '@testing-library/react';
import type userEvent from '@testing-library/user-event';

export const ACCOUNT_SECTIONS = [
  { id: 'inbox', label: 'Inbox', services: ['Resend'] },
  { id: 'integrations', label: 'Integrations', services: ['Notion'] },
] as const;

export const cloudSyncSwitch = () => screen.getByRole('checkbox', { name: 'Cloud Sync' });

/** With Google sign-in on hand the device name sits behind Change. */
export async function openDeviceName(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Change device name' }));
  return screen.getByLabelText<HTMLInputElement>('Device name');
}

// Golden CW1 code from @cuewise/crypto's fixtures, so group 3 matches the modal's confirm gate.
export const RECOVERY_CODE = 'CW1-MWWJH-3K3QQ-R4RNB-JW1PV-8TRQT-PC14A-R5G5V';

/** Satisfies RecoveryCodeModal's segment-confirm gate and clicks Done. */
export async function confirmAndSaveRecoveryCode(user: ReturnType<typeof userEvent.setup>) {
  await screen.findByText('Save your recovery code');
  await user.type(screen.getByLabelText(/group 3/i), '3K3QQ');
  await user.click(screen.getByRole('button', { name: 'Done' }));
}

export const PAIRING_CODE_LINK = 'Enter your recovery code instead';

/** The enrol modal leads with pairing; its code input sits behind the secondary link. */
export async function openEnrollCodeInput(user: ReturnType<typeof userEvent.setup>) {
  const dialog = await screen.findByRole('dialog', { name: 'Connect this device' });
  await user.click(within(dialog).getByRole('button', { name: PAIRING_CODE_LINK }));
}
