import { afterEach, describe, expect, it, vi } from 'vitest';
import { forgetPractice, lessonAsked, MemoryStorage, practiceRun, startPractice, type PracticeLesson, type PracticeSetUp } from './practice-boot';

/*
 * 2026-12-14 — A PRACTICE ROUND STANDS IN FOR THE PHONE'S STORAGE AND FOR THE SERVER, AND FOR NOTHING ELSE. What is held
 * here: no call to SeeBuyGet leaves the phone, nothing is written to what the phone keeps, the real sign-in is never read,
 * and where the stand-ins cannot be put in place the round does not start.
 */

const g = globalThis as unknown as Record<string, unknown>;
const put = (name: string, value: unknown) => Object.defineProperty(globalThis, name, { value, configurable: true, writable: true });

/** A page at an address, with what the phone really keeps and a server that writes down what reaches it. */
function page(search: string, kept: Record<string, string> = {}) {
  const phone = new MemoryStorage();
  const tab = new MemoryStorage();
  for (const [k, v] of Object.entries(kept)) phone.setItem(k, v);
  const reached: string[] = [];
  const server = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    reached.push(`${init?.method ?? (input instanceof Request ? input.method : 'GET')} ${input instanceof Request ? input.url : String(input)}`);
    return new Response('"from the server"', { status: 200, headers: { 'content-type': 'application/json' } });
  });
  put('location', { search, href: `https://app.test/agent/${search}`, pathname: '/agent/' });
  put('localStorage', phone);
  put('sessionStorage', tab);
  put('fetch', server);
  return { phone, tab, reached, server };
}

const PARCEL = '/v1/sbg/parcels/TRY001/intake-preview';

/** A lesson with one parcel it knows, one it refuses, and one write it takes. */
function lesson(): PracticeLesson {
  return {
    answer: (call) => {
      if (call.method === 'GET' && call.path === PARCEL) return { data: { parcelId: 'TRY001' } };
      if (call.method === 'GET' && call.path === '/v1/sbg/parcels/TRY002/intake-preview') return { refuse: { status: 403, code: 'WRONG_PUDO', detail: 'Booked for another shop.' } };
      if (call.method === 'POST' && call.path === '/v1/sbg/parcels/TRY001/intake') return { status: 201, data: { taken: call.body } };
      return null;
    },
    notPart: () => 'That is not part of this practice round.',
  };
}

function setUp(over: Partial<PracticeSetUp> = {}): PracticeSetUp {
  return {
    lessons: ['take-in'],
    seed: (local, session) => {
      local.setItem('who', 'example shop');
      session.setItem('token', 'practice');
    },
    world: async () => lesson(),
    ...over,
  };
}

