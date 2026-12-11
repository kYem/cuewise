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

import { openInboxNotification } from './inbox-notification-click';

beforeEach(() => {
  vi.clearAllMocks();
});

describe('openInboxNotification', () => {
  it('opens the email a clicked notification points at', async () => {
    urlMock.mockResolvedValue('https://resend.com/emails/e1');

    await openInboxNotification('inbox:resend:e1', []);

    expect(openMock).toHaveBeenCalledExactlyOnceWith('https://resend.com/emails/e1');
    expect(invokeMock).not.toHaveBeenCalled();
  });

  it('brings Cuewise forward when the notification points at nothing outside it', async () => {
    urlMock.mockResolvedValue(null);

    await openInboxNotification('inbox:resend:reauth', []);

    expect(invokeMock).toHaveBeenCalledExactlyOnceWith('reveal_main_window');
    expect(openMock).not.toHaveBeenCalled();
  });

  it('brings Cuewise forward instead of handing a non-web URL to the OS', async () => {
    urlMock.mockResolvedValue('file:///etc/passwd');

    await openInboxNotification('inbox:resend:e1', []);

    expect(openMock).not.toHaveBeenCalled();
    expect(invokeMock).toHaveBeenCalledExactlyOnceWith('reveal_main_window');
  });

  it('leaves a click on any other notification alone', async () => {
    await openInboxNotification('reminder-1', []);

    expect(urlMock).not.toHaveBeenCalled();
    expect(openMock).not.toHaveBeenCalled();
    expect(invokeMock).not.toHaveBeenCalled();
  });
});
