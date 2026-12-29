import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsDateString, IsNumber, IsOptional, Max, Min } from 'class-validator';
import type { Freight } from './dispatch.types';

/**
 * 2026-12-29 — A LOAD THAT NO DRIVER TAKES (the owner: "Build all three"). It stood on the board and nothing happened: no event says that
 * nobody came, so whoever sent it learned it on the day itself, with the goods standing there. Load boards tell the sender while there is
 * still time to do something about it, and so does this, twice:
 *   first    a day before it is to be picked up — or, with no day named, when it has stood there for a day;
 *   again    when the hour to pick it up has come — or, with no day named, after three days.
 * From the first on it is also a case for the staff of that country (monitor.service.ts, Load_Not_Taken), who can call a fleet, and the
 * load itself says what can be done: pay more, let drivers name their price, another day, or take it back. Whatever is changed puts it
 * before the drivers again, and the clock starts anew.
 *
 * Nothing is said while a driver's price waits for an answer: then it is not the drivers who are silent.
 */
export const UNTAKEN_BEFORE_PICKUP_H = 24;
export const UNTAKEN_NO_DAY_H = 24;
export const UNTAKEN_AGAIN_H = 72;
/** Whatever the hour to pick it up, drivers have this long to see it first. */
export const UNTAKEN_LEAST_H = 2;
/** A load no driver may take before its day, still there this long after its hour. */
export const UNTAKEN_DUE_H = 4;
/** A load is put off at most this far. */
export const PUT_OFF_DAYS = 90;

const H = 3_600_000;

/** Kept on the load: since when it is offered as it is now, and what was said about it. */
export class FreightUntaken {
  /** Offered again since: changed by whoever sent it, or free again after a driver did not come. Absent: since it was posted. */
  @ApiPropertyOptional() offeredAt?: string;
  @ApiPropertyOptional() toldAt?: string;
  @ApiPropertyOptional() toldAgainAt?: string;
}

/** As whoever sent it reads it on the load, once it has stood there too long. */
export class UntakenLoad {
  @ApiProperty() since!: string;
  /** The hour it was to be picked up has come and gone. */
  @ApiProperty() overdue!: boolean;
  /** Where the load names the most it pays: the two next figures, in its own money. */
  @ApiPropertyOptional({ type: [Number] }) raiseTo?: number[];
  /** Its price is worked out from each driver's own rate: drivers can be let name their price instead. */
  @ApiPropertyOptional() canOpen?: boolean;
}

/** One change, by whoever sent it, to a load nobody took. */
export class OfferAgainDto {
  @ApiPropertyOptional() @IsOptional() @IsNumber() @Min(0.01) @Max(100_000_000) maxSpend?: number;
  @ApiPropertyOptional() @IsOptional() @IsBoolean() openToPrices?: boolean;
  /** The moment it can be picked up from. */
  @ApiPropertyOptional() @IsOptional() @IsDateString() scheduledPickupAt?: string;
}

export class OfferedAgain {
  @ApiProperty() freightId!: string;
  @ApiProperty() code!: string;
  @ApiProperty() status!: string;
  @ApiProperty() commitMode!: string;
  @ApiPropertyOptional() maxSpend?: number;
  @ApiPropertyOptional() scheduledPickupAt?: string;
}

export interface UntakenClock {
  since: number;
  /** When it is said the first time, and when again. */
  first: number;
  again: number;
  pickup?: number;
}

/**
 * Is it on the board for anybody to take, and since when — or nothing, where it is not a matter of drivers: ordered from one carrier,
 * goods still on their driver's vehicle, waiting for a train or a release, being paid for, or kept under a hold.
 */
export function untakenClock(f: Freight): UntakenClock | undefined {
  if (f.status !== 'available' && f.status !== 'scheduled') return undefined;
  if (f.contract || f.returnOf || f.waitsForRail || f.waitsForRelease || f.payHold || f.held) return undefined;
  const handedBack = f.handBacks?.length ? Date.parse(f.handBacks[f.handBacks.length - 1].at) : 0;
  const since = Math.max(Date.parse(f.createdAt), f.untaken?.offeredAt ? Date.parse(f.untaken.offeredAt) : 0, handedBack || 0);
  if (!Number.isFinite(since)) return undefined;
  const pickup = f.scheduledPickupAt ? Date.parse(f.scheduledPickupAt) : undefined;
  if (pickup === undefined || !Number.isFinite(pickup)) return { since, first: since + UNTAKEN_NO_DAY_H * H, again: since + UNTAKEN_AGAIN_H * H };
  // Nobody could take it before its day: from that day on, drivers have a few hours.
  if (f.allowEarlyClaim === false) {
    const from = Math.max(since, pickup);
    return { since: from, first: from + UNTAKEN_DUE_H * H, again: from + UNTAKEN_NO_DAY_H * H, pickup };
  }
  const first = Math.max(since + UNTAKEN_LEAST_H * H, pickup - UNTAKEN_BEFORE_PICKUP_H * H);
  return { since, first, again: Math.max(pickup, first + UNTAKEN_LEAST_H * H), pickup };
}

/** What is due to be said now and was not, with what is kept of it. */
export function untakenStep(f: Freight, now: number): { step: 'first' | 'again'; keep: FreightUntaken } | undefined {
  const c = untakenClock(f);
  if (!c || now < c.first) return undefined;
  const at = new Date(now).toISOString();
  // What was said before it was offered again was about another offer.
  const kept = f.untaken?.toldAt && Date.parse(f.untaken.toldAt) >= c.since ? f.untaken : f.untaken?.offeredAt ? { offeredAt: f.untaken.offeredAt } : {};
  // Found late (the sweep was not running): said once, in the words of the moment it is found at.
  if (now >= c.again) return kept.toldAgainAt ? undefined : { step: 'again', keep: { ...kept, toldAt: kept.toldAt ?? at, toldAgainAt: at } };
  return kept.toldAt ? undefined : { step: 'first', keep: { ...kept, toldAt: at } };
}

/** A figure a person would name: 4,950 is said as 5,000, and 49.50 as 50. */
export function roundedUp(amount: number): number {
  const step = 10 ** Math.max(0, Math.floor(Math.log10(amount)) - 1);
  return Math.ceil(amount / step - 1e-9) * step;
}

/** The two next figures above the most a load pays: about a tenth more, and about a quarter more. */
export function raisesOf(most: number | undefined): number[] {
  if (most == null || !(most > 0)) return [];
  const one = Math.max(roundedUp(most * 1.1), Math.floor(most) + 1);
  const two = Math.max(roundedUp(most * 1.25), one + 1);
  return [one, two];
}
