import type { components } from '../../lib/sbg';
import { readerLocale, type MessageKey, type Translate } from '../../shared/i18n';
import { haversineKm, type GeoPoint } from '../../shared/geo';

/*
 * 2026-11-12 — SAVED TRIPS, LIKE AN ALARM (the owner: "driving route a to b monday to saturday from 5:30 AM and from b to a
 * monday to saturday from 16:00 PM"). What the Driver app says of a trip, and what it sends to save one. A week runs Sunday
 * (0) to Saturday (6).
 *
 * 2026-12-03 — ONE LIST OF ROUTES (the owner: "it should (like a contact page) open a list with routes and a clear + Add
 * new route … Next time they can just choose that route from their current location to a saved destination"). A route is
 * a saved trip that may have no days: then it has no time and no reminder, and is only there to be chosen. It is called
 * by where it goes, and may start where the phone is.
 */
export type SavedTrip = components['schemas']['SavedTripView'];

/** The days a trip runs, said short: "Mon–Sat", "Mon, Wed, Fri", "Every day" — three or more in a row said as their ends. */
export function tripDaysWords(days: readonly number[], t: Translate, words: 'driver.trips' | 'fleet.trips'): string {
  const set = [...new Set(days)].filter((d) => d >= 0 && d <= 6).sort((a, b) => a - b);
  if (set.length === 7) return t(`${words}.everyDay` as MessageKey);
  const word = (d: number) => t(`${words}.day.${d}` as MessageKey);
  const runs: number[][] = [];
  for (const d of set) {
    const last = runs[runs.length - 1];
    if (last && d === last[last.length - 1] + 1) last.push(d);
    else runs.push([d]);
  }
  return runs.map((r) => (r.length >= 3 ? `${word(r[0])}–${word(r[r.length - 1])}` : r.map(word).join(', '))).join(', ');
}

/** When the next run is, in words: today, tomorrow, or its weekday — `today` the phone's own date (YYYY-MM-DD). */
export function nextWords(next: { day: string; clock: string } | undefined, today: string, t: Translate, words: 'driver.trips' | 'fleet.trips'): string | null {
  if (!next) return null;
  const tomorrow = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
  if (next.day === today) return t(`${words}.today` as MessageKey, { clock: next.clock });
  if (next.day === tomorrow) return t(`${words}.tomorrow` as MessageKey, { clock: next.clock });
  const weekday = new Date(`${next.day}T00:00:00Z`).getUTCDay();
  return t(`${words}.onDay` as MessageKey, { day: t(`${words}.day.${weekday}` as MessageKey), date: String(Number(next.day.slice(8, 10))), clock: next.clock });
}

export interface TripEndInput {
  label: string;
  lat: number;
  lng: number;
}

/** What a route is called: its name where it was given one, else where it goes. */
export function routeTitle(trip: Pick<SavedTrip, 'name' | 'to'>): string {
  return trip.name?.trim() || trip.to.label;
}

/** A route as it is saved or changed: where it goes, where it starts (or that it starts where the phone is), its days and time. */
export interface RouteDraft {
  name?: string;
  from: TripEndInput;
  /** It starts where the phone is when it is gone on; `from` is then where it was saved. */
  fromHere: boolean;
  to: TripEndInput;
  days: readonly number[];
  startTime?: string;
  zone?: string;
  /** The least a load must pay to be shown on this route; none: every load. */
  minEarn?: number;
}

/**
 * What is sent to save or change a route: ALL of it, each time — the server keeps what it is sent, so a field left out
 * is a field taken off (the days, the start where the phone is). The name goes empty too: an empty name is a name taken
 * off, and so does the least a load must pay (0: none). No days: no time is sent. Nothing until complete: both ends named, and a time where there are days.
 */
