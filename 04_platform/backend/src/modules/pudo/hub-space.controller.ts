import { Body, Controller, Get, Optional, Param, Post, Put, Query, Req } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';
import { sayWhyFor } from '../../foundation/http/problem.filter';
import { BooksService } from '../../foundation/books/books.service';
import { PayoutService } from '../../foundation/payouts/payout.service';
import { clockOf, earnedKindOf, hubEarnedPage, hubEarnings, HubEarnedLinesView, HubEarningsView, hubPayStanding, weekNameOf, type EarningHub } from './hub-earnings';
import { HubArrivalService } from './hub-arrival.service';
import { payeePayoutsPage, PayeePayoutsView, payoutsPageOf } from './payee-payouts';
import { MORNING_RUN_AT_MIN } from './morning-payout.run';
import { hubMay } from './hub-people';
import { ShopStaffService } from './shop-staff.service';
import { HubPeopleCountsView } from './shop-staff.types';
import { HubAttentionService } from './hub-attention.service';
import { Actor } from '../../foundation/auth/actor.decorator';
import { AtTheCounter } from '../../foundation/auth/at-the-counter';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { checkInShown } from './hub-floor-shown';
import { MdpService } from './mdp.service';
import { AttentionSeenDto, CheckInScanDto, FinishLoadOutDto, SetCutOffsDto, SetHubClockDto, SetHubLevelDto, SetHubSpaceDto, SiteToolsDto } from './pudo.dto';
import { DriverLoadOutsView, HubAttentionView, HubCheckInScanView, HubCheckInsView, HubCheckInView, HubComingView, HubCutOffsView, HubLevelView, HubLoadOutsView, HubLoadOutView, HubSpaceView, SiteToolsView } from './pudo.types';
import { HubLoadOutService } from './hub-load-out.service';
import type { NoticeKey } from './notice-words/catalog';
import type { SiteToolsInput } from './site-tools';
import { auditActor } from '../../foundation/auth/acting';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/**
 * 2026-11-02 — A HUB'S SPACE (the owner: "shouldn't a hub also declare its space?"; hub-space.ts): how many bags its floor
 * holds and how many parcels it sorts a day, against what stands there now. Read by the hub — its owner and the people
 * working its floor — and by network staff; said by its owner alone, as its fee is: not its people (the guard refuses
 * them every door not marked for the floor), and not staff, who change nothing in a hub's name.
 */
@Controller('sbg')
export class HubSpaceController {
  constructor(
    private readonly mdps: MdpService,
    private readonly loadOuts: HubLoadOutService,
    private readonly attentionLists: HubAttentionService,
    // 2026-12-08 — its people and their roles (hub plan part 7): who may set the cut-offs, and who did how much.
    private readonly people: ShopStaffService,
    // 2026-12-14 — its company's books: what the hub was paid, read where it was booked.
    @Optional() private readonly books?: BooksService,
    // 2026-12-15 — what was paid out to it and is still owed (the payouts), and the units its receiving was paid for (its arrivals).
    @Optional() private readonly payouts?: PayoutService,
    @Optional() private readonly arrivals?: HubArrivalService,
  ) {}

  /** What its floor holds now: bags waiting to be sorted and going out, of its places; parcels sorted today, of its day's. */
  @Roles('mdp', 'operator')
  @Get('mdps/:id/space')
  @AtTheCounter()
  read(@Param('id') id: string, @Actor() actor: IntrospectionResult): HubSpaceView {
    const hub = this.mdps.require(id); // 404 if unknown
    if (actor?.role !== 'operator' && (!actor?.did || actor.did !== hub.did)) throw refused('FORBIDDEN', said('refuse.hubSpaceDoor.onlyTheHubCanDo'));
    return this.mdps.spaceOf(hub);
  }

  /** Its owner says how many bags its floor holds at once, and how many parcels it sorts in a day. */
  @Roles('mdp', 'operator')
  @Put('mdps/:id/space')
  write(@Param('id') id: string, @Body() dto: SetHubSpaceDto, @Actor() actor: IntrospectionResult): HubSpaceView {
    const hub = this.mdps.require(id); // 404 if unknown
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.hubSpaceDoor.aHubSaysItsOwn'));
    if (!actor?.did || actor.did !== hub.did) throw refused('FORBIDDEN', said('refuse.hubSpaceDoor.onlyTheHubCanDo'));
    return this.mdps.setSpace(id, { bagPlaces: dto.bagPlaces, sortPerDay: dto.sortPerDay });
  }

