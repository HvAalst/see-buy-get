import { foldPlace } from './clearancePlaces';
import { haversineKm, type GeoPoint } from './geo';
import type { Translate } from './i18n';
import { lookAt, marksShown } from './mapMarks';
import type { MapView, PlaceMapPin } from './ui/PlaceMap';

/**
 * 2026-12-30 — WHERE A LINE STARTS AND ENDS, PINNED RATHER THAN TYPED (the owner, of the Fleet app's "Your lines": "From zone - To
 * zone should rather be pinned in place of written"; built for the console's corridors too).
 *
 * A parcel finds a line only where the line's two zones are, letter for letter, the words the shops at both ends signed up with. Typed by
 * somebody else, "nakuru" beside "Nakuru Town" was a line that was published and that no parcel ever went on. So a zone is taken from a
 * place: our own shops and hubs stand on the map with the zone they are in, and a tap anywhere else is answered by the server.
 */

/** A zone with a shop or a hub of ours in it (backend line-zones.types.ts). */
export interface LineZone {
  zone: string;
  country?: string;
  /** The town it is in, where its name does not say so ("1012" is in Amsterdam). */
  near?: string;
  centre: GeoPoint;
  shops: number;
  hubs: number;
}
export interface LinePlace {
  kind: 'shop' | 'hub';
  name: string;
  zone: string;
  location: GeoPoint;
}
export interface LineZones {
  zones: LineZone[];
  places: LinePlace[];
}

/** What a tap on the map is: the zone it falls in, or the name the place has where nobody of ours is near. */
export interface LineZoneAt {
  /** Absent where no name was found for the place: the one case in which somebody types it. */
  zone?: string;
  country?: string;
  near?: string;
  shops: number;
  hubs: number;
  km?: number;
  others: Array<LineZone & { km: number }>;
}

/** One end of a line as it is chosen: the zone, and where the pin stands. */
export interface LineEnd {
  zone: string;
  pin?: GeoPoint;
}

/** One end of a line that exists, as the server says it. */
export interface LineEndReach {
  shops: number;
  hubs: number;
  point?: GeoPoint;
  near?: string;
  mayChange: boolean;
}
export interface LineReach {
  origin: LineEndReach;
  dest: LineEndReach;
  km?: number;
}
export type LineSide = 'origin' | 'dest';

/** A line drawn on a map, whoever's list it stands in. */
export interface LineRow {
  corridorId: string;
  name: string;
  originZone: string;
  destZone: string;
  reach?: LineReach;
}

/** What the two screens ask the server: the zones we are in, and the zone of a tap. Null: it could not be had. */
export interface LineZoneReads {
  all: () => Promise<LineZones | null>;
  at: (point: GeoPoint) => Promise<LineZoneAt | null>;
}

/** The change of one or both ends, as the server takes it. */
export interface LineEndsBody {
  originZone?: string;
  destZone?: string;
  originPin?: GeoPoint;
  destPin?: GeoPoint;
}
export function endsBody(side: LineSide, end: LineEnd): LineEndsBody {
  return side === 'origin' ? { originZone: end.zone, ...(end.pin ? { originPin: end.pin } : {}) } : { destZone: end.zone, ...(end.pin ? { destPin: end.pin } : {}) };
}

/** Nobody of ours is there: no parcel goes on a line at that end. */
export const isEmpty = (e: Pick<LineEndReach, 'shops' | 'hubs'>): boolean => !e.shops && !e.hubs;

/** A zone as it is said: its name, and the town where the name is a code. */
export const zoneSaid = (z: Pick<LineZone, 'zone' | 'near'>): string => (z.near ? `${z.zone} · ${z.near}` : z.zone);

/** "4 shops · 1 hub"; nothing where there is neither. */
export function heldSaid(t: Translate, z: Pick<LineEndReach, 'shops' | 'hubs'>): string {
  return [z.shops ? t('linezone.shops', { n: z.shops }) : '', z.hubs ? t('linezone.hubs', { n: z.hubs }) : ''].filter(Boolean).join(' · ');
}

/** A country's name in the reader's language, else its code. */
export function countryNamer(locale: string | undefined): (code: string) => string {
  const names = typeof Intl !== 'undefined' && 'DisplayNames' in Intl ? new Intl.DisplayNames(locale ? [locale, 'en'] : ['en'], { type: 'region' }) : null;
  return (code) => {
    try {
      return names?.of(code) ?? code;
    } catch {
      return code;
    }
  };
}

const byBusiest = (a: LineZone, b: LineZone) => b.shops + b.hubs - (a.shops + a.hubs) || a.zone.localeCompare(b.zone);

