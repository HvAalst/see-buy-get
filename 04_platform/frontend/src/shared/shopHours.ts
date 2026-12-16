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
 */

export const SHOP_LEAST_DAYS = 5;
export const SHOP_LEAST_DAY_HOURS = 8;
export const CLOSURE_NOTICE_DAYS = 14;
export const CLOSURE_MAX_DAYS = 28;
export const CLOSURE_REASON_MAX = 200;

type Day = { open: string; close: string } | null | undefined;
const WEEK = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
const DAY_MS = 86_400_000;

const toMin = (hm: string): number => {
  const [h, m] = String(hm ?? '').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

/** The hours a day is open, to the minute; nothing for a day it does not open. */
export function dayHoursOf(d: Day): number {
  return d ? Math.max(0, toMin(d.close) - toMin(d.open)) / 60 : 0;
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

/** Today, as a closure's days are written (the day on the same clock the server reads shops' hours on). */
export function todayYmd(now: number = Date.now()): string {
  return new Date(now).toISOString().slice(0, 10);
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

/** Where a closure stands: still to come, going on, over, or called off before it started. */
export function closureStanding(c: ClosureLike, now: number = Date.now()): 'coming' | 'now' | 'over' | 'calledOff' {
  if (c.cancelledAt) return 'calledOff';
  const start = dayStart(c.from);
  let end = dayStart(c.to) + DAY_MS;
  if (c.endedAt) end = Math.min(end, Date.parse(c.endedAt));
  if (!(end > now)) return 'over';
  return start <= now ? 'now' : 'coming';
}

/** Its last day as it stands: the day it was called off on, where it ended early. */
export function closureLastDay(c: ClosureLike): string {
  if (!c.endedAt) return c.to;
  const end = Math.min(dayStart(c.to) + DAY_MS, Date.parse(c.endedAt));
  return new Date(end - 1).toISOString().slice(0, 10);
}

/** The closures still to come or going on, soonest first. */
export function closuresAhead<T extends ClosureLike>(closures: readonly T[] | undefined, now: number = Date.now()): T[] {
  return (closures ?? []).filter((c) => {
    const s = closureStanding(c, now);
    return s === 'coming' || s === 'now';
  }).sort((x, y) => x.from.localeCompare(y.from));
}

/** Planned now for these days: fewer than CLOSURE_NOTICE_DAYS before its first day (it is taken, and SeeBuyGet staff are told). */
export function shortNotice(from: string, now: number = Date.now()): boolean {
  return dayStart(from) < dayStart(todayYmd(now)) + CLOSURE_NOTICE_DAYS * DAY_MS;
}

/** What is wrong with a closure about to be planned, said before it is sent; nothing when the server is asked. */
export function closureAsk(input: { from: string; to: string; reason?: string }, now: number = Date.now()): 'day' | 'past' | 'order' | 'long' | 'reason' | null {
  const start = dayStart(input.from);
  const end = dayStart(input.to);
  if (!Number.isFinite(start) || !Number.isFinite(end)) return 'day';
  if (start < dayStart(todayYmd(now))) return 'past';
  if (end < start) return 'order';
  if (daysCounted(input.from, input.to) > CLOSURE_MAX_DAYS) return 'long';
  if ((input.reason ?? '').trim().length > CLOSURE_REASON_MAX) return 'reason';
  return null;
}

/** A day of a closure as a reader's dates are written (formatDate is given: this module stays pure). */
export function closureDaysSaid(c: ClosureLike, say: (iso: string) => string): { from: string; to: string } {
  return { from: say(`${c.from}T12:00:00Z`), to: say(`${closureLastDay(c)}T12:00:00Z`) };
}