export function routeBody(d: RouteDraft): Record<string, unknown> | null {
  const days = [...new Set(d.days)].filter((x) => x >= 0 && x <= 6).sort((a, b) => a - b);
  if (!d.from.label.trim() || !d.to.label.trim()) return null;
  if (days.length && !/^([01]\d|2[0-3]):[0-5]\d$/.test(d.startTime ?? '')) return null;
  return {
    name: d.name?.trim() ?? '',
    fromLabel: d.from.label.trim(),
    fromLat: d.from.lat,
    fromLng: d.from.lng,
    toLabel: d.to.label.trim(),
    toLat: d.to.lat,
    toLng: d.to.lng,
    days,
    ...(days.length ? { startTime: d.startTime } : {}),
    ...(d.fromHere ? { fromHere: true } : {}),
    ...(d.zone ? { zone: d.zone } : {}),
    minEarn: d.minEarn && d.minEarn > 0 ? d.minEarn : 0,
  };
}

/** A saved route as a draft, to change one thing about it and send the rest as it stands. */
export function draftOf(trip: SavedTrip): RouteDraft {
  return { name: trip.name, from: trip.from, fromHere: Boolean(trip.fromHere), to: trip.to, days: trip.days, startTime: trip.startTime, zone: trip.zone, minEarn: trip.minEarn };
}

/**
 * The list as a driver reads it, like contacts: by what each route is called, so a route is where it was yesterday.
 * (It was the next to run first: a list that changed its order between the morning and the afternoon.)
 */
export function tripsInOrder(trips: readonly SavedTrip[]): SavedTrip[] {
  const by = (a: string, b: string) => a.localeCompare(b, readerLocale(), { sensitivity: 'base', numeric: true });
  return [...trips].sort((a, b) => by(routeTitle(a), routeTitle(b)) || (a.startTime ?? '').localeCompare(b.startTime ?? '') || a.tripId.localeCompare(b.tripId));
}

/**
 * 2026-12-02 — ONE TRIP CHANGED, PUT IN THE LIST WE HOLD: the server answered with the trip as it is now, so the whole
 * list is not asked for again — on thin data that second request was half the wait.
 */
export function withTrip(trips: readonly SavedTrip[] | null, changed: SavedTrip): SavedTrip[] {
  const kept = (trips ?? []).filter((x) => x.tripId !== changed.tripId);
  return tripsInOrder([...kept, changed]);
}

const near = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => Math.abs(a.lat - b.lat) < 1e-4 && Math.abs(a.lng - b.lng) < 1e-4;

/**
 * Whether a trip already has its way back saved: another of the driver's trips from its end to its start — or one that
 * goes to its start from wherever the phone is, which is a way back from anywhere.
 */
export function hasWayBack(trip: SavedTrip, all: readonly SavedTrip[]): boolean {
  return all.some((x) => x.tripId !== trip.tripId && near(x.to, trip.from) && (x.fromHere || near(x.from, trip.to)));
}

/** A route tapped this close to where it goes (km): the driver is there already. */
export const ALREADY_THERE_KM = 0.2;

/**
 * Where a route is gone on from. One with a start of its own: there. One that starts where the phone is: where the phone
 * is (`here`) — or, standing at its end already, nowhere (`there`); with no position, where it was saved (`saved`), unless
 * it was saved at its end, when there is no road to set until the phone can say (`noHere`).
 */
export function startOf(trip: Pick<SavedTrip, 'from' | 'to' | 'fromHere'>, here: GeoPoint | null, hereLabel: string): { from: TripEndInput; saved: boolean } | { there: true } | { noHere: true } {
  if (!trip.fromHere) return { from: trip.from, saved: false };
  if (here) return haversineKm(here, trip.to) < ALREADY_THERE_KM ? { there: true } : { from: { label: hereLabel, lat: here.lat, lng: here.lng }, saved: false };
  return haversineKm(trip.from, trip.to) < ALREADY_THERE_KM ? { noHere: true } : { from: trip.from, saved: true };
}

/** The way back of a route with a start of its own: its ends turned round, on the same days at the time given. */
export function wayBackOf(trip: SavedTrip, startTime?: string): RouteDraft {
  return { from: trip.to, fromHere: false, to: trip.from, days: startTime ? trip.days : [], startTime, zone: trip.zone };
}

/** The phone's own clock, said as a zone (Europe/Amsterdam) — the server's country clock where it cannot say. */
export function phoneZone(): string | undefined {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}
