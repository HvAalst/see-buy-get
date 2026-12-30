import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { actingTenant, auditActor } from '../../foundation/auth/acting';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { CorridorService } from './corridor.service';
import { corridorShown } from './load-shown';
import { LineZonesService } from './line-zones.service';
import { CorridorView, LineZoneAtView, LineZonesView } from './line-zones.types';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { LineEndsDto } from './pudo.dto';

/**
 * 2026-12-30 — THE TWO ENDS OF A LINE, FROM THE MAP (line-zones.types.ts): the zones we have shops and hubs in, the zone a pin falls
 * in, and an end put right where it reaches nobody. For whoever draws lines: a fleet's office its own, staff the network's.
 */
@Controller('sbg')
export class LineZonesController {
  constructor(
    private readonly zones: LineZonesService,
    private readonly corridors: CorridorService,
  ) {}

  @Roles('fleet_manager', 'operator')
  @Get('line-zones')
  all(): LineZonesView {
    return this.zones.all();
  }

  @Roles('fleet_manager', 'operator')
  @Get('line-zones/at')
  at(@Query('lat') lat?: string, @Query('lng') lng?: string): Promise<LineZoneAtView> {
    const point = { lat: Number(lat || NaN), lng: Number(lng || NaN) };
    if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng) || Math.abs(point.lat) > 90 || Math.abs(point.lng) > 180) {
      throw refused('VALIDATION_FAILED', said('refuse.controller.giveAPlaceAsLatAnd'), { field: 'lat' });
    }
    return this.zones.at(point);
  }

  /** Staff: an end of any line, while the line waits or where that end reaches nobody. */
  @Roles('operator')
  @Post('corridors/:id/zones')
  changeAny(@Param('id') id: string, @Body() dto: LineEndsDto, @Actor() actor: IntrospectionResult): CorridorView {
    const line = this.corridors.changeEnds(id, dto, { by: auditActor(actor, undefined), held: (zone) => this.zones.held(zone) });
    return this.zones.withReach([line], { staff: true })[0];
  }

  /** A fleet: its own line, while it waits to be published. */
  @Roles('fleet_manager')
  @Post('fleet/lines/:id/zones')
  changeOwn(@Param('id') id: string, @Body() dto: LineEndsDto, @Actor() actor: IntrospectionResult): CorridorView {
    const managerDid = actingTenant(actor);
    const before = this.corridors.requireCorridor(id);
    if (!managerDid || before.owner?.managerDid !== managerDid) throw refused('FORBIDDEN', said('refuse.corridor.notYourLine'));
    if (before.status !== 'proposed') throw refused('INVALID_STATE', said('refuse.corridor.publishedIsStaffs', { name: before.name }));
    const line = this.corridors.changeEnds(id, dto, { held: (zone) => this.zones.held(zone) });
    return this.zones.withReach([corridorShown(line, 'party')], { staff: false, managerDid })[0];
  }
}
