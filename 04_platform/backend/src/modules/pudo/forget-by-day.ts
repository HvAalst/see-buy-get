import type { StoreIndex } from '../../foundation/store/persistent-map';

/** The UTC day of a time (ms or ISO text): `YYYY-MM-DD`, or nothing where it is not a time. */
export function utcDayOf(at: number | string | undefined): string | undefined {
  const ms = typeof at === 'string' ? Date.parse(at) : at;
  return typeof ms === 'number' && Number.isFinite(ms) ? new Date(ms).toISOString().slice(0, 10) : undefined;
}

/** Every UTC day from `from` up to the day before `to`: `from` itself included, `to` not. */
export function utcDaysFrom(from: string, to: string): string[] {
  const out: string[] = [];
  for (let at = Date.parse(`${from}T00:00:00Z`), end = Date.parse(`${to}T00:00:00Z`); at < end; at += 86_400_000) out.push(new Date(at).toISOString().slice(0, 10));
  return out;
}

/**
 * 2026-12-09 — RECORDS LET GO A DAY AT A TIME (the weaknesses of 12-09, B). A hub's check-ins and load-out lists are kept 30 days,
 * and what was older was let go by reading every one on the network, at every bag opened and every load-out finished. Now the
 * records are filed by their day (an index beside the store), and each call reads only the days that have come past the age since
 * the last: one day's records, once a day. The first call after the server starts reads them all, once.
 *
 * A record's own day still counts to the moment: one past the age on a day not gone through yet stays in the store until the next
 * day, so whoever reads these records leaves out those past the age (the same test, `old`) — never later than before, never sooner.
 * A record written dated on a day already gone through (none is: each is dated by the server's clock as it is written) waits for
 * the next start's full read; it is read as gone meanwhile, all the same.
 */
export class ForgetByDay<V> {
  /** Every day before this one has been gone through; nothing yet before the first call. */
  private through?: string;

  constructor(
    private readonly byDay: StoreIndex<string, V>,
    private readonly every: () => Iterable<V>,
    private readonly forget: (record: V) => void,
  ) {}

  /** Let go of the records `old` says are past the age, `before` being the oldest time kept. */
  run(before: number, old: (record: V) => boolean): void {
    const day = utcDayOf(before);
    if (!day || (this.through !== undefined && this.through >= day)) return;
    const records = this.through === undefined ? [...this.every()] : this.byDay.ofAny(utcDaysFrom(this.through, day));
    for (const record of records) if (old(record)) this.forget(record);
    this.through = day;
  }
}
