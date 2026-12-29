import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/**
 * 2026-12-29 — A MEMBER OF OUR STAFF FOR EVERY PARTNER (the owner: "For me it is important that I can assign a staff member to every
 * partner company", with "optionally add extra staff"). One contact, whose name the partner reads, and others who help. Set by an
 * administrator, for staff who work in the partner's country.
 */
export const MAX_OTHER_CONTACTS = 4;

/** As kept. A colleague who left is not taken out here: whether somebody is still on staff is asked each time it is read. */
export interface PartnerContacts {
  entityId: string;
  leadId: string;
  otherIds: string[];
  setBy: string;
  setAt: string;
  /** Whom each was told of, by when they were chosen: told once (staff-notice.sources.ts). */
  since: Record<string, string>;
}

export class PartnerContactPerson {
  @ApiProperty() staffId: string;
  @ApiProperty() name: string;
  /** Among those who can be chosen: the reader. */
  @ApiPropertyOptional() you?: boolean;
}

export class PartnerContactView {
  @ApiProperty() entityId: string;
  /** The partner's contact. Absent: nobody was chosen, or whoever was has left or no longer works in its country. */
  @ApiPropertyOptional({ type: PartnerContactPerson }) lead?: PartnerContactPerson;
  @ApiProperty({ type: [PartnerContactPerson] }) others: PartnerContactPerson[];
  @ApiPropertyOptional() setBy?: string;
  @ApiPropertyOptional() setAt?: string;
  /** The reader is one of them. */
  @ApiProperty() mine: boolean;
  /** The reader may open the Partner app as this partner sees it: the money role, or one of its contacts. */
  @ApiProperty() mayLook: boolean;
  /** Who can be chosen: staff who work in the partner's country. Sent to administrators only. */
  @ApiPropertyOptional({ type: [PartnerContactPerson] }) choices?: PartnerContactPerson[];
}

export class PartnerContactDto {
  @IsString() @MinLength(1) @MaxLength(80) leadId!: string;
  @IsOptional() @IsArray() @ArrayMaxSize(MAX_OTHER_CONTACTS) @IsString({ each: true }) @MaxLength(80, { each: true }) otherIds?: string[];
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}

/* ------------------------------------------------------------------------ looking along -- */

/** A code that opens the Partner app once, within two minutes. It says nothing about whom it is for. */
export class PartnerLookCode {
  @ApiProperty() code: string;
}

export class PartnerLookDto {
  @IsString() @MinLength(8) @MaxLength(100) code!: string;
}

/* ------------------------------------------------------------------------ where each stands -- */

/**
 * What a partner goes through, in the order most take it. `prices` and `permission` only where a carrier sells its own trips; `account`
 * only where it connects a payment account of its own; `bank` only where it stands in for us: its own account for SeeBuyGet money.
 */
export const PARTNER_STEPS = ['invited', 'joined', 'papers', 'bank', 'prices', 'permission', 'account', 'live'] as const;
export type PartnerStep = (typeof PARTNER_STEPS)[number];

export class PartnerStepView {
  @ApiProperty({ enum: PARTNER_STEPS }) step: PartnerStep;
  @ApiProperty() done: boolean;
  @ApiPropertyOptional({ description: 'When, where the record says it.' }) at?: string;
  @ApiPropertyOptional({ description: 'How many things are missing (its papers and record).' }) missing?: number;
}

export class PartnerStandingRow {
  @ApiProperty() entityId: string;
  @ApiProperty() name: string;
  @ApiProperty() country: string;
  @ApiProperty({ type: [PartnerStepView] }) steps: PartnerStepView[];
  /** The first step not done. Absent: it works. */
  @ApiPropertyOptional({ enum: PARTNER_STEPS }) next?: PartnerStep;
  /** Whose turn the next step is: the company's, or ours. */
  @ApiPropertyOptional({ enum: ['partner', 'staff'] }) turn?: 'partner' | 'staff';
  /** When something was last done on the way there. */
  @ApiProperty() lastAt: string;
  /** Whole days since. */
  @ApiProperty() days: number;
  /** Nothing was done for a week, and it does not work yet. */
  @ApiProperty() stuck: boolean;
  @ApiProperty() held: boolean;
  @ApiPropertyOptional({ type: PartnerContactPerson }) contact?: PartnerContactPerson;
  /** The reader is its contact, or helps. */
  @ApiProperty() mine: boolean;
  @ApiProperty() mayLook: boolean;
}

export class PartnerStandings {
  @ApiProperty({ type: [PartnerStandingRow] }) items: PartnerStandingRow[];
  /** After this many days with nothing done, a partner that does not work yet is said to be stuck. */
  @ApiProperty() stuckDays: number;
}
