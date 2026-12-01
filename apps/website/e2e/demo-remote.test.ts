import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  BACKGROUND_CATEGORIES,
  createDemoRemote,
  PHOTO_WAIT_MS,
} from '../public/scripts/demo-remote.js';
import { DEMO_PHOTOS, dayKey } from '../public/scripts/demo-seed.js';
import {
  bodylessWindowWithFocusDialogClosingOnItsOwn,
  documentMidNavigation,
  fakeAppWindow,
  seededStorage,
  throwingWindow,
  trackSettled,
} from './__fixtures__/demo-remote.fixtures';
import { fakeStorage } from './__fixtures__/storage.fixtures';

describe('createDemoRemote', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('when a step throws', () => {
    it('resolves false for an unknown step', async () => {
      const remote = createDemoRemote(throwingWindow(), fakeStorage());
      await expect(remote.go('nope')).resolves.toBe(false);
    });

    it('resolves false', async () => {
      const remote = createDemoRemote(throwingWindow(), fakeStorage());
      await expect(remote.go('today')).resolves.toBe(false);
    });

    it('still settles a later call', async () => {
      const remote = createDemoRemote(throwingWindow(), fakeStorage());
      await expect(remote.go('today')).resolves.toBe(false);
      await expect(remote.go('pomodoro')).resolves.toBe(false);
    });

    it('warns with the step and the error', async () => {
      const remote = createDemoRemote(throwingWindow(), fakeStorage());
      await remote.go('today');
      expect(console.warn).toHaveBeenCalledWith(
        expect.stringMatching(/^Cuewise demo: .*"today"/),
        expect.objectContaining({ message: 'document is gone' })
      );
    });
  });

  describe('reloads', () => {
    it('is false for a step in the glass theme', () => {
      const { win } = fakeAppWindow(fakeStorage());
      expect(createDemoRemote(win, fakeStorage()).reloads('pomodoro')).toBe(false);
    });

    it('is true for the insights step, which dims and blurs the photo', () => {
      const { win } = fakeAppWindow(fakeStorage());
      expect(createDemoRemote(win, fakeStorage()).reloads('insights')).toBe(true);
    });

    it('is true for the backgrounds step', () => {
      const { win } = fakeAppWindow(fakeStorage());
      expect(createDemoRemote(win, fakeStorage()).reloads('backgrounds')).toBe(true);
    });

    it('is true for the backgrounds step again once it is showing', async () => {
      const storage = fakeStorage();
      const { win } = fakeAppWindow(storage);
      const remote = createDemoRemote(win, storage);
      const shown = remote.go('backgrounds');
      await vi.runAllTimersAsync();
      await shown;

      expect(remote.reloads('backgrounds')).toBe(true);
    });

    it('is true for any step once the backgrounds step is showing', async () => {
      const storage = fakeStorage();
      const { win } = fakeAppWindow(storage);
      const remote = createDemoRemote(win, storage);
      const shown = remote.go('backgrounds');
      await vi.runAllTimersAsync();
      await shown;

      expect(remote.reloads('pomodoro')).toBe(true);
    });

    it('is true when the frame can no longer be read', () => {
      expect(createDemoRemote(throwingWindow(), fakeStorage()).reloads('pomodoro')).toBe(true);
    });
  });

  describe('while the document is mid-navigation', () => {
    it('reads a missing documentElement as no theme and asks for one', async () => {
      const storage = fakeStorage();
      const result = createDemoRemote(documentMidNavigation(), storage).go('backgrounds');
      await vi.runAllTimersAsync();
      await expect(result).resolves.toBe(false);
      expect(storage.getItem('settings.focusModeImageCategory')).toBe('"ocean"');
    });

    it('presses a key on a missing body as a no-op', async () => {
      const remote = createDemoRemote(
        bodylessWindowWithFocusDialogClosingOnItsOwn(),
        fakeStorage()
      );
      const result = remote.go('today');
      await vi.runAllTimersAsync();
      await expect(result).resolves.toBe(true);
    });
  });

  describe('moving between pages', () => {
    it('replaces the history entry and fires hashchange instead of assigning the hash', async () => {
      const { win, events } = fakeAppWindow(fakeStorage());
      const result = createDemoRemote(win, fakeStorage()).go('pomodoro');
      await vi.runAllTimersAsync();
      await expect(result).resolves.toBe(true);
      expect(events).toEqual(['replaceState http://localhost/demo/#pomodoro', 'hashchange']);
    });

    it('does not navigate when it is already on the page', async () => {
      const { win, events } = fakeAppWindow(fakeStorage(), 'pomodoro');
      const result = createDemoRemote(win, fakeStorage()).go('pomodoro');
      await vi.runAllTimersAsync();
      await expect(result).resolves.toBe(true);
      expect(events).toEqual([]);
    });

    it('goes home before it changes the background', async () => {
      const storage = fakeStorage();
      const { win, events } = fakeAppWindow(storage, 'insights');
      const result = createDemoRemote(win, storage).go('backgrounds');
      await vi.runAllTimersAsync();
      await expect(result).resolves.toBe(true);
      expect(events).toEqual(['replaceState http://localhost/demo/', 'hashchange', 'reload']);
    });
  });

  describe('waiting for the glass photo', () => {
    it('holds a glass step until the photo layer is opaque', async () => {
      const { win, showPhoto } = fakeAppWindow(fakeStorage(), '', 'fading');
      const result = createDemoRemote(win, fakeStorage()).go('today');
      const step = trackSettled(result);

      await vi.advanceTimersByTimeAsync(2000);
      expect(step.settled).toBe(false);
      showPhoto();
      await vi.advanceTimersByTimeAsync(200);

      expect(step.settled).toBe(true);
      await expect(result).resolves.toBe(true);
    });

    it('resolves true after the cap when the photo never shows', async () => {
      const { win } = fakeAppWindow(fakeStorage(), '', 'absent');
      const result = createDemoRemote(win, fakeStorage()).go('today');
      const step = trackSettled(result);

      await vi.advanceTimersByTimeAsync(PHOTO_WAIT_MS - 200);
      expect(step.settled).toBe(false);
      await vi.advanceTimersByTimeAsync(400);

      expect(step.settled).toBe(true);
      await expect(result).resolves.toBe(true);
    });

    it('does not wait again for a step that follows a miss', async () => {
      const { win } = fakeAppWindow(fakeStorage(), '', 'absent');
      const remote = createDemoRemote(win, fakeStorage());
      const first = remote.go('today');
      await vi.advanceTimersByTimeAsync(PHOTO_WAIT_MS + 200);
      await expect(first).resolves.toBe(true);

      const second = trackSettled(remote.go('pomodoro'));
      await vi.advanceTimersByTimeAsync(200);

      expect(second.settled).toBe(true);
    });
  });

  describe('the recall step', () => {
    it('lands on the home view without pressing c when no card is due', async () => {
      const { win, events } = fakeAppWindow(fakeStorage(), 'insights');
      const result = createDemoRemote(win, seededStorage({ cardDue: false })).go('recall');
      await vi.runAllTimersAsync();
      await expect(result).resolves.toBe(true);
      expect(events).toEqual(['replaceState http://localhost/demo/', 'hashchange']);
    });

    it('presses c when a card is due', async () => {
      const { win, events } = fakeAppWindow(fakeStorage());
      const result = createDemoRemote(win, seededStorage({ cardDue: true })).go('recall');
      await vi.runAllTimersAsync();
      await result;
      expect(events).toContain('keydown c');
    });

    it('still lands on the home view when the due card never comes up', async () => {
      const { win } = fakeAppWindow(fakeStorage());
      const result = createDemoRemote(win, seededStorage({ cardDue: true })).go('recall');
      await vi.runAllTimersAsync();
      await expect(result).resolves.toBe(true);
    });
  });

  describe('the backgrounds step', () => {
    async function visitBackgrounds(remote: ReturnType<typeof createDemoRemote>) {
      const result = remote.go('backgrounds');
      await vi.runAllTimersAsync();
      return result;
    }

    it("pins the first category's photo for today", async () => {
      const storage = fakeStorage();
      const { win } = fakeAppWindow(storage);
      await expect(visitBackgrounds(createDemoRemote(win, storage))).resolves.toBe(true);

      expect(JSON.parse(storage.getItem('dailyBackground') ?? 'null')).toEqual({
        url: DEMO_PHOTOS.ocean,
        category: 'ocean',
        date: dayKey(new Date()),
      });
      expect(storage.getItem('settings.focusModeImageCategory')).toBe('"ocean"');
    });

    it('shows the next category on each visit, then starts over', async () => {
      const storage = fakeStorage();
      const { win } = fakeAppWindow(storage);
      const remote = createDemoRemote(win, storage);
      const shown: string[] = [];
      for (let visit = 0; visit <= BACKGROUND_CATEGORIES.length; visit++) {
        await visitBackgrounds(remote);
        shown.push(JSON.parse(storage.getItem('settings.focusModeImageCategory') ?? 'null'));
      }

      expect(shown).toEqual([...BACKGROUND_CATEGORIES, BACKGROUND_CATEGORIES[0]]);
    });

    it('puts the nature photo back for the next step', async () => {
      const storage = fakeStorage();
      const { win } = fakeAppWindow(storage);
      const remote = createDemoRemote(win, storage);
      await visitBackgrounds(remote);

      const result = remote.go('today');
      await vi.runAllTimersAsync();

      await expect(result).resolves.toBe(true);
      expect(JSON.parse(storage.getItem('dailyBackground') ?? 'null')?.url).toBe(
        DEMO_PHOTOS.nature
      );
    });

    it('resolves false when the photo never shows', async () => {
      const storage = fakeStorage();
      const { win } = fakeAppWindow(storage, '', 'absent');
      await expect(visitBackgrounds(createDemoRemote(win, storage))).resolves.toBe(false);
    });

    it('moves on to the next category even when the photo never shows', async () => {
      const storage = fakeStorage();
      const { win } = fakeAppWindow(storage, '', 'absent');
      const remote = createDemoRemote(win, storage);
      await visitBackgrounds(remote);

      expect(remote.background()).toBe(BACKGROUND_CATEGORIES[1]);
    });

    it('reports the category the next visit shows', async () => {
      const storage = fakeStorage();
      const { win } = fakeAppWindow(storage);
      const remote = createDemoRemote(win, storage);
      const before = remote.background();
      await visitBackgrounds(remote);

      expect([before, remote.background()]).toEqual(BACKGROUND_CATEGORIES.slice(0, 2));
    });

    it('preloads the next photo inside the frame', async () => {
      const storage = fakeStorage();
      const { win, events } = fakeAppWindow(storage);
      const remote = createDemoRemote(win, storage);
      await visitBackgrounds(remote);

      remote.preloadBackground();

      expect(events.at(-1)).toBe(`preload ${DEMO_PHOTOS[BACKGROUND_CATEGORIES[1]]}`);
    });

    it('starts from the turn it is given', async () => {
      const storage = fakeStorage();
      const { win } = fakeAppWindow(storage);
      await visitBackgrounds(createDemoRemote(win, storage, { backgroundTurn: 2 }));

      expect(storage.getItem('settings.focusModeImageCategory')).toBe(
        JSON.stringify(BACKGROUND_CATEGORIES[2])
      );
    });
  });
});
