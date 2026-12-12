import { Body, Controller, Get, Optional, Param, Post, UseGuards } from '@nestjs/common';
import { Actor } from '../../foundation/auth/actor.decorator';
import { auditActor } from '../../foundation/auth/acting';
import { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles, SignedIn } from '../../foundation/auth/scopes.decorator';
import { BusinessMemberGuard } from './business-member.guard';
import { BusinessService, type ActingMember } from './business.service';
import { ClearingMandateService } from './clearing-mandate.service';
import { ConsignmentNoteService } from './consignment-note.service';
import type { Freight } from './dispatch.types';
import { FreightClearingService } from './freight-clearing.service';
import {
  FreightAppointAgentDto,
  FreightBorderRelease,
  FreightClearingView,
  FreightEndAgentDto,
  FreightFeeAgreeDto,
  FreightFeeDto,
  FreightReleaseDto,
  FreightStepDto,
  FreightWithdrawStepDto,
} from './freight-clearing.types';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/**
 * 2026-12-12 — WHO CLEARS A ROAD LOAD ACROSS A BORDER (the clearing-agent plan, part 7). Read by whoever reads the load — the
 * shipper, an agent on it, the carrier, staff; the shipper appoints and ends, by a member who may act; the import side's agent
 * records the release by customs. Staff read and write nothing here: a staff sign-in passes every role check, so it is refused
 * by name at each act.
 */
@Controller('sbg')
@UseGuards(BusinessMemberGuard)
export class FreightClearingController {
  constructor(
    private readonly clearing: FreightClearingService,
    private readonly notes: ConsignmentNoteService,
    private readonly businesses: BusinessService,
    @Optional() private readonly mandates?: ClearingMandateService,
  ) {}

  @SignedIn()
  @Get('dispatch/freight/:id/clearing')
  view(@Param('id') id: string, @Actor() actor: IntrospectionResult): FreightClearingView {
    const f = this.notes.requireReader(id, actor);
    if (actor?.role === 'operator') return this.clearing.view(f, { shipper: false, mayAct: false, staff: true });
    const acting = this.memberOf(actor);
    return this.clearing.view(f, {
      ...(acting ? { entityId: acting.entity.entityId } : {}),
      // The member's company is the shipper — as every door on the load decides it (border-manifest.controller.ts).
      shipper: Boolean(acting && this.notes.isShipper(f, acting.entity.did)),
      mayAct: Boolean(acting && this.businesses.mayAct(acting)),
    });
  }

  /** Appoint an agent for one side — the shipper's decision alone. */
  @Roles('business')
  @Post('dispatch/freight/:id/agent')
  appoint(@Param('id') id: string, @Body() dto: FreightAppointAgentDto, @Actor() actor: IntrospectionResult): FreightClearingView {
    const { f, acting } = this.shipper(id, actor);
    const authorise = dto.authorise ? { terms: dto.authorise, signer: this.mandates?.signerOf(actor) } : undefined;
    this.clearing.appoint(f, acting.entity.entityId, { side: dto.side, agentEntityId: dto.agentEntityId }, auditActor(actor), authorise);
    return this.clearing.view(f, { entityId: acting.entity.entityId, shipper: true, mayAct: true });
  }

  /** End it: at once, and the agent is told. */
  @Roles('business')
  @Post('dispatch/freight/:id/agent/end')
  end(@Param('id') id: string, @Body() dto: FreightEndAgentDto, @Actor() actor: IntrospectionResult): FreightClearingView {
    const { f, acting } = this.shipper(id, actor);
    this.clearing.end(f, { side: dto.side, reason: dto.reason }, auditActor(actor));
    return this.clearing.view(f, { entityId: acting.entity.entityId, shipper: true, mayAct: true });
  }

  /** The release by customs, recorded by the import side's agent. */
  @Roles('business')
  @Post('dispatch/freight/:id/border-release')
  release(@Param('id') id: string, @Body() dto: FreightReleaseDto, @Actor() actor: IntrospectionResult): FreightBorderRelease {
    if (actor?.role !== 'business') throw refused('FORBIDDEN', said('refuse.freightClearing.agentsOwn'));
    const f = this.notes.requireReader(id, actor);
    const acting = this.businesses.requireMember(actor);
    if (!this.businesses.mayAct(acting)) throw refused('FORBIDDEN', said('refuse.freightClearing.viewer'));
    return this.clearing.release(f, acting.entity.entityId, dto, acting.member.name);
  }

