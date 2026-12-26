import { describe, expect, it, vi } from 'vitest';
import { afterEach, beforeEach } from 'vitest';
import { askEvery, currentPosition, forgetFix, handoverFix, HANDOVER_FIX_FRESH_MS, HERE_FRESH_MOVING_MS, HERE_FRESH_MS, herePosition, readingSaid, readingUnsure, recentPosition, shouldReport, watchPosition } from './position';

const at = (lat: number, lng: number) => ({ lat, lng });

describe('shouldReport — what is worth telling the server about', () => {
  it('always reports the first fix — it is the one that turns the live half of the network on', () => {
    expect(shouldReport(at(0, 0), null, 1000)).toBe(true);
  });

  it('stays quiet for a phone sitting on a counter', () => {
    // Same spot, seconds later: reporting this costs battery and data and tells nobody anything.
    const last = { at: at(-1.2, 36.8), ms: 1_000 };
    expect(shouldReport(at(-1.2, 36.80001), last, 5_000)).toBe(false);
  });

  it('reports a real move before the clock says so', () => {
    // A rider who has crossed town should be findable now, not in another minute.
    const last = { at: at(-1.2, 36.8), ms: 1_000 };
    expect(shouldReport(at(-1.2, 36.83), last, 5_000)).toBe(true);
  });

  it('confirms a parked driver once the clock runs out — parked THERE is also news', () => {
    const last = { at: at(-1.2, 36.8), ms: 0 };
    expect(shouldReport(at(-1.2, 36.8), last, 61_000)).toBe(true);
  });

  it('refuses a nonsense fix rather than poisoning the live map', () => {
    expect(shouldReport({ lat: Number.NaN, lng: 36.8 }, null, 1_000)).toBe(false);
  });
});

describe('askEvery — a phone standing still is asked, not waited for (round 16)', () => {
  it('asks every few minutes, passes on what the phone says, stays silent when it cannot say — and stops', async () => {
    vi.useFakeTimers();
    const answers = [at(-0.3, 36.08), null, at(-0.3, 36.0801)];
    const heard: Array<{ lat: number; lng: number }> = [];
    const stop = askEvery((p) => heard.push(p), 240_000, () => Promise.resolve(answers.shift() ?? null));
    await vi.advanceTimersByTimeAsync(239_000);
    expect(heard).toEqual([]);
    await vi.advanceTimersByTimeAsync(3 * 240_000);
    expect(heard).toEqual([at(-0.3, 36.08), at(-0.3, 36.0801)]);
    stop();
    answers.push(at(1, 1));
    await vi.advanceTimersByTimeAsync(480_000);
    expect(heard).toHaveLength(2);
    vi.useRealTimers();
  });
});

describe('readingSaid — what goes with a position (2026-12-26)', () => {
  type Coords = { speed?: number | null; heading?: number | null; accuracy?: number };
  const read = async (coords: Coords, agoMs = 0) => {
    forgetFix();
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (ok: (p: GeolocationPosition) => void) => ok({ coords: { latitude: 1, longitude: 2, accuracy: 9.6, ...coords }, timestamp: Date.now() - agoMs } as unknown as GeolocationPosition) },
    });
    await currentPosition(100);
    return readingSaid();
  };

  it('only what the phone gave, in the units it is sent in; no phone, nothing', async () => {
    forgetFix();
    expect(readingSaid()).toEqual({});
    expect(await read({ speed: 10, heading: 359.6 }, 3_000)).toEqual({ speedKmh: 36, heading: 360, accuracyM: 10, ageS: 3 });
    expect(await read({ speed: null, heading: null })).toEqual({ accuracyM: 10 });
  });

  it('a direction only on the move, and never one that is not a direction', async () => {
    expect(await read({ speed: 0.4, heading: 90 })).toEqual({ speedKmh: 1, accuracyM: 10 });
    expect(await read({ speed: 10, heading: Number.NaN })).toEqual({ speedKmh: 36, accuracyM: 10 });
  });

  it('nothing the server would refuse: a speed or an accuracy no vehicle or phone has, an age from a wrong clock', async () => {
    expect(await read({ speed: 200, accuracy: 250_000 }, 3 * 60 * 60_000)).toEqual({});
    expect(await read({ speed: 0 }, -60_000)).toEqual({ speedKmh: 0, accuracyM: 10 });
  });
});

describe('watchPosition — a refusal is said to whoever asked to know (2026-12-26)', () => {
  it('refused, once each time the phone says so; a signal lost is not a refusal', () => {
    let no: ((e: { code: number }) => void) | undefined;
    Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { watchPosition: (_ok: unknown, e: typeof no) => ((no = e), 1), clearWatch: () => undefined } });
    const onRefused = vi.fn();
    const stop = watchPosition(() => undefined, { onRefused });
    no!({ code: 3 });
    no!({ code: 2 });
    expect(onRefused).not.toHaveBeenCalled();
    no!({ code: 1 });
    expect(onRefused).toHaveBeenCalledTimes(1);
    stop();
  });
});

