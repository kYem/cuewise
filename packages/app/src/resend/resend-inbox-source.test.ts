import { describe, expect, it, vi } from 'vitest';
import { InboxReauthRequiredError } from '../inbox/inbox-source';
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
    expect(await rejecting('invalid_token').list()).toBeNull();
  });

  it('asks for a new key once Resend dropped the stored one', async () => {
    await expect(rejecting('provider_reauth_required').list()).rejects.toBeInstanceOf(
      InboxReauthRequiredError
    );
  });

  it('passes other faults through for the next wake to retry', async () => {
    await expect(rejecting('server_error').list()).rejects.toThrow('server_error');
  });
});
