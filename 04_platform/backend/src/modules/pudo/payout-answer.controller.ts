import { Body, Controller, Get, Header, HttpCode, Param, Post } from '@nestjs/common';
import { ApiOkResponse } from '@nestjs/swagger';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import type { Signer } from '../../foundation/entity/same-person';
import { PayoutAnswerService } from './payout-answer.service';
import { PayoutAnswerDto, PayoutNotDto, PayoutSaid, PayoutSecondDto, PayoutSheet, PayoutWaits } from './payout-answer.types';
import { staffOf } from './staff-of';

/** WHAT BECAME OF A PAYMENT, SAID BY ONE OF US (payout-answer.types.ts): for staff who keep the money, of the country that pays. */
@Controller('sbg')
export class PayoutAnswerController {
  constructor(private readonly desk: PayoutAnswerService) {}

  @Roles('operator')
  @Get('payout-answers')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: PayoutWaits })
  waits(@Actor() actor: IntrospectionResult): PayoutWaits {
    return { waits: this.desk.waits(readerOf(actor)) };
  }

  @Roles('operator')
  @Get('payouts/:payoutId/answer')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: PayoutSheet })
  sheet(@Param('payoutId') payoutId: string, @Actor() actor: IntrospectionResult): PayoutSheet {
    return this.desk.sheet(payoutId, readerOf(actor));
  }

  @Roles('operator')
  @Post('payouts/:payoutId/answer')
  @HttpCode(200)
  @ApiOkResponse({ type: PayoutSaid })
  say(@Param('payoutId') payoutId: string, @Body() dto: PayoutAnswerDto, @Actor() actor: IntrospectionResult): PayoutSaid {
    return this.desk.say(payoutId, dto, staffOf(actor, dto.by));
  }

  @Roles('operator')
  @Post('payouts/:payoutId/answer/second')
  @HttpCode(200)
  @ApiOkResponse({ type: PayoutSaid })
  second(@Param('payoutId') payoutId: string, @Body() dto: PayoutSecondDto, @Actor() actor: IntrospectionResult): PayoutSaid {
    return this.desk.second(payoutId, dto, staffOf(actor, dto.by));
  }

  @Roles('operator')
  @Post('payouts/:payoutId/answer/not')
  @HttpCode(200)
  @ApiOkResponse({ type: PayoutSaid })
  notThis(@Param('payoutId') payoutId: string, @Body() dto: PayoutNotDto, @Actor() actor: IntrospectionResult): PayoutSaid {
    return this.desk.notThis(payoutId, dto.at, dto.why, staffOf(actor, dto.by));
  }
}

/** Who reads, where a sign-in says it. */
function readerOf(actor: IntrospectionResult): Signer | undefined {
  try {
    return staffOf(actor);
  } catch {
    return undefined;
  }
}