describe('handoverFix — where the phone was at a handover (2026-11-10)', () => {
  let answer: ((ok: (p: GeolocationPosition) => void, no: () => void) => void) | null = null;
  const asked = vi.fn();
  const reading = (lat: number, lng: number, accuracy: number, timestamp: number) => ({ coords: { latitude: lat, longitude: lng, accuracy }, timestamp }) as unknown as GeolocationPosition;
  beforeEach(() => {
    forgetFix();
    asked.mockReset();
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (ok: (p: GeolocationPosition) => void, no: () => void) => { asked(); answer?.(ok, no); } },
    });
  });
  afterEach(() => {
    answer = null;
  });

  it('sends the reading with how sure the phone was and when it took it', async () => {
    answer = (ok) => ok(reading(-1.2812345678, 36.8212345678, 14.4, Date.parse('2026-11-10T09:00:00Z')));
    expect(await handoverFix(100)).toEqual({ lat: -1.281235, lng: 36.821235, accuracyM: 14, fixAt: '2026-11-10T09:00:00.000Z' });
  });

  it('uses a fresh reading the phone already gave, without asking again', async () => {
    const t0 = Date.parse('2026-11-10T09:00:00Z');
    answer = (ok) => ok(reading(-1.28, 36.82, 9, t0));
    await handoverFix(100);
    expect(asked).toHaveBeenCalledTimes(1);
    expect(await handoverFix(100, () => t0 + HANDOVER_FIX_FRESH_MS)).toMatchObject({ lat: -1.28, accuracyM: 9 });
    expect(asked).toHaveBeenCalledTimes(1);
    // Older than that: asked again.
    await handoverFix(100, () => t0 + HANDOVER_FIX_FRESH_MS + 1);
    expect(asked).toHaveBeenCalledTimes(2);
  });

  it('answers "none" when the phone says no or stays silent — the handover goes ahead with it', async () => {
    answer = (_ok, no) => no();
    expect(await handoverFix(100)).toEqual({ none: true });
    answer = null; // never answers: the browser's own timeout would fire; here the refusal path stands for it
    answer = (_ok, no) => setTimeout(no, 5);
    expect(await handoverFix(100)).toEqual({ none: true });
  });
});

