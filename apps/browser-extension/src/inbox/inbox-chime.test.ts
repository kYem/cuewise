import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isInboxChimeMessage, playInboxChime } from './inbox-chime';

const offscreen = {
  createDocument: vi.fn(async () => {}),
  Reason: { AUDIO_PLAYBACK: 'AUDIO_PLAYBACK' },
};
const getContexts = vi.fn(async (): Promise<unknown[]> => []);
const sendMessage = vi.fn(async (): Promise<unknown> => ({ state: 'running' }));

beforeEach(() => {
  vi.clearAllMocks();
  Object.assign(chrome, {
    offscreen,
    runtime: {
      ...chrome.runtime,
      getContexts,
      sendMessage,
      ContextType: { OFFSCREEN_DOCUMENT: 'OFFSCREEN_DOCUMENT' },
    },
  });
});

describe('playInboxChime', () => {
  it('opens the offscreen page and asks it to play', async () => {
    await playInboxChime();

    expect(offscreen.createDocument).toHaveBeenCalledWith(
      expect.objectContaining({ url: 'offscreen.html', reasons: ['AUDIO_PLAYBACK'] })
    );
    expect(isInboxChimeMessage(sendMessage.mock.calls.at(0)?.at(0))).toBe(true);
  });

  it('reuses an offscreen page that is already open', async () => {
    getContexts.mockResolvedValueOnce([{ contextType: 'OFFSCREEN_DOCUMENT' }]);

    await playInboxChime();

    expect(offscreen.createDocument).not.toHaveBeenCalled();
    expect(sendMessage).toHaveBeenCalledOnce();
  });

  it('opens one page for two chimes at once', async () => {
    await Promise.all([playInboxChime(), playInboxChime()]);

    expect(offscreen.createDocument).toHaveBeenCalledOnce();
    expect(sendMessage).toHaveBeenCalledTimes(2);
  });

  it('does nothing where the browser has no offscreen pages', async () => {
    Object.assign(chrome, { offscreen: undefined });

    await playInboxChime();

    expect(sendMessage).not.toHaveBeenCalled();
  });
});
