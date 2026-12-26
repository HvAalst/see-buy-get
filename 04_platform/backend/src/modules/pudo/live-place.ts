import type { Assignment, FixSaid } from './fleet.types';
import { isGoogleMapsUrl, isShortMapsLink } from './maps-link';
import type { GeoPoint } from './pudo.types';

/*
 * 2026-12-26 — WHERE A VEHICLE IS SHOWN (the owner: "a screen where the vehicle/driver is at realtime when they have connections"):
 * the phone's reading and the vehicle's own tracker's, held apart on the shift, read here as one place.
 */

/** A tracker heard within this long is where the vehicle is: the driver may be at a counter with the phone in their hand. */
export const TRACKER_LEADS_MS = 3 * 60_000;
/** A trip shared from Google Maps is a link of this length at most; anything longer is not one. */
export const TRIP_LINK_MOST = 500;

/** When a reading was taken, as an ISO time: never ahead of now, and now where nothing (or nothing readable) was said. */
export function takenWhen(at: string | undefined, now: number): string {
  const t = at ? Date.parse(at) : NaN;
  return new Date(Number.isNaN(t) ? now : Math.min(t, now)).toISOString();
}

/** What a reading said beside the place, only what it did say. */
export function beside(said: FixSaid): Omit<FixSaid, 'at'> {
  return {
    ...(said.speedKmh !== undefined ? { speedKmh: Math.round(said.speedKmh) } : {}),
    ...(said.heading !== undefined ? { heading: Math.round(said.heading) } : {}),
    ...(said.accuracyM !== undefined ? { accuracyM: Math.round(said.accuracyM) } : {}),
  };
}

export interface PlaceShown extends Omit<FixSaid, 'at'> {
  location: GeoPoint;
  at: string;
  from: 'app' | 'tracker';
}

/** The place a vehicle on this shift is shown at: its tracker's while that is heard, else the newest of the two; nothing before the first. */
export function placeShown(a: Pick<Assignment, 'location' | 'lastLocatedAt' | 'lastFix' | 'tracker'>, now: number): PlaceShown | undefined {
  const phone: PlaceShown | undefined = a.location && a.lastLocatedAt ? { location: a.location, at: a.lastLocatedAt, ...a.lastFix, from: 'app' } : undefined;
  const tracker: PlaceShown | undefined = a.tracker ? { ...a.tracker, from: 'tracker' } : undefined;
  if (!tracker || !phone) return tracker ?? phone;
  return now - Date.parse(tracker.at) <= TRACKER_LEADS_MS || tracker.at >= phone.at ? tracker : phone;
}

/**
 * 2026-12-26 — A SHIFT AS SOMEBODY ELSE READS IT. The driver and, where their country allows it, their own office read all of it. Staff of ours
 * (`staff`) read where the vehicle is, as they always did, and not the trip the driver shared with their office, nor what their app is
 * doing. An office in a country that keeps it from seeing where its drivers are (`hidden`) reads no place at all.
 */
export function shiftFor<T extends object>(shift: T, sees: 'all' | 'staff' | 'hidden'): T {
  if (sees === 'all') return shift;
  const out = { ...shift } as T & Partial<Assignment>;
  delete out.tripLink;
  delete out.app;
  delete out.tracker;
  if (sees === 'hidden') {
    delete out.location;
    delete out.lastLocatedAt;
    delete out.lastFix;
  }
  return out;
}

/**
 * The link to a trip on Google Maps a driver hands to their office, or nothing where it is not one: https, one of Google's own map
 * addresses, and no longer than one is. It is shown as a link to tap and never opened by us.
 */
export function tripLinkOf(link: string): string | undefined {
  const said = link.trim();
  if (said.length > TRIP_LINK_MOST) return undefined;
  try {
    const u = new URL(said);
    if (u.protocol !== 'https:' || u.username || u.password || u.port) return undefined;
    return isShortMapsLink(u) || isGoogleMapsUrl(u) ? u.toString() : undefined;
  } catch {
    return undefined;
  }
}
