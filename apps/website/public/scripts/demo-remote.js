import { DEMO_PHOTOS, dailyBackgroundFor, dayKey } from './demo-seed.js';

export const DEMO_STEPS = /** @type {const} */ ([
  'today',
  'pomodoro',
  'focus',
  'recall',
  'insights',
  'backgrounds',
]);
/** Each visit to the backgrounds step shows the next of these. */
export const BACKGROUND_CATEGORIES = /** @type {const} */ (['ocean', 'forest', 'mountains']);
const GLASS_LOOK = {
  colorTheme: 'glass',
  theme: 'auto',
  backgroundDim: 0,
  backgroundBlur: 0,
  focusModeImageCategory: 'nature',
};
const INSIGHTS_LOOK = { ...GLASS_LOOK, backgroundDim: 45, backgroundBlur: 10 };
/**
 * The settings a step is shown in; a step whose look differs from the current one reloads.
 * `turn` counts earlier visits to the backgrounds step.
 */
export function lookFor(step, turn = 0) {
  if (step === 'insights') {
    return INSIGHTS_LOOK;
  }
  if (step === 'backgrounds') {
    const category = BACKGROUND_CATEGORIES[turn % BACKGROUND_CATEGORIES.length];
    return { ...GLASS_LOOK, focusModeImageCategory: category };
  }
  return GLASS_LOOK;
}

/** The storage entries that put the app in `look`, with its category's photo pinned for today. */
export function lookEntries(look, now) {
  return [
    ...Object.entries(look).map(([key, value]) => [`settings.${key}`, value]),
    ['dailyBackground', dailyBackgroundFor(look.focusModeImageCategory, now)],
  ];
}
export const PHOTO_WAIT_MS = 4000;

/** True once `url` has faded in as the glass photo; the app adds that layer only after the photo loads. */
export function photoShown(win, url) {
  const photo = win.document.querySelector('[style*="background-image"]');
  return (
    photo !== null &&
    (photo.getAttribute('style') ?? '').includes(url) &&
    win.getComputedStyle(photo).opacity === '1'
  );
}

/**
 * Steers the app running in `win`: a frame's contentWindow, or `window` itself. A step whose look
 * differs from the current one reloads `win`, which ends a top-level caller.
 * @param {Window} win
 * @param {Storage} storage
 * @param {{ backgroundTurn?: number }} [options] how many backgrounds visits came before
 * @returns {{ go(step: string): Promise<boolean>, reloads(step: string): boolean,
 *   background(): (typeof BACKGROUND_CATEGORIES)[number], preloadBackground(): void }}
 */
