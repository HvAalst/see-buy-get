import { makeConfig } from '../lib/sbg/config';
import { publicRequest } from '../lib/sbg/appclient';
import { haversineKm, type GeoPoint } from './geo';
import { marksShown } from './mapMarks';
import type { IconName } from './ui/Icon';
import type { MapView } from './ui/PlaceMap';

/**
 * 2026-12-28 — THE PORTS, AIRPORTS, BORDER POSTS AND INLAND CUSTOMS STATIONS to pick from on a map (the owner: the finder's "Port,
 * airport or border post" "should … open a map with a search and a picker").
 *
 * The whole list comes once, in short lines (about 50 KB), and is kept: the search then answers at every letter and the map draws what
 * is in view, with no request for either — which is what a phone on a thin connection needs. The server holds the same list
 * (backend clearance-places.ts) and makes the same number for the same line, so a place picked here is the place it knows.
 */
export type ClearancePlaceKind = 'port' | 'airport' | 'border' | 'inland';

export interface ClearancePlace {
  placeId: string;
  kind: ClearancePlaceKind;
  name: string;
  /** Its country — both countries of a border post. */
  countries: string[];
  point: GeoPoint;
  /** Every name it goes by, folded, for the search. */
  names: string[];
}

const KIND_OF: Record<string, ClearancePlaceKind> = { P: 'port', A: 'airport', B: 'border', I: 'inland' };

/** What kind a place is, drawn: told apart by its shape. */
export const PLACE_ICON: Record<ClearancePlaceKind, IconName> = { port: 'ship', airport: 'plane', border: 'barrier', inland: 'box' };

/** Letters without their marks, lower case, words apart: as the server folds them. */
export function foldPlace(s: string): string {
  return s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function placeIdOf(kind: ClearancePlaceKind, countries: readonly string[], name: string): string {
  return `${kind}-${countries.join('-').toLowerCase()}-${foldPlace(name).replace(/ /g, '-')}`;
}

/** The server's lines, read. A line this app does not know the kind of is left out: a newer list never breaks an older app. */
export function readPlaces(lines: readonly string[]): ClearancePlace[] {
  return lines.flatMap((line) => {
    const [k, where = '', name = '', lat, lng, also] = line.split('|');
    const kind = KIND_OF[k];
    const point = { lat: Number(lat), lng: Number(lng) };
    if (!kind || !name || !Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return [];
    const countries = where.split(',');
    return [{ placeId: placeIdOf(kind, countries, name), kind, name, countries, point, names: [name, ...(also ? also.split(';') : [])].map(foldPlace) }];
  });
}

let asked: Promise<ClearancePlace[] | null> | null = null;

/** The list, asked once and kept; null when it could not be had — and then asked again the next time. */
export function loadPlaces(): Promise<ClearancePlace[] | null> {
  asked ??= publicRequest<{ lines: string[] }>(makeConfig('map', '1'), '/v1/sbg/clearance-places', { method: 'GET' }).then(
    (r) => (r.error || !r.data ? null : readPlaces(r.data.lines)),
    () => null,
  );
  const mine = asked;
  void mine.then((got) => {
    if (!got && asked === mine) asked = null;
  });
  return mine;
}

/** For a test: what was kept is let go. */
export function forgetPlaces(): void {
  asked = null;
}

/** What happens at a place: how many clearing agents say they work there or were seen working there, and how much clearing work is open. */
export interface PlaceActivity {
  placeId: string;
  agents: number;
  jobs: number;
}

export async function loadActivity(): Promise<Map<string, PlaceActivity>> {
  const r = await publicRequest<{ items: PlaceActivity[] }>(makeConfig('map', '1'), '/v1/sbg/clearance-places/activity', { method: 'GET' });
  return new Map((r.error || !r.data ? [] : r.data.items).map((a) => [a.placeId, a]));
}

const KIND_ORDER: Record<ClearancePlaceKind, number> = { port: 0, border: 1, airport: 2, inland: 3 };

/**
 * WHAT A FEW LETTERS MEAN: the whole name first, then a name that begins with them, then a word in it that does, then the letters
 * anywhere — and a country's name gives that country's places. Within each, by name.
 */
export function findPlaces(all: readonly ClearancePlace[], query: string, opts: { limit?: number; countryName?: (code: string) => string; near?: GeoPoint | null } = {}): ClearancePlace[] {
  const q = foldPlace(query);
  if (!q) return [];
  const byCountry = opts.countryName ? new Set([...new Set(all.flatMap((p) => p.countries))].filter((c) => foldPlace(opts.countryName!(c)).startsWith(q) && q.length >= 3)) : new Set<string>();
  const score = (p: ClearancePlace): number => {
    let best = 9;
    for (const n of p.names) {
      if (n === q) best = Math.min(best, 0);
      else if (n.startsWith(q)) best = Math.min(best, 1);
      else if (n.includes(` ${q}`)) best = Math.min(best, 2);
      else if (q.length >= 4 && n.includes(q)) best = Math.min(best, 3);
    }
    return best === 9 && p.countries.some((c) => byCountry.has(c)) ? 4 : best;
  };
  return all
    .map((p) => ({ p, s: score(p) }))
    .filter((x) => x.s < 9)
    .sort((a, b) => a.s - b.s || (opts.near ? haversineKm(opts.near, a.p.point) - haversineKm(opts.near, b.p.point) : 0) || KIND_ORDER[a.p.kind] - KIND_ORDER[b.p.kind] || a.p.name.localeCompare(b.p.name))
    .slice(0, opts.limit ?? 8)
    .map((x) => x.p);
}

/** The places nearest a point, with how far each is. */
export function nearestPlaces(all: readonly ClearancePlace[], point: GeoPoint, n = 6): Array<{ place: ClearancePlace; km: number }> {
  return all
    .map((place) => ({ place, km: haversineKm(point, place.point) }))
    .sort((a, b) => a.km - b.km)
    .slice(0, n);
}

/**
 * WHICH OF THEM ARE DRAWN (mapMarks.ts): the one picked before all, then one where something happens, then a port before a border post
 * before an airport.
 */
export function placesShown(all: readonly ClearancePlace[], view: MapView, first: { picked?: ReadonlySet<string>; active?: ReadonlySet<string>; rtl?: boolean } = {}): ClearancePlace[] {
  return marksShown(all, view, (p) => (first.picked?.has(p.placeId) ? 0 : first.active?.has(p.placeId) ? 1 : 2 + KIND_ORDER[p.kind]), first.rtl);
}

export { lookAt } from './mapMarks';
