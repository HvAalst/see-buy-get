import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { Actor } from '../../foundation/auth/actor.decorator';
import { IntrospectionResult } from '../../foundation/auth/auth.types';
import { actingTenant } from '../../foundation/auth/acting';
import { sideOf } from './driver-shown';
import { DriverService } from './driver.service';
import { rosterShown } from './fleet-shown';
import { FleetManagerService } from './fleet-manager.service';
import { FleetRosterService } from './fleet-roster.service';
import { RosterDayQueryDto, SetRosterDto } from './fleet-roster.dto';
import { DriverRosterView, RosterView } from './fleet-roster.types';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/**
 * WHO DRIVES ON WHICH DAY (see RosterDay). The office reads and sets a day; a driver reads their own coming days.
 * Network staff read either; since 2026-12-09 they set no day (the owner: "refuse staff acting for a company"), as they accept
 * no day's plan the roster feeds.
 */
@Controller('sbg')
export class FleetRosterController {
  constructor(
    private readonly roster: FleetRosterService,
    private readonly managers: FleetManagerService,
    private readonly drivers: DriverService,
  ) {}

  @Roles('fleet_manager', 'operator')
  @Get('fleet/managers/:did/roster')
  dayRoster(@Param('did') did: string, @Query() q: RosterDayQueryDto, @Actor() actor: IntrospectionResult): RosterView {
    this.assertFleet(did, actor);
    return this.rosterFor(this.roster.view(did, q.day), actor);
  }

  @Roles('fleet_manager', 'operator')
  @Post('fleet/managers/:did/roster')
  setDayRoster(@Param('did') did: string, @Body() dto: SetRosterDto, @Actor() actor: IntrospectionResult): RosterView {
    const fleet = this.fleetActs(did, actor);
    // 2026-12-09 — the office's own person (staff are refused in fleetActs, above), or the fleet by name.
    const by = actor?.actorName || fleet.companyName;
    // 2026-12-08 — whose side said it is kept with the name (the staff-names sweep): the office reads only its own side's name.
    return this.rosterFor(this.roster.set(did, dto.day, dto.driverDids, by, Date.now(), dto.starts ?? [], sideOf(actor)), actor);
  }

  /** The roster as the reader is shown it: staff whole; the office without a name of SeeBuyGet staff (rosterShown). */
  private rosterFor(view: RosterView, actor: IntrospectionResult | undefined): RosterView {
    return actor?.role === 'operator' ? view : rosterShown(view);
  }

  /** A driver's own coming days. Theirs, their fleet office's and the network's to read — as their hours are. */
  @Roles('driver', 'fleet_manager', 'operator')
  @Get('fleet/drivers/:did/roster')
  driverRoster(@Param('did') did: string, @Actor() actor: IntrospectionResult): DriverRosterView {
    const driver = this.drivers.get(did); // 404 if unknown
    const office = actor?.role === 'fleet_manager' && Boolean(driver.managerDid) && actingTenant(actor) === driver.managerDid;
    if (actor?.role !== 'operator' && actor?.did !== did && !office) throw refused('FORBIDDEN', said('refuse.fleetRosterDoor.aDriverSDaysAre'));
    return this.roster.forDriver(did);
  }

  /**
   * 2026-12-09 — who drives on which day is the fleet's own word (the owner: "refuse staff acting for a company"): from its office's
   * sign-in. Staff read the roster and are refused here by name; a day staff set before keeps its mark, read as "SeeBuyGet staff".
   */
  private fleetActs(did: string, actor: IntrospectionResult) {
    this.managers.get(did); // 404 if unknown
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.fleetRosterDoor.theFleetSetsItsOwnRoster'));
    return this.assertFleet(did, actor);
  }

  private assertFleet(did: string, actor: IntrospectionResult) {
    const fleet = this.managers.get(did); // 404 if unknown
    const office = actor?.role === 'fleet_manager' && actingTenant(actor) === did;
    if (actor?.role !== 'operator' && !office) throw refused('FORBIDDEN', said('refuse.fleetRosterDoor.thisFleetIsNotYours'));
    return fleet;
  }
}
