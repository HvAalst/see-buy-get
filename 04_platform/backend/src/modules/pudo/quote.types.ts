import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * A QUOTATION — what one party asked another to pay for a piece of work, and whether it has been paid.
 *
 * The user, 2026-10-04: "we don't manage the clearing agent's fee, but we do handle quotations for anyone. Like
 * proforma invoices are common so we have a field for it, but the user needs to confirm open/paid. That keeps all
 * vital information in one place."
 *
 * So this is a RECORD AND NEVER A POSTING. No money moves through SeeBuyGet for it, nothing lands on any company's
 * books, and "paid" means a party to it said so — dated, attributed and kept, the same way a free-days claim is
 * carried. When a business connects its own payment network (B5), that network will say so through the same field.
 *
 * What it is about: `import` an agent's fee for clearing a container · `freight` the carrier's price for a load a
 * business posted · `booking` the carrier's price for space a business booked on a run · `export` an agent's fee for
 * clearing an export (2026-10-28), one quotation per appointment · `clearing` an agent's fee for clearing one side of a
 * road load across a border (2026-12-12, freight-clearing.service.ts), one quotation per side and appointment.
 */
export const QUOTE_SUBJECTS = ['import', 'freight', 'booking', 'export', 'clearing'] as const;
export type QuoteSubjectKind = (typeof QUOTE_SUBJECTS)[number];

export const QUOTE_STATUSES = ['open', 'paid'] as const;
export type QuoteStatus = (typeof QUOTE_STATUSES)[number];

/** A party to a quotation: a company by entityId, or anybody else by DID, always with a name to show. */
export class QuoteParty {
  @ApiProperty() name: string;
  @ApiPropertyOptional() entityId?: string;
  @ApiPropertyOptional() did?: string;
}

export class QuoteSubject {
  @ApiProperty({ enum: QUOTE_SUBJECTS }) kind: QuoteSubjectKind;
  @ApiProperty() id: string;
  /** What a person reads it as — IMP-004, FRT-012. */
  @ApiPropertyOptional() code?: string;
}

/** The proforma invoice, kept exactly as it was handed over, with the fingerprint of its bytes. */
export class QuoteProforma {
  @ApiProperty() fileName: string;
  @ApiProperty() contentType: string;
  @ApiProperty() size: number;
  /** sha256 of the bytes. Never called `hash`: the response mask strips that name at every depth. */
  @ApiProperty() fingerprint: string;
  @ApiPropertyOptional() addedBy?: string;
  @ApiPropertyOptional() addedByStaff?: boolean;
  @ApiProperty() addedAt: string;
}

/**
 * 2026-12-11 — WHAT ONE LINE OF A QUOTATION IS FOR (the clearing-agent plan, part 5, D5). A forwarder's quotation keeps its
 * own service fee apart from the disbursements it pays out on the trader's behalf: duty and taxes, the state's other levies
 * on an entry, port charges and storage, permits. Kept in no country's own names: a levy is named by the agent ("IDF",
 * "railway levy") in the label, so a nation's rules stay national.
 */
export const QUOTE_LINE_KINDS = ['agent_fee', 'duty_tax', 'levy', 'port_storage', 'permit', 'other'] as const;
export type QuoteLineKind = (typeof QUOTE_LINE_KINDS)[number];

/**
 * The official receipt for one line — the number on it, the file of it, or both. Never required (D5): a disbursement
 * without one says "no receipt" beside it and is never refused.
 */
export class QuoteReceipt {
  /** The receipt's own number — the customs or port payment slip. */
  @ApiPropertyOptional() reference?: string;
  /**
   * 2026-12-11 (R2) — the amount printed on the receipt, where whoever gave it said so: shown beside the line's own amount
   * only where the two differ. Never compared for anybody: a receipt for less than quoted is for the two parties to read.
   */
  @ApiPropertyOptional() amount?: number;
  @ApiPropertyOptional() fileName?: string;
  @ApiPropertyOptional() contentType?: string;
  @ApiPropertyOptional() size?: number;
  /** sha256 of the bytes. Never called `hash`: the response mask strips that name at every depth. */
  @ApiPropertyOptional() fingerprint?: string;
  @ApiPropertyOptional() addedBy?: string;
  @ApiPropertyOptional() addedByStaff?: boolean;
  @ApiProperty() addedAt: string;
}

