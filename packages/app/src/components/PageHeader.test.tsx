import type { ColorTheme } from '@cuewise/shared';
import { createSettingsStoreMock } from '@cuewise/test-utils';
import { render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useSettingsStore } from '../stores/settings-store';
import { PLAIN_THEMES } from './__fixtures__/color-theme.fixtures';
import { PageHeader } from './PageHeader';

vi.mock('../stores/settings-store', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../stores/settings-store')>()),
  useSettingsStore: vi.fn(),
}));

function setup(colorTheme: ColorTheme) {
  vi.mocked(useSettingsStore).mockImplementation(createSettingsStoreMock({ colorTheme }));
}

function header() {
  return screen.getByRole('banner');
}

describe('PageHeader transparency', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('is a frosted scrim on the glass theme, so content scrolling under it stays legible', () => {
    setup('glass');

    render(<PageHeader currentPage="pomodoro" />);

    expect(header()).toHaveClass('backdrop-blur-md');
    expect(header()).not.toHaveClass('bg-surface/95');
  });

  it.each(PLAIN_THEMES)(
    'is opaque on the %s theme, where there is no photo behind it',
    (colorTheme) => {
      setup(colorTheme);

      render(<PageHeader currentPage="pomodoro" />);

      expect(header()).toHaveClass('bg-surface/95');
    }
  );

  it('lets an explicit prop override the theme it would have detected', () => {
    setup('purple');

    render(<PageHeader currentPage="pomodoro" transparent />);

    expect(header()).toHaveClass('backdrop-blur-md');
    expect(header()).not.toHaveClass('bg-surface/95');
  });

  it('lets an explicit prop force opacity on the glass theme', () => {
    setup('glass');

    render(<PageHeader currentPage="pomodoro" transparent={false} />);

    expect(header()).toHaveClass('bg-surface/95');
  });
});
