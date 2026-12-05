import { describe, expect, it } from 'vitest';
import {
  apiProblem,
  fakeResendApi,
} from '../components/settings/__fixtures__/resend-inbox-settings.fixtures';
import { createResendInboxSource } from './resend-inbox-source';

function rejecting(code: string) {
  const api = fakeResendApi();
  api.listResendEmails.mockRejectedValue(apiProblem(code));
  return createResendInboxSource(api);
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
