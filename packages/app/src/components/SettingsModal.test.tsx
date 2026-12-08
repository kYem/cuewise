import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeNotionHost } from '../notion/__fixtures__/notion-host.fixtures';
import { useQuoteStore } from '../stores/quote-store';
import { useSettingsStore } from '../stores/settings-store';
import { useToastStore } from '../stores/toast-store';
import { FakeSyncController } from '../sync/__fixtures__/fake-sync-controller';
import { SyncControllerContext } from '../sync/sync-controller';
import { SettingsModal } from './SettingsModal';
import { fakeResendHost } from './settings/__fixtures__/resend-inbox-settings.fixtures';
import {
  confirmAndSaveRecoveryCode,
  RECOVERY_CODE,
} from './settings/__fixtures__/sync-settings.fixtures';
import { createInboxSettingsSection } from './settings/InboxSettingsSection';
import {
  createNotionSettingsSection,
  INTEGRATIONS_SECTION_ID,
} from './settings/NotionSettingsSection';
import { CLOUD_SYNC_SECTION_ID, syncSettingsSection } from './settings/SyncSettingsSection';

const integrations = createNotionSettingsSection(fakeNotionHost());

const SHORT_BREAK_STEPPER = { name: 'Increase short break' };
const initialSettings = useSettingsStore.getState().settings;

function searchBox() {
  return screen.getByRole('textbox', { name: 'Search settings' });
}

function renderFromIntegrations(controller: FakeSyncController) {
  return render(
    <SyncControllerContext.Provider value={controller}>
      <SettingsModal
        isOpen
        onClose={vi.fn()}
        extraSections={[syncSettingsSection, integrations]}
        initialSection={INTEGRATIONS_SECTION_ID}
      />
    </SyncControllerContext.Provider>
  );
}

function activeHeading(name: string) {
  return screen.getByRole('heading', { level: 3, name });
}

