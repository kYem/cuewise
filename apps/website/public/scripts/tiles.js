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
      new IntersectionObserver(([entry]) => {
        if (entry.isIntersecting) {
          play(clip);
        } else {
          clip.pause();
        }
      }).observe(clip);
    } else if (canHover && tile) {
      tile.addEventListener('pointerenter', () => play(clip));
      tile.addEventListener('focusin', () => play(clip));
      tile.addEventListener('pointerleave', () => clip.pause());
      tile.addEventListener('focusout', () => clip.pause());
    }
  }
})();
