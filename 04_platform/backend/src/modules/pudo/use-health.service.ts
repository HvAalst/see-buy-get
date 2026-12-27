import { Injectable } from '@nestjs/common';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { enough, sumUse, type UseDay } from './use-days';
import { UseDaysService, dayOf } from './use-days.service';
import { USE_LEAST, USE_SPANS, type UseApp } from './use-days.types';
import { healthOf, releaseRow, versionsIn, worseThan, type HealthRows, type Worse } from './use-health';
import { HEALTH_EARLIER_DAYS, HEALTH_LATE_DAYS, HEALTH_LEAST, HEALTH_RELEASES, type UseFaultRow, type UseHealthRow, type UseHealthView, type UseWorseRow } from './use-health.types';

const DAY_MS = 86_400_000;
/** What got worse is worked out again this often: staff's notices ask every minute. */
const WORSE_MS = 10 * 60 * 1000;
/** The most errors one answer holds, the most frequent first. */
const FAULTS = 100;

/** Rows put together per country and app: the key is `KE|driver`. */
type PerApp = Map<string, Map<string, UseDay[]>>;

/**
 * 2026-12-27 — APP HEALTH (slice 5 of analytics.html; use-health.types.ts). A release that breaks something shows nowhere today: the tests were all
 * well, and the person whose camera stopped opening writes to nobody. So each release is held against the one before it, and the last two days
 * against the two weeks before them — for what breaks without us, a text message provider or a slow connection of ours. What goes less well is a
 * row here, and a notice to the administrators of that country (staff-notice.sources.ts), once.
 */
@Injectable()
export class UseHealthService {
  /** The day each thing that got worse was first seen: its notice is told once, and the console says since when. */
  private readonly firstSeen = new PersistentMap<string, { since: string; last: string }>('use-worse');
  private last: { at: number; rows: UseWorseRow[] } | null = null;

  constructor(private readonly use: UseDaysService) {}

  health(days?: number, scope: readonly string[] | null = null, now: number = Date.now()): UseHealthView {
    const span = (USE_SPANS as readonly number[]).includes(Number(days)) ? Number(days) : 30;
    const since = dayOf(now - (span - 1) * DAY_MS);
    const items: UseHealthRow[] = [];
    const faults: Array<UseFaultRow & { n: number }> = [];
    for (const [key, rows] of this.perApp(since, undefined, scope)) {
      const [country, app] = key.split('|') as [string, UseApp];
      const releases = this.newestFirst(app, versionsIn(rows)).slice(0, HEALTH_RELEASES).map((v) => releaseRow(v, this.use.firstDayOf(app, v), healthOf(rows, v)));
      if (releases.length) items.push({ country, app, releases });
      for (const [what, list] of rows) {
        const [kind, name] = what.split('|');
        if (kind !== 'fault') continue;
        const sum = sumUse(list);
        const [error, at] = name.split(' ');
        faults.push({ country, app, name: error, ...(at ? { at } : {}), ...(enough(sum.n) ? { times: sum.n } : {}), ...this.use.cutsOf(sum, app, true), n: sum.n });
      }
    }
    items.sort((a, b) => `${a.country}|${a.app}`.localeCompare(`${b.country}|${b.app}`));
    faults.sort((a, b) => b.n - a.n || `${a.name}${a.at}`.localeCompare(`${b.name}${b.at}`));
    return {
      since,
      days: span,
      least: USE_LEAST,
      countingIn: this.use.countingIn(scope),
      worse: this.worse(now).filter((w) => !scope || scope.includes(w.country)),
      items,
      faults: faults.slice(0, FAULTS).map(({ n: _n, ...f }) => f),
    };
  }

