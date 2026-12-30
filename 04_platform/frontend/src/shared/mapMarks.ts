import type { GeoPoint } from './geo';
import type { MapView } from './ui/PlaceMap';

/**
 * 2026-12-30 — MARKS ON A MAP SOMEBODY LOOKS AROUND ON: which of many are drawn, and where the map looks to have them all in view. Taken
 * out of the ports and airports (clearancePlaces.ts), where it was made, when the shops and hubs a line runs between needed the same.
 */

const mercator = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (Math.max(-85, Math.min(85, lat)) * Math.PI) / 360));

/** How much of the map a mark takes: its badge, and its name beside it (mapsheet.css .pmap-badge). */
const BADGE = 32;
const nameWide = (name: string) => Math.min(150, name.length * 7.5 + 18);

export interface Marked {
  point: GeoPoint;
  name: string;
}

/**
 * WHICH OF THEM ARE DRAWN: those in view whose badge and name lie over no other's, by their rank — the lowest first, and 0 always. Closer
 * in, the others appear, as on any map.
 */
export function marksShown<T extends Marked>(all: readonly T[], view: MapView, rank: (m: T) => number, rtl = false): T[] {
  const top = mercator(view.north);
  const bottom = mercator(view.south);
  const wide = view.east - view.west;
  if (!(wide > 0) || !(top > bottom)) return [];
  const inView = all.flatMap((m) => {
    // Around the date line a map says 190 where a place says -170.
    const lng = m.point.lng < view.west ? m.point.lng + 360 : m.point.lng;
    if (lng < view.west || lng > view.east || m.point.lat < view.south || m.point.lat > view.north) return [];
    return [{ m, r: rank(m), x: ((lng - view.west) / wide) * view.width, y: ((top - mercator(m.point.lat)) / (top - bottom)) * view.height }];
  });
  const drawn: Array<{ left: number; right: number; y: number }> = [];
  const out: T[] = [];
  for (const { m, r, x, y } of inView.sort((a, b) => a.r - b.r)) {
    const name = nameWide(m.name) + BADGE / 2;
    const box = { left: x - (rtl ? name : BADGE / 2), right: x + (rtl ? BADGE / 2 : name), y };
    if (r > 0 && drawn.some((d) => Math.abs(d.y - box.y) < BADGE && d.left < box.right && box.left < d.right)) continue;
    drawn.push(box);
    out.push(m);
  }
  return out;
}

/** Where to look so that all of these are seen: their middle, and how close — in a map this many pixels across, or in any. */
export function lookAt(places: ReadonlyArray<{ point: GeoPoint }>, across = 256): { point: GeoPoint; zoom: number } | undefined {
  if (!places.length) return undefined;
  const lats = places.map((p) => p.point.lat);
  const lngs = places.map((p) => p.point.lng);
  const [south, north, west, east] = [Math.min(...lats), Math.max(...lats), Math.min(...lngs), Math.max(...lngs)];
  const span = Math.max(east - west, (north - south) * 1.4, 0.5);
  return { point: { lat: (south + north) / 2, lng: (west + east) / 2 }, zoom: Math.max(2, Math.min(9, Math.floor(Math.log2((360 / span) * (across / 256))))) };
}
