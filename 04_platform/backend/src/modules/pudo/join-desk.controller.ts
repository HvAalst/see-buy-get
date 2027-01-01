import { Body, Controller, Get, Header, HttpCode, Param, Post } from '@nestjs/common';
import { ApiOkResponse } from '@nestjs/swagger';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import type { Signer } from '../../foundation/entity/same-person';
import { JoinDeskService } from './join-desk.service';
import { JoinBackDto, JoinDone, JoinLetInDto, JoinList, JoinNumberDto, JoinNumberView, JoinSecondDto, JoinSheet } from './join-desk.types';
import { staffOf } from './staff-of';

/** LETTING A SHOP, A HUB OR A DRIVER IN (join-desk.types.ts): for staff who check people, in that one's country. Its photos stay behind their own doors. */
@Controller('sbg')
export class JoinDeskController {
  constructor(private readonly desk: JoinDeskService) {}

  @Roles('operator')
  @Get('joining')
  @ApiOkResponse({ type: JoinList })
  list(@Actor() actor: IntrospectionResult): JoinList {
    return { items: this.desk.list(readerOf(actor)) };
  }

  @Roles('operator')
  @Get('joining/:who')
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: JoinSheet })
  sheet(@Param('who') who: string, @Actor() actor: IntrospectionResult): JoinSheet {
    return this.desk.sheet(who, readerOf(actor));
  }

  /** The last signs of the number on the card, held against the one on record: the same or not, and never the number itself. */
  @Roles('operator')
  @Post('joining/:who/number')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  @ApiOkResponse({ type: JoinNumberView })
  number(@Param('who') who: string, @Body() dto: JoinNumberDto, @Actor() actor: IntrospectionResult): JoinNumberView {
    return { same: this.desk.sameNumber(who, dto.end, staffOf(actor)) };
  }

  @Roles('operator')
  @Post('joining/:who/let-in')
  @HttpCode(200)
  @ApiOkResponse({ type: JoinDone })
  letIn(@Param('who') who: string, @Body() dto: JoinLetInDto, @Actor() actor: IntrospectionResult): JoinDone {
    return this.desk.letIn(who, dto, staffOf(actor, dto.by));
  }

  @Roles('operator')
  @Post('joining/:who/second')
  @HttpCode(200)
  @ApiOkResponse({ type: JoinDone })
  second(@Param('who') who: string, @Body() dto: JoinSecondDto, @Actor() actor: IntrospectionResult): JoinDone {
    return this.desk.second(who, dto.at, staffOf(actor, dto.by));
  }

  @Roles('operator')
  @Post('joining/:who/back')
  @HttpCode(200)
  @ApiOkResponse({ type: JoinDone })
  back(@Param('who') who: string, @Body() dto: JoinBackDto, @Actor() actor: IntrospectionResult): JoinDone {
    return this.desk.sendBack(who, dto.reason, staffOf(actor, dto.by));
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
