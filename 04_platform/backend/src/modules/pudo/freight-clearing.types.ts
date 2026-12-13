import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsNumber, IsOptional, IsString, MaxLength, Min, ValidateIf, ValidateNested } from 'class-validator';
import { ClearanceStep, ClearanceTimeline, type ClearanceStepKey } from './clearance-steps';
import { Quote } from './quote.types';
import { QuoteLineDto } from './quote.dto';
import { AuthoriseDto } from './clearing-mandate.types';
import { LicenceWaived } from './clearing-licence.types';

/*
 * 2026-12-12 — A CLEARING AGENT ON A ROAD LOAD ACROSS A BORDER (the clearing-agent plan, part 7; D7: "appointed by the shipper,
 * for customs references and the border release").
 *
 * ONE PER SIDE, as the border works: at Moyale a Kenyan agent lodges the export entry with the Kenya Revenue Authority and an
 * Ethiopian one the import declaration with the Ethiopian Customs Commission — often two firms, sometimes one licensed in both.
 * So the shipper appoints an agent for the side it leaves (`export`: the country of pickup) and one for the side it enters
 * (`import`: the country of delivery), each checked as an import's or export's agent is: a licence where the country asks it,
 * the shipper's signed authorisation, the code of conduct agreed. The export-side agent gives the export side's numbers on the
 * Moyale manifest; the import-side agent its import declaration and records the release by customs.
 *
 * Kept beside the load, never inside it: the load's record stays the carriage's, and who clears it is the shipper's business.
 */

export const CLEARING_SIDES = ['export', 'import'] as const;
export type ClearingSide = (typeof CLEARING_SIDES)[number];

export class FreightAgent {
  @ApiProperty({ enum: CLEARING_SIDES }) side: ClearingSide;
  @ApiProperty() entityId: string;
  /** The country it clears in on this load: the pickup country for the export side, the delivery country for the import side. */
  @ApiProperty() country: string;
  @ApiProperty() appointedAt: string;
  @ApiProperty() appointedBy: string;
  @ApiPropertyOptional() mandateId?: string;
  @ApiPropertyOptional({ type: LicenceWaived }) licenceWaived?: LicenceWaived;
}

export class FreightFormerAgent extends FreightAgent {
  @ApiProperty() endedAt: string;
  @ApiProperty() endedBy: string;
  @ApiPropertyOptional() reason?: string;
  /** 2026-12-12 — the steps it recorded while appointed: its work stays on its record, and the next agent starts its own. */
  @ApiPropertyOptional({ type: [ClearanceStep] }) steps?: ClearanceStep[];
  /** Its fee's quotation, kept on its record. */
  @ApiPropertyOptional() feeQuoteId?: string;
  @ApiPropertyOptional() feeQuotedAt?: string;
  /** 2026-12-13 — when its side was declared while it was appointed (its step, or at Moyale its number on the manifest). */
  @ApiPropertyOptional() declaredAt?: string;
}

/** The goods released by the customs of the country they enter, as the import-side agent records it. */
export class FreightBorderRelease {
  /** The release's own number, as customs gave it. */
  @ApiProperty() reference: string;
  /** Where: the border post, or the inland station for goods carried in bond. */
  @ApiPropertyOptional() place?: string;
  @ApiProperty() at: string;
  /** The agent's company. */
  @ApiProperty() entityId: string;
  /** Who of its people recorded it — read by the agent's own company and staff alone. */
  @ApiPropertyOptional() by?: string;
}

/**
 * 2026-12-12 (part 7's W1, W2) — THE STEPS OF ONE SIDE'S CLEARANCE, as on an import: declared (with the entry number), duty
 * assessed, duty paid — the agent's word, with the day it happened. On the Moyale pair the declaration is the number on the
 * manifest, so it is not recorded twice; at any other border it is recorded here. The release is its own act (below).
 */
export const FREIGHT_STEPS = ['declared', 'assessed', 'duty_paid'] as const satisfies readonly ClearanceStepKey[];

/** The fee an agent quoted for its side: a quotation, never a payment through us. */
export interface FreightFeeStamp {
  quoteId: string;
  quotedAt: string;
  agentEntityId: string;
}

/** The stored record, one per load that ever had an agent. */
export interface FreightClearing {
  freightId: string;
  agents: Partial<Record<ClearingSide, FreightAgent>>;
  former?: FreightFormerAgent[];
  release?: FreightBorderRelease;
  /** Each side's steps — kept when an agent is ended: who did what stays on the load. */
  steps?: Partial<Record<ClearingSide, ClearanceStep[]>>;
  /** The appointed agent's fee per side; cleared when the appointment ends (its quotation stays on its record). */
  fees?: Partial<Record<ClearingSide, FreightFeeStamp>>;
}

/** A side's declaration: the number customs gave it, from the manifest (Moyale) or the agent's step (any other border). */
export class FreightDeclared {
  @ApiProperty() reference: string;
  @ApiProperty() at: string;
  @ApiProperty({ enum: ['manifest', 'step'] }) from: 'manifest' | 'step';
}

