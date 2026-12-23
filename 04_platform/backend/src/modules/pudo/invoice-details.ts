import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { clockAt, clocksOfCountry } from './fleet-clock';
import { SELF_BILLED_PAYEES, type SelfBilledPayee } from './self-billing';

/**
 * 2026-12-23 — THE DETAILS A SELF-BILLED INVOICE STILL LACKS, ASKED BEFORE THE MONTH ENDS (the owner: "yes, automate the reminder
 * and notify staff"). The invoice we make for somebody we pay is made on the 1st, with the address and VAT number we hold then;
 * one filled in later is only on the next. So in the last days of a month each party we owe work for that month, and whose
 * details are not complete, is reminded once, in its own app, on its country's clock and by day. By the common practice of a
 * request that somebody must answer: the party first; staff are told the same day how many were asked, and once more, two days
 * before the month ends, how many still have not answered, so they can call them.
 *
 * What is lacking: an address, always; and a VAT number, until the party has said how it stands. Many have none, and that is an
 * answer: details saved once without one are complete, and are not asked about again. A partner's are its company record, kept by
 * staff: a tax number of any kind on it is its answer.
 */

export const DETAILS_MISSING = ['address', 'vat_number'] as const;
export type DetailsMissing = (typeof DETAILS_MISSING)[number];

/** A party is reminded in this many last days of a month. */
export const REMIND_LAST_DAYS = 5;
/** In this many last days of a month staff are told who still has not answered. */
export const STAFF_LAST_DAYS = 2;
/** By day only, on the country's own clock. */
const FROM_MIN = 9 * 60;
const UNTIL_MIN = 20 * 60;

/** What a party's invoice would lack: `vatSaid` once it told us how it stands with VAT, whether or not it has a number. */
export function detailsMissing(party: { address?: string; vatNumber?: string }, vatSaid: boolean): DetailsMissing[] {
  return [...(party.address?.trim() ? [] : ['address' as const]), ...(party.vatNumber?.trim() || vatSaid ? [] : ['vat_number' as const])];
}

export interface ReminderMoment {
  /** The month it is in the country, YYYY-MM: the one the next invoice is for. */
  month: string;
  /** Whether parties are reminded now: the month's last days, by day. */
  remind: boolean;
  /** Whether staff are told now of those who have not answered. */
  last: boolean;
}

/** Where in its month a country is, on its own clock; a country with several clocks is read on its first, one with none on UTC. */
export function reminderMoment(country: string, now: number): ReminderMoment {
  const at = clockAt(now, clocksOfCountry(country, now)[0] ?? 'UTC');
  const [y, m, d] = at.day.split('-').map(Number);
  const left = new Date(Date.UTC(y, m, 0)).getUTCDate() - d;
  return {
    month: at.day.slice(0, 7),
    remind: left < REMIND_LAST_DAYS && at.minutes >= FROM_MIN && at.minutes < UNTIL_MIN,
    last: left < STAFF_LAST_DAYS - 1 || (left === STAFF_LAST_DAYS - 1 && at.minutes >= FROM_MIN),
  };
}

/** The month before one, YYYY-MM. */
export function monthBefore(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m - 2, 1)).toISOString().slice(0, 7);
}

/** One party reminded by one company of ours: the last month it was, and how many months running. */
export interface DetailsAsked {
  entityId: string;
  kind: SelfBilledPayee;
  payeeId: string;
  month: string;
  at: string;
  times: number;
}

/** For staff who keep the money: somebody a company of ours pays whose invoice lacks something. */
export class DetailsMissingRow {
  @ApiProperty({ description: 'The company of ours that owes it.' }) entityId: string;
  @ApiProperty({ description: 'That company’s country.' }) country: string;
  @ApiProperty({ enum: SELF_BILLED_PAYEES }) kind: SelfBilledPayee;
  @ApiProperty() payeeId: string;
  @ApiProperty() name: string;
  @ApiProperty({ enum: DETAILS_MISSING, isArray: true }) missing: DetailsMissing[];
  @ApiPropertyOptional({ description: 'When it was last reminded.' }) askedAt?: string;
  @ApiPropertyOptional({ description: 'How many months running it was reminded.' }) times?: number;
}

/** What staff are told of one company of ours, in the month's last days: a count only. */
export interface DetailsNotice {
  entityId: string;
  country: string;
  month: string;
  /** asked: how many were reminded; last: how many still lack something with two days to go. */
  step: 'asked' | 'last';
  count: number;
}
