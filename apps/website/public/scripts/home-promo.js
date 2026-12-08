(() => {
  const stage = document.querySelector('[data-promo]');
  const frame = stage?.querySelector('iframe');
  if (!stage || !frame) {
    return;
  }
  const buttons = [...stage.querySelectorAll('button[data-at]')];
  const starts = buttons.map((button) => Number(button.dataset.at));

  const holder = frame.parentElement;
  new ResizeObserver(([entry]) => {
    holder.style.setProperty('--promo-scale', String(entry.contentRect.width / 1920));
  }).observe(holder);

  let visible = true;
  const sendVisibility = () => {
    frame.contentWindow?.postMessage({ type: 'promo-visible', visible }, '/');
  };
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sendVisibility();
  }).observe(stage);
  frame.addEventListener('load', sendVisibility);

  const mark = (t) => {
    let active = 0;
    starts.forEach((start, i) => {
      if (t >= start - 0.05) {
        active = i;
      }
    });
    if (buttons[active].getAttribute('aria-pressed') === 'true') {
      return;
    }
    for (const [i, button] of buttons.entries()) {
      button.setAttribute('aria-pressed', String(i === active));
    }
    // On phones the dock scrolls sideways; keep the playing chapter in view without moving the page.
    const dock = buttons[active].parentElement;
    if (dock.scrollWidth > dock.clientWidth) {
      const box = buttons[active].getBoundingClientRect();
      const offset = box.left - dock.getBoundingClientRect().left;
      dock.scrollTo({
        left: dock.scrollLeft + offset - (dock.clientWidth - box.width) / 2,
        behavior: 'smooth',
      });
    }
  };

  for (const button of buttons) {
    button.addEventListener('click', () => {
      const t = Number(button.dataset.at);
      frame.contentWindow?.postMessage({ type: 'promo-seek', t }, '/');
      mark(t);
    });
  }
  window.addEventListener('message', (event) => {
    if (event.source === frame.contentWindow && event.data?.type === 'promo-time') {
      mark(Number(event.data.t));
    }
  });
})();
