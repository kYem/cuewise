// Visitors who ask for less motion get the poster and controls instead of a looping clip.
if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
  for (const clip of document.querySelectorAll('[data-motion-clip]')) {
    clip.autoplay = false;
    clip.pause();
    clip.controls = true;
  }
}
