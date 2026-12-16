import { ApiProperty } from '@nestjs/swagger';
import type { Said } from '../../modules/pudo/notice-words/say';

/**
 * HOW A COUNTRY'S PAYEES ARE PAID (the user, 2026-10-18: "payout differs per country turned on, remember that. M-Pesa
 * does not work in many nations, so for the countries where it does work; a number they set").
 *
 * One way per country, said here and nowhere else:
 *
 *   - `mpesa` — M-Pesa through Safaricom's Daraja API, to a number the payee set and confirmed itself. Daraja is Kenya's:
 *     M-Pesa elsewhere (Tanzania, the DRC, Mozambique, Ethiopia…) is another operator with another API, and is not
 *     "M-Pesa works there" for this code until somebody builds it.
 *   - `by_hand` — every other country: staff pay outside SeeBuyGet and record the reference, as the payout run always
 *     has. Said in those words on the console, so nobody mistakes it for a rail.
 */
export const PAYOUT_WAYS = ['mpesa', 'by_hand'] as const;
export type PayoutWay = (typeof PAYOUT_WAYS)[number];

const BY_COUNTRY: Readonly<Record<string, PayoutWay>> = { KE: 'mpesa' };

/**
 * 2026-12-16 (G-4) — THE LEAST AND THE MOST ONE PAYMENT OF A WAY CARRIES, in its own money: the bounds a company's own figures for a
 * shop's take-out are set within, and its starting figures. M-Pesa B2C (Daraja): at least KES 10 and at most KES 150,000 a payment —
 * Safaricom's published B2C transaction limits, not kept anywhere else in this repository. A way paid by hand has none of its own.
 */
export const WAY_LIMITS: Readonly<Partial<Record<PayoutWay, { least: number; most: number }>>> = { mpesa: { least: 10, most: 150_000 } };

/** The way payees in this country are paid. */
export function payoutWayOf(country?: string): PayoutWay {
  return BY_COUNTRY[(country ?? '').toUpperCase()] ?? 'by_hand';
}

/**
 * WHERE A PAYOUT GOES, as the payee set it. `numberId` changes every time the number does: a payout raised to one
 * number is never sent to another. The number itself never leaves the payee's record — a payout keeps the mask.
 */
export class PayoutDestination {
  @ApiProperty() numberId: string;
  /** `254712***678`: enough to recognise your own. */
  @ApiProperty() masked: string;
}

/** Why a payee cannot be paid this way right now: no number yet, or one changed less than a day ago. */
export interface PayoutDestinationRefusal {
  reason: string;
  /** The same reason as a phrase, said in the reader's language where the reason is our own English (never returned by a controller). */
  reasonSaid?: Said;
  /** 2026-12-15 — which of these it is, for the payee's own app (never returned by a controller): none set yet, or changed and paused. */
  code?: 'no_number' | 'number_new';
  /** number_new: when the pause ends, ISO. */
  until?: string;
}

/**
 * Told by whoever keeps payees' payout numbers (registered at boot, as the payee gate is): where this payee is paid
 * in a country of this way, or why not — or nothing, for a payee whose number it does not keep (a person owed back what
 * their load to their door did not use is paid to the number they paid from, kept beside that load: 2026-10-27).
 * `full` is asked only by the rail, at the moment it sends.
 */
export interface PayoutDestinations {
  of(payeeId: string, way: PayoutWay, now: number): PayoutDestination | PayoutDestinationRefusal | undefined;
  full(payeeId: string, numberId: string): string | undefined;
}

export function isRefusal(d: PayoutDestination | PayoutDestinationRefusal): d is PayoutDestinationRefusal {
  return 'reason' in d;
}
