import { Body, Controller, Get, Header, Param, Post } from '@nestjs/common';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { Actor } from '../../foundation/auth/actor.decorator';
import { isShopStaff } from '../../foundation/auth/at-the-counter';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { ToLookAlong } from '../../foundation/auth/looking-along';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { AgentService } from './agent.service';
import { DriverService } from './driver.service';
import { FleetManagerService } from './fleet-manager.service';
import { MdpService } from './mdp.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { PartnerMemberService } from './partner-member.service';
import { SELF_BILLED_PAYEES, type SelfBilledPayee } from './self-billing';
import { SelfBillingDetailsView, SelfBillingService, SelfBillingView } from './self-billing.service';
import { ShopStaffService } from './shop-staff.service';

export class SelfBillingDetailsDto {
  /** The name your invoices carry; empty to use the one on record. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) name?: string;
  /** The address your invoices carry. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) address?: string;
  /** Your VAT number, where you have one: the invoices then include VAT at the country's rate. Empty to clear it. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(30) vatNumber?: string;
  /** Your business registration number, where you have one. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(40) registrationNumber?: string;
}

/**
 * 2026-12-22 — THE INVOICES WE MAKE FOR WHAT WE PAY, IN THE PAYEE'S OWN APP (self-billing.service.ts). One door per party: a hub
 * (by its id), a courier, a fleet, a shop (by its DID) or a partner (by its company id). Each reads only its own, and sets what
 * its invoices carry in its Settings; a hub's and a shop's only by their owner (a hub's supervisor the owner let in reads them,
 * as it reads the earnings), never a clerk or a counter person; a partner by any of its members. Staff are refused: these are
 * the party's papers, as a store's invoices are the store's.
 */
@Controller('sbg')
export class SelfBillingController {
  constructor(
    private readonly selfBilling: SelfBillingService,
    private readonly mdps: MdpService,
    private readonly agents: AgentService,
    private readonly drivers: DriverService,
    private readonly fleets: FleetManagerService,
    private readonly people: ShopStaffService,
    private readonly members: PartnerMemberService,
  ) {}

  /** The party's invoices, newest first, what they carry, and whether its company makes them. */
  @Roles('mdp', 'driver', 'fleet_manager', 'agent', 'partner')
  @Get('self-billing/:kind/:id')
  @ToLookAlong()
  view(@Param('kind') kind: string, @Param('id') id: string, @Actor() actor: IntrospectionResult): SelfBillingView {
    const { payee, country } = this.ownParty(kind, id, actor);
    return this.selfBilling.viewFor(payee, id, country);
  }

  /** One invoice as its printable page. */
  @Roles('mdp', 'driver', 'fleet_manager', 'agent', 'partner')
  @Get('self-billing/:kind/:id/invoices/:invoiceId/invoice.html')
  @ToLookAlong()
  @Header('Content-Type', 'text/html; charset=utf-8')
  page(@Param('kind') kind: string, @Param('id') id: string, @Param('invoiceId') invoiceId: string, @Actor() actor: IntrospectionResult): string {
    const { payee } = this.ownParty(kind, id, actor);
    return this.selfBilling.html(invoiceId, payee, id);
  }

  /** What the party's invoices carry: its name, address, VAT number and registration number. A partner keeps its company record. */
  @Roles('mdp', 'driver', 'fleet_manager', 'agent')
  @Post('self-billing/:kind/:id/details')
  details(@Param('kind') kind: string, @Param('id') id: string, @Body() dto: SelfBillingDetailsDto, @Actor() actor: IntrospectionResult): SelfBillingDetailsView {
    const { payee } = this.ownParty(kind, id, actor);
    return this.selfBilling.setDetails(payee, id, dto);
  }

  /** The party this caller is, or a refusal: its own papers only. */
  private ownParty(kind: string, id: string, actor: IntrospectionResult): { payee: SelfBilledPayee; country?: string } {
    if (!(SELF_BILLED_PAYEES as readonly string[]).includes(kind)) throw refused('VALIDATION_FAILED', said('refuse.selfBilling.kind'), { field: 'kind' });
    const payee = kind as SelfBilledPayee;
    const notYours = () => refused('FORBIDDEN', said('refuse.selfBilling.notYours'));
    if (payee === 'partner') {
      if (actor?.role !== 'partner') throw notYours();
      const { entity } = this.members.requireReader(actor);
      if (entity.entityId !== id) throw notYours();
      return { payee, country: entity.jurisdiction };
    }
    if (payee === 'hub') {
      const hub = this.mdps.find(id);
      if (!hub || actor?.role !== 'mdp' || actor.did !== hub.did) throw notYours();
      if (!this.people.readsEarnings(actor)) throw refused('FORBIDDEN', said('refuse.selfBilling.ownerOnly'));
      return { payee, country: hub.country };
    }
    if (!actor?.did || actor.did !== id) throw notYours();
    if (payee === 'shop') {
      const shop = this.agents.find(id);
      if (!shop || actor.role !== 'agent') throw notYours();
      if (isShopStaff(actor)) throw refused('FORBIDDEN', said('refuse.selfBilling.ownerOnly'));
      return { payee, country: shop.country };
    }
    if (payee === 'fleet') {
      if (actor.role !== 'fleet_manager') throw notYours();
      return { payee, country: this.fleetCountry(id) };
    }
    const courier = this.drivers.find(id);
    if (!courier || actor.role !== 'driver') throw notYours();
    return { payee, country: courier.jurisdiction };
  }

  private fleetCountry(did: string): string | undefined {
    try {
      return this.fleets.get(did).jurisdiction;
    } catch {
      throw refused('FORBIDDEN', said('refuse.selfBilling.notYours'));
    }
  }
}
