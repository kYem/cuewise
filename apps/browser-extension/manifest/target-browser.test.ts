import { describe, expect, it } from 'vitest';
import {
  backgroundFor,
  browserSpecificSettings,
  FIREFOX_ADDON_ID,
  nameFor,
  outDirFor,
  targetBrowser,
} from './target-browser';

const AMO_NAME_LIMIT = 45;

describe('targetBrowser', () => {
  it.each([undefined, '', 'chrome'])('reads %j as Chrome', (value) => {
    expect(targetBrowser(value)).toBe('chrome');
  });

  it('reads firefox', () => {
    expect(targetBrowser('firefox')).toBe('firefox');
  });

  it('rejects any other browser', () => {
    expect(() => targetBrowser('safari')).toThrow('CUEWISE_BROWSER');
  });
});

describe('the Chrome manifest', () => {
  it('keeps the service worker', () => {
    expect(backgroundFor('chrome')).toEqual({
      service_worker: 'src/background.ts',
      type: 'module',
    });
  });

  it('carries no Firefox settings', () => {
    expect(browserSpecificSettings('chrome')).toEqual({});
  });

  it('builds into dist', () => {
    expect(outDirFor('chrome')).toBe('dist');
  });
});

describe('the Firefox manifest', () => {
  it('runs the background as an event page script', () => {
    expect(backgroundFor('firefox')).toEqual({ scripts: ['src/background.ts'], type: 'module' });
  });

  it('pins the add-on id', () => {
    expect(browserSpecificSettings('firefox')).toMatchObject({
      browser_specific_settings: { gecko: { id: FIREFOX_ADDON_ID } },
    });
  });

  it('keeps the name within the AMO limit', () => {
    expect(nameFor('firefox').length).toBeLessThanOrEqual(AMO_NAME_LIMIT);
  });

  it('builds into its own directory', () => {
    expect(outDirFor('firefox')).toBe('dist-firefox');
  });
});
