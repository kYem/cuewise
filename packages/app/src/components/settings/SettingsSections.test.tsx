import {
  ALL_FOCUS_IMAGE_CATEGORIES,
  FOCUS_IMAGE_CATEGORIES,
  HABIT_HISTORY_SYNC_NOTICE,
  type Settings,
} from '@cuewise/shared';
import * as storage from '@cuewise/storage';
import { defaultSettings } from '@cuewise/test-utils/fixtures';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fakeSource } from '../../inbox/__fixtures__/inbox.fixtures';
import { offerInboxWidget } from '../../inbox/inbox-widget';
import { useSettingsStore } from '../../stores/settings-store';
import { isCalendarFeatureEnabled } from '../../utils/google-calendar';
import { HOME_WIDGETS } from '../widgets/widget-catalog';
import { sectionProps } from './__fixtures__/section-props.fixtures';
import { SETTINGS_SECTIONS, sectionMatches, settingsHomeWidgets } from './SettingsSections';

vi.mock('@cuewise/storage', () => ({
  clearSettings: vi.fn(),
  getSettings: vi.fn(),
  migrateStorageData: vi.fn(),
  readSettings: vi.fn(),
  setSettingsPatch: vi.fn(),
  getCustomBackground: vi.fn(),
  setCustomBackground: vi.fn(),
  clearCustomBackground: vi.fn(),
}));

// The extension's storage backend supports Chrome sync, so the Advanced row that carries
// the 'chrome sync cloud' terms renders. A backend without it (macOS) hides that row.
vi.mock('@cuewise/shared', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@cuewise/shared')>()),
  getStorage: () => ({ supportsSync: true }),
}));

// Left off by default so the un-provisioned build stays the baseline; the calendar tests
// opt in, since a released build does carry an OAuth client id.
vi.mock('../../utils/google-calendar', () => ({ isCalendarFeatureEnabled: vi.fn(() => false) }));

vi.mock('../../stores/toast-store', () => ({
  useToastStore: {
    getState: () => ({ error: vi.fn(), warning: vi.fn(), success: vi.fn() }),
  },
}));

const BACKGROUND_ROWS = ['Background', 'Your own image', 'Readability'];
const FOCUS_GATED_ROWS = ['Show quote', 'Show current goal', 'Auto-enter on start'];

function sectionById(id: string) {
  const section = SETTINGS_SECTIONS.find((s) => s.id === id);
  if (!section) {
    throw new Error(`No settings section registered with id "${id}"`);
  }
  return section;
}

function renderSection(id: string, filter = '', settingsOverrides: Partial<Settings> = {}) {
  const section = sectionById(id);
  const props = sectionProps({ s: { ...defaultSettings, ...settingsOverrides }, filter });
  return { ...render(<section.component {...props} />), set: props.set };
}

const CORNER_WIDGETS = HOME_WIDGETS.flatMap((w) =>
  'position' in w ? [[w.label, w.key, w.position] as const] : []
);

function sectionsMatching(query: string) {
  return SETTINGS_SECTIONS.filter((s) => sectionMatches(s, query)).map((s) => s.id);
}

