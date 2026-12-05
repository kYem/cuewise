import type { ResendInboxStatus } from '@cuewise/app';
import { INBOX_STATE_KEY, type InboxWatchState } from './inbox-watcher';
import type { InboxEmailNotice } from './resend-api';

// chrome.storage.local, never the synced store: the key is a full-access credential for the
// user's Resend account and stays on this device.
export const RESEND_INBOX_KEY = 'resendInbox';

export interface ResendInboxConfig {
  apiKey: string;
  rejected: boolean;
}

export async function readResendInbox(): Promise<ResendInboxConfig | undefined> {
  const stored = await chrome.storage.local.get(RESEND_INBOX_KEY);
  return stored[RESEND_INBOX_KEY] as ResendInboxConfig | undefined;
}

export async function resendInboxStatus(): Promise<ResendInboxStatus> {
  const config = await readResendInbox();
  if (config === undefined) {
    return 'disconnected';
  }
  return config.rejected ? 'rejected' : 'connected';
}

/** Stores a checked key with what the inbox already holds, so none of it is announced as new. */
export async function saveResendInbox(apiKey: string, existing: InboxEmailNotice[]): Promise<void> {
  const baseline: InboxWatchState = { seen: existing.map((email) => email.id), links: {} };
  const config: ResendInboxConfig = { apiKey, rejected: false };
  await chrome.storage.local.set({ [RESEND_INBOX_KEY]: config, [INBOX_STATE_KEY]: baseline });
}

export async function markResendKeyRejected(): Promise<void> {
  const config = await readResendInbox();
  if (config !== undefined) {
    await chrome.storage.local.set({ [RESEND_INBOX_KEY]: { ...config, rejected: true } });
  }
}

export async function clearResendInbox(): Promise<void> {
  await chrome.storage.local.remove([RESEND_INBOX_KEY, INBOX_STATE_KEY]);
}

export async function readInboxWatchState(): Promise<InboxWatchState | undefined> {
  const stored = await chrome.storage.local.get(INBOX_STATE_KEY);
  return stored[INBOX_STATE_KEY] as InboxWatchState | undefined;
}

export async function writeInboxWatchState(state: InboxWatchState): Promise<void> {
  await chrome.storage.local.set({ [INBOX_STATE_KEY]: state });
}
