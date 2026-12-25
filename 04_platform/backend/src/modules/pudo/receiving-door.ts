import { clockAt, minutesOf } from './fleet-clock';
import { WEEKDAYS, type SiteWeek } from './fleet-site.types';
import type { HubOpenNow } from './hub-contact.types';

/**
 * 2026-12-25 — THE DOOR OF A RECEIVING PLACE, as its business keeps it: the week goods are received in (absent: any hour), and
 * the single days it takes nothing whatever the week says — a public holiday, a stocktake (the owner: "fix the weaknesses as per
 * common practice"; the weakness: "on a public holiday a driver can still arrive at a closed door").
 *
 * One place answers every question asked of it — is it closed on a day, what is its window that day, is it open now, was a
 * driver there inside its hours — so the form, the plan, the board and the note never answer differently. Never guessed: a
 * door that keeps nothing says nothing.
 */
export interface DoorKept {
  hours?: SiteWeek;
  /** Calendar days (YYYY-MM-DD) on the door's own calendar. */
  closedDays?: string[];
}

/** The most single days a place keeps closed: a year of weekends is the week's work, not this list's. */
export const DOOR_CLOSED_DAYS_MAX = 60;

const weekdayOf = (day: string) => WEEKDAYS[new Date(`${day}T12:00:00Z`).getUTCDay()];
const dayAfter = (day: string, n: number): string => new Date(Date.parse(`${day}T12:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Does it say anything at all? */
export function doorKeeps(door: DoorKept | undefined): door is DoorKept {
  return Boolean(door && (door.hours || door.closedDays?.length));
}

/** The hours goods are received in on a day. Null: closed that day. Undefined: any hour (it keeps no week, and the day is not closed). */
function hoursOn(door: DoorKept, day: string): { open: string; close: string } | null | undefined {
  if (door.closedDays?.includes(day)) return null;
  if (!door.hours) return undefined;
  return door.hours[weekdayOf(day)] ?? null;
}

/** Does the door take no goods at all on a day (YYYY-MM-DD)? By a day it keeps closed, or by its week. */
export function doorShutOn(door: DoorKept | undefined, day: string): boolean {
  return Boolean(door && hoursOn(door, day) === null);
}

/** The window goods are received in on a day, in minutes after midnight. Undefined: any hour, or closed that day (doorShutOn says which). */
export function doorWindowOn(door: DoorKept | undefined, day: string): { fromMin: number; toMin: number } | undefined {
  const h = door ? hoursOn(door, day) : undefined;
  return h ? { fromMin: minutesOf(h.open) ?? 0, toMin: minutesOf(h.close) ?? 0 } : undefined;
}

/**
 * OPEN NOW, OR WHEN NEXT — on the door's own clock. Open from its opening until its closing; a door that keeps only closed
 * days is open any hour of another day. Closed: the next opening within the week, later today or the next day it opens, a
 * day it keeps closed passed over. Nothing where it keeps nothing or no single clock can be said.
 */
export function doorOpenNow(door: DoorKept | undefined, zone: string | undefined, now: number): HubOpenNow | undefined {
  if (!doorKeeps(door) || !zone) return undefined;
  const at = clockAt(now, zone);
  const today = hoursOn(door, at.day);
  if (today === undefined) return { open: true };
  if (today) {
    const from = minutesOf(today.open) ?? 0;
    const to = minutesOf(today.close) ?? 0;
    if (at.minutes >= from && at.minutes < to) return { open: true, until: today.close };
    if (at.minutes < from) return { open: false, opensDay: weekdayOf(at.day), opensAt: today.open, opensToday: true };
  }
  for (let i = 1; i <= 7; i += 1) {
    const day = dayAfter(at.day, i);
    const next = hoursOn(door, day);
    if (next !== null) return { open: false, opensDay: weekdayOf(day), opensAt: next ? next.open : '00:00', opensToday: false };
  }
  return { open: false };
}

/** What is written of the door on an attempt at it: whether the driver was there inside the hours it keeps, and that day's hours. */
export interface DoorAtAttempt {
  inside: boolean;
  /** That day's hours on the door's clock. Absent: closed that day, or a day it takes goods at any hour. */
  from?: string;
  to?: string;
}

/**
 * A DRIVER STOOD AT THE DOOR AND COULD NOT HAND OVER: was that inside the hours the place keeps? Written down at that moment,
 * from the door as it was kept then, so a later change of hours cannot rewrite it. Nothing where the door keeps nothing or
 * its clock cannot be said: who pays for the way back is then a question the record does not answer.
 */
export function doorAtAttempt(door: DoorKept | undefined, zone: string | undefined, now: number): DoorAtAttempt | undefined {
  const open = doorOpenNow(door, zone, now);
  if (!open || !door || !zone) return undefined;
  const today = hoursOn(door, clockAt(now, zone).day);
  return { inside: open.open, ...(today ? { from: today.open, to: today.close } : {}) };
}

/** How far ahead a driver is told of a door's closed days: the days a load on the board or aboard can still arrive in. */
export const DOOR_DAYS_AHEAD = 14;

/**
 * The closed days still to come, from a day on: what a sender and a driver are shown. Past days say nothing to them. With
 * `ahead`, only the ones within that many days: a driver reads the coming fortnight, not a year of holidays.
 */
export function doorClosedDaysFrom(door: DoorKept | undefined, from: string, ahead?: number): string[] {
  const until = ahead === undefined ? undefined : dayAfter(from, ahead);
  return (door?.closedDays ?? []).filter((d) => d >= from && (!until || d <= until)).sort();
}

/** The day before a moment, in UTC: the earliest day that can still be "today" somewhere. */
export function earliestToday(now: number): string {
  return new Date(now - 86_400_000).toISOString().slice(0, 10);
}
