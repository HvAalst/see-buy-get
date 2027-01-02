import { Body, Controller, Get, Header, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { ReleaseCodeService } from './release-code.service';
import { CODE_SIDES, CodeCalledDto, CodeReach, NewCodeDto, ReleaseCodeDesk, ReleaseCodeGiven } from './release-code.types';
import { staffOf } from './staff-of';

/**
 * A NEW CODE TO COLLECT A PARCEL (release-code.types.ts). Staff only, and by their own sign-in: a code read out on the phone is read out by the one of
 * us who made the call. In place of `reissue-release`, which put the code on the screen of whoever pressed.
 */
@Controller('sbg')
export class ReleaseCodeController {
  constructor(private readonly codes: ReleaseCodeService) {}

  @Roles('operator')
  @Get('parcels/:id/release-code')
  @Header('Cache-Control', 'private, no-store')
  @ApiQuery({ name: 'by', required: false })
  desk(@Param('id') id: string, @Query('by') by: string | undefined, @Actor() actor: IntrospectionResult): ReleaseCodeDesk {
    return this.codes.desk(id, staffOf(actor, by));
  }

  /** The number on the parcel, asked when somebody presses to call it. */
  @Roles('operator')
  @Get('parcels/:id/release-code/reach')
  @Header('Cache-Control', 'private, no-store')
  @ApiQuery({ name: 'side', enum: CODE_SIDES })
  @ApiQuery({ name: 'by', required: false })
  reach(@Param('id') id: string, @Query('side') side: string | undefined, @Query('by') by: string | undefined, @Actor() actor: IntrospectionResult): CodeReach {
    return this.codes.reach(id, side === 'sender' ? 'sender' : 'receiver', staffOf(actor, by), actor);
  }

  @Roles('operator')
  @Post('parcels/:id/release-code/called')
  @HttpCode(200)
  @Header('Cache-Control', 'private, no-store')
  called(@Param('id') id: string, @Body() dto: CodeCalledDto, @Actor() actor: IntrospectionResult): ReleaseCodeDesk {
    return this.codes.called(id, staffOf(actor, dto.by), { side: dto.side, said: dto.said, right: dto.right });
  }

  @Roles('operator')
  @Post('parcels/:id/release-code/new')
  @Header('Cache-Control', 'private, no-store')
  give(@Param('id') id: string, @Body() dto: NewCodeDto, @Actor() actor: IntrospectionResult): ReleaseCodeGiven {
    return this.codes.give(id, staffOf(actor, dto.by), dto.onThePhone === true);
  }
}
