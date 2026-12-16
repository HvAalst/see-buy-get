import { Body, Controller, Get, Header, Param, Post, UseGuards, UseInterceptors } from '@nestjs/common';
import { Actor } from '../../foundation/auth/actor.decorator';
import { auditActor } from '../../foundation/auth/acting';
import { AtTheCounter, staffKeyOf } from '../../foundation/auth/at-the-counter';
import { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { RateLimit, RateLimitGuard } from '../../foundation/http/rate-limit.guard';
import { AgentService } from './agent.service';
import { ClosedBoxService } from './closed-box.service';
import {
  ClosedBoxDisposedDto,
  ClosedBoxDoneView,
  DriverClosedBoxesView,
  HubClosedBoxesView,
  HubClosedBoxTakeInDto,
  ShopClosedBoxesView,
  ShopClosedBoxHandDto,
  ShopClosedBoxHandedView,
} from './closed-box.types';
import { FleetService } from './fleet.service';
import { floorHandOf } from './hub-floor-shown';
import { MdpService } from './mdp.service';
import { refused } from './notice-words/refuse';
import { CounterLogInterceptor } from './shop-staff.controller';
import { said } from './notice-words/say';

/**
 * 2026-12-16 — A BOX STAFF CLOSED GOES TO THE HUB (E8; closed-box.service.ts): the shop's list and its scan out to the driver, the
 * driver's own list, the hub's list and its scan in, and staff recording what was done with it at the end.
 *
 * The scans are the place's own acts, by the place's people at the counter or on the floor — never staff standing in for them (the
 * checker never supplies the thing checked). Staff read the shop's and the hub's lists, as they read their other lists.
 */
@Controller('sbg')
// The scans out to a driver and in at the hub are counter acts: the counter's own record keeps who did them (COUNTER_ACTS).
@UseInterceptors(CounterLogInterceptor)
export class ClosedBoxController {
  constructor(
    private readonly boxes: ClosedBoxService,
    private readonly agents: AgentService,
    private readonly mdps: MdpService,
    private readonly fleet: FleetService,
  ) {}

  /** The closed boxes at this shop waiting for the next driver going to their hub: on its "Hand to the bus" screen. */
  @Roles('agent', 'operator')
  @Get('agents/:did/closed-boxes')
  @AtTheCounter()
  @Header('Cache-Control', 'private, no-store')
  atShop(@Param('did') did: string, @Actor() actor: IntrospectionResult): ShopClosedBoxesView {
    this.assertShop(did, actor, true);
    return this.boxes.atShop(did);
  }

  /** The shop scans closed boxes out to the driver, by the pass on the driver's phone, as every hand-over to a driver is read. */
  @Roles('agent')
  @Post('agents/:did/closed-boxes/hand')
  @AtTheCounter()
  // A door that checks a driver's pass: a limit on how often one account knocks, as at the loose hand-over.
  @UseGuards(RateLimitGuard)
  @RateLimit(60, 15 * 60)
  handClosedBox(@Param('did') did: string, @Body() dto: ShopClosedBoxHandDto, @Actor() actor: IntrospectionResult): ShopClosedBoxHandedView {
    this.assertShop(did, actor, false);
    const shop = this.agents.get(did);
    const badge = this.fleet.badgeShown(dto.driverBadgeId, { did, ...(shop.shopName ? { name: shop.shopName } : {}), ...(staffKeyOf(actor) ? { by: staffKeyOf(actor) } : {}) });
    return this.boxes.handToDriver(did, badge, dto.parcelIds);
  }

  /** The driver's own: boxes to collect where they take a bag to the box's hub, and the boxes with them. */
  @Roles('driver')
  @Get('closed-boxes/mine')
  @Header('Cache-Control', 'private, no-store')
  mine(@Actor() actor: IntrospectionResult): DriverClosedBoxesView {
    if (!actor?.did) throw refused('FORBIDDEN', said('refuse.controller.thisShopIsNotYoursTo'));
    return this.boxes.forDriver(actor.did);
  }

  /** The hub's: boxes on their way here with a driver, and those kept here for disposal. */
  @Roles('mdp', 'operator')
  @Get('mdps/:id/closed-boxes')
  @AtTheCounter()
  @Header('Cache-Control', 'private, no-store')
  atHub(@Param('id') id: string, @Actor() actor: IntrospectionResult): HubClosedBoxesView {
    this.assertHub(id, actor, true);
    return this.boxes.atHub(id);
  }

  /** The hub scans a closed box in from the driver who brought it, and keeps it for disposal: its own people, on its floor. */
  @Roles('mdp')
  @Post('mdps/:id/closed-boxes/take-in')
  @AtTheCounter()
  takeInClosedBox(@Param('id') id: string, @Body() dto: HubClosedBoxTakeInDto, @Actor() actor: IntrospectionResult): HubClosedBoxesView {
    this.assertHub(id, actor, false);
    const hub = this.mdps.require(id);
    return this.boxes.takeIn(id, dto.code, floorHandOf(actor, hub.name));
  }

  /** Staff record what was done with a closed box kept at its hub, under its country's rule: who and when. */
  @Roles('operator')
  @Post('parcels/:id/disposed')
  disposed(@Param('id') id: string, @Body() dto: ClosedBoxDisposedDto, @Actor() actor: IntrospectionResult): ClosedBoxDoneView {
    return this.boxes.dispose(id, auditActor(actor), dto.note);
  }

  /** The shop itself (its people at the counter too); staff only where `reading`. */
  private assertShop(did: string, actor: IntrospectionResult, reading: boolean): void {
    this.agents.get(did); // 404 if unknown
    if (actor?.role === 'operator' && reading) return;
    if (actor?.role !== 'agent' || actor.did !== did) throw refused('FORBIDDEN', said('refuse.controller.thisShopIsNotYoursTo'));
  }

  /** The hub itself (its people on the floor too); staff only where `reading`. */
  private assertHub(id: string, actor: IntrospectionResult, reading: boolean): void {
    const hub = this.mdps.require(id); // 404 if unknown
    if (actor?.role === 'operator' && reading) return;
    if (actor?.role !== 'mdp' || actor.did !== hub.did) throw refused('FORBIDDEN', said('refuse.controller.onlyTheHubCanDoThis'));
  }
}
