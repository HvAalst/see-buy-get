import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateNested } from 'class-validator';
import { BANK_FILE_KINDS, type BankFileKind } from './bank-file';

/**
 * 2026-12-29 — A PARTNER'S OWN ACCOUNT FOR SEEBUYGET MONEY, AND ITS LINES (the owner: "We will demand a dedicated bank account so we can
 * track on the payments"; decided: read only, for every partner that stands in for us). The account stays the partner's: we read what it
 * sends us and pay nothing from it. `partner-account.service.ts` keeps the account, `partner-bank.service.ts` its files and lines.
 */

/* ---------------------------------------------------------------------------------- the account -- */

/** needed: it stands in for us and does not start without one; optional: a carrier that sells its own trips; off: its country turned it off. */
export const ACCOUNT_WANTED = ['needed', 'optional', 'off'] as const;
export type AccountWanted = (typeof ACCOUNT_WANTED)[number];

export class PartnerAccountShown {
  @ApiProperty() accountId: string;
  @ApiProperty() bankName: string;
  @ApiProperty() holder: string;
  /** The last four characters of its number: all the partner's own app ever shows. */
  @ApiProperty() ends: string;
  @ApiProperty() currency: string;
  @ApiProperty() givenAt: string;
  /** Who of the company gave it, by name. */
  @ApiProperty() givenBy: string;
  @ApiPropertyOptional() confirmedAt?: string;
  @ApiPropertyOptional({ description: '2027-01-01 — who agreed for the company to what the account is for, as they wrote their name.' }) agreedBy?: string;
  @ApiPropertyOptional() agreedAt?: string;
}

export class PartnerAccountTurnedDown {
  @ApiProperty() bankName: string;
  @ApiProperty() ends: string;
  @ApiProperty() at: string;
  @ApiProperty() reason: string;
}

/** As the partner's own people read it. */
export class PartnerAccountView {
  @ApiProperty({ enum: ACCOUNT_WANTED }) wanted: AccountWanted;
  /** The money the account has to be in: the partner's own. */
  @ApiProperty() currency: string;
  /** The account in use: given by the company, and confirmed by two of our staff. */
  @ApiPropertyOptional({ type: PartnerAccountShown }) current?: PartnerAccountShown;
  /** One given and being checked: the first, or one that will take the place of the one in use. */
  @ApiPropertyOptional({ type: PartnerAccountShown }) waiting?: PartnerAccountShown;
  /** The last one given was not right, and why: until another is given. */
  @ApiPropertyOptional({ type: PartnerAccountTurnedDown }) turnedDown?: PartnerAccountTurnedDown;
}

/** As our staff read it, to lay beside the bank's letter. */
export class PartnerAccountChecked extends PartnerAccountShown {
  @ApiProperty({ description: 'The whole number.' }) number: string;
  @ApiProperty({ description: 'The statement or letter of its bank, among the company’s papers.' }) documentId: string;
  @ApiPropertyOptional({ description: 'The last three digits of the number whoever agreed wrote: the number they sign in with.' }) agreedEnds?: string;
  @ApiPropertyOptional({ description: 'The first of our staff who said that it is right.' }) firstBy?: string;
  @ApiPropertyOptional() firstAt?: string;
  @ApiPropertyOptional({ description: '…and that is whoever reads this: a different member of staff confirms.' }) firstMine?: boolean;
  @ApiPropertyOptional({ description: '2026-12-31 — both the first and whoever reads this look after this partner: somebody else confirms.' }) bothContacts?: boolean;
  @ApiPropertyOptional({ description: 'Another partner that uses this number too.' }) alsoOf?: string;
}

export const ACCOUNT_EVENTS = ['given', 'first', 'confirmed', 'turned_down'] as const;
export class PartnerAccountEvent {
  @ApiProperty() at: string;
  @ApiProperty() by: string;
  @ApiProperty({ enum: ACCOUNT_EVENTS }) what: (typeof ACCOUNT_EVENTS)[number];
  @ApiProperty() ends: string;
  @ApiPropertyOptional() reason?: string;
}

