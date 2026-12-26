/**
 * The phone's own position — the one fact the whole live half of this network runs on.
 *
 * A load "near you", a patch a rider works, the market's read on where supply actually is, the fleet map:
 * every one of them is a lie without a real fix. This is the thin, guarded seam that produces one.
 *
 * Deliberately small and defensive, because it runs on a $40 Android in a pocket:
 *  - permission is never assumed, and a refusal is a normal outcome, not an error state;
 *  - readings are throttled by TIME and by DISTANCE, so a phone sitting on a counter costs nothing;
 *  - everything is wrapped, because a geolocation callback that throws takes the watch down with it.
 */

import { haversineKm, type GeoPoint } from './geo';

export interface WatchOptions {
  /** Never report more often than this, however chatty the device is. */
  minMs?: number;
  /** …and never report a fix that has barely moved (km). A parked phone's GPS drifts all day. */
  minKm?: number;
  /** 2026-12-26 — location is refused to this app, or switched off on the phone. */
  onRefused?: () => void;
}

/** Stop watching. Safe to call twice. */
export type StopWatch = () => void;

const DEFAULT_MIN_MS = 60_000;
const DEFAULT_MIN_KM = 0.2;

/**
 * 2026-11-10 — WHERE THE PHONE WAS AT A HANDOVER: the reading sent beside a load's pickup or delivery, a door where it
 * could not be delivered, or a bag taken on its seal — or that there was none. The photo itself goes stripped of its
 * hidden data, so the position is read here, at the moment of the act, never out of the picture.
 */
export type HandoverFix = { lat: number; lng: number; accuracyM?: number; fixAt?: string } | { none: true };

/** A reading this fresh is the phone's position at the act: the shift's own watch usually has one. */
export const HANDOVER_FIX_FRESH_MS = 30_000;

/** The latest reading the phone gave anywhere in this app, with how sure it was, when, and how fast it was going. */
let lastFix: { lat: number; lng: number; accuracyM?: number; ms: number; speedMps?: number; heading?: number } | null = null;

/** Two readings further apart than this say nothing about the speed between them. */
const SPEED_FROM_TWO_MS = 5 * 60_000;

/**
 * How fast the phone was going: the phone's own figure where it gives one; else worked out from the reading before, when
 * that was a few minutes ago at most. Moved less than the two readings are sure of: standing. Else unknown.
 */
function speedOf(pos: GeolocationPosition, ms: number, accuracyM: number | undefined): number | undefined {
  const own = pos.coords.speed;
  if (typeof own === 'number' && Number.isFinite(own) && own >= 0) return own;
  if (!lastFix || ms <= lastFix.ms || ms - lastFix.ms > SPEED_FROM_TWO_MS) return undefined;
  const metres = haversineKm(lastFix, { lat: pos.coords.latitude, lng: pos.coords.longitude }) * 1000;
  if (metres <= (accuracyM ?? 0) + (lastFix.accuracyM ?? 0)) return 0;
  return metres / ((ms - lastFix.ms) / 1000);
}

function remember(pos: GeolocationPosition): void {
  const { latitude: lat, longitude: lng, accuracy, heading } = pos.coords;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return;
  const ms = Number.isFinite(pos.timestamp) ? pos.timestamp : Date.now();
  const accuracyM = Number.isFinite(accuracy) ? Math.round(accuracy) : undefined;
  const speedMps = speedOf(pos, ms, accuracyM);
  lastFix = { lat, lng, ...(accuracyM !== undefined ? { accuracyM } : {}), ms, ...(speedMps !== undefined ? { speedMps } : {}), ...(typeof heading === 'number' && heading >= 0 && heading <= 360 ? { heading } : {}) };
}

/** A reading older than this is not sent with an age: the phone's own count is not to be believed. */
const AGE_MOST_S = 600;
const SPEED_MOST_KMH = 300;
const ACCURACY_MOST_M = 100_000;

/**
 * 2026-12-26 — WHAT GOES WITH A POSITION: how fast, which way, how sure the phone was, and how long ago it took the reading — in seconds, so
 * a phone whose clock is wrong is still right about it. Only what the phone gave; a direction only on the move.
 */
