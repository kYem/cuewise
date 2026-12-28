import { connectCopy } from './copy-link';

const phone = matchMedia('(max-width: 760px)');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
// When the floating window appears in its scene's clip, in seconds.
const POPPED_OUT_AT = 2.6;

const root = document.querySelector<HTMLElement>('[data-scenes]');
const scenes = [...(root?.querySelectorAll<HTMLElement>('[data-scene]') ?? [])];
const clipOf = (scene: HTMLElement) => scene.querySelector<HTMLVideoElement>('.scene-clip');
let current: HTMLElement | null = null;

function dress() {
  for (const scene of scenes) {
    const video = clipOf(scene);
    if (!video) {
      continue;
    }
    const size = phone.matches ? 'phone' : 'wide';
    if (video.dataset.size === size) {
      continue;
    }
    video.dataset.size = size;
    video.controls = reducedMotion;
    video.dataset.widePoster ??= video.poster;
    video.poster = (phone.matches ? video.dataset.phonePoster : video.dataset.widePoster) ?? '';
    video.src = (phone.matches ? video.dataset.phone : video.dataset.wide) ?? '';
  }
}

function show(scene: HTMLElement | null) {
  if (scene === current) {
    return;
  }
  if (current) {
    clipOf(current)?.pause();
  }
  current = scene;
  if (!scene) {
    return;
  }
  scene.toggleAttribute('data-on', true);
  const video = clipOf(scene);
  if (video && !reducedMotion) {
    video.currentTime = 0;
    video.play().catch(() => {});
  }
}

// Wide scenes stack with position: sticky, so each stays "in view" under the next. The scroll
// position says which one is on top.
function pick() {
  if (phone.matches || !root || scenes.length === 0) {
    return;
  }
  const height = scenes[0].offsetHeight;
  const scrolled = scrollY - root.offsetTop;
  const index = Math.round(scrolled / height);
  show(scrolled < height * (scenes.length - 0.4) ? (scenes[Math.max(0, index)] ?? null) : null);
}

// How far past a scene, as a share of its height, a scroll must go to move on to the next one.
const MOVED_ON = 0.12;
let rested = 0;

// Stuck scenes have no place of their own for scroll snapping to use, so a scroll that stops
// between two scenes is carried on to the one it was heading for.
function settle() {
  if (phone.matches || !root || scenes.length === 0) {
    return;
  }
  const height = scenes[0].offsetHeight;
  const at = (scrollY - root.offsetTop) / height;
  if (at <= 0 || at >= scenes.length) {
    rested = Math.round(Math.min(Math.max(at, 0), scenes.length));
    return;
  }
  const moved = at - rested;
  if (Math.abs(moved) > MOVED_ON) {
    rested = moved > 0 ? Math.ceil(at) : Math.floor(at);
  }
  if (Math.abs(at - rested) * height >= 2) {
    scrollTo({
      top: root.offsetTop + rested * height,
      behavior: reducedMotion ? 'instant' : 'smooth',
    });
  }
}

function watchInset(scene: HTMLElement) {
  const inset = scene.querySelector<HTMLVideoElement>('[data-inset]');
  if (!inset) {
    return;
  }
  if (reducedMotion) {
    inset.toggleAttribute('data-out', true);
    return;
  }
  clipOf(scene)?.addEventListener('timeupdate', (event) => {
    const out = (event.target as HTMLVideoElement).currentTime > POPPED_OUT_AT;
    if (out === inset.hasAttribute('data-out')) {
      return;
    }
    inset.toggleAttribute('data-out', out);
    if (out) {
      inset.currentTime = 0;
      inset.play().catch(() => {});
    } else {
      inset.pause();
    }
  });
}

if (root) {
  const inView = new IntersectionObserver(
    (entries) => {
      if (!phone.matches) {
        return;
      }
      for (const { target, isIntersecting } of entries) {
        const scene = target.closest<HTMLElement>('[data-scene]');
        if (isIntersecting) {
          show(scene);
        } else if (scene === current) {
          show(null);
        }
      }
    },
    { threshold: 0.5 }
  );
  for (const scene of scenes) {
    const video = clipOf(scene);
    if (video) {
      inView.observe(video);
    }
    watchInset(scene);
  }
  phone.addEventListener('change', () => {
    dress();
    show(null);
    pick();
  });
  addEventListener('scroll', pick, { passive: true });
  addEventListener('resize', pick);
  if ('onscrollend' in window) {
    addEventListener('scrollend', settle);
  } else {
    let stopped = 0;
    addEventListener(
      'scroll',
      () => {
        clearTimeout(stopped);
        stopped = window.setTimeout(settle, 160);
      },
      { passive: true }
    );
  }
  dress();
  pick();
  const copy = root.querySelector<HTMLButtonElement>('[data-copy]');
  if (copy) {
    connectCopy(copy);
  }
}