describe('herePosition — where the phone is, without the wait (2026-12-03)', () => {
  let answer: ((ok: (p: GeolocationPosition) => void, no: () => void) => void) | null = null;
  const asked = vi.fn();
  const reading = (lat: number, lng: number, accuracy: number, timestamp: number) => ({ coords: { latitude: lat, longitude: lng, accuracy }, timestamp }) as unknown as GeolocationPosition;
  beforeEach(() => {
    forgetFix();
    asked.mockReset();
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: { getCurrentPosition: (ok: (p: GeolocationPosition) => void, no: () => void) => { asked(); answer?.(ok, no); } },
    });
  });
  afterEach(() => {
    answer = null;
  });

  it('gives a reading from the last two minutes at once, without asking the phone again', async () => {
    const t0 = Date.now();
    answer = (ok) => ok(reading(-1.28, 36.82, 20, t0));
    expect(await herePosition(100)).toEqual({ lat: -1.28, lng: 36.82 });
    expect(asked).toHaveBeenCalledTimes(1);
    answer = (ok) => ok(reading(-1.3, 36.9, 20, Date.now()));
    expect(await herePosition(100)).toEqual({ lat: -1.28, lng: 36.82 });
    expect(asked).toHaveBeenCalledTimes(1);
    expect(recentPosition(t0 + HERE_FRESH_MS)).toEqual({ lat: -1.28, lng: 36.82 });
  });

  it('asks again once the reading is older than that, or only a mast’s guess', async () => {
    const t0 = Date.now();
    answer = (ok) => ok(reading(-1.28, 36.82, 20, t0 - HERE_FRESH_MS - 1));
    await herePosition(100);
    expect(recentPosition()).toBeNull();
    answer = (ok) => ok(reading(-1.3, 36.9, 20, Date.now()));
    expect(await herePosition(100)).toEqual({ lat: -1.3, lng: 36.9 });
    expect(asked).toHaveBeenCalledTimes(2);
    answer = (ok) => ok(reading(-1.4, 36.7, 3_000, Date.now()));
    forgetFix();
    await herePosition(100);
    expect(recentPosition()).toBeNull();
    expect(asked).toHaveBeenCalledTimes(3);
  });

  it('says nothing where the phone cannot', async () => {
    answer = (_ok, no) => no();
    expect(await herePosition(100)).toBeNull();
  });

  // 2026-12-03 — on the move, a reading stands for where the phone is for half a minute, not two.
  const moving = (lat: number, lng: number, timestamp: number, speed: number | null) => ({ coords: { latitude: lat, longitude: lng, accuracy: 20, speed }, timestamp }) as unknown as GeolocationPosition;

  it('on the move, by the phone’s own speed: a reading holds for half a minute only', async () => {
    const t0 = Date.now();
    answer = (ok) => ok(moving(-1.28, 36.82, t0, 22));
    await herePosition(100);
    expect(recentPosition(t0 + HERE_FRESH_MOVING_MS)).toEqual({ lat: -1.28, lng: 36.82 });
    expect(recentPosition(t0 + HERE_FRESH_MOVING_MS + 1)).toBeNull();
    // Standing, by the phone's own word: the two minutes hold.
    forgetFix();
    answer = (ok) => ok(moving(-1.28, 36.82, t0, 0));
    await herePosition(100);
    expect(recentPosition(t0 + HERE_FRESH_MOVING_MS + 1)).toEqual({ lat: -1.28, lng: 36.82 });
    expect(recentPosition(t0 + HERE_FRESH_MS)).toEqual({ lat: -1.28, lng: 36.82 });
  });

  it('on the move, worked out from two readings where the phone gives no speed', async () => {
    const t0 = Date.now() - 60_000;
    answer = (ok) => ok(moving(-1.28, 36.82, t0, null));
    await currentPosition(100);
    // About 1.1 km a minute later — some 18 m a second: a vehicle on its way.
    answer = (ok) => ok(moving(-1.27, 36.82, t0 + 60_000, null));
    await currentPosition(100);
    expect(recentPosition(t0 + 60_000 + HERE_FRESH_MOVING_MS)).toEqual({ lat: -1.27, lng: 36.82 });
    expect(recentPosition(t0 + 60_000 + HERE_FRESH_MOVING_MS + 1)).toBeNull();
  });

  it('a reading that moved less than the two are sure of is standing; one long after says nothing of speed', async () => {
    const t0 = Date.now() - 60_000;
    answer = (ok) => ok(moving(-1.28, 36.82, t0, null));
    await currentPosition(100);
    // 11 m in 3 seconds — nearly 4 m a second, worked out bare — but each reading is sure to 20 m only: drift, not driving.
    answer = (ok) => ok(moving(-1.2801, 36.82, t0 + 3_000, null));
    await currentPosition(100);
    expect(recentPosition(t0 + 3_000 + HERE_FRESH_MOVING_MS + 1)).toEqual({ lat: -1.2801, lng: 36.82 });
    // Ten minutes after the last, 30 km on: no speed to be had from the two, so the two minutes hold.
    answer = (ok) => ok(moving(-1.01, 36.82, t0 + 660_000, null));
    await currentPosition(100);
    expect(recentPosition(t0 + 660_000 + HERE_FRESH_MOVING_MS + 1)).toEqual({ lat: -1.01, lng: 36.82 });
  });

  // 2026-12-03 — a reading whose speed nobody knows, older than half a minute: used at once, and the phone asked again.
  const settle = () => new Promise((r) => setTimeout(r, 0));

  it('a reading of no known speed, older than half a minute: given at once, then the newer one handed over', async () => {
    const t0 = Date.now() - HERE_FRESH_MOVING_MS - 5_000;
    answer = (ok) => ok(moving(-1.28, 36.82, t0, null));
    await currentPosition(100);
    expect(readingUnsure()).toBe(true);
    const newer = vi.fn();
    answer = (ok) => ok(moving(-1.26, 36.82, Date.now(), null));
    // The old reading at once: the search does not wait for the phone.
    expect(await herePosition(100, newer)).toEqual({ lat: -1.28, lng: 36.82 });
    expect(asked).toHaveBeenCalledTimes(2);
    await settle();
    expect(newer).toHaveBeenCalledWith({ lat: -1.26, lng: 36.82 });
    // The phone's answer is the reading now; nothing more to check.
    expect(readingUnsure()).toBe(false);
  });

  it('asks nothing more of a reading younger than half a minute, of one whose speed is known, or of a caller that wants no check', async () => {
    const newer = vi.fn();
    // Twenty seconds old, speed unknown.
    answer = (ok) => ok(moving(-1.28, 36.82, Date.now() - 20_000, null));
    await currentPosition(100);
    expect(readingUnsure()).toBe(false);
    await herePosition(100, newer);
    // A minute old, the phone standing by its own word.
    forgetFix();
    answer = (ok) => ok(moving(-1.28, 36.82, Date.now() - 60_000, 0));
    await currentPosition(100);
    expect(readingUnsure()).toBe(false);
    await herePosition(100, newer);
    // A minute old and unsure, but the caller asked for no check.
    forgetFix();
    answer = (ok) => ok(moving(-1.28, 36.82, Date.now() - 60_000, null));
    await currentPosition(100);
    expect(readingUnsure()).toBe(true);
    await herePosition(100);
    await settle();
    expect(asked).toHaveBeenCalledTimes(3);
    expect(newer).not.toHaveBeenCalled();
  });

  it('a phone that cannot say a second time leaves the first reading standing', async () => {
    answer = (ok) => ok(moving(-1.28, 36.82, Date.now() - 60_000, null));
    await currentPosition(100);
    const newer = vi.fn();
    answer = (_ok, no) => no();
    expect(await herePosition(100, newer)).toEqual({ lat: -1.28, lng: 36.82 });
    await settle();
    expect(newer).not.toHaveBeenCalled();
  });
});
