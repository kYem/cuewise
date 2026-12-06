export const INBOX_CHECK_MESSAGE = 'inbox-check-now';

export function isInboxCheckMessage(msg: unknown): boolean {
  return (
    typeof msg === 'object' &&
    msg !== null &&
    (msg as { type?: unknown }).type === INBOX_CHECK_MESSAGE
  );
}

/** The page asks the background's watcher, which owns polling, to look now. */
export async function requestBackgroundInboxCheck(): Promise<void> {
  await chrome.runtime.sendMessage({ type: INBOX_CHECK_MESSAGE });
}
