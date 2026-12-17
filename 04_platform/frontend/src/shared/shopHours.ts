/**
 * 2026-12-15 — A SHOP'S HOURS AND THE CLOSURES IT PLANS (the owner, E6: "8 working hours for 5 days is also common but it should not
 * drop below it. Better practice would also be to plan vacation period in advance. never close automatically.").
 *
 * The mirror of the server's hours.ts and shop-closure.ts, so that a screen says what is needed before anything is sent to be refused.
 * The server decides: these say the same rules, never others.
 *
 *  - A shop is open at least SHOP_LEAST_DAYS days a week, at least SHOP_LEAST_DAY_HOURS hours on each. Only those days count: a short
 *    day does not make up for a missing one.
 *  - A closure is whole days. By the common practice of pickup-point networks it is planned CLOSURE_NOTICE_DAYS ahead and lasts
 *    CLOSURE_MAX_DAYS at most; one planned sooner is taken all the same, marked short notice.
 *  - 2026-12-16 (the owner, E11: "most 6 weeks with a maximum of 21 days stringed"): CLOSURE_YEAR_DAYS days a calendar year at most,
 *    counted on the closures' own days (a closure across New Year in each of its years, those already forgotten by the server in
 *    `closureDaysTaken`); and closures with fewer than CLOSURE_APART_DAYS open days between them are one stretch of CLOSURE_MAX_DAYS
 *    at most. "Close for now" is not a planned closure: not counted.
 */

export const SHOP_LEAST_DAYS = 5;
export const SHOP_LEAST_DAY_HOURS = 8;
export const CLOSURE_NOTICE_DAYS = 14;
export const CLOSURE_MAX_DAYS = 21;
export const CLOSURE_YEAR_DAYS = 42;
export const CLOSURE_APART_DAYS = 7;
export const CLOSURE_REASON_MAX = 200;

/** One period of a day: a time to open and a time to close (HH:MM on the shop's clock). */
export interface HoursPeriod {
  open: string;
  close: string;
}
/**
 * 2026-12-17 — A SHOP'S DAY (the common practice of Google Business Profile and OpenStreetMap's opening_hours): up to MOST_PERIODS
 * periods, a lunch break between them. `open`/`close` is its first period (hours kept before read the same); `more`, the periods
 * after it. A period that closes at or before it opens closes after midnight, and belongs to the day it opened.
 */
export interface ShopDayHours extends HoursPeriod {
  more?: HoursPeriod[];
}
type Day = ShopDayHours | null | undefined;
const WEEK = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
const DAY_MS = 86_400_000;
export const MOST_PERIODS = 3;

