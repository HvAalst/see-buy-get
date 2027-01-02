import { Body, Controller, Get, Header, HttpCode, Param, Post, Query, UseGuards } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';
import { actingPerson } from '../../foundation/auth/acting';
import { Actor } from '../../foundation/auth/actor.decorator';
import { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Public } from '../../foundation/auth/public.decorator';
import { Roles, SignedIn } from '../../foundation/auth/scopes.decorator';
import { RateLimit, RateLimitGuard } from '../../foundation/http/rate-limit.guard';
import { AccountMoveService } from './account-move.service';
import { ApproveMoveDto, AskMoveDto, CheckMoveDto, MoveAnswerDto, MoveAsked, MoveCalledDto, MoveCardDto, MoveFile, MoveList, MoveReach, MoveRow, MoveStatus, MoveStatusDto, MoveStopped, RefuseMoveDto } from './account-move.types';
import { staffOf } from './staff-of';

/**
 * TWO MEMBERS OF STAFF MOVE AN ACCOUNT (account-move.types.ts). Three kinds of caller, three doors:
 *
 *  - NOBODY SIGNED IN asks, and later reads what became of it with the reference they were handed. Both limited by
 *    where they come from: asking writes a notice to an account's holder, and a reference is not to be guessed at.
 *  - THE ACCOUNT'S HOLDER, signed in, stops a request against their own account. Keyed to the token, never to a
 *    number in the body.
 *  - STAFF read the requests, check one step by step, pass it on, approve one, refuse one. Passing it on and approving are never the same person.
 */
@Controller('sbg')
export class AccountMoveController {
  constructor(private readonly moves: AccountMoveService) {}

  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(10, 15 * 60)
  @Post('identity/move-requests')
  ask(@Body() dto: AskMoveDto): MoveAsked {
    return this.moves.ask(dto);
  }

  /** What became of a request. The reference goes in the body: it is not a thing to leave in an address. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(30, 15 * 60)
  @Post('identity/move-requests/status')
  @HttpCode(200)
  status(@Body() dto: MoveStatusDto): MoveStatus {
    return this.moves.status(dto.reference);
  }

  /** "That was not me." Ends every request waiting against the account of whoever is signed in. */
  @SignedIn()
  @Post('account/move-requests/stop')
  @HttpCode(200)
  stop(@Actor() actor: IntrospectionResult): MoveStopped {
    return { stopped: this.moves.stop(actingPerson(actor)) };
  }

  @Roles('operator')
  @Get('account-moves')
  list(@Actor() actor: IntrospectionResult): MoveList {
    return this.moves.list(reader(actor));
  }

  @Roles('operator')
  @Get('account-moves/:moveId')
  one(@Param('moveId') moveId: string, @Actor() actor: IntrospectionResult): MoveRow {
    return this.moves.one(moveId, reader(actor));
  }

  /** One of its two numbers, asked when somebody presses to call it: the old one first, and the new one by whoever decides. */
  @Roles('operator')
  @Get('account-moves/:moveId/reach')
  @Header('Cache-Control', 'private, no-store')
  @ApiQuery({ name: 'which', enum: ['old', 'new'] })
  @ApiQuery({ name: 'by', required: false })
  reach(@Param('moveId') moveId: string, @Query('which') which: string | undefined, @Query('by') by: string | undefined, @Actor() actor: IntrospectionResult): MoveReach {
    return this.moves.reach(moveId, which === 'new' ? 'new' : 'old', staffOf(actor, by), actor);
  }

  /** Their file: what we hold, to hold what they show and say against. Noted in the name of whoever opens it. */
  @Roles('operator')
  @Get('account-moves/:moveId/file')
  @Header('Cache-Control', 'private, no-store')
  @ApiQuery({ name: 'by', required: false })
  file(@Param('moveId') moveId: string, @Query('by') by: string | undefined, @Actor() actor: IntrospectionResult): MoveFile {
    return this.moves.file(moveId, staffOf(actor, by), actor);
  }

  /** What came of calling the old number. Its holder answers and asked for nothing: the request is over. */
  @Roles('operator')
  @Post('account-moves/:moveId/called')
  @HttpCode(200)
  called(@Param('moveId') moveId: string, @Body() dto: MoveCalledDto, @Actor() actor: IntrospectionResult): MoveRow {
    return this.moves.called(moveId, staffOf(actor, dto.by), dto.said);
  }

  /** Their card, held against the account: the same or not. */
  @Roles('operator')
  @Post('account-moves/:moveId/card')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  card(@Param('moveId') moveId: string, @Body() dto: MoveCardDto, @Actor() actor: IntrospectionResult): MoveRow {
    return this.moves.card(moveId, staffOf(actor, dto.by), dto);
  }

  /** What they answered to something only the holder knows: what we hold or not, and never what they said. */
  @Roles('operator')
  @Post('account-moves/:moveId/answer')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  answer(@Param('moveId') moveId: string, @Body() dto: MoveAnswerDto, @Actor() actor: IntrospectionResult): MoveRow {
    return this.moves.answer(moveId, staffOf(actor, dto.by), dto.question, dto.right);
  }

  /** The first member of staff passes it on, on what was found. Moves nothing. */
  @Roles('operator')
  @Post('account-moves/:moveId/check')
  @HttpCode(200)
  check(@Param('moveId') moveId: string, @Body() dto: CheckMoveDto, @Actor() actor: IntrospectionResult): MoveRow {
    return this.moves.check(moveId, staffOf(actor, dto.by), dto.what);
  }

  /** The second, different member of staff approves, after a check of their own — and the account moves. */
  @Roles('operator')
  @Post('account-moves/:moveId/approve')
  @HttpCode(200)
  approve(@Param('moveId') moveId: string, @Body() dto: ApproveMoveDto, @Actor() actor: IntrospectionResult): MoveRow {
    return this.moves.approve(moveId, staffOf(actor, dto.by));
  }

  @Roles('operator')
  @Post('account-moves/:moveId/refuse')
  @HttpCode(200)
  refuse(@Param('moveId') moveId: string, @Body() dto: RefuseMoveDto, @Actor() actor: IntrospectionResult): MoveRow {
    return this.moves.refuse(moveId, staffOf(actor, dto.by), dto.reason);
  }
}

/** Who is reading, where the sign-in says — so a row can say "you checked this one". Nobody, on the shared key. */
function reader(actor: IntrospectionResult): { name: string; key: string } | undefined {
  return actor?.actorName && actor.revocationKey ? { name: actor.actorName, key: actor.revocationKey } : undefined;
}