  /**
   * 2026-11-13 — ITS TOOLS (the owner: "shop and hub tools"; site-tools.ts): its handling equipment, scale, label printer and
   * CCTV. Read by the hub and staff; said by its owner alone, as its space is.
   */
  @Roles('mdp', 'operator')
  @Get('mdps/:id/tools')
  tools(@Param('id') id: string, @Actor() actor: IntrospectionResult): SiteToolsView {
    const hub = this.mdps.require(id); // 404 if unknown
    if (actor?.role !== 'operator' && (!actor?.did || actor.did !== hub.did)) throw refused('FORBIDDEN', said('refuse.hubSpaceDoor.onlyTheHubCanDo'));
    return this.mdps.toolsOf(hub);
  }

  @Roles('mdp', 'operator')
  @Put('mdps/:id/tools')
  setTools(@Param('id') id: string, @Body() dto: SiteToolsDto, @Actor() actor: IntrospectionResult): SiteToolsView {
    const hub = this.mdps.require(id); // 404 if unknown
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.hubSpaceDoor.aHubSaysItsOwn2'));
    if (!actor?.did || actor.did !== hub.did) throw refused('FORBIDDEN', said('refuse.hubSpaceDoor.onlyTheHubCanDo'));
    return this.mdps.setTools(id, dto as unknown as SiteToolsInput, auditActor(actor));
  }

  /**
   * 2026-12-08 — ITS LEVEL (hub plan part 3, D1; hub-level.ts): thin, standard or sort centre, worked out from what it declares
   * and the people it has — never typed. Read by the hub, its people and staff (the level decides which checks its floor makes).
   */
  @Roles('mdp', 'operator')
  @Get('mdps/:id/level')
  @AtTheCounter()
  level(@Param('id') id: string, @Actor() actor: IntrospectionResult): HubLevelView {
    const hub = this.mdps.require(id); // 404 if unknown
    if (actor?.role !== 'operator' && (!actor?.did || actor.did !== hub.did)) throw refused('FORBIDDEN', said('refuse.hubSpaceDoor.onlyTheHubCanDo'));
    return this.mdps.levelOf(id);
  }

  /** Its owner says how many doors it loads and unloads at, and how big its bags are. Said by its owner alone, as its space is. */
  @Roles('mdp', 'operator')
  @Put('mdps/:id/level')
  setLevel(@Param('id') id: string, @Body() dto: SetHubLevelDto, @Actor() actor: IntrospectionResult): HubLevelView {
    const hub = this.mdps.require(id); // 404 if unknown
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.hubSpaceDoor.aHubSaysItsOwn'));
    if (!actor?.did || actor.did !== hub.did) throw refused('FORBIDDEN', said('refuse.hubSpaceDoor.onlyTheHubCanDo'));
    return this.mdps.setLevelFacts(id, { doors: dto.doors, bagUnits: dto.bagUnits, ...(dto.checkIn !== undefined ? { checkIn: dto.checkIn } : {}), ...(dto.putToBag !== undefined ? { putToBag: dto.putToBag } : {}) });
  }

  /**
   * 2026-12-08 — ITS BAGS BEING CHECKED IN (hub plan part 4, D4): each parcel scanned out of a received bag, short and extra
   * recorded as the check-in closes. Read by the hub, its people and staff; scanned and closed by the hub's own people only.
   * 2026-12-08 — the hub reads its own people's names on them, never staff's who received or sorted a bag, nor the person who
   * closed the bag elsewhere (checkInShown; the staff-names sweep). Staff read them whole.
   */
  @Roles('mdp', 'operator')
  @Get('mdps/:id/check-ins')
  @AtTheCounter()
  checkIns(@Param('id') id: string, @Actor() actor: IntrospectionResult): HubCheckInsView {
    this.ownOrStaff(id, actor);
    const all = this.mdps.checkInsOf(id);
    return actor?.role === 'operator' ? all : { ...all, open: all.open.map(checkInShown), closed: all.closed.map(checkInShown) };
  }

  @Roles('mdp', 'operator')
  @Post('mdps/:id/check-ins/:code/scan')
  @AtTheCounter()
  checkInScan(@Param('id') id: string, @Param('code') code: string, @Body() dto: CheckInScanDto, @Actor() actor: IntrospectionResult): HubCheckInScanView {
    this.floorOnly(id, actor);
    const scanned = this.mdps.checkInScan(id, code, dto.parcelId, actor?.actorName);
    return { ...scanned, checkIn: checkInShown(scanned.checkIn) };
  }

