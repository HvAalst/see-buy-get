import { Body, Controller, Get, Header, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiOkResponse, ApiQuery } from '@nestjs/swagger';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import type { Signer } from '../../foundation/entity/same-person';
import { HandCreditService } from './hand-credit.service';
import { HandBackDto, HandCreditDto, HandDone, HandFound, HandHeldDto, HandList, HandNotDto, HandReach, HandReceiptDto, HandReceiptView, HandReturnDto, HandSecondDto, HandSheet, HandStatementDto } from './hand-credit.types';
import { staffOf } from './staff-of';

/** MONEY CREDITED ON OUR WORD (hand-credit.types.ts): for staff who work with money, in the countries whose money it is. */
@Controller('sbg')
export class HandCreditController {
  constructor(private readonly desk: HandCreditService) {}

  @Roles('operator')
  @Get('hand-credits')
  @ApiOkResponse({ type: HandList })
  list(@Actor() actor: IntrospectionResult): HandList {
    return this.desk.list(readerOf(actor));
  }

  @Roles('operator')
  @Get('hand-credits/:id')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: HandSheet })
  sheet(@Param('id') id: string, @Actor() actor: IntrospectionResult): HandSheet {
    return this.desk.sheet(id, actor, readerOf(actor));
  }

  @Roles('operator')
  @Get('hand-credits/:id/find')
  @ApiQuery({ name: 'q', required: false })
  @ApiOkResponse({ type: HandFound })
  find(@Param('id') id: string, @Query('q') q: string | undefined, @Actor() actor: IntrospectionResult): HandFound {
    return { items: this.desk.find(id, q, actor) };
  }

  /** The number of the shop, asked when somebody presses to call it. */
  @Roles('operator')
  @Get('hand-credits/:id/reach')
  @Header('Cache-Control', 'private, no-store')
  @ApiQuery({ name: 'shop', required: true })
  @ApiOkResponse({ type: HandReach })
  reach(@Param('id') id: string, @Query('shop') shop: string | undefined, @Actor() actor: IntrospectionResult): HandReach {
    return this.desk.reach(id, shop, actor, actor?.did ?? actor?.sub ?? 'operator');
  }

  /** The number they read from their receipt: the same as the payment's or not, and never what it is. */
  @Roles('operator')
  @Post('hand-credits/:id/receipt')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: HandReceiptView })
  receipt(@Param('id') id: string, @Body() dto: HandReceiptDto): HandReceiptView {
    return { same: this.desk.sameReceipt(id, dto.receipt) };
  }

  @Roles('operator')
  @Post('hand-credits/:id/credit')
  @HttpCode(200)
  @ApiOkResponse({ type: HandDone })
  credit(@Param('id') id: string, @Body() dto: HandCreditDto, @Actor() actor: IntrospectionResult): HandDone {
    return this.desk.credit(id, dto, staffOf(actor, dto.by));
  }

  @Roles('operator')
  @Post('hand-credits/:id/return')
  @HttpCode(200)
  @ApiOkResponse({ type: HandDone })
  sendBack(@Param('id') id: string, @Body() dto: HandReturnDto, @Actor() actor: IntrospectionResult): HandDone {
    return this.desk.sendBack(id, dto.receipt, dto.why, staffOf(actor, dto.by));
  }

  @Roles('operator')
  @Post('hand-credits/:id/statement')
  @HttpCode(200)
  @ApiOkResponse({ type: HandDone })
  statement(@Param('id') id: string, @Body() dto: HandStatementDto, @Actor() actor: IntrospectionResult): HandDone {
    return this.desk.fromStatement(id, dto.receipt, dto.amount, dto.why, staffOf(actor, dto.by));
  }

  @Roles('operator')
  @Post('hand-credits/:id/held')
  @HttpCode(200)
  @ApiOkResponse({ type: HandDone })
  held(@Param('id') id: string, @Body() dto: HandHeldDto, @Actor() actor: IntrospectionResult): HandDone {
    return this.desk.fromHeld(id, dto.why, staffOf(actor, dto.by));
  }

  @Roles('operator')
  @Post('hand-credits/:id/second')
  @HttpCode(200)
  @ApiOkResponse({ type: HandDone })
  second(@Param('id') id: string, @Body() dto: HandSecondDto, @Actor() actor: IntrospectionResult): HandDone {
    return this.desk.second(id, dto.at, staffOf(actor, dto.by));
  }

  @Roles('operator')
  @Post('hand-credits/:id/not')
  @HttpCode(200)
  @ApiOkResponse({ type: HandDone })
  notThis(@Param('id') id: string, @Body() dto: HandNotDto, @Actor() actor: IntrospectionResult): HandDone {
    return this.desk.notThis(id, dto.at, dto.reason, staffOf(actor, dto.by));
  }

  @Roles('operator')
  @Post('hand-credits/:id/back')
  @HttpCode(200)
  @ApiOkResponse({ type: HandDone })
  takeBack(@Param('id') id: string, @Body() dto: HandBackDto, @Actor() actor: IntrospectionResult): HandDone {
    return this.desk.takeBack(id, dto.reason, staffOf(actor, dto.by));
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
