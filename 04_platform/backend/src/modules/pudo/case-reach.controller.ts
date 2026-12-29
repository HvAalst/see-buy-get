import { Body, Controller, Get, Header, Param, Post, Query } from '@nestjs/common';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { CaseReachService } from './case-reach.service';
import { CASE_PARTIES, CaseDriverSaidDto, CaseNoAnswerDto, CaseNumber, CaseReach, type CasePartyKind } from './case-reach.types';
import { CaseStaffDto } from './flag-case.dto';
import { FlagCase } from './flag-case.types';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { namedStaff, staffOf } from './staff-of';

/** 2026-12-28 — who to call about a case, and what to do from it (case-reach.types.ts): network staff's, each act by name. */
@Controller('sbg')
export class CaseReachController {
  constructor(private readonly reach: CaseReachService) {}

  @Roles('operator')
  @Get('flag-cases/:caseId/reach')
  of(@Param('caseId') caseId: string): CaseReach {
    return this.reach.of(caseId);
  }

  /** One number, when it is asked for: recorded against who asked, their own sign-in on a live server; no cache keeps it. */
  @Roles('operator')
  @Get('flag-cases/:caseId/reach/:party')
  @Header('Cache-Control', 'private, no-store')
  number(@Param('caseId') caseId: string, @Param('party') party: string, @Actor() actor: IntrospectionResult, @Query('of') of?: string): CaseNumber {
    namedStaff(actor, undefined, said('refuse.caseReach.namedSignIn'));
    if (!(CASE_PARTIES as readonly string[]).includes(party)) throw refused('NOT_FOUND', said('refuse.caseReach.nobodyOfThatKind'));
    return this.reach.number(caseId, party as CasePartyKind, staffOf(actor), actor?.did ?? actor?.sub ?? 'operator', Date.now(), of);
  }

  @Roles('operator')
  @Post('flag-cases/:caseId/no-answer')
  noAnswer(@Param('caseId') caseId: string, @Body() dto: CaseNoAnswerDto, @Actor() actor: IntrospectionResult): FlagCase {
    return this.reach.noAnswer(caseId, dto.party, staffOf(actor, dto.by), Date.now(), dto.of);
  }

  @Roles('operator')
  @Post('flag-cases/:caseId/ask-driver')
  ask(@Param('caseId') caseId: string, @Body() dto: CaseStaffDto, @Actor() actor: IntrospectionResult): Promise<FlagCase> {
    return this.reach.ask(caseId, staffOf(actor, dto?.by));
  }

  @Roles('operator')
  @Post('flag-cases/:caseId/driver-said')
  driverSaid(@Param('caseId') caseId: string, @Body() dto: CaseDriverSaidDto, @Actor() actor: IntrospectionResult): Promise<FlagCase> {
    return this.reach.driverSaid(caseId, dto.said, staffOf(actor, dto.by));
  }
}
