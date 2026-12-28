import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsIn, IsNumber, IsOptional, IsString, Matches, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { ClearancePlace } from './clearance-places';
import { AuthoriseDto } from './clearing-mandate.types';
import { REPORT_FILE_KINDS, type ReportFileKind } from './clearing-report.types';
import { DirectoryChoice } from './directory.types';
import { CLEARANCE_SPECIALISMS, CONSIGNMENT_MODES, type ClearanceSpecialism, type ConsignmentMode } from './import.types';

/*
 * 2026-12-28 — CLEARING WORK, PUT OUT FOR AGENTS TO TAKE (the owner: "if there is no clearance agent yet, should they not just be told,
 * but also shouldn't we advertise it for registered clearance agents to take the clearance job? now we post loads but we neglect
 * clearance as an opportunity to take").
 *
 * A trader who has goods to clear could only choose an agent from a list, and where the list was empty the search ended there. Now it
 * puts the clearing out, always on one of its own files — an import, an export, or one side of a road load at a border — and every
 * agent who works there reads it and says its fee. The trader chooses one; from there it is the appointment that was always there,
 * under the same licence, code of conduct and signed authorisation, and the offer becomes that agent's agreed quotation.
 *
 * WHAT IS NOT IN IT. No ranking: offers stand in the order they came. No price of ours, no fee on it and no money through us: an offer is a
 * quotation. An agent never reads what another offered, nor who the trader is before it is chosen; a stranger never reads the goods.
 */

/** Which way the goods go over the border: into the country it is cleared in, or out of it. */
export const JOB_WAYS = ['import', 'export'] as const;
export type JobWay = (typeof JOB_WAYS)[number];

export const JOB_STATES = ['open', 'taken', 'withdrawn', 'ended'] as const;
export type JobState = (typeof JOB_STATES)[number];

/** Why one ended by itself: an agent was appointed another way, the file is closed, or its days were over. */
export const JOB_ENDS = ['appointed', 'closed', 'over'] as const;
export type JobEnd = (typeof JOB_ENDS)[number];

/** Why an agent may not offer: our staff have not checked the company, the code of conduct is not agreed, no licence there that runs. */
export const JOB_WHY_NOT = ['company', 'conduct', 'licence'] as const;
export type JobWhyNot = (typeof JOB_WHY_NOT)[number];

/** How near an agent works to it: at the place itself, in its country, or somewhere else. Never an order among agents. */
export const JOB_FITS = ['place', 'country', 'elsewhere'] as const;
export type JobFit = (typeof JOB_FITS)[number];

/** The trader's own file behind a job, as the import, the export or the road load says it. */
export interface ClearingJobFile {
  code: string;
  country: string;
  traderEntityId: string;
  agentEntityId?: string;
  link: string;
  way: JobWay;
  goods: string;
  place?: string;
  mode?: ConsignmentMode;
  /** Still to be cleared: not released, not loaded, not delivered. */
  open: boolean;
}

/** What an agent offered, as kept. A changed offer keeps what it said before. */
export interface ClearingJobOffer {
  offerId: string;
  entityId: string;
  amount: number;
  currency: string;
  words?: string;
  at: string;
  by: string;
  changedAt?: string;
  was?: Array<{ amount: number; currency: string; at: string }>;
  withdrawnAt?: string;
}

/** The stored record. */
export interface ClearingJob {
  jobId: string;
  code: string;
  fileKind: ReportFileKind;
  fileId: string;
  fileCode: string;
  traderEntityId: string;
  country: string;
  way: JobWay;
  placeId?: string;
  place: string;
  kinds: ClearanceSpecialism[];
  mode?: ConsignmentMode;
  goods: string;
  wantedBy?: string;
  words?: string;
  putAt: string;
  putBy: string;
  /** How many agents heard of it when it was put out. None: our staff of that country are told. */
  told: number;
  state: JobState;
  offers: ClearingJobOffer[];
  closedAt?: string;
  closedBy?: string;
  why?: JobEnd;
  takenOfferId?: string;
}

