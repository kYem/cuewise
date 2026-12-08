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
  ])('keeps the delete on the page when %s and holds no record', async (_case, failParking) => {
    failParking();
    const queue = new ChromeQuoteDeleteQueue();
    queue.schedule('k', ['a'], 1);
    runtime.sendMessage.mockResolvedValueOnce({ claimed: false });

    await expect(queue.claim('k')).resolves.toBe(true);
  });

  it('takes back an unacked delete the worker stored before its reply was lost', async () => {
    runtime.sendMessage.mockRejectedValueOnce(new Error('port closed'));
    const queue = new ChromeQuoteDeleteQueue();
    queue.schedule('k', ['a'], 1);
    runtime.sendMessage.mockResolvedValueOnce({ claimed: true });

    await expect(queue.claim('k')).resolves.toBe(true);
    expect(claimMessagesSent()).toEqual([{ type: QUOTE_DELETE_CLAIM, key: 'k' }]);
  });

  it('keeps an unacked delete on the page when the worker cannot be asked', async () => {
    runtime.sendMessage.mockResolvedValueOnce(undefined);
    const queue = new ChromeQuoteDeleteQueue();
    queue.schedule('k', ['a'], 1);
    runtime.sendMessage.mockRejectedValueOnce(new Error('gone'));

    await expect(queue.claim('k')).resolves.toBe(true);
  });

  it('waits for the worker to park a delete before claiming it', async () => {
    let ack: (reply: unknown) => void = () => undefined;
    runtime.sendMessage.mockReturnValueOnce(
      new Promise((resolve) => {
        ack = resolve;
      })
    );
    const queue = new ChromeQuoteDeleteQueue();
    queue.schedule('k', ['a'], 1);
    runtime.sendMessage.mockResolvedValueOnce({ claimed: true });

    const claim = queue.claim('k');
    await Promise.resolve();
    expect(claimMessagesSent()).toEqual([]);
    ack(PARKED);

    await expect(claim).resolves.toBe(true);
    expect(claimMessagesSent()).toHaveLength(1);
  });

  it('rejects when the worker does not answer the claim of a parked delete', async () => {
    const queue = new ChromeQuoteDeleteQueue();
    queue.schedule('k', ['a'], 1);
    runtime.sendMessage.mockResolvedValueOnce(undefined);

    await expect(queue.claim('k')).rejects.toThrow(/did not answer/);
  });
});