/** One line of an itemised quotation: the agent's own fee, or a cost paid out for the trader. */
export class QuoteLine {
  @ApiProperty() lineId: string;
  @ApiProperty({ enum: QUOTE_LINE_KINDS }) kind: QuoteLineKind;
  /** The agent's own name for it — "IDF", "KPA storage, 4 days". Required for `other`. */
  @ApiPropertyOptional() label?: string;
  @ApiProperty() amount: number;
  @ApiPropertyOptional({ type: QuoteReceipt }) receipt?: QuoteReceipt;
}

/** One thing that happened to a quotation. Nothing is overwritten: a correction is a second line. */
export class QuoteEvent {
  @ApiProperty() at: string;
  /** Who did it — absent where SeeBuyGet staff acted for a party and the reader is not staff (2026-12-08): `byStaff` instead. */
  @ApiPropertyOptional() by?: string;
  @ApiPropertyOptional() byStaff?: boolean;
  @ApiProperty({ enum: ['quoted', 'requoted', 'proforma', 'receipt', 'agreed', 'paid', 'open'] }) what: 'quoted' | 'requoted' | 'proforma' | 'receipt' | 'agreed' | 'paid' | 'open';
  @ApiPropertyOptional() note?: string;
}

export class Quote {
  @ApiProperty() quoteId: string;
  @ApiProperty({ type: QuoteSubject }) subject: QuoteSubject;
  /** Who is asking to be paid — the agent, the carrier. */
  @ApiProperty({ type: QuoteParty }) issuer: QuoteParty;
  /** Who is asked to pay — the importer, the business. */
  @ApiProperty({ type: QuoteParty }) payer: QuoteParty;
  /** The whole figure — on an itemised quotation, the sum of its lines, never typed apart from them. */
  @ApiProperty() amount: number;
  /** 2026-12-11 — itemised (part 5): the agent's own fee apart from what it pays out, each line able to carry its receipt. */
  @ApiPropertyOptional({ type: [QuoteLine] }) lines?: QuoteLine[];
  /** Whatever currency the parties agreed in. Ours to show, never to convert. */
  @ApiProperty() currency: string;
  @ApiPropertyOptional() note?: string;
  /** Their own number for it — the quotation or invoice number on the proforma. */
  @ApiPropertyOptional() reference?: string;
  @ApiPropertyOptional({ type: QuoteProforma }) proforma?: QuoteProforma;
  /** The payer agreed to the figure. Not every quotation asks for it; a run's published price was agreed by booking. */
  @ApiPropertyOptional() agreedAt?: string;
  @ApiPropertyOptional() agreedBy?: string;
  @ApiPropertyOptional() agreedByStaff?: boolean;
  @ApiProperty({ enum: QUOTE_STATUSES }) status: QuoteStatus;
  @ApiPropertyOptional() paidAt?: string;
  @ApiPropertyOptional() paidBy?: string;
  @ApiPropertyOptional() paidByStaff?: boolean;
  /** The payment's own reference, as the person confirming it gave it — a bank or mobile-money transaction. */
  @ApiPropertyOptional() paidReference?: string;
  @ApiProperty({ type: [QuoteEvent] }) history: QuoteEvent[];
  @ApiProperty() createdAt: string;
  /** Every name on a quotation is absent where SeeBuyGet staff acted for a party and the reader is not staff (2026-12-08, import-shown.ts). */
  @ApiPropertyOptional() createdBy?: string;
  @ApiPropertyOptional() createdByStaff?: boolean;
}