/** One side of the load's clearance, as the shipper, that side's agent and staff read it. */
export class FreightSideShown {
  @ApiProperty({ enum: CLEARING_SIDES }) side: ClearingSide;
  @ApiPropertyOptional({ type: FreightDeclared }) declared?: FreightDeclared;
  /**
   * The side's clearance as a timeline, as on an import: the declaration (the manifest's number at Moyale), the agent's steps,
   * taken-back ones marked, and on the import side the release. Nothing timed or scored.
   */
  @ApiProperty({ type: ClearanceTimeline }) clearance: ClearanceTimeline;
  /** The fee its agent quoted, with its lines and receipts. */
  @ApiPropertyOptional({ type: Quote }) fee?: Quote;
  /** The reader is this side's agent, by a member who may act, and the load is still open: it records steps and quotes. */
  @ApiProperty() mayRecord: boolean;
  /** The reader is the shipper, by a member who may act, and a fee is quoted and not yet agreed. */
  @ApiProperty() mayAgree: boolean;
  /** The payment-report file of this side: what the reports panel is opened on. */
  @ApiProperty() reportFileId: string;
}

export class FreightAgentShown {
  @ApiProperty({ enum: CLEARING_SIDES }) side: ClearingSide;
  @ApiProperty() entityId: string;
  @ApiProperty() name: string;
  @ApiProperty() country: string;
  @ApiProperty() appointedAt: string;
  @ApiPropertyOptional({ type: LicenceWaived }) licenceWaived?: LicenceWaived;
}

/** What a reader of the load is told of who clears it: the shipper, an agent on it, the carrier, staff. */
export class FreightClearingView {
  @ApiProperty() freightId: string;
  @ApiProperty() code: string;
  /** False where the load crosses no customs border (within one country, or between two EU countries): nothing else is said. */
  @ApiProperty() crosses: boolean;
  @ApiPropertyOptional() from?: string;
  @ApiPropertyOptional() to?: string;
  @ApiPropertyOptional() goods?: string;
  @ApiPropertyOptional() shipperName?: string;
  @ApiPropertyOptional() status?: string;
  @ApiProperty({ type: [FreightAgentShown] }) agents: FreightAgentShown[];
  @ApiPropertyOptional({ type: FreightBorderRelease }) release?: FreightBorderRelease;
  /** The reader is the shipper, by a member who may act: it appoints and ends. */
  @ApiProperty() mayAppoint: boolean;
  /** The sides the reader's company is the agent for on this load. */
  @ApiProperty({ enum: CLEARING_SIDES, isArray: true }) yourSides: ClearingSide[];
  /** The import-side agent, while the load is not delivered and nothing is released yet. */
  @ApiProperty() mayRelease: boolean;
  /** Between Kenya and Ethiopia: the Moyale manifest carries the customs numbers. */
  @ApiProperty() manifest: boolean;
  /** How many appointments ended, for the shipper. */
  @ApiPropertyOptional() formerAgents?: number;
  /** 2026-12-12 — each side's declaration, steps and fee: for the shipper, that side's agent and staff. */
  @ApiProperty({ type: [FreightSideShown] }) sides: FreightSideShown[];
}

/** A step of one side's clearance, recorded by that side's agent. */
export class FreightStepDto {
  @ApiProperty({ enum: CLEARING_SIDES }) @IsIn(CLEARING_SIDES) side!: ClearingSide;
  @ApiProperty() @IsString() @MaxLength(20) key!: string;
  /** When it happened; now where absent. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) at?: string;
  /** The entry number, required on the declaration. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) reference?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) note?: string;
}

/** A step recorded wrongly, taken back with why: it stays, marked. */
export class FreightWithdrawStepDto {
  @ApiProperty({ enum: CLEARING_SIDES }) @IsIn(CLEARING_SIDES) side!: ClearingSide;
  @ApiProperty() @IsString() @MaxLength(20) key!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) reason?: string;
}

/** The side's agent quotes its fee to the shipper, as on an import: the whole figure, or line by line. */
export class FreightFeeDto {
  @ApiProperty({ enum: CLEARING_SIDES }) @IsIn(CLEARING_SIDES) side!: ClearingSide;
  @ApiPropertyOptional() @ValidateIf((o: FreightFeeDto) => !o.lines?.length) @IsNumber() @Min(0.01) amount?: number;
  @ApiPropertyOptional({ type: [QuoteLineDto] }) @IsOptional() @IsArray() @ArrayMaxSize(20) @ValidateNested({ each: true }) @Type(() => QuoteLineDto) lines?: QuoteLineDto[];
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(3) currency?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) note?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(60) reference?: string;
}

/** The shipper agrees to a side's fee. Nothing moves — agreeing is not paying. */
export class FreightFeeAgreeDto {
  @ApiProperty({ enum: CLEARING_SIDES }) @IsIn(CLEARING_SIDES) side!: ClearingSide;
}

export class FreightAppointAgentDto {
  @ApiProperty({ enum: CLEARING_SIDES }) @IsIn(CLEARING_SIDES) side!: ClearingSide;
  @ApiProperty() @IsString() agentEntityId!: string;
  @ApiPropertyOptional({ type: AuthoriseDto }) @IsOptional() @ValidateNested() @Type(() => AuthoriseDto) authorise?: AuthoriseDto;
}

export class FreightEndAgentDto {
  @ApiProperty({ enum: CLEARING_SIDES }) @IsIn(CLEARING_SIDES) side!: ClearingSide;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) reason?: string;
}

export class FreightReleaseDto {
  @ApiProperty() @IsString() @MaxLength(60) reference!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) place?: string;
}
