import { clocksOfCountry, isTimeZone, offsetAt, zonesOfCountry } from './fleet-clock';
import { ZONE_PLACES } from './hub-clock.points';

/*
 * 2026-12-10 — A HUB'S CLOCK, FROM ITS PIN WHERE ITS COUNTRY KEEPS MORE THAN ONE. A country with one clock gives every hub that clock
 * (as before). In a country with several — the Democratic Republic of the Congo's west and east, mainland Spain and the Canary
 * Islands — the hub's pin says which: the clock of the zone whose own place (the time-zone database's zone.tab, hub-clock.points.ts)
 * lies nearest it. Near a line between two clocks the nearest place is not proof, so a pin whose nearest place of another clock is
 * not clearly farther (CLEARLY_NEARER) gets no clock — the same "do not guess" the country rule keeps: the screens then go by their
 * own clock, and cut-off times wait to be set. No dependency and no map of borders: the platform's own database of zones is asked.
 *
 * 2026-12-10 — AND ITS OWNER'S CHOICE, READ FIRST (the coordinator, settled by common practice: as a device asks its time zone). In a
 * country of several clocks the hub's owner picks one of its own country's places in Hub settings; kept on the hub, it is the hub's
 * clock while it stays one of that country's. A company keeps its own record: staff do not set it.
 */

/** How much nearer the nearest zone's place must be than the nearest place of ANOTHER clock: three quarters of its distance or less. */
export const CLEARLY_NEARER = 0.75;

/** Where a hub's clock comes from: its owner's choice, its country's only clock, or its pin. */
export type HubClockFrom = 'owner' | 'country' | 'pin';

/** The distance between two points on the earth, in km (haversine). */
export function kmBetween(a: { lat: number; lng: number }, b: { lat: number; lng: number }): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLng = (b.lng - a.lng) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** A zone's clock through the year: its distance from UTC at four moments a quarter apart (what clocksOfCountry compares). */
const signature = (zone: string, now: number) => [0, 91, 182, 273].map((d) => offsetAt(now + d * 86_400_000, zone)).join(',');

const isPin = (p: { lat?: number; lng?: number } | undefined): p is { lat: number; lng: number } => {
  const lat = p?.lat;
  const lng = p?.lng;
  return typeof lat === 'number' && typeof lng === 'number' && Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && !(lat === 0 && lng === 0);
};

/**
 * The clocks a hub's owner may choose from: where its country keeps more than one clock, each of that country's places in the
 * time-zone database (one per zone, as a device lists them); none where the country keeps one. Only zones this server knows.
 */
export function hubClockChoices(country: string | undefined, now: number): string[] {
  const clocks = clocksOfCountry(country, now);
  if (clocks.length < 2) return [];
  const places = (ZONE_PLACES[(country ?? '').trim().toUpperCase()] ?? []).map(([zone]) => zone);
  const all = places.length ? places : clocks;
  return [...new Set(all)].filter((zone) => isTimeZone(zone));
}

/** Is this a clock the owner of a hub in this country may choose? */
export function isHubClockChoice(country: string | undefined, zone: string | undefined, now: number): boolean {
  return Boolean(zone) && hubClockChoices(country, now).includes(zone!);
}

/** The clock a hub's pin says, where its country keeps several: the nearest place's, if clearly nearer than another clock's. */
function clockByPin(country: string | undefined, pin: { lat?: number; lng?: number } | undefined, clocks: string[], now: number): string | undefined {
  if (!isPin(pin)) return undefined;
  const places = ZONE_PLACES[(country ?? '').trim().toUpperCase()] ?? [];
  const known = new Map(clocks.map((c) => [signature(c, now), c]));
  const near = places
    .map(([zone, lat, lng]) => {
      try {
        return { zone, clock: known.get(signature(zone, now)), km: kmBetween(pin, { lat, lng }) };
      } catch {
        return { zone, clock: undefined, km: Number.POSITIVE_INFINITY };
      }
    })
    .filter((p): p is { zone: string; clock: string; km: number } => Boolean(p.clock))
    .sort((a, b) => a.km - b.km);
  if (!near.length) return undefined;
  const nearest = near[0];
  const other = near.find((p) => p.clock !== nearest.clock);
  if (other && nearest.km > other.km * CLEARLY_NEARER) return undefined;
  // The nearest place's own zone where the country names it (Madrid, not Ceuta, for a hub in Madrid: the same clock either way).
  return zonesOfCountry(country).includes(nearest.zone) ? nearest.zone : nearest.clock;
}

/**
 * A hub's clock and where it comes from: its owner's choice where that is one of its country's; else its country's one clock; else
 * the one its pin is clearly nearest; else none (`from` absent).
 */
export function hubClockReading(
  country: string | undefined,
  pin: { lat?: number; lng?: number } | undefined,
  now: number,
  chosen?: string,
): { zone?: string; from?: HubClockFrom } {
  if (chosen && isHubClockChoice(country, chosen, now)) return { zone: chosen, from: 'owner' };
  const clocks = clocksOfCountry(country, now);
  if (clocks.length === 1) return { zone: clocks[0], from: 'country' };
  if (clocks.length === 0) return {};
  const byPin = clockByPin(country, pin, clocks, now);
  return byPin ? { zone: byPin, from: 'pin' } : {};
}

/** A clock's place, from its zone's name, as a device lists it: "Africa/Lubumbashi" → "Lubumbashi". */
export function clockPlaceOf(zone: string): string {
  return (zone.split('/').pop() || zone).replace(/_/g, ' ');
}

/**
 * 2026-12-10 — what a hub whose owner's choice is no longer one of its country's clocks publishes (NotificationDispatcher): its
 * owner is told, once for that choice, and the notice opens the hub's clock in one tap (`?go=clock`).
 */
export interface HubClockLostTold {
  /** The account the hub signs in with: its bell. */
  did: string;
  mdpId: string;
  /** The choice no longer kept, as it was chosen. */
  zone: string;
}

/** The clock a hub keeps: its owner's choice, its country's one, or — where the country keeps several — its pin's; else none. */
export function hubClockOf(country: string | undefined, pin: { lat?: number; lng?: number } | undefined, now: number, chosen?: string): string | undefined {
  return hubClockReading(country, pin, now, chosen).zone;
}
