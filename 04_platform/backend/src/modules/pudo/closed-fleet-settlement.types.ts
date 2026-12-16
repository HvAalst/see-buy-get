import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * 2026-12-09 — A CLOSED FLEET'S FINAL SETTLEMENT, BY HAND (the coordinator's gap 2; common practice: four eyes on a closed account's
 * last payment). A fleet whose account closed is not paid by the morning run (PayeeStandingRegistrar): what it is still owed stays on
 * the books. One member of staff who keeps the money proposes paying it, with why; a DIFFERENT one approves; then it is paid through
 * the payout rail of its country, with the run's own checks (PayoutService.payFinal). Recorded once: the payout's entry in the books,
 * and a step in the fleet's staff history with who proposed, who approved and why. The fleet is told, never by whom.
 */
export type FinalSettlementStatus = 'proposed' | 'approved' | 'declined';

/** Who of staff did a step: their name and their account. The account is kept for the rule of two; never sent to a reader. */
export interface StaffSigner {
  name: string;
  key?: string;
}

/** The record as kept. Read whole by nobody: staff read `FinalSettlementShown`. */
export interface FinalSettlement {
  settlementId: string;
  fleetDid: string;
  /** The sister that owes it, and pays it. */
  entityId: string;
  amount: number;
  currency: string;
  /** The proposer's why. */
  reason: string;
  status: FinalSettlementStatus;
  proposedBy: StaffSigner;
  proposedAt: string;
  approvedBy?: StaffSigner;
  approvedAt?: string;
  declinedBy?: StaffSigner;
  declinedAt?: string;
  declineReason?: string;
  /** The payout that pays it, once approved. */
  payoutId?: string;
}

/** A final settlement as staff who keep the money read it: who did what by name, `mine` for the reader's own proposal. */
export class FinalSettlementShown {
  settlementId: string;
  fleetDid: string;
  amount: number;
  currency: string;
  reason: string;
  @ApiProperty({ enum: ['proposed', 'approved', 'declined'] })
  status: FinalSettlementStatus;
  proposedBy: string;
  proposedAt: string;
  /** The reader proposed it: they cannot approve it. */
  mine: boolean;
  approvedBy?: string;
  approvedAt?: string;
  declinedBy?: string;
  declinedAt?: string;
  declineReason?: string;
  payoutId?: string;
  /** Where its payout stands, once there is one. `cancelled` (2026-12-16): stopped by staff before it was sent; proposed again. */
  @ApiPropertyOptional({ enum: ['requested', 'submitted', 'settled', 'failed', 'reversed', 'cancelled'] })
  payoutStatus?: 'requested' | 'submitted' | 'settled' | 'failed' | 'reversed' | 'cancelled';
}

/** One closed fleet with money held: what the console's line counts, and its list shows. */
export class ClosedFleetHeld {
  fleetDid: string;
  company: string;
  /** The fleet's country, two letters: staff of that country read it. */
  country: string;
  /** What its sister still owes it, in the sister's currency. */
  amount: number;
  currency: string;
  /** When its account closed; absent for a fleet closed before it was kept. */
  closedSince?: string;
  /** The latest final settlement proposed for it, if any. */
  settlement?: FinalSettlementShown;
}

export class ClosedFleetsHeld {
  @ApiProperty({ type: [ClosedFleetHeld] })
  items: ClosedFleetHeld[];
}

export class FinalSettlementProposeDto {
  /** Why it is paid now, in a few words: kept in the fleet's staff history. */
  @IsString()
  @MaxLength(500)
  reason: string;
  /** A name typed beside a shared sign-in on a laptop; a staff account of one's own is named by itself. */
  @IsOptional()
  @IsString()
  @MaxLength(80)
  by?: string;
}

export class FinalSettlementApproveDto {
  /** The settlement approved: the one read on the list, so a newer proposal is never approved by mistake. */
  @IsString()
  @MaxLength(80)
  settlementId: string;
  @IsOptional()
  @IsString()
  @MaxLength(80)
  by?: string;
}

export class FinalSettlementDeclineDto {
  @IsString()
  @MaxLength(80)
  settlementId: string;
  @IsString()
  @MaxLength(500)
  reason: string;
  @IsOptional()
  @IsString()
  @MaxLength(80)
  by?: string;
}
