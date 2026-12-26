import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import type { SbgError } from '../lib/sbg';
import { currentPosition, forgetFix } from './position';

/**
 * AN APP'S OWN HOOK, RUN WITH A STAND-IN SERVER AND A STAND-IN PHONE — for the tests (2026-12-03 — the owner: "fix as
 * recommended", after the weakness that what an app does over time was checked by reading its source; first the Driver
 * app, then the Shop app on the same parts).
 *
 * The hook runs whole, as its app runs it: every call it makes to the server is written down and answered as the test
 * says; the phone is asked where it is and the test answers — now, later, or not at all. What is particular to one app
 * (who is signed in on the phone, what the server says at the start) is in that app's own harness beside its hook.
 *
 * Only tests import this. It is not part of any app.
 */

/** 2026-12-04 — `status` 202 is what the outbox answers for a step kept on the phone without signal. */
export type Reply = { data?: unknown; error?: SbgError | null; status?: number };
export type Answer = Reply | ((...args: never[]) => Reply | Promise<Reply>);

/** The clock the harness itself waits on: the real one, taken before any test puts a pretend clock in its place. */
const realTimeout = globalThis.setTimeout.bind(globalThis);

/** A promise the test lets go of when it says: an answer that arrives after something else has happened. */
export function later<T = Reply>(): { promise: Promise<T>; resolve: (v: T) => void } {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

/**
 * A stand-in server: every call written down, and answered as the test said — else with nothing, as a quiet server. The
 * client it hands the app has the shape every app's client has (`api`, the session, the bell and the conversations).
 */
export function standInServer<C>(answers: Record<string, Answer> = {}) {
  const calls: Array<{ name: string; args: unknown[] }> = [];
  const api = new Proxy(
    {},
    {
      get: (_t, name) => {
        if (typeof name !== 'string' || name === 'then') return undefined;
        return (...args: unknown[]) => {
          calls.push({ name, args });
          const a = answers[name];
          const out = typeof a === 'function' ? (a as (...x: unknown[]) => Reply | Promise<Reply>)(...args) : (a ?? {});
          return Promise.resolve(out).then((r) => ({ data: r.data ?? null, error: r.error ?? null, ...(r.status ? { status: r.status } : {}) }));
        };
      },
    },
  );
  const client = { api, client: { session: { clear: () => undefined }, seed: async () => undefined, sbg: null }, notifications: null, conversations: null } as unknown as C;
  return {
    answers,
    /** The calls made, in order: their names, or the arguments of every call of one name. */
    calls,
    called: (name: string) => calls.filter((c) => c.name === name).map((c) => c.args),
    /** Forget the calls so far — what the boot asked is not what the test is about. */
    clear: () => void calls.splice(0),
    /** Stable, so the app makes its client once. */
    make: () => client,
  };
}

export type Reading = { lat: number; lng: number; accuracyM?: number; speedMps?: number | null; heading?: number; ageMs?: number };

function asPosition(p: Reading): GeolocationPosition {
  return {
    coords: { latitude: p.lat, longitude: p.lng, accuracy: p.accuracyM ?? 10, speed: p.speedMps ?? null, altitude: null, altitudeAccuracy: null, heading: p.heading ?? null },
    timestamp: Date.now() - (p.ageMs ?? 0),
  } as unknown as GeolocationPosition;
}

/**
 * A stand-in phone: the app asks where it is and waits until the test answers (`answer`), or is refused (`refuse`). The
 * shift's watch is told when the phone moves (`moved`). `had` leaves a reading taken a while ago as the phone's latest —
 * as the shift's own watch leaves one — so a search finds it at once.
 */
export function standInPhone() {
  forgetFix();
  const asks: Array<{ ok: PositionCallback; no?: PositionErrorCallback | null }> = [];
  const watches = new Map<number, PositionCallback>();
  const refusals = new Map<number, PositionErrorCallback>();
  let n = 0;
  const geolocation = {
    getCurrentPosition: (ok: PositionCallback, no?: PositionErrorCallback | null) => void asks.push({ ok, no }),
    watchPosition: (ok: PositionCallback, no?: PositionErrorCallback | null) => {
      watches.set(++n, ok);
      if (no) refusals.set(n, no);
      return n;
    },
    clearWatch: (id: number) => {
      watches.delete(id);
      refusals.delete(id);
    },
  };
  Object.defineProperty(globalThis.navigator, 'geolocation', { value: geolocation, configurable: true });
  return {
    /** How many questions the app has asked the phone that are not answered yet. */
    get waiting() {
      return asks.length;
    },
    get watching() {
      return watches.size;
    },
    /** The oldest question answered with this reading. */
    async answer(p: Reading) {
      const a = asks.shift();
      if (!a) throw new Error('the app did not ask the phone where it is');
      await act(async () => a.ok(asPosition(p)));
      await settle();
    },
    async refuse() {
      const a = asks.shift();
      if (!a) throw new Error('the app did not ask the phone where it is');
      await act(async () => a.no?.({ code: 1, message: 'refused' } as GeolocationPositionError));
      await settle();
    },
    /** 2026-12-26 — location switched off for the app while its watch runs: a phone says so once, and tells the watch nothing more. */
    async refuseWatch() {
      await act(async () => {
        for (const no of refusals.values()) no({ code: 1, message: 'refused' } as GeolocationPositionError);
      });
      await settle();
    },
    /** A reading the phone took `ageMs` ago, left as its latest. */
    async had(p: Reading) {
      const asked = currentPosition();
      asks.pop()!.ok(asPosition(p));
      await asked;
    },
    /** The phone has moved: the shift's watch is told. */
    async moved(p: Reading) {
      await act(async () => {
        for (const ok of watches.values()) ok(asPosition(p));
      });
      await settle();
    },
  };
}

/** Let every answer already given land, and every effect that follows it run — on the real clock, whatever the test's. */
export async function settle(rounds = 8): Promise<void> {
  for (let i = 0; i < rounds; i++) await act(async () => void (await new Promise((done) => realTimeout(done, 0))));
}

/** A hook run as its app runs it: what it returns as it is now, a way to act as the person does, and `stop` (the app closed). */
export async function runHook<R>(useIt: () => R) {
  const seen: { current: R | null } = { current: null };
  function Probe() {
    seen.current = useIt();
    return null;
  }
  const host = document.createElement('div');
  await act(async () => render(h(Probe, null), host));
  await settle();
  return {
    get current(): R {
      return seen.current as R;
    },
    /** Do something as the person does, and let what it set going land. */
    async act(fn: (now: R) => unknown) {
      await act(async () => void (await fn(seen.current as R)));
      await settle();
    },
    async stop() {
      await act(async () => render(null, host));
    },
  };
}