describe('settings sections', () => {
  beforeEach(() => {
    useSettingsStore.setState({
      settings: defaultSettings,
      preview: null,
      isLoading: false,
      error: null,
    });
    vi.clearAllMocks();
    // clearAllMocks keeps return values, so an opted-in test would otherwise leak into the next.
    vi.mocked(isCalendarFeatureEnabled).mockReturnValue(false);
    vi.mocked(storage.setSettingsPatch).mockResolvedValue({ success: true });
    vi.mocked(storage.readSettings).mockResolvedValue({ ok: true, settings: defaultSettings });
    // BackgroundSection mounts the real CustomBackgroundPicker, which reads on mount.
    vi.mocked(storage.getCustomBackground).mockResolvedValue(null);
  });

  describe('Timer', () => {
    it('marks the plain timer as the only card selected while it is on', () => {
      renderSection('timer', '', { timerMode: 'timer' });

      expect(screen.getAllByRole('button', { pressed: true })).toEqual([
        screen.getByRole('button', { name: /plain timer/i }),
      ]);
    });

    it('offers no timings to customize for a stopwatch', () => {
      renderSection('timer', '', { timerMode: 'stopwatch' });

      expect(screen.queryByRole('button', { name: 'Customize timings' })).not.toBeInTheDocument();
    });
  });

  describe('Advanced', () => {
    it('says habit history only syncs with a Cuewise account', () => {
      renderSection('advanced');

      expect(screen.getByText(HABIT_HISTORY_SYNC_NOTICE, { exact: false })).toBeInTheDocument();
    });
  });

  describe('Background', () => {
    it('is registered between Sound & music and Focus mode', () => {
      const ids = SETTINGS_SECTIONS.map((s) => s.id);

      expect(ids.indexOf('background')).toBe(ids.indexOf('sound') + 1);
      expect(ids.indexOf('focus')).toBe(ids.indexOf('background') + 1);
    });

    it.each(BACKGROUND_ROWS)('renders the %s row', (label) => {
      renderSection('background');

      expect(screen.getByText(label)).toBeInTheDocument();
    });

    it('documents Glass and focus mode as the surfaces that show the photo', () => {
      renderSection('background');

      expect(
        screen.getByText(/Shown on the Glass theme, and in focus mode on any theme/)
      ).toBeInTheDocument();
    });
  });

  describe('Focus mode', () => {
    it.each(BACKGROUND_ROWS)('does not render the %s row', (label) => {
      renderSection('focus');

      expect(screen.queryByText(label)).not.toBeInTheDocument();
    });

    it('renders the controls the focus toggle gates when it is on', () => {
      renderSection('focus', '', { focusModeEnabled: true });

      expect(screen.getByText('Show quote')).toBeInTheDocument();
      expect(screen.getByText('Show current goal')).toBeInTheDocument();
      expect(screen.getByText('Auto-enter on start')).toBeInTheDocument();
    });

    it.each(FOCUS_GATED_ROWS)('hides the %s row when the toggle is off', (label) => {
      renderSection('focus', '', { focusModeEnabled: false });

      expect(screen.queryByText(label)).not.toBeInTheDocument();
    });
  });

  describe('search', () => {
    it.each(['dim', 'blur', 'wallpaper', 'unsplash', 'scenic'])(
      'surfaces Background and not Focus mode for "%s"',
      (query) => {
        const matched = sectionsMatching(query);

        expect(matched).toContain('background');
        expect(matched).not.toContain('focus');
      }
    );

    it.each(ALL_FOCUS_IMAGE_CATEGORIES)('finds the background picker for "%s"', (theme) => {
      expect(sectionsMatching(theme)).toContain('background');
      renderSection('background', theme);

      expect(
        screen.getByRole('button', { name: FOCUS_IMAGE_CATEGORIES[theme] })
      ).toBeInTheDocument();
    });

    it.each(['break', 'pomodoro break'])('finds break recall in Home screen for "%s"', (query) => {
      expect(sectionsMatching(query)).toContain('home');
    });

    it.each(settingsHomeWidgets().map((widget) => widget.label))(
      'finds the %s widget in Home screen',
      (label) => {
        expect(sectionsMatching(label.toLowerCase())).toContain('home');
      }
    );

    it.each(['fullscreen', 'auto enter'])('still surfaces Focus mode for "%s"', (query) => {
      expect(sectionsMatching(query)).toContain('focus');
    });

    // A section matches on `terms`, then each row re-filters on its own label/help/keywords
    // (SettingControls.tsx). A term no row carries opens the section onto an empty panel.
    // Words already in the section's label are excluded: those surface it via label matching
    // whatever `terms` says, so they can only be fixed structurally, not with keywords.
    it.each(
      SETTINGS_SECTIONS.flatMap(
        (s) =>
          [
            [s.id, true],
            [s.id, false],
          ] as const
      )
    )('every search term in %s reaches a row (focus on: %s)', (id, focusModeEnabled) => {
      const section = sectionById(id);
      const labelWords = new Set(section.label.toLowerCase().split(/[^a-z0-9]+/));
      const orphans = [...new Set(section.terms.split(' '))]
        .filter((term) => !labelWords.has(term))
        .filter((term) => {
          const { container, unmount } = renderSection(id, term, { focusModeEnabled });
          const rendered = container.textContent?.trim() ?? '';
          unmount();
          return rendered.length === 0;
        });

      expect(orphans).toEqual([]);
    });
  });

  describe('Goals & alerts', () => {
    it('offers a test notification whatever the session notification switch says', () => {
      renderSection('goals', '', { enableNotifications: false });

      expect(screen.getByText('Test notification')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Send test' })).toBeEnabled();
    });

    // Every phrase that opens the section must also match the row, or the panel opens empty.
    it.each(['notification', 'test notification', 'send test'])(
      'renders the test row for a "%s" search',
      (query) => {
        expect(sectionsMatching(query)).toContain('goals');
        renderSection('goals', query);

        expect(screen.getByRole('button', { name: 'Send test' })).toBeEnabled();
        expect(screen.queryByText('Reminders layout')).not.toBeInTheDocument();
      }
    );
  });

  describe('Home', () => {
    it('renders every catalogued widget row with its help text', () => {
      renderSection('home');

      for (const widget of settingsHomeWidgets()) {
        expect(screen.getByText(widget.label)).toBeInTheDocument();
        expect(screen.getByText(widget.help)).toBeInTheDocument();
      }
    });

    const allHomeWidgetsOff = Object.fromEntries(
      settingsHomeWidgets().map((w) => [w.key, false])
    ) as Partial<Settings>;

    it.each(settingsHomeWidgets().map((w) => [w.label, w.key] as const))(
      'writes only its own settings key when %s is toggled',
      (label, key) => {
        const { set } = renderSection('home', '', allHomeWidgetsOff);

        fireEvent.click(screen.getByRole('checkbox', { name: label }));

        expect(set).toHaveBeenCalledWith({ [key]: true });
      }
    );

    it('reveals the time format control once the clock is on', () => {
      renderSection('home', '', { showClock: true });

      expect(screen.getByText('Time format')).toBeInTheDocument();
    });

    it('keeps the time format control behind its toggle', () => {
      renderSection('home', '', { showClock: false });

      expect(screen.queryByText('Time format')).not.toBeInTheDocument();
    });

    it('lists the calendar, so a build that offers it in the picker can also switch it off', () => {
      vi.mocked(isCalendarFeatureEnabled).mockReturnValue(true);
      renderSection('home');

      expect(screen.getByRole('checkbox', { name: 'Calendar' })).toBeInTheDocument();
    });

    it('writes only the calendar key when it is toggled', () => {
      vi.mocked(isCalendarFeatureEnabled).mockReturnValue(true);
      const { set } = renderSection('home', '', { newTabShowCalendar: false });

      fireEvent.click(screen.getByRole('checkbox', { name: 'Calendar' }));

      expect(set).toHaveBeenCalledWith({ newTabShowCalendar: true });
    });

    it('writes only the break recall key when it is toggled', () => {
      const { set } = renderSection('home', '', { conceptBreakRecall: true });

      fireEvent.click(screen.getByRole('checkbox', { name: 'Recall on breaks' }));

      expect(set).toHaveBeenCalledWith({ conceptBreakRecall: false });
    });

    it('hides break recall while concept cards are off', () => {
      renderSection('home', '', { conceptCardsEnabled: false });

      expect(screen.queryByRole('checkbox', { name: 'Recall on breaks' })).not.toBeInTheDocument();
    });

    it('drops the calendar on a build that could never render it', () => {
      renderSection('home');

      expect(screen.queryByRole('checkbox', { name: 'Calendar' })).not.toBeInTheDocument();
    });

    it('keeps the weather sub-group behind its toggle', () => {
      renderSection('home', '', { showWeather: false });

      expect(screen.queryByText('Units')).not.toBeInTheDocument();
    });

    it('reveals the weather sub-group once weather is on', () => {
      renderSection('home', '', { showWeather: true });

      expect(screen.getByText('Units')).toBeInTheDocument();
    });

    it('keeps the world clock cities behind its toggle', () => {
      renderSection('home', '', { showWorldClock: false });

      expect(screen.queryByText('Cities')).not.toBeInTheDocument();
    });

    describe('with an inbox offered', () => {
      beforeEach(() => {
        offerInboxWidget([fakeSource([])]);
      });

      afterEach(() => {
        offerInboxWidget([]);
      });

      it.each(CORNER_WIDGETS)(
        'moves %s to the other corner from its own row',
        (label, key, position) => {
          const { set } = renderSection('home', '', { [key]: true, [position]: 'left' });

          const row = screen.getByRole('group', { name: `${label} position` });
          fireEvent.click(within(row).getByRole('button', { name: 'Right' }));

          expect(set).toHaveBeenCalledWith({ [position]: 'right' });
        }
      );

      it.each(
        CORNER_WIDGETS.flatMap(([label, key, position]) =>
          (
            [
              ['Left', 'left'],
              ['Right', 'right'],
            ] as const
          ).map(([side, corner]) => [label, side, key, position, corner] as const)
        )
      )('marks %s saved on the %s as selected', (label, side, key, position, corner) => {
        renderSection('home', '', { [key]: true, [position]: corner });

        const row = screen.getByRole('group', { name: `${label} position` });

        expect(within(row).getByRole('button', { name: side })).toHaveAttribute(
          'aria-pressed',
          'true'
        );
      });

      it.each(CORNER_WIDGETS)('hides the %s corner while it is off', (label, key) => {
        renderSection('home', '', { [key]: false });

        expect(screen.queryByRole('group', { name: `${label} position` })).not.toBeInTheDocument();
      });
    });

    it.each(['weather position', 'corner'])('lists Home screen for "%s"', (query) => {
      expect(sectionsMatching(query)).toContain('home');
    });

    it('shows the widget switch when its position is searched while the widget is off', () => {
      renderSection('home', 'weather position', { showWeather: false });

      expect(screen.getByRole('checkbox', { name: 'Weather' })).toBeInTheDocument();
    });

    it('offers no corner for the world clock while the big clock holds it', () => {
      renderSection('home', '', { showClock: true, showWorldClock: true });

      expect(screen.queryByRole('group', { name: 'World clock position' })).not.toBeInTheDocument();
    });

    it('says the world clock sits in the center under the big clock', () => {
      renderSection('home', '', { showClock: true, showWorldClock: true });

      expect(screen.getByText('Center', { selector: 'span' })).toBeInTheDocument();
    });

    it('keeps the world clock cities under the big clock', () => {
      renderSection('home', '', { showClock: true, showWorldClock: true });

      expect(screen.getByText('Cities')).toBeInTheDocument();
    });
  });
});
