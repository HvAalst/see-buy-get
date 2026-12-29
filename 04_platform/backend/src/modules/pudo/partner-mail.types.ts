import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsString, MaxLength, MinLength } from 'class-validator';
import { MAIL_DESKS, type MailDesk } from '../../foundation/mail/mail.desks';
import type { SupportStatus } from './support.types';

/**
 * 2026-12-29 — THE EMAIL OF ITS COUNTRY, AS THE PARTNER THAT ANSWERS IT READS IT (partner-mail.service.ts). Whoever wrote is there by the
 * name their mail program gave, and an address that is not said whole: an answer goes through us, so nobody needs it. Of our own staff it
 * reads that SeeBuyGet wrote, never who.
 */

/** Who wrote one part of a conversation: whoever wrote to us, the partner's own people, or SeeBuyGet. */
export const MAIL_WRITERS = ['them', 'you', 'seebuyget'] as const;
export type MailWriter = (typeof MAIL_WRITERS)[number];

export class PartnerMailPart {
  @ApiProperty({ enum: MAIL_WRITERS }) who: MailWriter;
  @ApiPropertyOptional({ description: 'The colleague who wrote it.' }) by?: string;
  @ApiProperty() at: string;
  @ApiProperty() text: string;
  @ApiPropertyOptional({ type: [String], description: 'What was attached, by name: the files are not kept.' }) files?: string[];
  @ApiPropertyOptional({ description: 'More was written than is kept.' }) cut?: boolean;
  @ApiPropertyOptional({ description: 'Nothing confirms that this address sent it.' }) unconfirmed?: boolean;
  @ApiPropertyOptional({ description: 'It could not be sent yet.' }) notSent?: boolean;
}

export class PartnerMailView {
  @ApiProperty() reference: string;
  @ApiProperty({ enum: ['open', 'answered', 'closed'] }) status: SupportStatus;
  @ApiProperty({ enum: MAIL_DESKS as unknown as string[] }) desk: MailDesk;
  @ApiProperty() subject: string;
  @ApiProperty({ description: 'Whoever it is with: the name their mail program gave, else the address, not said whole.' }) name: string;
  @ApiProperty({ description: 'The address, not said whole.' }) address: string;
  @ApiProperty({ description: 'When somebody last wrote in it.' }) at: string;
  @ApiProperty({ type: [PartnerMailPart], description: 'Oldest first.' }) parts: PartnerMailPart[];
  @ApiProperty({ description: 'The partner answers it. Not so where it was passed on, or while the partner is on hold.' }) yours: boolean;
  @ApiPropertyOptional() passedOn?: { at: string; by: string; why: string };
  @ApiPropertyOptional({ description: 'Open: when an answer is due.' }) dueAt?: string;
  @ApiPropertyOptional() late?: boolean;
}

export class PartnerMailPerson {
  @ApiProperty() id: string;
  @ApiProperty({ enum: ['shop', 'hub', 'driver', 'fleet'] }) kind: 'shop' | 'hub' | 'driver' | 'fleet';
  @ApiProperty() name: string;
}

export class PartnerMailPage {
  @ApiProperty({ description: 'The addresses of its country are switched on.' }) on: boolean;
  @ApiPropertyOptional() support?: string;
  @ApiPropertyOptional() finance?: string;
  @ApiProperty({ description: 'The partner answers there now. Not so while it is on hold.' }) answers: boolean;
  @ApiProperty({ description: 'How many wait for the partner.' }) waiting: number;
  @ApiProperty({ type: [PartnerMailView], description: 'What waits first, whoever waits longest at the top; then what was last written in.' }) items: PartnerMailView[];
  @ApiProperty({ type: [PartnerMailPerson], description: 'Whom it may write to first: those it pays, who gave an email address.' }) people: PartnerMailPerson[];
  @ApiProperty() closesAfterDays: number;
  @ApiProperty() keptDays: number;
}

export class PartnerMailAnswerDto {
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(4000) text!: string;
}

export class PartnerMailPassOnDto {
  @ApiProperty() @IsString() @MaxLength(500) why!: string;
}

export class PartnerMailFirstDto {
  @ApiProperty({ description: 'Whom, by the id of the list.' }) @IsString() @MaxLength(200) to!: string;
  @ApiProperty({ enum: MAIL_DESKS as unknown as string[] }) @IsIn(MAIL_DESKS as unknown as string[]) desk!: MailDesk;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(120) subject!: string;
  @ApiProperty() @IsString() @MinLength(2) @MaxLength(4000) text!: string;
}
