import { logger } from '@cuewise/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { isInboxChimeMessage, playInboxChime } from './inbox-chime';

const offscreen = {
  createDocument: vi.fn(async () => {}),
  Reason: { AUDIO_PLAYBACK: 'AUDIO_PLAYBACK' },
};
const getContexts = vi.fn(async (): Promise<unknown[]> => []);
const sendMessage = vi.fn(async (): Promise<unknown> => ({ state: 'running', played: true }));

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
    await playInboxChime('bell');

    expect(offscreen.createDocument).toHaveBeenCalledWith(
      expect.objectContaining({ url: 'offscreen.html', reasons: ['AUDIO_PLAYBACK'] })
    );
    const message = sendMessage.mock.calls.at(0)?.at(0);
    expect(isInboxChimeMessage(message)).toBe(true);
    expect(message).toMatchObject({ sound: 'bell' });
  });

  it('reuses an offscreen page that is already open', async () => {
    getContexts.mockResolvedValueOnce([{ contextType: 'OFFSCREEN_DOCUMENT' }]);

    await playInboxChime('bell');

    expect(offscreen.createDocument).not.toHaveBeenCalled();
    expect(sendMessage).toHaveBeenCalledOnce();
  });

  it('opens one page for two chimes at once', async () => {
    await Promise.all([playInboxChime('bell'), playInboxChime('bell')]);

    expect(offscreen.createDocument).toHaveBeenCalledOnce();
    expect(sendMessage).toHaveBeenCalledTimes(2);
  });

  it('stays quiet in the log when the sound played', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {});

    await playInboxChime('bell');

    expect(warn).not.toHaveBeenCalled();
  });

  it('warns when the offscreen page could not play the sound', async () => {
    const warn = vi.spyOn(logger, 'warn').mockImplementation(() => {});
    sendMessage.mockResolvedValueOnce({ state: 'running', played: false });

    await playInboxChime('bell');

    expect(warn).toHaveBeenCalledOnce();
  });

  it('does nothing where the browser has no offscreen pages', async () => {
    Object.assign(chrome, { offscreen: undefined });

    await playInboxChime('bell');

    expect(sendMessage).not.toHaveBeenCalled();
  });
});
