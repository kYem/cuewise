import { vi } from 'vitest';
import type { HomeMenuProps } from '../HomeMenu';

export const homeMenuProps: HomeMenuProps = {
  conceptDueCount: 0,
  unreadRelease: null,
  onReadRelease: vi.fn(),
  onClose: vi.fn(),
  onOpenSettings: vi.fn(),
  onOpenSyncSettings: vi.fn(),
};
