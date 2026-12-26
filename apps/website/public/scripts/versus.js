// A hash link scrolls to a closed <details> but leaves it closed, so open it here.
const every = document.querySelector('#every-row details');
const openEveryRow = () => {
  if (every && location.hash === '#every-row') {
    every.open = true;
  }
};
addEventListener('hashchange', openEveryRow);
for (const link of document.querySelectorAll('a[href="#every-row"]')) {
  link.addEventListener('click', () => {
    if (every) {
      every.open = true;
    }
  });
}
openEveryRow();
