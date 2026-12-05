import { afterEach, describe, expect, it, vi } from 'vitest';
import { isNotionEnabled, isResendInboxEnabled } from './feature-flags';

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('isNotionEnabled', () => {
  it('is off when no client id was supplied', () => {
    vi.stubEnv('VITE_NOTION_CLIENT_ID', '');

    expect(isNotionEnabled()).toBe(false);
  });

  it('is off for a client id that is only whitespace', () => {
    vi.stubEnv('VITE_NOTION_CLIENT_ID', '  ');

    expect(isNotionEnabled()).toBe(false);
  });

  it('is on once a client id is supplied', () => {
    vi.stubEnv('VITE_NOTION_CLIENT_ID', 'test-client-id');

    expect(isNotionEnabled()).toBe(true);
  });
});

describe('isResendInboxEnabled', () => {
  it('is on only when VITE_RESEND_INBOX is true', () => {
    vi.stubEnv('VITE_RESEND_INBOX', 'true');

    expect(isResendInboxEnabled()).toBe(true);
  });

  it('is off when VITE_RESEND_INBOX is unset', () => {
    vi.stubEnv('VITE_RESEND_INBOX', '');

    expect(isResendInboxEnabled()).toBe(false);
  });
});
