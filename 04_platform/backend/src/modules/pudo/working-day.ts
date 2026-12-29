import type { ClosedDate } from './contact-card.service';
import { clockAt, clocksOfCountry, momentAt } from './fleet-clock';

/**
 * 2026-12-29 — ONE WORKING DAY LATER, in a country: the time an answer to an email is due (support.service.ts; the owner's fourth decision,
 * our contact steps in "after one working day"). A working day is a day outside that country's own weekend, which is Saturday and Sunday in
 * Ethiopia and Friday and Saturday in Egypt — the platform's own data says which, as it does the time zones — and not one of the dates the
 * company there said it is closed.
 */
const WEEKEND = [6, 7];

export function weekendOf(country: string | undefined): readonly number[] {
  if (!/^[A-Z]{2}$/.test(country ?? '')) return WEEKEND;
  try {
    const locale = new Intl.Locale(`und-${country}`) as Intl.Locale & { getWeekInfo?: () => { weekend: number[] }; weekInfo?: { weekend: number[] } };
    return (locale.getWeekInfo?.() ?? locale.weekInfo)?.weekend ?? WEEKEND;
  } catch {
    return WEEKEND;
  }
}

const next = (day: string): string => new Date(Date.parse(`${day}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);

export function isWorkingDay(day: string, country: string | undefined, closed: readonly ClosedDate[] = []): boolean {
  const of = new Date(`${day}T00:00:00Z`).getUTCDay() || 7;
  if (weekendOf(country).includes(of)) return false;
  // A date with hours of its own is a shorter day, and still one to answer on.
  return !closed.some((c) => c.date === day && !(c.from && c.to));
}

/** The same time on the next working day. What came on a day off counts from the start of the first working day after it. */
export function oneWorkingDayAfter(at: number, country: string | undefined, closed: readonly ClosedDate[] = []): number {
  const zone = clocksOfCountry(country, at)[0] ?? 'UTC';
  const said = clockAt(at, zone);
  const workingFrom = (day: string): string => {
    let d = day;
    // Nobody is closed for two months on end: past that the calendar is wrong, and an answer is due.
    for (let i = 0; i < 60 && !isWorkingDay(d, country, closed); i += 1) d = next(d);
    return d;
  };
  const first = workingFrom(said.day);
  return momentAt(workingFrom(next(first)), first === said.day ? said.minutes : 0, zone);
}
