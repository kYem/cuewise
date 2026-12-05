import { describe, expect, it, vi } from 'vitest';
import { createResendInboxSource } from './resend-inbox-source';

function rejecting(code: string) {
  return createResendInboxSource({
    listResendEmails: vi.fn(async () => {
      throw Object.assign(new Error(code), { code });
    }),
  });
}

describe('createResendInboxSource', () => {
  it('reads as not connected while there is no Cuewise session', async () => {
    expect(await rejecting('invalid_token').list()).toEqual({ kind: 'not-connected' });
  });

  it('asks for a new key once Resend dropped the stored one', async () => {
    expect(await rejecting('provider_reauth_required').list()).toEqual({ kind: 'reauth' });
  });

  it('passes other faults through for the next wake to retry', async () => {
    await expect(rejecting('server_error').list()).rejects.toThrow('server_error');
  });
});
