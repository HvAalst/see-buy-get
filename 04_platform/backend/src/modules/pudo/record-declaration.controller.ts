import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { Actor } from '../../foundation/auth/actor.decorator';
import { actingTenant, auditActor } from '../../foundation/auth/acting';
import { isShopStaff } from '../../foundation/auth/at-the-counter';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { AgentService } from './agent.service';
import { DriverService } from './driver.service';
import { MdpService } from './mdp.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { RecordDeclarationService } from './record-declaration.service';
import { DeclareRecordDto, MissingDeclarationRow, RecordCheckedDto, RecordDeclarationView } from './record-declaration.types';

/**
 * 2026-12-16 — A DECLARATION MISSING, AT ITS DOORS (record-declaration.service.ts): vetting staff read every one in their countries and
 * tick a driver's record they checked; a shop's and a hub's owner read whether they have one to make, and make it — from their own
 * sign-in only, never a person working there, never staff in their name (the checker never supplies the thing checked).
 */
@Controller('sbg')
export class RecordDeclarationController {
  constructor(
    private readonly declarations: RecordDeclarationService,
    private readonly agents: AgentService,
    private readonly mdps: MdpService,
    private readonly drivers: DriverService,
  ) {}

  /** Vetting staff: every shop, hub and driver let in before their country asked a criminal record, without one — each in its country. */
  @Roles('operator')
  @Get('record-declarations/missing')
  missing(): { items: MissingDeclarationRow[] } {
    return { items: this.declarations.missing() };
  }

  /**
   * A driver's record checked, as at approval: kept with who ticked it, only where the country asks it. 2026-12-16 (E12, the owner: "as
   * per recommendation") — a fleet's driver by their own fleet office, from its Fleet app, as at registration; a driver with no fleet
   * office (a courier riding for themselves) by vetting staff. Each is refused the other's, before anything is written.
   */
  @Roles('operator', 'fleet_manager')
  @Post('fleet/drivers/:did/record-checked')
  recordChecked(@Param('did') did: string, @Body() dto: RecordCheckedDto, @Actor() actor: IntrospectionResult): { ok: true } {
    const driver = this.drivers.get(did); // 404 if unknown
    if (actor?.role === 'operator') {
      // 2026-12-18 (L95 (6)) — a fleet's driver is its office's to tick only where the country counts the office's tick: elsewhere staff's.
      if (this.drivers.officeTicks(driver)) throw refused('FORBIDDEN', said('refuse.record.fleetTicks'));
      this.drivers.recordChecked(did, auditActor(actor, dto.by), Date.now(), 'staff');
      return { ok: true };
    }
    // The office, not a colleague (a fleet driver's token names the fleet as its tenant too): its own drivers only.
    if (actor?.role !== 'fleet_manager' || !driver.managerDid || actingTenant(actor) !== driver.managerDid) throw refused('FORBIDDEN', said('refuse.controller.driverNotInFleet'));
    this.drivers.recordChecked(did, auditActor(actor, dto.by), Date.now(), 'office');
    return { ok: true };
  }

  /** The shop's owner: whether they have a declaration to make. */
  @Roles('agent')
  @Get('agents/:did/record-declaration')
  shopView(@Param('did') did: string, @Actor() actor: IntrospectionResult): RecordDeclarationView {
    this.shopOwner(did, actor);
    return this.declarations.shopView(did);
  }

  /** The shop's owner declares it: the same words as at sign-up. */
  @Roles('agent')
  @Post('agents/:did/record-declaration')
  shopDeclare(@Param('did') did: string, @Body() _dto: DeclareRecordDto, @Actor() actor: IntrospectionResult): RecordDeclarationView {
    this.shopOwner(did, actor);
    this.agents.declareRecord(did);
    return this.declarations.shopView(did);
  }

  /** The hub's owner: whether they have a declaration to make. */
  @Roles('mdp')
  @Get('mdps/:id/record-declaration')
  hubView(@Param('id') id: string, @Actor() actor: IntrospectionResult): RecordDeclarationView {
    this.hubOwner(id, actor);
    return this.declarations.hubView(id);
  }

  /** The hub's owner declares it: the same words as at sign-up. */
  @Roles('mdp')
  @Post('mdps/:id/record-declaration')
  hubDeclare(@Param('id') id: string, @Body() _dto: DeclareRecordDto, @Actor() actor: IntrospectionResult): RecordDeclarationView {
    this.hubOwner(id, actor);
    this.mdps.declareRecord(id);
    return this.declarations.hubView(id);
  }

  private shopOwner(did: string, actor: IntrospectionResult): void {
    this.agents.get(did); // 404 if unknown
    if (actor?.role !== 'agent' || actor.did !== did || isShopStaff(actor)) throw refused('FORBIDDEN', said('refuse.record.ownerOnly'));
  }

  private hubOwner(id: string, actor: IntrospectionResult): void {
    const hub = this.mdps.require(id); // 404 if unknown
    if (actor?.role !== 'mdp' || actor.did !== hub.did || isShopStaff(actor)) throw refused('FORBIDDEN', said('refuse.record.ownerOnly'));
  }
}
