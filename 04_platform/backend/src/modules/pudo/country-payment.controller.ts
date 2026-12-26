import { Body, Controller, Delete, Get, Param, Post, Put } from '@nestjs/common';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { CountryPaymentService } from './country-payment.service';
import { CountryPaymentCard, CountryPaymentCards, CountryPaymentDto, PayWayChooseDto, PayWayDto } from './country-payment.types';
import { staffOf } from './staff-of';

/** 2026-12-26 — PAYMENTS PER COUNTRY, on the staff console (country-payment.types.ts): each member of staff, the countries they work in. */
@Controller('sbg/country-payments')
export class CountryPaymentController {
  constructor(private readonly cards: CountryPaymentService) {}

  @Roles('operator')
  @Get()
  all(): CountryPaymentCards {
    return this.cards.all();
  }

  @Roles('operator')
  @Put(':country')
  set(@Param('country') country: string, @Body() dto: CountryPaymentDto, @Actor() actor: IntrospectionResult): CountryPaymentCard {
    return this.cards.setCard(country, dto, staffOf(actor, dto.by).name);
  }

  @Roles('operator')
  @Put(':country/ways/:wayId')
  setWay(@Param('country') country: string, @Param('wayId') wayId: string, @Body() dto: PayWayDto, @Actor() actor: IntrospectionResult): CountryPaymentCard {
    return this.cards.setWay(country, wayId, dto, staffOf(actor, dto.by).name);
  }

  @Roles('operator')
  @Delete(':country/ways/:wayId')
  removeWay(@Param('country') country: string, @Param('wayId') wayId: string, @Actor() actor: IntrospectionResult): CountryPaymentCard {
    return this.cards.removeWay(country, wayId, staffOf(actor).name);
  }

  @Roles('operator')
  @Post(':country/ways/:wayId/choice')
  choose(@Param('country') country: string, @Param('wayId') wayId: string, @Body() dto: PayWayChooseDto, @Actor() actor: IntrospectionResult): CountryPaymentCard {
    return this.cards.choose(country, wayId, dto.on, dto.reason, staffOf(actor, dto.by).name);
  }
}
