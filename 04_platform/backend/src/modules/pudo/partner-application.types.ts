import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { MAX_OTHER_CONTACTS, PartnerContactPerson } from './partner-contact.types';

/**
 * 2026-12-26 — A COMPANY THAT WANTS TO BE A PARTNER (the owner: "it should run on SeeBuyGet.com/partner because that would allow us to put
 * marketing and informative content specific for partners on the landing page"). The page of the Partner app says what a partner does and
 * earns; this is what it sends: who the company is, where it works, and who to ask for. Our staff answer every one, by email.
 */
export const APPLICATION_STATES = ['open', 'taken_on', 'not_now'] as const;
export type ApplicationState = (typeof APPLICATION_STATES)[number];

export class PartnerApplyDto {
  @IsString() @MaxLength(120) company!: string;
  /** The country it works in, by its two letters. */
  @IsString() @Matches(/^[A-Za-z]{2}$/) country!: string;
  /** Who to ask for. */
  @IsString() @MaxLength(80) contact!: string;
  /** Where the answer goes. */
  @IsString() @MaxLength(254) email!: string;
  /** The number that person signs in to the Partner app with, if we go on together. */
  @IsString() @MaxLength(32) phone!: string;
  /** What the company does now, and where. */
  @IsString() @MaxLength(2000) about!: string;
  /** The language the page was read in: our answer is written in it. */
  @IsOptional() @IsString() @MaxLength(12) locale?: string;
  /** Left empty by people. A form-filling machine fills every field it finds: what it sends is thanked for and dropped. */
  @IsOptional() @IsString() @MaxLength(200) website?: string;
}

/** The company is thanked with this: what to quote if it writes again. */
export class PartnerApplied {
  @ApiProperty() reference: string;
}

export class PartnerApplicationView {
  @ApiProperty() reference: string;
  @ApiProperty() company: string;
  @ApiProperty() country: string;
  @ApiProperty() contact: string;
  @ApiProperty() email: string;
  @ApiProperty() phone: string;
  @ApiProperty() about: string;
  @ApiPropertyOptional() locale?: string;
  @ApiProperty() at: string;
  @ApiProperty({ enum: APPLICATION_STATES }) state: ApplicationState;
  @ApiPropertyOptional() decidedAt?: string;
  @ApiPropertyOptional() decidedBy?: string;
  /** Why not now, in the words the company read. */
  @ApiPropertyOptional() note?: string;
  /** Taken on: the company made for it, as a draft. */
  @ApiPropertyOptional() entityId?: string;
  /** 2026-12-29 — not answered yet: who can be its contact at SeeBuyGet, staff who work in its country. Sent to administrators only. */
  @ApiPropertyOptional({ type: [PartnerContactPerson] }) choices?: PartnerContactPerson[];
}

export class PartnerApplications {
  @ApiProperty({ type: [PartnerApplicationView] }) items: PartnerApplicationView[];
  /** Days a decided one is kept, then deleted with the person's details. */
  @ApiProperty() keptDays: number;
}

export class PartnerApplicationDecisionDto {
  /** Go on with it: a draft company is made and the person is invited to the Partner app. */
  @IsBoolean() takeOn!: boolean;
  /** 2026-12-29 — its contact at SeeBuyGet (partner-contact.service.ts), and others who help. Absent: whoever takes it on, where they work in its country. */
  @IsOptional() @IsString() @MinLength(1) @MaxLength(80) leadId?: string;
  @IsOptional() @IsArray() @ArrayMaxSize(MAX_OTHER_CONTACTS) @IsString({ each: true }) @MaxLength(80, { each: true }) otherIds?: string[];
  /** Why not now: the company reads it. */
  @IsOptional() @IsString() @MinLength(10) @MaxLength(400) note?: string;
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}
