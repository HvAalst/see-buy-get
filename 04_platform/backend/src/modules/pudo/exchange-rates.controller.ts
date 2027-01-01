import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsNumber, IsOptional, IsString, Matches, MaxLength, ValidateNested } from 'class-validator';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { ExchangeRatesService, type ExchangeRateList, type ExchangeRateView } from './exchange-rates.service';
import { staffOf } from './staff-of';

/** 2027-01-01 — a rate as its source writes it: one `one` is so many `in` (1 EUR = 173.05 ETB). One of the two is the currency itself. */
export class QuotedRateDto {
  @ApiProperty() @IsString() @Matches(/^[A-Za-z]{3}$/) one!: string;
  @ApiProperty() @IsNumber() is!: number;
  @ApiProperty() @IsString() @Matches(/^[A-Za-z]{3}$/) in!: string;
}

export class RateByHandDto {
  /** How many of the currency one US dollar buys: this, or the figure as its source writes it. */
  @ApiPropertyOptional() @IsOptional() @IsNumber() perBase?: number;
  @ApiPropertyOptional({ type: QuotedRateDto }) @IsOptional() @ValidateNested() @Type(() => QuotedRateDto) quoted?: QuotedRateDto;
  /** Where the figure stands, so that whoever approves it reads it there too; and its address, where it has one. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) source?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) link?: string;
  /** The last day it is used (YYYY-MM-DD); the day after, the daily rate takes over by itself. Left out: until staff go back to the daily rate. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(10) until?: string;
  /** Why the daily rate does not serve: read by whoever approves it, and kept. */
  @IsString() @MaxLength(500) reason!: string;
  /** Who is at the keyboard, where the sign-in cannot say (a sandbox's shared key). */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class RateReasonDto {
  @IsString() @MaxLength(500) reason!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class RateStaffDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class ApproveRateDto extends RateStaffDto {
  /** When the rate that was looked at was asked for: another one in its place since is refused, and looked at first. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) askedAt?: string;
}

/**
 * 2026-12-24 — THE EXCHANGE RATES, FOR STAFF WHO KEEP THE MONEY (exchange-rates.service.ts): each reads and changes the money of the countries
 * they work in, and no other. A customer never reads this list: what they see is the rate on their own quote.
 */
@Controller('sbg/fx')
export class ExchangeRatesController {
  constructor(private readonly rates: ExchangeRatesService) {}

  /** Every currency's rate against the US dollar: in use, where from and of which day, the daily one beside one set by hand, and what waits. */
  @Roles('operator')
  @Get()
  list(@Actor() actor?: IntrospectionResult): ExchangeRateList {
    return this.rates.list(actor?.actorName ? staffOf(actor) : undefined);
  }

  /** Ask for a rate by hand, with why: in use once a different member of staff approves it. */
  @Roles('operator')
  @Post(':currency/hand')
  propose(@Param('currency') currency: string, @Body() dto: RateByHandDto, @Actor() actor: IntrospectionResult): ExchangeRateView {
    const { by, ...ask } = dto;
    return this.rates.propose(currency, ask, staffOf(actor, by));
  }

  @Roles('operator')
  @Post(':currency/hand/approve')
  approve(@Param('currency') currency: string, @Body() dto: ApproveRateDto, @Actor() actor: IntrospectionResult): ExchangeRateView {
    return this.rates.approve(currency, staffOf(actor, dto?.by), undefined, dto?.askedAt);
  }

  /** Decline it, or take your own back. */
  @Roles('operator')
  @Post(':currency/hand/decline')
  decline(@Param('currency') currency: string, @Body() dto: RateReasonDto, @Actor() actor: IntrospectionResult): ExchangeRateView {
    return this.rates.decline(currency, dto.reason, staffOf(actor, dto.by));
  }

  /** Go back to the daily rate. */
  @Roles('operator')
  @Post(':currency/daily')
  daily(@Param('currency') currency: string, @Body() dto: RateStaffDto, @Actor() actor: IntrospectionResult): ExchangeRateView {
    return this.rates.backToDaily(currency, staffOf(actor, dto?.by));
  }
}
