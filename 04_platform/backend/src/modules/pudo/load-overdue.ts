import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsDateString, IsIn, IsOptional } from 'class-validator';
import type { Freight } from './dispatch.types';
import { clockAt, momentAt, zonesOfCountry } from './fleet-clock';

/**
 * 2026-12-23 — A LOAD THAT SHOULD HAVE ARRIVED (the owner: "the delivery is running 24 hours for a trip of 25 minutes … How does this
 * work common practice? And how could we even be more advanced?").
 *
 * An order with a day of delivery was watched already, on its carrier's clock (DispatchService.lateOf). A load taken off the board was
 * not: nothing happens when it does not arrive, so nobody was told. Its arrival is known all the same — the drive from where it was
 * taken over, or its border crossing — and this climbs a ladder from there, each step once:
 *   ask     its driver is asked, in one tap: delivered, or when it comes. The likeliest reason is that it was delivered and not said.
 *   tell    still nothing: whoever sent it is told, and the office of its driver.
 *   staff   from that same moment: a case for the staff of that country (monitor.service.ts, Load_Not_Arrived). 2026-12-29 — it was a day
 *           after the arrival, for a trip of 25 minutes too; whoever sent it was told hours before anybody could call the driver.
 * What the driver answers is the new time, told to the sender at once, and the ladder starts again from it.
 */
export const STILL_COMING = ['hour', 'today', 'tomorrow'] as const;
export type StillComing = (typeof STILL_COMING)[number];

/** The driver is asked this long after it was to arrive — or a quarter of the trip, on a longer one: a time worked out is an estimate. */
export const ASK_AFTER_MIN = 60;
export const ASK_AFTER_SHARE = 0.25;
/** A driver rests: eleven hours for each nine of driving, on a trip that long. */
export const DRIVE_BEFORE_REST_MIN = 9 * 60;
export const REST_MIN = 11 * 60;
/** …and this long after a time the driver gave: their own word is no estimate. */
export const ASK_AFTER_WORD_MIN = 30;
/** Whoever sent it is told this long after the driver was asked and did not say. */
export const TELL_AFTER_ASK_MIN = 120;
/** A case for staff whatever the steps say, this long after it was to arrive: the sweep that asks and tells may not have run. */
export const STAFF_AFTER_H = 24;
/** After a time the driver gave: how long until whoever sent it is told again, and staff have the case again. The console says it in words (tower.reach.howHint: two and a half hours). */
export const BACK_AFTER_WORD_MIN = ASK_AFTER_WORD_MIN + TELL_AFTER_ASK_MIN;
/** Shown on the load as later than expected from here: before it, it is on its way. */
export const LATE_SHOWN_AFTER_MIN = 15;
/** The time it was to arrive moved by more than this: another time, and asked about anew. */
const SAME_TIME_MIN = 30;
const MIN_MS = 60_000;

/** Kept on the load: the arrival the steps below are about, and what its driver said. */
export class FreightOverdue {
  @ApiProperty() expectedAt!: string;
  @ApiPropertyOptional() askedAt?: string;
  @ApiPropertyOptional() toldAt?: string;
  /** What its driver said: when it comes, when they said it, and the moment that is taken to be. */
  @ApiPropertyOptional() said?: { when: StillComing; at: string; until: string; /** 2026-12-28 — said on the telephone to our staff, who kept it (case-reach.service.ts); absent where the driver tapped it. */ toldStaff?: true };
}

/** As the two sides read it on the load: when it was to arrive, whether that has gone, and what its driver said. */
export class LoadLate {
  @ApiProperty() expectedAt!: string;
  /** Past that time by more than a quarter of an hour. */
  @ApiProperty() late!: boolean;
  /** Its driver was asked and has not said yet. */
  @ApiPropertyOptional() asked?: boolean;
  @ApiPropertyOptional() said?: { when: StillComing; at: string };
}

export class StillComingDto {
  @ApiProperty({ enum: STILL_COMING }) @IsIn(STILL_COMING) when!: StillComing;
  /** When the driver said it, where it waited on the phone for a signal. */
  @ApiPropertyOptional() @IsOptional() @IsDateString() observedAt?: string;
}

export class StillComingSaid {
  @ApiProperty({ type: LoadLate }) late!: LoadLate;
}

export interface Overdue {
  /** The arrival it is held to: the driver's own word, where they gave one, else the drive's. */
  expected: number;
  lateMin: number;
  askAfterMin: number;
}

