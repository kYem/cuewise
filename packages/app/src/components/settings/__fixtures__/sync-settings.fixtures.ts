import { screen } from '@testing-library/react';
import type userEvent from '@testing-library/user-event';

export const cloudSyncSwitch = () => screen.getByRole('checkbox', { name: 'Cloud Sync' });

/** With Google sign-in on hand the device name sits behind Change. */
export async function openDeviceName(user: ReturnType<typeof userEvent.setup>) {
  await user.click(screen.getByRole('button', { name: 'Change device name' }));
  return screen.getByLabelText<HTMLInputElement>('Device name');
}