  /* ----------------------------- 2026-12-12 each side's steps and fee (part 7's W1, W2) -- */

  /** That side's agent records a step of its clearance: declared, duty assessed, duty paid. The shipper is told. */
  @Roles('business')
  @Post('dispatch/freight/:id/clearing/steps')
  recordStep(@Param('id') id: string, @Body() dto: FreightStepDto, @Actor() actor: IntrospectionResult): FreightClearingView {
    const { f, acting } = this.agent(id, actor);
    this.clearing.recordStep(f, acting.entity.entityId, dto.side, { key: dto.key, at: dto.at, reference: dto.reference, note: dto.note }, acting.member.name);
    return this.asAgent(f, acting);
  }

  /** A step recorded wrongly, taken back with why: it stays, marked. */
  @Roles('business')
  @Post('dispatch/freight/:id/clearing/steps/withdraw')
  withdrawStep(@Param('id') id: string, @Body() dto: FreightWithdrawStepDto, @Actor() actor: IntrospectionResult): FreightClearingView {
    const { f, acting } = this.agent(id, actor);
    this.clearing.withdrawStep(f, acting.entity.entityId, dto.side, dto.key, dto.reason, acting.member.name);
    return this.asAgent(f, acting);
  }

  /** That side's agent quotes its fee to the shipper: a quotation, never a payment through us. */
  @Roles('business')
  @Post('dispatch/freight/:id/clearing/fee')
  quoteFee(@Param('id') id: string, @Body() dto: FreightFeeDto, @Actor() actor: IntrospectionResult): FreightClearingView {
    const { f, acting } = this.agent(id, actor);
    this.clearing.quoteFee(f, acting.entity.entityId, dto.side, { amount: dto.amount, lines: dto.lines, currency: dto.currency, note: dto.note, reference: dto.reference }, acting.member.name);
    return this.asAgent(f, acting);
  }

  /** The shipper agrees to a side's fee. Nothing moves — agreeing is not paying. */
  @Roles('business')
  @Post('dispatch/freight/:id/clearing/fee/agree')
  agreeFee(@Param('id') id: string, @Body() dto: FreightFeeAgreeDto, @Actor() actor: IntrospectionResult): FreightClearingView {
    const { f, acting } = this.shipper(id, actor);
    this.clearing.agreeFee(f, dto.side, { name: auditActor(actor), entityId: acting.entity.entityId, ...(actor.did ? { did: actor.did } : {}) });
    return this.clearing.view(f, { entityId: acting.entity.entityId, shipper: true, mayAct: true });
  }

  private shipper(id: string, actor: IntrospectionResult | undefined): { f: Freight; acting: ActingMember } {
    if (actor?.role !== 'business') throw refused('FORBIDDEN', said('refuse.freightClearing.onlyShipper'));
    const f = this.notes.requireReader(id, actor);
    const acting = this.businesses.requireMember(actor);
    if (!this.notes.isShipper(f, acting.entity.did) || !this.businesses.mayAct(acting)) throw refused('FORBIDDEN', said('refuse.freightClearing.onlyShipper'));
    return { f, acting };
  }

  /** An agent's act: a business member who may act, on a load it reads. Which side is its is the service's check. */
  private agent(id: string, actor: IntrospectionResult | undefined): { f: Freight; acting: ActingMember } {
    if (actor?.role !== 'business') throw refused('FORBIDDEN', said('refuse.freightClearing.agentsActs'));
    const f = this.notes.requireReader(id, actor);
    const acting = this.businesses.requireMember(actor);
    if (!this.businesses.mayAct(acting)) throw refused('FORBIDDEN', said('refuse.freightClearing.viewer'));
    return { f, acting };
  }

  private asAgent(f: Freight, acting: ActingMember): FreightClearingView {
    return this.clearing.view(f, { entityId: acting.entity.entityId, shipper: this.notes.isShipper(f, acting.entity.did), mayAct: true });
  }

  private memberOf(actor: IntrospectionResult | undefined): ActingMember | undefined {
    if (actor?.role !== 'business') return undefined;
    try {
      return this.businesses.requireMember(actor);
    } catch {
      return undefined;
    }
  }
}
