import { Body, Controller, Get, Param, Post, Put, UseGuards } from '@nestjs/common';
import { auditActor } from '../../foundation/auth/acting';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Public } from '../../foundation/auth/public.decorator';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { staffMay } from '../../foundation/auth/staff-roles';
import { RateLimit, RateLimitGuard } from '../../foundation/http/rate-limit.guard';
import { CarrierSettleService } from './carrier-settle.service';
import { ProvenDto, SettlementRow } from './carrier.types';
import { PartnerApplicationService } from './partner-application.service';
import { PartnerApplicationDecisionDto, PartnerApplicationView, PartnerApplications, PartnerApplied, PartnerApplyDto } from './partner-application.types';
import { PartnerContactService } from './partner-contact.service';
import { PartnerContactDto, PartnerContactView, PartnerLookCode, PartnerLookDto, PartnerStandings } from './partner-contact.types';
import { PartnerHoldService } from './partner-hold.service';
import { PartnerHoldDto, PartnerHoldLiftDto, PartnerHoldView } from './partner-hold.types';
import { PartnerLookService } from './partner-look.service';
import { PartnerSession } from './partner-member.service';
import { PartnerStandingService } from './partner-standing.service';

/**
 * 2026-12-26 — PARTNERS, AS OUR STAFF KEEP THEM: put on hold and let go on (partner-hold.service.ts), the proof of a payment seen
 * (CarrierSettleService.prove), and the companies that apply from seebuyget.com/partner (partner-application.service.ts).
 *
 * 2026-12-29 — and a member of our staff for each: its contact (partner-contact.service.ts), its app opened from the console as the
 * partner sees it, to read (partner-look.service.ts), and where each partner stands on its way in (partner-standing.service.ts).
 */
@Controller('sbg')
export class PartnerStaffController {
  constructor(
    private readonly holds: PartnerHoldService,
    private readonly applications: PartnerApplicationService,
    private readonly weeks: CarrierSettleService,
    private readonly contacts: PartnerContactService,
    private readonly looks: PartnerLookService,
    private readonly standings: PartnerStandingService,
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
  list(@Actor() actor: IntrospectionResult): PartnerApplications {
    const all = this.applications.list();
    if (!staffMay(actor.staffRoles, 'admin')) return all;
    return { ...all, items: all.items.map((a) => (a.state === 'open' ? { ...a, choices: this.contacts.choicesFor(a.country, actor.revocationKey) } : a)) };
  }

  /** Go on with it — a draft company, and its person invited to the Partner app — or not now, with why. */
  @Roles('operator')
  @Post('partner-applications/:reference/decision')
  async decide(@Param('reference') reference: string, @Body() dto: PartnerApplicationDecisionDto, @Actor() actor: IntrospectionResult): Promise<PartnerApplicationView> {
    const by = auditActor(actor, dto.by);
    // Asked before anything is made: a contact who cannot be one leaves the request open.
    const contact = dto.takeOn ? this.contacts.forRequest(this.applications.countryOf(reference), dto, actor) : undefined;
    const decided = await this.applications.decide(reference, dto.takeOn, dto.note, by);
    if (contact && decided.entityId) this.contacts.set(decided.entityId, contact, by);
    return decided;
  }

  /* --------------------------------------------------------------------------- its contact -- */

  /** Its contact and who helps; and, for an administrator, who can be chosen. */
  @Roles('operator')
  @Get('entities/:entityId/partner-contact')
  contactOf(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): PartnerContactView {
    return this.contacts.viewFor(entityId, actor);
  }

  @Roles('operator')
  @Put('entities/:entityId/partner-contact')
  setContact(@Param('entityId') entityId: string, @Body() dto: PartnerContactDto, @Actor() actor: IntrospectionResult): PartnerContactView {
    this.contacts.set(entityId, dto, auditActor(actor, dto.by));
    return this.contacts.viewFor(entityId, actor);
  }

  /** Where each partner stands, from the invitation to its first day of work: those that stopped first. */
  @Roles('operator')
  @Get('partners/standing')
  standing(@Actor() actor: IntrospectionResult): PartnerStandings {
    return this.standings.list(actor);
  }

  /* ------------------------------------------------------------------------- looking along -- */

  /** A code that opens the Partner app as this partner sees it, to read: once, within two minutes. On record with who asked. */
  @Roles('operator')
  @Post('entities/:entityId/partner-look')
  look(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): PartnerLookCode {
    return this.looks.start(entityId, actor);
  }

  /** The Partner app takes it: no sign-in of its own, the code is the key. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @Post('partner/look')
  lookWith(@Body() dto: PartnerLookDto): PartnerSession {
    return this.looks.take(dto.code);
  }
}
