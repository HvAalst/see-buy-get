import type { MessageKey } from '../../shared/i18n';
import type { PathId } from '../../shared/steps';
import { pathName, type StopPart } from './stops';

/*
 * 2026-12-27 — HOW OUR APPS DO, as the console reads it (backend use-health.types.ts; slice 5 of analytics.html). Each release of each app beside
 * the one before it, the errors in our own code by kind and place, and what goes less well than it did. Counts with nobody in them; a number under
 * ten is not sent, and said as "fewer than 10".
 */

export interface ReleaseRow {
  version: string;
  from?: string;
  opened?: number;
  openedFast?: number;
  answered?: number;
  answeredFast?: number;
  faults?: number;
  begun?: number;
  finished?: number;
}

export interface HealthRow {
  country: string;
  app: string;
  /** The newest first. */
  releases: ReleaseRow[];
}

export interface FaultRow {
  country: string;
  app: string;
  name: string;
  at?: string;
  times?: number;
  device: StopPart[];
  lang: StopPart[];
  version: StopPart[];
  town: StopPart[];
}

export interface WorseRow {
  country: string;
  app: string;
  what: 'finish' | 'faults' | 'open' | 'answer';
  path?: string;
  before: number;
  now: number;
  from?: string;
  version?: string;
  since: string;
}

export interface HealthView {
  since: string;
  days: number;
  least: number;
  countingIn: string[];
  worse: WorseRow[];
  items: HealthRow[];
  faults: FaultRow[];
}

type Translate = (key: MessageKey, params?: Record<string, string | number>) => string;

/** The four things a release is judged by, each with its own two numbers. `few`: whether so many of so many were too few to be a number. */
export const MEASURES = ['open', 'answer', 'faults', 'finish'] as const;
export type Measure = (typeof MEASURES)[number];

export const MEASURE_HEAD: Record<Measure, MessageKey> = {
  open: 'tower.health.col.open',
  answer: 'tower.health.col.answer',
  faults: 'tower.health.col.faults',
  finish: 'tower.stops.col.finished',
};

/** Of a release: the share of a hundred, or errors for every hundred openings. "few" where the whole is known and its part is under ten. */
export function measureOf(r: ReleaseRow | undefined, m: Measure): number | 'few' | null {
  if (!r) return null;
  const [whole, part] = m === 'open' ? [r.opened, r.openedFast] : m === 'answer' ? [r.answered, r.answeredFast] : m === 'faults' ? [r.opened, r.faults] : [r.begun, r.finished];
  if (!whole) return null;
  return part === undefined ? 'few' : m === 'faults' ? part / whole : Math.min(1, part / whole);
}

/** What went less well, in words: for what people came to do, by its name. */
export function worseName(w: WorseRow, t: Translate): string {
  if (w.what === 'finish') return t('tower.health.worse.finish', { what: pathName((w.path ?? '') as PathId, t) });
  return t(w.what === 'faults' ? 'tower.health.worse.faults' : w.what === 'open' ? 'tower.health.worse.open' : 'tower.health.worse.answer');
}

/** An error by what it was: a part of the app that did not come is said so; any other has only its technical name. */
export function faultName(name: string, t: Translate): string {
  return name === 'NotLoaded' ? t('tower.health.fault.notLoaded') : t('tower.health.fault.other');
}

/** What somebody who reads our code types to find the line (scripts/where-fault.mjs). */
export function faultCommand(f: Pick<FaultRow, 'app' | 'at'>): string | null {
  return f.at ? `npm run fault -- ${f.app === 'genesis' ? 'send' : f.app} ${f.at}` : null;
}
