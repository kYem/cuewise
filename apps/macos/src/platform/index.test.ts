import { NotificationBlockedError } from '@cuewise/shared';
import { invoke } from '@tauri-apps/api/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn() }));

import { TauriNotifier, WebNotifier } from './index';

const invokeMock = vi.mocked(invoke);

beforeEach(() => {
  vi.resetAllMocks();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('TauriNotifier.permission', () => {
  it.each(['granted', 'denied', 'unknown'] as const)(
    'reports %s as the core does',
    async (permission) => {
      invokeMock.mockResolvedValue(permission);

      expect(await new TauriNotifier().permission()).toBe(permission);
      expect(invokeMock).toHaveBeenCalledWith('notification_permission');
    }
  );
});

describe('TauriNotifier.notify', () => {
  const reminder = { id: 'reminder-1', title: 'T', body: 'B' };

  it('sends with its id, so a newer one replaces the delivered one', async () => {
    invokeMock.mockResolvedValue(undefined);

    await new TauriNotifier().notify(reminder);

    expect(invokeMock).toHaveBeenCalledWith('show_notification', reminder);
  });

  it('rejects as blocked when the user has refused notifications', async () => {
    invokeMock.mockRejectedValue({
      kind: 'notifications_blocked',
      message: 'the user has refused notifications',
    });

    await expect(new TauriNotifier().notify(reminder)).rejects.toBeInstanceOf(
      NotificationBlockedError
    );
  });

  it('rejects with the reason when macOS does not accept the notification', async () => {
    const refusal = {
      kind: 'notifications_unavailable',
      message: 'notifications need the app bundle',
    };
    invokeMock.mockRejectedValue(refusal);

    await expect(new TauriNotifier().notify(reminder)).rejects.toMatchObject({ cause: refusal });
  });
});

describe('TauriNotifier.clear', () => {
  it('removes the notification with that id', async () => {
    await new TauriNotifier().clear('reminder-1');

    expect(invokeMock).toHaveBeenCalledWith('clear_notification', { id: 'reminder-1' });
  });
});

function stubNotification(permission: 'granted' | 'denied' | 'default'): void {
  const mock = vi.fn();
  (mock as unknown as { permission: string }).permission = permission;
  vi.stubGlobal('Notification', mock);
}

describe('WebNotifier.notify', () => {
  it('delivers through the web API when permission is granted', async () => {
    stubNotification('granted');

    await new WebNotifier().notify({ id: 'reminder-1', title: 'T', body: 'B' });

    expect(vi.mocked(Notification)).toHaveBeenCalledWith('T', { body: 'B', tag: 'reminder-1' });
  });

  it('delivers nothing and rejects as blocked when permission is not granted', async () => {
    stubNotification('default');

    await expect(
      new WebNotifier().notify({ id: 'reminder-1', title: 'T', body: 'B' })
    ).rejects.toBeInstanceOf(NotificationBlockedError);
    expect(vi.mocked(Notification)).not.toHaveBeenCalled();
  });
});

describe('WebNotifier.permission', () => {
  it.each([
    ['granted', 'granted'],
    ['denied', 'denied'],
    ['default', 'unknown'],
  ] as const)('maps the web permission %s to %s', async (web, expected) => {
    stubNotification(web);

    expect(await new WebNotifier().permission()).toBe(expected);
  });

  it('reports unknown where there is no Notification API', async () => {
    vi.stubGlobal('Notification', undefined);

    expect(await new WebNotifier().permission()).toBe('unknown');
  });
});
