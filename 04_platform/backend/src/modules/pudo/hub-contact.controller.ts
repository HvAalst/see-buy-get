import { Body, Controller, Get, Optional, Param, Post, Put, UseInterceptors } from '@nestjs/common';
import { Actor } from '../../foundation/auth/actor.decorator';
import { AtTheCounter } from '../../foundation/auth/at-the-counter';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { weekOf } from './fleet-site.service';
import { HandleDirectory } from './handle-directory.service';
import { HubArrivalService } from './hub-arrival.service';
import { HubContactService, outsideSaid } from './hub-contact.service';
import { HubContactView, SetHubContactDto } from './hub-contact.types';
import { hubMay } from './hub-people';
import { OpenLongerDto } from './open-longer.types';
import { CounterLogInterceptor } from './shop-staff.controller';
import { ShopStaffService } from './shop-staff.service';
import { MdpService } from './mdp.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/**
 * A HUB'S OPENING HOURS AND HOW TO REACH IT (hub-contact.types.ts; the user, 2026-10-26). Read by the hub — its owner and
 * the people working its floor — and by network staff; written by its owner alone, as the hub's own word. Drivers and
 * stores working with the hub read it where they meet the hub; anybody, on its public page, as far as it chose.
 */
@Controller('sbg')
// 2026-12-24 — its acts kept in the hub's own lines of who did what (COUNTER_ACTS): today's closing time moved later.
@UseInterceptors(CounterLogInterceptor)
export class HubContactController {
  constructor(
    private readonly contacts: HubContactService,
    private readonly mdps: MdpService,
    @Optional() private readonly arrivals?: HubArrivalService,
    // Issues a newly approved hub its address (a sweep, as on the public pages): its card links to its page.
    @Optional() private readonly handleDirectory?: HandleDirectory,
    // 2026-12-24 — who is asking, of the hub's people: "open longer today" is its owner's and a supervisor's.
    @Optional() private readonly people?: ShopStaffService,
  ) {}

  /** The hub's entry as it reads it: its hours, whether it is open now, its numbers and its gate. */
  @Roles('mdp', 'operator')
  @Get('mdps/:id/contact')
  @AtTheCounter()
  read(@Param('id') id: string, @Actor() actor: IntrospectionResult): HubContactView {
    const hub = this.mdps.require(id); // 404 if unknown
    if (actor?.role !== 'operator' && (!actor?.did || actor.did !== hub.did)) throw refused('FORBIDDEN', said('refuse.hubContactDoor.onlyTheHubCanDo'));
    this.handleDirectory?.ensure();
    return this.contacts.viewOf(id);
  }

  /**
   * Its owner writes it: when it is open, the number drivers and stores ring, who to ask for, where to come in — and
   * whether its number and gate go on its public page too. Not its people, and not network staff: a hub's word is its own.
   */
  @Roles('mdp', 'operator')
  @Put('mdps/:id/contact')
  write(@Param('id') id: string, @Body() dto: SetHubContactDto, @Actor() actor: IntrospectionResult): HubContactView {
    const hub = this.mdps.require(id); // 404 if unknown
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.hubContactDoor.aHubWritesItsOwn'));
    if (!actor?.did || actor.did !== hub.did) throw refused('FORBIDDEN', said('refuse.hubContactDoor.onlyTheHubCanDo'));
    // The hours it takes stores' parcels in bulk stay inside the hours it is open: refused before anything is written.
    if (dto.openingHours) {
      const bulk = this.arrivals?.bulkOf(id)?.hours;
      const out = bulk ? outsideSaid(bulk,weekOf(dto.openingHours)) : null;
      if (out) throw refused('INVALID_INPUT', said('refuse.hubContactDoor.youTakeStoresParcelsIn', { out }), { field: 'openingHours' });
    }
    this.handleDirectory?.ensure();
    return this.contacts.set(id, dto, actor?.actorName?.trim() || hub.name);
  }

  /**
   * 2026-12-24 — THE HUB STAYS OPEN LONGER TODAY (open-longer.ts; the owner: "since a hub can be hectic, it should be very easy to keep
   * the hub a bit longer open"): one tap, by half an hour, an hour or two; 0 closes at the usual time again. Its owner's and a
   * supervisor's — whoever leads the floor — never a clerk's, and never network staff in its name. Kept in the hub's own lines of who
   * did what (COUNTER_ACTS). Today only: tomorrow its week's hours count again.
   */
  @Roles('mdp', 'operator')
  @Post('mdps/:id/open-longer')
  @AtTheCounter()
  hubOpenLonger(@Param('id') id: string, @Body() dto: OpenLongerDto, @Actor() actor: IntrospectionResult): HubContactView {
    const hub = this.mdps.require(id); // 404 if unknown
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.hubContactDoor.aHubWritesItsOwn'));
    if (!actor?.did || actor.did !== hub.did) throw refused('FORBIDDEN', said('refuse.hubContactDoor.onlyTheHubCanDo'));
    if (!hubMay(this.people?.hubHandOf(actor), 'openLonger')) throw refused('FORBIDDEN', said('refuse.openLonger.ownerOrSupervisor'));
    return this.contacts.openLonger(id, dto.minutes);
  }
}
