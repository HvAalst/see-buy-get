import { closuresAhead, localClock, ymdPlus, type ClosureLike } from './shopHours';

/**
 * 2026-12-17 — A SHOP'S WHOLE WEEK, AS THE PUBLIC READS IT (the coordinator: "Showing the whole week of hours would be clearer"; the
 * owner: "Fix the opening hours"). By the common practice of store locators: every day of the week with its hours or "Closed",
 * today marked in words, the closures it planned said by their dates, on the shop's own clock.
 *
 *  - A week runs Sunday to Saturday (index = getUTCDay(), as the server sends it and the Shop app sets it).
 *  - Day names, times and dates are the reader's language and region's (Intl, readerLocale()): never typed, 24-hour where the
 *    locale writes it so.
 *  - Today is the day on the shop's clock, never the reader's: a reader in Amsterdam at 23:00 reads a Nairobi shop's tomorrow.
 *  - The shop's clock is named only where it differs from the reader's (the practice of timetables and event listings: times are
 *    local to the place, and the zone is said to a reader elsewhere). Where the reader's clock cannot be known (the page built for
 *    search engines), it is named.
 *  - A day of the coming week inside a planned closure says so in its row ("Closed on 24 Dec", as a store locator shows holiday
 *    hours in place of the usual ones); every closure within a fortnight is said below the week by its dates.
 *
 * Pure: the screens draw it (shared/ui/ShopWeek.tsx).
 */

/** Sunday first: each day its spans `[open, close]` (HH:MM on the shop's clock); none where it does not open. */
export type WeekSpans = ReadonlyArray<ReadonlyArray<readonly [string, string]>>;

/** What a public shop card carries about its week (network/points, network/near, the town pages, a shop's own page). */
export interface ShopWeekCard {
  week?: WeekSpans;
  /** The shop's clock, an IANA zone; absent where no one clock can be said for it (its hours are then read in UTC). */
  clock?: string;
  /** Its planned closures within a fortnight, days only (network/points calls them `closures`). */
  closedDays?: ReadonlyArray<{ from: string; to: string }>;
}

export const WEEK_DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
export type WeekDay = (typeof WEEK_DAYS)[number];

/** How far ahead planned closures are said beside the week: a fortnight (WEEK_CLOSURES_AHEAD_DAYS on the server). */
export const WEEK_CLOSURES_AHEAD_DAYS = 14;

const tag = (locale: string | undefined): string[] | undefined => (locale ? [locale, 'en'] : undefined);

/**
 * 2026-12-17 — THE ONE WEEKDAY NAME every app says (the Send app's "opens Friday", the front page's, a hub's hours and cut-offs, a
 * shop's week): a day of the week by its index (0 = Sunday) or its key ('fri'), in the reader's language from the browser —
 * "Friday", "Fri" — no word of ours to translate. 4 January 2026 was a Sunday; noon, so no zone moves it. English where no
 * locale is given (an English reader: never the device's own language). The key itself where it is not a day.
 */
export function weekDayName(day: number | string, locale: string | undefined, style: 'long' | 'short' = 'long'): string {
  const i = typeof day === 'number' ? day : (WEEK_DAYS as readonly string[]).indexOf(day);
  if (!(i >= 0 && i < 7)) return String(day);
  try {
    return new Date(Date.UTC(2026, 0, 4 + i, 12)).toLocaleDateString(locale ? [locale, 'en'] : ['en'], { weekday: style, timeZone: 'UTC' });
  } catch {
    return WEEK_DAYS[i];
  }
}

const atClock = (hm: string): Date => {
  const [h, m] = hm.split(':').map(Number);
  return new Date(Date.UTC(1970, 0, 1, h || 0, m || 0));
};

type RangeFormat = Intl.DateTimeFormat & { formatRange?: (a: Date, b: Date) => string };

/** A time of day (HH:MM on the shop's clock) as the reader's locale writes one: "08:00", "8:00 AM". What it was sent where it is not one. */
export function clockTime(hm: string, locale: string | undefined): string {
  if (!/^\d{1,2}:\d{2}$/.test(hm ?? '')) return hm;
  try {
    return new Intl.DateTimeFormat(tag(locale), { timeStyle: 'short', timeZone: 'UTC' } as Intl.DateTimeFormatOptions).format(atClock(hm));
  } catch {
    return hm;
  }
}

/**
 * A period that closes after midnight said in words, the two times given ("18:00 – 02:00 the next day"): the screen's phrase, so this
 * module stays free of words. Without it, the two times joined.
 */
