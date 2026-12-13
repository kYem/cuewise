import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { fakeNotionHost } from '../notion/__fixtures__/notion-host.fixtures';
import { useQuoteStore } from '../stores/quote-store';
import { useSettingsStore } from '../stores/settings-store';
import { useToastStore } from '../stores/toast-store';
import { FakeSyncController } from '../sync/__fixtures__/fake-sync-controller';
import { SyncControllerContext } from '../sync/sync-controller';
import { SettingsModal } from './SettingsModal';
import { fakeGmailHost } from './settings/__fixtures__/gmail-inbox-settings.fixtures';
import { fakeResendHost } from './settings/__fixtures__/resend-inbox-settings.fixtures';
import {
  confirmAndSaveRecoveryCode,
  openEnrollCodeInput,
  RECOVERY_CODE,
} from './settings/__fixtures__/sync-settings.fixtures';
import { createInboxSettingsSection } from './settings/InboxSettingsSection';
import {
  createNotionSettingsSection,
  INTEGRATIONS_SECTION_ID,
} from './settings/NotionSettingsSection';
import { POLL_INTERVAL_MS } from './settings/PairingPanel';
import type { SettingsSection } from './settings/SettingsSections';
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

function renderAccountAndSync(controller: FakeSyncController, sections: SettingsSection[]) {
  return render(
    <SyncControllerContext.Provider value={controller}>
      <SettingsModal
        isOpen
        onClose={vi.fn()}
        extraSections={[syncSettingsSection, ...sections]}
        initialSection={CLOUD_SYNC_SECTION_ID}
      />
    </SyncControllerContext.Provider>
  );
}

async function flush() {
  await act(async () => {
    await Promise.resolve();
  });
}

function activeHeading(name: string) {
  return screen.getByRole('heading', { level: 3, name });
}

