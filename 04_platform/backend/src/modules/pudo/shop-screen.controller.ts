import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { ownerShopOf } from './shop-staff.controller';
import { ShopScreenService } from './shop-screen.service';
import { ShopScreensView, ShopScreenView } from './shop-screen.types';
import { ConnectScreenDto, ScreenThroughDto } from './tv.types';

/**
 * 2026-12-24 — A SHOP'S SCREENS (shop-screen.service.ts), connected and taken off by the shop's OWNER, as the owner sets up the
 * shelves: none of these doors is marked for the counter, so the shop's people at work are refused by the guard (at-the-counter.ts),
 * and SeeBuyGet's staff are refused by name (ownerShopOf) — a shop's screens are the shop's own. What the screen itself reads is its
 * key's: tv.controller.ts.
 */
@Controller('sbg')
export class ShopScreenController {
  constructor(private readonly screens: ShopScreenService) {}

  /** The shop's screens, and the most it may have. */
  @Roles('agent')
  @Get('shop/screens')
  list(@Actor() actor: IntrospectionResult): ShopScreensView {
    return this.screens.list(ownerShopOf(actor));
  }

  /** The code on a screen, scanned or typed: that screen shows this shop's board from now on. */
  @Roles('agent')
  @Post('shop/screens')
  connect(@Body() dto: ConnectScreenDto, @Actor() actor: IntrospectionResult): ShopScreenView {
    return this.screens.connect(ownerShopOf(actor), dto);
  }

  /** 2026-12-25 — what comes through on one of its screens: the topics ticked, and its sound (screen-notices.ts). */
  @Roles('agent')
  @Put('shop/screens/:screenId/through')
  setThrough(@Param('screenId') screenId: string, @Body() dto: ScreenThroughDto, @Actor() actor: IntrospectionResult): ShopScreenView {
    return this.screens.setThrough(ownerShopOf(actor), screenId, dto);
  }

  /** Taken off: it shows the board no more. Kept in the list. */
  @Roles('agent')
  @Post('shop/screens/:screenId/remove')
  remove(@Param('screenId') screenId: string, @Actor() actor: IntrospectionResult): ShopScreenView {
    return this.screens.remove(ownerShopOf(actor), screenId);
  }
}