const toMin = (hm: string): number => {
  const [h, m] = String(hm ?? '').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

/** A period as minutes into the day it opens: `to` past 1440 where it closes after midnight. */
export interface DayPeriod extends HoursPeriod {
  from: number;
  to: number;
}

/** A day's periods, in order of opening (a period closing when it opens is none: the server refuses it). */
export function periodsOfDay(d: Day): DayPeriod[] {
  if (!d) return [];
  return [{ open: d.open, close: d.close }, ...(Array.isArray(d.more) ? d.more : [])]
    .map((p) => {
      const from = toMin(p.open);
      const close = toMin(p.close);
      return { open: p.open, close: p.close, from, to: close > from ? close : close + 1440 };
    })
    .filter((p) => toMin(p.close) !== p.from)
    .sort((x, y) => x.from - y.from);
}

/** The hours a day is open, to the minute, its periods together (past midnight counted to its close); nothing for a day it does not open. */
export function dayHoursOf(d: Day): number {
  return periodsOfDay(d).reduce((sum, p) => sum + (p.to - p.from), 0) / 60;
}

/** Whether a period closes after midnight (at or before it opens): said in words beside it, "02:00 the next day". */
export function closesNextDay(p: HoursPeriod): boolean {
  return /^\d{2}:\d{2}$/.test(p.open) && /^\d{2}:\d{2}$/.test(p.close) && toMin(p.close) < toMin(p.open);
}

/** What is wrong with a day's hours, as the server refuses them: not a time, too many periods, closing when it opens, overlapping. */
export type HoursAsk = 'form' | 'many' | 'same' | 'overlap';

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

/**
 * 2026-12-17 — WHAT IS WRONG WITH A WEEK OF HOURS, DAY BY DAY, before it is sent: the rules the server refuses them by (backend
 * hours.ts hoursAsSet), the same cases tested on both sides (hours-problem.test.ts here, shop-hours.spec.ts there). The Shop app
 * marks the row in words and keeps "Save hours" until it is put right. Hours past midnight that run into the next day's first
 * period mark that next day, as the server says it.
 */
export function hoursProblems(week: Partial<Record<string, Day>>): Partial<Record<(typeof WEEK)[number], HoursAsk>> {
  const out: Partial<Record<(typeof WEEK)[number], HoursAsk>> = {};
  for (const day of WEEK) {
    const d = week[day];
    if (!d) continue;
    const list: HoursPeriod[] = [{ open: d.open, close: d.close }, ...(Array.isArray(d.more) ? d.more : [])];
    if (!list.every((p) => typeof p?.open === 'string' && typeof p?.close === 'string' && HHMM.test(p.open) && HHMM.test(p.close))) out[day] = 'form';
    else if (list.length > MOST_PERIODS) out[day] = 'many';
    else if (list.some((p) => p.open === p.close)) out[day] = 'same';
    else {
      const ps = periodsOfDay(d);
      if (ps.some((p, k) => k > 0 && p.from < ps[k - 1].to)) out[day] = 'overlap';
    }
  }
  WEEK.forEach((day, i) => {
    const next = WEEK[(i + 1) % 7];
    if (out[day] || out[next]) return;
    const last = periodsOfDay(week[day]).pop();
    const first = periodsOfDay(week[next])[0];
    if (last && first && last.to > 1440 && last.to - 1440 > first.from) out[next] = 'overlap';
  });
  return out;
}

/** The days of a week open SHOP_LEAST_DAY_HOURS hours or more. */
export function fullDaysOf(hours: Partial<Record<string, Day>> | undefined, leastDayHours: number = SHOP_LEAST_DAY_HOURS): number {
  return WEEK.filter((d) => dayHoursOf(hours?.[d]) >= leastDayHours).length;
}

/** To join and to stay: at least SHOP_LEAST_DAYS such days. */
export function meetsShopHours(hours: Partial<Record<string, Day>> | undefined, least: { days?: number; dayHours?: number } = {}): boolean {
  return fullDaysOf(hours, least.dayHours ?? SHOP_LEAST_DAY_HOURS) >= (least.days ?? SHOP_LEAST_DAYS);
}

/** A closure as the shop's own app, a sender's picker and staff read it. */
export interface ClosureLike {
  from: string;
  to: string;
  cancelledAt?: string;
  endedAt?: string;
}

function dayStart(ymd: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(ymd ?? '')) return NaN;
  const ms = Date.parse(`${ymd}T00:00:00Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === ymd ? ms : NaN;
}

/**
 * The day an instant falls on, on a clock (an IANA zone): the shop's, as the server reads its hours and its closures' days
 * (2026-12-17). UTC where none is given or the engine does not know it, as the server reads a shop with no one clock.
 */
export function ymdOn(ms: number, clock?: string): string {
  if (clock) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', { timeZone: clock, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(ms));
      const get = (k: string) => parts.find((p) => p.type === k)?.value ?? '';
      const ymd = `${get('year')}-${get('month')}-${get('day')}`;
      if (/^\d{4}-\d{2}-\d{2}$/.test(ymd)) return ymd;
    } catch {
      /* a zone this engine does not know: UTC */
    }
  }
  return new Date(ms).toISOString().slice(0, 10);
}

/** The clock of the phone or browser in hand: the shop's own in the Shop app (its phone is in its shop). None where it cannot be known. */
export function localClock(): string | undefined {
  try {
    return new Intl.DateTimeFormat().resolvedOptions().timeZone || undefined;
  } catch {
    return undefined;
  }
}

/** Today, as a closure's days are written: on the shop's clock where it is given (2026-12-17), else UTC. */
export function todayYmd(now: number = Date.now(), clock?: string): string {
  return ymdOn(now, clock);
}

/** A day so many days after another (YYYY-MM-DD). */
export function ymdPlus(ymd: string, days: number): string {
  const ms = dayStart(ymd);
  return Number.isFinite(ms) ? new Date(ms + days * DAY_MS).toISOString().slice(0, 10) : ymd;
}

/** The days from one day to another, both counted. */
export function daysCounted(from: string, to: string): number {
  return Math.round((dayStart(to) - dayStart(from)) / DAY_MS) + 1;
}

/**
 * Where a closure stands: still to come, going on, over, or called off before it started. Its days are whole days on the shop's
 * clock (`clock`; 2026-12-17), as the server reads them: from midnight there, not midnight in UTC.
 */
export function closureStanding(c: ClosureLike, now: number = Date.now(), clock?: string): 'coming' | 'now' | 'over' | 'calledOff' {
  if (c.cancelledAt) return 'calledOff';
  const ended = c.endedAt ? Date.parse(c.endedAt) : NaN;
  const today = todayYmd(now, clock);
  if ((Number.isFinite(ended) && ended <= now) || closureLastDay(c, clock) < today) return 'over';
  return c.from <= today ? 'now' : 'coming';
}

/** Its last day as it stands: the day it was called off on (on the shop's clock), where it ended early. */
export function closureLastDay(c: ClosureLike, clock?: string): string {
  const ended = c.endedAt ? Date.parse(c.endedAt) : NaN;
  if (!Number.isFinite(ended)) return c.to;
  const day = ymdOn(ended - 1, clock);
  return day < c.to ? day : c.to;
}

/** The closures still to come or going on, soonest first: on the shop's clock where it is given. */
export function closuresAhead<T extends ClosureLike>(closures: readonly T[] | undefined, now: number = Date.now(), clock?: string): T[] {
  return (closures ?? []).filter((c) => {
    const s = closureStanding(c, now, clock);
    return s === 'coming' || s === 'now';
  }).sort((x, y) => x.from.localeCompare(y.from));
}

/** Planned now for these days: fewer than CLOSURE_NOTICE_DAYS before its first day (it is taken, and SeeBuyGet staff are told). */
export function shortNotice(from: string, now: number = Date.now(), clock?: string): boolean {
  return dayStart(from) < dayStart(todayYmd(now, clock)) + CLOSURE_NOTICE_DAYS * DAY_MS;
}

/** The days a closure covers as it stands, by calendar year (YYYY → days): nothing where it was called off before it started. */
export function closureDaysByYear(c: ClosureLike): Record<string, number> {
  if (c.cancelledAt) return {};
  const start = dayStart(c.from);
  const last = dayStart(closureLastDay(c));
  const out: Record<string, number> = {};
  if (!Number.isFinite(start) || !Number.isFinite(last)) return out;
  for (let t = start; t <= last; t += DAY_MS) {
    const year = new Date(t).toISOString().slice(0, 4);
    out[year] = (out[year] ?? 0) + 1;
  }
  return out;
}

/** A year's planned closed days, as the shop reads them: used, left, of how many (the server counts the same). */
export function closureYear(year: string, closures: readonly ClosureLike[] | undefined, taken?: Readonly<Record<string, number>>): { year: string; used: number; left: number; most: number } {
  const used = (closures ?? []).reduce((sum, c) => sum + (closureDaysByYear(c)[year] ?? 0), taken?.[year] ?? 0);
  return { year, used, left: Math.max(0, CLOSURE_YEAR_DAYS - used), most: CLOSURE_YEAR_DAYS };
}

/** The shop's own year now, on its clock (the phone's where none is given). */
export function thisYear(now: number = Date.now(), clock: string | undefined = localClock()): string {
  return todayYmd(now, clock).slice(0, 4);
}

/** The closed days of the stretch a new closure would join: it and each closure fewer than CLOSURE_APART_DAYS open days from the next. */
export function stretchWith(closures: readonly ClosureLike[] | undefined, input: { from: string; to: string }): number {
  const spans = [...(closures ?? []).filter((c) => !c.cancelledAt).map((c) => ({ from: c.from, to: closureLastDay(c), mine: false })), { from: input.from, to: input.to, mine: true }].sort((a, b) => a.from.localeCompare(b.from));
  const i = spans.findIndex((s) => s.mine);
  const apart = (a: { to: string }, b: { from: string }) => Math.round((dayStart(b.from) - dayStart(a.to)) / DAY_MS) - 1;
  let total = daysCounted(spans[i].from, spans[i].to);
  for (let k = i; k > 0 && apart(spans[k - 1], spans[k]) < CLOSURE_APART_DAYS; k--) total += daysCounted(spans[k - 1].from, spans[k - 1].to);
  for (let k = i; k < spans.length - 1 && apart(spans[k], spans[k + 1]) < CLOSURE_APART_DAYS; k++) total += daysCounted(spans[k + 1].from, spans[k + 1].to);
  return total;
}

/**
 * What is wrong with a closure about to be planned, said before it is sent; nothing when the server is asked. 2026-12-16 (E11) — with the
 * shop's closures and the days the server already forgot (`taken`): its stretch (`stretch`, how many days) and each year it touches
 * (`year`, which and how many left).
 */
export function closureAsk(
  input: { from: string; to: string; reason?: string },
  now: number = Date.now(),
  kept?: { closures?: readonly ClosureLike[]; taken?: Readonly<Record<string, number>> },
  clock?: string,
): 'day' | 'past' | 'order' | 'long' | 'reason' | 'stretch' | 'year' | null {
  return closureAskSaid(input, now, kept, clock)?.ask ?? null;
}

/** closureAsk, with what the phrase says: a stretch's days, a year and what it has left. */
export function closureAskSaid(
  input: { from: string; to: string; reason?: string },
  now: number = Date.now(),
  kept?: { closures?: readonly ClosureLike[]; taken?: Readonly<Record<string, number>> },
  clock?: string,
): { ask: 'day' | 'past' | 'order' | 'long' | 'reason' | 'stretch' | 'year'; days?: number; year?: string; left?: number } | null {
  const start = dayStart(input.from);
  const end = dayStart(input.to);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return { ask: 'day' };
  if (start < dayStart(todayYmd(now, clock))) return { ask: 'past' };
  if (end < start) return { ask: 'order' };
  if (daysCounted(input.from, input.to) > CLOSURE_MAX_DAYS) return { ask: 'long' };
  if ((input.reason ?? '').trim().length > CLOSURE_REASON_MAX) return { ask: 'reason' };
  if (kept) {
    const days = stretchWith(kept.closures, input);
    if (days > CLOSURE_MAX_DAYS) return { ask: 'stretch', days };
    for (const [year, n] of Object.entries(closureDaysByYear(input)).sort(([a], [b]) => a.localeCompare(b))) {
      const y = closureYear(year, kept.closures, kept.taken);
      if (y.used + n > CLOSURE_YEAR_DAYS) return { ask: 'year', year, left: y.left };
    }
  }
  return null;
}

/** A day of a closure as a reader's dates are written (formatDate is given: this module stays pure). */
export function closureDaysSaid(c: ClosureLike, say: (iso: string) => string, clock?: string): { from: string; to: string } {
  return { from: say(`${c.from}T12:00:00Z`), to: say(`${closureLastDay(c, clock)}T12:00:00Z`) };
}
