import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsOptional, IsString, MaxLength, ValidateNested } from 'class-validator';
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

/** The stored record, one per load that ever had an agent. */
export interface FreightClearing {
  freightId: string;
  agents: Partial<Record<ClearingSide, FreightAgent>>;
  former?: FreightFormerAgent[];
  release?: FreightBorderRelease;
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
