import { ambientSoundPlayer } from '@cuewise/app/ambient-sounds';
import { dayKey, writeDemoSeed } from '../../public/scripts/demo-seed.js';
import type { Place } from '../lib/students';

const READY_TIMEOUT_MS = 12000;
const POLL_MS = 100;
const TIMER_STARTS_AFTER_MS = 1400;
const COPIED_MS = 3000;
// The app fetches the next photo from Unsplash unless it has a background of the user's own.
const EMPTY_IMAGE = 'data:image/gif;base64,R0lGODlhAQABAAAAACH5BAEKAAEALAAAAAABAAEAAAICTAEAOw==';

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function seedStudySession(now: Date) {
  writeDemoSeed(localStorage, now);
  const today = dayKey(now);
  const seed: Record<string, unknown> = {
    goals: [
      {
        id: 'student-1',
        text: 'Write the first paragraph',
        completed: false,
        createdAt: now.toISOString(),
        date: today,
        type: 'task',
      },
    ],
    pomodoroState: {
      state: { status: 'idle', sessionType: 'work', timeRemaining: 1500, totalTime: 1500 },
      version: 0,
    },
    customBackground: EMPTY_IMAGE,
    'settings.focusModeShowQuote': false,
    'settings.pomodoroMusicEnabled': false,
    'settings.enableNotifications': false,
    'settings.showWeather': false,
  };
  for (const [key, value] of Object.entries(seed)) {
    localStorage.setItem(key, JSON.stringify(value));
  }
}

async function until<T>(find: () => T | null | undefined): Promise<T | null> {
  const deadline = Date.now() + READY_TIMEOUT_MS;
  while (Date.now() < deadline) {
    const found = find();
    if (found) {
      return found;
    }
    await sleep(POLL_MS);
  }
  return null;
}

/** Same rule as the homepage's live demo: only where the visitor could install it. */
function canRunLive() {
  const { userAgentData, connection } = navigator as Navigator & {
    userAgentData?: { brands: { brand: string }[] };
    connection?: { saveData?: boolean };
  };
  const chromium = userAgentData?.brands.some(({ brand }) => brand === 'Chromium') ?? false;
  const desktop = matchMedia('(min-width: 1024px) and (pointer: fine)').matches;
  return chromium && desktop && connection?.saveData !== true;
}

async function runTimer(stage: HTMLElement, toggle: HTMLButtonElement) {
  seedStudySession(new Date());
  const frame = document.createElement('iframe');
  frame.title = 'Cuewise focus mode';
  frame.inert = true;
  frame.src = '/demo/#pomodoro';
  stage.append(frame);

  const inApp = <E extends Element>(selector: string) =>
    frame.contentDocument?.querySelector<E>(selector) ?? null;
  const playButton = () =>
    inApp<HTMLButtonElement>(
      '[role="dialog"] :is([aria-label="Start timer"], [aria-label="Pause timer"])'
    );

  const enter = await until(() => inApp<HTMLButtonElement>('button[title="Enter focus mode"]'));
  enter?.click();
  if (enter === null || (await until(playButton)) === null) {
    frame.remove();
    return;
  }
  const style = document.createElement('link');
  style.rel = 'stylesheet';
  style.href = '/student-frame.css';
  style.addEventListener('load', () => stage.setAttribute('data-live', ''));
  frame.contentDocument?.head.append(style);

  const press = () => {
    const running = playButton()?.getAttribute('aria-label') === 'Pause timer';
    playButton()?.click();
    toggle.setAttribute('aria-pressed', String(!running));
    toggle.querySelector('span')?.replaceChildren(running ? 'Start timer' : 'Pause timer');
  };
  toggle.addEventListener('click', press);
  toggle.hidden = false;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) {
    await sleep(TIMER_STARTS_AFTER_MS);
    if (toggle.getAttribute('aria-pressed') === 'false') {
      press();
    }
  }
}

function connectPlaces(hero: HTMLElement) {
  const places = [...hero.querySelectorAll<HTMLButtonElement>('[data-place]')];
  const soundButton = hero.querySelector<HTMLButtonElement>('[data-sound]');
  const photos = [...hero.querySelectorAll<HTMLImageElement>('[data-photo]')];
  let soundOn = false;

  const current = () => places.find((button) => button.getAttribute('aria-pressed') === 'true');
  function syncSound() {
    ambientSoundPlayer.stop();
    const place = current();
    if (soundOn && place) {
      ambientSoundPlayer.play(place.dataset.placeSound as Place['sound']);
    }
    soundButton?.setAttribute('aria-pressed', String(soundOn));
    soundButton?.querySelector('span')?.replaceChildren(place?.dataset.placeSoundLabel ?? '');
  }

  for (const button of places) {
    button.addEventListener('click', () => {
      for (const other of places) {
        other.setAttribute('aria-pressed', String(other === button));
      }
      for (const photo of photos) {
        const on = photo.dataset.photo === button.dataset.place;
        if (on && !photo.hasAttribute('src')) {
          photo.srcset = photo.dataset.srcset ?? '';
          photo.src = photo.dataset.src ?? '';
        }
        photo.toggleAttribute('data-on', on);
      }
      syncSound();
    });
  }
  soundButton?.addEventListener('click', () => {
    soundOn = !soundOn;
    syncSound();
  });
}

function connectCopy(button: HTMLButtonElement) {
  const label = button.textContent ?? '';
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(`${location.origin}${location.pathname}`);
      button.textContent = 'Copied. Paste it to yourself';
    } catch {
      button.textContent = location.host + location.pathname;
    }
    setTimeout(() => {
      button.textContent = label;
    }, COPIED_MS);
  });
}

const hero = document.querySelector<HTMLElement>('[data-study-place]');
if (hero) {
  connectPlaces(hero);
  const copy = hero.querySelector<HTMLButtonElement>('[data-copy]');
  if (copy) {
    connectCopy(copy);
  }
  const stage = hero.querySelector<HTMLElement>('[data-stage]');
  const toggle = hero.querySelector<HTMLButtonElement>('[data-timer]');
  if (stage && toggle && canRunLive()) {
    runTimer(stage, toggle).catch(() => {
      stage.removeAttribute('data-live');
      stage.querySelector('iframe')?.remove();
    });
  }
}
