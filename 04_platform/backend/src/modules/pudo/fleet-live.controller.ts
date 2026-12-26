import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { FleetLiveService } from './fleet-live.service';
import { FleetLiveMap, TripLinkDto, TripLinkView } from './fleet-live.types';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/**
 * 2026-12-26 — A FLEET'S LIVE MAP, over the wire (fleet-live.service.ts): its own office reads where its vehicles are; a driver hands that
 * office the trip they share from Google Maps, or takes it back. Neither is anybody else's: not another fleet's, and not staff's.
 */
@Controller('sbg')
export class FleetLiveController {
  constructor(private readonly map: FleetLiveService) {}

  @Roles('fleet_manager')
  @Get('fleet/managers/:did/live-map')
  read(@Param('did') did: string, @Actor() actor: IntrospectionResult): FleetLiveMap {
    if (actor?.role !== 'fleet_manager' || actor.tenant !== did) throw refused('FORBIDDEN', said('refuse.liveMap.itsOwnOffice'));
    return this.map.mapOf(did);
  }

  @Roles('driver')
  @Put('fleet/drivers/:did/trip-link')
  share(@Param('did') did: string, @Body() dto: TripLinkDto, @Actor() actor: IntrospectionResult): TripLinkView {
    if (actor?.role !== 'driver' || actor.did !== did) throw refused('FORBIDDEN', said('refuse.liveMap.theDriver'));
    return this.map.shareTrip(did, dto.url);
  }
}
