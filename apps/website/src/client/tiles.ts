const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
const canHover = matchMedia('(hover: hover)').matches;

function play(clip: HTMLVideoElement) {
  if (!clip.src && clip.dataset.src) {
    clip.src = clip.dataset.src;
  }
  clip.play().catch(() => {});
}

if (!reducedMotion) {
  for (const clip of document.querySelectorAll<HTMLVideoElement>('[data-tiles] video')) {
    const tile = clip.closest('li');
    if (clip.dataset.autoplay === 'true') {
      play(clip);
    } else if (canHover && tile) {
      tile.addEventListener('pointerenter', () => play(clip));
      tile.addEventListener('focusin', () => play(clip));
      tile.addEventListener('pointerleave', () => clip.pause());
      tile.addEventListener('focusout', () => clip.pause());
    }
  }
}
