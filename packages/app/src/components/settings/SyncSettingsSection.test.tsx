import { logger } from '@cuewise/shared';
import type {
  PairingCommitment,
  PendingPairing,
  SyncFailureReason,
  SyncOutcome,
} from '@cuewise/sync-engine';
import { defaultSettings } from '@cuewise/test-utils';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { FakeSyncController } from '../../sync/__fixtures__/fake-sync-controller';
import type { SyncDetails, SyncUiStatus } from '../../sync/sync-controller';
import { NO_SAVED_SIGN_IN_DETAIL, SyncControllerContext } from '../../sync/sync-controller';
import { captureDownload } from './__fixtures__/download.fixtures';
import { START_OVER_LABEL } from './StartOverLink';
import { SyncSettingsSectionComponent } from './SyncSettingsSection';
import type { SettingsSectionProps } from './settings-types';

const toastError = vi.fn();
const toastSuccess = vi.fn();
const toastWarning = vi.fn();
vi.mock('../../stores/toast-store', () => ({
  useToastStore: {
    getState: () => ({ error: toastError, success: toastSuccess, warning: toastWarning }),
  },
}));

const settingsMock = vi.hoisted(() => ({ syncEnabled: false, updateSettings: vi.fn() }));
vi.mock('../../stores/settings-store', () => ({
  useSettingsStore: {
    getState: () => ({
      settings: { syncEnabled: settingsMock.syncEnabled },
      updateSettings: settingsMock.updateSettings,
    }),
  },
}));

const CODE = 'CW1-MWWJH-3K3QQ-R4RNB-JW1PV-8TRQT-PC14A-R5G5V';
const DISABLE_MESSAGE = 'Re-enabling on this device will need your recovery code.';
const INCOMPLETE_MESSAGE = "Sync didn't complete — your data is safe on this device.";
const DEVICE_FAILURE_MESSAGE =
  "Cloud Sync couldn't finish on this device. Your data is safe here and it will keep retrying.";
const PAIRING_HEADING = 'Approve from another device';
const PAIRING_BODY = 'On your other device, open Settings → Cloud Sync and approve this device.';
const PAIRING_WAITING = 'Waiting for approval…';
const PAIRING_FAILED = 'Not approved — try again, or use your recovery code.';
const PAIRING_BLOCKED =
  "Pairing blocked: the other device's key didn't verify. Try again, or use your recovery code.";
const PAIRING_CODE_LINK = 'Enter your recovery code instead';
const PAIRING_TAMPERED_MESSAGE =
  "Pairing blocked: the request didn't verify. Try again on the new device.";
const PAIRING_APPROVE_FAILED = "Couldn't approve this device — try again.";
const PAIRING_DENY_FAILED = "Couldn't decline — try again.";
const PAIRING_POLL_MS = 3000;

function sectionProps(overrides: Partial<SettingsSectionProps> = {}): SettingsSectionProps {
  return {
    s: defaultSettings,
    set: vi.fn(),
    filter: '',
    onReset: vi.fn(),
    onOpenSoundsPanel: vi.fn(),
    onOpenSection: vi.fn(),
    ...overrides,
  };
}

function renderSection(
  controller: FakeSyncController | null,
  overrides?: Partial<SettingsSectionProps>
) {
  const props = sectionProps(overrides);
  if (controller === null) {
    return render(<SyncSettingsSectionComponent {...props} />);
  }
  return render(
    <SyncControllerContext.Provider value={controller}>
      <SyncSettingsSectionComponent {...props} />
    </SyncControllerContext.Provider>
  );
}

const cloudSyncSwitch = () => screen.getByRole('checkbox', { name: 'Cloud Sync' });

// Signed out with Google on hand there is no switch: the sign-in is already on screen.
const toggleSyncOrSeeSignIn = async (user: ReturnType<typeof userEvent.setup>) => {
  const toggle = screen.queryByRole('checkbox', { name: 'Cloud Sync' });
  if (toggle === null) {
    expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeInTheDocument();
    return;
  }
  await user.click(toggle);
};
const toggleSyncOrSeeSignInNow = () => {
  const toggle = screen.queryByRole('checkbox', { name: 'Cloud Sync' });
  if (toggle === null) {
    expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeInTheDocument();
    return;
  }
  fireEvent.click(toggle);
};
const deviceNameField = async (user: ReturnType<typeof userEvent.setup>) => {
  const change = screen.queryByRole('button', { name: 'Change device name' });
  if (change !== null) {
    await user.click(change);
  }
  return screen.getByLabelText('Device name') as HTMLInputElement;
};

/** The enrol modal leads with pairing; its code input sits behind the secondary link. */
const openEnrollCodeInput = async (user: ReturnType<typeof userEvent.setup>) => {
  const dialog = await screen.findByRole('dialog');
  await user.click(within(dialog).getByRole('button', { name: PAIRING_CODE_LINK }));
};

const enterEnableStep = async (user: ReturnType<typeof userEvent.setup>, accountId: string) => {
  await toggleSyncOrSeeSignIn(user);
  await user.type(screen.getByLabelText('Account ID'), accountId);
};

/** The shared failed outcome; some tests below assert on DEVICE_FAILURE_MESSAGE, so the reason is fixed. */
const deviceFailure = (): SyncOutcome => ({
  kind: 'failed',
  reason: 'device',
  error: new Error('unreadable'),
});

/** Renders an active panel already showing a failure badge — the start state for the tests below. */
async function renderShowingFailureBadge(controller: FakeSyncController): Promise<void> {
  controller.scriptLastCycle(deviceFailure());
  renderSection(controller);
  act(() => controller.setStatus('active'));
  await screen.findByTestId('sync-failure-badge');
}

/**
 * A Sync now that times out, whose recovery re-read then cannot answer either — the path that
 * folds an unavailable read over whatever the panel already knew.
 */
async function syncNowTimesOutOnUnavailableRead(
  user: ReturnType<typeof userEvent.setup>,
  controller: FakeSyncController
): Promise<void> {
  controller.scriptLastCycleUnavailable();
  controller.deferNextSyncNow();
  await user.click(screen.getByRole('button', { name: 'Sync now' }));
  await act(async () => {
    controller.rejectSyncNow(new Error('Sync control message timed out'));
  });
}

