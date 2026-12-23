import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsNumber, IsOptional, IsString, MaxLength } from 'class-validator';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { ExchangeRatesService, type ExchangeRateList, type ExchangeRateView } from './exchange-rates.service';
import { staffOf } from './staff-of';

export class RateByHandDto {
  /** How many of the currency one US dollar buys. */
  @IsNumber() perBase!: number;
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
    return this.rates.propose(currency, dto.perBase, dto.reason, staffOf(actor, dto.by));
  }

  @Roles('operator')
  @Post(':currency/hand/approve')
  approve(@Param('currency') currency: string, @Body() dto: RateStaffDto, @Actor() actor: IntrospectionResult): ExchangeRateView {
    return this.rates.approve(currency, staffOf(actor, dto?.by));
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
