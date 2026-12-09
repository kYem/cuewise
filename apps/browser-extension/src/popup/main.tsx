function loadPopupApp(): void {
  import('./popup-app').catch((error: unknown) => {
    const shell = document.getElementById('shell');
    if (shell) {
      shell.textContent = 'Cuewise could not load. Reopen to try again.';
    }
    throw error;
  });
}

// Chrome shows the popup only once its document has loaded, and the app's stylesheets, fonts and
// preloads would all hold that load back. The dev server's loader can run this after load.
if (document.readyState === 'complete') {
  loadPopupApp();
} else {
  window.addEventListener('load', loadPopupApp, { once: true });
}
