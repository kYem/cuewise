import { beforeEach, describe, expect, it, vi } from 'vitest';

const invokeMock = vi.fn(async (_cmd: string) => {});
const openMock = vi.fn(async (_url: string) => {});
const urlMock = vi.fn<() => Promise<string | null>>();

vi.mock('@tauri-apps/api/core', () => ({ invoke: (cmd: string) => invokeMock(cmd) }));
vi.mock('@tauri-apps/plugin-shell', () => ({ open: (url: string) => openMock(url) }));
vi.mock('@cuewise/app', () => ({
  isInboxNotification: (id: string) => id.startsWith('inbox:'),
  inboxNotificationUrl: () => urlMock(),
}));

import { openClickedNotification } from './inbox-notification-click';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('openClickedNotification', () => {
  it('opens the email a clicked notification points at', async () => {
    urlMock.mockResolvedValue('https://resend.com/emails/e1');

    await openClickedNotification('inbox:resend:e1', []);

    expect(openMock).toHaveBeenCalledExactlyOnceWith('https://resend.com/emails/e1');
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it('brings Cuewise forward when the notification points at nothing outside it', async () => {
    urlMock.mockResolvedValue(null);

    await openClickedNotification('inbox:resend:reauth', []);

    expect(invokeMock).toHaveBeenCalledExactlyOnceWith('reveal_main_window');
    expect(openMock).not.toHaveBeenCalled();
  });

  it('brings Cuewise forward instead of handing a non-web URL to the OS', async () => {
    urlMock.mockResolvedValue('file:///etc/passwd');

    await openClickedNotification('inbox:resend:e1', []);

    expect(openMock).not.toHaveBeenCalled();
    expect(invokeMock).toHaveBeenCalledExactlyOnceWith('reveal_main_window');
  });

  it('brings Cuewise forward when the browser cannot be opened', async () => {
    urlMock.mockResolvedValue('https://resend.com/emails/e1');
    openMock.mockRejectedValueOnce(new Error('no browser'));

    await openClickedNotification('inbox:resend:e1', []);

    expect(invokeMock).toHaveBeenCalledExactlyOnceWith('reveal_main_window');
  });

  it('brings Cuewise forward for a reminder or an unmatched click', async () => {
    await openClickedNotification('reminder-1', []);
    await openClickedNotification(null, []);

    expect(urlMock).not.toHaveBeenCalled();
    expect(invokeMock).toHaveBeenCalledTimes(2);
  });
});
