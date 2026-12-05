import { GmailAuthRequiredError, GmailConsentDeclinedError } from '@cuewise/app';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createChromeGmailAuth } from './chrome-gmail-auth';

type TokenResult = string | { token?: string } | undefined;

/** Answers getAuthToken with `result`, or fails it with Chrome's `lastError` message. */
function installIdentity(result: TokenResult, lastError?: string) {
  const runtime: { lastError?: { message: string } } = {};
  (chrome as unknown as { runtime: typeof runtime }).runtime = runtime;
  const getAuthToken = vi.fn((_details: unknown, callback: (value: TokenResult) => void) => {
    runtime.lastError = lastError === undefined ? undefined : { message: lastError };
    callback(result);
    runtime.lastError = undefined;
  });
  (chrome as unknown as { identity: unknown }).identity = { getAuthToken };
  return getAuthToken;
}

beforeEach(() => {
  (chrome as unknown as { identity?: unknown }).identity = undefined;
});

describe('createChromeGmailAuth', () => {
  it('reads the token from the newer result object', async () => {
    installIdentity({ token: 't' });

    await expect(createChromeGmailAuth().token(false)).resolves.toBe('t');
  });

  it('reads a bare-string token from older Chrome', async () => {
    installIdentity('t');

    await expect(createChromeGmailAuth().token(false)).resolves.toBe('t');
  });

  it('asks to reconnect when Chrome has no grant left', async () => {
    installIdentity(undefined, 'OAuth2 not granted or revoked.');

    await expect(createChromeGmailAuth().token(false)).rejects.toBeInstanceOf(
      GmailAuthRequiredError
    );
  });

  it('reads a closed consent window as declined', async () => {
    installIdentity(undefined, 'The user did not approve access.');

    await expect(createChromeGmailAuth().token(true)).rejects.toBeInstanceOf(
      GmailConsentDeclinedError
    );
  });

  it('asks to reconnect without the identity permission', async () => {
    await expect(createChromeGmailAuth().token(false)).rejects.toBeInstanceOf(
      GmailAuthRequiredError
    );
  });

  it('passes any other Chrome failure through as is', async () => {
    installIdentity(undefined, 'OAuth2 request failed: Connection failed');

    await expect(createChromeGmailAuth().token(false)).rejects.toThrow('Connection failed');
  });
});
