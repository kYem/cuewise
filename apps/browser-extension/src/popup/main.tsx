// Loaded after the page, so Chrome opens the popup on popup.html's static shell.
import('./popup-app').catch((error: unknown) => {
  const shell = document.getElementById('shell');
  if (shell) {
    shell.textContent = 'Cuewise could not load. Reopen to try again.';
  }
  throw error;
});
