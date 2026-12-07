export const INBOX_CHECK_MESSAGE = 'inbox-check-now';
export const INBOX_POLL_SOON_MESSAGE = 'inbox-poll-soon';

function hasType(msg: unknown, type: string): boolean {
  return typeof msg === 'object' && msg !== null && (msg as { type?: unknown }).type === type;
}

export function isInboxCheckMessage(msg: unknown): boolean {
  return hasType(msg, INBOX_CHECK_MESSAGE);
}

export function isInboxPollSoonMessage(msg: unknown): boolean {
  return hasType(msg, INBOX_POLL_SOON_MESSAGE);
}

/** The page asks the background's watcher, which owns polling, to look now. */
export async function requestBackgroundInboxCheck(): Promise<void> {
  await chrome.runtime.sendMessage({ type: INBOX_CHECK_MESSAGE });
}

/** An open page hears `online` even while the worker sleeps; its message wakes the worker. */
export async function requestBackgroundInboxPollSoon(): Promise<void> {
  await chrome.runtime.sendMessage({ type: INBOX_POLL_SOON_MESSAGE });
}
