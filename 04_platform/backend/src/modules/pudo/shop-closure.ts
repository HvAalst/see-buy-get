import { randomBytes } from 'crypto';
import { CLOSURE_AHEAD_DAYS, CLOSURE_KEPT_DAYS, CLOSURE_MAX_DAYS, CLOSURE_NOTICE_DAYS, CLOSURE_REASON_MAX } from './pudo.config';
import { refused } from './notice-words/refuse';
import { day, said, type SayValue } from './notice-words/say';

/**
 * 2026-12-15 — A CLOSURE A SHOP PLANS (a holiday; the owner, E6: "Better practice would also be to plan vacation period in advance.
 * never close automatically."). The shop says the first and the last day it is closed, and why if it wishes (its own words, read by
 * SeeBuyGet's vetting staff only). Pure: the rules a closure is planned, shortened and called off by, and the instants it covers.
 *
 * WHOLE DAYS, on the same clock the shop's opening hours are read on (hours.ts reads them in UTC): a closure from 20 to 22 December
 * covers 20 December 00:00 to 23 December 00:00. A closure that started and is called off ends at that moment (`endedAt`); one called
 * off before it started never closed anything (`cancelledAt`).
 *
 * By the common practice of pickup-point networks — about two weeks' notice of a holiday, a few weeks at most — a closure is planned
 * CLOSURE_NOTICE_DAYS ahead and lasts CLOSURE_MAX_DAYS at most. A shop that must close sooner (illness, an emergency) still closes: its
 * closure is taken, marked short notice, and its country's vetting staff are told. It never runs on into another: two closures that
 * touch are one long one, and are refused as that.
 */
export interface ShopClosure {
  closureId: string;
  /** The first day closed (YYYY-MM-DD). */
  from: string;
  /** The last day closed (YYYY-MM-DD). */
  to: string;
  /** Why, in the shop's own words: read by SeeBuyGet's vetting staff only, never by senders or receivers. */
  reason?: string;
  plannedAt: string;
  /** Planned fewer than CLOSURE_NOTICE_DAYS days before its first day. */
  shortNotice?: boolean;
  /** When its last day was brought forward. */
  changedAt?: string;
  /** Called off before its first day: it closed nothing. */
  cancelledAt?: string;
  /** Called off during it: the shop opened again at this moment. */
  endedAt?: string;
  /** When the days it covered were given back to the receivers of the parcels on its shelf (ShopHoursService). */
  timeGivenAt?: string;
}

/** A closure as a sender reads it on a shop's card: its days only, never why. */
export interface ClosedDays {
  from: string;
  to: string;
}

const DAY_MS = 86_400_000;
const YMD = /^\d{4}-\d{2}-\d{2}$/;

