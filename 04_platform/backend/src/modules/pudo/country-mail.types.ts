import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

/**
 * 2026-12-29 — A COUNTRY'S OWN MAIL ADDRESSES, as our administrators set them up (country-mail.service.ts; foundation/mail/mail.desks.ts
 * says what leaves from them).
 */

/** `off` — not tried yet, or switched off · `testing` — a test was sent and an answer to it is waited for · `ready` — both came back · `on`. */
export const COUNTRY_MAIL_STATES = ['off', 'testing', 'ready', 'on'] as const;
export type CountryMailState = (typeof COUNTRY_MAIL_STATES)[number];

export class CountryMailTry {
  @ApiProperty({ enum: ['support', 'finance'] }) desk: 'support' | 'finance';
  @ApiProperty() address: string;
  @ApiProperty({ description: 'The provider took an email from this address.' }) sent: boolean;
  @ApiPropertyOptional({ description: 'When an answer to it arrived here: what is sent to this address reaches us.' }) cameAt?: string;
}

export class CountryMailRow {
  @ApiProperty() country: string;
  @ApiProperty() name: string;
  @ApiProperty({ enum: COUNTRY_MAIL_STATES }) state: CountryMailState;
  @ApiProperty() support: string;
  @ApiProperty() finance: string;
  @ApiPropertyOptional({ description: 'The partner that answers there. Absent: our own staff do.' }) partner?: string;
  @ApiPropertyOptional() testedAt?: string;
  @ApiPropertyOptional() testedBy?: string;
  @ApiPropertyOptional({ type: [CountryMailTry] }) tries?: CountryMailTry[];
  @ApiPropertyOptional() onSince?: string;
  @ApiPropertyOptional() onBy?: string;
  @ApiPropertyOptional({ description: 'Since then the provider does not send from this address any more, and its emails leave from our own.' }) notTakenSince?: string;
  @ApiPropertyOptional({ description: 'The last email that arrived there.' }) lastAt?: string;
  @ApiProperty({ description: 'Automatic emails that arrived there and were not kept.' }) automatic: number;
}

export class CountryMailPage {
  @ApiProperty({ description: 'The domain the addresses stand under.' }) domain: string;
  @ApiProperty({ description: 'It is one set aside for examples: nothing can be sent from it.' }) placeholder: boolean;
  @ApiProperty({ description: 'The key an incoming email is signed with is set on this server.' }) listening: boolean;
  @ApiProperty({ type: [CountryMailRow] }) items: CountryMailRow[];
}

export class SwitchCountryMailDto {
  @ApiProperty() @IsBoolean() on!: boolean;
}

/** What became of an email handed in: the program that hands it in turns it away at the door where it is for nobody. */
export class IncomingMailAnswer {
  @ApiProperty() ok: boolean;
  @ApiPropertyOptional({ enum: ['nobody'] }) refuse?: 'nobody';
}
