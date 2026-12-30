import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { CODE_WAYS, type CodeWay } from '../../foundation/sms/code-routes.types';
import { READER_LANGS } from './notice-words/say';

/**
 * 2026-12-30 — A DRIVER INVITED BY THEIR OWN FLEET (the owner: "A driver invited from within a fleet should get a thorough instruction with
 * the invitation. We must keep the onboarding friction low for them since they might be less literate").
 *
 * A driver a fleet added heard nothing: they had to find the app by themselves, tap "Forgot your PIN?" for a PIN they never had, and type
 * their number. Now their office shows a square code or sends a link, once, for that one driver. It opens the Driver app in their language and
 * leads them, one thing on a screen: a code to the number the office registered, five digits of their own, the app on their phone.
 *
 * WHAT A LINK IS NOT. It holds no phone number and no name, and it signs nobody in: the code goes to the driver's own phone. Whoever opens a
 * link meant for somebody else reads a first name and the last three digits of a number, and stands before a code they do not have.
 */
export interface DriverInvite {
  driverDid: string;
  /** The fleet that asked: one that left the driver since takes its invitation along. */
  fleetDid: string;
  code: string;
  /** The language the office chose for them; without one the driver chooses first. */
  lang?: string;
  createdAt: string;
  expiresAt: string;
  openedAt?: string;
  /** They signed in: the link did its work, and opens nothing any more. */
  usedAt?: string;
}

/** What the office is handed: the code its link and its square code are made of, and the end of the number the code goes to. */
export class DriverInviteView {
  /** In two halves, as every code of a link is said: ABCDE-FGHJK. */
  code: string;
  @ApiPropertyOptional({ enum: READER_LANGS }) lang?: string;
  until: string;
  phoneEnding: string;
  /** Whether they signed in before: then this is how they choose new digits on another phone. */
  again: boolean;
  @ApiPropertyOptional() openedAt?: string;
}

export const DRIVER_INVITATION_STATES = ['open', 'used', 'ended'] as const;
export type DriverInvitationState = (typeof DRIVER_INVITATION_STATES)[number];

/** What whoever opens the link reads, signed in or not. */
export class DriverInvitationView {
  @ApiProperty({ enum: DRIVER_INVITATION_STATES }) state: DriverInvitationState;
  /** What their fleet calls them. */
  name: string;
  fleet: string;
  phoneEnding: string;
  /** They signed in before: the link is then how they choose new digits, on a new phone or after losing them. */
  again: boolean;
  @ApiPropertyOptional({ enum: READER_LANGS }) lang?: string;
  until: string;
}

/** The code was right: whoever reads the phone's messages is told its number, which every door after this one asks for. */
export class DriverInvitationPhone {
  phone: string;
  /** They have five digits with SeeBuyGet already, from another app of ours. */
  hasPin: boolean;
  /** …and the office sent this because they lost them, or their phone. */
  again: boolean;
}

/**
 * HOW FAR A NEW DRIVER IS, for their own office, until their first shift: `none` not invited, `sent`, `opened`, `ended` (its days are up),
 * `signed_in`. A driver who drove is past all of it, and nothing is said — unless an invitation they were sent since is still open.
 */
export const DRIVER_STARTS = ['none', 'sent', 'opened', 'ended', 'signed_in'] as const;
export type DriverStartState = (typeof DRIVER_STARTS)[number];
export interface DriverStart {
  state: DriverStartState;
  /** When they opened it, or signed in. */
  at?: string;
  /** Until when an invitation is good. */
  until?: string;
}

export class InviteDriverDto {
  /** The language they read, where the office knows it. */
  @ApiPropertyOptional({ enum: READER_LANGS }) @IsOptional() @IsIn(READER_LANGS) lang?: string;
}

export class DriverInvitationCodeDto {
  @ApiPropertyOptional({ enum: CODE_WAYS }) @IsOptional() @IsIn(CODE_WAYS) via?: CodeWay;
}

export class DriverInvitationConfirmDto {
  @IsString() @MaxLength(12) otp!: string;
}
