import { Body, Controller, Get, HttpCode, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { AuthService } from '../../foundation/auth/auth.service';
import { Public } from '../../foundation/auth/public.decorator';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { COUNTRY_PICKED_HEADER, pickedScope } from '../../foundation/auth/staff-country.interceptor';
import { RateLimit, RateLimitGuard } from '../../foundation/http/rate-limit.guard';
import { USE_OFF_HEADER } from './use-days.middleware';
import { UseDaysService } from './use-days.service';
import { VisitDaysService } from './visit-days.service';
import { VisitsView } from './visit-days.types';
import { UseHealthService } from './use-health.service';
import { UseHealthView } from './use-health.types';
import { USE_SPANS, UseActsView, UsePathsView, UseReportDto, UseReportTaken } from './use-days.types';

type Asked = { header(name: string): string | undefined };

/** 2026-12-27 — WHERE PEOPLE STOP IN OUR APPS (use-days.service.ts), read by staff: counts with nobody in them, over the reader's countries only. */
@Controller('sbg/ops/use')
export class UseDaysController {
  constructor(private readonly use: UseDaysService, private readonly healths: UseHealthService, private readonly visited: VisitDaysService) {}

  /** What the server refused, per country, app and act, the most refused first: over the last 7, 30 (unless asked) or 90 days. */
  @Roles('operator')
  @Get('acts')
  @ApiQuery({ name: 'days', required: false, enum: [...USE_SPANS] })
  acts(@Query('days') days?: string, @Actor() actor?: IntrospectionResult, @Req() req?: Asked): UseActsView {
    return this.use.acts(days ? Number(days) : undefined, scopeOf(actor, req));
  }

  /** How far people get in the longer paths of our apps, the path that loses most people first: over the last 7, 30 (unless asked) or 90 days. */
  @Roles('operator')
  @Get('paths')
  @ApiQuery({ name: 'days', required: false, enum: [...USE_SPANS] })
  paths(@Query('days') days?: string, @Actor() actor?: IntrospectionResult, @Req() req?: Asked): UsePathsView {
    return this.use.paths(days ? Number(days) : undefined, scopeOf(actor, req));
  }

  /** Each release of each app beside the one before, the errors in our own code, and what goes less well than it did. */
  @Roles('operator')
  @Get('health')
  @ApiQuery({ name: 'days', required: false, enum: [...USE_SPANS] })
  health(@Query('days') days?: string, @Actor() actor?: IntrospectionResult, @Req() req?: Asked): UseHealthView {
    return this.healths.health(days ? Number(days) : undefined, scopeOf(actor, req));
  }

  /** 2026-12-28 — visits to our site by new visitors: how many opened it, tapped, began and finished a sign-up, by where they came from and what they tapped first. */
  @Roles('operator')
  @Get('visits')
  @ApiQuery({ name: 'days', required: false, enum: [...USE_SPANS] })
  visits(@Query('days') days?: string, @Actor() actor?: IntrospectionResult, @Req() req?: Asked): VisitsView {
    return this.visited.read(days ? Number(days) : undefined, scopeOf(actor, req));
  }
}

/** SLICES 4 AND 5 — what the apps add up by themselves comes in here (shared/steps.ts, shared/faults.ts). */
@Controller('sbg/use')
export class UseReportController {
  constructor(private readonly use: UseDaysService, private readonly auth: AuthService, private readonly visited: VisitDaysService) {}

  /**
   * An app's sums since the last time. Open to everybody, for a sign-in is where many stop. A sign-in that is sent along is read for the country and
   * the town of its account, as with every other request, and a wrong or old one is read as none. One answer whatever was sent that the door could read.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(600, 10 * 60)
  @HttpCode(200)
  @Post('report')
  report(@Body() dto: UseReportDto, @Req() req: Asked): UseReportTaken {
    const token = /^Bearer (.+)$/.exec(req.header('authorization') ?? '')?.[1];
    const who = token ? this.auth.introspect(token) : undefined;
    const from = { client: req.header('x-sbg-client'), userAgent: req.header('user-agent'), lang: req.header('x-sbg-lang'), readCountry: req.header('cf-ipcountry'), off: req.header(USE_OFF_HEADER) === 'off' };
    // Two switches a country turns on apart (country-checklist.ts): each is asked for itself, and the app goes quiet only where both are off.
    const used = this.use.report({ ...from, auth: who?.active ? who : undefined }, dto);
    const visited = this.visited.report(from, dto.visits);
    return { counting: used || visited };
  }
}

/** A named member of staff: their countries, or the one picked of them. The setup key on a laptop: every country. */
function scopeOf(actor: IntrospectionResult | undefined, req: Asked | undefined): readonly string[] | null {
  return actor?.staffCountries ? pickedScope(req?.header(COUNTRY_PICKED_HEADER), actor.staffCountries) : null;
}