export type NextDaySaid = (from: string, to: string) => string;

/**
 * One span as the reader's locale writes a time from … to: "08:00–18:00", "8:00 AM – 6:00 PM". 2026-12-17 — one closing at or
 * before it opens closes after midnight (the day it opened keeps it): said with `nextDay`, "until 02:00 the next day".
 */
export function spanSaid(span: readonly [string, string], locale: string | undefined, nextDay?: NextDaySaid): string {
  const f = new Intl.DateTimeFormat(tag(locale), { timeStyle: 'short', timeZone: 'UTC' } as Intl.DateTimeFormatOptions) as RangeFormat;
  const [a, b] = [atClock(span[0]), atClock(span[1])];
  if (b.getTime() <= a.getTime()) return nextDay ? nextDay(f.format(a), f.format(b)) : `${f.format(a)} – ${f.format(b)}`;
  try {
    if (f.formatRange) return f.formatRange(a, b);
  } catch {
    /* an engine without ranges: the two times, joined */
  }
  return `${f.format(a)}–${f.format(b)}`;
}

/** A day's spans, said; null where the shop does not open that day. Two spans (a lunch break) are listed as the locale lists. */
export function daySaid(spans: ReadonlyArray<readonly [string, string]> | undefined, locale: string | undefined, nextDay?: NextDaySaid): string | null {
  if (!spans?.length) return null;
  const said = spans.map((s) => spanSaid(s, locale, nextDay));
  const List = (Intl as unknown as { ListFormat?: new (l?: string[], o?: { type: string; style: string }) => { format(x: string[]): string } }).ListFormat;
  return List ? new List(tag(locale), { type: 'unit', style: 'short' }).format(said) : said.join(', ');
}

/** The day on a clock at a moment: YYYY-MM-DD and its weekday (0 = Sunday). UTC where no clock is given, as the server reads it. */
export function dayOn(clock: string | undefined, now: number): { ymd: string; index: number } {
  if (clock) {
    try {
      const parts = new Intl.DateTimeFormat('en-CA', { timeZone: clock, year: 'numeric', month: '2-digit', day: '2-digit' }).formatToParts(new Date(now));
      const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
      const ymd = `${get('year')}-${get('month')}-${get('day')}`;
      const ms = Date.parse(`${ymd}T12:00:00Z`);
      if (Number.isFinite(ms)) return { ymd, index: new Date(ms).getUTCDay() };
    } catch {
      /* a zone this engine does not know: UTC, as the server reads it */
    }
  }
  const ymd = new Date(now).toISOString().slice(0, 10);
  return { ymd, index: new Date(now).getUTCDay() };
}

/** The closures going on or starting within a fortnight of today on the shop's clock, soonest first. */
export function closuresWithin<T extends ClosureLike>(closedDays: readonly T[] | undefined, clock: string | undefined, now: number): T[] {
  const today = dayOn(clock, now).ymd;
  const last = ymdPlus(today, WEEK_CLOSURES_AHEAD_DAYS - 1);
  return closuresAhead(closedDays, now, clock).filter((c) => c.from <= last && c.to >= today);
}

/** A closure's days as the reader's locale writes a range of dates: "24–26 December"; one day, "24 December". */
export function closureDaysSaid(c: { from: string; to: string }, locale: string | undefined): string {
  const f = new Intl.DateTimeFormat(tag(locale), { day: 'numeric', month: 'long', timeZone: 'UTC' }) as RangeFormat;
  const [a, b] = [new Date(`${c.from}T12:00:00Z`), new Date(`${c.to}T12:00:00Z`)];
  if (Number.isNaN(a.getTime()) || Number.isNaN(b.getTime())) return `${c.from} – ${c.to}`;
  if (c.from === c.to) return f.format(a);
  try {
    if (f.formatRange) return f.formatRange(a, b);
  } catch {
    /* below */
  }
  return `${f.format(a)} – ${f.format(b)}`;
}

/** One row of the week: its day, its hours said (null: closed), today on the shop's clock, and the date of a planned closure. */
export interface WeekRow {
  day: WeekDay;
  name: string;
  hours: string | null;
  today: boolean;
  /** This day of the coming week falls in a planned closure: its date (YYYY-MM-DD). */
  closedOn?: string;
}

