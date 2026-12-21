/**
 * 2026-12-21 — A PLACE FROM A GOOGLE MAPS LINK (the owner: "is it possible as an extra option to select a destination in
 * Google maps (it opens the app) and then import that to our app?"). A driver finds the place in Google Maps, shares it to
 * the Driver app, and the app asks here where the link points: a position, and the place's name where the link carries one.
 *
 * Only Google's own map addresses are read. A short link (maps.app.goo.gl, goo.gl/maps) is followed one hop at a time,
 * by its redirect alone, and every hop must again be one of Google's map addresses — so the link can never make this
 * server open anything else. A full map address is read, never opened. A link holding a name but no position (Google's
 * `?q=Gikomba+Market&ftid=…`) is looked up by that name, the same search the place picker uses, and said so: the driver
 * checks the pin. A link holding neither (a list, a route) is refused, never guessed.
 */

export interface MapsLinkPlace {
  lat: number;
  lng: number;
  /** The place's name, where the link carries one. */
  label?: string;
  /** `link`: the position is in the link; `name`: found by the name in it, to be checked on the map. */
  found: 'link' | 'name';
}

export interface MapsLinkRead {
  point?: { lat: number; lng: number };
  name?: string;
}

/** Google's map addresses: google.com, google.nl, google.co.ke… with www. or maps. in front, under /maps or with ?q=. */
const GOOGLE_HOST = /^(?:www\.|maps\.)?google\.(?:com|[a-z]{2}|com?\.[a-z]{2})$/;
const SHORT_HOSTS = new Set(['maps.app.goo.gl', 'goo.gl']);
const MOST_HOPS = 5;
const WAIT_MS = 5_000;

function urlOf(link: string): URL | null {
  try {
    const u = new URL(link.trim());
    return u.protocol === 'https:' || u.protocol === 'http:' ? u : null;
  } catch {
    return null;
  }
}

/** A short link Google hands out for a place. goo.gl only under /maps: goo.gl's other links are not map links. */
export function isShortMapsLink(u: URL): boolean {
  const host = u.hostname.toLowerCase();
  if (!SHORT_HOSTS.has(host)) return false;
  return host === 'maps.app.goo.gl' || u.pathname.startsWith('/maps');
}

/** One of Google's own map pages (read, never opened). */
export function isGoogleMapsUrl(u: URL): boolean {
  const host = u.hostname.toLowerCase();
  if (!GOOGLE_HOST.test(host)) return false;
  return host.startsWith('maps.') || u.pathname.startsWith('/maps') || u.searchParams.has('q');
}

/** Whether a shared link is a map link this reads at all. */
export function isMapsLink(link: string): boolean {
  const u = urlOf(link);
  return Boolean(u && (isShortMapsLink(u) || isGoogleMapsUrl(u) || isConsent(u)));
}

function isConsent(u: URL): boolean {
  return u.hostname.toLowerCase() === 'consent.google.com';
}

function pointOf(lat: string, lng: string): { lat: number; lng: number } | undefined {
  const p = { lat: Number(lat), lng: Number(lng) };
  if (!Number.isFinite(p.lat) || !Number.isFinite(p.lng) || Math.abs(p.lat) > 90 || Math.abs(p.lng) > 180) return undefined;
  if (p.lat === 0 && p.lng === 0) return undefined;
  return p;
}

const PAIR = /^\s*(-?\d{1,2}(?:\.\d+)?)\s*,\s*(-?\d{1,3}(?:\.\d+)?)\s*$/;

/**
 * What a full Google map address says, read without opening it: the place's own pin (`!3d…!4d…`) first, then a position
 * asked for (`?q=`, `query=`, `destination=`, `daddr=`, `ll=`), then the middle of the map shown (`@lat,lng`); the name
 * from `/maps/place/<name>/` or a `q=` that is words.
 */
export function readMapsUrl(u: URL): MapsLinkRead {
  const whole = safeDecode(u.pathname) + u.search;
  const out: MapsLinkRead = {};
  const pin = /!3d(-?\d+(?:\.\d+)?)!4d(-?\d+(?:\.\d+)?)/.exec(u.href);
  if (pin) out.point = pointOf(pin[1], pin[2]);
  const named = /\/maps\/place\/([^/@]+)/.exec(u.pathname);
  if (named) {
    const name = safeDecode(named[1]).replace(/\+/g, ' ').trim();
    if (name && !PAIR.test(name)) out.name = name;
    else if (!out.point && name) {
      const m = PAIR.exec(name);
      if (m) out.point = pointOf(m[1], m[2]);
    }
  }
  for (const key of ['q', 'query', 'destination', 'daddr', 'll']) {
    const v = u.searchParams.get(key);
    if (!v) continue;
    const m = PAIR.exec(v.replace(/^loc:/, ''));
    if (m) out.point ??= pointOf(m[1], m[2]);
    else if (!out.name && (key === 'q' || key === 'query' || key === 'destination' || key === 'daddr')) out.name = v.trim();
  }
  if (!out.point) {
    const at = /@(-?\d+(?:\.\d+)?),(-?\d+(?:\.\d+)?)/.exec(whole);
    if (at) out.point = pointOf(at[1], at[2]);
  }
  if (!out.point) delete out.point;
  return out;
}

function safeDecode(s: string): string {
  try {
    return decodeURIComponent(s);
  } catch {
    return s;
  }
}

/** Follows a short link's redirect: the address it points at, or undefined (no answer, not a redirect). */
export type Hop = (url: string) => Promise<string | undefined>;

/** The one outside step: ask for the short link, take its redirect, open nothing it points at. */
export const fetchHop: Hop = async (url) => {
  try {
    const r = await fetch(url, { method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(WAIT_MS), headers: { 'user-agent': 'SeeBuyGet' } });
    const to = r.headers.get('location');
    void r.body?.cancel().catch(() => undefined);
    return r.status >= 300 && r.status < 400 && to ? new URL(to, url).href : undefined;
  } catch {
    return undefined;
  }
};

/** Where a map link points: a position and a name, or a name alone, or nothing (undefined = not a map link at all). */
export async function readMapsLink(link: string, hop: Hop = fetchHop): Promise<MapsLinkRead | undefined> {
  let u = urlOf(link);
  if (!u || !(isShortMapsLink(u) || isGoogleMapsUrl(u) || isConsent(u))) return undefined;
  for (let n = 0; n <= MOST_HOPS && u; n++) {
    if (isConsent(u)) {
      // Google's cookie question in front of the map: the map's address is in it, read and not opened.
      const next = urlOf(u.searchParams.get('continue') ?? '');
      u = next && (isGoogleMapsUrl(next) || isShortMapsLink(next)) ? next : null;
      continue;
    }
    if (isGoogleMapsUrl(u)) return readMapsUrl(u);
    if (!isShortMapsLink(u) || n === MOST_HOPS) break;
    const to = await hop(u.href);
    const next = to ? urlOf(to) : null;
    u = next && (isGoogleMapsUrl(next) || isShortMapsLink(next) || isConsent(next)) ? next : null;
  }
  return {};
}
