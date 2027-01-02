import { ApiPropertyOptional } from '@nestjs/swagger';
import { PAYOUT_WAYS, PayoutDestination, type PayoutWay } from './payout-ways';

/**
 * Paying providers — the other end of the money model, and the half that never existed.
 *
 * The books accrue what a sister owes a fleet, a courier or a hub, and until now nothing ever drew it
 * down: the payable grew forever. For an independent courier whose cash-flow horizon is measured in hours
 * that is not an accounting detail, it is whether the work was worth taking.
 *
 * TWO RULES SHAPE EVERYTHING HERE.
 *
 * MONEY LEAVES ONLY ON AN OBSERVED EXTERNAL EVENT. The mirror of the rule that money is only CREATED by
 * one. We do not get to decide that a payment happened; a rail does, with a reference we can point at
 * afterwards. So the books move on `settled` and on nothing else — requesting and submitting are promises,
 * and a promise is not a payment. A failure leaves the payable exactly where it was, which is correct: the
 * money is still owed.
 *
 * A PAYOUT HAS A LIFECYCLE. requested → submitted → settled, with failed as an ending from either and
 * reversed for the settled payment that bounces afterwards. Every step is stamped, because "when did we
 * pay you" is the first question anybody asks and an updated-at field cannot answer it.
 *
 * 2026-12-16 — CANCELLED is the ending of a payout stopped while it was only raised, before any rail had it: a shop's take-out the
 * shop cancelled, one staff put back or refused, one passed by on three runs. Nothing was sent, so nothing failed — the common
 * practice of payment providers, where a payout stopped before it is sent is "canceled" and only one the bank or rail could not
 * deliver is "failed". A cancelled payout is never counted as a failure, and is never a payment made or on its way.
 */
export type PayoutStatus = 'requested' | 'submitted' | 'settled' | 'failed' | 'reversed' | 'cancelled';

/** 2026-12-16 — who stopped a payout before it was sent: the shop (its own take-out), SeeBuyGet staff, or three morning runs. */
export const PAYOUT_CANCELLED_BY = ['shop', 'staff', 'runs'] as const;
export type PayoutCancelledBy = (typeof PAYOUT_CANCELLED_BY)[number];

/** The statuses that mean money may still be on its way — one of these open bars a second payout. */
export const IN_FLIGHT: PayoutStatus[] = ['requested', 'submitted'];

/** One of us, by name and by what their sign-in answers to. */
export class PayoutSigner {
  name: string;
  key?: string;
}

export class Payout {
  payoutId: string;
  /** The sister that owes it. Its books are where the drawdown posts. */
  entityId: string;
  /** WHO IS PAID — the party the network contracts with: a fleet, a courier, a hub. Never a person who
   *  merely did the work; see DriverService.payeeOf. */
  payeeDid: string;
  amount: number;
  currency: string;
  status: PayoutStatus;
  /** How it is paid: the way of the paying sister's country (payout-ways.ts). Absent on payouts raised before there were ways. */
  @ApiPropertyOptional({ enum: PAYOUT_WAYS })
  way?: PayoutWay;
  /**
   * WHAT IS PAID: a provider's earnings (`payable.provider`), or what a person is owed back from a load to their door they
   * paid for first (`payable.person`, 2026-10-27), or what a shop asked to take out of its balance (`payable.agent`, 2026-12-15 —
   * a refused or failed one goes back into its balance). Absent on payouts raised before there were two: a provider's.
   */
  @ApiPropertyOptional({ enum: ['payable.provider', 'payable.person', 'payable.agent'] })
  owed?: 'payable.provider' | 'payable.person' | 'payable.agent';
  /** Where it goes, where the way needs a number of the payee's: the masked number it was raised to, and which one. */
  @ApiPropertyOptional({ type: PayoutDestination })
  destination?: PayoutDestination;
  /**
   * The settlement day this covers, `YYYY-MM-DD`.
   *
   * The idempotency key, with the payee: a run that fires twice — a retry, two operators, a cron that
   * overlaps itself — must not pay the same day's work twice. Same-day settlement is a promise about
   * WHEN, so the day is the natural unit rather than a batch id nobody can reason about.
   */
  day: string;
  requestedAt: string;
  /** Who raised it, and who approved it to the rail: never the same person (the user, 2026-10-18). */
  requestedBy?: { name: string; key?: string };
  approvedBy?: { name: string; key?: string };
  /**
   * 2026-12-09 — a closed fleet's final settlement, by hand (ClosedFleetSettlementService): the settlement it pays. Raised under the
   * member of staff who proposed it and handed to the rail by the one who approved it; never raised by the morning run.
   */
  finalSettlementId?: string;
  submittedAt?: string;
  settledAt?: string;
  failedAt?: string;
  reversedAt?: string;
  /** 2026-12-16 — stopped before it was sent: when, by whom (said in the console's words), and the reason kept for the record. */
  cancelledAt?: string;
  @ApiPropertyOptional({ enum: PAYOUT_CANCELLED_BY })
  cancelledBy?: PayoutCancelledBy;
  cancelReason?: string;
  /** The rail's own reference. The thing you quote when somebody says they were not paid. */
  providerRef?: string;
  /** 2027-01-02 — the number of the money that came back: its own line on the statement, never the one it was paid with. */
  returnRef?: string;
  /**
   * 2027-01-02 — WHICH OF US SAID WHAT BECAME OF IT, where one of us did (payout-answer.service.ts): whoever looked, and the second person where
   * there was one. Nothing where the rail said it.
   */
  saidBy?: PayoutSigner[];
  /** Our id for the request to a live rail (M-Pesa's OriginatorConversationID): present once it was sent through one. */
  railRef?: string;
  /**
   * What the rail left unsaid: no answer we could read, a queue that timed out, a result we could not take at its word.
   * Said under the payout until it settles or fails.
   */
  railNote?: string;
  failureReason?: string;
  /** The journal entry that moved the money. Present ONLY once settled — before that nothing has moved. */
  entryId?: string;
  /** …and the entry that moved it back, if it bounced. */
  reversalEntryId?: string;
}

