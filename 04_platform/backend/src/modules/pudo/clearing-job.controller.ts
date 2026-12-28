import { Body, Controller, Get, Header, Optional, Param, Post, Query, UseGuards } from '@nestjs/common';
import { auditActor } from '../../foundation/auth/acting';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Public } from '../../foundation/auth/public.decorator';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { RateLimit, RateLimitGuard } from '../../foundation/http/rate-limit.guard';
import { BusinessMemberGuard } from './business-member.guard';
import { BusinessService, type ActingMember } from './business.service';
import { ClearingJobService } from './clearing-job.service';
import {
  ChooseClearingOfferDto,
  ClearingJobFileQueryDto,
  ClearingJobFileView,
  ClearingJobMine,
  ClearingJobOfferDto,
  ClearingJobStaffList,
  ClearingJobsOpen,
  ClearingWork,
  ClearingWorkRow,
  NewClearingJobDto,
  OpenClearingJobsQueryDto,
} from './clearing-job.types';
import { ClearingMandateService } from './clearing-mandate.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/**
 * 2026-12-28 — THE DOORS OF THE CLEARING JOBS (clearing-job.service.ts). The trader puts one out on its own file, reads the offers and
 * chooses; a clearing agent reads the open ones and says its fee. Everybody reads that there is work and where. Staff read all of it and
 * change nothing: a staff sign-in passes every role check, so it is refused by name at each act.
 */
@Controller('sbg')
@UseGuards(BusinessMemberGuard)
export class ClearingJobController {
  constructor(
    private readonly jobs: ClearingJobService,
    private readonly businesses: BusinessService,
    @Optional() private readonly mandates?: ClearingMandateService,
  ) {}

  /* ------------------------------------------------------------------ the trader -- */

  /** One of its files: whether its clearing may be put out, what the form starts from, and the last job on it with its offers. */
  @Roles('business')
  @Get('business/me/clearing-jobs/file')
  file(@Query() q: ClearingJobFileQueryDto, @Actor() actor: IntrospectionResult): ClearingJobFileView {
    return this.jobs.fileView(q.fileKind, q.fileId, this.own(actor).entity.entityId);
  }

  @Roles('business')
  @Post('business/me/clearing-jobs')
  put(@Body() dto: NewClearingJobDto, @Actor() actor: IntrospectionResult): ClearingJobMine {
    return this.jobs.put(dto, this.hand(actor));
  }

  @Roles('business')
  @Post('business/me/clearing-jobs/:jobId/withdraw')
  withdraw(@Param('jobId') jobId: string, @Actor() actor: IntrospectionResult): ClearingJobMine {
    return this.jobs.withdraw(jobId, this.hand(actor));
  }

  /** Choose one of the offers: the agent is appointed on the file, and its fee is the one it offered. */
  @Roles('business')
  @Post('business/me/clearing-jobs/:jobId/choose')
  choose(@Param('jobId') jobId: string, @Body() dto: ChooseClearingOfferDto, @Actor() actor: IntrospectionResult): ClearingJobMine {
    const hand = this.hand(actor);
    const authorise = dto.authorise ? { terms: dto.authorise, signer: this.mandates?.signerOf(actor) } : undefined;
    return this.jobs.choose(jobId, dto.offerId, { ...hand, name: auditActor(actor), ...(actor.did ? { did: actor.did } : {}) }, authorise);
  }

  /* ------------------------------------------------------------------ the agent -- */

  /** The open jobs, for a company that clears. Nothing for any other. */
  @Roles('business')
  @Get('business/me/clearing-work')
  work(@Actor() actor: IntrospectionResult): ClearingWork {
    return this.jobs.workFor(this.own(actor).entity.entityId);
  }

  @Roles('business')
  @Post('business/me/clearing-work/:jobId/offer')
  offer(@Param('jobId') jobId: string, @Body() dto: ClearingJobOfferDto, @Actor() actor: IntrospectionResult): ClearingWorkRow {
    return this.jobs.offer(jobId, dto, this.hand(actor));
  }

  @Roles('business')
  @Post('business/me/clearing-work/:jobId/offer/withdraw')
  withdrawOffer(@Param('jobId') jobId: string, @Actor() actor: IntrospectionResult): ClearingWorkRow {
    return this.jobs.withdrawOffer(jobId, this.hand(actor));
  }

  /* ------------------------------------------------------------------ everybody, and staff -- */

  /** That there is clearing work, and where: what an agent who is not with us yet reads on the front page. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(120, 15 * 60)
  @Header('Cache-Control', 'public, max-age=60')
  @Get('clearing-jobs/open')
  open(@Query() q: OpenClearingJobsQueryDto): ClearingJobsOpen {
    return { items: this.jobs.openList(q).slice(0, 100) };
  }

  @Roles('operator')
  @Get('clearing/jobs')
  staff(): ClearingJobStaffList {
    return { items: this.jobs.staffList() };
  }

  private own(actor: IntrospectionResult): ActingMember {
    if (actor?.role !== 'business') throw refused('FORBIDDEN', said('refuse.clearingJob.businessOnly'));
    return this.businesses.requireMember(actor);
  }

  /** Whoever acts for the company: a viewer reads and does nothing. */
  private hand(actor: IntrospectionResult): { entityId: string; name: string } {
    const acting = this.own(actor);
    if (!this.businesses.mayAct(acting)) throw refused('FORBIDDEN', said('refuse.clearingJob.viewer'));
    return { entityId: acting.entity.entityId, name: acting.member.name };
  }
}
