import { saveDid, savePhone, type ConsumerClient } from './api';
import { useSendApp } from './useSendApp';
import { runHook, standInServer as standIn, type Answer, type Reply } from '../../shared/hookHarness';

/**
 * THE SEND APP, RUN WITH A STAND-IN SERVER — for the tests (2026-12-06 — the owner: "build in the order as recommended", the
 * fifth of the five: the Send app's own hook is run, not read from its source, as the Driver, Shop, Hub and Fleet apps and the
 * console are).
 *
 * The app talks to the server two ways, and both are stood in. Signed in, through its client: every call written down by name
 * and answered as the test says (the hook's one seam, `useSendApp(makeClient)`). Before anybody signs in, through the open
 * doors (the shops, the price, tracking, the code and the PIN), which go by fetch: every call written down by its method and
 * path, with what it asked and what it sent, and answered as the test says ("GET /v1/sbg/quote"). The parts every app's
 * harness shares are in shared/hookHarness.ts; what is the Send app's own is here.
 *
 * Only tests import this. It is not part of any app.
 */

export { later, settle, type Answer, type Reply } from '../../shared/hookHarness';

/** A stand-in server for the Send app's signed-in client. */
export function standInServer(answers: Record<string, Answer> = {}) {
  return standIn<ConsumerClient>(answers);
}

/** One call to an open door: its method, its path, what it asked (the query) and what it sent (the body). */
export interface DoorCall {
  method: string;
  path: string;
  query: Record<string, string>;
  body: unknown;
}
export type DoorAnswer = Reply | ((call: DoorCall) => Reply | Promise<Reply>);

/**
 * The open doors, stood in: fetch answers by method and path, as the server would — a refusal with its status and its words,
 * else what the test said, else nothing. `restore` puts the real fetch back.
 */
export function standInDoors(answers: Record<string, DoorAnswer> = {}) {
  const calls: DoorCall[] = [];
  const before = globalThis.fetch;
  const stand = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
    const url = new URL(String(input), 'http://stand.in');
    const call: DoorCall = {
      method: (init?.method ?? 'GET').toUpperCase(),
      path: url.pathname,
      query: Object.fromEntries(url.searchParams),
      body: typeof init?.body === 'string' ? JSON.parse(init.body) : undefined,
    };
    calls.push(call);
    const a = answers[`${call.method} ${call.path}`];
    const r: Reply = typeof a === 'function' ? await a(call) : (a ?? {});
    const status = r.error ? r.error.status || 400 : (r.status ?? 200);
    const body = r.error ?? r.data ?? null;
    return { ok: status >= 200 && status < 300, status, json: async () => body } as unknown as Response;
  };
  globalThis.fetch = stand as typeof globalThis.fetch;
  return {
    answers,
    calls,
    /** Every call to one door, "METHOD /path", in order. */
    called: (door: string) => calls.filter((c) => `${c.method} ${c.path}` === door),
    clear: () => void calls.splice(0),
    restore: () => {
      globalThis.fetch = before;
    },
  };
}

/** The person on this phone, in the tests. */
export const PERSON = { did: 'did:sbg:person:wanjiru', phone: '+254712345678', name: 'Wanjiru Kamau' };

/** Who the server says is signed in. */
export function personView(over: Record<string, unknown> = {}) {
  return { personId: PERSON.did, roles: [], hasPin: true, createdAt: '2026-12-01T08:00:00.000Z', displayName: PERSON.name, ...over };
}

/** What signing in answers: the person, and a token for their session. */
export function signedIn(over: Record<string, unknown> = {}) {
  return { ...personView(), token: { access_token: 'tok-wanjiru', expires_in: 3600 }, ...over };
}

/**
 * The Send app's hook, run as the app runs it; `signedIn` keeps the person's session on this phone first, as a phone they
 * signed in on before does. `made` is who a client was made for, `seeded` the tokens it was given; `stop` closes the app and
 * puts the real fetch back.
 */
export async function runSendApp(server: ReturnType<typeof standInServer>, doors: ReturnType<typeof standInDoors>, opts: { signedIn?: boolean } = {}) {
  if (opts.signedIn) {
    saveDid(PERSON.did);
    savePhone(PERSON.phone);
  }
  const made: string[] = [];
  const seeded: unknown[] = [];
  const base = server.make();
  const client = { ...base, client: { ...base.client, seed: async (token: unknown) => void seeded.push(token) } } as ConsumerClient;
  const make = (did: string) => {
    made.push(did);
    return client;
  };
  const run = await runHook(() => useSendApp(make));
  return {
    made,
    seeded,
    get state() {
      return run.current.state;
    },
    get actions() {
      return run.current.actions;
    },
    get parcelBack() {
      return run.current.parcelBack;
    },
    /** Do something as the person does, and let what it set going land. */
    act: (fn: (actions: ReturnType<typeof useSendApp>['actions']) => unknown) => run.act((now) => fn(now.actions)),
    stop: async () => {
      await run.stop();
      doors.restore();
    },
  };
}

/** Two shops of the network, as the open door lists them: where a parcel starts, and where it goes. */
export const SHOP_A = { did: 'did:sbg:pudo:mama-njeri', shopName: 'Mama Njeri Stores', zone: 'nairobi', country: 'KE', location: { lat: -1.2921, lng: 36.8219 }, openState: 'open', pricePerParcel: 100 };
export const SHOP_B = { did: 'did:sbg:pudo:kisumu-corner', shopName: 'Kisumu Corner Shop', zone: 'kisumu', country: 'KE', location: { lat: -0.0917, lng: 34.768 }, openState: 'open', pricePerParcel: 100 };
export const SHOP_C = { did: 'did:sbg:pudo:nakuru-hub', shopName: 'Nakuru Hub Shop', zone: 'nakuru', country: 'KE', location: { lat: -0.3031, lng: 36.08 }, openState: 'open', pricePerParcel: 100 };

/** A price, as the open door gives it: the gross is what the counter collects, tax included; the net is without it. */
export function quoteOf(gross: number, over: Record<string, unknown> = {}) {
  return { currency: 'KES', hops: [], nodes: [], legs: [], locked: { gross, net: Math.round(gross / 1.16) }, ...over };
}

/** The open doors of a parcel measured, priced and booked: a medium parcel, the three shops, and a price. */
export function wizardDoors(over: Record<string, DoorAnswer> = {}): Record<string, DoorAnswer> {
  return {
    'POST /v1/sbg/size/classify': { data: { size: 'M', cargoClass: 'parcel', dedicated: false } },
    'GET /v1/sbg/network/points': { data: [SHOP_A, SHOP_B, SHOP_C] },
    'GET /v1/sbg/quote': { data: quoteOf(450) },
    ...over,
  };
}
