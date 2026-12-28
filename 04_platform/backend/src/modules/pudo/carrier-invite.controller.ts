import { Body, Controller, Get, Header, Param, Post, UseGuards } from '@nestjs/common';
import { actingTenant } from '../../foundation/auth/acting';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Public } from '../../foundation/auth/public.decorator';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { RateLimit, RateLimitGuard } from '../../foundation/http/rate-limit.guard';
import { BusinessMemberGuard } from './business-member.guard';
import { BusinessService } from './business.service';
import { CarrierInviteService } from './carrier-invite.service';
import { CarrierInviteAsk, CarrierInviteAskList, CarrierInviteList, CarrierInviteView, CreateCarrierInviteDto, InvitationView, UseCarrierInviteDto } from './carrier-invite.types';
import { FleetManagerService } from './fleet-manager.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/**
 * 2026-12-28 — THE DOORS OF AN INVITATION (carrier-invite.service.ts). A business makes a link for its carrier; whoever opens a link
 * reads who asks; a fleet that may work uses it, and one that signs up brings it along (fleet-signup.controller.ts). Staff read what a
 * fleet was asked and act for neither side.
 */
@Controller('sbg')
@UseGuards(BusinessMemberGuard)
export class CarrierInviteController {
  constructor(
    private readonly invites: CarrierInviteService,
    private readonly businesses: BusinessService,
    private readonly managers: FleetManagerService,
  ) {}

  /** What a link says to whoever opens it, a business's invitation or a fleet's contract. Few tries: a code is not for guessing. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(40, 15 * 60)
  @Header('Cache-Control', 'no-store')
  @Get('invitations/:code')
  read(@Param('code') code: string): InvitationView {
    return this.invites.read(code);
  }

  @Roles('business')
  @Get('business/me/carrier-invites')
  mine(@Actor() actor: IntrospectionResult): CarrierInviteList {
    const { entity } = this.businesses.requireMember(actor);
    return { items: this.invites.mine(entity.entityId), mayInvite: this.invites.mayInvite(entity.entityId) };
  }

  @Roles('business')
  @Post('business/me/carrier-invites')
  invite(@Body() dto: CreateCarrierInviteDto, @Actor() actor: IntrospectionResult): CarrierInviteView {
    const hand = this.hand(actor);
    return this.invites.invite(hand.entityId, dto.carrierName, hand.name);
  }

  @Roles('business')
  @Post('business/me/carrier-invites/:inviteId/withdraw')
  withdraw(@Param('inviteId') inviteId: string, @Actor() actor: IntrospectionResult): { withdrawn: true } {
    this.invites.withdraw(this.hand(actor).entityId, inviteId);
    return { withdrawn: true };
  }

  /** The businesses that asked this fleet with a link, and have no contract from it yet. */
  @Roles('fleet_manager', 'operator')
  @Get('fleet/managers/:did/carrier-invites')
  asks(@Param('did') did: string, @Actor() actor: IntrospectionResult): CarrierInviteAskList {
    this.managers.get(did); // 404 if unknown
    if (actor?.role !== 'operator') this.assertOffice(did, actor);
    return { items: this.invites.forFleet(did) };
  }

  /** The office uses a link it was sent: the business that made it can be offered a contract from here on. */
  @Roles('fleet_manager')
  @Post('fleet/managers/:did/carrier-invites/use')
  use(@Param('did') did: string, @Body() dto: UseCarrierInviteDto, @Actor() actor: IntrospectionResult): CarrierInviteAsk {
    this.managers.get(did); // 404 if unknown
    // A staff sign-in passes every role check: a company's own act is refused to it by name, as its contracts are.
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.carriageContractDoor.theFleetActsItself'));
    this.assertOffice(did, actor);
    return this.invites.use(did, dto.code);
  }

  private assertOffice(did: string, actor: IntrospectionResult): void {
    if (actor?.role !== 'fleet_manager' || actingTenant(actor) !== did) throw refused('FORBIDDEN', said('refuse.carriageContractDoor.thisFleetIsNotYours'));
  }

  /** Whoever acts for the business: a viewer reads and does nothing, and staff act for nobody. */
  private hand(actor: IntrospectionResult): { entityId: string; name: string } {
    if (actor?.role !== 'business') throw refused('FORBIDDEN', said('refuse.carrierInvite.businessOnly'));
    const acting = this.businesses.requireMember(actor);
    if (!this.businesses.mayAct(acting)) throw refused('FORBIDDEN', said('refuse.carrierInvite.viewer'));
    return { entityId: acting.entity.entityId, name: acting.member.name };
  }
}