/**
 * 2026-12-15 — WHY A RUN PASSED A PAYEE BY, as a code the payee's app says in its own words:
 *   below_minimum — less than the way can send (M-Pesa: one shilling); it waits until it adds up;
 *   not_paid_out  — the payee may not be paid out now (the payee gate: its country, a closed account);
 *   no_number     — no payout number of its own yet;
 *   number_new    — its payout number was changed, and nothing is paid to it until the pause ends (`until`);
 *   cash_short    — the company did not hold enough to cover it this run;
 *   other         — another source's refusal of where it goes.
 */
export const PASSED_BY_REASONS = ['below_minimum', 'not_paid_out', 'no_number', 'number_new', 'cash_short', 'other'] as const;
export type PassedByReason = (typeof PASSED_BY_REASONS)[number];

/**
 * 2026-12-15 — HOW THE LATEST RUN WENT FOR ONE PAYEE: a payment raised, or passed by with why — and when. One per payee of a company,
 * each run's replacing the last; no history (the payouts are the history of what was paid). A run that found a payment already
 * made today or still on its way leaves it as it was: the run that raised that payment said how it went.
 */
export interface PayeeRunOutcome {
  entityId: string;
  payeeDid: string;
  /** When the run was raised. */
  at: string;
  /** The run's settlement day, YYYY-MM-DD. */
  day: string;
  outcome: 'raised' | 'passed';
  /** Passed by only: why. */
  reason?: PassedByReason;
  /** number_new only: when payments to the changed number start, ISO. */
  until?: string;
  /** The way of the company's country, so whether the payee's number is ready now can be asked of the same way. */
  way?: PayoutWay;
}

/**
 * 2026-12-15 (E2) — WHAT BECAME OF A SHOP'S TAKE-OUT, told to whoever registered to hear it (ShopTakeOutService), once its books
 * have moved: `back` — refused by staff, failed or bounced, and put back into the shop's balance by `entryId`; `paid` — the rail
 * says it landed; `paidAfterBack` — it landed after it had been put back, so it was taken out of the balance again by `entryId`.
 */
export type TakeOutTurn =
  | { payout: Payout; turn: 'back' | 'paid' | 'paidAfterBack'; entryId?: string }
  /**
   * 2026-12-16 (G-3) — `passed`: the morning run passed a shop's take-out by, nothing raised (cash short, its number paused…): why,
   * the run's day and when it was raised. The take-out side counts the runs, and puts it back after three.
   */
  | { turn: 'passed'; entityId: string; payeeDid: string; reason: PassedByReason; day: string; at: string; until?: string };
export type TakeOutWatch = (told: TakeOutTurn) => void;

/** What a rail is asked to do. Deliberately tiny: everything else is our side of the boundary. */
export interface PayoutInstruction {
  payoutId: string;
  payeeDid: string;
  amount: number;
  currency: string;
  /** The payee's own number, whole, where the way pays to one — read at the moment it is sent, never kept on the payout. */
  msisdn?: string;
}

/**
 * What a rail says when it is handed a payout. Three answers, and only one is a refusal:
 *   taken      — it took the request; nothing has moved yet, its result settles or fails the payout;
 *   refused    — it turned the request down; nothing left, the payout fails;
 *   unknown    — no answer that can be read; it may have gone, so it stays in flight until the rail says.
 */
export type RailOutcome =
  | { taken: true; providerRef?: string; railRef?: string }
  | { taken: false; refused: string }
  | { taken: 'unknown'; railRef?: string; why: string };

/**
 * A payment rail.
 *
 * The seam every external dependency in this system sits behind — geocoding, routing, and now money out.
 * A real one is a mobile-money B2C call whose result arrives later on a callback; the sandbox one answers
 * immediately. Either way the ANSWER comes back through the same confirmation path, so nothing downstream
 * can tell the difference and nothing learns to trust a synchronous reply.
 */
export interface PayoutRail {
  /** Hand it over. Never a settlement: at most the rail's word that it took the request. A live rail answers later. */
  submit(instruction: PayoutInstruction): RailOutcome | Promise<RailOutcome>;
}

export const PAYOUT_RAIL = 'PAYOUT_RAIL';