describe('SettingsModal', () => {
  afterEach(() => {
    useSettingsStore.setState({ settings: initialSettings });
  });

  it('opens on the section it was asked for', () => {
    render(
      <SettingsModal
        isOpen
        onClose={vi.fn()}
        extraSections={[integrations]}
        initialSection={INTEGRATIONS_SECTION_ID}
      />
    );

    expect(activeHeading('Integrations')).toBeInTheDocument();
  });

  it('opens on the Timer section when none is asked for', () => {
    render(<SettingsModal isOpen onClose={vi.fn()} extraSections={[integrations]} />);

    expect(activeHeading('Timer')).toBeInTheDocument();
  });

  it('finds an editable row by its full label', async () => {
    const user = userEvent.setup();
    render(<SettingsModal isOpen onClose={vi.fn()} />);

    await user.type(searchBox(), 'Auto-roll due tasks');

    expect(screen.getByRole('checkbox', { name: 'Auto-roll due tasks' })).toBeEnabled();
  });

  it('finds an editable row by its help text', async () => {
    const user = userEvent.setup();
    render(<SettingsModal isOpen onClose={vi.fn()} />);

    await user.type(searchBox(), 'move incomplete tasks');

    expect(screen.getByRole('checkbox', { name: 'Auto-roll due tasks' })).toBeEnabled();
  });

  it('resets quotes only on the second tap', async () => {
    const resetAllQuotes = vi.fn(async () => undefined);
    useQuoteStore.setState({ resetAllQuotes });
    const user = userEvent.setup();
    render(<SettingsModal isOpen onClose={vi.fn()} />);
    await user.type(searchBox(), 'reset quotes');

    await user.click(screen.getByRole('button', { name: 'Reset quotes' }));
    expect(resetAllQuotes).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Tap again to confirm' }));

    expect(resetAllQuotes).toHaveBeenCalledTimes(1);
  });

  it('finds the reset button by "reset defaults"', async () => {
    const user = userEvent.setup();
    render(<SettingsModal isOpen onClose={vi.fn()} />);

    await user.type(searchBox(), 'reset defaults');

    expect(screen.getByRole('button', { name: 'Reset to defaults' })).toBeEnabled();
  });

  it('says nothing matches when the only matching row is switched off', async () => {
    const user = userEvent.setup();
    act(() => {
      useSettingsStore.setState((state) => ({
        settings: { ...state.settings, focusModeEnabled: false },
      }));
    });
    render(<SettingsModal isOpen onClose={vi.fn()} />);

    await user.type(searchBox(), 'show current goal');

    expect(screen.getByText('No settings match “show current goal”')).toBeInTheDocument();
  });

  it('says nothing matches when only help text from another connection state matches', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.setStatus('active');
    const inbox = createInboxSettingsSection({ resend: fakeResendHost([]) });
    render(
      <SyncControllerContext.Provider value={controller}>
        <SettingsModal isOpen onClose={vi.fn()} extraSections={[inbox]} />
      </SyncControllerContext.Provider>
    );

    await user.type(searchBox(), 'connect resend again');

    expect(await screen.findByText('No settings match “connect resend again”')).toBeInTheDocument();
  });

  it('opens Account & Sync, with the search cleared, from a signed-out Sign in', async () => {
    const user = userEvent.setup();
    const inbox = createInboxSettingsSection({ resend: fakeResendHost() });
    render(
      <SyncControllerContext.Provider value={new FakeSyncController()}>
        <SettingsModal isOpen onClose={vi.fn()} extraSections={[syncSettingsSection, inbox]} />
      </SyncControllerContext.Provider>
    );

    await user.type(searchBox(), 'resend');
    await user.click(await screen.findByRole('button', { name: 'Sign in to connect Resend' }));

    expect(activeHeading('Account & Sync')).toBeInTheDocument();
    expect(searchBox()).toHaveValue('');
  });

  it('moves focus to the section a Sign in opens', async () => {
    const user = userEvent.setup();
    render(
      <SyncControllerContext.Provider value={new FakeSyncController()}>
        <SettingsModal
          isOpen
          onClose={vi.fn()}
          extraSections={[syncSettingsSection, integrations]}
          initialSection={INTEGRATIONS_SECTION_ID}
        />
      </SyncControllerContext.Provider>
    );

    await user.click(screen.getByRole('button', { name: 'Sign in to connect Notion' }));

    expect(activeHeading('Account & Sync')).toHaveFocus();
  });

  it('returns to the row that sent the user once signed in', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.emitsActiveBeforeEnableResolves = true;
    renderFromIntegrations(controller);
    await user.click(screen.getByRole('button', { name: 'Sign in to connect Notion' }));

    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));

    await waitFor(() => expect(activeHeading('Integrations')).toHaveFocus());
  });

  it('stays put when the user picks Account & Sync in the nav while signing in', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.deferNextEnableWithGoogle();
    renderFromIntegrations(controller);
    await user.click(screen.getByRole('button', { name: 'Sign in to connect Notion' }));
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    await user.click(
      within(screen.getByRole('navigation', { name: 'Settings sections' })).getByRole('button', {
        name: 'Account & Sync',
      })
    );

    await act(async () => {
      controller.resolveEnableWithGoogle({ ok: true });
    });

    expect(activeHeading('Account & Sync')).toBeInTheDocument();
  });

  it('says where the user goes back to once signed in', async () => {
    const user = userEvent.setup();
    renderFromIntegrations(new FakeSyncController());

    await user.click(screen.getByRole('button', { name: 'Sign in to connect Notion' }));

    expect(screen.getByText(/You'll go back to Notion once you're signed in/)).toBeInTheDocument();
  });

  it('goes back to the row without signing in from Back', async () => {
    const user = userEvent.setup();
    renderFromIntegrations(new FakeSyncController());
    await user.click(screen.getByRole('button', { name: 'Sign in to connect Notion' }));

    await user.click(screen.getByRole('button', { name: 'Back to Notion' }));

    expect(activeHeading('Integrations')).toHaveFocus();
  });

  it('confirms the sign-in and names the next step on return', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    renderFromIntegrations(controller);
    await user.click(screen.getByRole('button', { name: 'Sign in to connect Notion' }));

    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));

    await waitFor(() =>
      expect(useToastStore.getState().toasts.map((toast) => toast.message)).toContain(
        'Signed in. Now connect Notion.'
      )
    );
  });

  it('links Account & Sync only to the account sections this client has', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    render(
      <SyncControllerContext.Provider value={controller}>
        <SettingsModal
          isOpen
          onClose={vi.fn()}
          extraSections={[syncSettingsSection, integrations]}
          initialSection={CLOUD_SYNC_SECTION_ID}
        />
      </SyncControllerContext.Provider>
    );
    act(() => controller.setStatus('active'));

    expect(screen.getByText(/Notion uses this account/)).toBeInTheDocument();
    await user.click(
      within(screen.getByText(/Notion uses this account/)).getByRole('button', {
        name: 'Integrations',
      })
    );
    expect(activeHeading('Integrations')).toBeInTheDocument();
  });

  it('drops the autosave note on Account & Sync, where nothing autosaves', async () => {
    const user = userEvent.setup();
    renderFromIntegrations(new FakeSyncController());

    await user.click(screen.getByRole('button', { name: 'Sign in to connect Notion' }));

    expect(screen.queryByText('Changes save automatically')).not.toBeInTheDocument();
  });

  it("keeps a new account's recovery code on screen instead of returning", async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.emitsActiveBeforeEnableResolves = true;
    controller.scriptEnableWithGoogle({ ok: true, recoveryCode: RECOVERY_CODE });
    renderFromIntegrations(controller);
    await user.click(screen.getByRole('button', { name: 'Sign in to connect Notion' }));

    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));

    expect(await screen.findByText('Save your recovery code')).toBeInTheDocument();
    expect(activeHeading('Account & Sync')).toBeInTheDocument();
  });

  it('returns to the row once the new recovery code is saved', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.emitsActiveBeforeEnableResolves = true;
    controller.scriptEnableWithGoogle({ ok: true, recoveryCode: RECOVERY_CODE });
    renderFromIntegrations(controller);
    await user.click(screen.getByRole('button', { name: 'Sign in to connect Notion' }));
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));

    await confirmAndSaveRecoveryCode(user);

    await waitFor(() => expect(activeHeading('Integrations')).toHaveFocus());
  });

  it('stays on the unsaved-code warning when the code is dismissed unsaved', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.emitsActiveBeforeEnableResolves = true;
    controller.scriptEnableWithGoogle({ ok: true, recoveryCode: RECOVERY_CODE });
    renderFromIntegrations(controller);
    await user.click(screen.getByRole('button', { name: 'Sign in to connect Notion' }));
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    await screen.findByText('Save your recovery code');

    await user.keyboard('{Escape}');

    expect(activeHeading('Account & Sync')).toBeInTheDocument();
  });

  it('stays on Account & Sync after a sign-in started there', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    render(
      <SyncControllerContext.Provider value={controller}>
        <SettingsModal
          isOpen
          onClose={vi.fn()}
          extraSections={[syncSettingsSection, integrations]}
        />
      </SyncControllerContext.Provider>
    );
    await user.click(screen.getByRole('button', { name: /Account & Sync/ }));

    act(() => {
      controller.setStatus('active');
    });

    expect(activeHeading('Account & Sync')).toBeInTheDocument();
  });

  it('lists the section the query names first in search results', async () => {
    const user = userEvent.setup();
    render(
      <SyncControllerContext.Provider value={new FakeSyncController()}>
        <SettingsModal
          isOpen
          onClose={vi.fn()}
          extraSections={[syncSettingsSection, integrations]}
        />
      </SyncControllerContext.Provider>
    );

    await user.type(searchBox(), 'account');

    const groups = screen
      .getAllByRole('button', { name: /^(Advanced|Account & Sync|Integrations)$/i })
      .filter((group) => group.closest('nav') === null);
    expect(groups.map((group) => group.textContent)[0]).toMatch(/Account & Sync/i);
  });

  it('pins Account & Sync below the other sections', () => {
    render(
      <SyncControllerContext.Provider value={new FakeSyncController()}>
        <SettingsModal
          isOpen
          onClose={vi.fn()}
          extraSections={[syncSettingsSection, integrations]}
        />
      </SyncControllerContext.Provider>
    );

    const names = within(screen.getByRole('navigation', { name: 'Settings sections' }))
      .getAllByRole('button')
      .map((button) => button.textContent);
    expect(names.at(-1)).toBe('Account & Sync');
  });

  it('lists Cloud Sync for a search for "sign in"', async () => {
    const user = userEvent.setup();
    render(
      <SyncControllerContext.Provider value={new FakeSyncController()}>
        <SettingsModal isOpen onClose={vi.fn()} extraSections={[syncSettingsSection]} />
      </SyncControllerContext.Provider>
    );

    await user.type(searchBox(), 'sign in');

    expect(await screen.findByText('Sign in to Cuewise')).toBeInTheDocument();
  });

  it('focuses search when it opens', () => {
    render(<SettingsModal isOpen onClose={vi.fn()} />);

    expect(searchBox()).toHaveFocus();
  });

  it('wraps Shift+Tab from the first control to the last', async () => {
    const user = userEvent.setup();
    render(<SettingsModal isOpen onClose={vi.fn()} />);
    screen.getAllByRole('button', { name: 'Close settings' }).at(-1)?.focus();

    await user.tab({ shift: true });

    expect(screen.getByRole('link', { name: 'Request a feature' })).toHaveFocus();
  });

  it('wraps Tab from the last control to the first', async () => {
    const user = userEvent.setup();
    render(<SettingsModal isOpen onClose={vi.fn()} />);
    screen.getByRole('link', { name: 'Request a feature' }).focus();

    await user.tab();

    expect(
      within(screen.getByRole('dialog', { name: 'Settings' })).getByRole('button', {
        name: 'Close settings',
      })
    ).toHaveFocus();
  });

  it('returns focus to the opener when it closes', () => {
    const modal = (open: boolean) => (
      <>
        <button type="button">Open settings</button>
        <SettingsModal isOpen={open} onClose={vi.fn()} />
      </>
    );
    const { rerender } = render(modal(false));
    const opener = screen.getByRole('button', { name: 'Open settings' });
    opener.focus();
    rerender(modal(true));

    rerender(modal(false));

    expect(opener).toHaveFocus();
  });

  it('keeps focus in the modal when the host swaps its return-focus ref', async () => {
    const user = userEvent.setup();
    const first = { current: null };
    const second = { current: null };
    const { rerender } = render(<SettingsModal isOpen onClose={vi.fn()} returnFocusRef={first} />);
    await user.click(screen.getByRole('button', { name: 'Customize timings' }));

    rerender(<SettingsModal isOpen onClose={vi.fn()} returnFocusRef={second} />);

    expect(screen.getByRole('button', { name: 'Customize timings' })).toHaveFocus();
  });

  it('shows timing steppers when Customize timings is opened', async () => {
    const user = userEvent.setup();
    render(<SettingsModal isOpen onClose={vi.fn()} />);
    expect(screen.queryByRole('button', SHORT_BREAK_STEPPER)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Customize timings' }));

    expect(screen.getByRole('button', SHORT_BREAK_STEPPER)).toBeEnabled();
  });

  it('shows timing steppers directly in search results', async () => {
    const user = userEvent.setup();
    render(<SettingsModal isOpen onClose={vi.fn()} />);

    await user.type(searchBox(), 'short break');

    expect(screen.getByRole('button', SHORT_BREAK_STEPPER)).toBeEnabled();
  });

  it('lands on the asked-for section again after a visit elsewhere', async () => {
    const user = userEvent.setup();
    const props = {
      onClose: vi.fn(),
      extraSections: [integrations],
      initialSection: INTEGRATIONS_SECTION_ID,
    };
    const { rerender } = render(<SettingsModal isOpen {...props} />);

    await user.click(screen.getByRole('button', { name: /Timer/ }));
    rerender(<SettingsModal isOpen={false} {...props} />);
    rerender(<SettingsModal isOpen {...props} />);

    expect(activeHeading('Integrations')).toBeInTheDocument();
  });
});