  @Roles('mdp', 'operator')
  @Post('mdps/:id/check-ins/:code/close')
  @AtTheCounter()
  checkInClose(@Param('id') id: string, @Param('code') code: string, @Actor() actor: IntrospectionResult): HubCheckInView {
    this.floorOnly(id, actor);
    return checkInShown(this.mdps.checkInClose(id, code, actor?.actorName));
  }

  /** 2026-12-08 — the bags on their way to it, and who carries them (hub plan part 4). Read by the hub, its people and staff. */
  @Roles('mdp', 'operator')
  @Get('mdps/:id/coming')
  @AtTheCounter()
  coming(@Param('id') id: string, @Actor() actor: IntrospectionResult): HubComingView {
    this.ownOrStaff(id, actor);
    return this.mdps.comingTo(id);
  }

  /**
   * 2026-12-08 — ITS CUT-OFF TIMES (hub plan part 5; the owner, D9: "a"): per next stop and weekday, on the hub's clock, by which
   * its bags for that stop leave, full or not. Read by the hub, its people and staff (its Home screen says the next, and a sort
   * centre with none); said by its owner alone, as its bays are — not its people (the guard), not staff (refused here by name).
   * 2026-12-08 — and by its supervisors (hub plan part 7, D6): the door lets the hub's people through, and a clerk is refused here.
   */
  @Roles('mdp', 'operator')
  @Get('mdps/:id/cut-offs')
  @AtTheCounter()
  cutOffs(@Param('id') id: string, @Actor() actor: IntrospectionResult): HubCutOffsView {
    this.ownOrStaff(id, actor);
    return this.mdps.cutOffsOf(id);
  }

  @Roles('mdp', 'operator')
  @Put('mdps/:id/cut-offs')
  @AtTheCounter()
  setCutOffs(@Param('id') id: string, @Body() dto: SetCutOffsDto, @Actor() actor: IntrospectionResult): HubCutOffsView {
    const hub = this.mdps.require(id); // 404 if unknown
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.mdp.cutOffStaff'));
    if (!actor?.did || actor.did !== hub.did) throw refused('FORBIDDEN', said('refuse.hubSpaceDoor.onlyTheHubCanDo'));
    if (!hubMay(this.people.hubHandOf(actor), 'setCutOffs')) throw refused('FORBIDDEN', said('refuse.mdp.cutOffClerk'));
    return this.mdps.setCutOffs(id, dto.nextStopId, { ...dto.days });
  }

  /**
   * 2026-12-10 — THE CLOCK THE HUB KEEPS, CHOSEN BY ITS OWNER (the coordinator, by common practice): one of its country's, where that
   * country keeps several and the hub's pin does not say which. Its owner's alone: not a supervisor, not its people (the guard: no
   * counter mark), not SeeBuyGet staff — a company keeps its own record. Answered with its cut-off times, now on that clock.
   */
  @Roles('mdp', 'operator')
  @Put('mdps/:id/clock')
  setClock(@Param('id') id: string, @Body() dto: SetHubClockDto, @Actor() actor: IntrospectionResult): HubCutOffsView {
    const hub = this.mdps.require(id); // 404 if unknown
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.mdp.clockStaff'));
    if (!actor?.did || actor.did !== hub.did) throw refused('FORBIDDEN', said('refuse.hubSpaceDoor.onlyTheHubCanDo'));
    if (!hubMay(this.people.hubHandOf(actor), 'setClock')) throw refused('FORBIDDEN', said('refuse.mdp.clockOwner'));
    return this.mdps.setHubClock(id, dto.timeZone);
  }

  /**
   * 2026-12-08 — WHO DID HOW MUCH ON ITS FLOOR ON A DAY (hub plan part 7; the owner, D8: "a"): parcels received, sorted and loaded
   * per person — the day's totals, per hour or per hour and bay by its level. Its owner and supervisors read everybody's; a clerk
   * reads their own. Never hours worked or pay. SeeBuyGet staff are refused by name: a hub's record of its own people is its own,
   * and support reads the hub's totals on its other cards. Waits on the lawyer (L81) before the first hub with many people.
   */
  @Roles('mdp', 'operator')
  @Get('mdps/:id/people-counts')
  @AtTheCounter()
  @ApiQuery({ name: 'day', required: false, description: 'YYYY-MM-DD on the hub’s clock; today where absent.' })
  peopleCounts(@Param('id') id: string, @Actor() actor: IntrospectionResult, @Query('day') day?: string): HubPeopleCountsView {
    this.mdps.require(id); // 404 if unknown
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.mdp.countsStaff'));
    this.ownOrStaff(id, actor);
    return this.people.peopleCounts(actor, id, day);
  }