/** What everybody who may read a job reads of it. */
export class ClearingJobShown {
  @ApiProperty() jobId: string;
  @ApiProperty() code: string;
  @ApiProperty() country: string;
  @ApiProperty({ enum: JOB_WAYS }) way: JobWay;
  /** The port, the airport or the border post, by its name. */
  @ApiProperty() place: string;
  /** The same place on the map, where it was picked there. */
  @ApiPropertyOptional({ type: ClearancePlace }) at?: ClearancePlace;
  /** What is special about the goods; none for ordinary goods. */
  @ApiProperty({ enum: CLEARANCE_SPECIALISMS, isArray: true }) kinds: ClearanceSpecialism[];
  @ApiPropertyOptional({ enum: CONSIGNMENT_MODES }) mode?: ConsignmentMode;
  @ApiPropertyOptional() wantedBy?: string;
  @ApiProperty() putAt: string;
  /** The last day it stands. */
  @ApiProperty() until: string;
}

/** The jobs that are open, as anybody reads them: what kind of goods and where, never what they are or whose. */
export class ClearingJobsOpen {
  @ApiProperty({ type: [ClearingJobShown] }) items: ClearingJobShown[];
}

/** An offer as the trader reads it: the firm as the directory shows it, and its fee. */
export class ClearingJobOfferShown {
  @ApiProperty() offerId: string;
  @ApiProperty() entityId: string;
  @ApiProperty() name: string;
  /** Its entry in the directory: what it says it clears, what we saw, its licence. Absent where it took itself off. */
  @ApiPropertyOptional({ type: DirectoryChoice }) firm?: DirectoryChoice;
  @ApiProperty() amount: number;
  @ApiProperty() currency: string;
  @ApiPropertyOptional() words?: string;
  @ApiProperty() at: string;
  @ApiPropertyOptional() changedAt?: string;
  /** It may no longer be chosen, and why: its licence ran out since, for example. */
  @ApiPropertyOptional({ enum: JOB_WHY_NOT }) whyNot?: JobWhyNot;
}

/** A job as the trader who put it out reads it. */
export class ClearingJobMine extends ClearingJobShown {
  @ApiProperty() goods: string;
  @ApiPropertyOptional() words?: string;
  @ApiProperty({ enum: JOB_STATES }) state: JobState;
  @ApiPropertyOptional({ enum: JOB_ENDS }) why?: JobEnd;
  @ApiPropertyOptional() closedAt?: string;
  @ApiProperty() told: number;
  /** In the order they came — never by price, never by record. Those taken back are left out. */
  @ApiProperty({ type: [ClearingJobOfferShown] }) offers: ClearingJobOfferShown[];
}

/** One file of the trader's: whether its clearing may be put out, what the form starts from, and the last job put out on it. */
export class ClearingJobFileView {
  @ApiProperty() code: string;
  @ApiProperty() country: string;
  @ApiProperty({ enum: JOB_WAYS }) way: JobWay;
  @ApiProperty() mayPut: boolean;
  /** What the file says already: the goods, how they travel, and where. */
  @ApiProperty() goods: string;
  @ApiPropertyOptional({ enum: CONSIGNMENT_MODES }) mode?: ConsignmentMode;
  @ApiPropertyOptional() place?: string;
  /** The place its words mean, where they mean one. */
  @ApiPropertyOptional({ type: ClearancePlace }) at?: ClearancePlace;
  @ApiPropertyOptional({ type: ClearingJobMine }) job?: ClearingJobMine;
}

/** What an agent offered itself, as it reads it. */
export class ClearingJobOwnOffer {
  @ApiProperty() offerId: string;
  @ApiProperty() amount: number;
  @ApiProperty() currency: string;
  @ApiPropertyOptional() words?: string;
  @ApiProperty() at: string;
  @ApiPropertyOptional() changedAt?: string;
}

