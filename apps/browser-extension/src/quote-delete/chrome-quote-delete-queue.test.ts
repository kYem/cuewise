import { logger } from '@cuewise/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ChromeQuoteDeleteQueue } from './chrome-quote-delete-queue';
import { QUOTE_DELETE_CLAIM } from './quote-delete-messages';

const PARKED = { ok: true };

const runtime = {
  sendMessage: vi.fn((_message: unknown): Promise<unknown> => Promise.resolve(PARKED)),
};

function claimMessagesSent(): unknown[] {
  return runtime.sendMessage.mock.calls
    .map(([message]) => message)
    .filter((message) => (message as { type: string }).type === QUOTE_DELETE_CLAIM);
}

beforeEach(() => {
  (chrome as unknown as { runtime: typeof runtime }).runtime = runtime;
  runtime.sendMessage.mockReset();
  runtime.sendMessage.mockResolvedValue(PARKED);
  vi.spyOn(logger, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('ChromeQuoteDeleteQueue', () => {
  it('passes on the worker answer for a parked delete', async () => {
    const queue = new ChromeQuoteDeleteQueue();
    queue.schedule('k', ['a'], 1);
    runtime.sendMessage.mockResolvedValueOnce({ claimed: false });

    await expect(queue.claim('k')).resolves.toBe(false);
  });

  it.each([
    ['the worker failed to park it', () => runtime.sendMessage.mockResolvedValueOnce(undefined)],
    [
      'the worker was unreachable',
      () => runtime.sendMessage.mockRejectedValueOnce(new Error('gone')),
    ],
  ])('keeps the delete on the page when %s', async (_case, failParking) => {
    failParking();
    const queue = new ChromeQuoteDeleteQueue();
    queue.schedule('k', ['a'], 1);

    await expect(queue.claim('k')).resolves.toBe(true);
    expect(claimMessagesSent()).toEqual([]);
  });

  it('keeps a delete it never parked on the page', async () => {
    await expect(new ChromeQuoteDeleteQueue().claim('unknown')).resolves.toBe(true);
    expect(claimMessagesSent()).toEqual([]);
  });

  it('rejects when the worker does not answer the claim of a parked delete', async () => {
    const queue = new ChromeQuoteDeleteQueue();
    queue.schedule('k', ['a'], 1);
    runtime.sendMessage.mockResolvedValueOnce(undefined);

    await expect(queue.claim('k')).rejects.toThrow(/did not answer/);
  });
});