describe('SyncSettingsSectionComponent', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    settingsMock.syncEnabled = false;
    settingsMock.updateSettings.mockImplementation(
      async (partial: Partial<{ syncEnabled: boolean }>) => {
        if (partial.syncEnabled !== undefined) {
          settingsMock.syncEnabled = partial.syncEnabled;
        }
        return true;
      }
    );
  });

  // afterEach (not beforeEach) so a DEV stub can't outlive its test even if it were the file's last.
  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('renders nothing when there is no controller in context', () => {
    const { container } = renderSection(null);
    expect(container.firstChild).toBeNull();
  });

  it('hides entirely when the filter does not match cloud sync search terms', () => {
    const controller = new FakeSyncController();
    renderSection(controller, { filter: 'timer duration' });
    expect(screen.queryByRole('checkbox', { name: 'Cloud Sync' })).not.toBeInTheDocument();
  });

  it('offers Google sign-in at once while signed out, with no switch to flip first', () => {
    renderSection(new FakeSyncController());

    expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: 'Cloud Sync' })).not.toBeInTheDocument();
  });

  it('keeps the Cloud Sync switch, unchecked, when Google sign-in is unavailable', () => {
    const controller = new FakeSyncController();
    controller.googleAvailable = false;
    renderSection(controller);

    expect(cloudSyncSwitch()).not.toBeChecked();
  });

  it('names this device under the sign-in, and signs in with the name the user typed', async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
      configurable: true,
    });
    const controller = new FakeSyncController();
    renderSection(controller);
    expect(screen.getByText(/Shown as “Mac” on your other devices/)).toBeInTheDocument();
    expect(screen.queryByLabelText('Device name')).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Change device name' }));
    await user.clear(screen.getByLabelText('Device name'));
    await user.type(screen.getByLabelText('Device name'), 'Work Mac');
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));

    await waitFor(() =>
      expect(controller.calls).toContainEqual({
        method: 'enableWithGoogle',
        args: ['Work Mac', undefined],
      })
    );
  });

  it('signs in with the device name it shows, without opening Change', async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
      configurable: true,
    });
    const controller = new FakeSyncController();
    renderSection(controller);

    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));

    await waitFor(() =>
      expect(controller.calls).toContainEqual({
        method: 'enableWithGoogle',
        args: ['Mac', undefined],
      })
    );
  });

  it('finds the sign-in by searching for it', () => {
    renderSection(new FakeSyncController(), { filter: 'sign in' });

    expect(screen.getByText('Sign in to Cuewise')).toBeInTheDocument();
  });

  it('keeps the switch row above the account controls when a search matches only sign-in words', () => {
    const controller = new FakeSyncController();
    controller.setStatus('active');
    renderSection(controller, { filter: 'sign in' });

    expect(cloudSyncSwitch()).toBeChecked();
  });

  it('shows the switch to a search for sign-in words when Google sign-in is unavailable', () => {
    const controller = new FakeSyncController();
    controller.googleAvailable = false;
    renderSection(controller, { filter: 'sign in' });

    expect(cloudSyncSwitch()).not.toBeChecked();
  });

  it('moves focus to the device name it opens', async () => {
    const user = userEvent.setup();
    renderSection(new FakeSyncController());

    await user.click(screen.getByRole('button', { name: 'Change device name' }));

    expect(screen.getByLabelText('Device name')).toHaveFocus();
  });

  it('shows account id and device name inputs for signing in', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    renderSection(controller);

    await toggleSyncOrSeeSignIn(user);

    expect(screen.getByLabelText('Account ID')).toBeInTheDocument();
    const deviceNameInput = await deviceNameField(user);
    expect(deviceNameInput.value.length).toBeGreaterThan(0);
  });

  it('shows the Sign in with Google button while signed out', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    renderSection(controller);

    await toggleSyncOrSeeSignIn(user);

    expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeInTheDocument();
  });

  it('hides the Sign in with Google button when the controller reports it unavailable', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.googleAvailable = false;
    renderSection(controller);

    await toggleSyncOrSeeSignIn(user);

    expect(screen.queryByRole('button', { name: 'Sign in with Google' })).not.toBeInTheDocument();
    expect(await deviceNameField(user)).toBeInTheDocument();
  });

  it('calls controller.enableWithGoogle with the device name when Sign in with Google is clicked', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    renderSection(controller);

    await toggleSyncOrSeeSignIn(user);
    const deviceNameInput = await deviceNameField(user);
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));

    await waitFor(() =>
      expect(controller.calls).toContainEqual({
        method: 'enableWithGoogle',
        args: [deviceNameInput.value, undefined],
      })
    );
  });

  it('opens RecoveryCodeModal with the returned code when Google sign-in succeeds with a recovery code', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnableWithGoogle({ ok: true, recoveryCode: CODE });
    renderSection(controller);

    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));

    expect(await screen.findByText('Save your recovery code')).toBeInTheDocument();
    for (const group of CODE.split('-')) {
      expect(screen.getByText(group)).toBeInTheDocument();
    }
  });

  it('shows a toast error when Google sign-in fails', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnableWithGoogle({ ok: false, reason: 'auth' });
    renderSection(controller);

    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledTimes(1));
  });

  it('offers Cancel while Google sign-in is pending, settling it as a quiet cancel', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.deferNextEnableWithGoogle();
    renderSection(controller);

    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    await user.click(await screen.findByRole('button', { name: 'Cancel sign-in' }));

    expect(await screen.findByRole('button', { name: 'Sign in with Google' })).toBeEnabled();
    expect(controller.calls).toContainEqual({ method: 'cancelEnableWithGoogle', args: [] });
    expect(toastError).not.toHaveBeenCalled();
  });

  it('hides Cancel on a host that cannot abort sign-in (extension popup is user-closable)', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController().withoutHostCancel();
    controller.deferNextEnableWithGoogle();
    renderSection(controller);

    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));

    // Sign-in is pending, but with no cancelEnableWithGoogle the UI must not offer a dead button.
    await waitFor(() =>
      expect(controller.calls.some((c) => c.method === 'enableWithGoogle')).toBe(true)
    );
    expect(screen.queryByRole('button', { name: 'Cancel sign-in' })).not.toBeInTheDocument();
  });

  it('treats a cancelled Google sign-in as a non-error: no toast, form stays open', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnableWithGoogle({ ok: false, reason: 'auth', detail: 'cancelled' });
    renderSection(controller);

    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));

    // The button settles back to idle for another attempt, with no error surfaced.
    expect(await screen.findByRole('button', { name: 'Sign in with Google' })).toBeEnabled();
    expect(toastError).not.toHaveBeenCalled();
  });

  it('shows a recovery code minted by an enable that a disconnect then abandoned', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnableWithGoogle({ ok: false, reason: 'cancelled', recoveryCode: CODE });
    renderSection(controller);

    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));

    expect(await screen.findByText('Save your recovery code')).toBeInTheDocument();
    // The modal renders the code in groups, so the rendered text carries no separators.
    expect(screen.getByTestId('recovery-code-display')).toHaveTextContent(CODE.replaceAll('-', ''));
    // A modal with no explanation is not a coherent screen; the sign-in behind it is ready again.
    expect(toastWarning).toHaveBeenCalledWith(expect.stringContaining('disconnected before setup'));
    expect(screen.getByRole('button', { name: 'Sign in with Google', hidden: true })).toBeEnabled();
    expect(toastError).not.toHaveBeenCalled();
  });

  it('closes the enroll prompt too, so its Enroll button cannot restart a dead sign-in', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnableWithGoogle({ ok: false, reason: 'needs-code' });
    controller.scriptEnrollWithCode({ ok: false, reason: 'cancelled', recoveryCode: CODE });
    renderSection(controller);

    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    await openEnrollCodeInput(user);
    await user.type(screen.getByLabelText(/recovery code/i), CODE);
    await user.click(screen.getByRole('button', { name: 'Enroll' }));

    expect(await screen.findByText('Save your recovery code')).toBeInTheDocument();
    expect(screen.queryByText(PAIRING_HEADING)).not.toBeInTheDocument();
  });

  it('explains the modal it just opened, with one warning', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnableWithGoogle({ ok: false, reason: 'cancelled', recoveryCode: CODE });
    renderSection(controller);

    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));

    await screen.findByText('Save your recovery code');
    expect(toastWarning).toHaveBeenCalledTimes(1);
  });

  it('carries the code in the message when Settings closed before it could be shown', async () => {
    // Nothing else holds it — the host slots are read-and-clear and Regenerate cannot mint a
    // replacement without a key, so a message that omits it destroys the account's only way back.
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.deferNextEnableWithGoogle();
    const { unmount } = renderSection(controller);

    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    unmount();
    await act(async () => {
      controller.resolveEnableWithGoogle({ ok: false, reason: 'cancelled', recoveryCode: CODE });
    });

    // Once: the closed-panel path used to warn from here AND from surfaceRecoveryCode.
    expect(toastWarning).toHaveBeenCalledTimes(1);
    // And it must not time out — it is the only surface the code gets.
    expect(toastWarning).toHaveBeenCalledWith(expect.stringContaining(CODE), {
      duration: Number.POSITIVE_INFINITY,
    });
  });

  it('returns to the sign-in when a disconnect abandons it, with nothing to show', async () => {
    const user = userEvent.setup();
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
    const controller = new FakeSyncController();
    controller.scriptEnableWithGoogle({ ok: false, reason: 'cancelled' });
    renderSection(controller);

    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));

    await waitFor(() => expect(screen.queryByText('Signing in…')).not.toBeInTheDocument());
    expect(controller.calls.some((call) => call.method === 'enableWithGoogle')).toBe(true);
    expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeEnabled();
    expect(screen.queryByText('Save your recovery code')).not.toBeInTheDocument();
    expect(toastError).not.toHaveBeenCalled();
    expect(toastWarning).not.toHaveBeenCalled();
    // Nothing was stranded, so this is the user's own action rather than a fault to report.
    expect(errorSpy).not.toHaveBeenCalled();
  });

  it('still toasts a real failure whose thrown message happens to read "cancelled"', async () => {
    // Hosts build `detail` from an Error message, so matching on the detail alone would let a
    // genuine failure pass as the user's own cancel: no toast, no error state, nothing.
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnableWithGoogle({ ok: false, reason: 'error', detail: 'cancelled' });
    renderSection(controller);

    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledTimes(1));
  });

  it('still toasts an auth failure that carries a non-cancel detail', async () => {
    // Pins the exact-match: loosening `detail === 'cancelled'` to a truthy check would
    // silently swallow real auth failures the moment a producer attaches a diagnostic detail.
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnableWithGoogle({ ok: false, reason: 'auth', detail: 'token-expired' });
    renderSection(controller);

    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledTimes(1));
  });

  it('ignores a stale details fetch that resolves after disable, never showing the old account', async () => {
    // A slow getDetails for account A must not clobber the display after a disable → re-enable.
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.deferNextDetails(); // fetch A hangs
    controller.scriptDetails({ accountEmail: 'b@example.com', accountId: 'b', lastSyncedAt: null });
    renderSection(controller);
    act(() => controller.setStatus('active'));

    // Disable, then re-enable → fetch B resolves with account B.
    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Disable' }));
    act(() => controller.setStatus('off'));
    act(() => controller.setStatus('active'));
    expect(await screen.findByText('Signed in as b@example.com')).toBeInTheDocument();

    // Now the stale account-A fetch finally resolves — it must be dropped, not painted. `await
    // act(async)` so the resolution's microtask actually runs before the assertions (a sync act()
    // would leave the handler unrun, passing even with the generation guard deleted).
    await act(async () => {
      controller.resolveDetails({
        accountEmail: 'a@example.com',
        accountId: 'a',
        lastSyncedAt: null,
      });
    });
    expect(screen.getByText('Signed in as b@example.com')).toBeInTheDocument();
    expect(screen.queryByText('Signed in as a@example.com')).not.toBeInTheDocument();
  });

  it('routes a recovery code that resolves after unmount to a warning toast, never dropping it', async () => {
    // Settings can close during the minutes-long macOS browser dance; the show-once code must
    // surface SOMEWHERE — as a global toast telling the user to regenerate one.
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.deferNextEnableWithGoogle();
    const { unmount } = renderSection(controller);

    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    unmount();
    act(() => controller.resolveEnableWithGoogle({ ok: true, recoveryCode: CODE }));

    await waitFor(() => expect(toastWarning).toHaveBeenCalledTimes(1));
    expect(toastError).not.toHaveBeenCalled();
  });

  it('treats a cancelled reconnect as a non-error: no toast, Reconnect stays available', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptReconnect({ ok: false, reason: 'auth', detail: 'cancelled' });
    renderSection(controller);
    act(() => controller.setStatus('needs_reauth'));

    await user.click(screen.getByRole('button', { name: 'Reconnect' }));

    expect(await screen.findByRole('button', { name: 'Reconnect' })).toBeEnabled();
    expect(toastError).not.toHaveBeenCalled();
  });

  it('keeps the enroll modal open with no error line when the re-auth is cancelled', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnableWithGoogle({ ok: false, reason: 'needs-code' });
    controller.scriptEnrollWithCode({ ok: false, reason: 'auth', detail: 'cancelled' });
    renderSection(controller);

    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    await openEnrollCodeInput(user);
    await user.type(screen.getByLabelText(/recovery code/i), CODE);
    await user.click(screen.getByRole('button', { name: 'Enroll' }));

    // Modal stays open for another attempt; a deliberate cancel shows no failure message.
    expect(await screen.findByRole('button', { name: 'Enroll' })).toBeEnabled();
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('turns Chrome sync off (migrating to local) after a successful enable', async () => {
    const user = userEvent.setup();
    settingsMock.syncEnabled = true;
    const controller = new FakeSyncController();
    controller.scriptEnable({ ok: true });
    renderSection(controller);

    await enterEnableStep(user, 'acct');
    await user.click(screen.getByRole('button', { name: 'Enable' }));

    await waitFor(() =>
      expect(settingsMock.updateSettings).toHaveBeenCalledWith({ syncEnabled: false })
    );
    expect(controller.calls.some((c) => c.method === 'enable')).toBe(true);
  });

  it('does not migrate when Chrome sync is already off', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnable({ ok: true });
    renderSection(controller);

    await enterEnableStep(user, 'acct');
    await user.click(screen.getByRole('button', { name: 'Enable' }));

    await waitFor(() => expect(controller.calls.some((c) => c.method === 'enable')).toBe(true));
    expect(settingsMock.updateSettings).not.toHaveBeenCalled();
  });

  it('leaves Chrome sync untouched when the enable attempt fails', async () => {
    const user = userEvent.setup();
    settingsMock.syncEnabled = true;
    const controller = new FakeSyncController();
    controller.scriptEnable({ ok: false, reason: 'error' });
    renderSection(controller);

    await enterEnableStep(user, 'acct');
    await user.click(screen.getByRole('button', { name: 'Enable' }));

    await waitFor(() => expect(controller.calls.some((c) => c.method === 'enable')).toBe(true));
    expect(settingsMock.updateSettings).not.toHaveBeenCalled();
  });

  it('warns when Chrome sync could not be turned off after a successful enable', async () => {
    const user = userEvent.setup();
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
    settingsMock.syncEnabled = true;
    settingsMock.updateSettings.mockResolvedValue(false);
    const controller = new FakeSyncController();
    controller.scriptEnable({ ok: true });
    renderSection(controller);

    await enterEnableStep(user, 'acct');
    await user.click(screen.getByRole('button', { name: 'Enable' }));

    await waitFor(() =>
      expect(toastWarning).toHaveBeenCalledWith(expect.stringContaining('Chrome sync'))
    );
    expect(errorSpy).toHaveBeenCalled();
  });

  it('shows a spinner and disables the button while Google sign-in is pending', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.deferNextEnableWithGoogle();
    renderSection(controller);

    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));

    const pendingButton = await screen.findByRole('button', { name: /signing in/i });
    expect(pendingButton).toBeDisabled();

    act(() => controller.resolveEnableWithGoogle({ ok: true }));

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /signing in/i })).not.toBeInTheDocument()
    );
  });

  it('hides the dev-only Account ID enable path in production builds', async () => {
    // Stub the flag rather than branching on it: Vitest always runs with DEV=true, so an
    // `if (import.meta.env.DEV)` here would only ever assert the dev case and the production
    // guard would be pinned by nothing — letting the account-id sign-in path ship.
    vi.stubEnv('DEV', false);
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    renderSection(controller);

    await toggleSyncOrSeeSignIn(user);

    expect(screen.queryByLabelText('Account ID')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeInTheDocument();
  });

  it('opens RecoveryCodeModal with the returned code when enable succeeds with a recovery code', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnable({ ok: true, recoveryCode: CODE });
    renderSection(controller);

    await enterEnableStep(user, 'acct-1');
    await user.click(screen.getByRole('button', { name: 'Enable' }));

    expect(await screen.findByText('Save your recovery code')).toBeInTheDocument();
    for (const group of CODE.split('-')) {
      expect(screen.getByText(group)).toBeInTheDocument();
    }
  });

  it('opens EnrollCodeModal when enable returns needs-code', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnable({ ok: false, reason: 'needs-code' });
    renderSection(controller);

    await enterEnableStep(user, 'acct-1');
    await user.click(screen.getByRole('button', { name: 'Enable' }));

    // Pairing-first: the modal opens on the approval screen, with the code behind its link.
    expect(await screen.findByRole('dialog')).toHaveTextContent(PAIRING_HEADING);
    expect(screen.queryByLabelText('Recovery code')).not.toBeInTheDocument();
  });

  it('shows a toast error when enable fails with a bad-code reason', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnable({ ok: false, reason: 'bad-code' });
    renderSection(controller);

    await enterEnableStep(user, 'acct-1');
    await user.click(screen.getByRole('button', { name: 'Enable' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('shows a toast error when enable fails with an auth reason', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnable({ ok: false, reason: 'auth' });
    renderSection(controller);

    await enterEnableStep(user, 'acct-1');
    await user.click(screen.getByRole('button', { name: 'Enable' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledTimes(1));
  });

  it('shows a toast error when enable fails with a generic error reason', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnable({ ok: false, reason: 'error', detail: 'network down' });
    renderSection(controller);

    await enterEnableStep(user, 'acct-1');
    await user.click(screen.getByRole('button', { name: 'Enable' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledTimes(1));
    expect(toastError.mock.calls[0]?.[0]).not.toContain('network down');
  });

  it('shows a Reconnect button when status is needs_reauth', () => {
    const controller = new FakeSyncController();
    renderSection(controller);

    act(() => controller.setStatus('needs_reauth'));

    expect(screen.getByRole('button', { name: 'Reconnect' })).toBeInTheDocument();
  });

  it('opens EnrollCodeModal when reconnect returns needs-code', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptReconnect({ ok: false, reason: 'needs-code' });
    renderSection(controller);
    act(() => controller.setStatus('needs_reauth'));

    await user.click(screen.getByRole('button', { name: 'Reconnect' }));

    expect(await screen.findByRole('dialog')).toHaveTextContent(PAIRING_HEADING);
  });

  it('routes the reconnect→needs-code enroll submit through reconnect(code), never enable', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptReconnect({ ok: false, reason: 'needs-code' });
    renderSection(controller);
    act(() => controller.setStatus('needs_reauth'));

    await user.click(screen.getByRole('button', { name: 'Reconnect' }));
    await openEnrollCodeInput(user);
    await user.type(screen.getByLabelText(/recovery code/i), CODE);
    await user.click(screen.getByRole('button', { name: 'Enroll' }));

    await waitFor(() =>
      expect(controller.calls).toContainEqual({
        method: 'reconnect',
        args: [expect.any(String), CODE],
      })
    );
    expect(controller.calls.some((call) => call.method === 'enable')).toBe(false);
  });

  it('routes the google→needs-code enroll submit through enrollWithCode (no second bounce), never enable', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnableWithGoogle({ ok: false, reason: 'needs-code' });
    controller.scriptEnrollWithCode({ ok: true });
    renderSection(controller);

    await toggleSyncOrSeeSignIn(user);
    const deviceName = (await deviceNameField(user)).value;
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    await openEnrollCodeInput(user);
    await user.type(screen.getByLabelText(/recovery code/i), CODE);
    await user.click(screen.getByRole('button', { name: 'Enroll' }));

    await waitFor(() =>
      expect(controller.calls).toContainEqual({
        method: 'enrollWithCode',
        args: [deviceName, CODE],
      })
    );
    // The needs-code enroll must NOT re-run the browser bounce, enable, or reconnect.
    expect(controller.calls.filter((call) => call.method === 'enableWithGoogle')).toHaveLength(1);
    expect(controller.calls.some((call) => call.method === 'enable')).toBe(false);
    expect(controller.calls.some((call) => call.method === 'reconnect')).toBe(false);
  });

  it('shows a code minted by an enroll submit that a disconnect then abandoned', async () => {
    // The enroll fallback can land on a different account, mint a fresh code, and be abandoned.
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnableWithGoogle({ ok: false, reason: 'needs-code' });
    controller.scriptEnrollWithCode({ ok: false, reason: 'cancelled', recoveryCode: CODE });
    renderSection(controller);

    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    await openEnrollCodeInput(user);
    await user.type(screen.getByLabelText(/recovery code/i), CODE);
    await user.click(screen.getByRole('button', { name: 'Enroll' }));

    expect(await screen.findByText('Save your recovery code')).toBeInTheDocument();
  });

  it('falls back to enableWithGoogle for enroll when the host lacks enrollWithCode (extension)', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController().withoutHostEnroll();
    controller.scriptEnableWithGoogle({ ok: false, reason: 'needs-code' });
    controller.scriptEnableWithGoogle({ ok: true });
    renderSection(controller);

    await toggleSyncOrSeeSignIn(user);
    const deviceName = (await deviceNameField(user)).value;
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    await openEnrollCodeInput(user);
    await user.type(screen.getByLabelText(/recovery code/i), CODE);
    await user.click(screen.getByRole('button', { name: 'Enroll' }));

    await waitFor(() =>
      expect(controller.calls).toContainEqual({
        method: 'enableWithGoogle',
        args: [deviceName, CODE],
      })
    );
    expect(controller.calls.some((call) => call.method === 'enrollWithCode')).toBe(false);
  });

  it('falls back to full re-auth when enrollWithCode reports the session is gone', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnableWithGoogle({ ok: false, reason: 'needs-code' });
    controller.scriptEnrollWithCode({ ok: false, reason: 'auth' }); // session died mid-enroll
    controller.scriptEnableWithGoogle({ ok: true }); // the re-auth succeeds
    renderSection(controller);

    await toggleSyncOrSeeSignIn(user);
    const deviceName = (await deviceNameField(user)).value;
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    await openEnrollCodeInput(user);
    await user.type(screen.getByLabelText(/recovery code/i), CODE);
    await user.click(screen.getByRole('button', { name: 'Enroll' }));

    // Resume was tried once, then the full re-auth carried the enroll through — no dead-end.
    await waitFor(() =>
      expect(controller.calls).toContainEqual({
        method: 'enableWithGoogle',
        args: [deviceName, CODE],
      })
    );
    expect(controller.calls.filter((c) => c.method === 'enrollWithCode')).toHaveLength(1);
    expect(toastError).not.toHaveBeenCalled();
  });

  it('shows the confirm dialog with the recovery-code warning when the on-state switch is toggled off', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    renderSection(controller);
    act(() => controller.setStatus('active'));

    await toggleSyncOrSeeSignIn(user);

    expect(screen.getByText(DISABLE_MESSAGE)).toBeInTheDocument();
  });

  it('confirming disable calls controller.disable()', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    renderSection(controller);
    act(() => controller.setStatus('active'));

    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Disable' }));

    await waitFor(() => expect(controller.calls).toContainEqual({ method: 'disable', args: [] }));
  });

  it('shows the unsaved-code banner after RecoveryCodeModal is cancelled unsaved, and steers the disable copy to regenerate first', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnable({ ok: true, recoveryCode: CODE });
    renderSection(controller);

    await enterEnableStep(user, 'acct-1');
    await user.click(screen.getByRole('button', { name: 'Enable' }));
    await screen.findByText('Save your recovery code');
    await user.click(screen.getByLabelText('Close modal'));

    expect(screen.getByTestId('unsaved-code-banner')).toBeInTheDocument();

    act(() => controller.setStatus('active'));
    await toggleSyncOrSeeSignIn(user);

    expect(screen.queryByText(DISABLE_MESSAGE)).not.toBeInTheDocument();
    expect(screen.getByText(/regenerate and save one first/i)).toBeInTheDocument();
  });

  it('names the new account in the recovery code download', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnable({ ok: true, recoveryCode: CODE });
    controller.scriptDetails({
      accountEmail: 'ada@example.com',
      accountId: 'a',
      lastSyncedAt: null,
    });
    renderSection(controller);
    const download = captureDownload();

    await enterEnableStep(user, 'acct-1');
    await user.click(screen.getByRole('button', { name: 'Enable' }));
    await screen.findByText('Save your recovery code');
    await user.click(screen.getByRole('button', { name: /download/i }));

    expect(download.names).toEqual(['cuewise-recovery-code-ada.txt']);
  });

  it('clears the unsaved-code banner once RecoveryCodeModal is saved', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnable({ ok: true, recoveryCode: CODE });
    renderSection(controller);

    await enterEnableStep(user, 'acct-1');
    await user.click(screen.getByRole('button', { name: 'Enable' }));
    await screen.findByText('Save your recovery code');
    await user.type(screen.getByLabelText(/group 3/i), '3K3QQ');
    await user.click(screen.getByRole('button', { name: 'Done' }));

    expect(screen.queryByTestId('unsaved-code-banner')).not.toBeInTheDocument();
  });

  it('names an account with no recovery envelope, pointing at the one repair', async () => {
    const controller = new FakeSyncController();
    controller.scriptDetails({
      accountEmail: 'kes@example.com',
      accountId: 'acct-1',
      lastSyncedAt: null,
      recoveryEnvelope: 'missing',
    });
    renderSection(controller);
    act(() => controller.setStatus('active'));

    expect(await screen.findByTestId('no-recovery-code-banner')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Regenerate recovery code/i })).toBeInTheDocument();
  });

  it('asks every details lookup to refresh the envelope, since it renders the finding', async () => {
    // ENG-98: the check runs where it is consumed, and this panel is the only consumer. A lookup
    // that forgot the flag would report a recorded answer forever and the banner would go stale.
    const controller = new FakeSyncController();
    controller.scriptDetails({
      accountEmail: 'kes@example.com',
      accountId: 'acct-1',
      lastSyncedAt: null,
      recoveryEnvelope: 'missing',
    });
    renderSection(controller);
    act(() => controller.setStatus('active'));

    await screen.findByTestId('no-recovery-code-banner');
    const lookups = controller.calls.filter((call) => call.method === 'getDetails');
    expect(lookups).not.toHaveLength(0);
    for (const lookup of lookups) {
      expect(lookup.args).toEqual([{ refreshRecoveryEnvelope: true }]);
    }
  });

  it('re-reads the envelope after Regenerate, so the banner it repairs comes down', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    const account = { accountEmail: 'kes@example.com', accountId: 'acct-1', lastSyncedAt: null };
    controller.scriptDetails({ ...account, recoveryEnvelope: 'missing' });
    controller.scriptDetails({ ...account, recoveryEnvelope: 'present' });
    renderSection(controller);
    act(() => controller.setStatus('active'));
    await screen.findByTestId('no-recovery-code-banner');

    await user.click(screen.getByRole('button', { name: 'Regenerate recovery code' }));

    await waitFor(() =>
      expect(screen.queryByTestId('no-recovery-code-banner')).not.toBeInTheDocument()
    );
  });

  // Only 'missing' is a finding. An older service worker omits the field entirely, which has to
  // read the same as 'unknown' — painting either tells a healthy account its data is unrecoverable.
  it.each<[string, Partial<SyncDetails>]>([
    ['not yet answered', { recoveryEnvelope: 'unknown' }],
    ['answered present', { recoveryEnvelope: 'present' }],
    ['absent, from a service worker that predates the field', {}],
  ])('stays quiet when the envelope is %s', async (_name, envelope) => {
    const controller = new FakeSyncController();
    controller.scriptDetails({
      accountEmail: 'kes@example.com',
      accountId: 'acct-1',
      lastSyncedAt: null,
      ...envelope,
    });
    renderSection(controller);
    act(() => controller.setStatus('active'));

    await screen.findByText(/kes@example.com/);
    expect(screen.queryByTestId('no-recovery-code-banner')).not.toBeInTheDocument();
  });

  it('tracks the pill text through status changes', () => {
    const controller = new FakeSyncController();
    renderSection(controller);

    act(() => controller.setStatus('connecting'));
    expect(screen.getByTestId('sync-status-pill')).toHaveTextContent('Connecting…');

    act(() => controller.setStatus('syncing'));
    expect(screen.getByTestId('sync-status-pill')).toHaveTextContent('Syncing…');

    act(() => controller.setStatus('active'));
    expect(screen.getByTestId('sync-status-pill')).toHaveTextContent('Active');
  });

  it('shows the account email and last-synced time once the section is active', async () => {
    const controller = new FakeSyncController();
    controller.scriptDetails({
      accountEmail: 'kes@example.com',
      accountId: 'user-1',
      lastSyncedAt: Date.now() - 2 * 60_000,
    });
    renderSection(controller);
    act(() => controller.setStatus('active'));

    expect(await screen.findByTestId('sync-account-label')).toHaveTextContent(
      'Signed in as kes@example.com'
    );
    expect(screen.getByTestId('sync-device-label')).toHaveTextContent(/Last synced 2 min ago/);
  });

  it('falls back to a short account id when no email is verified', async () => {
    const controller = new FakeSyncController();
    controller.scriptDetails({
      accountEmail: null,
      accountId: '1b0dc90d-f95f-4ba8',
      lastSyncedAt: null,
    });
    renderSection(controller);
    act(() => controller.setStatus('active'));

    expect(await screen.findByTestId('sync-account-label')).toHaveTextContent('Account: 1b0dc90d…');
    expect(screen.getByTestId('sync-device-label')).not.toHaveTextContent('Last synced');
  });

  it('holds the account line open with a skeleton while the details fetch is in flight', async () => {
    const controller = new FakeSyncController();
    controller.deferNextDetails();
    renderSection(controller);
    act(() => controller.setStatus('active'));

    expect(await screen.findByTestId('sync-account-skeleton')).toBeInTheDocument();
    expect(screen.queryByTestId('sync-account-label')).not.toBeInTheDocument();

    act(() =>
      controller.resolveDetails({
        accountEmail: 'kes@example.com',
        accountId: 'user-1',
        lastSyncedAt: null,
      })
    );

    expect(await screen.findByTestId('sync-account-label')).toBeInTheDocument();
    expect(screen.queryByTestId('sync-account-skeleton')).not.toBeInTheDocument();
  });

  it('retires the skeleton when the details fetch comes back unavailable', async () => {
    // A skeleton that outlives its fetch is a lie: it would pulse for the rest of the mount.
    const controller = new FakeSyncController();
    controller.deferNextDetails();
    renderSection(controller);
    act(() => controller.setStatus('active'));
    await screen.findByTestId('sync-account-skeleton');

    act(() => controller.resolveDetails(null));

    await waitFor(() =>
      expect(screen.queryByTestId('sync-account-skeleton')).not.toBeInTheDocument()
    );
  });

  it('fetches details once per mount, not on every active/syncing flip', async () => {
    // A "Sync now" click flips active → syncing → active on hosts that report 'syncing' (macOS
    // only — the engine has no such status; mapSyncStatusToUi never emits it). Without the
    // latch that flip re-fires the effect and duplicates the getDetails handleSyncNow already
    // issues. (An unavailable result deliberately re-arms it — see below.)
    const controller = new FakeSyncController();
    controller.scriptDetails({
      accountEmail: 'kes@example.com',
      accountId: 'user-1',
      lastSyncedAt: null,
    });
    renderSection(controller);
    act(() => controller.setStatus('active'));
    await screen.findByText('Signed in as kes@example.com');

    act(() => controller.setStatus('syncing'));
    act(() => controller.setStatus('active'));

    expect(controller.calls.filter((c) => c.method === 'getDetails')).toHaveLength(1);
  });

  it('re-fetches details on the next status change after an unavailable result', async () => {
    // A transient null must not latch the account line off for the whole mount — the next status
    // transition has to retry, so a fetch that queued behind a long initial sync eventually paints.
    const controller = new FakeSyncController();
    controller.scriptDetails(null);
    controller.scriptDetails({
      accountEmail: 'kes@example.com',
      accountId: 'user-1',
      lastSyncedAt: null,
    });
    renderSection(controller);

    act(() => controller.setStatus('active'));
    await waitFor(() =>
      expect(controller.calls.filter((c) => c.method === 'getDetails')).toHaveLength(1)
    );
    expect(screen.queryByTestId('sync-account-label')).not.toBeInTheDocument();

    act(() => controller.setStatus('syncing'));
    expect(await screen.findByText('Signed in as kes@example.com')).toBeInTheDocument();
  });

  it('drops the shown identity on disable so a re-enable fetches fresh details', async () => {
    // Same mount, different account: the section must never keep showing the previous owner.
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptDetails({ accountEmail: 'a@example.com', accountId: 'a', lastSyncedAt: null });
    renderSection(controller);
    act(() => controller.setStatus('active'));
    await screen.findByText('Signed in as a@example.com');

    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Disable' }));
    act(() => controller.setStatus('off'));

    // Re-enable with account B's fetch still in flight. The assertion has to land here, not at
    // 'off': the whole subgroup is unrendered at 'off' (STATUS_PILL_LABEL has no entry), so the
    // label's absence there holds even if the old details were kept.
    controller.deferNextDetails();
    act(() => controller.setStatus('active'));
    expect(screen.getByTestId('sync-status-pill')).toBeInTheDocument();
    expect(screen.queryByText('Signed in as a@example.com')).not.toBeInTheDocument();

    await act(async () => {
      controller.resolveDetails({
        accountEmail: 'b@example.com',
        accountId: 'b',
        lastSyncedAt: null,
      });
    });
    expect(screen.getByText('Signed in as b@example.com')).toBeInTheDocument();
  });

  it('refreshes the last-synced time after Sync now', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    const details = { accountEmail: 'kes@example.com', accountId: 'user-1' };
    controller.scriptDetails({ ...details, lastSyncedAt: Date.now() - 3 * 60 * 60_000 });
    controller.scriptDetails({ ...details, lastSyncedAt: Date.now() });
    renderSection(controller);
    act(() => controller.setStatus('active'));
    await screen.findByTestId('sync-account-label');

    await user.click(screen.getByRole('button', { name: 'Sync now' }));

    await waitFor(() =>
      expect(screen.getByTestId('sync-device-label')).toHaveTextContent(/Last synced just now/)
    );
  });

  it('keeps the Sync now refresh when a slow mount fetch resolves afterward', async () => {
    // The mount details fetch is still in flight when Sync now fires its own refresh; the newer
    // refresh must win, and the late mount fetch must be dropped rather than painting stale data.
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.deferNextDetails(); // the mount fetch hangs
    controller.scriptDetails({
      accountEmail: 'fresh@example.com',
      accountId: 'user-1',
      lastSyncedAt: Date.now(),
    });
    renderSection(controller);
    act(() => controller.setStatus('active'));

    await user.click(screen.getByRole('button', { name: 'Sync now' }));
    expect(await screen.findByText('Signed in as fresh@example.com')).toBeInTheDocument();

    // The stale mount fetch finally resolves — the generation guard must drop it. `await act(async)`
    // is required: a sync act() only queues the .then microtask, so the guard would never run and
    // this test would pass even with the guard deleted.
    await act(async () => {
      controller.resolveDetails({
        accountEmail: 'stale@example.com',
        accountId: 'user-1',
        lastSyncedAt: null,
      });
    });
    expect(screen.getByText('Signed in as fresh@example.com')).toBeInTheDocument();
    expect(screen.queryByText('Signed in as stale@example.com')).not.toBeInTheDocument();
  });

  it('re-arms the details latch when getDetails rejects, so a later transition retries', async () => {
    // getDetails is contracted never to reject; a host that breaks the contract must not latch the
    // account line off for the rest of the mount.
    const warnSpy = vi.spyOn(logger, 'warn').mockImplementation(() => {});
    const controller = new FakeSyncController();
    controller.failNext('getDetails');
    controller.scriptDetails({
      accountEmail: 'kes@example.com',
      accountId: 'user-1',
      lastSyncedAt: null,
    });
    renderSection(controller);

    act(() => controller.setStatus('active'));
    await waitFor(() => expect(warnSpy).toHaveBeenCalled());
    expect(screen.queryByTestId('sync-account-label')).not.toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByTestId('sync-account-skeleton')).not.toBeInTheDocument()
    );

    act(() => controller.setStatus('syncing'));
    expect(await screen.findByText('Signed in as kes@example.com')).toBeInTheDocument();
    warnSpy.mockRestore();
  });

  it('keeps the last known details when the Sync now refresh returns null', async () => {
    // A stale line beats a vanishing one — a transient refresh miss must not blank the account.
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptDetails({
      accountEmail: 'kes@example.com',
      accountId: 'user-1',
      lastSyncedAt: null,
    });
    controller.scriptDetails(null); // the Sync now refresh misses
    renderSection(controller);
    act(() => controller.setStatus('active'));
    await screen.findByText('Signed in as kes@example.com');

    await user.click(screen.getByRole('button', { name: 'Sync now' }));

    await waitFor(() =>
      expect(controller.calls.filter((c) => c.method === 'getDetails')).toHaveLength(2)
    );
    expect(screen.getByText('Signed in as kes@example.com')).toBeInTheDocument();
  });

  it('drops a Sync now refresh that lands after a disable, never repainting the old account', async () => {
    // handleDisable clears the shown identity; a refresh already in flight must not undo that in
    // the window before the controller's status flips (status stays 'active' here, so the pill —
    // and therefore the account line — would render if the stale refresh repainted).
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptDetails({ accountEmail: 'a@example.com', accountId: 'a', lastSyncedAt: null });
    renderSection(controller);
    act(() => controller.setStatus('active'));
    await screen.findByText('Signed in as a@example.com');

    controller.deferNextDetails(); // the Sync now refresh hangs
    await user.click(screen.getByRole('button', { name: 'Sync now' }));
    await waitFor(() =>
      expect(controller.calls.filter((c) => c.method === 'getDetails')).toHaveLength(2)
    );

    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Disable' }));
    expect(screen.queryByTestId('sync-account-label')).not.toBeInTheDocument();

    await act(async () => {
      controller.resolveDetails({
        accountEmail: 'a@example.com',
        accountId: 'a',
        lastSyncedAt: null,
      });
    });
    expect(screen.queryByText('Signed in as a@example.com')).not.toBeInTheDocument();
  });

  it('calls controller.syncNow() when Sync now is clicked', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    renderSection(controller);
    act(() => controller.setStatus('active'));

    await user.click(screen.getByRole('button', { name: 'Sync now' }));

    await waitFor(() => expect(controller.calls).toContainEqual({ method: 'syncNow', args: [] }));
  });

  it('shows a success toast when Sync now resolves', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    renderSection(controller);
    act(() => controller.setStatus('active'));

    await user.click(screen.getByRole('button', { name: 'Sync now' }));

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Synced'));
  });

  it('keeps the account controls while a failed cycle is showing', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptDetails({
      accountEmail: 'kes@example.com',
      accountId: 'user-1',
      lastSyncedAt: null,
    });
    controller.scriptSyncNow(deviceFailure());
    renderSection(controller);
    act(() => controller.setStatus('active'));
    await screen.findByTestId('sync-account-label');

    await user.click(screen.getByRole('button', { name: 'Sync now' }));

    expect(await screen.findByTestId('sync-failure-badge')).toBeInTheDocument();
    // A wedged cycle must not borrow the 'error' status: that one is for a failed enrolment and
    // hides the very controls — account line, Sync now, Regenerate — that recover from this.
    expect(screen.getByTestId('sync-status-pill')).toHaveTextContent('Active');
    expect(screen.getByTestId('sync-account-label')).toHaveTextContent('Signed in as kes@example');
    expect(screen.getByRole('button', { name: 'Sync now' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Regenerate recovery code/ })).toBeInTheDocument();
  });

  it('falls back to the incomplete-sync copy for a failure reason this build has no copy for', async () => {
    // Version skew: an updated service worker can report a reason an already-open page predates.
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptSyncNow({
      kind: 'failed',
      reason: 'quota' as SyncFailureReason,
      error: new Error('unknown to this bundle'),
    });
    renderSection(controller);
    act(() => controller.setStatus('active'));

    await user.click(screen.getByRole('button', { name: 'Sync now' }));

    expect(await screen.findByTestId('sync-failure-badge')).toHaveTextContent(INCOMPLETE_MESSAGE);
    expect(toastError).toHaveBeenCalledWith(INCOMPLETE_MESSAGE);
  });

  it('logs an unrecognised failure reason once, where the outcome arrives', async () => {
    // The fallback copy is identical to a genuine no-key/resynced outcome's, so without this log
    // a skewed peer is indistinguishable from a normal incomplete cycle.
    const user = userEvent.setup();
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
    const controller = new FakeSyncController();
    controller.scriptSyncNow({
      kind: 'failed',
      reason: 'quota' as SyncFailureReason,
      error: new Error('unknown to this bundle'),
    });
    renderSection(controller);
    act(() => controller.setStatus('active'));

    await user.click(screen.getByRole('button', { name: 'Sync now' }));
    await screen.findByTestId('sync-failure-badge');

    expect(errorSpy).toHaveBeenCalledWith(
      'Cloud sync reported an unrecognised failure reason: quota'
    );
    // Logging from failureMessage instead would repeat on every paint; a repaint proves it does not.
    errorSpy.mockClear();
    act(() => controller.setStatus('syncing'));
    expect(errorSpy).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it('leaves the badge and the toasts alone when a disable retires the cycle', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptSyncNow(deviceFailure());
    controller.scriptSyncNow({ kind: 'cancelled' });
    renderSection(controller);
    act(() => controller.setStatus('active'));
    await user.click(screen.getByRole('button', { name: 'Sync now' }));
    await screen.findByTestId('sync-failure-badge');
    toastError.mockClear();
    const detailsBefore = controller.calls.filter((call) => call.method === 'getDetails').length;

    await user.click(screen.getByRole('button', { name: 'Sync now' }));

    await waitFor(() =>
      expect(controller.calls.filter((call) => call.method === 'syncNow')).toHaveLength(2)
    );
    expect(screen.getByTestId('sync-failure-badge')).toBeInTheDocument();
    // No account left to fetch details for, so the trailing refresh must not run either.
    expect(controller.calls.filter((call) => call.method === 'getDetails')).toHaveLength(
      detailsBefore
    );
    expect(toastError).not.toHaveBeenCalled();
    expect(toastWarning).not.toHaveBeenCalled();
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it('still shows the failure when Settings is reopened after a wake that found no key', async () => {
    // A cold worker can wake before the key loads. The engine records no cycle for that, so the
    // next mount's read must not answer with it — this pins the fake to the engine it stands for.
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptSyncNow(deviceFailure());
    controller.scriptSyncNow({ kind: 'no-key' });
    const { unmount } = renderSection(controller);
    act(() => controller.setStatus('active'));
    await user.click(screen.getByRole('button', { name: 'Sync now' }));
    await screen.findByTestId('sync-failure-badge');
    await user.click(screen.getByRole('button', { name: 'Sync now' }));

    unmount();
    renderSection(controller);

    expect(await screen.findByTestId('sync-failure-badge')).toBeInTheDocument();
  });

  it('does not report success for a cycle that did nothing', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptSyncNow({ kind: 'resynced' });
    renderSection(controller);
    act(() => controller.setStatus('active'));

    await user.click(screen.getByRole('button', { name: 'Sync now' }));

    await waitFor(() => expect(toastWarning).toHaveBeenCalledTimes(1));
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it('toasts the reason, not Synced, when the cycle fails', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptSyncNow({ kind: 'failed', reason: 'server', error: new Error('503') });
    renderSection(controller);
    act(() => controller.setStatus('active'));

    await user.click(screen.getByRole('button', { name: 'Sync now' }));

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(
        'Cloud Sync is having trouble. This device will keep retrying.'
      )
    );
    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it('shows a failed background cycle on mount, with no click', async () => {
    // A failing pull wake never involves the panel; reading the last cycle on mount is the only
    // way it is already on screen when the user opens Settings to find out what is wrong.
    const controller = new FakeSyncController();
    controller.scriptLastCycle({ kind: 'failed', reason: 'network', error: new Error('offline') });
    renderSection(controller);
    act(() => controller.setStatus('active'));

    expect(
      await screen.findByText(
        "Can't reach Cloud Sync. Your data is safe on this device and will sync when you're back online."
      )
    ).toBeInTheDocument();
    expect(controller.calls.some((c) => c.method === 'syncNow')).toBe(false);
  });

  it('shows a failed initial sync after an enable, with no further click', async () => {
    // Enabling while offline lands at active with a failed cycle behind it; the mount read already
    // ran, and the enable path fires no status the panel re-reads on, so only this re-read finds it.
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    renderSection(controller);
    controller.scriptLastCycle({ kind: 'failed', reason: 'network', error: new Error('offline') });

    await enterEnableStep(user, 'acct-1');
    await user.click(screen.getByRole('button', { name: 'Enable' }));
    act(() => controller.setStatus('active'));

    expect(await screen.findByTestId('sync-failure-badge')).toBeInTheDocument();
    expect(controller.calls.some((c) => c.method === 'syncNow')).toBe(false);
  });

  it('says it could not check the last sync when the read comes back unreadable', async () => {
    // On a fresh mount there is no badge to protect, so this used to look exactly like health.
    const controller = new FakeSyncController();
    controller.scriptLastCycleUnavailable();
    renderSection(controller);

    act(() => controller.setStatus('active'));

    expect(await screen.findByTestId('sync-cycle-unknown')).toBeInTheDocument();
    expect(screen.queryByTestId('sync-failure-badge')).not.toBeInTheDocument();
  });

  it('still reports a Sync now result on a host that emits status from inside the call', async () => {
    // macOS emits 'syncing' synchronously inside syncNow, which re-runs the read effect.
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.emitsSyncingDuringSyncNow = true;
    // An unavailable read re-arms the effect, which is what lets the emission bump the counter.
    controller.scriptLastCycleUnavailable();
    renderSection(controller);
    act(() => controller.setStatus('active'));
    await screen.findByTestId('sync-cycle-unknown');

    // Deferred so the emission's effect flushes while the cycle is still in flight, as a real
    // network cycle does — resolving inside one act would hide the race.
    controller.deferNextSyncNow();
    await user.click(screen.getByRole('button', { name: 'Sync now' }));
    await act(async () => {
      controller.resolveSyncNow({ kind: 'synced' });
    });

    expect(toastSuccess).toHaveBeenCalledWith('Synced');
  });

  it('drops the unknown line once a read can answer again', async () => {
    // Otherwise the line latches and a recovered device keeps saying it could not be checked.
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptLastCycleUnavailable();
    controller.scriptSyncNow({ kind: 'synced' });
    renderSection(controller);
    act(() => controller.setStatus('active'));
    await screen.findByTestId('sync-cycle-unknown');

    controller.scriptLastCycle(null);
    await user.click(screen.getByRole('button', { name: 'Sync now' }));

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Synced'));
    expect(screen.queryByTestId('sync-cycle-unknown')).not.toBeInTheDocument();
  });

  it('drops the unknown line when a retried read answers, not only when a click does', async () => {
    // handleSyncNow paints directly, so without this only the click's clear is covered.
    const controller = new FakeSyncController();
    controller.scriptLastCycleUnavailable();
    renderSection(controller);
    // An unavailable read re-arms the once-per-mount fetch, so each transition retries.
    act(() => controller.setStatus('active'));
    await screen.findByTestId('sync-cycle-unknown');

    controller.scriptLastCycle(null);
    act(() => controller.setStatus('syncing'));
    act(() => controller.setStatus('active'));

    await waitFor(() => expect(screen.queryByTestId('sync-cycle-unknown')).not.toBeInTheDocument());
  });

  it('stays quiet about an unreadable read while sync is still connecting', async () => {
    // Mid-enrolment nothing has synced yet, so the line reads as an enrolment problem.
    const controller = new FakeSyncController();
    controller.scriptLastCycleUnavailable();
    renderSection(controller);

    act(() => controller.setStatus('connecting'));

    expect(await screen.findByTestId('sync-status-pill')).toHaveTextContent('Connecting…');
    expect(screen.queryByTestId('sync-cycle-unknown')).not.toBeInTheDocument();
  });

  it('keeps a failure badge rather than downgrading it to the unknown line', async () => {
    // The badge is the stronger claim; an unreadable read says nothing about it.
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptLastCycle(deviceFailure());
    renderSection(controller);
    act(() => controller.setStatus('active'));
    await screen.findByTestId('sync-failure-badge');

    // A rejected Sync now routes through refreshLastCycle — the path that reads a second time.
    await syncNowTimesOutOnUnavailableRead(user, controller);

    expect(screen.getByTestId('sync-failure-badge')).toBeInTheDocument();
    expect(screen.queryByTestId('sync-cycle-unknown')).not.toBeInTheDocument();
  });

  // Two unreadable reads in a row: the second folds over an `unknown`, not over the outcome, so
  // the carried-forward failure has to survive the hop or the badge silently downgrades.
  it('keeps the failure badge across a second unavailable read', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    await renderShowingFailureBadge(controller);

    await syncNowTimesOutOnUnavailableRead(user, controller);
    await syncNowTimesOutOnUnavailableRead(user, controller);

    expect(screen.getByTestId('sync-failure-badge')).toBeInTheDocument();
    expect(screen.queryByTestId('sync-cycle-unknown')).not.toBeInTheDocument();
  });

  it('drops the shown account when a reconnect cannot re-read which account it landed on', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptDetails({ accountEmail: 'a@example.com', accountId: 'a', lastSyncedAt: null });
    renderSection(controller);
    act(() => controller.setStatus('active'));
    await screen.findByText('Signed in as a@example.com');
    act(() => controller.setStatus('needs_reauth'));

    controller.scriptDetails(null);
    controller.scriptReconnect({ ok: true });
    await user.click(screen.getByRole('button', { name: 'Reconnect' }));
    act(() => controller.setStatus('active'));

    await waitFor(() =>
      expect(screen.queryByText('Signed in as a@example.com')).not.toBeInTheDocument()
    );
  });

  // The carry-forward guarantee holds within one account. A reconnect can land on a different one,
  // so a re-read that cannot answer must not hand the new account the old one's failure.
  it('does not carry a failure across a reconnect onto another account', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    await renderShowingFailureBadge(controller);
    act(() => controller.setStatus('needs_reauth'));

    controller.scriptLastCycleUnavailable();
    controller.scriptReconnect({ ok: true });
    await user.click(screen.getByRole('button', { name: 'Reconnect' }));
    act(() => controller.setStatus('active'));

    await waitFor(() => expect(screen.queryByTestId('sync-failure-badge')).not.toBeInTheDocument());
  });

  // The failure has to be carried first, or this passes against an implementation that never
  // carries one.
  it('drops a carried-forward failure once a cycle succeeds', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    await renderShowingFailureBadge(controller);
    await syncNowTimesOutOnUnavailableRead(user, controller);
    expect(screen.getByTestId('sync-failure-badge')).toBeInTheDocument();

    controller.scriptSyncNow({ kind: 'synced' });
    await user.click(screen.getByRole('button', { name: 'Sync now' }));

    await waitFor(() => expect(screen.queryByTestId('sync-failure-badge')).not.toBeInTheDocument());
  });

  it('offers pairing and the recovery code, not a re-auth, when this device has no key', async () => {
    const controller = new FakeSyncController();
    renderSection(controller);

    act(() => controller.setStatus('needs_enroll'));

    expect(await screen.findByTestId('sync-reconnect-prompt')).toHaveTextContent(
      /can't read its encryption key/i
    );
    expect(screen.getByRole('button', { name: PAIRING_CODE_LINK })).toBeInTheDocument();
    // A re-auth cannot restore a key, so this status must never offer one.
    expect(screen.queryByRole('button', { name: 'Reconnect' })).not.toBeInTheDocument();
    // Both would fail without a key, so offering either offers a broken button.
    expect(screen.queryByRole('button', { name: 'Sync now' })).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Regenerate recovery code' })
    ).not.toBeInTheDocument();
  });

  describe('start over (ENG-99)', () => {
    const CONFIRM_DELETE = 'Delete and start over';

    async function confirmStartOverFromNoKeyPanel(
      user: ReturnType<typeof userEvent.setup>,
      controller: FakeSyncController
    ): Promise<void> {
      renderSection(controller);
      act(() => controller.setStatus('needs_enroll'));
      await user.click(await screen.findByRole('button', { name: START_OVER_LABEL }));
      await user.click(screen.getByRole('button', { name: CONFIRM_DELETE }));
    }

    it('deletes the account from the no-key panel and says how to start again', async () => {
      const user = userEvent.setup();
      const controller = new FakeSyncController();

      await confirmStartOverFromNoKeyPanel(user, controller);

      await waitFor(() =>
        expect(toastSuccess).toHaveBeenCalledWith(
          'Sync account deleted. Sign in again to start over.'
        )
      );
      expect(controller.calls).toContainEqual({ method: 'deleteAccount', args: [] });
    });

    it('says to sign in again when the session was already gone', async () => {
      const user = userEvent.setup();
      const controller = new FakeSyncController();
      controller.deleteAccountResult = { ok: false, reason: 'auth' };

      await confirmStartOverFromNoKeyPanel(user, controller);

      await waitFor(() =>
        expect(toastError).toHaveBeenCalledWith(
          "Your session ended, so the delete couldn't be confirmed. Sign in again: if the old account is still there, you can delete it then."
        )
      );
    });

    it('says the delete failed when the host could not delete the account', async () => {
      const user = userEvent.setup();
      const controller = new FakeSyncController();
      controller.deleteAccountResult = { ok: false, reason: 'error' };

      await confirmStartOverFromNoKeyPanel(user, controller);

      await waitFor(() =>
        expect(toastError).toHaveBeenCalledWith(
          "Couldn't confirm the delete — try again. If it already went through, trying again finishes it here."
        )
      );
      expect(toastSuccess).not.toHaveBeenCalled();
    });

    it.each([
      ['deleted', { ok: true } as const, toastSuccess],
      ['unconfirmed', { ok: false, reason: 'auth' } as const, toastError],
    ])(
      'forgets the account once the delete is %s, so starting over never shows it',
      async (_label, result, toast) => {
        const user = userEvent.setup();
        const controller = new FakeSyncController();
        controller.deleteAccountResult = result;
        controller.scriptDetails({
          accountEmail: 'a@example.com',
          accountId: 'a',
          lastSyncedAt: null,
        });
        renderSection(controller);
        act(() => controller.setStatus('active'));
        await screen.findByText('Signed in as a@example.com');
        act(() => controller.setStatus('needs_enroll'));
        await user.click(await screen.findByRole('button', { name: START_OVER_LABEL }));
        await user.click(screen.getByRole('button', { name: CONFIRM_DELETE }));
        await waitFor(() => expect(toast).toHaveBeenCalled());

        controller.deferNextDetails();
        act(() => controller.setStatus('active'));

        expect(screen.queryByText('Signed in as a@example.com')).not.toBeInTheDocument();
      }
    );

    it('keeps the account when the delete failed, since the device is still enrolled', async () => {
      const user = userEvent.setup();
      const controller = new FakeSyncController();
      controller.deleteAccountResult = { ok: false, reason: 'error' };
      controller.scriptDetails({
        accountEmail: 'a@example.com',
        accountId: 'a',
        lastSyncedAt: null,
      });
      renderSection(controller);
      act(() => controller.setStatus('active'));
      await screen.findByText('Signed in as a@example.com');
      act(() => controller.setStatus('needs_enroll'));
      await user.click(await screen.findByRole('button', { name: START_OVER_LABEL }));
      await user.click(screen.getByRole('button', { name: CONFIRM_DELETE }));
      await waitFor(() => expect(toastError).toHaveBeenCalled());

      controller.deferNextDetails();
      act(() => controller.setStatus('active'));

      expect(screen.getByText('Signed in as a@example.com')).toBeInTheDocument();
      expect(screen.queryByText('Delete your sync account?')).not.toBeInTheDocument();
    });

    it.each([
      ['deleted', { ok: true } as const],
      ['unconfirmed', { ok: false, reason: 'auth' } as const],
    ])(
      'closes the enable form once a delete from the code prompt is %s',
      async (_label, result) => {
        const user = userEvent.setup();
        const controller = new FakeSyncController();
        // Only the switch's form closes; with Google on hand the sign-in stays on screen.
        controller.googleAvailable = false;
        controller.deleteAccountResult = result;
        controller.scriptEnable({ ok: false, reason: 'needs-code' });
        renderSection(controller);
        await enterEnableStep(user, 'acct-1');
        await user.click(screen.getByRole('button', { name: 'Enable' }));
        await user.click(await screen.findByRole('button', { name: PAIRING_CODE_LINK }));
        await user.click(screen.getByRole('button', { name: START_OVER_LABEL }));

        await user.click(await screen.findByRole('button', { name: CONFIRM_DELETE }));

        await waitFor(() => expect(screen.queryByLabelText('Account ID')).not.toBeInTheDocument());
      }
    );

    it('returns to a fresh sign-in once a delete from the Google code prompt goes through', async () => {
      const user = userEvent.setup();
      const controller = new FakeSyncController();
      controller.deleteAccountResult = { ok: true };
      controller.scriptEnableWithGoogle({ ok: false, reason: 'needs-code' });
      renderSection(controller);
      await user.click(screen.getByRole('button', { name: 'Change device name' }));
      await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));
      await user.click(await screen.findByRole('button', { name: PAIRING_CODE_LINK }));
      await user.click(screen.getByRole('button', { name: START_OVER_LABEL }));

      await user.click(await screen.findByRole('button', { name: CONFIRM_DELETE }));

      expect(await screen.findByRole('button', { name: 'Change device name' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Sign in with Google' })).toBeEnabled();
    });

    it('deletes nothing when the user cancels the confirmation', async () => {
      const user = userEvent.setup();
      const controller = new FakeSyncController();
      renderSection(controller);
      act(() => controller.setStatus('needs_enroll'));

      await user.click(await screen.findByRole('button', { name: START_OVER_LABEL }));
      await user.click(screen.getByRole('button', { name: 'Cancel' }));

      expect(controller.calls.some((call) => call.method === 'deleteAccount')).toBe(false);
    });

    it('offers starting over beside the recovery code when sign-in needs a code', async () => {
      const user = userEvent.setup();
      const controller = new FakeSyncController();
      controller.scriptEnable({ ok: false, reason: 'needs-code' });
      renderSection(controller);
      await enterEnableStep(user, 'acct-1');
      await user.click(screen.getByRole('button', { name: 'Enable' }));
      await user.click(await screen.findByRole('button', { name: PAIRING_CODE_LINK }));

      await user.click(screen.getByRole('button', { name: START_OVER_LABEL }));

      expect(await screen.findByText('Delete your sync account?')).toBeInTheDocument();
      expect(screen.queryByLabelText('Recovery code')).not.toBeInTheDocument();
    });

    it('does not offer starting over on a device that syncs', async () => {
      const controller = new FakeSyncController();
      renderSection(controller);

      act(() => controller.setStatus('active'));

      expect(screen.queryByRole('button', { name: START_OVER_LABEL })).not.toBeInTheDocument();
    });
  });

  it.each([
    ['off', { pill: false, prompt: false }],
    ['connecting', { pill: true, prompt: false }],
    ['syncing', { pill: true, prompt: false }],
    ['active', { pill: true, prompt: false }],
    ['error', { pill: false, prompt: false }],
    ['needs_reauth', { pill: false, prompt: true }],
    ['needs_enroll', { pill: false, prompt: true }],
  ] as const)('gives %s exactly the panel body it owns', async (status, body) => {
    // StatusPresentation makes both-at-once uncompilable; this pins which one each status picks.
    // A pill on needs_reauth would offer Sync now and Regenerate to a device that cannot use them.
    const controller = new FakeSyncController();
    renderSection(controller);

    act(() => controller.setStatus(status));

    await waitFor(() => {
      expect(screen.queryByTestId('sync-status-pill') !== null).toBe(body.pill);
    });
    expect(screen.queryByTestId('sync-reconnect-prompt') !== null).toBe(body.prompt);
  });

  it('renders nothing for a status this build does not know', async () => {
    // Every host validates before setStatus now, so this pins the last line of defence: reading
    // `.kind` off a missing entry would throw rather than render nothing.
    const controller = new FakeSyncController();
    renderSection(controller);

    act(() => controller.setStatus('throttled' as SyncUiStatus));

    expect(screen.queryByTestId('sync-reconnect-prompt')).not.toBeInTheDocument();
    expect(screen.queryByTestId('sync-status-pill')).not.toBeInTheDocument();
  });

  it('warns globally when a regenerated code has no panel left to show it in', async () => {
    // The server envelope is already replaced by the time it resolves, so swallowing the code is
    // permanent loss of recovery access.
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.deferNextRegenerate();
    const { unmount } = renderSection(controller);
    act(() => controller.setStatus('active'));
    await screen.findByTestId('sync-status-pill');

    await user.click(screen.getByRole('button', { name: 'Regenerate recovery code' }));
    unmount();
    await act(async () => {
      controller.resolveRegenerate('CW1-AAAAA-AAAAA-AAAAA-AAAAA-AAAAA-AAAAA');
    });

    expect(toastWarning).toHaveBeenCalled();
  });

  it('regenerates once per click, since two envelopes would race', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.deferNextRegenerate();
    renderSection(controller);
    act(() => controller.setStatus('active'));
    await screen.findByTestId('sync-status-pill');

    const button = screen.getByRole('button', { name: 'Regenerate recovery code' });
    await user.click(button);
    expect(button).toBeDisabled();
    await user.click(button);
    await act(async () => {
      controller.resolveRegenerate('CW1-AAAAA-AAAAA-AAAAA-AAAAA-AAAAA-AAAAA');
    });

    expect(controller.calls.filter((c) => c.method === 'regenerateRecoveryCode')).toHaveLength(1);
  });

  // The dialog's copy of the control has to inherit the same in-flight state; without the prop
  // being wired here it silently reverts to allowing a second, racing regeneration.
  it('disables the revoke dialog regenerate button while one is in flight', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.sessionsResult = [
      { id: 's2', deviceName: 'desktop', createdAt: 1, lastUsedAt: 2, current: false },
    ];
    controller.deferNextRegenerate();
    renderSection(controller);
    act(() => controller.setStatus('active'));
    await screen.findByTestId('sync-status-pill');

    await user.click(screen.getByRole('button', { name: 'Regenerate recovery code' }));
    await user.click(await screen.findByRole('button', { name: /^Revoke$/ }));
    const dialog = await screen.findByRole('dialog');

    expect(
      within(dialog).getByRole('button', { name: /regenerate recovery code/i })
    ).toBeDisabled();
  });

  it('does not let a click paint for the account an enroll code replaced', async () => {
    // A code is only required when the target account HAS an envelope, so this is the branch the
    // different-account case actually completes on — it needs the same account bump as its sibling.
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptReconnect({ ok: false, reason: 'needs-code' });
    renderSection(controller);
    act(() => controller.setStatus('active'));
    await screen.findByTestId('sync-status-pill');

    controller.deferNextSyncNow();
    await user.click(screen.getByRole('button', { name: 'Sync now' }));
    act(() => controller.setStatus('needs_reauth'));
    await user.click(screen.getByRole('button', { name: 'Reconnect' }));
    await openEnrollCodeInput(user);
    await user.type(screen.getByLabelText(/recovery code/i), CODE);
    await user.click(screen.getByRole('button', { name: 'Enroll' }));
    await act(async () => {
      controller.resolveSyncNow({ kind: 'synced' });
    });

    expect(toastSuccess).not.toHaveBeenCalledWith('Synced');
  });

  it('syncs once per click, since two cycles would each toast', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    renderSection(controller);
    act(() => controller.setStatus('active'));
    await screen.findByTestId('sync-status-pill');

    controller.deferNextSyncNow();
    const button = screen.getByRole('button', { name: 'Sync now' });
    await user.click(button);
    expect(button).toBeDisabled();
    await user.click(button);
    await act(async () => {
      controller.resolveSyncNow({ kind: 'synced' });
    });

    expect(controller.calls.filter((c) => c.method === 'syncNow')).toHaveLength(1);
    expect(toastSuccess).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Sync now' })).toBeEnabled();
  });

  it('says it could not check when the host breaks its never-rejects contract', async () => {
    // The mount read's rejection handler must answer like an unreadable read, not stay quieter.
    const controller = new FakeSyncController();
    controller.setStatus('active');
    controller.failNext('getLastCycle');
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});

    renderSection(controller);

    expect(await screen.findByTestId('sync-cycle-unknown')).toBeInTheDocument();
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it('keeps the failure badge when a click lands before the key does', async () => {
    // A click can wake a cold worker ahead of its key load and get no-key back. The engine refuses
    // to persist that over the last real cycle; the panel must refuse to paint it for the same reason.
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptLastCycle(deviceFailure());
    controller.scriptSyncNow({ kind: 'no-key' });
    renderSection(controller);
    act(() => controller.setStatus('active'));
    await screen.findByTestId('sync-failure-badge');

    await user.click(screen.getByRole('button', { name: 'Sync now' }));

    await waitFor(() => expect(toastWarning).toHaveBeenCalledWith(INCOMPLETE_MESSAGE));
    expect(screen.getByTestId('sync-failure-badge')).toBeInTheDocument();
  });

  it('shows the account line after an enable, not only after the next sync', async () => {
    // The account bump invalidates the details fetch the status change already started, so without
    // its own re-read the panel renders no "Signed in as" line for the rest of the mount.
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    // Both hosts reach active before enable() resolves, so the effect's fetch is already in flight
    // when the ok-branch invalidates it. Deferring that fetch is what pins the ordering: without a
    // re-read of its own, the invalidated fetch is the only one and the line never appears.
    controller.emitsActiveBeforeEnableResolves = true;
    controller.scriptDetails({ accountEmail: 'a@example.com', accountId: 'a', lastSyncedAt: null });
    controller.deferNextDetails();
    renderSection(controller);

    await enterEnableStep(user, 'acct-1');
    await user.click(screen.getByRole('button', { name: 'Enable' }));

    expect(await screen.findByTestId('sync-account-label')).toHaveTextContent(
      'Signed in as a@example.com'
    );
  });

  it('does not let a click paint for the account a reconnect replaced', async () => {
    // The reason accountGenRef exists: a reconnect can land on a different account, and until it
    // bumped, an in-flight click still toasted and painted for the previous one.
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptLastCycle(null);
    renderSection(controller);
    act(() => controller.setStatus('active'));
    await screen.findByTestId('sync-status-pill');

    controller.deferNextSyncNow();
    await user.click(screen.getByRole('button', { name: 'Sync now' }));
    act(() => controller.setStatus('needs_reauth'));
    await user.click(screen.getByRole('button', { name: 'Reconnect' }));
    await act(async () => {
      controller.resolveSyncNow({ kind: 'synced' });
    });

    expect(toastSuccess).not.toHaveBeenCalledWith('Synced');
  });

  it('still says the sign-in expired when that is what actually happened', async () => {
    const controller = new FakeSyncController();
    renderSection(controller);

    act(() => controller.setStatus('needs_reauth'));

    expect(await screen.findByTestId('sync-reconnect-prompt')).toHaveTextContent(
      /sign-in expired/i
    );
  });

  it('clears the failure once a later cycle succeeds', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptLastCycle({ kind: 'failed', reason: 'network', error: new Error('offline') });
    controller.scriptSyncNow({ kind: 'synced' });
    renderSection(controller);
    act(() => controller.setStatus('active'));
    await screen.findByText(/can't reach cloud sync/i);

    await user.click(screen.getByRole('button', { name: 'Sync now' }));

    await waitFor(() => expect(toastSuccess).toHaveBeenCalledWith('Synced'));
    expect(screen.queryByTestId('sync-failure-badge')).not.toBeInTheDocument();
  });

  it("drops the failure on disable so a re-enable cannot show the old account's", async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptLastCycle(deviceFailure());
    renderSection(controller);
    act(() => controller.setStatus('active'));
    await screen.findByText(DEVICE_FAILURE_MESSAGE);

    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Disable' }));
    act(() => controller.setStatus('off'));
    act(() => controller.setStatus('active'));

    expect(screen.queryByTestId('sync-failure-badge')).not.toBeInTheDocument();
  });

  it("drops a Sync now outcome that lands after a disable, never wearing the old account's failure", async () => {
    // Clicking Sync now offline can hang for the bridge's full timeout; disabling meanwhile must
    // win, or the re-enabled (possibly different) account inherits the dead one's badge.
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    renderSection(controller);
    act(() => controller.setStatus('active'));
    controller.deferNextSyncNow();

    await user.click(screen.getByRole('button', { name: 'Sync now' }));
    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Disable' }));
    act(() => controller.setStatus('off'));
    act(() => controller.setStatus('active'));

    await act(async () => {
      controller.resolveSyncNow(deviceFailure());
    });

    expect(screen.queryByTestId('sync-failure-badge')).not.toBeInTheDocument();
    // The badge is the quiet surface; a toast promising it "will keep retrying" is the loud one,
    // and sync is off — the guard has to cover both.
    expect(toastError).not.toHaveBeenCalled();
  });

  it('does not toast Synced for a click that lands after the user disabled sync', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    renderSection(controller);
    act(() => controller.setStatus('active'));
    controller.deferNextSyncNow();

    await user.click(screen.getByRole('button', { name: 'Sync now' }));
    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Disable' }));
    act(() => controller.setStatus('off'));

    await act(async () => {
      controller.resolveSyncNow({ kind: 'synced' });
    });

    expect(toastSuccess).not.toHaveBeenCalled();
  });

  it('re-reads the last cycle when Sync now rejects, so the badge is not blanked for the mount', async () => {
    // The mount read is still in flight (asleep worker, 30s bridge timeout) when the click bumps
    // the generation past it; the rejection must take a fresh read or nothing ever repaints.
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.deferNextLastCycle();
    controller.scriptLastCycle({ kind: 'failed', reason: 'network', error: new Error('offline') });
    controller.failNext('syncNow');
    renderSection(controller);
    act(() => controller.setStatus('active'));

    await user.click(screen.getByRole('button', { name: 'Sync now' }));

    expect(await screen.findByTestId('sync-failure-badge')).toHaveTextContent(/can't reach cloud/i);
  });

  it('keeps the failure badge when the read recovering a rejected Sync now is unavailable', async () => {
    // The click and the recovery read fail for the SAME reason — an asleep or dead worker. The
    // read reports "I could not tell", which must never be mistaken for "no cycle has run".
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptLastCycle({ kind: 'failed', reason: 'network', error: new Error('offline') });
    renderSection(controller);
    act(() => controller.setStatus('active'));
    await screen.findByTestId('sync-failure-badge');

    controller.failNext('syncNow');
    controller.scriptLastCycleUnavailable();
    await user.click(screen.getByRole('button', { name: 'Sync now' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('sync-failure-badge')).toHaveTextContent(/can't reach cloud sync/i);
  });

  it('keeps the failure badge when the read recovering a rejected Sync now itself rejects', async () => {
    const user = userEvent.setup();
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
    const controller = new FakeSyncController();
    controller.scriptLastCycle({ kind: 'failed', reason: 'network', error: new Error('offline') });
    renderSection(controller);
    act(() => controller.setStatus('active'));
    await screen.findByTestId('sync-failure-badge');

    controller.failNext('syncNow');
    controller.failNext('getLastCycle');
    await user.click(screen.getByRole('button', { name: 'Sync now' }));

    // Error level, not warn: the shipped logLevel is 'error', so a warn prints for nobody.
    await waitFor(() =>
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Cloud sync last cycle unavailable'),
        expect.any(Error)
      )
    );
    expect(screen.getByTestId('sync-failure-badge')).toBeInTheDocument();
    errorSpy.mockRestore();
  });

  it('clears the failure badge when the recovery read reports the engine has no cycle', async () => {
    // The counterpart: a read that DID answer, with no cycle behind it, still repaints. The guard
    // is about an unreadable engine, not about never clearing.
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptLastCycle({ kind: 'failed', reason: 'network', error: new Error('offline') });
    renderSection(controller);
    act(() => controller.setStatus('active'));
    await screen.findByTestId('sync-failure-badge');

    controller.failNext('syncNow');
    controller.scriptLastCycle(null);
    await user.click(screen.getByRole('button', { name: 'Sync now' }));

    await waitFor(() => expect(screen.queryByTestId('sync-failure-badge')).not.toBeInTheDocument());
  });

  it('leaves the badge off, never unhandled, when the mount read rejects', async () => {
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
    const controller = new FakeSyncController();
    controller.failNext('getLastCycle');
    renderSection(controller);
    act(() => controller.setStatus('active'));

    await waitFor(() =>
      expect(errorSpy).toHaveBeenCalledWith(
        expect.stringContaining('Cloud sync last cycle unavailable'),
        expect.any(Error)
      )
    );
    expect(screen.queryByTestId('sync-failure-badge')).not.toBeInTheDocument();
    errorSpy.mockRestore();
  });

  it('retries an unavailable mount read on the next status transition', async () => {
    // The mount read hits an asleep worker. Without a re-arm the effect keys on a stable prop and
    // never runs again, so a wedged device shows Active with no badge for the whole mount.
    const controller = new FakeSyncController();
    controller.scriptLastCycleUnavailable();
    renderSection(controller);
    await waitFor(() =>
      expect(controller.calls.filter((c) => c.method === 'getLastCycle')).toHaveLength(1)
    );

    controller.scriptLastCycle(deviceFailure());
    act(() => controller.setStatus('active'));

    expect(await screen.findByTestId('sync-failure-badge')).toHaveTextContent(
      DEVICE_FAILURE_MESSAGE
    );
  });

  it('does not toast a sync-now rejection for a click that lands after the user disabled sync', async () => {
    // A click can hang for the bridge's full timeout; by the time it rejects, sync is off and the
    // Sync now button is unrendered — "please try again" would name an action the panel lacks.
    const user = userEvent.setup();
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
    const controller = new FakeSyncController();
    renderSection(controller);
    act(() => controller.setStatus('active'));
    controller.deferNextSyncNow();

    await user.click(screen.getByRole('button', { name: 'Sync now' }));
    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Disable' }));
    act(() => controller.setStatus('off'));

    await act(async () => {
      controller.rejectSyncNow(new Error('Sync control message timed out'));
    });

    expect(toastError).not.toHaveBeenCalled();
    // The recovery read is superseded too — only the diagnostic log survives the guard.
    expect(controller.calls.filter((c) => c.method === 'getLastCycle')).toHaveLength(1);
    // The cause is in the message text, not only the Error arg: the bridge builds the worker's
    // reason into `message`, which is non-enumerable and vanishes on a serialising surface.
    expect(errorSpy).toHaveBeenCalledWith(
      'Cloud sync sync-now failed: Sync control message timed out',
      expect.any(Error)
    );
    errorSpy.mockRestore();
  });

  it('does not warn about an incomplete cycle for a click that lands after the user disabled sync', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    renderSection(controller);
    act(() => controller.setStatus('active'));
    controller.deferNextSyncNow();

    await user.click(screen.getByRole('button', { name: 'Sync now' }));
    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Disable' }));
    act(() => controller.setStatus('off'));

    await act(async () => {
      controller.resolveSyncNow({ kind: 'no-key' });
    });

    expect(toastWarning).not.toHaveBeenCalled();
  });

  it('logs an unrecognised failure reason even when the click that carried it was superseded', async () => {
    // Supersession is a reason not to paint another account's outcome; the unknown reason is a
    // build/skew defect, and this click is the only place it was ever visible.
    const user = userEvent.setup();
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
    const controller = new FakeSyncController();
    renderSection(controller);
    act(() => controller.setStatus('active'));
    controller.deferNextSyncNow();

    await user.click(screen.getByRole('button', { name: 'Sync now' }));
    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Disable' }));
    act(() => controller.setStatus('off'));

    await act(async () => {
      controller.resolveSyncNow({
        kind: 'failed',
        reason: 'quota' as SyncFailureReason,
        error: new Error('unknown to this bundle'),
      });
    });

    expect(errorSpy).toHaveBeenCalledWith(
      'Cloud sync reported an unrecognised failure reason: quota'
    );
    expect(errorSpy).toHaveBeenCalledTimes(1);
    // Back to a status that renders a pill, or the badge is unrenderable and asserting its absence
    // proves nothing about the supersession guard.
    act(() => controller.setStatus('active'));
    expect(screen.queryByTestId('sync-failure-badge')).not.toBeInTheDocument();
    expect(toastError).not.toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it('logs an unrecognised failure reason read on mount, where no click is involved', async () => {
    // The scenario the log exists for: a background wake's outcome, reported by a skewed worker,
    // arrives through the mount read — the one call site the click-driven tests never reach.
    const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
    const controller = new FakeSyncController();
    controller.scriptLastCycle({
      kind: 'failed',
      reason: 'quota' as SyncFailureReason,
      error: new Error('unknown to this bundle'),
    });
    renderSection(controller);
    act(() => controller.setStatus('active'));

    expect(await screen.findByTestId('sync-failure-badge')).toHaveTextContent(INCOMPLETE_MESSAGE);
    expect(errorSpy).toHaveBeenCalledWith(
      'Cloud sync reported an unrecognised failure reason: quota'
    );
    expect(controller.calls.some((c) => c.method === 'syncNow')).toBe(false);
    errorSpy.mockRestore();
  });

  it('shows a failed initial sync after a device-#2 enroll, with no further click', async () => {
    // Enrolling device #2 on a flaky connection is the likeliest failing initial cycle; like the
    // enable path it lands on Active with nothing else to read the outcome off.
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnable({ ok: false, reason: 'needs-code' });
    renderSection(controller);

    await enterEnableStep(user, 'acct-2');
    await user.click(screen.getByRole('button', { name: 'Enable' }));
    await openEnrollCodeInput(user);
    controller.scriptLastCycle({ kind: 'failed', reason: 'network', error: new Error('offline') });
    await user.type(screen.getByLabelText(/recovery code/i), CODE);
    await user.click(screen.getByRole('button', { name: 'Enroll' }));
    act(() => controller.setStatus('active'));

    expect(await screen.findByTestId('sync-failure-badge')).toBeInTheDocument();
    expect(controller.calls.some((c) => c.method === 'syncNow')).toBe(false);
  });

  it('drops a stale mount read that lands after a Sync now failure', async () => {
    // The mount read and the click race; the click is newer, so its outcome must win even when
    // the mount read resolves last. Without the generation guard the stale null wipes the badge.
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.deferNextLastCycle();
    controller.scriptSyncNow(deviceFailure());
    renderSection(controller);
    act(() => controller.setStatus('active'));

    await user.click(screen.getByRole('button', { name: 'Sync now' }));
    await screen.findByTestId('sync-failure-badge');

    // `await act(async)` so the resolution's microtask actually runs — a sync act() would leave
    // the handler unrun and this would pass even with the generation guard deleted.
    await act(async () => {
      controller.resolveLastCycle(null);
    });
    expect(screen.getByTestId('sync-failure-badge')).toBeInTheDocument();
  });

  it('re-runs enable (never syncNow) when Try again is clicked after a failed enable', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnable({ ok: false, reason: 'error' });
    renderSection(controller);

    await enterEnableStep(user, 'retry-acct');
    await user.click(screen.getByRole('button', { name: 'Enable' }));
    // The engine surfaces the enable failure as the error status.
    act(() => controller.setStatus('error'));

    controller.scriptEnable({ ok: true });
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() =>
      expect(controller.calls.filter((c) => c.method === 'enable')).toHaveLength(2)
    );
    expect(controller.calls.some((c) => c.method === 'syncNow')).toBe(false);
  });

  it('re-runs Google sign-in (not reconnect) when Try again is clicked after a failed Google sign-in', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnableWithGoogle({ ok: false, reason: 'error' });
    renderSection(controller);

    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));
    // The engine surfaces the sign-in failure as the error status.
    act(() => controller.setStatus('error'));

    controller.scriptEnableWithGoogle({ ok: true });
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() =>
      expect(controller.calls.filter((c) => c.method === 'enableWithGoogle')).toHaveLength(2)
    );
    expect(controller.calls.some((c) => c.method === 'reconnect')).toBe(false);
  });

  it('retries via reconnect (not enable with an empty account) when it mounts straight into error', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    // A persisted error hydrated on mount — no in-session failure set failedAction, and there is
    // no form account id, so retrying enable would send an empty account. Reconnect is the fallback.
    controller.setStatus('error');
    controller.scriptReconnect({ ok: true });
    renderSection(controller);

    await user.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(controller.calls.some((c) => c.method === 'reconnect')).toBe(true));
    expect(controller.calls.some((c) => c.method === 'enable')).toBe(false);
  });

  it('retries reconnect on failedAction even with a typed account id (never enable/syncNow)', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptReconnect({ ok: false, reason: 'error' });
    renderSection(controller);

    // Type an account id, THEN drive a reconnect flow. The retry must route on failedAction, not
    // on "the account id is empty" — otherwise this non-empty id would wrongly retry enable().
    await enterEnableStep(user, 'typed-acct');
    act(() => controller.setStatus('needs_reauth'));
    await user.click(screen.getByRole('button', { name: 'Reconnect' }));
    act(() => controller.setStatus('error'));

    controller.scriptReconnect({ ok: true });
    await user.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() =>
      expect(controller.calls.filter((c) => c.method === 'reconnect')).toHaveLength(2)
    );
    expect(controller.calls.some((c) => c.method === 'enable')).toBe(false);
    expect(controller.calls.some((c) => c.method === 'syncNow')).toBe(false);
  });

  it('regenerates the recovery code and reopens RecoveryCodeModal with the new code', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    renderSection(controller);
    act(() => controller.setStatus('active'));

    await user.click(screen.getByRole('button', { name: 'Regenerate recovery code' }));

    expect(await screen.findByText('Save your recovery code')).toBeInTheDocument();
    expect(controller.calls).toContainEqual({ method: 'regenerateRecoveryCode', args: [] });
  });

  it("EnrollCodeModal's onSubmit calls controller.enable with the collected account id, device name, and code", async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptEnable({ ok: false, reason: 'needs-code' });
    renderSection(controller);

    await enterEnableStep(user, 'acct-99');
    const deviceInput = await deviceNameField(user);
    await user.clear(deviceInput);
    await user.type(deviceInput, 'MyMac');
    await user.click(screen.getByRole('button', { name: 'Enable' }));
    await openEnrollCodeInput(user);

    await user.type(screen.getByLabelText(/recovery code/i), CODE);
    await user.click(screen.getByRole('button', { name: 'Enroll' }));

    await waitFor(() =>
      expect(controller.calls).toContainEqual({
        method: 'enable',
        args: ['acct-99', 'MyMac', CODE],
      })
    );
  });

  it('pre-fills the device name from a recognizable user agent', async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
      configurable: true,
    });
    const controller = new FakeSyncController();
    renderSection(controller);

    await toggleSyncOrSeeSignIn(user);

    expect(await deviceNameField(user)).toHaveValue('Mac');
  });

  it('falls back to "This device" when the user agent is unrecognizable', async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'userAgent', {
      value: 'some-unknown-agent',
      configurable: true,
    });
    const controller = new FakeSyncController();
    renderSection(controller);

    await toggleSyncOrSeeSignIn(user);

    expect(await deviceNameField(user)).toHaveValue('This device');
  });

  it('passes the derived device name to reconnect, for a device with no saved sign-in', async () => {
    const user = userEvent.setup();
    Object.defineProperty(navigator, 'userAgent', {
      value: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
      configurable: true,
    });
    const controller = new FakeSyncController();
    renderSection(controller);
    act(() => controller.setStatus('needs_reauth'));

    await user.click(screen.getByRole('button', { name: 'Reconnect' }));

    await waitFor(() =>
      expect(controller.calls).toContainEqual({ method: 'reconnect', args: ['Mac', undefined] })
    );
  });

  it('shows a toast error when controller.regenerateRecoveryCode() rejects', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.failNext('regenerateRecoveryCode');
    renderSection(controller);
    act(() => controller.setStatus('active'));

    await user.click(screen.getByRole('button', { name: 'Regenerate recovery code' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledTimes(1));
    expect(screen.queryByText('Save your recovery code')).not.toBeInTheDocument();
  });

  it('shows a toast error when controller.syncNow() rejects', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.failNext('syncNow');
    renderSection(controller);
    act(() => controller.setStatus('active'));

    await user.click(screen.getByRole('button', { name: 'Sync now' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledTimes(1));
  });

  it('shows the ConfirmationDialog loading state while disable() is pending, then clears it', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.deferNextDisable();
    renderSection(controller);
    act(() => controller.setStatus('active'));

    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Disable' }));

    expect(await screen.findByText('Processing...')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cancel' })).toBeDisabled();

    act(() => controller.resolveDisable());

    await waitFor(() => expect(screen.queryByText(DISABLE_MESSAGE)).not.toBeInTheDocument());
  });

  it('shows a toast error and closes the confirm dialog when controller.disable() rejects', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.failNext('disable');
    renderSection(controller);
    act(() => controller.setStatus('active'));

    await toggleSyncOrSeeSignIn(user);
    await user.click(screen.getByRole('button', { name: 'Disable' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledTimes(1));
    expect(screen.queryByText(DISABLE_MESSAGE)).not.toBeInTheDocument();
  });

  it('shows a toast error and clears the reconnecting state when controller.reconnect() rejects', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.failNext('reconnect');
    renderSection(controller);
    act(() => controller.setStatus('needs_reauth'));

    await user.click(screen.getByRole('button', { name: 'Reconnect' }));

    await waitFor(() => expect(toastError).toHaveBeenCalledTimes(1));
    const reconnectButton = await screen.findByRole('button', { name: 'Reconnect' });
    expect(reconnectButton).toBeEnabled();
    expect(screen.queryByText('Reconnecting…')).not.toBeInTheDocument();
  });

  it('tells the user to start over when the device has no saved sign-in to reconnect', async () => {
    const user = userEvent.setup();
    const controller = new FakeSyncController();
    controller.scriptReconnect({ ok: false, reason: 'error', detail: NO_SAVED_SIGN_IN_DETAIL });
    renderSection(controller);
    act(() => controller.setStatus('needs_reauth'));

    await user.click(screen.getByRole('button', { name: 'Reconnect' }));

    await waitFor(() =>
      expect(toastError).toHaveBeenCalledWith(
        'This device has no saved sign-in — disconnect, then sign in again.'
      )
    );
  });

  describe('pairing (requester)', () => {
    /** Lets a settled controller promise reach the panel without advancing the fake clock. */
    async function flush(): Promise<void> {
      await act(async () => {
        await Promise.resolve();
      });
    }

    /** One poll tick on the fake clock, with the state update it causes flushed. */
    async function pollTick(): Promise<void> {
      await act(async () => {
        vi.advanceTimersByTime(PAIRING_POLL_MS);
      });
    }

    /** Renders a keyless device's panel with its pairing request already begun. */
    async function renderPairingScreen(controller: FakeSyncController): Promise<void> {
      renderSection(controller);
      act(() => controller.setStatus('needs_enroll'));
      await flush();
    }

    const pollCount = (controller: FakeSyncController): number =>
      controller.calls.filter((call) => call.method === 'pollPairing').length;

    it('leads with pairing, not the recovery code, when this device has no key', async () => {
      const controller = new FakeSyncController();
      renderSection(controller);

      act(() => controller.setStatus('needs_enroll'));

      expect(await screen.findByText(PAIRING_HEADING)).toBeInTheDocument();
      expect(screen.getByText(PAIRING_BODY)).toBeInTheDocument();
      expect(screen.getByText(PAIRING_WAITING)).toBeInTheDocument();
      expect(controller.calls.filter((call) => call.method === 'beginPairing')).toHaveLength(1);
    });

    it('shows the confirmation code, grouped, once the other device answers', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.scriptPairingPolls({ kind: 'waiting' }, { kind: 'confirm', sas: '391554' });
      try {
        await renderPairingScreen(controller);

        await pollTick();
        expect(screen.queryByText('391 554')).not.toBeInTheDocument();
        await pollTick();

        expect(screen.getByText('391 554')).toBeInTheDocument();
        expect(screen.queryByText(PAIRING_WAITING)).not.toBeInTheDocument();
      } finally {
        vi.useRealTimers();
      }
    });

    it('keeps the code on screen when a poll answers a non-terminal error', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.scriptPairingPolls(
        { kind: 'confirm', sas: '391554' },
        { kind: 'error' },
        { kind: 'complete' }
      );
      try {
        await renderPairingScreen(controller);
        await pollTick();
        expect(screen.getByText('391 554')).toBeInTheDocument();

        await pollTick();
        expect(screen.getByText('391 554')).toBeInTheDocument();
        expect(screen.queryByTestId('pairing-failed')).not.toBeInTheDocument();

        // The request stood, so the tick after it still completes the enrol.
        await pollTick();
        await flush();
        expect(screen.queryByText(PAIRING_HEADING)).not.toBeInTheDocument();
      } finally {
        vi.useRealTimers();
      }
    });

    // The recovery code stays reachable, and reaches exactly the call the old Reconnect flow ended at.
    it('reveals the unchanged recovery-code flow behind the secondary link', async () => {
      const user = userEvent.setup();
      const controller = new FakeSyncController();
      await renderPairingScreen(controller);

      await user.click(screen.getByRole('button', { name: PAIRING_CODE_LINK }));

      // One click, not two: this screen already asked about pairing, so the modal opens on the code.
      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByLabelText('Recovery code')).toBeInTheDocument();
      expect(within(dialog).queryByText(PAIRING_HEADING)).not.toBeInTheDocument();

      await user.type(within(dialog).getByLabelText('Recovery code'), CODE);
      await user.click(within(dialog).getByRole('button', { name: 'Enroll' }));

      await waitFor(() =>
        expect(controller.calls).toContainEqual({
          method: 'reconnect',
          args: [expect.any(String), CODE],
        })
      );
    });

    it('offers a fresh request after the other device did not approve', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.scriptPairingPolls({ kind: 'failed', reason: 'expired_or_denied' });
      try {
        await renderPairingScreen(controller);
        await pollTick();
        expect(screen.getByText(PAIRING_FAILED)).toBeInTheDocument();
      } finally {
        // Back on the real clock for the click: userEvent drives timers of its own.
        vi.useRealTimers();
      }
      const user = userEvent.setup();

      await user.click(screen.getByRole('button', { name: 'Try again' }));

      await waitFor(() =>
        expect(controller.calls.filter((call) => call.method === 'beginPairing')).toHaveLength(2)
      );
      expect(screen.queryByText(PAIRING_FAILED)).not.toBeInTheDocument();
    });

    it('says the key was refused, not that nobody approved, when a poll answers tampered', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.scriptPairingPolls({ kind: 'failed', reason: 'tampered' });
      try {
        await renderPairingScreen(controller);
        await pollTick();

        expect(screen.getByText(PAIRING_BLOCKED)).toBeInTheDocument();
        expect(screen.queryByText(PAIRING_FAILED)).not.toBeInTheDocument();
      } finally {
        vi.useRealTimers();
      }
    });

    // A panel left polling after it is gone keeps asking the server on behalf of nobody.
    it('stops polling once the panel is gone', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      try {
        const { unmount } = renderSection(controller);
        act(() => controller.setStatus('needs_enroll'));
        await flush();
        await pollTick();
        await pollTick();
        const polled = pollCount(controller);
        expect(polled).toBe(2);

        unmount();
        await pollTick();
        await pollTick();

        expect(pollCount(controller)).toBe(polled);
      } finally {
        vi.useRealTimers();
      }
    });

    // The headline flow: a brand-new second device signing in for the first time.
    it('leads with pairing on a fresh second device, before asking for the code', async () => {
      const user = userEvent.setup();
      const controller = new FakeSyncController();
      controller.scriptEnableWithGoogle({ ok: false, reason: 'needs-code' });
      renderSection(controller);

      await toggleSyncOrSeeSignIn(user);
      await user.click(screen.getByRole('button', { name: 'Sign in with Google' }));

      const dialog = await screen.findByRole('dialog');
      expect(within(dialog).getByText(PAIRING_BODY)).toBeInTheDocument();
      expect(within(dialog).queryByLabelText('Recovery code')).not.toBeInTheDocument();
      await waitFor(() =>
        expect(controller.calls.filter((call) => call.method === 'beginPairing')).toHaveLength(1)
      );
    });

    // The tail a typed code would have run: Chrome sync handed off, and the modal gone.
    // fireEvent, not userEvent: its clock is the fake one the poll below needs.
    it('finishes the enrol when the approval lands while that modal is open', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.scriptEnableWithGoogle({ ok: false, reason: 'needs-code' });
      controller.scriptPairingPolls({ kind: 'complete' });
      settingsMock.syncEnabled = true;
      try {
        renderSection(controller);
        toggleSyncOrSeeSignInNow();
        fireEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
        await flush();
        expect(screen.getByRole('dialog')).toBeInTheDocument();

        await pollTick();
        await flush();

        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
        expect(settingsMock.updateSettings).toHaveBeenCalledWith({ syncEnabled: false });
      } finally {
        vi.useRealTimers();
      }
    });

    // The reveal keeps both paths live on purpose, so the losing one must not report a failure
    // for a device that is already enrolled.
    it('stays quiet when pairing wins a race the typed code was still in', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.scriptEnableWithGoogle({ ok: false, reason: 'needs-code' });
      controller.scriptPairingPolls({ kind: 'complete' });
      controller.deferNextEnrollWithCode();
      try {
        renderSection(controller);
        toggleSyncOrSeeSignInNow();
        fireEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
        await flush();
        fireEvent.click(screen.getByRole('button', { name: PAIRING_CODE_LINK }));
        fireEvent.change(screen.getByLabelText('Recovery code'), { target: { value: 'wrong' } });
        fireEvent.click(screen.getByRole('button', { name: 'Enroll' }));
        await flush();

        await pollTick();
        await flush();
        act(() => controller.resolveEnrollWithCode({ ok: false, reason: 'bad-code' }));
        await flush();

        expect(toastError).not.toHaveBeenCalled();
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
      } finally {
        vi.useRealTimers();
      }
    });

    // The quiet path covers one completion, not the rest of the mount: a later attempt's own
    // failure is the user's only feedback that their code was wrong.
    it('still reports a later attempt that genuinely fails after an earlier pairing', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.scriptEnableWithGoogle({ ok: false, reason: 'needs-code' });
      controller.scriptPairingPolls({ kind: 'complete' });
      controller.scriptReconnect({ ok: false, reason: 'needs-code' });
      controller.scriptReconnect({ ok: false, reason: 'bad-code', detail: 'checksum' });
      try {
        renderSection(controller);
        toggleSyncOrSeeSignInNow();
        fireEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
        await flush();
        await pollTick();
        await flush();

        act(() => controller.setStatus('needs_reauth'));
        fireEvent.click(screen.getByRole('button', { name: 'Reconnect' }));
        await flush();
        fireEvent.click(screen.getByRole('button', { name: PAIRING_CODE_LINK }));
        fireEvent.change(screen.getByLabelText('Recovery code'), { target: { value: 'wrong' } });
        fireEvent.click(screen.getByRole('button', { name: 'Enroll' }));
        await flush();

        expect(screen.getByRole('alert')).toHaveTextContent("Code didn't check out");
      } finally {
        vi.useRealTimers();
      }
    });

    // The account the abandoned attempt created outlives it, and this code is the only way in.
    it('never swallows a minted recovery code, whatever the latch says', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.scriptEnableWithGoogle({ ok: false, reason: 'needs-code' });
      controller.scriptPairingPolls({ kind: 'complete' });
      controller.deferNextEnrollWithCode();
      try {
        renderSection(controller);
        toggleSyncOrSeeSignInNow();
        fireEvent.click(screen.getByRole('button', { name: 'Sign in with Google' }));
        await flush();
        fireEvent.click(screen.getByRole('button', { name: PAIRING_CODE_LINK }));
        fireEvent.change(screen.getByLabelText('Recovery code'), { target: { value: CODE } });
        fireEvent.click(screen.getByRole('button', { name: 'Enroll' }));
        await flush();

        await pollTick();
        await flush();
        act(() =>
          controller.resolveEnrollWithCode({ ok: false, reason: 'cancelled', recoveryCode: CODE })
        );
        await flush();

        expect(screen.getByText('Save your recovery code')).toBeInTheDocument();
        expect(toastWarning).toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    });

    // Models the extension, whose status arrives over a storage broadcast after the enrol tail:
    // a second request here would answer null and flash "Not approved" over a success.
    it('starts no fresh request while the host status still says this device has no key', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.scriptPairingPolls({ kind: 'complete' });
      try {
        renderSection(controller);
        act(() => controller.setStatus('needs_enroll'));
        await flush();

        await pollTick();
        await flush();

        expect(controller.calls.filter((call) => call.method === 'beginPairing')).toHaveLength(1);
        expect(screen.queryByText(PAIRING_FAILED)).not.toBeInTheDocument();
        expect(screen.queryByTestId('pairing-waiting')).not.toBeInTheDocument();
      } finally {
        vi.useRealTimers();
      }
    });

    it('shows the retry line when the pairing request itself fails', async () => {
      const controller = new FakeSyncController();
      controller.failNext('beginPairing');
      await renderPairingScreen(controller);

      expect(await screen.findByText(PAIRING_FAILED)).toBeInTheDocument();
    });

    // pollPairing is contracted never to reject; PairingPanel's poll() catches a broken host and
    // ends the request like any other fault, exactly as a `{kind:'failed', reason:'error'}` answer
    // would. Only reachable once the fixture's pollPairing calls maybeFail.
    it('degrades to the retry line, not a crash, when a poll violates the never-throws contract', async () => {
      const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.failNext('pollPairing');
      try {
        await renderPairingScreen(controller);

        await pollTick();

        expect(screen.getByText(PAIRING_FAILED)).toBeInTheDocument();
        expect(errorSpy).toHaveBeenCalledWith(
          expect.stringContaining('Cloud sync pairing poll failed'),
          expect.any(Error)
        );
      } finally {
        vi.useRealTimers();
        errorSpy.mockRestore();
      }
    });

    it('toasts when the paired-enroll tail throws', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.scriptPairingPolls({ kind: 'complete' });
      settingsMock.syncEnabled = true;
      settingsMock.updateSettings.mockRejectedValueOnce(new Error('storage boom'));
      try {
        await renderPairingScreen(controller);
        await pollTick();
        await flush();
        await flush();

        expect(toastError).toHaveBeenCalledWith(
          'Something went wrong enabling sync — please try again.'
        );
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('pairing (approver)', () => {
    async function flush(): Promise<void> {
      await act(async () => {
        await Promise.resolve();
      });
    }

    async function pollTick(): Promise<void> {
      await act(async () => {
        vi.advanceTimersByTime(PAIRING_POLL_MS);
      });
    }

    const REQUEST: PendingPairing = {
      id: 'pairing-1',
      deviceName: "Alex's Phone",
      requesterCommitment: 'requester-commitment-hash' as PairingCommitment,
      requesterPublicKey: null,
      requesterNonce: null,
      createdAt: Date.now(),
    };
    const REVEALED_REQUEST: PendingPairing = {
      ...REQUEST,
      requesterPublicKey: 'requester-public-key' as PendingPairing['requesterPublicKey'],
    };
    const PAIRING_REQUEST_WAITING = `Waiting for ${REQUEST.deviceName} to confirm…`;
    const COMPARE_CODES = 'Compare codes';

    const compareCodes = async (user: ReturnType<typeof userEvent.setup>) => {
      await user.click(screen.getByRole('button', { name: COMPARE_CODES }));
    };

    /** Renders the card, activates the section, and clicks Compare codes — the shared setup
     * every wait-state/poll test below starts from. Assumes fake timers are already armed. */
    async function renderAndCompareCodes(
      controller: FakeSyncController,
      delayMs = 0
    ): Promise<void> {
      renderSection(controller);
      act(() => controller.setStatus('active'));
      await flush();
      if (delayMs > 0) {
        await act(async () => {
          vi.advanceTimersByTime(delayMs);
        });
      }
      fireEvent.click(screen.getByRole('button', { name: COMPARE_CODES }));
      await flush();
    }

    it('renders a card for a pending request once the section is active', async () => {
      const controller = new FakeSyncController();
      controller.pairingRequests = [REQUEST];
      renderSection(controller);
      act(() => controller.setStatus('active'));

      expect(await screen.findByTestId('pairing-request-card')).toHaveTextContent(
        `${REQUEST.deviceName} wants to join your sync`
      );
    });

    it('offers Compare codes and Deny on a new request, with no Approve yet', async () => {
      const controller = new FakeSyncController();
      controller.pairingRequests = [REQUEST];
      renderSection(controller);
      act(() => controller.setStatus('active'));
      await screen.findByTestId('pairing-request-card');

      expect(screen.getByRole('button', { name: COMPARE_CODES })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Deny' })).toBeEnabled();
      expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
    });

    it('logs and keeps the panel up when the pending-requests poll rejects', async () => {
      const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
      const controller = new FakeSyncController();
      controller.failNext('listPairingRequests');
      renderSection(controller);
      act(() => controller.setStatus('active'));

      await waitFor(() =>
        expect(errorSpy).toHaveBeenCalledWith(
          expect.stringContaining('pairing requests poll'),
          expect.any(Error)
        )
      );
      // The rejected poll degraded rather than taking the panel down.
      expect(screen.getByTestId('sync-status-pill')).toBeInTheDocument();
      errorSpy.mockRestore();
    });

    it('shows only the wait-state copy and Deny after Compare codes, before the other device replies', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.pairingRequests = [REQUEST];
      controller.scriptCommitPairing({ pending: true });
      try {
        await renderAndCompareCodes(controller);

        expect(screen.getByText(PAIRING_REQUEST_WAITING)).toBeInTheDocument();
        expect(controller.calls).toContainEqual({ method: 'commitPairing', args: [REQUEST.id] });
        expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
        expect(screen.queryByRole('button', { name: COMPARE_CODES })).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Deny' })).toBeEnabled();
      } finally {
        vi.useRealTimers();
      }
    });

    it('shows the code once pollApproval confirms the reveal', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.pairingRequests = [REQUEST];
      controller.scriptCommitPairing({ pending: true });
      controller.scriptPollApproval({ kind: 'confirm', sas: '391554' });
      try {
        await renderAndCompareCodes(controller);

        await pollTick();

        expect(screen.getByTestId('pairing-request-sas')).toHaveTextContent('391 554');
        expect(screen.getByText('Do the codes match?')).toBeInTheDocument();
        expect(screen.queryByText(PAIRING_REQUEST_WAITING)).not.toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Approve' })).toBeEnabled();
        expect(screen.queryByRole('button', { name: COMPARE_CODES })).not.toBeInTheDocument();
      } finally {
        vi.useRealTimers();
      }
    });

    it('shows the code as soon as the list poll brings the revealed row, before its own tick', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.pairingRequests = [REQUEST];
      controller.scriptCommitPairing({ pending: true });
      controller.scriptPollApproval({ kind: 'confirm', sas: '391554' });
      try {
        await renderAndCompareCodes(controller, PAIRING_POLL_MS / 3);
        controller.pairingRequests = [REVEALED_REQUEST];

        await act(async () => {
          vi.advanceTimersByTime((PAIRING_POLL_MS * 2) / 3);
        });

        expect(screen.getByTestId('pairing-request-sas')).toHaveTextContent('391 554');
        expect(controller.calls).toContainEqual({
          method: 'pollApproval',
          args: [REQUEST.id, REVEALED_REQUEST],
        });
      } finally {
        vi.useRealTimers();
      }
    });

    it('keeps waiting when pollApproval answers error, and retries next tick', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.pairingRequests = [REQUEST];
      controller.scriptCommitPairing({ pending: true });
      controller.scriptPollApproval({ kind: 'error' }, { kind: 'confirm', sas: '391554' });
      try {
        await renderAndCompareCodes(controller);

        await pollTick();
        expect(screen.getByText(PAIRING_REQUEST_WAITING)).toBeInTheDocument();
        expect(screen.queryByTestId('pairing-request-sas')).not.toBeInTheDocument();

        await pollTick();
        expect(screen.getByTestId('pairing-request-sas')).toHaveTextContent('391 554');
        expect(controller.calls.filter((call) => call.method === 'pollApproval')).toHaveLength(2);
      } finally {
        vi.useRealTimers();
      }
    });

    // pollApproval is contracted never to reject; PairingRequestCard's poll() catches a broken
    // host into `{kind:'error'}` and stays put, exactly as a scripted error answer would. Only
    // reachable once the fixture's pollApproval calls maybeFail.
    it('keeps waiting, and logs, when the approval poll violates the never-throws contract', async () => {
      const errorSpy = vi.spyOn(logger, 'error').mockImplementation(() => {});
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.pairingRequests = [REQUEST];
      controller.scriptCommitPairing({ pending: true });
      controller.failNext('pollApproval');
      controller.scriptPollApproval({ kind: 'confirm', sas: '391554' });
      try {
        await renderAndCompareCodes(controller);

        await pollTick();
        expect(screen.getByText(PAIRING_REQUEST_WAITING)).toBeInTheDocument();
        expect(screen.queryByTestId('pairing-request-sas')).not.toBeInTheDocument();
        expect(errorSpy).toHaveBeenCalledWith(
          expect.stringContaining('Cloud sync pairing approval poll failed'),
          expect.any(Error)
        );

        // The request stood past the fault, same as a scripted error answer would.
        await pollTick();
        expect(screen.getByTestId('pairing-request-sas')).toHaveTextContent('391 554');
      } finally {
        vi.useRealTimers();
        errorSpy.mockRestore();
      }
    });

    it('removes the card silently when pollApproval answers failed/gone', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.pairingRequests = [REQUEST];
      controller.scriptCommitPairing({ pending: true });
      controller.scriptPollApproval({ kind: 'failed', reason: 'gone' });
      try {
        await renderAndCompareCodes(controller);

        await pollTick();

        expect(screen.queryByTestId('pairing-request-card')).not.toBeInTheDocument();
        expect(toastError).not.toHaveBeenCalled();
      } finally {
        vi.useRealTimers();
      }
    });

    it('removes the card and toasts when pollApproval answers failed/tampered', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.pairingRequests = [REQUEST];
      controller.scriptCommitPairing({ pending: true });
      controller.scriptPollApproval({ kind: 'failed', reason: 'tampered' });
      try {
        await renderAndCompareCodes(controller);

        await pollTick();

        expect(screen.queryByTestId('pairing-request-card')).not.toBeInTheDocument();
        expect(toastError).toHaveBeenCalledWith(PAIRING_TAMPERED_MESSAGE);
      } finally {
        vi.useRealTimers();
      }
    });

    it('stops polling pollApproval once the card is unmounted', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.pairingRequests = [REQUEST];
      controller.scriptCommitPairing({ pending: true });
      try {
        const { unmount } = renderSection(controller);
        act(() => controller.setStatus('active'));
        await flush();
        fireEvent.click(screen.getByRole('button', { name: COMPARE_CODES }));
        await flush();
        await pollTick();
        const before = controller.calls.filter((call) => call.method === 'pollApproval').length;
        expect(before).toBeGreaterThan(0);

        unmount();
        await pollTick();
        await pollTick();

        expect(controller.calls.filter((call) => call.method === 'pollApproval')).toHaveLength(
          before
        );
      } finally {
        vi.useRealTimers();
      }
    });

    // The parent's existing status-gated poll (see 'stops polling for requests once the section is
    // unmounted' below) already empties pairingRequests off-active, which unmounts this card too.
    it('stops polling pollApproval once the status leaves active', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.pairingRequests = [REQUEST];
      controller.scriptCommitPairing({ pending: true });
      try {
        await renderAndCompareCodes(controller);
        await pollTick();
        const before = controller.calls.filter((call) => call.method === 'pollApproval').length;
        expect(before).toBeGreaterThan(0);

        act(() => controller.setStatus('needs_reauth'));
        await flush();
        expect(screen.queryByTestId('pairing-request-card')).not.toBeInTheDocument();

        await pollTick();
        await pollTick();

        expect(controller.calls.filter((call) => call.method === 'pollApproval')).toHaveLength(
          before
        );
      } finally {
        vi.useRealTimers();
      }
    });

    // macOS emits 'syncing' on routine cycles, and a tick mid-confirmation must not erase the SAS.
    it('keeps the pending card through a syncing tick', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.pairingRequests = [REQUEST];
      controller.scriptCommitPairing({ pending: true });
      controller.scriptPollApproval({ kind: 'confirm', sas: '391554' });
      try {
        await renderAndCompareCodes(controller);
        await pollTick();
        expect(screen.getByTestId('pairing-request-sas')).toHaveTextContent('391 554');

        act(() => controller.setStatus('syncing'));
        await flush();
        expect(screen.getByTestId('pairing-request-sas')).toHaveTextContent('391 554');

        act(() => controller.setStatus('active'));
        await flush();
        expect(screen.getByTestId('pairing-request-sas')).toHaveTextContent('391 554');
        expect(screen.getByRole('button', { name: 'Approve' })).toBeEnabled();
      } finally {
        vi.useRealTimers();
      }
    });

    it('keeps the card for another try when approvePairing answers false', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.pairingRequests = [REQUEST];
      controller.scriptCommitPairing({ pending: true });
      controller.scriptPollApproval({ kind: 'confirm', sas: '391554' });
      controller.scriptApprovePairing(false);
      try {
        await renderAndCompareCodes(controller);
        await pollTick();

        fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
        await flush();

        expect(toastError).toHaveBeenCalledWith(PAIRING_APPROVE_FAILED);
        expect(screen.getByTestId('pairing-request-sas')).toHaveTextContent('391 554');
        expect(screen.getByRole('button', { name: 'Approve' })).toBeEnabled();
      } finally {
        vi.useRealTimers();
      }
    });

    it('keeps the code on screen, with both buttons disabled, while approve is in flight', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.pairingRequests = [REQUEST];
      controller.scriptCommitPairing({ pending: true });
      controller.scriptPollApproval({ kind: 'confirm', sas: '391554' });
      controller.deferNextApprovePairing();
      try {
        await renderAndCompareCodes(controller);
        await pollTick();

        fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
        await flush();

        expect(screen.getByTestId('pairing-request-sas')).toHaveTextContent('391 554');
        expect(screen.getByRole('button', { name: 'Approve' })).toBeDisabled();
        expect(screen.getByRole('button', { name: 'Deny' })).toBeDisabled();

        await act(async () => {
          controller.resolveApprovePairing(true);
        });
        expect(screen.queryByTestId('pairing-request-card')).not.toBeInTheDocument();
      } finally {
        vi.useRealTimers();
      }
    });

    it('pauses the approval poll while a deny from the waiting step is in flight', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.pairingRequests = [REQUEST];
      controller.scriptCommitPairing({ pending: true });
      controller.deferNextDenyPairing();
      try {
        await renderAndCompareCodes(controller);
        fireEvent.click(screen.getByRole('button', { name: 'Deny' }));
        await flush();
        const before = controller.calls.filter((call) => call.method === 'pollApproval').length;

        await pollTick();

        expect(controller.calls.filter((call) => call.method === 'pollApproval')).toHaveLength(
          before
        );
        expect(screen.getByText(PAIRING_REQUEST_WAITING)).toBeInTheDocument();
        expect(screen.getByRole('button', { name: 'Deny' })).toBeDisabled();
      } finally {
        vi.useRealTimers();
      }
    });

    it('resumes the approval poll when a deny from the waiting step fails', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.pairingRequests = [REQUEST];
      controller.scriptCommitPairing({ pending: true });
      controller.scriptPollApproval({ kind: 'confirm', sas: '391554' });
      controller.failNext('denyPairing');
      try {
        await renderAndCompareCodes(controller);
        fireEvent.click(screen.getByRole('button', { name: 'Deny' }));
        await flush();
        expect(toastError).toHaveBeenCalledWith(PAIRING_DENY_FAILED);
        expect(screen.getByRole('button', { name: 'Deny' })).toBeEnabled();

        await pollTick();

        expect(screen.getByTestId('pairing-request-sas')).toHaveTextContent('391 554');
      } finally {
        vi.useRealTimers();
      }
    });

    it('keeps the card for another try when approvePairing throws', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.pairingRequests = [REQUEST];
      controller.scriptCommitPairing({ pending: true });
      controller.scriptPollApproval({ kind: 'confirm', sas: '391554' });
      controller.failNext('approvePairing');
      try {
        await renderAndCompareCodes(controller);
        await pollTick();

        fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
        await flush();

        expect(toastError).toHaveBeenCalledWith(PAIRING_APPROVE_FAILED);
        expect(screen.getByTestId('pairing-request-sas')).toHaveTextContent('391 554');
        expect(screen.getByRole('button', { name: 'Approve' })).toBeEnabled();
      } finally {
        vi.useRealTimers();
      }
    });

    it('keeps the card for another try when denyPairing throws', async () => {
      const user = userEvent.setup();
      const controller = new FakeSyncController();
      controller.pairingRequests = [REQUEST];
      controller.failNext('denyPairing');
      renderSection(controller);
      act(() => controller.setStatus('active'));
      await screen.findByTestId('pairing-request-card');

      await user.click(screen.getByRole('button', { name: 'Deny' }));

      await waitFor(() => expect(toastError).toHaveBeenCalledWith(PAIRING_DENY_FAILED));
      expect(screen.getByTestId('pairing-request-card')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Deny' })).toBeEnabled();
      expect(screen.getByRole('button', { name: COMPARE_CODES })).toBeEnabled();
    });

    it('calls approvePairing with the id and removes the card', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      controller.pairingRequests = [REQUEST];
      controller.scriptCommitPairing({ pending: true });
      controller.scriptPollApproval({ kind: 'confirm', sas: '391554' });
      try {
        await renderAndCompareCodes(controller);
        await pollTick();
        expect(screen.getByTestId('pairing-request-sas')).toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Approve' }));
        await flush();

        expect(controller.calls).toContainEqual({
          method: 'approvePairing',
          args: [REQUEST.id],
        });
        expect(screen.queryByTestId('pairing-request-card')).not.toBeInTheDocument();
      } finally {
        vi.useRealTimers();
      }
    });

    it('calls denyPairing and removes the card', async () => {
      const user = userEvent.setup();
      const controller = new FakeSyncController();
      controller.pairingRequests = [REQUEST];
      renderSection(controller);
      act(() => controller.setStatus('active'));
      await screen.findByTestId('pairing-request-card');

      await user.click(screen.getByRole('button', { name: 'Deny' }));

      await waitFor(() =>
        expect(controller.calls).toContainEqual({ method: 'denyPairing', args: [REQUEST.id] })
      );
      expect(screen.queryByTestId('pairing-request-card')).not.toBeInTheDocument();
    });

    it('removes the card when commitPairing answers null (another device won or it expired)', async () => {
      const user = userEvent.setup();
      const controller = new FakeSyncController();
      controller.pairingRequests = [REQUEST];
      controller.scriptCommitPairing(null);
      renderSection(controller);
      act(() => controller.setStatus('active'));
      await screen.findByTestId('pairing-request-card');

      await compareCodes(user);

      await waitFor(() =>
        expect(screen.queryByTestId('pairing-request-card')).not.toBeInTheDocument()
      );
    });

    // A section left polling after it is gone keeps asking the server on behalf of nobody.
    it('stops polling for requests once the section is unmounted', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      try {
        const { unmount } = renderSection(controller);
        act(() => controller.setStatus('active'));
        await flush();
        const before = controller.calls.filter(
          (call) => call.method === 'listPairingRequests'
        ).length;
        expect(before).toBeGreaterThan(0);

        unmount();
        await pollTick();
        await pollTick();

        expect(
          controller.calls.filter((call) => call.method === 'listPairingRequests')
        ).toHaveLength(before);
      } finally {
        vi.useRealTimers();
      }
    });

    // A slow listPairingRequests() must not have the next tick stack a second call on top of it.
    it('does not stack a poll on top of one still in flight', async () => {
      vi.useFakeTimers();
      const controller = new FakeSyncController();
      const callCount = () =>
        controller.calls.filter((call) => call.method === 'listPairingRequests').length;
      try {
        controller.deferNextListPairingRequests();
        renderSection(controller);
        act(() => controller.setStatus('active'));
        await flush();
        expect(callCount()).toBe(1);

        await pollTick();
        await pollTick();
        expect(callCount()).toBe(1);

        act(() => controller.resolveListPairingRequests([]));
        await flush();
        await pollTick();
        expect(callCount()).toBe(2);
      } finally {
        vi.useRealTimers();
      }
    });
  });
});