/**
 * The seven rows, Sunday first. With `now`, today is marked on the shop's clock and each day of the coming seven (today counted)
 * that falls in a planned closure says so; without it (the page built for search engines, read on another day), neither.
 */
export function weekRows(card: ShopWeekCard, now: number | null, locale: string | undefined, nextDay?: NextDaySaid): WeekRow[] {
  if (!card.week || card.week.length !== 7) return [];
  const today = now === null ? null : dayOn(card.clock, now);
  const closures = now === null ? [] : closuresWithin(card.closedDays ?? [], card.clock, now);
  return WEEK_DAYS.map((day, i) => {
    const row: WeekRow = { day, name: weekDayName(i, locale), hours: daySaid(card.week![i], locale, nextDay), today: today?.index === i };
    if (today) {
      const ymd = ymdPlus(today.ymd, (i - today.index + 7) % 7);
      if (closures.some((c) => c.from <= ymd && ymd <= c.to)) row.closedOn = ymd;
    }
    return row;
  });
}

/** A zone's offset from UTC at a moment, as the engine writes it ("GMT+03:00"); null where it cannot. */
function offsetOf(zone: string, now: number): string | null {
  try {
    return new Intl.DateTimeFormat('en', { timeZone: zone, timeZoneName: 'longOffset' } as Intl.DateTimeFormatOptions).formatToParts(new Date(now)).find((p) => p.type === 'timeZoneName')?.value ?? null;
  } catch {
    return null;
  }
}

/** The reader's own clock, as the browser knows it; none where it cannot be known (the build). */
export function readerClock(): string | undefined {
  return localClock();
}

/**
 * The shop's clock named in the reader's language ("East Africa Time", "Oost-Afrikaanse tijd"), only where it differs from the
 * reader's at this moment; named where the reader's is not known. Null where there is no clock, or the two agree.
 */
export function clockNamed(clock: string | undefined, locale: string | undefined, now: number, reader: string | undefined): string | null {
  if (!clock) return null;
  if (reader) {
    const mine = offsetOf(reader, now);
    if (mine !== null && mine === offsetOf(clock, now)) return null;
  }
  for (const style of ['longGeneric', 'long'] as const) {
    try {
      const name = new Intl.DateTimeFormat(tag(locale), { timeZone: clock, timeZoneName: style } as Intl.DateTimeFormatOptions).formatToParts(new Date(now)).find((p) => p.type === 'timeZoneName')?.value;
      if (name) return name;
    } catch {
      /* the next style */
    }
  }
  return (clock.split('/').pop() ?? clock).replace(/_/g, ' ');
}

/** Whether a card has anything to say of its hours: a week it set, or a closure within a fortnight. */
export function saysHours(card: ShopWeekCard, now: number | null): boolean {
  return Boolean(card.week?.length === 7 || (now === null ? card.closedDays?.length : closuresWithin(card.closedDays ?? [], card.clock, now).length));
}

const SCHEMA_DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

/**
 * A shop's week as a machine reads it on a page (schema.org LocalBusiness practice): `openingHoursSpecification`, the days that keep
 * the same hours together, each span its own entry (a day left out is closed); and each planned closure as a special day with
 * opens and closes both 00:00, as search engines read "closed all day". Only from the hours the shop set: nothing where it set none.
 */
export function openingHoursLd(card: ShopWeekCard): { openingHoursSpecification?: object[]; specialOpeningHoursSpecification?: object[] } {
  const out: { openingHoursSpecification?: object[]; specialOpeningHoursSpecification?: object[] } = {};
  if (card.week?.length === 7) {
    const bySpan = new Map<string, { opens: string; closes: string; days: string[] }>();
    card.week.forEach((spans, i) =>
      spans.forEach(([opens, closes]) => {
        const key = `${opens}-${closes}`;
        const entry = bySpan.get(key) ?? { opens, closes, days: [] };
        entry.days.push(`https://schema.org/${SCHEMA_DAYS[i]}`);
        bySpan.set(key, entry);
      }),
    );
    const spec = [...bySpan.values()].map((e) => ({ '@type': 'OpeningHoursSpecification', dayOfWeek: e.days, opens: e.opens, closes: e.closes }));
    if (spec.length) out.openingHoursSpecification = spec;
  }
  const closed = (card.closedDays ?? []).map((c) => ({ '@type': 'OpeningHoursSpecification', opens: '00:00', closes: '00:00', validFrom: c.from, validThrough: c.to }));
  if (closed.length) out.specialOpeningHoursSpecification = closed;
  return out;
}