describe('a practice round on the real screens', () => {
  const was = { location: g.location, localStorage: Object.getOwnPropertyDescriptor(globalThis, 'localStorage'), sessionStorage: Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage'), fetch: g.fetch };
  afterEach(() => {
    vi.restoreAllMocks();
    forgetPractice();
    put('location', was.location);
    put('fetch', was.fetch);
    for (const name of ['localStorage', 'sessionStorage'] as const) {
      if (was[name]) Object.defineProperty(globalThis, name, was[name]!);
      else delete g[name];
    }
  });

  it('reads the lesson an address asks for, and nothing from an address that is not a lesson’s', () => {
    expect(lessonAsked('?practice=take-in')).toBe('take-in');
    expect(lessonAsked('?go=takeIn&practice=hand-out-2')).toBe('hand-out-2');
    expect(lessonAsked('')).toBeNull();
    expect(lessonAsked('?practice=')).toBeNull();
    expect(lessonAsked('?practice=Take-In')).toBeNull();
    expect(lessonAsked('?practice=../../x')).toBeNull();
    expect(lessonAsked('?practice=' + 'a'.repeat(41))).toBeNull();
  });

  it('changes nothing at all in the app as it is every day', () => {
    const { phone, server } = page('?go=takeIn', { 'glos-agent-did': 'did:sbg:pudo:real' });
    const seed = vi.fn();
    expect(startPractice(setUp({ seed }))).toBeNull();
    expect(practiceRun()).toBeNull();
    expect(globalThis.fetch).toBe(server);
    expect(globalThis.localStorage).toBe(phone);
    expect(seed).not.toHaveBeenCalled();
  });

  it('is the everyday app for a lesson this app does not have', () => {
    const { phone, server } = page('?practice=drive-a-bus');
    const world = vi.fn(async () => lesson());
    expect(startPractice(setUp({ world }))).toBeNull();
    expect(globalThis.fetch).toBe(server);
    expect(globalThis.localStorage).toBe(phone);
    expect(world).not.toHaveBeenCalled();
  });

  it('stands in for what the phone keeps: the real sign-in is not read, and nothing is written to the phone', () => {
    const { phone, tab } = page('?practice=take-in&country=KE', { 'glos-agent-did': 'did:sbg:pudo:real', 'glos-locale': 'sw' });
    tab.setItem('sbg:agent:did:sbg:pudo:real', 'a real token');
    const run = startPractice(setUp());
    expect(run?.safe).toBe(true);
    expect(run?.lesson).toBe('take-in');
    expect(run?.asked.get('country')).toBe('KE');
    // The app reads an example sign-in, in the reader's own language; the shop really signed in here is not there.
    expect(globalThis.localStorage).not.toBe(phone);
    expect(globalThis.localStorage.getItem('who')).toBe('example shop');
    expect(globalThis.localStorage.getItem('glos-locale')).toBe('sw');
    expect(globalThis.localStorage.getItem('glos-agent-did')).toBeNull();
    expect(globalThis.sessionStorage.getItem('token')).toBe('practice');
    expect(globalThis.sessionStorage.getItem('sbg:agent:did:sbg:pudo:real')).toBeNull();
    // What the app writes during the round stays in the page.
    globalThis.localStorage.setItem('sbg.outbox', 'a parcel waiting to be sent');
    globalThis.sessionStorage.setItem('x', 'y');
    globalThis.localStorage.removeItem('glos-locale');
    expect(Array.from({ length: phone.length }, (_, i) => phone.key(i)).sort()).toEqual(['glos-agent-did', 'glos-locale']);
    expect(phone.getItem('glos-locale')).toBe('sw');
    expect(tab.length).toBe(1);
    // Asked twice (a module read again): the same round, not a second set of stand-ins.
    expect(startPractice(setUp())).toBe(run);
  });

  it('answers every call to the server itself, in the server’s shapes, and writes it down', async () => {
    const { reached } = page('?practice=take-in');
    const run = startPractice(setUp())!;
    let told = 0;
    const stop = run.listen(() => (told += 1));

    const known = await fetch(`https://api.test${PARCEL}?shop=1`);
    expect(known.status).toBe(200);
    expect(await known.json()).toEqual({ parcelId: 'TRY001' });

    // As the apps' client sends it: one Request, its body in it.
    const taken = await fetch(new Request('https://api.test/v1/sbg/parcels/TRY001/intake', { method: 'POST', body: JSON.stringify({ photo: 'p1' }), headers: { 'content-type': 'application/json' } }));
    expect(taken.status).toBe(201);
    expect(await taken.json()).toEqual({ taken: { photo: 'p1' } });

    const refused = await fetch(`/api/v1/sbg/parcels/TRY002/intake-preview`);
    expect(refused.status).toBe(403);
    expect(refused.headers.get('content-type')).toBe('application/problem+json');
    expect(await refused.json()).toMatchObject({ status: 403, code: 'WRONG_PUDO', detail: 'Booked for another shop.', retryable: false });

    // Not part of the lesson: a read is answered with nothing, a write is refused in words. Neither is sent on.
    const quiet = await fetch('https://api.test/v1/sbg/agents/x/consignments');
    expect(quiet.status).toBe(200);
    expect(await quiet.json()).toBeNull();
    const write = await fetch('https://api.test/v1/sbg/agents/x/wallet/withdraw', { method: 'POST', body: '{"amount":5}' });
    expect(write.status).toBe(409);
    expect(await write.json()).toMatchObject({ code: 'INVALID_STATE', detail: 'That is not part of this practice round.' });
    const gone = await fetch('https://api.test/v1/sbg/agents/x', { method: 'DELETE' });
    expect(gone.status).toBe(409);

    expect(reached).toEqual([]);
    expect(run.calls.map((c) => `${c.method} ${c.path}`)).toEqual([
      `GET ${PARCEL}`,
      'POST /v1/sbg/parcels/TRY001/intake',
      'GET /v1/sbg/parcels/TRY002/intake-preview',
      'GET /v1/sbg/agents/x/consignments',
      'POST /v1/sbg/agents/x/wallet/withdraw',
      'DELETE /v1/sbg/agents/x',
    ]);
    expect(run.calls[0].query.get('shop')).toBe('1');
    expect(run.calls[4].body).toEqual({ amount: 5 });
    await Promise.resolve();
    expect(told).toBe(6);
    stop();
    await fetch(`https://api.test${PARCEL}`);
    await Promise.resolve();
    expect(told).toBe(6);
  });

  it('lets through only the app’s own files and the words of a language', async () => {
    const { reached } = page('?practice=take-in');
    startPractice(setUp());
    expect(await (await fetch('https://app.test/agent/assets/words-sw.js')).json()).toBe('from the server');
    expect(await (await fetch('https://api.test/v1/sbg/words/sw')).json()).toBe('from the server');
    expect(reached).toEqual(['GET https://app.test/agent/assets/words-sw.js', 'GET https://api.test/v1/sbg/words/sw']);
    // A write is never let through: not to another address, and not to the words.
    expect((await fetch('https://elsewhere.test/collect', { method: 'POST', body: '{}' })).status).toBe(403);
    expect((await fetch('https://api.test/v1/sbg/words/sw', { method: 'PUT', body: '{}' })).status).toBe(409);
    expect((await fetch('https://api.test/v1/sbg/words/sw/../agents/x')).status).toBe(200);
    expect(reached).toHaveLength(2);
  });

  it('does not start where the phone’s storage cannot be stood in for: every call is refused and none is sent', async () => {
    const { phone, reached } = page('?practice=take-in', { 'glos-agent-did': 'did:sbg:pudo:real' });
    const define = Object.defineProperty;
    vi.spyOn(Object, 'defineProperty').mockImplementation(((o: object, p: PropertyKey, d: PropertyDescriptor) => {
      if (o === globalThis && (p === 'localStorage' || p === 'sessionStorage')) throw new TypeError('not configurable');
      return define(o, p, d);
    }) as typeof Object.defineProperty);
    const seed = vi.fn();
    const run = startPractice(setUp({ seed }))!;
    expect(run.safe).toBe(false);
    expect(seed).not.toHaveBeenCalled();
    expect(globalThis.localStorage).toBe(phone);
    expect((await fetch(`https://api.test${PARCEL}`)).status).toBe(503);
    expect((await fetch('https://api.test/v1/sbg/parcels/TRY001/intake', { method: 'POST', body: '{}' })).status).toBe(503);
    expect((await fetch('https://api.test/v1/sbg/words/sw')).status).toBe(503);
    expect((await fetch('https://app.test/agent/assets/app.js')).status).toBe(403);
    expect(reached).toEqual([]);
    expect(run.calls).toEqual([]);
  });

  it('sends nothing on when the lesson itself did not arrive', async () => {
    const { reached } = page('?practice=take-in');
    const run = startPractice(setUp({ world: async () => Promise.reject(new Error('no signal')) }))!;
    expect(run.safe).toBe(true);
    expect((await fetch(`https://api.test${PARCEL}`)).status).toBe(503);
    expect((await fetch('https://api.test/v1/sbg/parcels/TRY001/intake', { method: 'POST', body: '{}' })).status).toBe(503);
    expect(reached).toEqual([]);
  });
});