export function readingSaid(now: number = Date.now()): { speedKmh?: number; heading?: number; accuracyM?: number; ageS?: number } {
  if (!lastFix) return {};
  const kmh = lastFix.speedMps === undefined ? undefined : Math.round(lastFix.speedMps * 3.6);
  const ageS = Math.round((now - lastFix.ms) / 1000);
  return {
    ...(kmh !== undefined && kmh <= SPEED_MOST_KMH ? { speedKmh: kmh } : {}),
    ...(lastFix.heading !== undefined && (lastFix.speedMps ?? 0) > 1 ? { heading: Math.round(lastFix.heading) } : {}),
    ...(lastFix.accuracyM !== undefined && lastFix.accuracyM <= ACCURACY_MOST_M ? { accuracyM: lastFix.accuracyM } : {}),
    ...(ageS > 0 && ageS <= AGE_MOST_S ? { ageS } : {}),
  };
}

/** As sent: rounded to about a metre, the reading's own time. */
function asFix(f: { lat: number; lng: number; accuracyM?: number; ms: number }): HandoverFix {
  const r = (n: number) => Math.round(n * 1e6) / 1e6;
  return { lat: r(f.lat), lng: r(f.lng), ...(f.accuracyM !== undefined ? { accuracyM: f.accuracyM } : {}), fixAt: new Date(f.ms).toISOString() };
}

/**
 * The phone's position for a handover: the shift's latest reading if it is fresh, else asked now, waiting no longer than
 * `timeoutMs`. Never fails: no position is an answer (`{ none: true }`), and the handover goes ahead with it.
 */
export async function handoverFix(timeoutMs = 6_000, now: () => number = Date.now): Promise<HandoverFix> {
  if (lastFix && now() - lastFix.ms <= HANDOVER_FIX_FRESH_MS) return asFix(lastFix);
  if (!canLocate()) return { none: true };
  const got = await new Promise<boolean>((resolve) => {
    let settled = false;
    const done = (ok: boolean) => {
      if (!settled) {
        settled = true;
        resolve(ok);
      }
    };
    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          remember(pos);
          done(true);
        },
        () => done(false),
        { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: HANDOVER_FIX_FRESH_MS },
      );
    } catch {
      done(false);
    }
  });
  return got && lastFix ? asFix(lastFix) : { none: true };
}

/** For tests: forget the last reading. */
export function forgetFix(): void {
  lastFix = null;
}

/**
 * 2026-12-03 — WHERE THE PHONE IS, WITHOUT THE WAIT. A route tapped or a search near me asked the phone every time — up to
 * eight seconds on a phone whose position had gone to sleep — while the shift's own watch had a reading from moments ago.
 * A reading this fresh stands for where the phone is now; a vaguer one than `HERE_ROUGH_M` is a mast's guess, not a place.
 */
export const HERE_FRESH_MS = 120_000;
export const HERE_ROUGH_M = 1_000;

/**
 * 2026-12-03 — ON THE MOVE, FRESHER. At 80 km/h two minutes is nearly 3 km: on a search for loads within 1 or 2 km, a
 * reading that old is somewhere else. A phone going faster than a walk (`MOVING_MPS`, about 11 km/h) is where its reading
 * says for `HERE_FRESH_MOVING_MS` only; standing, or its speed unknown, the two minutes hold.
 */
export const MOVING_MPS = 3;
export const HERE_FRESH_MOVING_MS = 30_000;

/** The phone's latest reading, if it is fresh and sure enough to stand for where it is now; else nothing. */
export function recentPosition(now: number = Date.now()): GeoPoint | null {
  const fresh = lastFix?.speedMps !== undefined && lastFix.speedMps >= MOVING_MPS ? HERE_FRESH_MOVING_MS : HERE_FRESH_MS;
  if (!lastFix || now - lastFix.ms > fresh) return null;
  if (lastFix.accuracyM !== undefined && lastFix.accuracyM > HERE_ROUGH_M) return null;
  return { lat: lastFix.lat, lng: lastFix.lng };
}

/**
 * 2026-12-03 — A READING WHOSE SPEED NOBODY KNOWS. Some phones give no speed, and one reading gives nothing to work it out
 * from: two minutes old, such a phone may be 2 km down the road. Older than a moving phone's half minute, it is a reading
 * to check — used at once all the same, so nobody waits for the phone.
 */
export function readingUnsure(now: number = Date.now()): boolean {
  return Boolean(lastFix) && lastFix!.speedMps === undefined && now - lastFix!.ms > HERE_FRESH_MOVING_MS;
}

/**
 * Where the phone is: a fresh reading at once, else asked now, waiting no longer than `timeoutMs`. With `onNewer`, a
 * reading given at once that is unsure (`readingUnsure`) is checked: the phone is asked again, and the newer position
 * handed over — for the caller to say whether it moved far enough to matter.
 */