/** As our staff read it: the money role of its country. */
export class PartnerAccountStaffView {
  @ApiProperty() entityId: string;
  @ApiProperty() name: string;
  @ApiProperty() country: string;
  @ApiPropertyOptional({ description: 'Its name as registered: whose name should stand on the account.' }) legalName?: string;
  @ApiProperty({ enum: ACCOUNT_WANTED }) wanted: AccountWanted;
  @ApiProperty() currency: string;
  @ApiPropertyOptional({ type: PartnerAccountChecked }) current?: PartnerAccountChecked;
  @ApiPropertyOptional({ type: PartnerAccountChecked }) waiting?: PartnerAccountChecked;
  @ApiPropertyOptional({ type: PartnerAccountTurnedDown }) turnedDown?: PartnerAccountTurnedDown;
  @ApiProperty({ type: [PartnerAccountEvent] }) history: PartnerAccountEvent[];
}

export class GivePartnerAccountDto {
  @IsString() @MinLength(2) @MaxLength(80) bankName!: string;
  @IsString() @MinLength(2) @MaxLength(120) holder!: string;
  @IsString() @MinLength(5) @MaxLength(42) number!: string;
  /** The bank's letter, or a statement with the name and the number on it: a PDF or a photograph, as a data URL. */
  @IsString() @MinLength(20) letter!: string;
  /** The company's yes: only for this money, read by us, never paid from by us but with its own key. */
  @IsBoolean() agreed!: boolean;
  /** 2027-01-01 — the owner: "more than a tick … write your name and phone number … timestamped". Who agrees, as they write their name. */
  @IsString() @MaxLength(120) signedName!: string;
  /** The number they sign in with: it says that it is the person who is signed in. */
  @IsString() @MaxLength(24) signedPhone!: string;
  /** Which wording they read, by its day. */
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) terms!: string;
}

export class DecidePartnerAccountDto {
  @IsString() @MaxLength(60) accountId!: string;
  @IsBoolean() right!: boolean;
  @IsOptional() @IsString() @MaxLength(300) reason?: string;
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}

/* ------------------------------------------------------------------------------------ its lines -- */

/** What a line can be, as the partner says it. */
export const LINE_MEANINGS = ['provider', 'cash', 'seebuyget', 'hands', 'costs', 'own', 'wrong', 'other'] as const;
export type LineMeaning = (typeof LINE_MEANINGS)[number];
/** The ones that say nothing without a word beside them. */
export const MEANING_NEEDS_NOTE: ReadonlySet<LineMeaning> = new Set<LineMeaning>(['wrong', 'other']);

/** What our own books know a line as: a sender's payment, one given back, a payout to a hand, a week our company paid. */
export const LINE_MATCHES = ['payment', 'given_back', 'payout', 'week'] as const;
export type LineMatchKind = (typeof LINE_MATCHES)[number];

export class BankLineMatch {
  @ApiProperty({ enum: LINE_MATCHES }) to: LineMatchKind;
  @ApiProperty({ description: 'The parcel, the payout or the transfer it is, by its reference.' }) reference: string;
  @ApiPropertyOptional({ description: 'The hand paid, or the company of ours that paid, by name.' }) name?: string;
  @ApiPropertyOptional({ description: 'A test payment: no real money moved.' }) test?: boolean;
}

export class BankLineAsked {
  @ApiProperty() question: string;
  @ApiProperty() at: string;
  @ApiPropertyOptional({ description: 'Who of our staff asked: read by staff alone.' }) by?: string;
}

export const LINE_STATES = ['known', 'said', 'open'] as const;
export type LineState = (typeof LINE_STATES)[number];