  /** What goes less well now than it did, in every country: the last found first. */
  worse(now: number = Date.now()): UseWorseRow[] {
    if (this.last && now >= this.last.at && now - this.last.at < WORSE_MS) return this.last.rows;
    const today = dayOf(now);
    const found: Array<Omit<UseWorseRow, 'since'>> = [];
    // The last two days against the two weeks before them.
    const lateFrom = dayOf(now - (HEALTH_LATE_DAYS - 1) * DAY_MS);
    const late = this.perApp(lateFrom);
    const earlier = this.perApp(dayOf(now - (HEALTH_LATE_DAYS + HEALTH_EARLIER_DAYS - 1) * DAY_MS), lateFrom);
    const month = this.perApp(dayOf(now - 29 * DAY_MS));
    for (const [key, rows] of month) {
      const [country, app] = key.split('|') as [string, UseApp];
      const mine: Array<Omit<UseWorseRow, 'since'>> = [];
      const has = (w: Worse) => mine.some((m) => m.what === w.what && m.path === w.path);
      for (const { w, version, from } of this.byRelease(app, rows)) mine.push({ country, app, ...w, version, ...(from ? { from } : {}) });
      const [before, after] = [earlier.get(key), late.get(key)];
      // Explained by a release already: said once.
      if (before && after) for (const w of worseThan(healthOf(before), healthOf(after))) if (!has(w)) mine.push({ country, app, ...w });
      found.push(...mine);
    }
    const rows = found.map((w) => ({ ...w, since: this.since(w, today) })).sort((a, b) => b.since.localeCompare(a.since) || a.now - a.before - (b.now - b.before));
    const oldest = dayOf(now - 30 * DAY_MS);
    for (const [k, v] of [...this.firstSeen.entries()]) if (v.last < oldest) this.firstSeen.delete(k);
    this.last = { at: now, rows };
    return rows;
  }

  /** For staff's notices: what was first found worse on one day in one country is one notice, however much it was. */
  toTell(now: number = Date.now()): Array<{ country: string; since: string; count: number }> {
    const by = new Map<string, { country: string; since: string; count: number }>();
    for (const w of this.worse(now)) {
      const at = by.get(`${w.country}|${w.since}`) ?? { country: w.country, since: w.since, count: 0 };
      by.set(`${w.country}|${w.since}`, { ...at, count: at.count + 1 });
    }
    return [...by.values()];
  }

  /**
   * Each measure in the newest release that has enough of it, beside the release before that one. By measure: a release can be a day old and have
   * hundreds of openings and three parcels taken in.
   */
  private byRelease(app: UseApp, rows: HealthRows): Array<{ w: Worse; version: string; from?: string }> {
    const releases = this.newestFirst(app, versionsIn(rows)).map((version) => ({ version, s: healthOf(rows, version) }));
    const out: Array<{ w: Worse; version: string; from?: string }> = [];
    const measures: Array<{ is: (w: Worse) => boolean; n: (s: (typeof releases)[number]['s']) => number }> = [
      { is: (w) => w.what === 'open' || w.what === 'faults', n: (s) => s.open[0] },
      { is: (w) => w.what === 'answer', n: (s) => s.answer[0] },
      ...[...new Set(releases.flatMap((r) => [...r.s.paths.keys()]))].map((path) => ({ is: (w: Worse) => w.path === path, n: (s: (typeof releases)[number]['s']) => s.paths.get(path)?.[0] ?? 0 })),
    ];
    for (const m of measures) {
      const [now, before] = releases.filter((r) => m.n(r.s) >= HEALTH_LEAST);
      if (now && before) for (const w of worseThan(before.s, now.s).filter(m.is)) out.push({ w, version: now.version, from: this.use.firstDayOf(app, now.version) });
    }
    return out;
  }

  private newestFirst(app: string, versions: string[]): string[] {
    return versions.map((v) => [v, this.use.firstDayOf(app, v) ?? ''] as const).sort((a, b) => b[1].localeCompare(a[1]) || a[0].localeCompare(b[0])).map(([v]) => v);
  }

  private since(w: Omit<UseWorseRow, 'since'>, today: string): string {
    const key = [w.country, w.app, w.what, w.path ?? '', w.version ?? ''].join('|');
    const known = this.firstSeen.get(key);
    // Gone for three days and back: that is a new one, and told again.
    const goesOn = known && Date.parse(today) - Date.parse(known.last) <= 3 * DAY_MS;
    const at = goesOn ? known : { since: today, last: today };
    if (!goesOn || known.last !== today) this.firstSeen.set(key, { since: at.since, last: today });
    return at.since;
  }

  private perApp(from: string, until?: string, scope: readonly string[] | null = null): PerApp {
    const out: PerApp = new Map();
    for (const { day, country, app, kind, name, row } of this.use.rows()) {
      if (kind === 'act' || day < from || (until !== undefined && day >= until) || (scope && !scope.includes(country))) continue;
      const key = `${country}|${app}`;
      const rows = out.get(key) ?? out.set(key, new Map()).get(key)!;
      const id = `${kind}|${name}`;
      (rows.get(id) ?? rows.set(id, []).get(id)!).push(row);
    }
    return out;
  }
}
