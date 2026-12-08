import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { Actor } from '../../foundation/auth/actor.decorator';
import { AtTheCounter } from '../../foundation/auth/at-the-counter';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { MdpService } from './mdp.service';
import { SetHubLevelDto, SetHubSpaceDto, SiteToolsDto } from './pudo.dto';
import { HubLevelView, HubSpaceView, SiteToolsView } from './pudo.types';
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
    return this.mdps.setLevelFacts(id, { doors: dto.doors, bagUnits: dto.bagUnits });
  }
}
