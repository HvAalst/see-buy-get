import { ShopDay, Weekday, WeeklyHours } from './pudo.types';
import { MIN_DAY_HOURS, MIN_OPEN_DAYS } from './pudo.config';
import { closedDaysOf, closureAt, type ClosedDays, type ShopClosure } from './shop-closure';
import { clockAt, momentAt } from './fleet-clock';
import { hubClockReading } from './hub-clock';
import { clockOfMinutes, longerChoices, longerEnd, LONGER_MOST, type OpenLonger } from './open-longer';
import type { LongerView } from './open-longer.types';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

const DAYS: Weekday[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat']; // index = Date.getUTCDay()

const toMin = (hm: string): number => {
  const [h, m] = String(hm ?? '').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

/**
 * 2026-12-17 — A DAY'S PERIODS (the common practice of Google Business Profile and OpenStreetMap's opening_hours: up to three a day,
 * a lunch break between them; a close after midnight belongs to the day it opened — Friday 18:00–02:00 is Friday's). Each with its
 * minutes into the day it opens: `from`, and `to` past 1440 where it closes after midnight. In order of opening. A period that
 * closes when it opens is none (no shop is set so: hoursAsSet refuses it).
 */
export interface Period {
  open: string;
  close: string;
  from: number;
  to: number;
}

/** MOST_PERIODS a day at most: two with a lunch break, three with a break at noon and one in the afternoon. */
export const MOST_PERIODS = 3;

export function periodsOf(d: ShopDay | null | undefined): Period[] {
  if (!d) return [];
  const list = [{ open: d.open, close: d.close }, ...(Array.isArray(d.more) ? d.more : [])];
  return list
    .map((p) => {
      const from = toMin(p.open);
      const close = toMin(p.close);
      return { open: p.open, close: p.close, from, to: close > from ? close : close + 1440 };
    })
    .filter((p) => toMin(p.close) !== p.from)
    .sort((x, y) => x.from - y.from);
}

/** The hours a day is open, to the minute, its periods together (one closing after midnight counted to its close); nothing for a day it does not open. */
export function dayOpenHours(d: ShopDay | null | undefined): number {
  return periodsOf(d).reduce((sum, p) => sum + (p.to - p.from), 0) / 60;
}

/**
 * 2026-12-15 — THE DAYS OF ITS WEEK A SHOP IS OPEN AT LEAST MIN_DAY_HOURS (the owner, E6). Only those count towards its hours: a
 * short day does not make up for a missing one, and a long day does not make up for a short one.
 */
export function fullDaysOf(hours: WeeklyHours | undefined): number {
  return DAYS.filter((d) => dayOpenHours(hours?.[d]) >= MIN_DAY_HOURS).length;
}

/** To join and to stay: open at least MIN_OPEN_DAYS days a week, at least MIN_DAY_HOURS hours on each. */
export function meetsHoursRule(hours: WeeklyHours | undefined): boolean {
  return fullDaysOf(hours) >= MIN_OPEN_DAYS;
}

/*
 * 2026-12-17 — A SHOP'S HOURS ARE READ ON THE SHOP'S OWN CLOCK (the coordinator, from the front page's "near you"). A shop writes
 * "08:00" meaning eight on the clock on its wall. Until now these rules read it as 08:00 UTC, three hours late in Nairobi. The clock
 * is the one a hub's is (hub-clock.ts): its country's only clock, else the one its pin is clearly nearest. Where no one clock can be
 * said (a country of several and a pin between them, or no country), `zone` is absent and the hours are read in UTC as before: a
 * guessed clock would be wrong by hours, and UTC is at least the rule every caller has planned with so far.
 */

/** A shop's clock: its country's only one, else the one its pin is clearly nearest; none where neither can be said. */
export function shopClock(country: string | undefined, location: { lat?: number; lng?: number } | undefined, now: number): string | undefined {
  return hubClockReading(country, location, now).zone;
}

const DAY_MS = 86_400_000;
/** The YYYY-MM-DD `i` days after `ymd`. */
const dayPlus = (ymd: string, i: number): string => new Date(Date.parse(`${ymd}T00:00:00Z`) + i * DAY_MS).toISOString().slice(0, 10);
/** The weekday of a YYYY-MM-DD (a week runs Sunday to Saturday). */
const weekdayOf = (ymd: string): Weekday => DAYS[new Date(Date.parse(`${ymd}T12:00:00Z`)).getUTCDay()];

/** One period of one day, as the instants it is open: [start, end). */
interface OpenSpan {
  day: string;
  start: number;
  end: number;
  /** HH:MM it opens (later than the period's where a closure called off ended in it) and closes, on the shop's clock. */
  open: string;
  close: string;
  /** The period as its week keeps it, minutes into its day (`to` past 1440 where it closes after midnight), and whether it is the day's last. */
  from: number;
  to: number;
  last: boolean;
}

/**
 * THE INSTANTS A SHOP IS OPEN, period by period, on the days `days` from `fromDay` on its clock (`zone`; UTC where none can be said).
 * A period belongs to the day it opens: a day it planned to be closed has none, the part past midnight included (as a holiday's
 * hours replace that day's on Google Business Profile). Where a closure was called off during a day, that day's periods are open
 * again from that moment (shop-closure.ts endedAt).
 * 2026-12-24 — OPEN LONGER TODAY (open-longer.ts): on the one day the shop said so, its last period closes at the later time. Every
 * reading of "open" comes through here, so the public pages, a driver's plan and a parcel's pickup time all follow by themselves.
 */
function openSpans(hours: WeeklyHours | undefined, closures: readonly ShopClosure[] | undefined, zone: string | undefined, fromDay: string, days: number, longer?: OpenLonger): OpenSpan[] {
  const z = zone ?? 'UTC';
  const out: OpenSpan[] = [];
  for (let i = 0; i < days; i += 1) {
    const day = dayPlus(fromDay, i);
    const periods = periodsOf(hours?.[weekdayOf(day)]);
    if (!periods.length) continue;
    const closure = (closures ?? []).find((c) => !c.cancelledAt && c.from <= day && day <= c.to);
    const reopened = closure?.endedAt ? Date.parse(closure.endedAt) : undefined;
    if (closure && !(reopened !== undefined && Number.isFinite(reopened))) continue;
    periods.forEach((p, k) => {
      const last = k === periods.length - 1;
      const later = last ? longerEnd(longer, day, p.from, p.to) : undefined;
      let start = momentAt(day, p.from, z);
      const end = momentAt(day, later ?? p.to, z);
      if (reopened !== undefined) start = Math.max(start, reopened);
      if (end > start) {
        out.push({ day, start, end, open: start === momentAt(day, p.from, z) ? p.open : clockAt(start, z).clock, close: later !== undefined ? clockOfMinutes(later) : p.close, from: p.from, to: p.to, last });
      }
    });
  }
  return out;
}

/** The period a shop is open in at an instant, where it is: today's, or yesterday's that closes after midnight. */
function spanAt(hours: WeeklyHours | undefined, closures: readonly ShopClosure[] | undefined, zone: string | undefined, t: number, longer?: OpenLonger): OpenSpan | undefined {
  const today = clockAt(t, zone ?? 'UTC').day;
  return openSpans(hours, closures, zone, dayPlus(today, -1), 2, longer).find((s) => s.start <= t && t < s.end);
}

/**
 * Whether the shop is open at an instant: by its weekly hours and — 2026-12-15 — not on a day it planned to be closed (shop-closure.ts).
 * A day a shop planned to be closed never counts against its hours: the rule is asked of its weekly hours alone.
 * 2026-12-17 — on the shop's clock where `zone` is given (shopClock); in UTC where none can be said. Its periods (up to three a day),
 * and yesterday's past midnight. 2026-12-24 — and until later on the one day it said "open longer" (`longer`).
 */
export function isOpenAt(hours: WeeklyHours, date: Date, closures?: readonly ShopClosure[], zone?: string, longer?: OpenLonger): boolean {
  return Boolean(spanAt(hours, closures, zone, date.getTime(), longer));
}

/** How far ahead the next opening is looked for: a week, past the longest closure there can be, twice over. */
const LOOK_AHEAD_DAYS = 70;

/**
 * The next instant the PUDO is open at/after `from`. If `from` is during opening hours, returns
 * `from`. Otherwise returns the next opening (today later, or a following open day). Used to ensure a
 * parcel's pickup-ready time never lands when the shop is closed (the ETA-vs-opening-hours rule).
 * 2026-12-15 — a day it planned to be closed is passed over (shop-closure.ts).
 * 2026-12-17 — on the shop's clock where `zone` is given (shopClock); in UTC where none can be said. After a lunch break, the
 * afternoon's period; past midnight, the period it is in.
 */
export function nextOpenAt(hours: WeeklyHours, from: Date, closures?: readonly ShopClosure[], zone?: string, longer?: OpenLonger): Date {
  const t = from.getTime();
  if (spanAt(hours, closures, zone, t, longer)) return from; // already open → exact instant (preserve seconds)
  const today = clockAt(t, zone ?? 'UTC').day;
  const next = openSpans(hours, closures, zone, today, LOOK_AHEAD_DAYS).find((s) => s.start >= t);
  return next ? new Date(next.start) : from; // no schedule in the weeks ahead — fall back
}

/** Whether a shop keeps any hours at all: one still to set them (it signs up first, then sets them) has none to read. */
const keepsHours = (hours: WeeklyHours | undefined): hours is WeeklyHours => Boolean(hours && DAYS.some((d) => hours[d]));

/**
 * Whether its hours (and its planned closures) say open now, on its clock. Undefined where they cannot say: no clock, or no hours
 * kept yet.
 */
export function hoursSayOpen(a: { openingHours?: WeeklyHours; closures?: readonly ShopClosure[]; openLonger?: OpenLonger }, zone: string | undefined, now: number): boolean | undefined {
  if (!zone || !keepsHours(a.openingHours)) return undefined;
  return isOpenAt(a.openingHours, new Date(now), a.closures, zone, a.openLonger);
}

/**
 * 2026-12-17 — OPEN NOW, THE ONE RULE every public page says it by (the front page's "near you", the town pages, the network's
 * figures): the shop's own switch says open, today is not a day it planned to be closed, AND its hours on its clock agree. Where
 * the hours cannot say (no clock, no hours kept), the switch and its plan alone. When the switch and the hours disagree, the
 * shop is told on its own screen where it sets open or closed (`hoursSayOpen` on its record) — never by a notice.
 */
export function openNow(a: { openState?: string; openingHours?: WeeklyHours; closures?: readonly ShopClosure[]; openLonger?: OpenLonger }, zone: string | undefined, now: number): boolean {
  if (a.openState !== 'open' || closureAt(a.closures, now, zone)) return false;
  return hoursSayOpen(a, zone, now) !== false;
}

/**
 * 2026-12-17 — a shop's open or closed AS A PUBLIC PAGE SAYS IT, on the clock its country (or its pin) keeps: `openNow`, said the
 * way a shop card says it. The town pages and "near you" say it by this. NOT what a shop may be chosen by: a sender at 21:00 picks
 * the shop they will drop off at tomorrow, so the Send app's picker chooses by the shop's switch and its plan, and carries this
 * reading beside it (`openNow`, `opensAt` on the shop card) only to say it.
 */
export function shownOpenState(a: { openState?: string; openingHours?: WeeklyHours; closures?: readonly ShopClosure[]; openLonger?: OpenLonger; location?: { lat?: number; lng?: number } }, country: string | undefined, now: number): 'open' | 'closed' {
  return openNow(a, shopClock(country, a.location, now), now) ? 'open' : 'closed';
}

/**
 * 2026-12-17 — A SHOP'S HOURS AS A PICKER SAYS THEM, never what it is chosen by (the Send app's shop picker, `network/points`):
 * `openNow` by the one rule every public page says it by (`openNow`: its switch, its planned days and its hours on its own clock
 * agree); and, where its switch is on but it is closed now, when it opens next on its own clock (`opensAt`, within a fortnight).
 * No `opensAt` where its switch is off ("close for now" has no hour to say) or no one clock can be said for it.
 */
export function openNowAndNext(
  a: { openState?: string; openingHours?: WeeklyHours; closures?: readonly ShopClosure[]; openLonger?: OpenLonger; location?: { lat?: number; lng?: number } },
  country: string | undefined,
  now: number,
): { openNow: boolean; opensAt?: { day: Weekday; at: string; today: boolean } } {
  const zone = shopClock(country, a.location, now);
  const open = openNow(a, zone, now);
  if (open || a.openState !== 'open' || !zone) return { openNow: open };
  const opensAt = nextOpening(a, zone, now);
  return opensAt ? { openNow: false, opensAt } : { openNow: false };
}

/** How far ahead "opens at" is looked for: a fortnight. A shop shut longer than that has no next opening worth saying. */
const OPENS_LOOK_AHEAD_DAYS = 14;

/**
 * A shop's hours on the day `i` days after today on its clock: its periods that day (`[open, close]`, a close after midnight as
 * the clock shows it), none where its week skips the day or it planned to be closed that day.
 */
export function hoursOnDay(a: { openingHours?: WeeklyHours; closures?: readonly ShopClosure[]; openLonger?: OpenLonger }, zone: string, now: number, i: number): { day: Weekday; periods: Array<[string, string]> } | null {
  const ymd = dayPlus(clockAt(now, zone).day, i);
  const spans = openSpans(a.openingHours, a.closures, zone, ymd, 1, a.openLonger);
  return spans.length ? { day: weekdayOf(ymd), periods: spans.map((s) => [s.open, s.close] as [string, string]) } : null;
}

/** Until when a shop open by its hours now stays open, on its clock (HH:MM): the close of the period it is in. */
export function openUntil(a: { openingHours?: WeeklyHours; closures?: readonly ShopClosure[]; openLonger?: OpenLonger }, zone: string, now: number): string | undefined {
  return spanAt(a.openingHours, a.closures, zone, now, a.openLonger)?.close;
}

/**
 * 2026-12-24 — WHAT A SHOP MAY SAY ABOUT TODAY'S CLOSING TIME, AND WHAT IT SAID (open-longer.ts). The day is the one whose closing
 * can still move: yesterday's while its last period — one past midnight, or one kept open longer — is not yet two hours behind;
 * today's otherwise. The later times on offer are the usual close plus each step: never past the next morning's opening, never one
 * already behind. Nothing where no clock can be said, the day has no hours (its week skips it, or it planned to be closed), or every
 * later time has passed and none was said.
 */
export function longerOf(a: { openingHours?: WeeklyHours; closures?: readonly ShopClosure[]; openLonger?: OpenLonger }, zone: string | undefined, now: number): LongerView | undefined {
  if (!zone) return undefined;
  const today = clockAt(now, zone).day;
  const yesterday = dayPlus(today, -1);
  const usual = openSpans(a.openingHours, a.closures, zone, yesterday, 3);
  const lastOf = (day: string): OpenSpan | undefined => usual.find((s) => s.day === day && s.last);
  const saidOf = (s: OpenSpan): number | undefined => longerEnd(a.openLonger, s.day, s.from, s.to);
  const stillMoves = (s: OpenSpan): boolean => momentAt(s.day, Math.max(saidOf(s) ?? 0, s.to + LONGER_MOST), zone) > now;
  const before = lastOf(yesterday);
  const span = before && stillMoves(before) ? before : lastOf(today);
  if (!span) return undefined;
  const next = usual.find((s) => s.day === dayPlus(span.day, 1));
  const choices = longerChoices(span.to, next ? next.from + 1440 : span.to + LONGER_MOST, (end) => momentAt(span.day, end, zone) > now);
  const said = saidOf(span);
  const until = said !== undefined && momentAt(span.day, said, zone) > now ? clockOfMinutes(said) : undefined;
  if (!choices.length && !until) return undefined;
  return { day: span.day, usual: span.close, ...(until ? { until } : {}), choices };
}

/**
 * 2026-12-17 — A SHOP'S WHOLE WEEK, AS THE PUBLIC READS IT (the coordinator: "Showing the whole week of hours would be clearer"; the
 * common practice of store locators: the week's hours with today marked, special closures said, on the shop's clock). Sunday first
 * (index = getUTCDay(), as a week runs here); each day its periods, `[open, close]` on the shop's own clock, in order (a close at or
 * before its open is after midnight, on the day it opened), none where it does not open. Small: town pages list many shops.
 */
export type WeekSpans = Array<Array<[string, string]>>;

/** How far ahead a shop's planned closures are said beside its week: a fortnight, the week shown and the one after. */
export const WEEK_CLOSURES_AHEAD_DAYS = 14;

/** The week a shop set, Sunday first; none where it set no hours (then a page says nothing of its hours). */
export function publicWeek(hours: WeeklyHours | undefined): WeekSpans | undefined {
  if (!keepsHours(hours)) return undefined;
  return DAYS.map((d) => periodsOf(hours[d]).map((p) => [p.open, p.close] as [string, string]));
}

/**
 * The closures a shop planned that are going on or start within WEEK_CLOSURES_AHEAD_DAYS (today counted), on its own clock where it
 * has one: their days only, never why. Soonest first.
 */
export function closedDaysWithin(closures: readonly ShopClosure[] | undefined, zone: string | undefined, now: number): ClosedDays[] {
  const today = zone ? clockAt(now, zone).day : new Date(now).toISOString().slice(0, 10);
  const last = dayPlus(today, WEEK_CLOSURES_AHEAD_DAYS - 1);
  return closedDaysOf(closures, now, zone).filter((c) => c.from <= last && c.to >= today);
}

/**
 * A SHOP'S WEEK ON A PUBLIC CARD: its week (`week`, publicWeek) and the clock it is read on (`clock`, an IANA zone, so a page marks
 * today on the shop's clock and names that clock to a reader on another), only where it set hours; and `closedDays`, its planned
 * closures within a fortnight, only where there are any. Nothing at all for a shop with neither.
 */
export function shopWeekOf(
  a: { openingHours?: WeeklyHours; closures?: readonly ShopClosure[]; location?: { lat?: number; lng?: number } },
  country: string | undefined,
  now: number,
  withClosures = true,
): { week?: WeekSpans; clock?: string; closedDays?: ClosedDays[] } {
  const zone = shopClock(country, a.location, now);
  const week = publicWeek(a.openingHours);
  const closedDays = withClosures ? closedDaysWithin(a.closures, zone, now) : [];
  return { ...(week ? { week, ...(zone ? { clock: zone } : {}) } : {}), ...(closedDays.length ? { closedDays } : {}) };
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const isPeriod = (v: unknown): v is { open: string; close: string } => {
  const p = v as { open?: unknown; close?: unknown } | null;
  return Boolean(p && typeof p === 'object' && typeof p.open === 'string' && typeof p.close === 'string' && HHMM.test(p.open) && HHMM.test(p.close));
};

/**
 * 2026-12-17 — HOURS AS A SHOP SETS THEM, checked before anything is written (what a public page shows day by day): only the seven
 * days of the week, each closed (`null`) or up to MOST_PERIODS periods, each a time to open and a time to close (HH:MM, 00:00 to
 * 23:59). By the common practice of Google Business Profile and OpenStreetMap: a period closing at or before it opens closes after
 * midnight, on the day it opened; periods never overlap — each opens after the one before closes, and one past midnight ends
 * before the next day's first opens; a period closing when it opens is refused (open all day is 00:00 to 23:59). Kept in order of
 * opening: the first as `open`/`close`, the others in `more`. The Shop app marks a row by the same rules before it sends
 * (frontend shared/shopHours.ts hoursProblem; the same cases are tested on both sides).
 */
export function hoursAsSet(input: unknown): WeeklyHours {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw refused('INVALID_INPUT', said('refuse.agent.hoursNotAWeek'), { field: 'openingHours' });
  const out: WeeklyHours = {};
  for (const [day, h] of Object.entries(input as Record<string, unknown>)) {
    if (!(DAYS as string[]).includes(day)) throw refused('INVALID_INPUT', said('refuse.agent.hoursNotAWeek'), { field: 'openingHours', day });
    if (h === null || h === undefined) {
      out[day as Weekday] = null;
      continue;
    }
    const v = h as { open?: unknown; close?: unknown; more?: unknown };
    const more = v && typeof v === 'object' ? v.more : undefined;
    if (!isPeriod(v) || (more !== undefined && (!Array.isArray(more) || !more.every(isPeriod)))) {
      throw refused('INVALID_INPUT', said('refuse.agent.hoursNotAWeek'), { field: 'openingHours', day });
    }
    const list = [{ open: v.open, close: v.close }, ...((more as Array<{ open: string; close: string }> | undefined) ?? []).map((p) => ({ open: p.open, close: p.close }))];
    if (list.length > MOST_PERIODS) throw refused('INVALID_INPUT', said('refuse.agent.hoursTooMany'), { field: 'openingHours', day, most: MOST_PERIODS });
    if (list.some((p) => p.open === p.close)) throw refused('INVALID_INPUT', said('refuse.agent.hoursSameTime'), { field: 'openingHours', day });
    const periods = periodsOf({ ...list[0], more: list.slice(1) });
    if (periods.some((p, k) => k > 0 && p.from < periods[k - 1].to)) throw refused('INVALID_INPUT', said('refuse.agent.hoursOverlap'), { field: 'openingHours', day });
    const [first, ...rest] = periods;
    out[day as Weekday] = { open: first.open, close: first.close, ...(rest.length ? { more: rest.map((p) => ({ open: p.open, close: p.close })) } : {}) };
  }
  // Past midnight into the next day: it ends before that day's first period opens.
  DAYS.forEach((day, i) => {
    const last = periodsOf(out[day]).pop();
    const next = periodsOf(out[DAYS[(i + 1) % 7]])[0];
    if (last && next && last.to > 1440 && last.to - 1440 > next.from) throw refused('INVALID_INPUT', said('refuse.agent.hoursOverlap'), { field: 'openingHours', day: DAYS[(i + 1) % 7] });
  });
  return out;
}

/**
 * 2026-12-17 — WHEN A SHOP CLOSED BY ITS HOURS OPENS NEXT, on its own clock: later today (after its lunch break too), or the first
 * day within a fortnight its week opens and it did not plan to be closed. Undefined where none is known. Asked only of a shop closed
 * now ("near you", and the shop picker's "Closed now, opens at 08:00").
 */
export function nextOpening(a: { openingHours?: WeeklyHours; closures?: readonly ShopClosure[]; openLonger?: OpenLonger }, zone: string, now: number): { day: Weekday; at: string; today: boolean } | undefined {
  const today = clockAt(now, zone).day;
  const next = openSpans(a.openingHours, a.closures, zone, today, OPENS_LOOK_AHEAD_DAYS + 1).find((s) => s.start > now);
  return next ? { day: weekdayOf(next.day), at: next.open, today: next.day === today } : undefined;
}