export function herePosition(timeoutMs = 10_000, onNewer?: (p: GeoPoint) => void): Promise<GeoPoint | null> {
  const recent = recentPosition();
  if (!recent) return currentPosition(timeoutMs);
  if (onNewer && readingUnsure()) {
    void currentPosition(timeoutMs).then((p) => {
      if (!p) return;
      try {
        onNewer(p);
      } catch {
        /* a bad handler must not take the reading down with it */
      }
    });
  }
  return Promise.resolve(recent);
}

/**
 * Decide whether a new fix is worth reporting. Pure, so the throttle is testable without a browser: the
 * expensive half of this feature is the judgement, not the plumbing.
 */
export function shouldReport(
  next: GeoPoint,
  last: { at: GeoPoint; ms: number } | null,
  nowMs: number,
  opts: WatchOptions = {},
): boolean {
  if (!Number.isFinite(next.lat) || !Number.isFinite(next.lng)) return false;
  if (!last) return true; // the first fix always counts — it is the one that turns everything on
  const minMs = opts.minMs ?? DEFAULT_MIN_MS;
  const minKm = opts.minKm ?? DEFAULT_MIN_KM;
  // Either gate alone is enough to report: a driver who has moved a long way deserves to be found before the
  // clock says so, and a driver parked for an hour should still be confirmed as parked THERE.
  return nowMs - last.ms >= minMs || haversineKm(last.at, next) >= minKm;
}

/**
 * A phone standing still may say nothing at all: many devices only call a watch when the fix changes. So ask once
 * every so often as well, and a vehicle parked for an hour is confirmed as parked THERE (round 16: its fleet is told
 * when it stands too long). A phone that cannot answer stays silent — which the server reads as a phone gone dark,
 * never as a vehicle standing still. Returns a stop function, like the watch.
 */
export function askEvery(onFix: (p: GeoPoint) => void, everyMs: number, ask: () => Promise<GeoPoint | null> = () => currentPosition()): StopWatch {
  const id = setInterval(() => {
    void ask().then((p) => {
      if (!p) return;
      try {
        onFix(p);
      } catch {
        /* a bad handler must not stop the asking */
      }
    });
  }, everyMs);
  return () => clearInterval(id);
}

/** Is a position available at all on this device/browser? */
export function canLocate(): boolean {
  return typeof navigator !== 'undefined' && 'geolocation' in navigator;
}

/**
 * One-shot: where am I now? Resolves null when the device cannot say or the driver says no — which is a
 * normal answer, and callers must have a way to carry on without it (name a place instead).
 */
export function currentPosition(timeoutMs = 10_000): Promise<GeoPoint | null> {
  if (!canLocate()) return Promise.resolve(null);
  return new Promise((resolve) => {
    let settled = false;
    const done = (p: GeoPoint | null) => {
      if (!settled) {
        settled = true;
        resolve(p);
      }
    };
    try {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          remember(pos);
          done({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        },
        () => done(null),
        { enableHighAccuracy: true, timeout: timeoutMs, maximumAge: 30_000 },
      );
    } catch {
      done(null);
    }
  });
}

/**
 * Follow the phone while the shift lasts, reporting only fixes worth reporting. Returns a stop function;
 * calling it releases the watch, which matters — a forgotten watch is a battery drain on a device whose
 * owner is working a 12-hour day on it.
 */
export function watchPosition(onFix: (p: GeoPoint) => void, opts: WatchOptions = {}): StopWatch {
  if (!canLocate()) return () => undefined;
  let last: { at: GeoPoint; ms: number } | null = null;
  let id: number | null = null;
  try {
    id = navigator.geolocation.watchPosition(
      (pos) => {
        remember(pos); // every reading, reported or not: a handover asks for the freshest
        const next = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        const now = Date.now();
        if (!shouldReport(next, last, now, opts)) return;
        last = { at: next, ms: now };
        try {
          onFix(next);
        } catch {
          /* a bad handler must not kill the watch — the next fix should still get through */
        }
      },
      // Refused, or no signal: silence is the honest outcome, not an error banner. A refusal is said to whoever asked to know.
      (e) => {
        if (e?.code === 1) opts.onRefused?.();
      },
      { enableHighAccuracy: true, maximumAge: 30_000, timeout: 30_000 },
    );
  } catch {
    return () => undefined;
  }
  return () => {
    if (id != null) {
      try {
        navigator.geolocation.clearWatch(id);
      } catch {
        /* already gone */
      }
      id = null;
    }
  };
}
