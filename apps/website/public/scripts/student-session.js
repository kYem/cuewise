(() => {
  const stage = document.querySelector('[data-session]');
  const video = stage?.querySelector('video');
  if (!stage || !video) {
    return;
  }
  const lines = [...stage.querySelectorAll('[data-line]')];
  const buttons = [...stage.querySelectorAll('button[data-at]')];
  const starts = buttons.map((button) => Number(button.dataset.at));
  const playback = stage.querySelector('[data-playback]');
  // A seek can land just short of its target, which would mark the part before.
  const SEEK_MARGIN = 0.05;
  let pausedByVisitor = false;

  const mark = () => {
    const t = video.currentTime;
    const active = Math.max(
      0,
      starts.findLastIndex((start) => t >= start)
    );
    const end = starts[active + 1] ?? video.duration;
    for (const [i, button] of buttons.entries()) {
      button.setAttribute('aria-pressed', String(i === active));
    }
    for (const [i, line] of lines.entries()) {
      line.toggleAttribute('data-on', i === active);
    }
    if (end > starts[active]) {
      const progress = (t - starts[active]) / (end - starts[active]);
      buttons[active].style.setProperty('--progress', String(progress));
    }
  };

  const showPaused = () => {
    playback.toggleAttribute('data-paused', video.paused);
    playback.setAttribute('aria-label', video.paused ? 'Play clip' : 'Pause clip');
  };
  const play = () => {
    video.play().catch(showPaused);
  };

  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    pausedByVisitor = true;
    video.autoplay = false;
    video.pause();
  }
  playback.addEventListener('click', () => {
    pausedByVisitor = !video.paused;
    if (pausedByVisitor) {
      video.pause();
    } else {
      play();
    }
  });
  for (const button of buttons) {
    button.addEventListener('click', () => {
      const still = video.paused ? Number(button.dataset.still) : 0;
      video.currentTime = Number(button.dataset.at) + still + SEEK_MARGIN;
    });
  }
  for (const event of ['timeupdate', 'seeking', 'loadedmetadata']) {
    video.addEventListener(event, mark);
  }
  video.addEventListener('play', showPaused);
  video.addEventListener('pause', showPaused);
  new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) {
      video.pause();
    } else if (!pausedByVisitor) {
      play();
    }
  }).observe(video);
  showPaused();
})();
