import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsNumber, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { PASSED_BY_REASONS, type PassedByReason } from '../../foundation/payouts/payout.types';

/**
 * 2026-12-15 (E2) — A SHOP TAKES MONEY OUT OF ITS BALANCE (the owner: "on E2 your recommendation"): what stands above zero, never the
 * credit, to the payout number its country's way of paying supports, at most once a day — where its country's company switched it on.
 *
 * Settled by common practice:
 *  - a wallet withdrawal leaves the spendable balance the moment it is asked (a hold), so it can never be spent twice, and a failed
 *    or refused one is put back at once (mobile-money and marketplace wallets alike);
 *  - one withdrawal open at a time, and at most one a day on the shop's own clock (one that came back does not count: a daily
 *    withdrawal limit counts withdrawals made, not ones that failed);
 *  - turning a money-out feature ON is maker-checker — proposed by one administrator, approved by a different one — and turning it
 *    OFF takes one, at once (narrowing a risk never waits for a second person: as a country's presence is widened by two and
 *    narrowed by one, and a live payout key is switched on by a second member of staff);
 *  - an account held over its identity, or stopped by staff, withdraws nothing until that is settled (a frozen account).
 *
 * 2026-12-16 (G-2…G-4), settled by common practice too:
 *  - a withdrawal may be cancelled by its owner until it is sent, and the money is back in the balance at once (a pending wallet
 *    withdrawal is cancellable until it is processed); once handed to the rail it is the rail's answer that settles it;
 *  - a withdrawal the payment run cannot raise is tried on the next runs and, passed by on three, returned to the balance and the
 *    owner told (as a debit that cannot be collected is presented at most three times — the first try and two re-presentments —
 *    and then returned); staff may return it sooner, with a reason, by one person (it narrows what leaves, as switching off does);
 *  - each withdrawal is between a least and a most of the company's own, set within the rail's own per-payment limits, and changed
 *    by the same two people as switching it on (a wallet's withdrawal limits are a controlled setting, changed maker-checker).
 */

/** Who did it: the name kept for the record, the account that tells two people apart, and whether it was SeeBuyGet staff. */
export interface TakeOutHand {
  name: string;
  key?: string;
  byStaff?: boolean;
}

/** One company's setting: whether its shops may take out what they earned, and how it came to be. */
export interface ShopTakeOutSettingRecord {
  entityId: string;
  on: boolean;
  /** Switched on: proposed by one, approved by another, and when. */
  onProposedBy?: TakeOutHand;
  onApprovedBy?: TakeOutHand;
  onAt?: string;
  /** Waiting for a second person to approve switching it on. */
  proposal?: { by: TakeOutHand; at: string };
  history: Array<{ at: string; act: TakeOutAct; by: TakeOutHand; least?: number; most?: number }>;
  /** 2026-12-16 (G-4) — the least and the most per take-out in force, where changed from the way's own (WAY_LIMITS). */
  limits?: { least: number; most: number; at: string; proposedBy: TakeOutHand; approvedBy: TakeOutHand };
  /** …and a change of them waiting for a second person. */
  limitsProposal?: { least: number; most: number; by: TakeOutHand; at: string };
}

export const TAKE_OUT_ACTS = ['proposed', 'approved', 'declined', 'off', 'limits_proposed', 'limits_approved', 'limits_declined'] as const;
export type TakeOutAct = (typeof TAKE_OUT_ACTS)[number];

export class ShopTakeOutHistoryLine {
  @ApiProperty() at: string;
  @ApiProperty({ enum: TAKE_OUT_ACTS }) act: TakeOutAct;
  /** limits_proposed, limits_approved: the least and the most proposed. */
  @ApiPropertyOptional() least?: number;
  @ApiPropertyOptional() most?: number;
  /** The name, or nothing where SeeBuyGet staff did it and a company reads it (`byStaff`). */
  @ApiPropertyOptional() by?: string;
  @ApiPropertyOptional() byStaff?: boolean;
}

/** The console's view of one company's setting. */
export class ShopTakeOutSettingView {
  @ApiProperty() entityId: string;
  @ApiProperty() country: string;
  @ApiProperty() on: boolean;
  /** How the company's country pays: only a way that pays to a number of the shop's own lets shops take money out. */
  @ApiProperty({ enum: ['mpesa', 'by_hand'] }) way: 'mpesa' | 'by_hand';
  /** Whether it may be switched on here at all: a way that pays to a shop's own number. */
  @ApiProperty() canSwitchOn: boolean;
  @ApiPropertyOptional() onSince?: string;
  /** Switching it on, waiting for a second person: who proposed it, and whether that was the reader (who cannot approve it). */
  @ApiPropertyOptional() waitingSince?: string;
  @ApiPropertyOptional() waitingBy?: string;
  @ApiPropertyOptional() waitingByStaff?: boolean;
  @ApiPropertyOptional() waitingMine?: boolean;
  @ApiProperty({ type: [ShopTakeOutHistoryLine] }) history: ShopTakeOutHistoryLine[];
  /** 2026-12-16 (G-4) — the least and the most per take-out now, in the company's money; and the way's own bounds they are set within. */
  @ApiPropertyOptional() least?: number;
  @ApiPropertyOptional() most?: number;
  @ApiPropertyOptional() wayLeast?: number;
  @ApiPropertyOptional() wayMost?: number;
  @ApiProperty() currency: string;
  /** A change of them waiting for a second person: the figures, since when, by whom, and whether that was the reader. */
  @ApiPropertyOptional() limitsWaitingLeast?: number;
  @ApiPropertyOptional() limitsWaitingMost?: number;
  @ApiPropertyOptional() limitsWaitingSince?: string;
  @ApiPropertyOptional() limitsWaitingBy?: string;
  @ApiPropertyOptional() limitsWaitingByStaff?: boolean;
  @ApiPropertyOptional() limitsWaitingMine?: boolean;
}

