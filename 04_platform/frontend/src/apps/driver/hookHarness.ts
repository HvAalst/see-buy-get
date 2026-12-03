import { h, render } from 'preact';
import { act } from 'preact/test-utils';
import type { SbgError } from '../../lib/sbg';
import { currentPosition, forgetFix } from '../../shared/position';
import type { DriverClient } from './api';
import { saveDid } from './storage';
import { useDriverApp } from './useDriverApp';

/**
 * THE DRIVER APP, RUN WITH A STAND-IN SERVER AND A STAND-IN PHONE — for the tests (2026-12-03 — the owner: "fix as
 * recommended", after the weakness that what the app does over time was checked by reading its source).
 *
 * The app's own hook runs whole: it signs in from the phone's kept driver, reads its shift, follows the phone, and every
 * call it makes to the server is written down and answered as the test says. The phone is asked where it is, and the test
 * answers — now, later, or not at all — so a reading that is old, one that comes after the search, and a driver who has
 * moved on in between are all things a test can make happen.
 *
 * Only tests import this. It is not part of any app.
 */

export type Reply = { data?: unknown; error?: SbgError | null };
type Answer = Reply | ((...args: never[]) => Reply | Promise<Reply>);

/** A promise the test lets go of when it says: an answer that arrives after something else has happened. */
export function later<T = Reply>(): { promise: Promise<T>; resolve: (v: T) => void } {
  let resolve!: (v: T) => void;
  const promise = new Promise<T>((done) => (resolve = done));
  return { promise, resolve };
}

/** A stand-in server: every call written down, and answered as the test said — else with nothing, as a quiet server. */
export function standInServer(answers: Record<string, Answer> = {}) {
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
          return Promise.resolve(out).then((r) => ({ data: r.data ?? null, error: r.error ?? null }));
        };
      },
    },
  );
  const client = { api, client: { session: { clear: () => undefined }, sbg: null }, notifications: null, conversations: null } as unknown as DriverClient;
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

export type Reading = { lat: number; lng: number; accuracyM?: number; speedMps?: number | null; ageMs?: number };

function asPosition(p: Reading): GeolocationPosition {
  return {
    coords: { latitude: p.lat, longitude: p.lng, accuracy: p.accuracyM ?? 10, speed: p.speedMps ?? null, altitude: null, altitudeAccuracy: null, heading: null },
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
  let n = 0;
  const geolocation = {
    getCurrentPosition: (ok: PositionCallback, no?: PositionErrorCallback | null) => void asks.push({ ok, no }),
    watchPosition: (ok: PositionCallback) => {
      watches.set(++n, ok);
      return n;
    },
    clearWatch: (id: number) => void watches.delete(id),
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

/** Let every answer already given land, and every effect that follows it run. */
export async function settle(rounds = 8): Promise<void> {
  for (let i = 0; i < rounds; i++) await act(async () => void (await new Promise((done) => setTimeout(done, 0))));
}

/**
 * The Driver app's hook, run as the app runs it, for the driver kept on this phone. Its state and actions as they are
 * now; `stop` unmounts it, as closing the app does.
 */
export async function runDriverApp(server: ReturnType<typeof standInServer>, did = 'did:sbg:driver:amos') {
  saveDid(did);
  const seen: { current: ReturnType<typeof useDriverApp> | null } = { current: null };
  function Probe() {
    seen.current = useDriverApp(server.make);
    return null;
  }
  const host = document.createElement('div');
  await act(async () => render(h(Probe, null), host));
  await settle();
  return {
    did,
    get state() {
      return seen.current!.state;
    },
    get actions() {
      return seen.current!.actions;
    },
    /** Do something as the driver does, and let what it set going land. */
    async act(fn: (actions: ReturnType<typeof useDriverApp>['actions']) => unknown) {
      await act(async () => void (await fn(seen.current!.actions)));
      await settle();
    },
    async stop() {
      await act(async () => render(null, host));
    },
  };
}

/** The server's answers for a driver on shift in a van, with nothing set for near me yet. */
export function onShift(over: Record<string, Answer> = {}): Record<string, Answer> {
  return {
    me: { data: { did: 'did:sbg:driver:amos', displayName: 'Amos', status: 'active' } },
    session: { data: { active: true, currency: 'KES', vehicle: { vehicleId: 'veh_1', qr: 'Q1', plate: 'KDA 100A', vehicleClass: 'van', capacityKg: 800, pricePerKm: 40, maxParcelKg: 30, allowsFragile: true, coldChain: false, carriesBulk: false, verified: true }, assignment: { work: null } } },
    claims: { data: { claims: [], remainingCapacityKg: 800 } },
    ...over,
  };
}