/** An open job as a clearing agent reads it: the goods, and the trader's country — its name once it is chosen. */
export class ClearingWorkRow extends ClearingJobShown {
  @ApiProperty() goods: string;
  @ApiPropertyOptional() words?: string;
  @ApiPropertyOptional() traderCountry?: string;
  /** Two of our staff checked the trader's papers. */
  @ApiProperty() traderChecked: boolean;
  @ApiProperty({ enum: JOB_FITS }) fits: JobFit;
  /** The currency its fee is usually said in: that of the country it is cleared in. */
  @ApiProperty() currency: string;
  @ApiPropertyOptional({ enum: JOB_WHY_NOT }) whyNot?: JobWhyNot;
  @ApiPropertyOptional({ type: ClearingJobOwnOffer }) mine?: ClearingJobOwnOffer;
}

export class ClearingWork {
  /** The newest first; how near each is to where the agent works is said on it. */
  @ApiProperty({ type: [ClearingWorkRow] }) items: ClearingWorkRow[];
}

export class ClearingJobStaffOffer {
  @ApiProperty() entityId: string;
  @ApiProperty() name: string;
  @ApiProperty() amount: number;
  @ApiProperty() currency: string;
  @ApiProperty() at: string;
  @ApiPropertyOptional() withdrawnAt?: string;
}

/** A job as our staff read it: read only — a trader chooses its own agent. */
export class ClearingJobStaffRow extends ClearingJobShown {
  @ApiProperty() goods: string;
  @ApiPropertyOptional() words?: string;
  @ApiProperty() fileCode: string;
  @ApiProperty() traderEntityId: string;
  @ApiProperty() traderName: string;
  @ApiProperty({ enum: JOB_STATES }) state: JobState;
  @ApiPropertyOptional({ enum: JOB_ENDS }) why?: JobEnd;
  @ApiPropertyOptional() closedAt?: string;
  @ApiProperty() told: number;
  @ApiProperty({ type: [ClearingJobStaffOffer] }) offers: ClearingJobStaffOffer[];
  @ApiPropertyOptional() takenBy?: string;
}

export class ClearingJobStaffList {
  @ApiProperty({ type: [ClearingJobStaffRow] }) items: ClearingJobStaffRow[];
}

/* ------------------------------------------------------------------ what is sent -- */

export class ClearingJobFileQueryDto {
  @IsIn(REPORT_FILE_KINDS as unknown as string[]) @ApiProperty({ enum: REPORT_FILE_KINDS }) fileKind!: ReportFileKind;
  @IsString() @MaxLength(80) fileId!: string;
}

export class NewClearingJobDto {
  @IsIn(REPORT_FILE_KINDS as unknown as string[]) @ApiProperty({ enum: REPORT_FILE_KINDS }) fileKind!: ReportFileKind;
  @IsString() @MaxLength(80) fileId!: string;
  /** The place picked on the map, by its number (`sbg/clearance-places`); or in words, for one that is not on it. */
  @IsOptional() @IsString() @MaxLength(120) placeId?: string;
  @IsOptional() @IsString() @MaxLength(120) place?: string;
  /** What is special about them. None: ordinary goods, which any clearing agent takes on. */
  @IsArray() @ArrayMaxSize(CLEARANCE_SPECIALISMS.length) @IsIn(CLEARANCE_SPECIALISMS as unknown as string[], { each: true })
  @ApiProperty({ enum: CLEARANCE_SPECIALISMS, isArray: true })
  kinds!: ClearanceSpecialism[];
  @IsString() @MinLength(1) @MaxLength(200) goods!: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) wantedBy?: string;
  @IsOptional() @IsString() @MaxLength(600) words?: string;
}

export class ClearingJobOfferDto {
  @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) amount!: number;
  @IsString() @Matches(/^[A-Za-z]{3}$/) currency!: string;
  @IsOptional() @IsString() @MaxLength(600) words?: string;
}

export class ChooseClearingOfferDto {
  @IsString() @MaxLength(60) offerId!: string;
  /** The authorisation the agent works under, where none covers it yet: as on any appointment. */
  @IsOptional() @ValidateNested() @Type(() => AuthoriseDto) authorise?: AuthoriseDto;
}

export class OpenClearingJobsQueryDto {
  @IsOptional() @IsString() @MaxLength(120) placeId?: string;
  @IsOptional() @IsString() @MaxLength(2) country?: string;
}