/** How late a load is, held to the time its driver gave or to the one its drive gives. */
export function overdueAt(f: Pick<Freight, 'pickedUpAt' | 'overdue'>, driveSays: number, now: number): Overdue {
  const word = f.overdue?.said ? Date.parse(f.overdue.said.until) : undefined;
  const expected = word !== undefined && Number.isFinite(word) ? word : driveSays;
  const tripMin = f.pickedUpAt ? Math.max(0, (driveSays - Date.parse(f.pickedUpAt)) / MIN_MS) : 0;
  const rest = Math.floor(tripMin / DRIVE_BEFORE_REST_MIN) * REST_MIN;
  return { expected, lateMin: (now - expected) / MIN_MS, askAfterMin: word !== undefined ? ASK_AFTER_WORD_MIN : Math.max(ASK_AFTER_MIN, tripMin * ASK_AFTER_SHARE) + rest };
}

/** What is kept, where it is about the arrival the load is held to now: another one (a hub, a border, a break), and the steps are due again. */
const ofThisArrival = (kept: FreightOverdue | undefined, o: Overdue): FreightOverdue | undefined => (kept && Math.abs(Date.parse(kept.expectedAt) - o.expected) <= SAME_TIME_MIN * MIN_MS ? kept : undefined);

/** Is it a case for staff: whoever sent it was told, and its driver has not said since — or a day has gone. */
export function forStaff(kept: FreightOverdue | undefined, o: Overdue): boolean {
  return o.lateMin >= STAFF_AFTER_H * 60 || (o.lateMin >= o.askAfterMin && Boolean(ofThisArrival(kept, o)?.toldAt));
}

/** The steps due now and not taken yet, with what is kept of them. Nothing due: nothing. */
export function overdueSteps(kept: FreightOverdue | undefined, o: Overdue, now: number): { steps: Array<'ask' | 'tell'>; keep: FreightOverdue } | undefined {
  const same = ofThisArrival(kept, o);
  const steps: Array<'ask' | 'tell'> = [];
  if (o.lateMin >= o.askAfterMin && !same?.askedAt) steps.push('ask');
  // Counted from the asking, not from the arrival: found a day late (the sweep was not running), its driver still has their two hours,
  // and whoever sent it never reads “the driver has not answered” of a question just put.
  else if (o.lateMin >= o.askAfterMin && same?.askedAt && !same.toldAt && now - Date.parse(same.askedAt) >= TELL_AFTER_ASK_MIN * MIN_MS) steps.push('tell');
  if (!steps.length) return undefined;
  const at = new Date(now).toISOString();
  return {
    steps,
    keep: {
      expectedAt: same?.expectedAt ?? new Date(o.expected).toISOString(),
      askedAt: same?.askedAt ?? at,
      ...(steps.includes('tell') ? { toldAt: at } : same?.toldAt ? { toldAt: same.toldAt } : {}),
      ...(kept?.said ? { said: kept.said } : {}),
    },
  };
}

/** The moment a driver's word is taken to be: within the hour, or the end of that day where the load is going (20:00 there). */
export function untilOf(when: StillComing, saidAt: number, destCountry?: string): number {
  if (when === 'hour') return saidAt + 60 * MIN_MS;
  const zone = zonesOfCountry(destCountry)[0] ?? 'UTC';
  const day = clockAt(when === 'tomorrow' ? saidAt + 24 * 60 * MIN_MS : saidAt, zone).day;
  // "Later today", said at eight in the evening or after, is before the day is out.
  const evening = momentAt(day, 20 * 60, zone);
  return evening > saidAt + 60 * MIN_MS ? evening : momentAt(day, 24 * 60 - 1, zone);
}

/** What the load says of it to both its sides. Nothing while it is on time and nobody said anything. */
export function lateView(f: Pick<Freight, 'overdue'>, o: Overdue): LoadLate | undefined {
  const said = f.overdue?.said;
  const late = o.lateMin >= LATE_SHOWN_AFTER_MIN;
  if (!late && !said) return undefined;
  const asked = o.lateMin >= o.askAfterMin && Boolean(f.overdue?.askedAt);
  return { expectedAt: new Date(o.expected).toISOString(), late, ...(asked ? { asked } : {}), ...(said ? { said: { when: said.when, at: said.at } } : {}) };
}
