import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

/*
 * 2026-12-11 — THE AUTHORISATION FROM TRADER TO CLEARING AGENT (the clearing-agent plan, part 2; the owner, D2: "yes —
 * representation type, scope, countries, validity, signed by an entitled person"). EACCMA s.145 wants the owner's written
 * authority; the Union Customs Code art. 18–19 wants direct or indirect representation stated and the authority shown on request;
 * every platform found collects one at onboarding. It is between the two companies: SeeBuyGet carries it and is party to nothing.
 */

export const REPRESENTATIONS = ['direct', 'indirect'] as const;
export type Representation = (typeof REPRESENTATIONS)[number];

/** All files within its countries, or one file only. */
export const MANDATE_SCOPES = ['all', 'file'] as const;
export type MandateScope = (typeof MANDATE_SCOPES)[number];

/** How the signing was entitled: one person the record names, two who sign jointly, or the owner's declaration where the record names nobody. */
export const SIGNING_RULES = ['alone', 'jointly', 'declared'] as const;
export type SigningRule = (typeof SIGNING_RULES)[number];

export const MANDATE_STATES = ['awaiting_signature', 'awaiting_agent', 'in_force', 'expired', 'ended'] as const;
export type MandateState = (typeof MANDATE_STATES)[number];

export interface MandateSignature {
  /** The person who signed, as their sign-in names them. */
  name: string;
  /** Who of the company record they signed as; absent where the owner declared they may sign. */
  as?: string;
  personDid?: string;
  at: string;
}

export interface ClearingMandate {
  mandateId: string;
  code: string;
  traderEntityId: string;
  agentEntityId: string;
  representation: Representation;
  scope: MandateScope;
  /** The one file a 'file' authorisation is for. */
  file?: { kind: 'import' | 'export' | 'freight'; id: string; code: string };
  countries: string[];
  validFrom: string;
  /** The last day it is valid, YYYY-MM-DD. */
  validUntil: string;
  signingRule: SigningRule;
  signatures: MandateSignature[];
  /** When the last signature it needs was given: from then it is the trader's whole act, and fingerprinted. */
  signedAt?: string;
  fingerprint?: string;
  acceptedAt?: string;
  acceptedBy?: string;
  endedAt?: string;
  endedBy?: string;
  endedBySide?: 'trader' | 'agent';
  endReason?: string;
  createdAt: string;
  /** 2026-12-11 — the warnings given that it ends (days before its last day: 30, 7), each once (part 3's weaknesses). */
  warned?: number[];
}

export class MandateSignatureView {
  @ApiProperty() name: string;
  @ApiPropertyOptional() as?: string;
  @ApiProperty() at: string;
}

export class MandateView {
  @ApiProperty() mandateId: string;
  @ApiProperty() code: string;
  @ApiProperty() traderEntityId: string;
  @ApiProperty() traderName: string;
  @ApiProperty() agentEntityId: string;
  @ApiProperty() agentName: string;
  @ApiProperty({ enum: REPRESENTATIONS }) representation: Representation;
  @ApiProperty({ enum: MANDATE_SCOPES }) scope: MandateScope;
  @ApiPropertyOptional() fileCode?: string;
  @ApiProperty({ type: [String] }) countries: string[];
  @ApiProperty() validFrom: string;
  @ApiProperty() validUntil: string;
  @ApiProperty({ enum: SIGNING_RULES }) signingRule: SigningRule;
  @ApiProperty({ type: [MandateSignatureView] }) signatures: MandateSignatureView[];
  @ApiPropertyOptional() signedAt?: string;
  @ApiPropertyOptional() fingerprint?: string;
  @ApiPropertyOptional() acceptedAt?: string;
  @ApiPropertyOptional() acceptedBy?: string;
  @ApiPropertyOptional() endedAt?: string;
  @ApiPropertyOptional() endedBy?: string;
  @ApiPropertyOptional() endReason?: string;
  @ApiProperty({ enum: MANDATE_STATES }) state: MandateState;
  /** Which side of it the reader is. */
  @ApiProperty({ enum: ['trader', 'agent', 'staff'] }) you: 'trader' | 'agent' | 'staff';
}

export class MandateList {
  @ApiProperty({ type: [MandateView] }) items: MandateView[];
}

export class MandateSignerOption {
  @ApiProperty() name: string;
  @ApiProperty({ enum: ['alone', 'jointly'] }) signing: 'alone' | 'jointly';
}

/** What the trader is asked before appointing an agent: an authorisation that already covers it, or who may sign a new one. */
export class MandateAsk {
  @ApiPropertyOptional({ type: MandateView }) covering?: MandateView;
  /** The people the company record says may sign; none means the owner signs on a declaration. */
  @ApiProperty({ type: [MandateSignerOption] }) signers: MandateSignerOption[];
  /** Whether the one asking may sign at all: an owner of the business, signed in as themselves. */
  @ApiProperty() maySign: boolean;
}

/** What anybody holding a copy learns from its fingerprint: whether it is ours and signed, and where it stands. No people's names. */
export class MandateCheck {
  @ApiProperty() found: boolean;
  @ApiPropertyOptional() code?: string;
  @ApiPropertyOptional() traderName?: string;
  @ApiPropertyOptional() agentName?: string;
  @ApiPropertyOptional({ enum: REPRESENTATIONS }) representation?: Representation;
  @ApiPropertyOptional({ type: [String] }) countries?: string[];
  @ApiPropertyOptional() validFrom?: string;
  @ApiPropertyOptional() validUntil?: string;
  @ApiPropertyOptional() signedAt?: string;
  @ApiPropertyOptional({ enum: MANDATE_STATES }) state?: MandateState;
}

/** The authorisation as signed with an appointment, or on its own. */
export class AuthoriseDto {
  @ApiProperty({ enum: REPRESENTATIONS }) @IsIn(REPRESENTATIONS) representation!: Representation;
  @ApiPropertyOptional({ enum: MANDATE_SCOPES }) @IsOptional() @IsIn(MANDATE_SCOPES) scope?: MandateScope;
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) countries?: string[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(10) validUntil?: string;
  /** Who of the company record the signer signs as. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) signAs?: string;
  /** Where the record names nobody: the owner says they may sign for the company. */
  @ApiPropertyOptional() @IsOptional() @IsBoolean() declare?: boolean;
}

export class NewMandateDto extends AuthoriseDto {
  @ApiProperty() @IsString() agentEntityId!: string;
}

export class CosignMandateDto {
  @ApiProperty() @IsString() @MaxLength(120) signAs!: string;
}

export class EndMandateDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) reason?: string;
}