export class BankLineView {
  @ApiProperty() lineId: string;
  @ApiProperty() day: string;
  @ApiProperty({ description: 'Above zero: into the account; below: out of it.' }) amount: number;
  @ApiProperty() text: string;
  @ApiPropertyOptional() who?: string;
  @ApiProperty({ enum: LINE_STATES }) state: LineState;
  @ApiPropertyOptional({ type: BankLineMatch }) match?: BankLineMatch;
  @ApiPropertyOptional({ enum: LINE_MEANINGS }) as?: LineMeaning;
  @ApiPropertyOptional() note?: string;
  @ApiPropertyOptional() saidBy?: string;
  @ApiPropertyOptional() saidAt?: string;
  @ApiPropertyOptional({ enum: LINE_MEANINGS, description: 'What it looks like, for a line nobody explained: one tap says so.' }) looksLike?: LineMeaning;
  @ApiPropertyOptional({ type: BankLineAsked, description: 'Our staff want to know more.' }) asked?: BankLineAsked;
}

export class BankFileView {
  @ApiProperty() fileId: string;
  @ApiProperty() name: string;
  @ApiProperty({ enum: BANK_FILE_KINDS }) kind: BankFileKind;
  @ApiProperty() at: string;
  @ApiProperty() by: string;
  @ApiPropertyOptional() from?: string;
  @ApiPropertyOptional() to?: string;
  @ApiProperty({ description: 'The new lines it brought.' }) lines: number;
  @ApiPropertyOptional() opening?: number;
  @ApiPropertyOptional() closing?: number;
}

/** Between two files the account held another amount: some days are missing. */
export class BankGap {
  @ApiProperty() after: string;
  @ApiProperty() before: string;
  @ApiProperty() held: number;
  @ApiProperty() then: number;
}

/** A payment our books say went over this account, on a day a file covers, with no line for it. */
export class BankNotSeen {
  @ApiProperty() day: string;
  @ApiProperty() amount: number;
  @ApiProperty({ type: BankLineMatch }) match: BankLineMatch;
}

export class BankTotals {
  @ApiProperty() in: number;
  @ApiProperty() out: number;
  @ApiProperty() lines: number;
  @ApiProperty() known: number;
  @ApiProperty() said: number;
  @ApiProperty() open: number;
  @ApiProperty({ description: 'What senders paid through the payment provider in these days, less what went back.' }) throughProvider: number;
  @ApiProperty({ description: '…and what arrived from it.' }) fromProvider: number;
}

/** What the account shows: as the partner's own people and our staff read it. */
export class PartnerBankView {
  @ApiProperty() currency: string;
  @ApiProperty({ type: [BankFileView] }) files: BankFileView[];
  @ApiPropertyOptional() from?: string;
  @ApiPropertyOptional({ description: 'The last day a file covers.' }) to?: string;
  @ApiProperty({ type: BankTotals }) totals: BankTotals;
  @ApiProperty({ type: [BankLineView], description: 'What nobody explained, or our staff asked about, oldest first.' }) open: BankLineView[];
  @ApiProperty({ type: [BankLineView], description: 'The rest, newest first.' }) lines: BankLineView[];
  @ApiProperty({ description: 'How many of the rest there are in all.' }) linesAll: number;
  @ApiProperty({ type: [BankNotSeen] }) notSeen: BankNotSeen[];
  @ApiProperty({ type: [BankGap] }) gaps: BankGap[];
  @ApiPropertyOptional({ description: 'A file is wanted: since when.' }) fileDueSince?: string;
  @ApiProperty({ description: 'A line is taken off this many months after its day.' }) keptMonths: number;
}

export class PartnerBankPage {
  @ApiProperty({ type: PartnerAccountView }) account: PartnerAccountView;
  @ApiPropertyOptional({ type: PartnerBankView }) bank?: PartnerBankView;
}
/** 2027-01-01 — somebody else of ours who keeps the money of its country, and so can be the second person for its account or its key. */
export class PartnerMoneyColleague {
  @ApiProperty() name: string;
  @ApiPropertyOptional({ description: 'Looks after this partner: of the two who say that its account is right, one at least does not.' }) contact?: boolean;
}

export class PartnerBankStaffPage {
  @ApiProperty({ type: PartnerAccountStaffView }) account: PartnerAccountStaffView;
  @ApiPropertyOptional({ type: [PartnerMoneyColleague], description: 'Who else can be the second person. Absent where this server does not know its staff.' }) colleagues?: PartnerMoneyColleague[];
  @ApiPropertyOptional({ description: 'Whoever reads this looks after the partner.' }) readerIsContact?: boolean;
  @ApiPropertyOptional({ type: PartnerBankView }) bank?: PartnerBankView;
}

