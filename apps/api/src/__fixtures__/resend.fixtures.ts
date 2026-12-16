import { vi } from 'vitest';
import { encryptSecret, sha256Hex } from '../crypto-utils';
import type { D1SyncStore } from '../d1-store';
import type { ResendFetch } from '../resend-client';
import { TEST_PROVIDER_KEY } from './notion.fixtures';

export const TEST_RESEND_REFRESH_TOKEN = 'resend-refresh-token';

/** Parks a Resend grant, refresh token and all, as its callback would. */
export async function mintParkedResendGrant(store: D1SyncStore): Promise<string> {
  const access = await encryptSecret('resend-access-token', TEST_PROVIDER_KEY);
  const refresh = await encryptSecret(TEST_RESEND_REFRESH_TOKEN, TEST_PROVIDER_KEY);
  return store.parkProviderGrant(
    'resend',
    {
      ...access,
      refreshCiphertext: refresh.ciphertext,
      refreshIv: refresh.iv,
      workspace: null,
      tokenFingerprint: await sha256Hex('resend-access-token'),
    },
    'c1'
  );
}

/** One received email as Resend's list endpoint answers it. */
export function resendEmail(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    to: ['support@cuewise.app'],
    from: `${id}@example.com`,
    created_at: '2026-12-05T12:00:00.000Z',
    subject: `Subject ${id}`,
    attachments: [],
    ...overrides,
  };
}

/** One inbox as Resend's inbox list answers it. */
export function resendInbox(address: string, unread = 0) {
  return { object: 'inbox', id: `inbox_${address}`, email_address: address, unread };
}

/** One thread as an inbox's thread list answers it. */
export function resendThread(id: string, overrides: Record<string, unknown> = {}) {
  return {
    id,
    subject: `Subject ${id}`,
    from: `${id}@example.com`,
    to: ['support@cuewise.app'],
    received_at: '2026-12-05T12:00:00.000Z',
    read: false,
    folder: 'inbox',
    ...overrides,
  };
}

/** A Resend stand-in answering by path; a path with no answer gets an empty list. */
export function resendRoutes(routes: Record<string, { status?: number; body: unknown }>) {
  return vi.fn<ResendFetch>(async (url) => {
    const path = new URL(url).pathname;
    const answer = routes[path] ?? { body: { data: [] } };
    return new Response(JSON.stringify(answer.body), { status: answer.status ?? 200 });
  });
}

/** A Resend stand-in answering every call with one status and body. */
export function resendAnswering(status: number, body: unknown = { data: [] }) {
  return vi.fn<ResendFetch>(
    async () => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status })
  );
}