/** The zones offered beside the map, one tap each: those of one's own country first, the ones with most of ours before the others. */
export function offeredZones(zones: readonly LineZone[], countries: readonly string[], except: readonly string[] = [], limit = 6): LineZone[] {
  const own = (z: LineZone) => (z.country && countries.includes(z.country) ? 0 : 1);
  return zones
    .filter((z) => !except.includes(z.zone))
    .sort((a, b) => own(a) - own(b) || byBusiest(a, b))
    .slice(0, limit);
}

/** What a few letters mean: a zone by its name or its town, by a shop or a hub in it (then said which), or every zone of a country. */
export function findZones(
  list: LineZones,
  query: string,
  opts: { limit?: number; countryName?: (code: string) => string; countries?: readonly string[] } = {},
): Array<{ zone: LineZone; by?: string }> {
  const q = foldPlace(query);
  if (!q) return [];
  const score = (name: string): number => {
    const n = foldPlace(name);
    return n === q ? 0 : n.startsWith(q) ? 1 : n.includes(` ${q}`) ? 2 : q.length >= 4 && n.includes(q) ? 3 : 9;
  };
  const here = new Map<string, { s: number; by?: string }>();
  const say = (zone: string, s: number, by?: string) => {
    if (s < (here.get(zone)?.s ?? 9)) here.set(zone, { s, ...(by ? { by } : {}) });
  };
  for (const z of list.zones) {
    say(z.zone, score(z.zone));
    if (z.near) say(z.zone, score(z.near));
    if (z.country && q.length >= 3 && opts.countryName && foldPlace(opts.countryName(z.country)).startsWith(q)) say(z.zone, 8);
  }
  for (const p of list.places) {
    const s = score(p.name);
    if (s < 9) say(p.zone, s + 4, p.name);
  }
  const own = (z: LineZone) => (z.country && opts.countries?.includes(z.country) ? 0 : 1);
  return list.zones
    .flatMap((zone) => {
      const hit = here.get(zone.zone);
      return hit ? [{ zone, ...hit }] : [];
    })
    .sort((a, b) => a.s - b.s || own(a.zone) - own(b.zone) || byBusiest(a.zone, b.zone))
    .slice(0, opts.limit ?? 5)
    .map(({ zone, by }) => ({ zone, ...(by ? { by } : {}) }));
}

/** Closer than this, in degrees to a pixel, a map shows streets and districts: each shop and hub by itself rather than one mark a zone. */
const CLOSE_IN = 0.0015;

/** The marks of a map: one a zone, and closer in each shop and hub. A mark's number says what it is: `zone:Nakuru Town`, `place:12`. */
export function zoneMarks(list: LineZones, view: MapView, picked: string | null, rtl = false): PlaceMapPin[] {
  const close = (view.east - view.west) / view.width <= CLOSE_IN;
  const marks: Array<{ id: string; name: string; point: GeoPoint; icon: 'pin' | 'home' | 'box'; weight: number }> = close
    ? list.places.map((p, i) => ({ id: `place:${i}`, name: p.name, point: p.location, icon: p.kind === 'hub' ? 'box' : 'home', weight: p.kind === 'hub' ? 1 : 2 }))
    : list.zones.map((z) => ({ id: `zone:${z.zone}`, name: zoneSaid(z), point: z.centre, icon: 'pin', weight: 1 + 1 / (1 + z.shops + z.hubs) }));
  return marksShown(marks, view, (m) => (m.id === picked ? 0 : m.weight), rtl).map((m) => ({ id: m.id, label: m.name, point: m.point, icon: m.icon }));
}

/** The zone and the pin behind a mark. */
export function markMeans(list: LineZones, id: string): { zone: LineZone; pin: GeoPoint } | null {
  const place = id.startsWith('place:') ? list.places[Number(id.slice(6))] : undefined;
  const zone = list.zones.find((z) => z.zone === (place ? place.zone : id.slice(5)));
  return zone ? { zone, pin: place?.location ?? zone.centre } : null;
}

/** Where the map looks as it opens: at what is chosen, else at the zones of one's own countries, else at all there are. */
export function lookFirst(list: LineZones, chosen: LineEnd | null, countries: readonly string[], across?: number): { point: GeoPoint; zoom: number } | undefined {
  const at = chosen?.pin ?? list.zones.find((z) => z.zone === chosen?.zone)?.centre;
  if (at) return { point: at, zoom: 10 };
  const mine = list.zones.filter((z) => z.country && countries.includes(z.country));
  return lookAt((mine.length ? mine : countries.length ? [] : list.zones).map((z) => ({ point: z.centre })), across);
}

/** From one end to the other as the crow flies, in whole kilometres. */
export function straightKm(from: GeoPoint, to: GeoPoint): number {
  return Math.round(haversineKm(from, to));
}
