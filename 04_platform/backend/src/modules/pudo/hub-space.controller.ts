import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common';
import { Actor } from '../../foundation/auth/actor.decorator';
import { AtTheCounter } from '../../foundation/auth/at-the-counter';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { checkInShown } from './hub-floor-shown';
import { MdpService } from './mdp.service';
import { CheckInScanDto, SetHubLevelDto, SetHubSpaceDto, SiteToolsDto } from './pudo.dto';
import { HubCheckInScanView, HubCheckInsView, HubCheckInView, HubComingView, HubLevelView, HubSpaceView, SiteToolsView } from './pudo.types';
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
  constructor(private readonly mdps: MdpService) {}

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

  /** This hub's own sign-in (its owner or one of its people), or network staff. */
  private ownOrStaff(id: string, actor: IntrospectionResult): void {
    const hub = this.mdps.require(id); // 404 if unknown
    if (actor?.role !== 'operator' && (!actor?.did || actor.did !== hub.did)) throw refused('FORBIDDEN', said('refuse.hubSpaceDoor.onlyTheHubCanDo'));
  }

  /** The floor's own work: the hub's people do it under their own name; staff read and change nothing. */
  private floorOnly(id: string, actor: IntrospectionResult): void {
    const hub = this.mdps.require(id); // 404 if unknown
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.mdp.checkInStaff'));
    if (!actor?.did || actor.did !== hub.did) throw refused('FORBIDDEN', said('refuse.hubSpaceDoor.onlyTheHubCanDo'));
  }
}
