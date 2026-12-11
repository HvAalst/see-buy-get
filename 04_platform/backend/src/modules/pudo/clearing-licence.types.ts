import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Length, Matches, MaxLength, MinLength } from 'class-validator';

/*
 * 2026-12-11 — A CLEARING AGENT'S LICENCE, CHECKED (the clearing-agent plan, part 3; D1, D4, the owner on 2026-12-11: "build 1
 * to 7 as recommended"). Where a country's law lets only a licensed or admitted party clear for another, the agent records its
 * licence and two members of SeeBuyGet staff check it against the authority's own list, each saying where they looked. A new
 * appointment there needs a checked licence that has not run out and is not suspended; files under way stay open when it lapses.
 * The page says exactly what was checked, against which list and when: no badge we award.
 */

/** Its state as recorded. `expired` is never stored: it is read off the last valid day. */
export const LICENCE_STATES = ['declared', 'checking', 'checked', 'not_found', 'suspended', 'expired'] as const;
export type LicenceState = (typeof LICENCE_STATES)[number];
export type StoredLicenceState = Exclude<LicenceState, 'expired'>;

export const CHECK_OUTCOMES = ['matches', 'not_found'] as const;
export type CheckOutcome = (typeof CHECK_OUTCOMES)[number];

export interface LicenceCheck {
  outcome: CheckOutcome;
  by: string;
  byKey: string;
  at: string;
  /** Where they looked: the list's address, or the letter or reference the authority gave. */
  source: string;
  note?: string;
}

export interface LicenceSuspension {
  by: string;
  byKey: string;
  at: string;
  source: string;
  reason: string;
  /** The state it was in, given back when the suspension is lifted. */
  from: Exclude<StoredLicenceState, 'suspended'>;
}

export interface ClearingLicence {
  licenceId: string;
  entityId: string;
  /** The country whose authority issued it (ISO code). One licence per agent and country; a renewal replaces it. */
  country: string;
  number: string;
  /** YYYY-MM-DD, the last day it is valid. Absent where the country's admission does not run out (an EORI number). */
  validUntil?: string;
  declaredBy: string;
  declaredAt: string;
  state: StoredLicenceState;
  /** The checks of this number and day, oldest first. A new number or day starts them again. */
  checks: LicenceCheck[];
  checkedAt?: string;
  suspended?: LicenceSuspension;
  /** Suspensions lifted, kept whole. */
  lifted?: Array<{ by: string; at: string; source: string; reason: string; suspendedAt: string }>;
  /** What it said before a renewal, newest first, at most ten. */
  earlier?: Array<{ number: string; validUntil?: string; state: StoredLicenceState; checkedAt?: string; until: string }>;
}

export class LicenceCheckView {
  @ApiProperty({ enum: CHECK_OUTCOMES }) outcome: CheckOutcome;
  @ApiProperty() at: string;
  @ApiProperty() source: string;
  @ApiPropertyOptional() note?: string;
  /** Who checked: staff read it; the company and the public read "SeeBuyGet staff". */
  @ApiPropertyOptional() by?: string;
}

export class LicenceSuspensionView {
  @ApiProperty() at: string;
  @ApiProperty() source: string;
  @ApiProperty() reason: string;
  @ApiPropertyOptional() by?: string;
}

export class ClearingLicenceView {
  @ApiProperty() licenceId: string;
  @ApiProperty() entityId: string;
  @ApiProperty() country: string;
  /** Who issues it there, and the address of its public list where it keeps one online. */
  @ApiProperty() authority: string;
  @ApiPropertyOptional() list?: string;
  /** What is recorded there: a licence, or (the Netherlands) an EORI number. */
  @ApiProperty({ enum: ['licence', 'eori'] }) kind: 'licence' | 'eori';
  @ApiProperty() number: string;
  @ApiPropertyOptional() validUntil?: string;
  @ApiProperty({ enum: LICENCE_STATES }) state: LicenceState;
  @ApiPropertyOptional() checkedAt?: string;
  @ApiProperty({ type: [LicenceCheckView] }) checks: LicenceCheckView[];
  @ApiPropertyOptional({ type: LicenceSuspensionView }) suspended?: LicenceSuspensionView;
  @ApiProperty() declaredAt: string;
  /** Whether a new appointment there may name it now. */
  @ApiProperty() mayClear: boolean;
}

export class LicenceAskedCountry {
  @ApiProperty() country: string;
  @ApiProperty() authority: string;
  @ApiPropertyOptional() list?: string;
  @ApiProperty({ enum: ['licence', 'eori'] }) kind: 'licence' | 'eori';
  /** Whether the number runs out: a day is asked with it. */
  @ApiProperty() dated: boolean;
  /** Enforced: a new appointment is refused without a checked licence. Warn: asked, never refused. */
  @ApiProperty({ enum: ['enforced', 'warn'] }) rule: 'enforced' | 'warn';
}

export class ClearingLicenceList {
  @ApiProperty({ type: [ClearingLicenceView] }) items: ClearingLicenceView[];
  /** The countries where a licence is asked now, for the form. */
  @ApiProperty({ type: [LicenceAskedCountry] }) asked: LicenceAskedCountry[];
}

export class ClearingLicenceStaffRow extends ClearingLicenceView {
  @ApiProperty() name: string;
  /** Checked once: by whom, so a second, different member of staff checks it. */
  @ApiPropertyOptional() firstBy?: string;
}

export class ClearingLicenceStaffList {
  @ApiProperty({ type: [ClearingLicenceStaffRow] }) items: ClearingLicenceStaffRow[];
}

/** What a trader or a stranger reads beside an agent: what was checked, against which list, when — never by whom. */
export class LicenceShown {
  @ApiProperty() country: string;
  @ApiProperty() authority: string;
  @ApiProperty({ enum: ['licence', 'eori'] }) kind: 'licence' | 'eori';
  @ApiPropertyOptional() number?: string;
  @ApiPropertyOptional() validUntil?: string;
  @ApiPropertyOptional() checkedAt?: string;
  @ApiPropertyOptional() list?: string;
  /** checked: two of our staff found it on the list, and it runs. Else not (yet) checked, expired or suspended by the authority. */
  @ApiProperty({ enum: ['checked', 'not_checked', 'expired', 'suspended'] }) state: 'checked' | 'not_checked' | 'expired' | 'suspended';
}

export class DeclareLicenceDto {
  @IsString() @Length(2, 2) country!: string;
  @IsString() @MinLength(3) @MaxLength(40) number!: string;
  @IsOptional() @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) validUntil?: string;
}

export class CheckLicenceDto {
  @IsIn(CHECK_OUTCOMES as unknown as string[]) outcome!: CheckOutcome;
  @IsString() @MinLength(3) @MaxLength(300) source!: string;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class SuspendLicenceDto {
  @IsString() @MinLength(3) @MaxLength(300) source!: string;
  @IsString() @MinLength(3) @MaxLength(300) reason!: string;
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}
