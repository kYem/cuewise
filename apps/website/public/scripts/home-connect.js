const root = document.querySelector('[data-connect]');

if (root) {
  const tabs = [...root.querySelectorAll('[role="tab"]')];
  const videoFor = (tab) => root.querySelector(`video[data-for="${tab.dataset.id}"]`);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  let current = 0;
  // Once a visitor picks one, it loops instead of moving on.
  let picked = false;
  let inView = false;

  const play = () => {
    const video = videoFor(tabs[current]);
    if (inView && !still.matches) {
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  };

  const show = (index) => {
    current = index;
    tabs.forEach((tab, i) => {
      const on = i === index;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      document.getElementById(tab.getAttribute('aria-controls')).hidden = !on;
      const video = videoFor(tab);
      video.hidden = !on;
      video.pause();
      video.currentTime = 0;
    });
    play();
  };

  for (const [index, tab] of tabs.entries()) {
    const video = videoFor(tab);
    video.loop = false;
    video.autoplay = false;
    video.addEventListener('ended', () => {
      if (picked) {
        video.currentTime = 0;
        play();
      } else {
        show((index + 1) % tabs.length);
      }
    });
    tab.addEventListener('click', () => {
      picked = true;
      show(index);
    });
    tab.addEventListener('keydown', (event) => {
      const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
      if (step === undefined) {
        return;
      }
      event.preventDefault();
      const next = (index + step + tabs.length) % tabs.length;
      picked = true;
      show(next);
      tabs[next].focus();
    });
  }

  new IntersectionObserver(
    ([entry]) => {
      inView = entry.isIntersecting;
      play();
    },
    { threshold: 0.4 }
  ).observe(root);
  still.addEventListener('change', play);
}
