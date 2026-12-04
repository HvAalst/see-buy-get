import { Body, Controller, Get, Param, Post, UseGuards, UseInterceptors } from '@nestjs/common';
import { RateLimit, RateLimitGuard } from '../../foundation/http/rate-limit.guard';
import { CounterLogInterceptor } from './shop-staff.controller';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { Actor } from '../../foundation/auth/actor.decorator';
import { IntrospectionResult } from '../../foundation/auth/auth.types';
import { actingDid } from '../../foundation/auth/acting';
import { AtTheCounter, staffKeyOf } from '../../foundation/auth/at-the-counter';
import { AgentService } from './agent.service';
import { BusinessDoorService, type ShopDoorHandover } from './business-door.service';
import { HandToDriverDto } from './call-off.types';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/**
 * AT THE SHOP'S COUNTER: A BUSINESS'S PARCEL GOING ON TO ITS OWN DOOR (the user, 2026-10-29: "At the nearest shop"). The shop
 * keeps it on its shelf and hands it only to the driver who took its load — their pass scanned at the counter, as a hub hands
 * a store's box over. The shop's own act: staff read the list to help, and hand nothing over in a shop's name.
 */
@Controller('sbg')
// Who at the counter handed it over is kept in the counter's own record, as every counter act is.
@UseInterceptors(CounterLogInterceptor)
export class BusinessDoorController {
  constructor(
    private readonly doors: BusinessDoorService,
    private readonly agents: AgentService,
  ) {}

  /** The parcels here waiting for the driver of the load that takes them to their business's door. */
  @Roles('agent', 'operator')
  @Get('agents/:did/door-handovers')
  @AtTheCounter()
  handovers(@Param('did') did: string, @Actor() actor: IntrospectionResult): ShopDoorHandover[] {
    this.shop(did, actor, true);
    return this.doors.handoversAt(did);
  }

  /** Hand one to the driver who took its load, by their pass. */
  @Roles('agent', 'operator')
  @Post('agents/:did/door-handovers/:parcelId')
  @AtTheCounter()
  // 2026-12-04 — a door that checks a driver's pass: a limit on how often one account knocks, as at the others (the second
  // review of 12-04).
  @UseGuards(RateLimitGuard)
  @RateLimit(60, 15 * 60)
  handToDoorDriver(@Param('did') did: string, @Param('parcelId') parcelId: string, @Body() dto: HandToDriverDto, @Actor() actor: IntrospectionResult): ShopDoorHandover[] {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.businessDoorDoor.aShopHandsOverAt'));
    const shop = this.shop(did, actor);
    return this.doors.hand(did, parcelId, dto.badge, actor?.actorName?.trim() || shop.shopName, Date.now(), staffKeyOf(actor));
  }

  private shop(did: string, actor: IntrospectionResult, staffMayRead = false) {
    const shop = this.agents.get(did); // 404 if unknown
    if (staffMayRead && actor?.role === 'operator') return shop;
    if (actingDid(actor) !== did) throw refused('FORBIDDEN', said('refuse.businessDoorDoor.onlyTheShopCanDo'));
    return shop;
  }
}
