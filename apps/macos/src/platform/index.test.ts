import { logger, NotificationBlockedError } from '@cuewise/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const isPermissionGrantedMock = vi.fn<() => Promise<boolean>>();
const requestPermissionMock = vi.fn<() => Promise<'granted' | 'denied' | 'default'>>();
const sendNotificationMock = vi.fn();
type ActionHandler = (event: {
  actionId: string;
  inputValue: string | null;
  notification: { id: number } | null;
}) => Promise<void>;
const actionHandlers: ActionHandler[] = [];
const unregisterMock = vi.fn(async () => {});

vi.mock('@tauri-apps/plugin-notification', () => ({
  isPermissionGranted: () => isPermissionGrantedMock(),
  requestPermission: () => requestPermissionMock(),
  sendNotification: (options: unknown) => sendNotificationMock(options),
  onAction: async (handler: ActionHandler) => {
    actionHandlers.push(handler);
    return { unregister: unregisterMock };
  },
}));
vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));
vi.mock('@tauri-apps/api/event', () => ({ listen: vi.fn() }));

import { TauriNotifier, WebNotifier } from './index';

beforeEach(() => {
  vi.clearAllMocks();
  actionHandlers.length = 0;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('TauriNotifier.permission', () => {
  it('reports granted when the plugin has permission', async () => {
    isPermissionGrantedMock.mockResolvedValue(true);

    expect(await new TauriNotifier().permission()).toBe('granted');
  });

  it('reports unknown, never denied, when the plugin has no permission', async () => {
    isPermissionGrantedMock.mockResolvedValue(false);

    expect(await new TauriNotifier().permission()).toBe('unknown');
  });
});

describe('TauriNotifier.notify', () => {
  it('sends without asking when permission is already granted', async () => {
    isPermissionGrantedMock.mockResolvedValue(true);

    await new TauriNotifier().notify({ id: 'reminder-1', title: 'T', body: 'B' });

    expect(requestPermissionMock).not.toHaveBeenCalled();
    expect(sendNotificationMock).toHaveBeenCalledWith({
      id: expect.any(Number),
      title: 'T',
      body: 'B',
    });
  });

  it('asks for permission once when it is missing, then sends', async () => {
    isPermissionGrantedMock.mockResolvedValue(false);
    requestPermissionMock.mockResolvedValue('granted');

    await new TauriNotifier().notify({ id: 'reminder-1', title: 'T', body: 'B' });

    expect(requestPermissionMock).toHaveBeenCalledOnce();
    expect(sendNotificationMock).toHaveBeenCalledWith({
      id: expect.any(Number),
      title: 'T',
      body: 'B',
    });
  });

  it('sends nothing and rejects as blocked when permission is refused', async () => {
    isPermissionGrantedMock.mockResolvedValue(false);
    requestPermissionMock.mockResolvedValue('denied');

    await expect(
      new TauriNotifier().notify({ id: 'reminder-1', title: 'T', body: 'B' })
    ).rejects.toBeInstanceOf(NotificationBlockedError);
    expect(sendNotificationMock).not.toHaveBeenCalled();
  });
});

function sentNumber(call: number): number {
  const sent = sendNotificationMock.mock.calls[call];
  expect(sent).toBeDefined();
  return (sent?.[0] as { id: number } | undefined)?.id ?? -1;
}

async function tap(number: number | null, actionId = 'tap'): Promise<void> {
  await Promise.all(
    actionHandlers.map((handler) =>
      handler({ actionId, inputValue: null, notification: number === null ? null : { id: number } })
    )
  );
}

describe('TauriNotifier.listenForClicks', () => {
  beforeEach(() => {
    isPermissionGrantedMock.mockResolvedValue(true);
  });

  it('hands a clicked notification its own id', async () => {
    const notifier = new TauriNotifier();
    const clicked = vi.fn();
    await notifier.listenForClicks(clicked);
    await notifier.notify({ id: 'inbox:resend:a', title: 'A', body: '' });
    await notifier.notify({ id: 'inbox:resend:b', title: 'B', body: '' });

    await tap(sentNumber(1));

    expect(clicked).toHaveBeenCalledExactlyOnceWith('inbox:resend:b');
  });

  it('ignores an action other than a click on the notification', async () => {
    const notifier = new TauriNotifier();
    const clicked = vi.fn();
    await notifier.listenForClicks(clicked);
    await notifier.notify({ id: 'inbox:resend:a', title: 'A', body: '' });

    await tap(sentNumber(0), 'snooze');

    expect(clicked).not.toHaveBeenCalled();
  });

  it('hands null for a click it cannot match to a notification it sent', async () => {
    const notifier = new TauriNotifier();
    const clicked = vi.fn();
    await notifier.listenForClicks(clicked);

    await tap(null);
    await tap(99);

    expect(clicked.mock.calls).toEqual([[null], [null]]);
  });

  it('matches each notification to its id for its first click only', async () => {
    const notifier = new TauriNotifier();
    const clicked = vi.fn();
    await notifier.listenForClicks(clicked);
    await notifier.notify({ id: 'inbox:resend:a', title: 'A', body: '' });

    await tap(sentNumber(0));
    await tap(sentNumber(0));

    expect(clicked.mock.calls).toEqual([['inbox:resend:a'], [null]]);
  });

  it('logs a failing handler instead of passing the failure to the plugin', async () => {
    const notifier = new TauriNotifier();
    const logged = vi.spyOn(logger, 'error').mockImplementation(() => {});
    await notifier.listenForClicks(async () => {
      throw new Error('open failed');
    });
    await notifier.notify({ id: 'inbox:resend:a', title: 'A', body: '' });

    await expect(tap(sentNumber(0))).resolves.toBeUndefined();
    expect(logged).toHaveBeenCalledOnce();
  });

  it('forgets the oldest notification once a hundred newer ones were sent', async () => {
    const notifier = new TauriNotifier();
    const clicked = vi.fn();
    await notifier.listenForClicks(clicked);
    for (let n = 0; n <= 100; n++) {
      await notifier.notify({ id: `inbox:resend:${n}`, title: 'T', body: '' });
    }

    await tap(sentNumber(0));
    await tap(sentNumber(100));

    expect(clicked.mock.calls).toEqual([[null], ['inbox:resend:100']]);
  });

  it('stops listening when disposed', async () => {
    const dispose = await new TauriNotifier().listenForClicks(vi.fn());

    dispose();

    expect(unregisterMock).toHaveBeenCalledOnce();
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
