import { Controller, Get, Header, Param, Query } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { AgentService } from './agent.service';
import { DriverService } from './driver.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { WorkDaysService } from './work-days.service';
import { NUMBERS_PERIODS, NumbersView } from './work-days.types';

/**
 * 2026-12-27 — YOUR NUMBERS (work-days.service.ts): what a driver or a shop did in a week, a month or a year, when it is busy, and how well.
 * Each is read by the one it is about and nobody else: not the people at a shop's counter (no @AtTheCounter), and not staff, who have
 * no need of one person's record to answer a question about the network (the figures do that, with nobody in them).
 */
@Controller('sbg')
export class WorkDaysController {
  constructor(
    private readonly work: WorkDaysService,
    private readonly drivers: DriverService,
    private readonly agents: AgentService,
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
}