export class ShopTakeOutLimitsDto {
  /** The least one take-out may be, in the company's money: within the way's own (M-Pesa: 10 to 150,000 shillings). */
  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000)
  least: number;
  /** The most one take-out may be. */
  @ApiProperty()
  @IsNumber()
  @Min(0)
  @Max(1_000_000_000)
  most: number;
}

export class ShopTakeOutPutBackDto {
  /** Why it is put back: kept for the record, and shown to the shop as written, on that take-out in its app (2026-12-16). */
  @ApiProperty()
  @IsString()
  @MinLength(3)
  @MaxLength(300)
  reason: string;
}

export class ShopTakeOutSwitchDto {
  /** true: propose switching it on (a second person approves). false: switch it off, at once. */
  @ApiProperty()
  @IsBoolean()
  on: boolean;
}

export class ShopTakeOutAskDto {
  @ApiProperty({ description: 'How much to take out, in the shop’s own money: no more than stands above zero in its balance.' })
  @IsNumber()
  @Min(0.01)
  @Max(1_000_000_000)
  amount: number;
}

/** One take-out, as kept. */
export interface ShopTakeOutRecord {
  takeOutId: string;
  did: string;
  entityId: string;
  amount: number;
  currency: string;
  /** The shop's own day it was asked on, YYYY-MM-DD on its country's clock: one ask a day. */
  day: string;
  askedAt: string;
  /** The entry that took it out of the balance. */
  entryId: string;
  /** The payout number it is for, masked, as it stood when asked. */
  to?: string;
  state: 'asked' | 'paid' | 'back';
  payoutId?: string;
  paidAt?: string;
  backAt?: string;
  /**
   * Why it came back: refused by SeeBuyGet before it was sent, failed on its way, or bounced after it was paid — 2026-12-16, or
   * cancelled by the shop, passed by on three morning runs, or put back by staff (G-2, G-3).
   */
  backWhy?: TakeOutBackWhy;
  /** 2026-12-16 (G-3) — the morning runs that passed it by, each its day: back into the balance on the third. */
  passedDays?: string[];
  /** 2026-12-16 (G-3) — put back by staff: by whom (for the record, never shown to the shop), and why (shown to the shop as written). */
  putBackBy?: TakeOutHand;
  putBackWhy?: string;
}

export const TAKE_OUT_BACK_WHYS = ['refused', 'failed', 'reversed', 'cancelled', 'passed_by', 'put_back'] as const;
export type TakeOutBackWhy = (typeof TAKE_OUT_BACK_WHYS)[number];

/** 2026-12-16 (G-3) — after how many morning runs passed it by a take-out goes back into the balance by itself. */
export const TAKE_OUT_PASSED_RUNS = 3;

/** 2026-12-16 (G-3) — the latest run passed it by: why, when, and how many runs have so far. */
export class ShopTakeOutPassedBy {
  @ApiProperty({ enum: PASSED_BY_REASONS }) reason: PassedByReason;
  @ApiProperty({ description: 'When that run was raised.' }) at: string;
  @ApiPropertyOptional({ description: 'number_new only: when payments to the changed number start.' }) until?: string;
  @ApiProperty({ description: 'How many morning runs have passed it by.' }) runs: number;
  @ApiProperty({ description: 'On how many it goes back into the balance by itself.' }) backAfter: number;
}

export const TAKE_OUT_STATES = ['asked', 'on_its_way', 'paid', 'back'] as const;

/** One take-out, as the shop reads it. */
export class ShopTakeOutRow {
  @ApiProperty() takeOutId: string;
  @ApiProperty() amount: number;
  @ApiProperty() currency: string;
  @ApiProperty() askedAt: string;
  /** asked: waiting for SeeBuyGet's check (payments are prepared every morning); on_its_way: sent; paid; back: in the balance again. */
  @ApiProperty({ enum: TAKE_OUT_STATES }) state: (typeof TAKE_OUT_STATES)[number];
  @ApiPropertyOptional() to?: string;
  @ApiPropertyOptional() paidAt?: string;
  @ApiPropertyOptional() backAt?: string;
  @ApiPropertyOptional({ enum: TAKE_OUT_BACK_WHYS }) backWhy?: TakeOutBackWhy;
  /** 2026-12-16 — put back by SeeBuyGet staff (`put_back`): their reason, as they wrote it. The shop's app says it under a label in its own language. */
  @ApiPropertyOptional() putBackWhy?: string;
  /** 2026-12-16 (G-2) — the shop may still cancel it: asked or raised, not yet sent. */
  @ApiPropertyOptional() cancellable?: boolean;
  /** 2026-12-16 (G-3) — asked, and the latest morning run passed it by: why. */
  @ApiPropertyOptional({ type: ShopTakeOutPassedBy }) passedBy?: ShopTakeOutPassedBy;
}

