import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsNumber, IsOptional, IsString, Matches, MaxLength, Min, MinLength } from 'class-validator';

/**
 * 2026-12-11 — A PAYMENT ASKED FOR WITHOUT A RECEIPT, REPORTED PRIVATELY (the clearing-agent plan, part 6; D6: "reports are
 * seen by staff only"). See clearing-report.service.ts.
 */

/**
 * The file it happened on: an import or an export, each with its trader and its clearing agent — or (2026-12-12, part 7's W2) one
 * side of a road load across a border, `<freightId>:<side>`, with its shipper and that side's agent.
 */
export const REPORT_FILE_KINDS = ['import', 'export', 'freight'] as const;
export type ReportFileKind = (typeof REPORT_FILE_KINDS)[number];

/**
 * Who asked for it: the other party to the file (its agent, for a trader; its trader, for an agent) — who is then told and
 * answers beside it — or an official (customs, the port, the police) or somebody else, which only staff read.
 */
export const REPORT_ABOUT = ['other_party', 'official', 'someone_else'] as const;
export type ReportAbout = (typeof REPORT_ABOUT)[number];

/** Which side of the file reported. */
export type ReportSide = 'trader' | 'agent';

/** The other party's own answer: once, from its own sign-in, with something that can be checked where it has one. */
export class PaymentReportAnswer {
  @ApiProperty() words: string;
  /** A receipt's number, a payment's reference: what can be checked. */
  @ApiPropertyOptional() reference?: string;
  @ApiProperty() at: string;
  /** Which of its people answered — for the two companies and staff; never on anything public (nothing here is). */
  @ApiProperty() by: string;
}

/** A note staff keep on a report: what they did with it. Staff read these alone. */
export class PaymentReportNote {
  @ApiProperty() words: string;
  @ApiProperty() at: string;
  @ApiProperty() by: string;
}

/** One report, as kept. */
/**
 * 2026-12-12 (part 6's W3) — A FILE WITH THE REPORT: a photo of the demand, a message, a handwritten note. Kept as handed over,
 * fingerprinted, and opened by the company that made the report and staff of the country alone — never by the company it is
 * about, because a photo can say who reported it.
 */
export class ReportEvidence {
  @ApiProperty() fileName: string;
  @ApiProperty() contentType: string;
  @ApiProperty() size: number;
  /** sha256 of the bytes. Never called `hash`: the response mask strips that name at every depth. */
  @ApiProperty() fingerprint: string;
}

export class PaymentReport {
  @ApiProperty() reportId: string;
  @ApiProperty({ enum: REPORT_FILE_KINDS }) fileKind: ReportFileKind;
  @ApiProperty() fileId: string;
  @ApiProperty() fileCode: string;
  /** The country the goods are cleared in: whose staff read it. */
  @ApiProperty() country: string;
  @ApiProperty() reporterEntityId: string;
  @ApiProperty({ enum: ['trader', 'agent'] }) reporterSide: ReportSide;
  @ApiProperty({ enum: REPORT_ABOUT }) about: ReportAbout;
  /** The company it is about, where it is the other party to the file. */
  @ApiPropertyOptional() aboutEntityId?: string;
  /** The day it was asked for, as the reporter says. */
  @ApiProperty() askedOn: string;
  @ApiPropertyOptional() amount?: number;
  @ApiPropertyOptional() currency?: string;
  /** Whether it was paid in the end, as the reporter says. */
  @ApiPropertyOptional() paid?: boolean;
  @ApiPropertyOptional({ type: ReportEvidence }) evidence?: ReportEvidence;
  /** What happened, in the reporter's own words. */
  @ApiProperty() words: string;
  @ApiProperty() madeAt: string;
  @ApiProperty() madeBy: string;
  @ApiPropertyOptional({ type: PaymentReportAnswer }) answer?: PaymentReportAnswer;
  /** Taken back by the one who made it: it then waits on nobody, and stays on record as taken back. */
  @ApiPropertyOptional() withdrawnAt?: string;
  @ApiPropertyOptional() withdrawnBy?: string;
  @ApiPropertyOptional({ type: [PaymentReportNote] }) notes?: PaymentReportNote[];
}

/**
 * One report as a company reads it: its own, or one about it. `mine` says which; `answerable` says this reader may answer
 * now. Staff's notes are never in it.
 */
export class PaymentReportView {
  @ApiProperty() reportId: string;
  @ApiProperty({ enum: REPORT_FILE_KINDS }) fileKind: ReportFileKind;
  @ApiProperty() fileId: string;
  @ApiProperty() fileCode: string;
  @ApiProperty({ enum: REPORT_ABOUT }) about: ReportAbout;
  @ApiProperty({ enum: ['trader', 'agent'] }) reporterSide: ReportSide;
  @ApiProperty() askedOn: string;
  @ApiPropertyOptional() amount?: number;
  @ApiPropertyOptional() currency?: string;
  @ApiPropertyOptional() paid?: boolean;
  @ApiProperty() words: string;
  @ApiProperty() madeAt: string;
  /** Who of the reporting company made it — said to that company alone. */
  @ApiPropertyOptional() madeBy?: string;
  /** 2026-12-12 (W3) — its file, to the company that made it alone. */
  @ApiPropertyOptional({ type: ReportEvidence }) evidence?: ReportEvidence;
  @ApiPropertyOptional({ type: PaymentReportAnswer }) answer?: PaymentReportAnswer;
  @ApiPropertyOptional() withdrawnAt?: string;
  @ApiProperty() mine: boolean;
  @ApiProperty() answerable: boolean;
}

export class PaymentReportList {
  @ApiProperty({ type: [PaymentReportView] }) items: PaymentReportView[];
}

/** Staff's queue: every report, open ones first, each for staff of its own country. */
export class PaymentReportStaffRow extends PaymentReport {
  @ApiProperty() reporterName: string;
  @ApiPropertyOptional() aboutName?: string;
  /** Neither answered, nor taken back, nor noted by staff yet. */
  @ApiProperty() open: boolean;
}

export class PaymentReportStaffList {
  @ApiProperty({ type: [PaymentReportStaffRow] }) items: PaymentReportStaffRow[];
}

export class NewPaymentReportDto {
  @IsIn(REPORT_FILE_KINDS as unknown as string[]) @ApiProperty({ enum: REPORT_FILE_KINDS }) fileKind!: ReportFileKind;
  @IsString() @MaxLength(60) fileId!: string;
  @IsIn(REPORT_ABOUT as unknown as string[]) @ApiProperty({ enum: REPORT_ABOUT }) about!: ReportAbout;
  @Matches(/^\d{4}-\d{2}-\d{2}$/) askedOn!: string;
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) amount?: number;
  @IsOptional() @IsString() @Matches(/^[A-Za-z]{3}$/) currency?: string;
  @IsOptional() @IsBoolean() paid?: boolean;
  @IsString() @MinLength(1) @MaxLength(1000) words!: string;
  /** 2026-12-12 (W3) — a file with it, as a data URL: a photo, a PDF. */
  @IsOptional() @IsString() dataUrl?: string;
  @IsOptional() @IsString() @MaxLength(120) fileName?: string;
}

export class AnswerPaymentReportDto {
  @IsString() @MinLength(1) @MaxLength(1000) words!: string;
  @IsOptional() @IsString() @MaxLength(80) reference?: string;
}

export class NotePaymentReportDto {
  @IsString() @MinLength(1) @MaxLength(1000) words!: string;
  @IsOptional() @IsString() by?: string;
}
