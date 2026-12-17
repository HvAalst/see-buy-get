import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { Actor } from '../../foundation/auth/actor.decorator';
import { auditActor } from '../../foundation/auth/acting';
import { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { EntityService } from '../../foundation/entity/entity.service';
import { AgentService } from './agent.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { ShopTakeOutService } from './shop-take-out.service';
import { ShopTakeOutAskDto, ShopTakeOutFixRow, ShopTakeOutLimitsDto, ShopTakeOutPutBackDto, ShopTakeOutSettingView, ShopTakeOutSwitchDto, ShopTakeOutView, ShopTakeOutWaitingRow, type TakeOutHand } from './shop-take-out.types';
import { staffOf } from './staff-of';

/**
 * 2026-12-15 (E2) — A SHOP TAKES MONEY OUT OF ITS BALANCE (shop-take-out.service.ts).
 *
 * The shop's two doors are its OWN — its sign-in, never one of its people at the counter (no @AtTheCounter: the guard refuses them)
 * and never staff in its name: the checker never supplies the thing checked. Staff read where a shop stands, as they read its float.
 *
 * The company's three doors are where its money settings live (the console's Rates screen): its own administrator, or SeeBuyGet
 * staff of its country who set its settings. Switching it on takes two people; switching it off one.
 */
@Controller('sbg')
export class ShopTakeOutController {
  constructor(
    private readonly takeOuts: ShopTakeOutService,
    private readonly agents: AgentService,
    private readonly entities: EntityService,
  ) {}

  /** Where this shop stands: whether it may take money out now, how much, to which number, and its latest take-out. */
  @Roles('agent', 'operator')
  @Get('agents/:did/take-out')
  shopView(@Param('did') did: string, @Actor() actor: IntrospectionResult): ShopTakeOutView {
    this.agents.get(did); // 404 if unknown
    if (actor?.role !== 'operator' && (!actor?.did || actor.did !== did)) throw refused('FORBIDDEN', said('refuse.controller.thisShopIsNotYoursTo'));
    return this.takeOuts.view(did);
  }

  /** Take money out of the balance: the shop alone, from its own sign-in. */
  @Roles('agent', 'operator')
  @Post('agents/:did/take-out')
  ask(@Param('did') did: string, @Body() dto: ShopTakeOutAskDto, @Actor() actor: IntrospectionResult): ShopTakeOutView {
    this.agents.get(did); // 404 if unknown
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.takeOut.shopAlone'));
    if (actor?.role !== 'agent' || actor.did !== did) throw refused('FORBIDDEN', said('refuse.controller.thisShopIsNotYoursTo'));
    return this.takeOuts.ask(did, dto.amount);
  }

  /** 2026-12-16 (G-2) — the shop cancels its take-out while it is asked or raised, not yet sent: back into its balance at once. */
  @Roles('agent', 'operator')
  @Post('agents/:did/take-out/:takeOutId/cancel')
  cancel(@Param('did') did: string, @Param('takeOutId') takeOutId: string, @Actor() actor: IntrospectionResult): ShopTakeOutView {
    this.agents.get(did); // 404 if unknown
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.takeOut.shopAlone'));
    if (actor?.role !== 'agent' || actor.did !== did) throw refused('FORBIDDEN', said('refuse.controller.thisShopIsNotYoursTo'));
    return this.takeOuts.cancel(did, takeOutId);
  }

  /** 2026-12-16 (G-3) — this company's shops' take-outs still waiting to be paid, and why a run passed each by: staff who keep the money. */
  @Roles('operator')
  @Get('entities/:entityId/shop-take-outs')
  waiting(@Param('entityId') entityId: string): ShopTakeOutWaitingRow[] {
    this.entities.get(entityId); // 404 if unknown
    return this.takeOuts.waitingFor(entityId);
  }

  /**
   * 2026-12-17 (y6) — THE NIGHTS THAT BROUGHT SHOPS' TAKE-OUTS IN LINE with their payouts, in the last week, one row a company a night:
   * staff who keep the money, each row in its company's country (the Money screen shows it above the take-outs; a staff notice opens it).
   */
  @Roles('operator')
  @Get('shop-take-outs/brought-in-line')
  broughtInLine(): ShopTakeOutFixRow[] {
    return this.takeOuts.broughtInLine();
  }

  /** 2026-12-16 (G-3) — staff put a waiting take-out back into the shop's balance, with why: one person, by their own sign-in. */
  @Roles('operator')
  @Post('entities/:entityId/shop-take-outs/:takeOutId/put-back')
  putBack(@Param('entityId') entityId: string, @Param('takeOutId') takeOutId: string, @Body() dto: ShopTakeOutPutBackDto, @Actor() actor: IntrospectionResult): ShopTakeOutWaitingRow[] {
    this.entities.get(entityId); // 404 if unknown
    return this.takeOuts.putBack(entityId, takeOutId, dto.reason, { ...staffOf(actor), byStaff: true });
  }

  /** 2026-12-16 (G-4) — propose the least and the most per take-out, for a second person to approve. */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/shop-take-out/limits')
  proposeLimits(@Param('entityId') entityId: string, @Body() dto: ShopTakeOutLimitsDto, @Actor() actor: IntrospectionResult): ShopTakeOutSettingView {
    this.requireReach(actor, entityId);
    return this.takeOuts.proposeLimits(entityId, dto.least, dto.most, this.handOf(actor));
  }

  /** The second person approves the least and the most: never the one who proposed them. */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/shop-take-out/limits/approve')
  approveLimits(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): ShopTakeOutSettingView {
    this.requireReach(actor, entityId);
    return this.takeOuts.approveLimits(entityId, this.handOf(actor));
  }

  /** A change of the least and the most declined, or withdrawn by the one who proposed it. */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/shop-take-out/limits/decline')
  declineLimits(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): ShopTakeOutSettingView {
    this.requireReach(actor, entityId);
    return this.takeOuts.declineLimits(entityId, this.handOf(actor));
  }

  /** Whether this company's shops may take money out, a switch-on waiting for a second person, and who did what. */
  @Roles('operator', 'entity_admin')
  @Get('entities/:entityId/shop-take-out')
  setting(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): ShopTakeOutSettingView {
    this.requireReach(actor, entityId);
    return this.takeOuts.settingView(entityId, this.handOf(actor, true));
  }

  /** `on: true` proposes switching it on, for a second person to approve; `on: false` switches it off at once (or declines a proposal). */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/shop-take-out')
  setSwitch(@Param('entityId') entityId: string, @Body() dto: ShopTakeOutSwitchDto, @Actor() actor: IntrospectionResult): ShopTakeOutSettingView {
    this.requireReach(actor, entityId);
    return this.takeOuts.setSwitch(entityId, dto.on, this.handOf(actor));
  }

  /** The second person approves switching it on: never the one who proposed it. */
  @Roles('operator', 'entity_admin')
  @Post('entities/:entityId/shop-take-out/approve')
  approve(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): ShopTakeOutSettingView {
    this.requireReach(actor, entityId);
    return this.takeOuts.approve(entityId, this.handOf(actor));
  }

  /**
   * Who acts: a member of staff by their own sign-in (staffOf — the shared key is refused outside a sandbox), or the company's own
   * administrator by theirs. `reading`: only to tell the reader's own proposal from another's, so nothing is refused for a read.
   */
  private handOf(actor: IntrospectionResult, reading = false): TakeOutHand & { company?: boolean } {
    if (actor?.role === 'operator') {
      if (reading) {
        const name = auditActor(actor);
        return { name, key: actor.actorName && actor.revocationKey ? actor.revocationKey : `typed:${name}`, byStaff: true };
      }
      return { ...staffOf(actor), byStaff: true };
    }
    const name = auditActor(actor);
    return { name, key: actor?.revocationKey ?? actor?.sub ?? `typed:${name}`, company: true };
  }

  /** The company's own administrator reaches its own company (and the group every sister); staff pass here, their country checked at the door. */
  private requireReach(actor: IntrospectionResult, entityId: string): void {
    if (actor?.role === 'operator') return;
    if (actor?.role === 'entity_admin' && this.entities.mayAdminister(actor.tenant, entityId)) return;
    throw refused('NOT_FOUND', said('refuse.controller.noSuchCompany', { entityId }));
  }
}
