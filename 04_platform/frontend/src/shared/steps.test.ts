import { readFileSync } from 'node:fs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setCountedHere } from './counting';
import { PATHS, SEND_EVERY_MS, TOOK, WAIT, forgetSteps, pathDone, pathShut, sendSteps, startSteps, stepSeen, stepsSignedInAs, wentWrong, type PathId } from './steps';

/*
 * 2026-12-27 — HOW FAR PEOPLE GET (steps.ts), without a screen: a step counted when it is reached and again when they go on, once per go; going
 * back is not going on; what is sent are sums with nothing to tie them to a person or a visit; and it goes quiet when it must.
 */
type Sent = { url: string; headers: Record<string, string>; steps: Array<{ step: string; n: number; ok: number; took?: number[]; codes?: string[] }> };

describe('how far people get, added up in the app', () => {
  let sent: Sent[];
  let answer: () => Promise<Response>;
  let at = 0;
  const kept = new Map<string, string>();
  const start = () => startSteps({ baseUrl: 'https://x', clientId: 'agent/v1', headers: () => ({ 'x-sbg-lang': 'sw' }), fetch: (async (url: string, init: RequestInit) => {
    sent.push({ url, headers: init.headers as Record<string, string>, steps: JSON.parse(init.body as string).steps });
    return answer();
  }) as unknown as typeof fetch });
  const counted = async () => {
    sent = [];
    await sendSteps();
    return Object.fromEntries((sent[0]?.steps ?? []).map(({ step, ...s }) => [step, s]));
  };
  const path = 'take-in' as const;
  const [one, two, three] = PATHS[path];

  beforeEach(() => {
    vi.useFakeTimers();
    forgetSteps();
    kept.clear();
    sent = [];
    at = 1000;
    answer = async () => new Response('{"counting":true}', { status: 200 });
    vi.stubGlobal('performance', { now: () => at });
    vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v) });
    start();
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    forgetSteps();
  });

  it('reached, gone on from, and how long that took; the step somebody stops at was reached and nothing more', async () => {
    stepSeen(path, one);
    at += 5_000;
    stepSeen(path, two);
    at += 45_000;
    stepSeen(path, three);
    expect(await counted()).toEqual({
      'take-in': { n: 1, ok: 0 },
      [`take-in/${one}`]: { n: 1, ok: 1, took: [1, 0, 0, 0, 0] },
      [`take-in/${two}`]: { n: 1, ok: 1, took: [0, 0, 1, 0, 0] },
      [`take-in/${three}`]: { n: 1, ok: 0 },
    });
    // What was sent is gone from the phone; what comes later is only what is new.
    pathDone(path);
    expect(await counted()).toEqual({ 'take-in': { n: 0, ok: 1, took: [0, 0, 1, 0, 0] }, [`take-in/${three}`]: { n: 0, ok: 1, took: [1, 0, 0, 0, 0] } });
    expect(await counted()).toEqual({});
  });

  it('going back is not going on, and a step seen twice in one go is one step', async () => {
    stepSeen(path, one);
    stepSeen(path, two);
    stepSeen(path, one);
    stepSeen(path, two);
    const c = await counted();
    expect([c[`take-in/${one}`].n, c[`take-in/${one}`].ok, c[`take-in/${two}`].n, c[`take-in/${two}`].ok]).toEqual([1, 1, 1, 0]);
  });

  it('put aside and taken up again within half an hour is the same go; later it is a new one', async () => {
    stepSeen(path, one);
    pathShut(path);
    at += 10 * 60_000;
    stepSeen(path, one);
    expect((await counted())['take-in'].n).toBe(1);
    pathShut(path);
    at += 31 * 60_000;
    stepSeen(path, one);
    expect((await counted())['take-in'].n).toBe(1);
  });

  it('a form inside another screen: only the one that counts it puts it aside', () => {
    const form = {};
    const around = {};
    stepSeen(path, one, form);
    pathShut(path, around);
    wentWrong('NOT_FOUND');
    pathShut(path, form);
    wentWrong('TIMEOUT');
    return counted().then((c) => expect(c[`take-in/${one}`].codes).toEqual(['NOT_FOUND']));
  });

  it('what goes wrong is counted on the step on screen, by its code, once; and nowhere when no path is on screen', async () => {
    wentWrong('NOT_FOUND');
    stepSeen(path, one);
    wentWrong('NOT_FOUND');
    wentWrong('NOT_FOUND');
    wentWrong('OFFLINE');
    wentWrong('Something a person could have typed');
    wentWrong(undefined);
    pathShut(path);
    wentWrong('TIMEOUT');
    expect((await counted())[`take-in/${one}`].codes).toEqual(['NOT_FOUND', 'OFFLINE']);
  });

  it('is sent every five minutes and as the app says who it is, with nothing of a person in it', async () => {
    stepsSignedInAs('tok');
    stepSeen(path, one);
    expect(sent.length).toBe(0);
    await vi.advanceTimersByTimeAsync(SEND_EVERY_MS);
    expect(sent.length).toBe(1);
    expect(sent[0].url).toBe('https://x/v1/sbg/use/report');
    expect(sent[0].headers).toEqual({ 'x-sbg-lang': 'sw', 'content-type': 'application/json', 'X-SBG-Client': 'agent/v1', authorization: 'Bearer tok' });
    // The whole of what leaves: names of steps out of the list, and numbers.
    expect(JSON.stringify(sent[0].steps)).toMatch(/^\[(\{"step":"[a-z/-]+","n":\d+,"ok":\d+\},?)+\]$/);
  });

  it('no signal: kept in memory and sent with the next; refused at the door: dropped', async () => {
    stepSeen(path, one);
    answer = async () => { throw new TypeError('no signal'); };
    await sendSteps();
    answer = async () => new Response('{}', { status: 429 });
    stepSeen(path, two);
    expect((await counted())[`take-in/${one}`]).toMatchObject({ n: 1, ok: 1 });
    expect(await counted()).toEqual({});
  });

  it('goes quiet where the country does not count, and where they turned it off', async () => {
    answer = async () => new Response('{"counting":false}', { status: 200 });
    stepSeen(path, one);
    await sendSteps();
    stepSeen(path, two);
    expect(await counted()).toEqual({});
    forgetSteps();
    start();
    stepSeen(path, one);
    setCountedHere(false);
    expect(await counted()).toEqual({});
    setCountedHere(true);
  });

  it('does nothing before an app starts it: a practice round never does', async () => {
    forgetSteps();
    stepSeen(path, one);
    pathDone(path);
    expect(await counted()).toEqual({});
    for (const app of ['agent', 'mdp', 'fleet', 'business', 'driver']) expect(readFileSync(`src/apps/${app}/main.tsx`, 'utf8'), app).toMatch(/if \(!practice\) countSteps\(/);
    // 2026-12-29 — nor one of our staff looking along in a partner's app.
    expect(readFileSync('src/apps/partner/main.tsx', 'utf8')).toMatch(/^if \(!practice && !looksHere\(\)\) countSteps\(/m);
    for (const app of ['vendor', 'genesis', 'home']) expect(readFileSync(`src/apps/${app}/main.tsx`, 'utf8'), app).toMatch(/^countSteps\(/m);
  });
});

describe('the list of paths', () => {
  const block = (file: string, name: string) => new RegExp(`export const ${name} = \\{([\\s\\S]*?)\\n\\} as const satisfies`).exec(readFileSync(file, 'utf8'))![1].replace(/^\s*(\/\/|\/?\*).*$/gm, '').replace(/\s+/g, ' ').trim();

  it('is the server’s, word for word, and so are the bands of time', () => {
    expect(block('src/shared/steps.ts', 'PATHS')).toBe(block('../backend/src/modules/pudo/use-days.types.ts', 'USE_PATHS'));
    expect(readFileSync('../backend/src/modules/pudo/use-days.types.ts', 'utf8')).toContain(`USE_TOOK = [${TOOK.join(', ')}]`);
    expect(readFileSync('../backend/src/modules/pudo/use-days.types.ts', 'utf8').replace(/_(?=\d{3}\b)/g, '')).toContain(`USE_WAIT = [${WAIT.join(', ')}]`);
    for (const [p, steps] of Object.entries(PATHS)) for (const name of [p, ...steps]) expect(name).toMatch(/^[a-z][a-z-]{1,30}$/);
  });

  it('every path in it is counted by a screen, from its steps to its end', () => {
    const files = import.meta.glob(['../apps/**/*.tsx', '../apps/**/*.ts', './**/*.tsx', './**/*.ts', '!./steps.ts', '!**/*.test.*'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    const all = Object.values(files).join('\n');
    for (const p of Object.keys(PATHS) as PathId[]) {
      expect(all.includes(`useStep('${p}'`) || all.includes(`stepSeen('${p}'`), `${p}: no screen counts its steps`).toBe(true);
      expect(all.includes(`pathDone('${p}')`), `${p}: nothing says it is done`).toBe(true);
    }
  });
});
