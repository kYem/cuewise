(() => {
  const stage = document.querySelector('[data-promo]');
  const frame = stage?.querySelector('iframe');
  if (!stage || !frame) {
    return;
  }
  const caption = stage.querySelector('[data-promo-caption]');
  const lines = [...stage.querySelectorAll('[data-promo-line]')];
  const buttons = [...stage.querySelectorAll('button[data-at]')];
  const starts = buttons.map((button) => Number(button.dataset.at));

  const playback = stage.querySelector('[data-playback]');
  playback.addEventListener('click', () => {
    frame.contentWindow?.postMessage({ type: 'promo-toggle' }, '/');
  });

  let visible = true;
  const sendVisibility = () => {
    frame.contentWindow?.postMessage({ type: 'promo-visible', visible }, '/');
  };
  const observer = new IntersectionObserver(([entry]) => {
    if (!frame.isConnected) {
      observer.disconnect();
      return;
    }
    visible = entry.isIntersecting;
    sendVisibility();
  });
  observer.observe(frame);
  frame.addEventListener('load', sendVisibility);

  const mark = (t, duration) => {
    let active = 0;
    starts.forEach((start, i) => {
      if (t >= start) {
        active = i;
      }
    });
    const chapter = buttons[active].dataset;
    const text = t >= Number(chapter.followAt) ? chapter.followCaption : chapter.caption;
    if (caption && caption.textContent !== text) {
      caption.textContent = text;
    }
    const end = starts[active + 1] ?? duration;
    const progress = (t - starts[active]) / (end - starts[active]);
    buttons[active].style.setProperty('--progress', String(progress));
    if (buttons[active].getAttribute('aria-pressed') === 'true') {
      return;
    }
    for (const [i, button] of buttons.entries()) {
      button.setAttribute('aria-pressed', String(i === active));
      if (i !== active) {
        button.style.setProperty('--progress', i < active ? '1' : '0');
      }
    }
    for (const [i, line] of lines.entries()) {
      line.toggleAttribute('data-on', i === active);
    }
  };

  for (const button of buttons) {
    button.addEventListener('click', () => {
      const t = Number(button.dataset.at);
      const still = Number(button.dataset.still);
      frame.contentWindow?.postMessage({ type: 'promo-seek', t, still }, '/');
    });
  }
  window.addEventListener('message', (event) => {
    if (event.source === frame.contentWindow && event.data?.type === 'promo-time') {
      frame.toggleAttribute('data-started', true);
      const paused = !event.data.playing;
      if (playback.hasAttribute('data-paused') !== paused) {
        playback.toggleAttribute('data-paused', paused);
        playback.setAttribute('aria-label', paused ? 'Play walkthrough' : 'Pause walkthrough');
      }
      mark(event.data.t, event.data.duration);
    }
  });
})();
