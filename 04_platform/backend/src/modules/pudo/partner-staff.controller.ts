import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { auditActor } from '../../foundation/auth/acting';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Public } from '../../foundation/auth/public.decorator';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { RateLimit, RateLimitGuard } from '../../foundation/http/rate-limit.guard';
import { CarrierSettleService } from './carrier-settle.service';
import { ProvenDto, SettlementRow } from './carrier.types';
import { PartnerApplicationService } from './partner-application.service';
import { PartnerApplicationDecisionDto, PartnerApplicationView, PartnerApplications, PartnerApplied, PartnerApplyDto } from './partner-application.types';
import { PartnerHoldService } from './partner-hold.service';
import { PartnerHoldDto, PartnerHoldLiftDto, PartnerHoldView } from './partner-hold.types';

/**
 * 2026-12-26 — PARTNERS, AS OUR STAFF KEEP THEM: put on hold and let go on (partner-hold.service.ts), the proof of a payment seen
 * (CarrierSettleService.prove), and the companies that apply from seebuyget.com/partner (partner-application.service.ts).
 */
@Controller('sbg')
export class PartnerStaffController {
  constructor(
    private readonly holds: PartnerHoldService,
    private readonly applications: PartnerApplicationService,
    private readonly weeks: CarrierSettleService,
  ) {}

  /** On hold at once, by one member of staff with why: nothing new under its name. What is on its way goes on, and is paid. */
  @Roles('operator')
  @Post('entities/:entityId/hold')
  hold(@Param('entityId') entityId: string, @Body() dto: PartnerHoldDto, @Actor() actor: IntrospectionResult): PartnerHoldView {
    return this.holds.hold(entityId, dto.reason, auditActor(actor, dto.by));
  }

  @Roles('operator')
  @Post('entities/:entityId/hold/lift')
  lift(@Param('entityId') entityId: string, @Body() dto: PartnerHoldLiftDto, @Actor() actor: IntrospectionResult): PartnerHoldView {
    return this.holds.lift(entityId, dto.note, auditActor(actor, dto.by));
  }

  /** A payment its hand says never came, and the carrier showed our staff that it did: it stands, and what it stopped starts again. */
  @Roles('operator')
  @Post('entities/:entityId/carrier-payments/:settlementId/proven')
  proven(@Param('entityId') entityId: string, @Param('settlementId') settlementId: string, @Body() dto: ProvenDto, @Actor() actor: IntrospectionResult): SettlementRow {
    return this.weeks.prove(entityId, settlementId, dto.reason, auditActor(actor, dto.by));
  }

  /** A company applies, from the Partner app's own page: no sign-in. Five from one caller in a quarter of an hour. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(5, 15 * 60)
  @Post('partner-applications')
  apply(@Body() dto: PartnerApplyDto): Promise<PartnerApplied> {
    return this.applications.apply(dto);
  }

  @Roles('operator')
  @Get('partner-applications')
  list(): PartnerApplications {
    return this.applications.list();
  }

  /** Go on with it — a draft company, and its person invited to the Partner app — or not now, with why. */
  @Roles('operator')
  @Post('partner-applications/:reference/decision')
  decide(@Param('reference') reference: string, @Body() dto: PartnerApplicationDecisionDto, @Actor() actor: IntrospectionResult): Promise<PartnerApplicationView> {
    return this.applications.decide(reference, dto.takeOn, dto.note, auditActor(actor, dto.by));
  }
}