export function createDemoRemote(win, storage, { backgroundTurn = 0 } = {}) {
  const doc = () => win.document;
  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  async function until(test, timeoutMs = 4000) {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      if (test()) {
        return true;
      }
      await sleep(100);
    }
    return test();
  }
  // biome-ignore lint/performance/useDomNodeTextContent: hidden views must not match
  const text = () => doc().body?.innerText ?? '';
  const appReady = () => (doc().getElementById('root')?.childElementCount ?? 0) > 0;
  const theme = () => doc().documentElement?.getAttribute('data-theme') ?? null;
  const focusOpen = () => doc().querySelector('[role="dialog"][aria-label="Focus mode"]') !== null;
  const cardShown = () => /Bring it to mind|How well did you recall it/.test(text());
  const onHome = () =>
    doc().querySelector('input[aria-label="Add a task"], input[aria-label="Add a goal"]') !== null;
  const enterFocus = () =>
    /** @type {HTMLElement | null} */ (
      doc().querySelector('button[title="Enter focus mode"], button[aria-label="Enter focus mode"]')
    );
  const press = (key) =>
    doc().body?.dispatchEvent(
      new win.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true })
    );
  const cardIsDue = () => {
    const today = dayKey(new Date());
    return JSON.parse(storage.getItem('conceptCards') ?? '[]').some(
      (card) => card.schedule.dueDate <= today
    );
  };

  let photoMissed = false;
  let turn = backgroundTurn;
  const nextLook = (step) => lookFor(step, turn);

  const stored = (key) =>
    JSON.parse(storage.getItem(`settings.${key}`) ?? 'null') ?? GLASS_LOOK[key];
  const pinnedPhoto = () =>
    JSON.parse(storage.getItem('dailyBackground') ?? 'null')?.url ?? DEMO_PHOTOS.nature;
  const wears = (look) =>
    theme() === look.colorTheme &&
    Object.keys(look).every((key) => stored(key) === look[key]) &&
    pinnedPhoto() === DEMO_PHOTOS[look.focusModeImageCategory];

  async function wear(look, { needsPhoto = false } = {}) {
    if (!wears(look)) {
      for (const [key, value] of lookEntries(look, new Date())) {
        storage.setItem(key, JSON.stringify(value));
      }
      win.location.reload();
      await sleep(150);
      if (!(await until(() => appReady() && theme() === look.colorTheme, 6000))) {
        return false;
      }
    }
    const photo = DEMO_PHOTOS[look.focusModeImageCategory];
    if (needsPhoto) {
      return until(() => photoShown(win, photo), PHOTO_WAIT_MS);
    }
    if (!photoMissed) {
      photoMissed = !(await until(() => photoShown(win, photo), PHOTO_WAIT_MS));
    }
    return true;
  }

  async function closeFocus() {
    if (!focusOpen()) {
      return true;
    }
    press('Escape');
    return until(() => !focusOpen());
  }

  async function toPage(hash, ready) {
    // Not `location.hash`: that adds a Back entry per step and scrolls the embedding page.
    if (win.location.hash.slice(1) !== hash) {
      const url = new URL(win.location.href);
      url.hash = hash;
      win.history.replaceState(win.history.state, '', url);
      win.dispatchEvent(new win.HashChangeEvent('hashchange'));
    }
    return until(ready);
  }

  async function ensureCard(want) {
    for (let attempt = 0; attempt < 3; attempt++) {
      if (cardShown() === want) {
        return true;
      }
      press('c');
      if (await until(() => cardShown() === want, 2000)) {
        return true;
      }
    }
    return false;
  }

  async function goHome() {
    return (await closeFocus()) && (await toPage('', onHome));
  }

  async function showHome(withCard) {
    return (await goHome()) && (await ensureCard(withCard));
  }

  async function showPage(hash, ready) {
    if (!(await closeFocus())) {
      return false;
    }
    return toPage(hash, ready);
  }

  const steps = {
    today: () => showHome(false),
    pomodoro: () => showPage('pomodoro', () => /Focus Session/.test(text())),
    async focus() {
      if (focusOpen()) {
        return true;
      }
      if (!(await toPage('pomodoro', () => enterFocus() !== null))) {
        return false;
      }
      enterFocus()?.click();
      return until(focusOpen);
    },
    async recall() {
      if (!(await goHome())) {
        return false;
      }
      if (cardIsDue()) {
        await ensureCard(true);
      }
      return true;
    },
    insights: () => showPage('insights', () => /Current Streak/.test(text())),
    async backgrounds() {
      const look = nextLook('backgrounds');
      turn += 1;
      return (await showHome(false)) && wear(look, { needsPhoto: true });
    },
  };

  async function perform(step) {
    if (step !== 'backgrounds' && !(await wear(nextLook(step)))) {
      return false;
    }
    return steps[step]();
  }

  let latest = 0;
  let queue = Promise.resolve();

  return {
    /** The category the next visit to the backgrounds step shows. */
    background: () => nextLook('backgrounds').focusModeImageCategory,
    /** Fetches the next backgrounds photo inside `win`, whose CSP (unlike the page's) allows it. */
    preloadBackground() {
      try {
        const image = new win.Image();
        image.src = DEMO_PHOTOS[nextLook('backgrounds').focusModeImageCategory];
      } catch {
        // A frame mid-navigation has no Image yet; the step then loads the photo itself.
      }
    },
    reloads(step) {
      try {
        return !wears(nextLook(step));
      } catch {
        return true;
      }
    },
    go(step) {
      if (!Object.hasOwn(steps, step)) {
        return Promise.resolve(false);
      }
      latest += 1;
      const mine = latest;
      const run = queue
        .then(() => (mine === latest ? perform(step) : false))
        .catch((error) => {
          console.warn(`Cuewise demo: step "${step}" threw`, error);
          return false;
        });
      queue = run;
      return run;
    },
  };
}
