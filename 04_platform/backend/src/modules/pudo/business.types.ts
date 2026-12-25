import { BusinessSystemCounts } from './business-hook.types';
import { AddressPartsDto } from './address-parts.dto';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { BUSINESS_ACTIVITIES, VERIFICATION_STATES, type BusinessActivity, type VerificationState } from '../../foundation/entity/entity.types';

/**
 * B1 — A CUSTOMER'S BUSINESS AND THE PEOPLE IN IT.
 *
 * The user, 2026-10-04: a separate business app for shippers and expeditors, the expeditor acting as the shipper's
 * agent, and "we don't handle their payments at all". So a business here is an address book, papers, people and the
 * work they hand us. Never an account with money in it.
 *
 * WHAT EACH PERSON MAY DO is a role inside the business, kept here and checked live on every request:
 *  - `owner`   everything, including who else is in it and what the business says about itself
 *  - `booker`  the work: imports, loads, papers, places
 *  - `finance` the same reach as a booker today. Named apart because their payment network will connect here
 *              (B5) and the person who answers for money is not always the person who books.
 *  - `viewer`  reads, changes nothing
 */
export const BUSINESS_MEMBER_ROLES = ['owner', 'booker', 'finance', 'viewer'] as const;
export type BusinessMemberRole = (typeof BUSINESS_MEMBER_ROLES)[number];

/**
 * One person's place in one business, as stored.
 *
 * KEYED TO A PHONE, NOT TO AN ACCOUNT, until they accept. An owner adds somebody by the number they know them by;
 * nothing is learned about whether that number has an account (see lesson: a shared code names, never admits), and
 * nothing opens until the person signs in with their OWN phone and PIN and says yes. A number addresses; only the
 * person's own sign-in answers.
 */
export interface BusinessMember {
  memberId: string;
  entityId: string;
  phoneHash: string;
  /** The last three digits, so an owner can tell two invitations apart. Never the number. */
  phoneEnds: string;
  /** Set when they accept. */
  personDid?: string;
  /**
   * WHO AN OPEN INVITATION IS FOR, from the moment an account is certain on that number (addressed-to.ts). An owner
   * invites the person they know by a number; if that person's account moves to another number before they answer,
   * the invitation goes with them — and whoever signs up with the old number later is not shown a way into the business.
   * Never shown to the owner: nothing is learned about whether a number has an account.
   */
  forPersonDid?: string;
  /** How they appear and what every act of theirs is recorded under. Given by whoever added them. */
  name: string;
  role: BusinessMemberRole;
  invitedBy: string;
  invitedAt: string;
  joinedAt?: string;
  declinedAt?: string;
  /** Removed members are KEPT: "who booked this in March" has to stay answerable after they leave. */
  removedAt?: string;
  removedBy?: string;
}

/**
 * Which of a business's people posted a load. Kept by the business, NEVER ON THE LOAD: a load is read by every carrier
 * on the board, and which person in an office posted it is that office's own affair.
 */
export interface LoadPoster {
  freightId: string;
  entityId: string;
  personDid: string;
  at: string;
}

/** Somebody in a business who is sent a load's receipt, and as what: the one who posted it, or an owner in their place. */
export interface ReceiptPerson {
  address: string;
  name: string;
  personDid: string;
  as: 'poster' | 'owner';
  business: string;
}

/** 2026-12-25 — a lesson of the Business app one of its people passed in this business: “Trained”, as a shop’s and a hub’s people sheet says it. */
export class BusinessMemberTrained {
  @ApiProperty() moduleId: string;
  @ApiProperty() title: string;
}

export class BusinessMemberView {
  @ApiProperty() memberId: string;
  @ApiProperty() name: string;
  @ApiProperty({ enum: BUSINESS_MEMBER_ROLES }) role: BusinessMemberRole;
  /** `invited` until they sign in and accept. */
  @ApiProperty({ enum: ['invited', 'joined'] }) state: 'invited' | 'joined';
  @ApiProperty() phoneEnds: string;
  @ApiProperty() invitedBy: string;
  @ApiProperty() invitedAt: string;
  @ApiPropertyOptional() joinedAt?: string;
  /** True on the reader's own row. */
  @ApiProperty() you: boolean;
  /** The lessons they passed as one of this business's people, titled in the reader's language. Read by an owner only; absent where none. */
  @ApiPropertyOptional({ type: () => [BusinessMemberTrained] }) trained?: BusinessMemberTrained[];
}

/** Where the check by SeeBuyGet stands, as the business reads it. Staff names stay on the staff side. */
export class BusinessCheckView {
  @ApiProperty({ enum: VERIFICATION_STATES }) state: VerificationState;
  @ApiPropertyOptional() askedAt?: string;
  @ApiPropertyOptional() verifiedAt?: string;
  @ApiPropertyOptional() refusedAt?: string;
  /** Why it was refused, in staff's words. Shown so the business can put it right. */
  @ApiPropertyOptional() reason?: string;
  /**
   * WHAT IS STILL MISSING BEFORE IT CAN BE ASKED FOR, in keys a screen turns into sentences. Derived on every read.
   * `certificate_of_incorporation` · `representative_id`.
   */
  @ApiProperty({ type: [String] }) missing: string[];
}

