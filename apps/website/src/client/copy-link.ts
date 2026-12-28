const COPIED_MS = 3000;

/** Copies this page's address, for a visitor on a phone to open on a computer. */
export function connectCopy(button: HTMLButtonElement) {
  const label = button.textContent ?? '';
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}${location.pathname}`);
      button.textContent = 'Copied. Paste it to yourself';
    } catch {
      button.textContent = location.host + location.pathname;
    }
    setTimeout(() => {
      button.textContent = label;
    }, COPIED_MS);
  });
}
