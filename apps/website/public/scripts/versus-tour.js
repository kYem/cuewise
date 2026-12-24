// Pins the tour and swaps its moment as the page scrolls. Without this script the moments stack.
for (const tour of document.querySelectorAll('[data-tour]')) {
  const moments = [...tour.querySelectorAll('[data-moment]')];
  const buttons = [...tour.querySelectorAll('[data-go]')];
  const roomy = matchMedia('(min-width: 1000px) and (min-height: 620px)');
  let current = 0;

  const show = (index) => {
    if (index === current) {
      return;
    }
    current = index;
    moments.forEach((moment, i) => {
      moment.classList.toggle('is-on', i === index);
    });
    buttons.forEach((button, i) => {
      button.setAttribute('aria-pressed', i === index ? 'true' : 'false');
    });
  };

  const travel = () => tour.offsetHeight - tour.firstElementChild.offsetHeight;

  const onScroll = () => {
    if (!tour.classList.contains('is-pinned')) {
      return;
    }
    const progress = Math.min(Math.max(-tour.getBoundingClientRect().top / travel(), 0), 0.999);
    show(Math.floor(progress * moments.length));
  };

  const apply = () => {
    tour.classList.toggle('is-pinned', roomy.matches);
    tour.style.setProperty('--moments', String(moments.length));
    if (!roomy.matches) {
      moments.forEach((moment) => {
        moment.classList.add('is-on');
      });
      current = -1;
      return;
    }
    current = -1;
    onScroll();
  };

  for (const button of buttons) {
    button.addEventListener('click', () => {
      const index = Number(button.dataset.go);
      const top = tour.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({ top: top + (travel() * (index + 0.1)) / moments.length });
    });
  }
  roomy.addEventListener('change', apply);
  window.addEventListener('scroll', onScroll, { passive: true });
  apply();
}
