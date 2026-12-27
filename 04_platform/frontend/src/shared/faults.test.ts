import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { timedAnswer } from '../lib/sbg/client';
import { countFault, forgetFaults, placeOf, startFaults } from './faults';
import { forgetSteps, sendSteps, startSteps, stepSeen, waitFor } from './steps';

/*
 * 2026-12-27 — ERRORS AND WAITING (faults.ts, steps.ts): an error leaves the phone as its kind and its place in our own files, never as its message;
 * one that is not ours, or is only a lack of signal, is not counted; and a wait is counted only while somebody looked at it.
 */
type Body = { steps?: Array<{ step: string; codes?: string[] }>; faults?: Array<{ name: string; at?: string; n: number }>; waits?: Array<{ what: string; took: number[] }> };

const OURS = 'https://seebuyget.com/driver/assets/driver-PZsKXbKA.js:1:20345';
const wrong = (name: string, message: string, stack?: string) => Object.assign(new Error(message), { name, stack });
const typeError = (stack = `TypeError: x\n    at send (${OURS})\n    at https://seebuyget.com/driver/assets/driver-PZsKXbKA.js:1:9`) => wrong('TypeError', "Cannot read properties of 'Amina Otieno'", stack);

describe('what goes wrong in the app itself, and how long people wait', () => {
  let bodies: string[];
  let answer: () => Promise<Response>;
  let at = 0;
  let sight: 'visible' | 'hidden';
  let heard: Record<string, (e: unknown) => void>;
  let frames: Array<() => void>;
  const start = () => {
    startSteps({ baseUrl: 'https://x', clientId: 'driver/PZsKXbKA', headers: () => ({}), fetch: (async (_: string, init: RequestInit) => {
      bodies.push(init.body as string);
      return answer();
    }) as unknown as typeof fetch });
    startFaults();
  };
  const sent = async (): Promise<Body> => {
    bodies = [];
    await sendSteps();
    return JSON.parse(bodies[0] ?? '{}') as Body;
  };
  const turn = (to: 'visible' | 'hidden') => {
    sight = to;
    heard.visibilitychange(null);
  };

  beforeEach(() => {
    vi.useFakeTimers();
    forgetSteps();
    forgetFaults();
    at = 700;
    sight = 'visible';
    heard = {};
    frames = [];
    bodies = [];
    answer = async () => new Response('{"counting":true}', { status: 200 });
    const listen = (name: string, fn: (e: unknown) => void) => void (heard[name] = fn);
    vi.stubGlobal('performance', { now: () => at });
    vi.stubGlobal('localStorage', { getItem: () => null, setItem: () => undefined });
    vi.stubGlobal('document', { addEventListener: listen, get visibilityState() { return sight; } });
    vi.stubGlobal('window', { addEventListener: listen });
    vi.stubGlobal('requestAnimationFrame', (fn: () => void) => frames.push(fn));
    start();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    forgetSteps();
  });

  it('an error leaves the phone as its kind and its place in our files, and what somebody typed stays', async () => {
    heard.error({ error: typeError() });
    heard.unhandledrejection({ reason: typeError() });
    heard.error({ error: wrong('RangeError', 'x', `send@https://seebuyget.com/assets/en.help-C68LDVpF.js:2:7`) });
    const body = await sent();
    expect(body).toEqual({ faults: [{ name: 'TypeError', at: 'driver:1:20345', n: 2 }, { name: 'RangeError', at: 'en-help:2:7', n: 1 }] });
    expect(bodies[0]).not.toMatch(/Amina|Cannot|https/);
    expect(await sent()).toEqual({});
  });

  it('counts nothing that is not ours, and no lack of signal', async () => {
    for (const e of [
      typeError('TypeError: x\n    at a (chrome-extension://abc/content.js:1:2)\n    at b (' + OURS + ')'),
      typeError('TypeError: x\n    at <anonymous>:1:5'),
      typeError('TypeError: x\n    at a (https://elsewhere.example/tag.js:1:2)'),
      wrong('AbortError', 'signal is aborted', undefined),
      wrong('TypeError', 'Failed to fetch', `TypeError\n at ${OURS}`),
      wrong('TypeError', 'Load failed', undefined),
      wrong('a sentence', 'x', `x\n at ${OURS}`),
      'thrown words',
      null,
    ]) heard.unhandledrejection({ reason: e });
    // A notice of the browser about its own drawing brings no error with it.
    heard.error({ error: null, message: 'ResizeObserver loop completed with undelivered notifications.' });
    expect(await sent()).toEqual({});
  });

  it('a part of the app that did not come is named so, once, whichever way it is heard', async () => {
    const e = wrong('TypeError', `Failed to fetch dynamically imported module: https://seebuyget.com/driver/assets/OwnUpkeep-C6YbmwqE.js`, 'TypeError');
    heard['vite:preloadError']({ payload: e });
    heard.unhandledrejection({ reason: e });
    countFault(e);
    expect(await sent()).toEqual({ faults: [{ name: 'NotLoaded', n: 1 }] });
  });

  it('is what went wrong on the step on screen as well', async () => {
    stepSeen('sign-in', 'ask');
    countFault(typeError());
    expect((await sent()).steps).toEqual([expect.objectContaining({ step: 'sign-in' }), expect.objectContaining({ step: 'sign-in/ask', codes: ['APP_FAULT'] })]);
  });

  it('no more than twenty different errors in one message, and fifty of one; kept for the next where there was no signal', async () => {
    for (let i = 0; i < 30; i += 1) countFault(typeError(`x\n at ${OURS.replace('20345', String(i))}`));
    for (let i = 0; i < 80; i += 1) countFault(typeError(`x\n at ${OURS.replace('20345', '3')}`));
    waitFor('answer')();
    answer = async () => { throw new TypeError('no signal'); };
    await sendSteps();
    answer = async () => new Response('{"counting":true}', { status: 200 });
    const body = await sent();
    expect(body.faults?.length).toBe(20);
    expect(body.faults?.find((f) => f.at === 'driver:1:3')?.n).toBe(50);
    expect(body.waits).toEqual([{ what: 'answer', took: [1, 0, 0, 0, 0] }]);
  });

  it('how long opening took: from when the page was asked for to its first screen', async () => {
    at = 2_600;
    frames.shift()!();
    expect(await sent()).toEqual({});
    frames.shift()!();
    expect((await sent()).waits).toEqual([{ what: 'open', took: [0, 0, 1, 0, 0] }]);
  });

  it('a wait with the app out of sight for any part of it is nobody’s', async () => {
    const one = waitFor('answer');
    turn('hidden');
    one();
    const two = waitFor('answer');
    at += 40;
    turn('visible');
    two();
    one();
    expect(await sent()).toEqual({});
    waitFor('answer')();
    expect((await sent()).waits).toEqual([{ what: 'answer', took: [1, 0, 0, 0, 0] }]);
  });

  it('the server’s answer: every one that came, one that never did as the longest, no signal and a photo on its way up not', async () => {
    const after = (ms: number) => async () => void (at += ms);
    const fails = async () => { throw new Error('x'); };
    await timedAnswer('/v1/sbg/parcels', after(200), () => false);
    await timedAnswer('/v1/sbg/parcels', after(3_000), () => false);
    await timedAnswer('/v1/sbg/media', after(9_000), () => false);
    await timedAnswer('/v1/sbg/media/paper', after(9_000), () => false);
    await expect(timedAnswer('/v1/sbg/parcels', fails, () => true)).rejects.toThrow();
    await expect(timedAnswer('/v1/sbg/parcels', fails, () => false)).rejects.toThrow();
    expect((await sent()).waits).toEqual([{ what: 'answer', took: [1, 0, 1, 0, 1] }]);
  });

  it('reads a place in every browser’s way of writing it, and no more than the server takes', () => {
    expect(placeOf(`TypeError: x\n    at async Promise.all (index 0)\n    at ${OURS}`)).toBe('driver:1:20345');
    expect(placeOf(`${OURS}\nglobal code@${OURS}`)).toBe('driver:1:20345');
    expect(placeOf('n@https://seebuyget.com/assets/a_b-c-a_b-c-1x.js?v=2:3:4')).toBeNull();
    expect(placeOf(undefined)).toBeUndefined();
    const server = readFileSync('../backend/src/modules/pudo/use-days.types.ts', 'utf8');
    const takes = new RegExp(/at\?: string/.test(server) ? /@Matches\(\/(\^\[\\w-\][^/]+)\/\) at\?/.exec(server)![1] : 'x');
    expect(`${'a'.repeat(40)}:1:2`).toMatch(takes);
    expect(placeOf(`x\n at https://seebuyget.com/assets/${'long-'.repeat(20)}PZsKXbKA.js:1:2`)).toMatch(takes);
  });
});