  /**
   * 2026-12-14 — WHAT THE HUB WAS PAID (the owner's rule: a hub is paid its own fee, at the custody event): this week and last,
   * Sunday to Saturday, for its sorting, its bags passed on and its receiving, each with how many and how much — read from its
   * company's books, where each was booked as the work was done. Its owner's, and since 2026-12-15 a supervisor's the owner let in
   * (E9): never a clerk, not staff (who read the company's books). Where a partner pays the hub instead, nothing is booked here
   * (`ours` false). Open to the hub's people at the guard; the door (earningHub) asks who they are.
   */
  @Roles('mdp')
  @Get('mdps/:id/earnings')
  @AtTheCounter()
  earnings(@Param('id') id: string, @Actor() actor: IntrospectionResult): HubEarningsView {
    const hub = this.earningHub(id, actor);
    const view = hubEarnings(this.books, id, hub);
    // 2026-12-15 — what is still owed and the last payment, where a company of ours pays it; with when the morning run is raised.
    const pay = view.ours ? hubPayStanding(this.payouts, hub, clockOf(MORNING_RUN_AT_MIN)) : undefined;
    return pay ? { ...view, pay } : view;
  }

  /** The list behind one line of it: one kind of work in this week or last, newest first, a page at a time. */
  @Roles('mdp')
  @Get('mdps/:id/earnings/lines')
  @AtTheCounter()
  @ApiQuery({ name: 'week', required: false, enum: ['this', 'last'], description: 'This week where absent.' })
  @ApiQuery({ name: 'kind', required: true, enum: ['sort', 'pass_on', 'receiving'] })
  @ApiQuery({ name: 'offset', required: false })
  @ApiQuery({ name: 'limit', required: false, description: '1–50; 20 where absent.' })
  earningsLines(
    @Param('id') id: string,
    @Actor() actor: IntrospectionResult,
    @Query('kind') kind?: string,
    @Query('week') week?: string,
    @Query('offset') offset?: string,
    @Query('limit') limit?: string,
  ): HubEarnedLinesView {
    const hub = this.earningHub(id, actor);
    const which = earnedKindOf(kind);
    if (!which) throw refused('VALIDATION_FAILED', said('refuse.mdp.earningsKind'), { field: 'kind' });
    const from = Math.max(0, Math.floor(Number(offset) || 0));
    const size = Math.min(50, Math.max(1, Math.floor(Number(limit) || 20)));
    return hubEarnedPage(this.books, hub, weekNameOf(week), which, from, size);
  }

  /**
   * 2026-12-22 — EVERY PAYMENT TO THE HUB (money slice 2; payee-payouts.ts): what its company paid it, newest first, a page at a time,
   * each with its state, the number it went to and its reference. Behind "Last payment" on its card, so for the same people: its owner
   * and a supervisor the owner let in, never a clerk, not staff (who read the payouts in the console). Empty where a partner pays it.
   */
  @Roles('mdp')
  @Get('mdps/:id/payouts')
  @AtTheCounter()
  @ApiQuery({ name: 'offset', required: false })
  @ApiQuery({ name: 'limit', required: false, description: '1–50; 20 where absent.' })
  payoutsList(@Param('id') id: string, @Actor() actor: IntrospectionResult, @Query('offset') offset?: string, @Query('limit') limit?: string): PayeePayoutsView {
    const hub = this.earningHub(id, actor);
    if (!hub) return { items: [], total: 0 };
    const { from, size } = payoutsPageOf(offset, limit);
    return payeePayoutsPage(this.payouts, { payeeDid: hub.mdpId, entityId: hub.entityId }, from, size);
  }

  /**
   * 2026-12-08 — ITS LOAD-OUT LISTS (hub plan part 5): the bags just loaded onto one vehicle, each by the load the hub already makes,
   * finished as a list — vehicle, driver, bags, seals, parcels, time — that the driver confirms on their phone and the hub prints.
   * Read by the hub, its people and staff; finished by the hub's own people only.
   */
  @Roles('mdp', 'operator')
  @Get('mdps/:id/load-outs')
  @AtTheCounter()
  loadOutsOf(@Param('id') id: string, @Actor() actor: IntrospectionResult): HubLoadOutsView {
    this.ownOrStaff(id, actor);
    return this.loadOuts.of(id);
  }

  @Roles('mdp', 'operator')
  @Post('mdps/:id/load-outs')
  @AtTheCounter()
  finishLoadOut(@Param('id') id: string, @Body() dto: FinishLoadOutDto, @Actor() actor: IntrospectionResult): HubLoadOutView {
    this.floorOnly(id, actor, 'refuse.mdp.loadOutStaff');
    return this.loadOuts.finish(id, dto.codes, actor?.actorName);
  }

