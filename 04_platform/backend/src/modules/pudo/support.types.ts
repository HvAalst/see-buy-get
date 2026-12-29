import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, Matches, MaxLength, MinLength } from 'class-validator';
import { MAIL_DESKS, type MailDesk } from '../../foundation/mail/mail.desks';

/**
 * WRITING TO US (the user, 2026-10-22): "direct message field that is sorted by category by the system for sbg staff.
 * User selects what type of issue they have and ultimately the chatbot will ingest a message for staff. They will have
 * to leave their email."
 *
 * The person picks what it is about from these; staff read them sorted by it, what cannot wait first. A chatbot that
 * takes the message later fills the same three things — what it is about, the words, the address to answer.
 *
 * 2026-12-29 — AND BY EMAIL, to a country's own address (country-mail.service.ts): the same messages, in the same place. Where a partner
 * stands in for us in that country it answers them in its own app (partner-mail.service.ts), in our name and from our address; our staff read
 * every one of them, and step in where it has not answered after one working day or passes one on. What is written from the help inside an
 * app stays with us, everywhere: whoever has something to say about a partner says it there.
 */
export const SUPPORT_CATEGORIES = ['sign-in', 'parcel', 'damage', 'money', 'joining', 'business', 'safety', 'privacy', 'other'] as const;
export type SupportCategory = (typeof SUPPORT_CATEGORIES)[number];

/** Staff read these first, whatever their age: somebody may be at risk, or an account in the wrong hands. */
export const URGENT_CATEGORIES: readonly SupportCategory[] = ['safety'];

/** Where a message was written from: the app the person was in (its Help), or the front door. */
export const SUPPORT_FROM = ['home', 'send', 'agent', 'driver', 'mdp', 'vendor', 'fleet', 'business', 'partner'] as const;

export type SupportStatus = 'open' | 'answered' | 'closed';

/** A message as written, in the person's words. */
export class SupportMessageDto {
  @ApiProperty({ enum: SUPPORT_CATEGORIES }) @IsIn(SUPPORT_CATEGORIES as unknown as string[]) category!: SupportCategory;
  /** The address the answer goes to. Required: it is the only way back to them. */
  @IsString() @MaxLength(254) email!: string;
  @IsString() @MinLength(10) @MaxLength(2000) message!: string;
  /** The help article it was written from, when it was. */
  @IsOptional() @IsString() @MaxLength(80) @Matches(/^[a-z0-9-]+$/) about?: string;
  @ApiPropertyOptional({ enum: SUPPORT_FROM }) @IsOptional() @IsIn(SUPPORT_FROM as unknown as string[]) from?: (typeof SUPPORT_FROM)[number];
  /** The language the page was in, so an answer can be written in it. */
  @IsOptional() @IsString() @MaxLength(12) locale?: string;
  /** Left empty by people. A form-filling machine fills every field it finds: what it sends is thanked for and dropped. */
  @IsOptional() @IsString() @MaxLength(200) website?: string;
}

export class SupportAnswerDto {
  @IsString() @MinLength(2) @MaxLength(4000) text!: string;
}

/** The person is thanked with this: what to quote if they write again. */
export class SupportReceivedView {
  reference!: string;
}

/** What the sender wrote after their first message, each time by answering ours. */
export class SupportReplyView {
  at!: string;
  text!: string;
  /** What was attached, by name: the files themselves are not kept. */
  @ApiPropertyOptional({ type: [String] }) files?: string[];
  /** More was written than is kept. */
  @ApiPropertyOptional() cut?: boolean;
  /** Nothing confirms that this address sent it. */
  @ApiPropertyOptional() unconfirmed?: boolean;
}

/** Who answers a message now: our staff, or the partner that stands in for us in the country it was sent to. */
export class SupportTurn {
  @ApiProperty({ enum: ['staff', 'partner'] }) kind!: 'staff' | 'partner';
  @ApiPropertyOptional() entityId?: string;
  @ApiPropertyOptional() name?: string;
}

export class SupportPassedOn {
  at!: string;
  by!: string;
  why!: string;
}

export class SupportAnswerView {
  by!: string;
  /** Written by the partner's people, and by the partner of this name. Absent: by our staff. */
  @ApiPropertyOptional() partner?: string;
  at!: string;
  text!: string;
  /** It left by email. False: it waits in the outbox (no mail provider wired yet), or could not be handed over. */
  mailed!: boolean;
}

export class SupportMessageView {
  reference!: string;
  @ApiProperty({ enum: SUPPORT_CATEGORIES }) category!: SupportCategory;
  email!: string;
  message!: string;
  @ApiPropertyOptional() about?: string;
  @ApiPropertyOptional({ enum: SUPPORT_FROM }) from?: string;
  @ApiPropertyOptional() locale?: string;
  at!: string;
  @ApiProperty({ enum: ['open', 'answered', 'closed'] }) status!: SupportStatus;
  /** Somebody may be at risk: read first. */
  urgent!: boolean;
  @ApiProperty({ type: [SupportAnswerView] }) answers!: SupportAnswerView[];
  @ApiPropertyOptional() closedAt?: string;
  @ApiPropertyOptional() closedBy?: string;
  /** How many other messages from the same address are open: one person writing three times is one person. */
  others!: number;
  /** `mail`: it came to a country's address, or was sent from one. */
  @ApiProperty({ enum: ['app', 'mail'] }) via!: 'app' | 'mail';
  @ApiPropertyOptional() country?: string;
  @ApiPropertyOptional({ enum: MAIL_DESKS as unknown as string[] }) desk?: MailDesk;
  @ApiPropertyOptional() subject?: string;
  /** The name the sender's mail program gave. */
  @ApiPropertyOptional() name?: string;
  @ApiPropertyOptional({ type: [String] }) files?: string[];
  @ApiPropertyOptional() cut?: boolean;
  @ApiPropertyOptional() unconfirmed?: boolean;
  /** We wrote first: `message` is empty, and the first answer is what was written. */
  @ApiPropertyOptional() startedByUs?: boolean;
  @ApiProperty({ type: [SupportReplyView] }) replies!: SupportReplyView[];
  @ApiProperty({ type: SupportTurn }) turn!: SupportTurn;
  @ApiPropertyOptional({ type: SupportPassedOn }) passedOn?: SupportPassedOn;
  /** Open, and by email: when an answer is due, one working day of that country after they last wrote. And whether that is over. */
  @ApiPropertyOptional() dueAt?: string;
  @ApiPropertyOptional() late?: boolean;
}

export class SupportCategoryCount {
  @ApiProperty({ enum: SUPPORT_CATEGORIES }) category!: SupportCategory;
  open!: number;
}

export class SupportInboxView {
  /** The status read: open (the default), answered or closed. */
  @ApiProperty({ enum: ['open', 'answered', 'closed'] }) status!: SupportStatus;
  /** Open messages per category — every category, nought included, so the sorting is always there to read. */
  @ApiProperty({ type: [SupportCategoryCount] }) counts!: SupportCategoryCount[];
  /** Urgent first, then oldest first: whoever has waited longest is answered next. */
  @ApiProperty({ type: [SupportMessageView] }) items!: SupportMessageView[];
  /** A closed message and the person's address are kept this many days after closing, then deleted. */
  keptDays!: number;
}