describe('SettingsModal', () => {
  afterEach(() => {
    useSettingsStore.setState({ settings: initialSettings });
    useToastStore.setState({ toasts: [] });
    vi.useRealTimers();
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

  it('opens on the search it was asked for', () => {
    render(<SettingsModal isOpen onClose={vi.fn()} initialQuery="short break" />);

    expect(searchBox()).toHaveValue('short break');
    expect(screen.getByRole('button', SHORT_BREAK_STEPPER)).toBeInTheDocument();
  });

  it('clears the search it opened on once it closes', () => {
    const tree = (isOpen: boolean, initialQuery?: string) => (
      <SettingsModal isOpen={isOpen} onClose={vi.fn()} initialQuery={initialQuery} />
    );
    const { rerender } = render(tree(true, 'short break'));
    rerender(tree(false));

    rerender(tree(true));

    expect(searchBox()).toHaveValue('');
  });

  it('leaves focus in a dialog opened from Settings on Ctrl+K', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnableWithGoogle({ ok: false, reason: 'needs-code' });
    renderFromIntegrations(controller);
    await user.click(screen.getByRole('button', { name: 'Sign in to connect Notion' }));
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    await openEnrollCodeInput(user);
    const codeInput = screen.getByLabelText(/recovery code/i);
    codeInput.focus();

    fireEvent.keyDown(codeInput, { key: 'k', ctrlKey: true });

    expect(codeInput).toHaveFocus();
  });

  it('moves focus to its search on Ctrl+K when focus sits outside it', () => {
    render(<SettingsModal isOpen onClose={vi.fn()} />);
    searchBox().blur();
    expect(document.body).toHaveFocus();

    fireEvent.keyDown(document.body, { key: 'k', ctrlKey: true });

    expect(searchBox()).toHaveFocus();
  });

  it('shows the Ctrl+K shortcut on its search', () => {
    vi.spyOn(navigator, 'platform', 'get').mockReturnValue('Win32');
    render(<SettingsModal isOpen onClose={vi.fn()} />);

    expect(searchBox()).toHaveAttribute('aria-keyshortcuts', 'Control+K');
    expect(screen.getByText('Ctrl K')).toBeInTheDocument();
  });

  it('moves focus to its search on Ctrl+K', () => {
    render(<SettingsModal isOpen onClose={vi.fn()} />);
    const navButton = screen.getByRole('button', { name: 'Advanced' });
    navButton.focus();

    fireEvent.keyDown(navButton, { key: 'k', ctrlKey: true });

    expect(searchBox()).toHaveFocus();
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

  it('returns to the row once a second device signs in with its recovery code', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnableWithGoogle({ ok: false, reason: 'needs-code' });
    controller.scriptEnrollWithCode({ ok: true });
    renderFromIntegrations(controller);
    await user.click(screen.getByRole('button', { name: 'Sign in to connect Notion' }));
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    await openEnrollCodeInput(user);
    await user.type(screen.getByLabelText(/recovery code/i), RECOVERY_CODE);

    await user.click(screen.getByRole('button', { name: 'Enroll' }));

    await waitFor(() => expect(activeHeading('Integrations')).toHaveFocus());
  });

  it('names no next step when Settings closed before the sign-in finished', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.deferNextEnableWithGoogle();
    const tree = (isOpen: boolean) => (
      <SyncControllerContext.Provider value={controller}>
        <SettingsModal
          isOpen={isOpen}
          onClose={vi.fn()}
          extraSections={[syncSettingsSection, integrations]}
          initialSection={INTEGRATIONS_SECTION_ID}
        />
      </SyncControllerContext.Provider>
    );
    const { rerender } = render(tree(true));
    await user.click(screen.getByRole('button', { name: 'Sign in to connect Notion' }));
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    rerender(tree(false));

    await act(async () => {
      controller.resolveEnableWithGoogle({ ok: true });
    });

    expect(useToastStore.getState().toasts.map((toast) => toast.message)).not.toContain(
      'Signed in.'
    );
  });

  it('returns to the row once another device approves the sign-in', async () => {
    vi.useFakeTimers();
    const controller = new FakeSyncController();
    controller.scriptEnableWithGoogle({ ok: false, reason: 'needs-code' });
    controller.scriptPairingPolls({ kind: 'complete' });
    renderFromIntegrations(controller);
    fireEvent.click(screen.getByRole('button', { name: 'Sign in to connect Notion' }));
    fireEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    await flush();

    await act(async () => {
      vi.advanceTimersByTime(POLL_INTERVAL_MS);
    });
    await flush();

    expect(activeHeading('Integrations')).toHaveFocus();
  });

  it('says only "Signed in" when the account already exists, its links with it', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnableWithGoogle({ ok: false, reason: 'needs-code' });
    controller.scriptEnrollWithCode({ ok: true });
    renderFromIntegrations(controller);
    await user.click(screen.getByRole('button', { name: 'Sign in to connect Notion' }));
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    await openEnrollCodeInput(user);
    await user.type(screen.getByLabelText(/recovery code/i), RECOVERY_CODE);

    await user.click(screen.getByRole('button', { name: 'Enroll' }));

    await waitFor(() =>
      expect(useToastStore.getState().toasts.map((toast) => toast.message)).toContain('Signed in.')
    );
  });

  it('returns to the row after a reconnect from its "Sign in again"', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptReconnect({ ok: true });
    renderFromIntegrations(controller);
    act(() => controller.setStatus('needs_reauth'));
    await user.click(screen.getByRole('button', { name: 'Sign in again to connect Notion' }));

    await user.click(screen.getByRole('button', { name: 'Reconnect' }));

    await waitFor(() => expect(activeHeading('Integrations')).toHaveFocus());
  });

  it('forgets the row that sent the user once Settings closes', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    const tree = (isOpen: boolean, initialSection?: string) => (
      <SyncControllerContext.Provider value={controller}>
        <SettingsModal
          isOpen={isOpen}
          onClose={vi.fn()}
          extraSections={[syncSettingsSection, integrations]}
          initialSection={initialSection}
        />
      </SyncControllerContext.Provider>
    );
    const { rerender } = render(tree(true, INTEGRATIONS_SECTION_ID));
    await user.click(screen.getByRole('button', { name: 'Sign in to connect Notion' }));
    rerender(tree(false));

    rerender(tree(true));

    expect(screen.queryByRole('button', { name: 'Back to Notion' })).not.toBeInTheDocument();
  });

  it('names the next step on return once a new account has saved its code', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.emitsActiveBeforeEnableResolves = true;
    controller.scriptEnableWithGoogle({ ok: true, recoveryCode: RECOVERY_CODE });
    renderFromIntegrations(controller);
    await user.click(screen.getByRole('button', { name: 'Sign in to connect Notion' }));
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));

    await confirmAndSaveRecoveryCode(user);

    await waitFor(() =>
      expect(useToastStore.getState().toasts.map((toast) => toast.message)).toContain(
        'Signed in. Now connect Notion.'
      )
    );
  });

  it('leaves an inbox with no account service out of Account & Sync', () => {
    const controller = new FakeSyncController();
    renderAccountAndSync(controller, [
      createInboxSettingsSection({ gmail: fakeGmailHost(null) }),
      integrations,
    ]);
    act(() => controller.setStatus('active'));

    expect(
      within(screen.getByText(/uses this account/)).queryByRole('button', { name: 'Inbox' })
    ).not.toBeInTheDocument();
  });

  it('opens the section Account & Sync links to', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    renderAccountAndSync(controller, [integrations]);
    act(() => controller.setStatus('active'));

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

  it('stays put when a code regenerated after an unsaved one is saved', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.emitsActiveBeforeEnableResolves = true;
    controller.scriptEnableWithGoogle({ ok: true, recoveryCode: RECOVERY_CODE });
    controller.deferNextRegenerate();
    renderFromIntegrations(controller);
    await user.click(screen.getByRole('button', { name: 'Sign in to connect Notion' }));
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    await screen.findByText('Save your recovery code');
    await user.keyboard('{Escape}');
    await user.click(screen.getByRole('button', { name: 'Regenerate recovery code' }));
    await act(async () => {
      controller.resolveRegenerate(RECOVERY_CODE);
    });

    await confirmAndSaveRecoveryCode(user);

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
