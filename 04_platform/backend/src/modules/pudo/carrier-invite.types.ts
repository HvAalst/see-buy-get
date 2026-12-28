import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * 2026-12-28 — A LINK THAT ASKS FOR A CONTRACT OF CARRIAGE (the owner: "is it possible in a way that a business can invite other
 * businesses so that they are linked to his business once they sign up from his link"; then "build the invitation link both
 * directions").
 *
 * A contract was only ever started by the FLEET: it recorded one and sent its customer a code. A business whose carrier was not on
 * SeeBuyGet yet had nothing to send. Now it has: a link made for one carrier, which that carrier opens, signs its fleet up from (or
 * signs in), and which leaves its contract form filled in for the business that asked. The other way round the fleet's code travels
 * in the same kind of link, so nobody types it.
 *
 * WHAT A LINK IS NOT. It admits nobody: our staff check a fleet that signed up with it like any other, the fleet records the contract
 * itself, and an owner of the business still accepts it. It pays nobody for inviting. It holds the name of a company, never a price.
 */
export interface CarrierInvite {
  inviteId: string;
  /** Kept as it is, unlike a contract's code: the business shares the same link again, and all it opens is a question. */
  code: string;
  entityId: string;
  /** The carrier it was made for, as the business calls it. */
  carrierName: string;
  createdAt: string;
  createdBy: string;
  expiresAt: string;
  /** The fleet that used it, once one did: nobody else can from then on. */
  fleetDid?: string;
  usedAt?: string;
}

/**
 * Where an invitation stands, said so that it is clear who must act:
 *  - `sent`     nobody used it yet: the carrier's turn;
 *  - `papers`   the carrier signed up and still has to send its papers;
 *  - `checking` our staff check it;
 *  - `ready`    it may work: it records the contract next;
 *  - `ended`    its days are up and nobody used it.
 * An invitation whose contract was recorded is gone: the contract says the rest.
 */
export const CARRIER_INVITE_STATES = ['sent', 'papers', 'checking', 'ready', 'ended'] as const;
export type CarrierInviteState = (typeof CARRIER_INVITE_STATES)[number];

/** One of a business's own invitations, as its people read it. */
export class CarrierInviteView {
  inviteId: string;
  carrierName: string;
  /** In two halves, to be read out over a telephone: ABCDE-FGHJK. */
  code: string;
  @ApiProperty({ enum: CARRIER_INVITE_STATES }) state: CarrierInviteState;
  createdAt: string;
  createdBy: string;
  expiresAt: string;
  /** The fleet that used it, by its own name: it may differ from what the business called it. */
  @ApiPropertyOptional() fleetName?: string;
  @ApiPropertyOptional() usedAt?: string;
}

export class CarrierInviteList {
  @ApiProperty({ type: [CarrierInviteView] }) items: CarrierInviteView[];
  /** Our staff checked this business: it may invite. */
  mayInvite: boolean;
}

/** A business that asked this fleet for a contract with its link, and has none from it yet. */
export class CarrierInviteAsk {
  inviteId: string;
  entityId: string;
  name: string;
  @ApiPropertyOptional() country?: string;
  /** Its public page, where who it is stands: @handle. */
  @ApiPropertyOptional() handle?: string;
  askedAt: string;
}

export class CarrierInviteAskList {
  @ApiProperty({ type: [CarrierInviteAsk] }) items: CarrierInviteAsk[];
}

export const INVITATION_KINDS = ['carrier', 'contract'] as const;
export type InvitationKind = (typeof INVITATION_KINDS)[number];
export const INVITATION_STATES = ['open', 'used', 'ended'] as const;
export type InvitationState = (typeof INVITATION_STATES)[number];

/**
 * WHAT WHOEVER OPENS A LINK READS, signed in or not: who asks, whom, and until when. `carrier`: a business asks a carrier for a
 * contract. `contract`: a fleet offers the contract it recorded. Never who made the link, never a price.
 */
export class InvitationView {
  @ApiProperty({ enum: INVITATION_KINDS }) kind: InvitationKind;
  @ApiProperty({ enum: INVITATION_STATES }) state: InvitationState;
  /** The company that asks. Our staff checked it: neither side can send a link before that. */
  from: string;
  @ApiPropertyOptional() fromCountry?: string;
  /** The company it was made for, as the one that asks calls it. */
  to: string;
  until: string;
  /** A contract's own number and days, where its fleet gave them. */
  @ApiPropertyOptional() reference?: string;
  @ApiPropertyOptional() startsOn?: string;
  @ApiPropertyOptional() endsOn?: string;
}

export class CreateCarrierInviteDto {
  /** The carrier it is made for: a company's name, and nothing else about it. */
  @IsString() @MaxLength(120) carrierName!: string;
}

export class UseCarrierInviteDto {
  @IsOptional() @IsString() @MaxLength(40) code?: string;
}