/** The UTC day of an instant (YYYY-MM-DD). */
export function dayOfMs(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** The start of a day (ms), or NaN where it is not a date. */
export function dayStart(ymd: string): number {
  if (!YMD.test(ymd ?? '')) return NaN;
  const ms = Date.parse(`${ymd}T00:00:00Z`);
  return Number.isFinite(ms) && dayOfMs(ms) === ymd ? ms : NaN;
}

/** The days from one day to another, both counted. */
export function daysCounted(from: string, to: string): number {
  return Math.round((dayStart(to) - dayStart(from)) / DAY_MS) + 1;
}

/** The instants a closure covers, [start, end); nothing where it was called off before it started. */
export function closureSpan(c: ShopClosure): { start: number; end: number } | undefined {
  if (c.cancelledAt) return undefined;
  const start = dayStart(c.from);
  let end = dayStart(c.to) + DAY_MS;
  if (c.endedAt) end = Math.min(end, Date.parse(c.endedAt));
  return Number.isFinite(start) && Number.isFinite(end) && end > start ? { start, end } : undefined;
}

/**
 * 2026-12-16 — HOW MUCH OF [start, end) NO SPAN GIVEN BEFORE COVERS (ms): a moment the shop was closed is given back to a parcel once,
 * whether "Close for now" or a closure it planned gave it first.
 */
export function uncoveredMs(start: number, end: number, given: ReadonlyArray<{ from: string; to: string }>): number {
  if (!(end > start)) return 0;
  const cuts = given
    .map((g) => [Math.max(start, Date.parse(g.from)), Math.min(end, Date.parse(g.to))] as const)
    .filter(([a, b]) => Number.isFinite(a) && Number.isFinite(b) && b > a)
    .sort((x, y) => x[0] - y[0]);
  let covered = 0;
  let reach = start;
  for (const [a, b] of cuts) {
    if (b <= reach) continue;
    covered += b - Math.max(a, reach);
    reach = b;
  }
  return end - start - covered;
}

/** Not called off, and not over at `now`. */
export function closureLive(c: ShopClosure, now: number): boolean {
  const s = closureSpan(c);
  return Boolean(s && s.end > now);
}

/** The closure covering an instant, where one does. */
export function closureAt(closures: readonly ShopClosure[] | undefined, t: number): ShopClosure | undefined {
  return (closures ?? []).find((c) => {
    const s = closureSpan(c);
    return s && s.start <= t && t < s.end;
  });
}

/** The first closure overlapping [a, b), where one does. */
export function closureOverlapping(closures: readonly ShopClosure[] | undefined, a: number, b: number): ShopClosure | undefined {
  return (closures ?? [])
    .filter((c) => {
      const s = closureSpan(c);
      return s && s.start < b && a < s.end;
    })
    .sort((x, y) => x.from.localeCompare(y.from))[0];
}

/** The closures not over at `now`, soonest first, as a sender reads them: days only. */
export function closedDaysOf(closures: readonly ShopClosure[] | undefined, now: number): ClosedDays[] {
  return (closures ?? [])
    .filter((c) => closureLive(c, now))
    .sort((x, y) => x.from.localeCompare(y.from))
    .map((c) => ({ from: c.from, to: lastDayOf(c) }));
}

/** Its last day as it stands: the day it was called off on, where it ended early. */
export function lastDayOf(c: ShopClosure): string {
  const s = closureSpan(c);
  return s ? dayOfMs(s.end - 1) : c.to;
}

/** A day as a phrase says it: its English, and the day for each language to write its own way. */
export function daySaid(ymd: string): SayValue {
  const ms = dayStart(ymd);
  if (!Number.isFinite(ms)) return ymd;
  const d = new Date(ms);
  return day(`${d.getUTCDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()]} ${d.getUTCFullYear()}`, ymd);
}

function dayAsked(v: unknown, field: string): string {
  const ymd = typeof v === 'string' ? v.trim().slice(0, 10) : '';
  if (!Number.isFinite(dayStart(ymd))) throw refused('INVALID_INPUT', said('refuse.closure.notADay'), { field });
  return ymd;
}

/**
 * A NEW CLOSURE, checked before anything is written: its days are real, it starts today or later, it ends on or after it starts, it
 * lasts CLOSURE_MAX_DAYS at most, it starts within CLOSURE_AHEAD_DAYS, and it neither overlaps nor touches a closure still to come.
 * Planned sooner than CLOSURE_NOTICE_DAYS before its first day, it is taken and marked short notice.
 */
export function closurePlanned(existing: readonly ShopClosure[] | undefined, input: { from?: unknown; to?: unknown; reason?: unknown }, now: number): ShopClosure {
  const from = dayAsked(input.from, 'from');
  const to = dayAsked(input.to, 'to');
  const today = dayStart(dayOfMs(now));
  const start = dayStart(from);
  if (start < today) throw refused('INVALID_INPUT', said('refuse.closure.fromPast'), { field: 'from' });
  if (dayStart(to) < start) throw refused('INVALID_INPUT', said('refuse.closure.toBeforeFrom'), { field: 'to' });
  if (daysCounted(from, to) > CLOSURE_MAX_DAYS) throw refused('INVALID_INPUT', said('refuse.closure.tooLong', { max: CLOSURE_MAX_DAYS }), { field: 'to' });
  if (start > today + CLOSURE_AHEAD_DAYS * DAY_MS) throw refused('INVALID_INPUT', said('refuse.closure.tooFarAhead', { days: CLOSURE_AHEAD_DAYS }), { field: 'from' });
  const reason = typeof input.reason === 'string' ? input.reason.trim() : '';
  if (reason.length > CLOSURE_REASON_MAX) throw refused('INVALID_INPUT', said('refuse.closure.reasonTooLong', { max: CLOSURE_REASON_MAX }), { field: 'reason' });
  // Touching counts: a closure that starts the day after another ends is the same closure, longer than the most allowed.
  const near = closureOverlapping(
    (existing ?? []).filter((c) => closureLive(c, now)),
    start - DAY_MS,
    dayStart(to) + 2 * DAY_MS,
  );
  if (near) throw refused('INVALID_STATE', said('refuse.closure.overlaps', { from: daySaid(near.from), to: daySaid(lastDayOf(near)) }), { closureId: near.closureId });
  return {
    closureId: `clo_${randomBytes(6).toString('hex')}`,
    from,
    to,
    ...(reason ? { reason } : {}),
    plannedAt: new Date(now).toISOString(),
    ...(start < today + CLOSURE_NOTICE_DAYS * DAY_MS ? { shortNotice: true } : {}),
  };
}

/** The closure of this id that is still to come or going on, or a refusal that says there is none. */
export function liveClosure(closures: readonly ShopClosure[] | undefined, closureId: string, now: number): ShopClosure {
  const c = (closures ?? []).find((x) => x.closureId === closureId);
  if (!c || !closureLive(c, now)) throw refused('NOT_FOUND', said('refuse.closure.notLive'), { closureId });
  return c;
}

/**
 * ITS LAST DAY BROUGHT FORWARD: never later (a longer closure is a new one, planned as one), never before its first day, and — once it
 * has started — not before today (to open today, it is called off). Answers the closure as it now stands.
 */
export function closureShortened(c: ShopClosure, toAsked: unknown, now: number): ShopClosure {
  const to = dayAsked(toAsked, 'to');
  if (dayStart(to) >= dayStart(c.to)) throw refused('INVALID_INPUT', said('refuse.closure.onlyShorter'), { field: 'to' });
  if (dayStart(to) < dayStart(c.from)) throw refused('INVALID_INPUT', said('refuse.closure.toBeforeFrom'), { field: 'to' });
  if (dayStart(to) < dayStart(dayOfMs(now))) throw refused('INVALID_INPUT', said('refuse.closure.toPast'), { field: 'to' });
  return { ...c, to, changedAt: new Date(now).toISOString() };
}

/** CALLED OFF: before its first day, it closed nothing; during it, the shop opens again now. */
export function closureCalledOff(c: ShopClosure, now: number): ShopClosure {
  const s = closureSpan(c);
  const at = new Date(now).toISOString();
  return s && s.start <= now ? { ...c, endedAt: at } : { ...c, cancelledAt: at };
}

/** What is kept: every closure not over, and those over or called off within CLOSURE_KEPT_DAYS — with their reasons. */
export function closuresKept(closures: readonly ShopClosure[] | undefined, now: number): ShopClosure[] {
  return (closures ?? []).filter((c) => {
    const s = closureSpan(c);
    const over = s ? s.end : Date.parse(c.cancelledAt ?? c.plannedAt);
    return over > now - CLOSURE_KEPT_DAYS * DAY_MS;
  });
}