/** The business's GS1 company prefix and the extension digit it sets aside for labels printed here. */
export class BusinessGs1View {
  @ApiProperty() companyPrefix: string;
  @ApiProperty() extensionDigit: number;
  /** How many codes are left under that prefix and digit. */
  @ApiProperty() left: number;
  @ApiProperty() setAt: string;
  /** Who of the business set it. Absent where SeeBuyGet staff gave it on a dispute (2026-12-08): `setByStaff` says so. */
  @ApiPropertyOptional() setBy?: string;
  @ApiPropertyOptional() setByStaff?: boolean;
}

export class BusinessView {
  @ApiProperty() entityId: string;
  @ApiProperty() name: string;
  @ApiProperty() country: string;
  /** 2026-12-25 — the money of its country, where that is known: what a lesson's examples are written in. Absent, never a stand-in. */
  @ApiPropertyOptional() currency?: string;
  @ApiProperty({ enum: BUSINESS_ACTIVITIES, isArray: true }) activities: BusinessActivity[];
  /** 2026-11-19 — the arrival countries it is named to clear customs in for parcels abroad, where any (step 4). */
  @ApiPropertyOptional({ type: [String] }) clearsIn?: string[];
  /**
   * 2026-12-11 — where it has been appointed as clearing agent, whatever it said it does: its app then shows Imports or Exports,
   * so an agent appointed without the activity can read the papers and act (the clearing-agent plan, part 0).
   */
  // 2026-12-12 — 'freight': a road load across a border (part 7); it opens the Clearing desk alone, the sender's load staying the sender's.
  @ApiPropertyOptional({ enum: ['imports', 'exports', 'freight'], isArray: true }) appointedOn?: Array<'imports' | 'exports' | 'freight'>;
  @ApiProperty() registrationNo: string;
  @ApiPropertyOptional() taxNo?: string;
  /** The sender's address on its consignment notes. */
  @ApiPropertyOptional() address?: string;
  /** The same in its country's parts, where it was given that way — for the form that changes it (2026-11-01). */
  @ApiPropertyOptional({ type: () => AddressPartsDto }) addressParts?: AddressPartsDto;
  @ApiProperty({ type: BusinessCheckView }) check: BusinessCheckView;
  /** Its public address — only once checked. */
  @ApiPropertyOptional() handle?: string;
  @ApiProperty() createdAt: string;
  /** The reader's own place in it. */
  @ApiProperty({ type: BusinessMemberView }) you: BusinessMemberView;
  /** Its GS1 company prefix, when it gave one: its packages then carry SSCCs beside our code. */
  @ApiPropertyOptional({ type: BusinessGs1View }) gs1?: BusinessGs1View;
  /** 2026-11-09 — its Global Location Number, from GS1, when it gave one. */
  @ApiPropertyOptional() gln?: string;
}

/** One line of "your businesses": the ones you are in, and the ones you are invited to. */
export class BusinessMembershipView {
  @ApiProperty() memberId: string;
  @ApiProperty() entityId: string;
  @ApiProperty() name: string;
  @ApiProperty() country: string;
  @ApiProperty({ enum: BUSINESS_MEMBER_ROLES }) role: BusinessMemberRole;
  @ApiProperty({ enum: ['invited', 'joined'] }) state: 'invited' | 'joined';
  @ApiProperty() invitedBy: string;
  @ApiProperty({ enum: VERIFICATION_STATES }) checked: VerificationState;
}

export class BusinessMembershipList {
  @ApiProperty({ type: [BusinessMembershipView] }) items: BusinessMembershipView[];
}

/** Declared above its user: the swagger plugin evaluates a class reference when the referring class is defined. */
export class BusinessToken {
  @ApiProperty() access_token: string;
  @ApiProperty() token_type: 'Bearer';
  @ApiProperty() expires_in: number;
}

/** A session for one business: the token, and the business as its member reads it. */
export class BusinessSession {
  @ApiProperty({ type: BusinessToken }) token: BusinessToken;
  @ApiProperty({ type: BusinessView }) business: BusinessView;
}

/** A business as STAFF read it: everything the check needs, names included. */
export class BusinessStaffRow {
  @ApiProperty() entityId: string;
  @ApiProperty() name: string;
  @ApiProperty() country: string;
  @ApiProperty({ enum: BUSINESS_ACTIVITIES, isArray: true }) activities: BusinessActivity[];
  @ApiProperty() registrationNo: string;
  @ApiPropertyOptional() taxNo?: string;
  @ApiPropertyOptional() address?: string;
  @ApiProperty() createdAt: string;
  @ApiProperty() createdBy: string;
  @ApiProperty({ enum: VERIFICATION_STATES }) state: VerificationState;
  @ApiPropertyOptional() askedAt?: string;
  @ApiPropertyOptional() askedBy?: string;
  @ApiPropertyOptional() firstBy?: string;
  @ApiPropertyOptional() firstAt?: string;
  @ApiPropertyOptional() verifiedBy?: string;
  @ApiPropertyOptional() verifiedAt?: string;
  @ApiPropertyOptional() refusedBy?: string;
  @ApiPropertyOptional() refusedAt?: string;
  @ApiPropertyOptional() reason?: string;
  @ApiProperty() members: number;
  @ApiProperty({ type: [String] }) missing: string[];
  @ApiPropertyOptional() handle?: string;
  /** Round 10 — how the messages to its own system stand, counted. Staff read it; they send nothing in its name. */
  @ApiPropertyOptional({ type: BusinessSystemCounts }) system?: BusinessSystemCounts;
}

export class BusinessStaffList {
  @ApiProperty({ type: [BusinessStaffRow] }) items: BusinessStaffRow[];
}
