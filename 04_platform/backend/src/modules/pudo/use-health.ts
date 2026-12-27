import { enough, sumUse, type UseDay } from './use-days';
import { HEALTH_FAULTS_LEAST, HEALTH_FAULTS_SHARE, HEALTH_LEAST, HEALTH_POINTS, type HealthMeasure, type UseReleaseRow } from './use-health.types';

/*
 * 2026-12-27 — THE ARITHMETIC OF APP HEALTH (use-health.types.ts). Pure: a release's sums, and whether what comes after is worse than what was.
 */

/** So many, and of those so many well. */
export type Pair = readonly [n: number, ok: number];
/** How something went: openings, answers, and each thing people came to do; and how many errors there were. */
export interface HealthSums {
  open: Pair;
  answer: Pair;
  faults: number;
  paths: ReadonlyMap<string, Pair>;
}
/** What is counted of one app in one country, by its kind and name: `wait|open`, `fault|TypeError index:1:2`, `step|take-in`. */
export type HealthRows = ReadonlyMap<string, UseDay[]>;

export const NOTHING: Pair = [0, 0];
const plus = (a: Pair, b: Pair): Pair => [a[0] + b[0], a[1] + b[1]];
const fit = ([n, ok]: Pair): Pair => [n, Math.min(n, ok)];

/** The sums of everything, or of one release alone (`version`). */
export function healthOf(rows: HealthRows, version?: string): HealthSums {
  let open: Pair = NOTHING;
  let answer: Pair = NOTHING;
  let faults = 0;
  const paths = new Map<string, Pair>();
  for (const [key, days] of rows) {
    const [kind, name] = key.split('|');
    const sum = sumUse(days);
    const of: Pair = version === undefined ? [sum.n, sum.ok] : (sum.by.version?.[version] ?? NOTHING);
    if (!of[0] && !of[1]) continue;
    if (kind === 'wait' && name === 'open') open = plus(open, of);
    else if (kind === 'wait') answer = plus(answer, of);
    else if (kind === 'fault') faults += of[0];
    else if (kind === 'step' && !name.includes('/')) paths.set(name, fit(plus(paths.get(name) ?? NOTHING, of)));
  }
  return { open: fit(open), answer: fit(answer), faults, paths };
}

/** A release's row: what is under ten is left out. */
export function releaseRow(version: string, from: string | undefined, s: HealthSums): UseReleaseRow {
  const began = [...s.paths.values()].reduce(plus, NOTHING);
  const both = (n: number, ok: number, names: [keyof UseReleaseRow, keyof UseReleaseRow]) => ({ ...(enough(n) ? { [names[0]]: n } : {}), ...(enough(ok) ? { [names[1]]: ok } : {}) });
  return {
    version,
    ...(from ? { from } : {}),
    ...both(...s.open, ['opened', 'openedFast']),
    ...both(...s.answer, ['answered', 'answeredFast']),
    ...both(...began, ['begun', 'finished']),
    ...(enough(s.faults) ? { faults: s.faults } : {}),
  };
}

export interface Worse {
  what: HealthMeasure;
  path?: string;
  before: number;
  now: number;
}

const share = ([n, ok]: Pair): number => (n ? ok / n : 0);
const round = (x: number): number => Math.round(x * 1000) / 1000;

/** What went less well than before: only where there is enough on both sides to say so. */
export function worseThan(before: HealthSums, now: HealthSums): Worse[] {
  const out: Worse[] = [];
  const dropped = (what: HealthMeasure, a: Pair, b: Pair, path?: string): void => {
    // Rounded first: 0.9 less 0.8 is a hair under a tenth to a computer, and a tenth to everybody else.
    if (a[0] < HEALTH_LEAST || b[0] < HEALTH_LEAST || round(share(a) - share(b)) < HEALTH_POINTS) return;
    out.push({ what, ...(path ? { path } : {}), before: round(share(a)), now: round(share(b)) });
  };
  for (const [path, b] of now.paths) dropped('finish', before.paths.get(path) ?? NOTHING, b, path);
  if (before.open[0] >= HEALTH_LEAST && now.open[0] >= HEALTH_LEAST && now.faults >= HEALTH_FAULTS_LEAST) {
    const [a, b] = [before.faults / before.open[0], now.faults / now.open[0]];
    if (b >= HEALTH_FAULTS_SHARE && b >= 2 * a) out.push({ what: 'faults', before: round(a), now: round(b) });
  }
  dropped('open', before.open, now.open);
  dropped('answer', before.answer, now.answer);
  return out;
}

/** The versions named in these rows. */
export function versionsIn(rows: HealthRows): string[] {
  const out = new Set<string>();
  for (const days of rows.values()) for (const d of days) for (const v of Object.keys(d.by.version ?? {})) out.add(v);
  return [...out];
}
