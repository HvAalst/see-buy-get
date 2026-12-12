import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsNumber, IsOptional, IsString, MaxLength, Min } from 'class-validator';
import { QUOTE_LINE_KINDS, type QuoteLineKind } from './quote.types';

/** 2026-12-11 — one line of an itemised quotation (part 5). A line kept by its id keeps its receipt. */
export class QuoteLineDto {
  @IsOptional() @IsString() @MaxLength(40) lineId?: string;
  @IsIn(QUOTE_LINE_KINDS) @ApiProperty({ enum: QUOTE_LINE_KINDS }) kind!: QuoteLineKind;
  @IsOptional() @IsString() @MaxLength(80) label?: string;
  @IsNumber() @Min(0.01) amount!: number;
}

/** 2026-12-11 — the official receipt for one line: its number, its file (PDF, PNG or JPEG as a data URL), or both. */
export class QuoteReceiptDto {
  @IsOptional() @IsString() @MaxLength(80) reference?: string;
  /** 2026-12-11 (R2) — the amount printed on the receipt, in the quotation's currency. */
  @IsOptional() @IsNumber({ maxDecimalPlaces: 2 }) @Min(0.01) amount?: number;
  @IsOptional() @IsString() dataUrl?: string;
  @IsOptional() @IsString() @MaxLength(120) fileName?: string;
}

/** Paid, or back to open — with the payment's own reference, when there is one. */
export class QuoteStatusDto {
  @IsIn(['open', 'paid']) @ApiProperty({ enum: ['open', 'paid'] }) status!: 'open' | 'paid';
  @IsOptional() @IsString() @MaxLength(80) reference?: string;
}

/** The proforma invoice, as a data URL — PDF, PNG or JPEG. */
export class QuoteProformaDto {
  @IsString() dataUrl!: string;
  @IsOptional() @IsString() @MaxLength(120) fileName?: string;
}

/** What a carrier asked to be paid for a load or a booking, as the shipper recorded it. Every field defaults to the agreed price. */
export class RecordCarrierQuoteDto {
  @IsOptional() @IsNumber() @Min(0.01) amount?: number;
  @IsOptional() @IsString() @MaxLength(3) currency?: string;
  @IsOptional() @IsString() @MaxLength(60) reference?: string;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}
