import { clocksOfCountry, offsetAt, zonesOfCountry } from './fleet-clock';
import { ZONE_PLACES } from './hub-clock.points';

/*
 * 2026-12-10 — A HUB'S CLOCK, FROM ITS PIN WHERE ITS COUNTRY KEEPS MORE THAN ONE. A country with one clock gives every hub that clock
 * (as before). In a country with several — the Democratic Republic of the Congo's west and east, mainland Spain and the Canary
 * Islands — the hub's pin says which: the clock of the zone whose own place (the time-zone database's zone.tab, hub-clock.points.ts)
 * lies nearest it. Near a line between two clocks the nearest place is not proof, so a pin whose nearest place of another clock is
 * not clearly farther (CLEARLY_NEARER) gets no clock — the same "do not guess" the country rule keeps: the screens then go by their
 * own clock, and cut-off times wait to be set. No dependency and no map of borders: the platform's own database of zones is asked.
 */

/** How much nearer the nearest zone's place must be than the nearest place of ANOTHER clock: three quarters of its distance or less. */
export const CLEARLY_NEARER = 0.75;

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

/** The clock a hub keeps: its country's one, or — where the country keeps several — the one its pin is clearly nearest; else none. */
export function hubClockOf(country: string | undefined, pin: { lat?: number; lng?: number } | undefined, now: number): string | undefined {
  const clocks = clocksOfCountry(country, now);
  if (clocks.length === 1) return clocks[0];
  if (clocks.length === 0 || !isPin(pin)) return undefined;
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
