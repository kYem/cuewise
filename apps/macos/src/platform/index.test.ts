import { NotificationBlockedError } from '@cuewise/shared';
import { invoke } from '@tauri-apps/api/core';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn() }));

import { TauriNotifier, WebNotifier } from './index';

const invokeMock = vi.mocked(invoke);

function nativeCore(permission: 'granted' | 'denied' | 'unknown', grantOnRequest = false): void {
  invokeMock.mockImplementation(async (command: string) => {
    if (command === 'notification_permission') {
      return permission;
    }
    if (command === 'request_notification_permission') {
      return grantOnRequest;
    }
    return undefined;
  });
}

function commandsSent(): string[] {
  return invokeMock.mock.calls.map(([command]) => command);
}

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
      nativeCore(permission);

      expect(await new TauriNotifier().permission()).toBe(permission);
    }
  );
});

describe('TauriNotifier.notify', () => {
  const reminder = { id: 'reminder-1', title: 'T', body: 'B' };

  it('sends without asking when permission is already granted', async () => {
    nativeCore('granted');

    await new TauriNotifier().notify(reminder);

    expect(commandsSent()).toEqual(['notification_permission', 'show_notification']);
  });

  it('sends with its id, so a newer one replaces the delivered one', async () => {
    nativeCore('granted');

    await new TauriNotifier().notify(reminder);

    expect(invokeMock).toHaveBeenCalledWith('show_notification', reminder);
  });

  it('asks for permission once when it is unknown, then sends', async () => {
    nativeCore('unknown', true);

    await new TauriNotifier().notify(reminder);

    expect(commandsSent().filter((c) => c === 'request_notification_permission')).toHaveLength(1);
    expect(invokeMock).toHaveBeenCalledWith('show_notification', reminder);
  });

  it('sends nothing and rejects as blocked when the request is refused', async () => {
    nativeCore('unknown', false);

    await expect(new TauriNotifier().notify(reminder)).rejects.toBeInstanceOf(
      NotificationBlockedError
    );
    expect(commandsSent()).not.toContain('show_notification');
  });

  it('rejects as blocked without asking again when permission is denied', async () => {
    nativeCore('denied');

    await expect(new TauriNotifier().notify(reminder)).rejects.toBeInstanceOf(
      NotificationBlockedError
    );
    expect(commandsSent()).toEqual(['notification_permission']);
  });

  it('rejects with the reason when macOS does not accept the notification', async () => {
    const reason = 'Notifications are not allowed for this application';
    invokeMock.mockImplementation(async (command: string) => {
      if (command === 'show_notification') {
        throw reason;
      }
      return 'granted';
    });

    await expect(new TauriNotifier().notify(reminder)).rejects.toBe(reason);
  });

  it('rejects with the reason when the permission request fails', async () => {
    const reason = 'notifications need the app bundle';
    invokeMock.mockImplementation(async (command: string) => {
      if (command === 'request_notification_permission') {
        throw reason;
      }
      return 'unknown';
    });

    await expect(new TauriNotifier().notify(reminder)).rejects.toBe(reason);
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
