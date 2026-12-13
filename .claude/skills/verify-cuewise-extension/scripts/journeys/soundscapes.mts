import type { JourneyContext } from '../drive.mts';

interface AudioEvent {
  id: number;
  kind: 'start' | 'stop';
  at: number;
  when: number;
  state: AudioContextState;
}

type AudioWindow = Window & { __audioEvents: AudioEvent[] };

export async function run({ session, expect, openNewTab, shot }: JourneyContext) {
  await session.context.addInitScript(() => {
    const events: AudioEvent[] = [];
    let nextId = 0;
    const ids = new WeakMap<object, number>();
    const idOf = (node: object): number => {
      let id = ids.get(node);
      if (id === undefined) {
        id = nextId++;
        ids.set(node, id);
      }
      return id;
    };
    for (const proto of [AudioScheduledSourceNode.prototype, AudioBufferSourceNode.prototype]) {
      if (Object.hasOwn(proto, 'start')) {
        const { start } = proto;
        proto.start = function (this: AudioScheduledSourceNode, when = 0, ...rest: number[]) {
          events.push({ id: idOf(this), kind: 'start', at: this.context.currentTime, when, state: this.context.state });
          return start.call(this, when, ...rest);
        };
      }
      if (Object.hasOwn(proto, 'stop')) {
        const { stop } = proto;
        proto.stop = function (this: AudioScheduledSourceNode, when = 0) {
          events.push({ id: idOf(this), kind: 'stop', at: this.context.currentTime, when, state: this.context.state });
          return stop.call(this, when);
        };
      }
    }
    Object.assign(window, { __audioEvents: events });
  });

  const errors: string[] = [];
  const page = await openNewTab(session);
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      errors.push(msg.text());
    }
  });
  page.on('pageerror', (error) => errors.push(error.message));

  await page.goto(page.url().replace(/#.*$/, '') + '#pomodoro');
  await page.getByTitle('Open sounds panel').click();
  await page.getByRole('button', { name: 'Sounds', exact: true }).click();
  const events = () => page.evaluate(() => (window as AudioWindow).__audioEvents);

  await page.getByRole('button', { name: /^Rain/ }).click();
  await expect.poll(async () => (await events()).filter((e) => e.kind === 'start').length).toBe(1);
  await page.waitForTimeout(500);
  await shot(page, '1-rain-playing');

  await page.getByRole('button', { name: /^Cafe/ }).click();
  await expect.poll(async () => (await events()).filter((e) => e.kind === 'start').length).toBe(2);
  await expect(page.getByRole('button', { name: /^Cafe/ })).toContainText('Playing');
  await shot(page, '2-switched-to-cafe');

  const slider = page.getByRole('slider').last();
  await expect(slider).toHaveValue('50');
  await slider.focus();
  for (let i = 0; i < 10; i++) {
    await slider.press('ArrowLeft');
  }
  await expect(slider).toHaveValue('40');
  await expect(page.getByText('40%', { exact: true })).toBeVisible();

  await page.getByRole('button', { name: /^Cafe/ }).click();
  await expect.poll(async () => (await events()).filter((e) => e.kind === 'stop').length).toBe(2);
  await page.waitForTimeout(1200);
  await shot(page, '3-stopped');

  const log = await events();
  const [rainStart, cafeStart] = log.filter((e) => e.kind === 'start');
  const [rainStop, cafeStop] = log.filter((e) => e.kind === 'stop');
  const fade = (e: AudioEvent) => +(e.when - e.at).toFixed(3);
  const lastEventCtxTime = Math.max(...log.map((e) => e.at));

  expect(rainStart.state).toBe('running');
  expect(rainStop.id).toBe(rainStart.id);
  expect(cafeStop.id).toBe(cafeStart.id);
  expect(fade(rainStop)).toBeCloseTo(0.8, 1);
  expect(fade(cafeStop)).toBeCloseTo(0.8, 1);
  expect(cafeStart.at - rainStop.at).toBeLessThan(0.05);
  expect(errors).toEqual([]);

  return {
    rainStartState: rainStart.state,
    rainFadeOutSeconds: fade(rainStop),
    cafeFadeOutSeconds: fade(cafeStop),
    gapBetweenRainStopAndCafeStart: +(cafeStart.at - rainStop.at).toFixed(3),
    lastEventCtxTime,
    errors,
  };
}
