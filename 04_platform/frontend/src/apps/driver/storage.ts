import type { SavedRoute } from './types';

/**
 * Persistence for the two things that must survive a cold start.
 *
 * The legacy page read the driver's identity from `?driver=<did>` on every render, which is
 * fine for a link out of a sign-in page and fatal for an installed PWA: a home-screen launch
 * opens `start_url` with no query string, so the app dead-ended on "Open this app with
 * ?driver=…" forever. The DID is therefore captured from the URL once and kept.
 *
 * Every accessor is try/catch-wrapped: private mode, a locked-down WebView, and a full quota
 * all throw on plain `localStorage` access, and none of them should take the app down.
 */

const DID_KEY = 'glos-driver-did';

function get(key: string): string | null {
  try {
    return globalThis.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

function set(key: string, value: string): void {
  try {
    globalThis.localStorage?.setItem(key, value);
  } catch {
    /* storage unavailable — the session simply will not survive a cold start */
  }
}

function drop(key: string): void {
  try {
    globalThis.localStorage?.removeItem(key);
  } catch {
    /* no-op */
  }
}

export function readDid(): string | null {
  return get(DID_KEY);
}

export function saveDid(did: string): void {
  set(DID_KEY, did);
}

export function clearDid(): void {
  drop(DID_KEY);
}

/**
 * Take the DID from `?driver=` when a sign-in page hands us one, persist it, and strip it
 * back out of the address bar so the identity is never sitting in a shared/bookmarked URL.
 */
export function adoptDidFromUrl(): string | null {
  if (typeof location === 'undefined') return null;
  const fromUrl = new URLSearchParams(location.search).get('driver');
  if (!fromUrl) return readDid();
  saveDid(fromUrl);
  try {
    const url = new URL(location.href);
    url.searchParams.delete('driver');
    history.replaceState(null, '', url.pathname + url.search + url.hash);
  } catch {
    /* no-op */
  }
  return fromUrl;
}

/* ----------------------------------------------------------------- route -- */

/** Namespaced per DID — two drivers sharing a phone must not inherit each other's route. */
const routeKey = (did: string) => `glos-driver-route:${did}`;

export function savedRoute(did: string): SavedRoute | null {
  try {
    return JSON.parse(get(routeKey(did)) || 'null') as SavedRoute | null;
  } catch {
    return null;
  }
}

/**
 * Coordinates are stored alongside the labels deliberately: "repeat my route" then needs no
 * node list at all, so it skips both /mdps and /agents and goes straight to suggest-work —
 * two fewer round trips on the screen a driver taps most often.
 */
export function saveRoute(did: string, route: SavedRoute): void {
  try {
    set(routeKey(did), JSON.stringify(route));
  } catch {
    /* no-op */
  }
}

/* ----------------------------------------------------------------- routes -- */

/**
 * 2026-12-03 — THE DRIVER'S ROUTES, KEPT ON THE PHONE. The list is now the way a driver says where they are going, so it
 * must be there the moment the screen opens — on thin data too, and with no signal at all, where a route chosen still
 * gives the way there in the phone's maps. What the server last said is kept per driver, shown at once, and replaced
 * by its next answer. Kept as read, never trusted for more than showing: every act on a route asks the server.
 */
const tripsKey = (did: string) => `glos-driver-trips:${did}`;

export function keptTrips<T>(did: string): T[] | null {
  try {
    const list = JSON.parse(get(tripsKey(did)) || 'null') as unknown;
    return Array.isArray(list) ? (list as T[]) : null;
  } catch {
    return null;
  }
}

/** Signed out: the list goes with the driver. */
export function forgetTrips(did: string): void {
  drop(tripsKey(did));
}

export function keepTrips(did: string, trips: readonly unknown[]): void {
  try {
    set(tripsKey(did), JSON.stringify(trips));
  } catch {
    /* no-op */
  }
}

/* ---------------------------------------------------------------- radius -- */

/** The patch a rider works, remembered per driver: how far they will ride is a habit, not a setting. */
const radiusKey = (did: string) => `glos-driver-radius:${did}`;

export function savedRadius(did: string): number | null {
  const raw = Number(get(radiusKey(did)));
  return Number.isFinite(raw) && raw >= 1 ? Math.round(raw) : null;
}

export function saveRadius(did: string, km: number): void {
  set(radiusKey(did), String(Math.round(km)));
}

/**
 * 2026-12-03 — and the least a load near them must pay, kept beside it: typed once, where it was typed again at every
 * start of the app. A route keeps its own on the server; this is the one for "Loads near me".
 */
const nearEarnKey = (did: string) => `glos-driver-near-earn:${did}`;

export function savedNearEarn(did: string): number | null {
  const raw = Number(get(nearEarnKey(did)));
  return Number.isFinite(raw) && raw > 0 ? raw : null;
}

export function saveNearEarn(did: string, amount: number | undefined): void {
  if (amount && amount > 0) set(nearEarnKey(did), String(amount));
  else drop(nearEarnKey(did));
}

/**
 * 2026-12-03 — near me's setting is kept on the account too, and this phone holds a change the account has not had yet
 * (no signal, or the app closed first). While it stands, the phone's is the newer: it goes up at the next open instead
 * of being written over by the account's.
 */
const nearPendingKey = (did: string) => `glos-driver-near-pending:${did}`;

export function nearPending(did: string): boolean {
  return get(nearPendingKey(did)) === '1';
}

export function markNearPending(did: string, pending: boolean): void {
  if (pending) set(nearPendingKey(did), '1');
  else drop(nearPendingKey(did));
}
