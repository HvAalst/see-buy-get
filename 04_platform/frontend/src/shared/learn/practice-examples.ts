/**
 * 2026-12-15 — WHAT EVERY EXAMPLE WORLD OF A PRACTICE ROUND READS FROM ITS ADDRESS (shared/learn/practice-boot.ts): the country
 * and the money of whoever practises, never a name. Shared by the Hub's and the Fleet's worlds (apps/mdp/learn, apps/fleet/learn);
 * the Shop's reads the same two the same way.
 *
 * And where an example world's places stand: a point in the country's capital region, so a map of example vehicles or of an example
 * hub opens in the reader's own country. These are the world's own example places, never the phone's position (which a round
 * never reads, and never makes up). A country without one here: Kenya's examples, as everywhere else in the rounds.
 */

/** The country the address names, or Kenya's where it names none that is a country's code. */
export function practiceCountry(asked: URLSearchParams): string {
  const c = asked.get('country') ?? '';
  return /^[A-Z]{2}$/.test(c) ? c : 'KE';
}

/** The money the address names, or Kenya's where it names none that is a money's code. */
export function practiceCurrency(asked: URLSearchParams): string {
  const c = asked.get('currency') ?? '';
  return /^[A-Z]{3}$/.test(c) ? c : 'KES';
}

/** An example place in each country a round may be read in: where an example world's hub, vehicles and loads stand. */
const CENTRES: Record<string, { lat: number; lng: number }> = {
  KE: { lat: -1.2864, lng: 36.8172 },
  ET: { lat: 9.0301, lng: 38.7408 },
  UG: { lat: 0.3476, lng: 32.5825 },
  TZ: { lat: -6.7924, lng: 39.2083 },
  RW: { lat: -1.9441, lng: 30.0619 },
  NL: { lat: 52.0907, lng: 5.1214 },
  BG: { lat: 42.6977, lng: 23.3219 },
  RO: { lat: 44.4268, lng: 26.1025 },
};

/** The example world's centre in a country, and a point at a few kilometres from it (`east`, `north` in km). */
export function examplePlace(country: string, east = 0, north = 0): { lat: number; lng: number } {
  const c = CENTRES[country] ?? CENTRES.KE;
  const lat = c.lat + north / 111;
  const lng = c.lng + east / (111 * Math.max(0.2, Math.cos((c.lat * Math.PI) / 180)));
  return { lat: Math.round(lat * 1e5) / 1e5, lng: Math.round(lng * 1e5) / 1e5 };
}

/** A day as the server writes one (YYYY-MM-DD), `days` from now. */
export function exampleDay(days: number, now = Date.now()): string {
  return new Date(now + days * 86_400_000).toISOString().slice(0, 10);
}

/** A moment as the server writes one, `minutes` from now (before it, when negative). */
export function exampleAt(minutes: number, now = Date.now()): string {
  return new Date(now + minutes * 60_000).toISOString();
}

const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/**
 * A drawn picture that says it is an example: a dashed frame, a head and shoulders, and the words given, one per line. Nothing
 * in it runs or links anywhere. `asDataUrl` for where an app takes a picture as a data URL (a badge photo).
 */
export function examplePicture(lines: readonly string[], label: string, opts: { person?: boolean; width?: number; height?: number } = {}): string {
  const w = opts.width ?? 320;
  const h = opts.height ?? 200;
  const person = opts.person
    ? `<circle cx="${w / 2}" cy="${h * 0.34}" r="${h * 0.15}" fill="none" stroke="currentColor" stroke-width="4"/><path d="M${w / 2 - h * 0.3} ${h * 0.86} q${h * 0.3} ${-h * 0.42} ${h * 0.6} 0" fill="none" stroke="currentColor" stroke-width="4"/>`
    : '';
  const first = opts.person ? h * 0.08 : h * 0.3;
  const step = opts.person ? 0 : Math.min(36, (h * 0.6) / Math.max(1, lines.length));
  const text = lines
    .map((line, i) => `<text x="${w / 2}" y="${opts.person ? h - 10 : first + i * step}" fill="currentColor" font-family="sans-serif" font-size="${i === 0 ? 20 : 16}" font-weight="${i === 0 ? 700 : 400}" text-anchor="middle">${esc(line)}</text>`)
    .slice(0, opts.person ? 1 : lines.length)
    .join('');
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${esc(label)}" color="#000">` +
    `<rect x="3" y="3" width="${w - 6}" height="${h - 6}" fill="#fff" stroke="currentColor" stroke-width="3" stroke-dasharray="12 7"/>` +
    person +
    text +
    `</svg>`
  );
}

/** A picture as a data URL, for where an app is handed one (a badge photo is a data URL). */
export function asDataUrl(svg: string): string {
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}
