import { defaultSettings } from '@cuewise/test-utils/fixtures';
import { vi } from 'vitest';
import type { SettingsSectionProps } from '../settings-types';

export function sectionProps(overrides: Partial<SettingsSectionProps> = {}): SettingsSectionProps {
  return {
    s: defaultSettings,
    set: vi.fn(),
    filter: '',
    onReset: vi.fn(),
    onOpenSoundsPanel: vi.fn(),
    onOpenSection: vi.fn(),
    accountSections: [],
    ...overrides,
  };
}
