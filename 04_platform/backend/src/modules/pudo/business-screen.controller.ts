import { Body, Controller, Get, Param, Post, Put, UseGuards } from '@nestjs/common';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { BusinessMemberGuard } from './business-member.guard';
import { BusinessScreenService } from './business-screen.service';
import { BusinessScreensView, BusinessScreenView, ChangeBusinessScreenDto, ConnectBusinessScreenDto } from './business-screen.types';
import { BusinessService } from './business.service';

/**
 * 2026-12-24 — A BUSINESS'S SCREENS (business-screen.service.ts), seen by its people and connected, changed and taken off by those
 * of them who may do things (a viewer reads: BusinessMemberGuard). Its own and nobody else's: staff pass the role check and are
 * refused by name here, as with everything a business keeps (requireMember). What the screen itself reads is its key's: tv.controller.ts.
 */
@Controller('sbg')
@UseGuards(BusinessMemberGuard)
export class BusinessScreenController {
  constructor(
    private readonly screens: BusinessScreenService,
    private readonly businesses: BusinessService,
  ) {}

  /** The business's screens, the most it may have, and the places one may be told to show. */
  @Roles('business')
  @Get('business/me/screens')
  list(@Actor() actor: IntrospectionResult): BusinessScreensView {
    return this.screens.list(this.businesses.requireMember(actor).entity.entityId);
  }

  /** The code on a screen, scanned or typed: that screen shows this business's board from now on. */
  @Roles('business')
  @Post('business/me/screens')
  connect(@Body() dto: ConnectBusinessScreenDto, @Actor() actor: IntrospectionResult): BusinessScreenView {
    const { entity, member } = this.businesses.requireMember(actor);
    return this.screens.connect(entity.entityId, dto, member.name);
  }

  /** Its name, what it shows, and of which place. */
  @Roles('business')
  @Put('business/me/screens/:screenId')
  change(@Param('screenId') screenId: string, @Body() dto: ChangeBusinessScreenDto, @Actor() actor: IntrospectionResult): BusinessScreenView {
    return this.screens.change(this.businesses.requireMember(actor).entity.entityId, screenId, dto);
  }

  /** Taken off: it shows the board no more. Kept in the list, with who took it off. */
  @Roles('business')
  @Post('business/me/screens/:screenId/remove')
  remove(@Param('screenId') screenId: string, @Actor() actor: IntrospectionResult): BusinessScreenView {
    const { entity, member } = this.businesses.requireMember(actor);
    return this.screens.remove(entity.entityId, screenId, member.name);
  }
}