  /** 2026-12-08 — a driver's own load-out lists of the last day: the ones to confirm, and those confirmed (hub plan part 5). */
  @Roles('driver')
  @Get('load-outs/mine')
  myLoadOuts(@Actor() actor: IntrospectionResult): DriverLoadOutsView {
    if (!actor?.did) throw refused('FORBIDDEN', said('refuse.mdp.loadOutNotFound'));
    return { items: this.loadOuts.mine(actor.did) };
  }

  /** The driver confirms a list is what they took: theirs only. */
  @Roles('driver')
  @Post('load-outs/:loadOutId/confirm')
  confirmLoadOut(@Param('loadOutId') loadOutId: string, @Actor() actor: IntrospectionResult): HubLoadOutView {
    if (!actor?.did) throw refused('FORBIDDEN', said('refuse.mdp.loadOutNotFound'));
    return this.loadOuts.confirm(loadOutId, actor.did);
  }

  /**
   * 2026-12-08 — WHAT NEEDS ATTENTION AT IT (hub plan part 6): one list — held units, moves owed, new labels due, short and extra
   * from check-in, parcels over its dwell limit, bags no driver came for, bags held for room — each with the act that clears it.
   * Read by the hub, its people and staff, and never with a person's name in it. A small hub's is off (`on` false).
   */
  @Roles('mdp', 'operator')
  @Get('mdps/:id/attention')
  @AtTheCounter()
  attention(@Param('id') id: string, @Actor() actor: IntrospectionResult, @Req() req?: { headers?: Record<string, unknown> }): HubAttentionView {
    this.ownOrStaff(id, actor);
    return this.attentionLists.of(id, sayWhyFor(req));
  }

  /**
   * A short or extra parcel of a checked-in bag, SEEN TO: looked for and not here, or — extra — set apart for operations. Said by
   * the hub's own people under their name; staff read the list and change nothing. Answered with the list as it is then.
   */
  @Roles('mdp', 'operator')
  @Post('mdps/:id/attention/seen')
  @AtTheCounter()
  attentionSeen(@Param('id') id: string, @Body() dto: AttentionSeenDto, @Actor() actor: IntrospectionResult, @Req() req?: { headers?: Record<string, unknown> }): HubAttentionView {
    this.floorOnly(id, actor, 'refuse.mdp.attentionStaff');
    return this.attentionLists.seeTo(id, dto.checkInId, dto.parcelId, actor?.actorName?.trim() || this.mdps.require(id).name, sayWhyFor(req));
  }

  /**
   * The hub's owner, reading what the hub was paid: staff and its people refused by name, everything asked before anything is read.
   * The hub as the books are read for it — none where no company of ours contracts it.
   */
  private earningHub(id: string, actor: IntrospectionResult): EarningHub | undefined {
    const hub = this.mdps.require(id); // 404 if unknown
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.mdp.earningsStaff'));
    if (!actor?.did || actor.did !== hub.did) throw refused('FORBIDDEN', said('refuse.hubSpaceDoor.onlyTheHubCanDo'));
    // 2026-12-15 — its owner, and a supervisor the owner let in (E9); a clerk never.
    if (!this.people.readsEarnings(actor)) throw refused('FORBIDDEN', said('refuse.mdp.earningsOwner'));
    const entityId = this.mdps.entityIdOrNone(hub);
    if (!entityId) return undefined;
    const arrivals = this.arrivals;
    return { mdpId: hub.mdpId, entityId, currency: this.mdps.currencyOf(hub), ...(arrivals ? { unitsPaidOn: (arrivalId: string) => arrivals.paidUnits(hub.mdpId, arrivalId) } : {}) };
  }

  /** This hub's own sign-in (its owner or one of its people), or network staff. */
  private ownOrStaff(id: string, actor: IntrospectionResult): void {
    const hub = this.mdps.require(id); // 404 if unknown
    if (actor?.role !== 'operator' && (!actor?.did || actor.did !== hub.did)) throw refused('FORBIDDEN', said('refuse.hubSpaceDoor.onlyTheHubCanDo'));
  }

  /** The floor's own work: the hub's people do it under their own name; staff read and change nothing. */
  private floorOnly(id: string, actor: IntrospectionResult, staffWhy: NoticeKey = 'refuse.mdp.checkInStaff'): void {
    const hub = this.mdps.require(id); // 404 if unknown
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said(staffWhy));
    if (!actor?.did || actor.did !== hub.did) throw refused('FORBIDDEN', said('refuse.hubSpaceDoor.onlyTheHubCanDo'));
  }
}
