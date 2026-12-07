import { logger } from '@cuewise/shared';

/** A page busy running its own script answers only once it is done, while the popup waits blank. */
export const SELECTION_TIMEOUT_MS = 250;

async function injectSelectionRead(tabId: number, frameId?: number): Promise<string> {
  try {
    const [injection] = await chrome.scripting.executeScript({
      target: frameId === undefined ? { tabId } : { tabId, frameIds: [frameId] },
      injectImmediately: true,
      func: () => String(getSelection()),
    });
    return typeof injection?.result === 'string' ? injection.result : '';
  } catch (error) {
    logger.debug('Could not read the page selection', { error });
    return '';
  }
}

/**
 * The DOM selection keeps the line breaks `selectionText` collapses. Empty when the page cannot be
 * scripted (chrome://, the PDF viewer, the Web Store), the selection is inside a form field, or
 * the page does not answer in time.
 */
export async function readPageSelection(tabId: number, frameId?: number): Promise<string> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<string>((resolve) => {
    timer = setTimeout(() => resolve(''), SELECTION_TIMEOUT_MS);
  });
  try {
    return await Promise.race([injectSelectionRead(tabId, frameId), timeout]);
  } finally {
    clearTimeout(timer);
  }
}
