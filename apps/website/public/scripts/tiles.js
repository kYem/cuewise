(() => {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    return;
  }
  const canHover = matchMedia('(hover: hover)').matches;

  function play(clip) {
    if (!clip.src && clip.dataset.src) {
      clip.src = clip.dataset.src;
    }
    clip.play().catch(() => {});
  }

  for (const clip of document.querySelectorAll('[data-tiles] video')) {
    const tile = clip.closest('li');
    if (clip.dataset.autoplay === 'true') {
      const button = tile?.querySelector('[data-tile-pause]');
      let stopped = false;
      new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting && !stopped) {
          play(clip);
        } else {
          clip.pause();
        }
      }).observe(clip);
      if (button) {
        button.hidden = false;
        button.addEventListener('click', () => {
          stopped = !stopped;
          button.setAttribute('aria-pressed', String(stopped));
          button.textContent = stopped ? 'Play' : 'Pause';
          if (stopped) {
            clip.pause();
          } else {
            play(clip);
          }
        });
      }
    } else if (canHover && tile) {
      tile.addEventListener('pointerenter', () => play(clip));
      tile.addEventListener('focusin', () => play(clip));
      tile.addEventListener('pointerleave', () => clip.pause());
      tile.addEventListener('focusout', () => clip.pause());
    }
  }
})();
