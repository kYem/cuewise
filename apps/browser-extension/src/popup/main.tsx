// Chrome shows the popup only once its document has loaded, and the app's stylesheets, fonts and
// preloads would all hold that load back. Waiting for it lets the static shell show first.
window.addEventListener(
  'load',
  () => {
    import('./popup-app').catch((error: unknown) => {
      const shell = document.getElementById('shell');
      if (shell) {
        shell.textContent = 'Cuewise could not load. Reopen to try again.';
      }
      throw error;
    });
  },
  { once: true }
);
