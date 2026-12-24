import type { LongerChoice } from './open-longer.types';

/**
 * 2026-12-24 — OPEN LONGER TODAY (the owner: "since a hub can be hectic, it should be very easy to keep the hub a bit longer open …
 * Same extra time for a shop in fact"). The common practice of shops and depots on a busy day, and of "special hours" on Google
 * Business Profile: TODAY's closing time moves later by a fixed step, said in one tap, and ends by itself — tomorrow the week's hours
 * count again. Never the week's hours changed for one evening (they would stay changed), never the open or closed switch (it has no
 * hour, so nobody could be told until when).
 *
 * ONE RECORD, ONE DAY: `day` on the place's own clock — the day whose closing moves; a period closing after midnight belongs to the
 * day it opened — and `until`, the new closing time on that clock. Read only for that day: a record of another day counts for
 * nothing, and the next one replaces it. Who said it is kept where every act at a counter or on a hub's floor is: its own record of
 * who did what (shop-staff.service.ts COUNTER_ACTS), never here, so no name of its people can ride on a public page.
 *
 * PER COUNTRY (the owner's rule: "let the rules be turned on or off by country staff"): a country whose law fixes closing times turns
 * it off (country-checklist.ts `open_longer`); then nothing is offered there and the door refuses.
 */
export interface OpenLonger {
  /** YYYY-MM-DD on the place's clock. */
  day: string;
  /** HH:MM on the place's clock: when it closes that day. */
  until: string;
  /** When it was said. */
  at: string;
}

/** The steps on offer, in minutes after the usual closing time: half an hour, an hour, two. Fixed, so it is one tap and nothing is typed. */
export const LONGER_STEPS = [30, 60, 120] as const;
/** The longest step. */
export const LONGER_MOST = 120;

const toMin = (hm: string): number => {
  const [h, m] = String(hm ?? '').split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};
const two = (n: number): string => String(n).padStart(2, '0');

/** Minutes into a day as its clock shows them (past 1440: the next morning's). */
export function clockOfMinutes(minutes: number): string {
  const m = ((Math.round(minutes) % 1440) + 1440) % 1440;
  return `${two(Math.floor(m / 60))}:${two(m % 60)}`;
}

/**
 * WHEN A DAY'S LAST PERIOD CLOSES WITH THIS RECORD — the period open from `from` until `to`, minutes into `day` (`to` past 1440 where
 * it closes after midnight); `until` read as a closing time is read everywhere: at or before the opening means after midnight.
 * Nothing where the record is another day's, or its time is not later than the usual one: then the week's hours count.
 */
export function longerEnd(longer: OpenLonger | undefined, day: string, from: number, to: number): number | undefined {
  if (!longer || longer.day !== day || !/^\d\d:\d\d$/.test(String(longer.until))) return undefined;
  const until = toMin(longer.until);
  const end = until > from ? until : until + 1440;
  return end > to ? end : undefined;
}

/**
 * THE LATER TIMES ON OFFER after a usual close at `to` (minutes into the day): each a step later, none past `limit` (a shop: when
 * it opens the next morning; a hub: the end of the day, its week keeping no hours past midnight), none already behind (`ahead`).
 */
export function longerChoices(to: number, limit: number, ahead: (end: number) => boolean): LongerChoice[] {
  return LONGER_STEPS.filter((step) => to + step <= limit && ahead(to + step)).map((step) => ({ minutes: step, until: clockOfMinutes(to + step) }));
}