/**
 * Whether this shop may take money out now, and if not why — each said in the shop's own words:
 *   off        — its country's company has not switched it on;
 *   no_way     — its country pays no way that reaches a shop's own number (or SeeBuyGet does not pay out there yet);
 *   no_float   — SeeBuyGet holds no money for shops in its country;
 *   held       — its account is held over its identity, or stopped by SeeBuyGet staff;
 *   no_number  — no payout number of its own yet (Settings);
 *   number_new — its payout number was changed, and nothing is paid to it before `until`;
 *   waiting    — a take-out is still on its way;
 *   asked_today — it asked today: once a day, again from `until`;
 *   nothing    — nothing stands above zero in its balance;
 *   below_least — less than the least one take-out may be stands above zero (2026-12-16, G-4);
 *   ready      — it may: up to `available`.
 */
export const TAKE_OUT_STANDINGS = ['off', 'no_way', 'no_float', 'held', 'no_number', 'number_new', 'waiting', 'asked_today', 'nothing', 'below_least', 'ready'] as const;
export type TakeOutStanding = (typeof TAKE_OUT_STANDINGS)[number];

export class ShopTakeOutView {
  @ApiProperty({ enum: TAKE_OUT_STANDINGS }) standing: TakeOutStanding;
  /** What may be taken out now: the balance above zero, never the credit. Zero where it may not. */
  @ApiProperty() available: number;
  @ApiProperty() currency: string;
  /** Whole units only, where the way of paying pays whole amounts (M-Pesa: whole shillings). */
  @ApiProperty() whole: boolean;
  /** The payout number it goes to, masked. */
  @ApiPropertyOptional() to?: string;
  /** number_new: when the pause ends; asked_today: when the shop's next day starts. ISO. */
  @ApiPropertyOptional() until?: string;
  /** The latest take-out: the one on its way, or the last one, for seven days after it ended. */
  @ApiPropertyOptional({ type: ShopTakeOutRow }) latest?: ShopTakeOutRow;
  /** 2026-12-16 (G-4) — the least and the most one take-out may be, where its company's country pays a shop's own number. */
  @ApiPropertyOptional() least?: number;
  @ApiPropertyOptional() most?: number;
}

/** 2026-12-16 (G-3) — a take-out still waiting to be paid, as staff who keep the money read it on the Money screen. */
export class ShopTakeOutWaitingRow {
  @ApiProperty() takeOutId: string;
  @ApiProperty() did: string;
  @ApiProperty() shopName: string;
  @ApiProperty() amount: number;
  @ApiProperty() currency: string;
  @ApiProperty() askedAt: string;
  @ApiPropertyOptional() to?: string;
  /** not_raised: no run has raised it yet; raised: raised, waiting for a second member of staff; sent: handed to the rail. */
  @ApiProperty({ enum: ['not_raised', 'raised', 'sent'] }) payment: 'not_raised' | 'raised' | 'sent';
  @ApiPropertyOptional({ type: ShopTakeOutPassedBy }) passedBy?: ShopTakeOutPassedBy;
}

/**
 * 2026-12-17 (y6) — HOW LONG A NIGHT'S TAKE-OUTS BROUGHT IN LINE STAY ON THE MONEY SCREEN, and wait as a staff notice row: a week, the
 * common practice of an exceptions report kept until the next weekly reconciliation. Told once; the row then only stays in sight.
 */
export const TAKE_OUT_FIX_SHOWN_DAYS = 7;

/** 2026-12-17 (y6) — the take-outs one night's look brought in line with their payouts, for one company: one row a company a night. */
export interface ShopTakeOutFixRecord {
  entityId: string;
  /** The company's country, where the row is shown and told. */
  country: string;
  /** The UTC day of the look. */
  day: string;
  /** When it last brought one in line that day. */
  at: string;
  takeOutIds: string[];
}

/**
 * 2026-12-17 (y6) — ONE NIGHT'S TAKE-OUTS BROUGHT IN LINE, as staff who keep the money read it: a take-out left saying asked while its
 * payout was paid or failed means the step after the books did not happen — a server that stopped, or a watcher that broke.
 */
export class ShopTakeOutFixRow {
  @ApiProperty() entityId: string;
  @ApiProperty() country: string;
  @ApiProperty({ description: 'The UTC day of the night’s look' }) day: string;
  @ApiProperty() at: string;
  @ApiProperty({ description: 'How many take-outs were brought in line' }) count: number;
}