export class BankColumnsDto {
  @IsInt() @Min(0) @Max(200) heading!: number;
  @IsInt() @Min(0) @Max(200) day!: number;
  @IsOptional() @IsInt() @Min(0) @Max(200) amount?: number;
  @IsOptional() @IsInt() @Min(0) @Max(200) in?: number;
  @IsOptional() @IsInt() @Min(0) @Max(200) out?: number;
  @IsOptional() @IsInt() @Min(0) @Max(200) text?: number;
}

export class BankFileDto {
  @IsString() @MinLength(1) @MaxLength(160) name!: string;
  /** The file's bytes, base64. */
  @IsString() @MinLength(1) file!: string;
  @IsOptional() @ValidateNested() @Type(() => BankColumnsDto) columns?: BankColumnsDto;
  /** Left out or false: only read, nothing kept. */
  @IsOptional() @IsBoolean() keep?: boolean;
}

export class BankTableQuestion {
  @ApiProperty() heading: number;
  @ApiProperty({ type: [String] }) headings: string[];
  @ApiProperty({ type: 'array', items: { type: 'array', items: { type: 'string' } } }) examples: string[][];
}

/** What a file says, before it is kept — or that the person has to say which column is which. */
export class BankFileRead {
  @ApiProperty() kept: boolean;
  @ApiPropertyOptional({ type: BankTableQuestion }) question?: BankTableQuestion;
  @ApiPropertyOptional({ enum: BANK_FILE_KINDS }) kind?: BankFileKind;
  @ApiPropertyOptional() from?: string;
  @ApiPropertyOptional() to?: string;
  @ApiPropertyOptional() lines?: number;
  @ApiPropertyOptional({ description: 'Of them, the ones not read before.' }) fresh?: number;
  @ApiPropertyOptional({ description: '…and of those, the ones our books know.' }) known?: number;
  @ApiPropertyOptional({ description: 'Rows with a figure for a day that could not be read.' }) unread?: number;
  @ApiPropertyOptional() in?: number;
  @ApiPropertyOptional() out?: number;
  @ApiPropertyOptional() closing?: number;
  @ApiPropertyOptional({ type: [BankLineView], description: 'The first few, as read: so somebody sees that it is right.' }) first?: BankLineView[];
}

export class ExplainLinesDto {
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(500) @IsString({ each: true }) @MaxLength(60, { each: true }) lineIds!: string[];
  @IsIn(LINE_MEANINGS) as!: LineMeaning;
  @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class AskLineDto {
  @IsString() @MinLength(3) @MaxLength(300) question!: string;
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export const ACCOUNT_STATES = ['none', 'first', 'second', 'confirmed', 'turned_down'] as const;
export type AccountState = (typeof ACCOUNT_STATES)[number];

/** One partner in the console's list: where its account stands, and what in it needs somebody. */
export class PartnerAccountRow {
  @ApiProperty() entityId: string;
  @ApiProperty() name: string;
  @ApiProperty() country: string;
  @ApiProperty({ enum: ACCOUNT_WANTED }) wanted: AccountWanted;
  @ApiProperty({ enum: ACCOUNT_STATES }) state: AccountState;
  @ApiPropertyOptional() bankName?: string;
  @ApiPropertyOptional() ends?: string;
  @ApiPropertyOptional({ description: 'The last day a file covers.' }) to?: string;
  @ApiPropertyOptional() lastFileAt?: string;
  @ApiPropertyOptional() fileDueSince?: string;
  @ApiProperty() open: number;
  @ApiProperty() notSeen: number;
  @ApiPropertyOptional({ description: '2026-12-31 — a live payment key waits for somebody to switch it on.' }) keyWaits?: boolean;
}
export class PartnerAccountRows {
  @ApiProperty({ type: [PartnerAccountRow] }) items: PartnerAccountRow[];
}
