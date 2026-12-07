import { act } from '@testing-library/react';

export async function goOnline(): Promise<void> {
  await act(async () => {
    window.dispatchEvent(new Event('online'));
  });
}
