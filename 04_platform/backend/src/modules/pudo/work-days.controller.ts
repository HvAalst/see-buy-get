import { Controller, Get, Header, Param, Query } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';
import { Actor } from '../../foundation/auth/actor.decorator';
import { AtTheCounter } from '../../foundation/auth/at-the-counter';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles, Scopes } from '../../foundation/auth/scopes.decorator';
import { AgentService } from './agent.service';
import { DriverService } from './driver.service';
import { FleetManagerService } from './fleet-manager.service';
import { hubMay } from './hub-people';
import { MdpService } from './mdp.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { ShopStaffService } from './shop-staff.service';
import { VendorService } from './vendor.service';
import { WorkDaysService } from './work-days.service';
import { NUMBERS_PERIODS, NumbersView } from './work-days.types';

/**
 * 2026-12-27 — YOUR NUMBERS (work-days.service.ts): what a driver, a shop, a hub, a store or a fleet did in a week, a month or a year, when it
 * is busy, and how well. Each is read by the one it is about and nobody else: not the people at a shop's counter (no @AtTheCounter), at a
 * hub its owner and supervisors, and never staff, who have no need of one person's record to answer a question about the network (the
 * figures do that, with nobody in them). What a driver did FOR A FLEET is read by that fleet's office too, and the driver is told so.
 */
@Controller('sbg')
export class WorkDaysController {
  constructor(
    private readonly work: WorkDaysService,
    private readonly drivers: DriverService,
    private readonly agents: AgentService,
    private readonly mdps: MdpService,
    private readonly people: ShopStaffService,
    private readonly vendors: VendorService,
    private readonly fleets: FleetManagerService,
  ) {}

  /** A driver's own numbers: `period` week (Sunday to Saturday), month or year, holding `at` (YYYY-MM-DD; today where none). */
  @Roles('driver')
  @Get('drivers/:did/numbers')
  @Header('Cache-Control', 'private, no-store')
  @ApiQuery({ name: 'period', required: false, enum: NUMBERS_PERIODS })
  @ApiQuery({ name: 'at', required: false })
  driver(@Param('did') did: string, @Actor() actor: IntrospectionResult, @Query('period') period?: string, @Query('at') at?: string): NumbersView {
    this.drivers.get(did); // 404 if unknown
    if (actor?.role !== 'driver' || actor.did !== did) throw refused('FORBIDDEN', said('refuse.numbers.notYours'));
    return this.work.numbers('driver', did, { period, at });
  }

  /** A shop's own numbers, the same way: its owner's to read. */
  @Roles('agent')
  @Get('agents/:did/numbers')
  @Header('Cache-Control', 'private, no-store')
  @ApiQuery({ name: 'period', required: false, enum: NUMBERS_PERIODS })
  @ApiQuery({ name: 'at', required: false })
  shop(@Param('did') did: string, @Actor() actor: IntrospectionResult, @Query('period') period?: string, @Query('at') at?: string): NumbersView {
    this.agents.get(did); // 404 if unknown
    if (actor?.role !== 'agent' || actor.did !== did) throw refused('FORBIDDEN', said('refuse.numbers.notYours'));
    return this.work.numbers('shop', did, { period, at });
  }

  /** A hub's: its owner's and its supervisors' to read, as everybody's counts on its floor are; a clerk is refused. */
  @Roles('mdp')
  @Get('mdps/:id/numbers')
  @AtTheCounter()
  @Header('Cache-Control', 'private, no-store')
  @ApiQuery({ name: 'period', required: false, enum: NUMBERS_PERIODS })
  @ApiQuery({ name: 'at', required: false })
  hub(@Param('id') id: string, @Actor() actor: IntrospectionResult, @Query('period') period?: string, @Query('at') at?: string): NumbersView {
    const hub = this.mdps.require(id); // 404 if unknown
    if (actor?.role !== 'mdp' || actor.did !== hub.did || !hubMay(this.people.hubHandOf(actor), 'readAllCounts')) throw refused('FORBIDDEN', said('refuse.numbers.notYours'));
    return this.work.numbers('hub', id, { period, at });
  }

  /** A store's: what it handed in, and how that went. */
  @Scopes('vendor:manage:self')
  @Get('vendors/:id/numbers')
  @Header('Cache-Control', 'private, no-store')
  @ApiQuery({ name: 'period', required: false, enum: NUMBERS_PERIODS })
  @ApiQuery({ name: 'at', required: false })
  store(@Param('id') id: string, @Actor() actor: IntrospectionResult, @Query('period') period?: string, @Query('at') at?: string): NumbersView {
    this.assertStoreReads(id, actor);
    return this.work.numbers('store', id, { period, at });
  }

  /** A fleet's: the sum of what its drivers did for it, and, where its country lets an office read it, each of them by name. */
  @Roles('fleet_manager')
  @Get('fleet/managers/:did/numbers')
  @Header('Cache-Control', 'private, no-store')
  @ApiQuery({ name: 'period', required: false, enum: NUMBERS_PERIODS })
  @ApiQuery({ name: 'at', required: false })
  fleet(@Param('did') did: string, @Actor() actor: IntrospectionResult, @Query('period') period?: string, @Query('at') at?: string): NumbersView {
    if (actor?.role !== 'fleet_manager' || actor.tenant !== did) throw refused('FORBIDDEN', said('refuse.numbers.notYours'));
    this.fleets.get(did); // 404 if unknown
    return this.work.numbers('fleet', did, { period, at });
  }

  /** A store's own records are the store's: its numbers are read by its own sign-ins. Staff read the console's figures. */
  private assertStoreReads(id: string, actor: IntrospectionResult): void {
    const store = this.vendors.get(id); // 404 if unknown
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.storeDeveloperDoor.aStoreSOwnRecords'));
    if (!actor?.did || actor.did !== store.did) throw refused('FORBIDDEN', said('refuse.numbers.notYours'));
  }
}
