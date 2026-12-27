import { NOTICE_LANGS } from './notice-words/say';
import { USE_APPS, USE_CUTS, USE_LEAST, type UseApp, type UseCut, type UseDevice, type UsePart, type UseReason } from './use-days.types';

/*
 * 2026-12-27 — THE ARITHMETIC OF HOW THE APPS ARE USED (use-days.types.ts says what is counted, and what is not). Pure: what a request says of
 * itself, one added to a day's row, and rows of many days read as one.
 */

/** What is counted of one kind of thing on one day: `n` asked for, `ok` that went well, why the rest did not, and both again per part. */
export interface UseDay {
  n: number;
  ok: number;
  codes?: Record<string, number>;
  by: Partial<Record<UseCut, Record<string, [n: number, ok: number]>>>;
}

/** Where and with what: the country it is counted under, and the parts it is cut by. A part that is not known is left out, never guessed. */
export interface UseFrom {
  country: string;
  town?: string;
  device: UseDevice;
  lang?: string;
  version?: string;
}

/** The app and its version as every request names them (`X-SBG-Client: driver/BrT5x9aQ`): nothing for the console, or for no app of ours. */
export function useClientOf(header: string | undefined): { app: UseApp; version?: string } | undefined {
  const [app, version, more] = String(header ?? '').split('/');
  if (more !== undefined || !(USE_APPS as readonly string[]).includes(app)) return undefined;
  return { app: app as UseApp, ...(/^[\w.-]{1,24}$/.test(version ?? '') ? { version } : {}) };
}

/**
 * The kind of device, from the line every browser sends with every request (User-Agent). An iPad says it is a Mac, and is counted as a computer:
 * telling them apart would mean asking the device more than it says by itself.
 */
export function useDeviceOf(userAgent: string | undefined): UseDevice {
  const ua = String(userAgent ?? '');
  if (/iPad|Tablet|PlayBook|Silk/i.test(ua) || (/Android/i.test(ua) && !/Mobile/i.test(ua))) return 'tablet';
  if (/Android/i.test(ua)) return 'android';
  if (/iPhone|iPod/i.test(ua)) return 'iphone';
  if (/Windows NT|Macintosh|X11|CrOS/i.test(ua)) return 'computer';
  return 'other';
}

/** A language of ours, or nothing. */
export function useLangOf(raw: string | undefined): string | undefined {
  const lang = String(raw ?? '').trim().toLowerCase().slice(0, 2);
  return (NOTICE_LANGS as readonly string[]).includes(lang) ? lang : undefined;
}

/** `POST /v1/sbg/parcels/:id/pickup` as the route is written: with the names of its parts and never what stood in them. */
export function useActOf(method: string, path: string | undefined): string | undefined {
  const route = String(path ?? '').replace(/^\/?(v\d+\/)?/, '').replace(/\/$/, '');
  return route.startsWith('sbg/') ? `${method.toUpperCase()} ${route}` : undefined;
}

export const useKey = (day: string, country: string, app: string, kind: string, name: string): string => `${day}|${country}|${app}|${kind}|${name}`;

/** One more, added to the row in place: the store's own backstop writes it (PersistentMap), so a busy minute is one write and not a hundred. */
export function addUse(row: UseDay, from: UseFrom, ok: boolean, code?: string): void {
  row.n += 1;
  if (ok) row.ok += 1;
  else if (code) (row.codes ??= {})[code] = (row.codes[code] ?? 0) + 1;
  for (const cut of USE_CUTS) {
    const part = from[cut];
    if (!part) continue;
    const parts = (row.by[cut] ??= {});
    const at = (parts[part] ??= [0, 0]);
    at[0] += 1;
    if (ok) at[1] += 1;
  }
}

/** The days of one thing, summed. */
export function sumUse(rows: Iterable<UseDay>): UseDay {
  const sum: UseDay = { n: 0, ok: 0, codes: {}, by: {} };
  for (const r of rows) {
    sum.n += r.n;
    sum.ok += r.ok;
    for (const [code, n] of Object.entries(r.codes ?? {})) sum.codes![code] = (sum.codes![code] ?? 0) + n;
    for (const cut of USE_CUTS) {
      for (const [part, [n, ok]] of Object.entries(r.by[cut] ?? {})) {
        const at = ((sum.by[cut] ??= {})[part] ??= [0, 0]);
        at[0] += n;
        at[1] += ok;
      }
    }
  }
  return sum;
}

/** A number of ten or more, or nothing: what is under it is said as "fewer than ten". */
export const enough = (n: number): number | undefined => (n >= USE_LEAST ? n : undefined);

/** Why it was refused, the most often first; at most `most`. */
export function reasonsOf(sum: UseDay, most = 6): UseReason[] {
  return Object.entries(sum.codes ?? {})
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, most)
    .map(([code, n]) => ({ code, ...(enough(n) ? { times: n } : {}) }));
}

/**
 * One cut of a row, the most refused first (a version by its first day, the newest first). Parts under ten keep their name and lose their number —
 * a device, a language or a version is no person; a town is only ever named where ten or more accounts of its kind work (UseDaysService).
 */
export function partsOf(sum: UseDay, cut: UseCut, opts: { read?: boolean; most?: number; firstDay?: (version: string) => string | undefined } = {}): UsePart[] {
  const rows = Object.entries(sum.by[cut] ?? {}).map(([name, [n, ok]]) => ({ name, n, refused: n - ok, from: cut === 'version' ? opts.firstDay?.(name) : undefined }));
  rows.sort((a, b) => (cut === 'version' ? (b.from ?? '').localeCompare(a.from ?? '') : 0) || b.refused - a.refused || b.n - a.n || a.name.localeCompare(b.name));
  return rows.slice(0, opts.most ?? 12).map((r) => ({
    name: r.name,
    ...(r.from ? { from: r.from } : {}),
    ...(!opts.read && enough(r.n) ? { asked: r.n } : {}),
    ...(enough(r.refused) ? { refused: r.refused } : {}),
  }));
}
