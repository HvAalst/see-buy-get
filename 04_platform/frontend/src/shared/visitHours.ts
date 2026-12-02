/**
 * WHEN A COMPANY RECEIVES VISITORS, AS IT IS SAID — shared by the person's ticket and the console, so both say the
 * same hours the same way.
 *
 * A day of the week may keep hours of its own ("a Saturday morning only"), so "Monday to Saturday, 09:00 to 16:00"
 * is no longer always true. The days are grouped by the hours they keep, in the order they first come in the week —
 * which runs Sunday to Saturday (the user, 2026-10-26): Monday, Tuesday, Wednesday, Thursday, Friday · 09:00 to 16:00;
 * Saturday · 09:00 to 12:00.
 */

export const WEEK = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;

export interface VisitPlace {
  visitDays?: string[];
  visitFrom?: string;
  visitTo?: string;
  visitHoursByDay?: Partial<Record<string, { from: string; to: string }>>;
}

export interface VisitSpan {
  days: string[];
  /** Absent where neither the day nor most days have hours: the day alone is said. */
  from?: string;
  to?: string;
}

export function visitSpans(place: VisitPlace | undefined): VisitSpan[] {
  const out: VisitSpan[] = [];
  for (const day of WEEK.filter((d) => place?.visitDays?.includes(d))) {
    const own = place?.visitHoursByDay?.[day];
    const from = own?.from ?? place?.visitFrom;
    const to = own?.to ?? place?.visitTo;
    const same = out.find((s) => s.from === (from && to ? from : undefined) && s.to === (from && to ? to : undefined));
    if (same) same.days.push(day);
    else out.push({ days: [day], ...(from && to ? { from, to } : {}) });
  }
  return out;
}

/** A place's visiting days and hours, with the dates it said it is closed or keeps shorter hours. */
export interface VisitDates extends VisitPlace {
  closedDates?: Array<{ date: string; from?: string; to?: string }>;
}

/**
 * WHETHER A TIME SOMEBODY TYPED FALLS OUTSIDE THE HOURS A PLACE GAVE (2026-12-02 — the owner: "fix them all as
 * recommended"). `local` is what a date-and-time field holds, `YYYY-MM-DDTHH:MM`, read on the clock of the place: a
 * haulier names a time at the yard, not at home. Answers `{ closed: true }` for a day it receives nobody, its window
 * for a time before or after it, and null where the time is inside — or where the place said nothing to judge it by,
 * because not knowing is not the same as closed. The same rules as the server's `visitWindowOn`.
 */
export function outsideVisitHours(place: VisitDates | undefined | null, local: string): { closed: true } | { from: string; to: string } | null {
  const m = /^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/.exec(local);
  if (!m || !place) return null;
  const [, date, clock] = m;
  let window: { from: string; to: string } | undefined;
  const dated = place.closedDates?.find((c) => c.date === date);
  if (dated) {
    window = dated.from && dated.to ? { from: dated.from, to: dated.to } : undefined;
  } else {
    // A week runs Sunday to Saturday, and the day is the date's own, whatever the reader's clock says.
    const day = WEEK[new Date(`${date}T12:00:00Z`).getUTCDay()];
    if (place.visitDays?.length && !place.visitDays.includes(day)) return { closed: true };
    const own = place.visitHoursByDay?.[day];
    const from = own?.from ?? place.visitFrom;
    const to = own?.to ?? place.visitTo;
    if (!from || !to) return null;
    window = { from, to };
  }
  if (!window) return { closed: true };
  return clock >= window.from && clock < window.to ? null : window;
}

/**
 * A MOMENT AS THE READER'S OWN CLOCK SHOWS IT, in the shape `outsideVisitHours` reads. For the yard reading its own
 * list: its people sit at the yard, so their clock is the yard's. Empty for a moment that is none.
 */
export function clockStamp(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

const minutes = (clock: string): number => Number(clock.slice(0, 2)) * 60 + Number(clock.slice(3, 5));

/** An hour to choose, as a button says it: "10:00" for a whole hour, "16:00–16:30" for the last part of one. */
export function slotLabel(at: string, until?: string): string {
  return until && minutes(until) - minutes(at) !== 60 ? `${at}–${until}` : at;
}
