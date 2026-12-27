import { Controller, Get, Query, Req } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { COUNTRY_PICKED_HEADER, pickedScope } from '../../foundation/auth/staff-country.interceptor';
import { UseDaysService } from './use-days.service';
import { USE_SPANS, UseActsView } from './use-days.types';

type Asked = { header(name: string): string | undefined };

/** 2026-12-27 — WHERE PEOPLE STOP IN OUR APPS (use-days.service.ts), read by staff: counts with nobody in them, over the reader's countries only. */
@Controller('sbg/ops/use')
export class UseDaysController {
  constructor(private readonly use: UseDaysService) {}

  /** What the server refused, per country, app and act, the most refused first: over the last 7, 30 (unless asked) or 90 days. */
  @Roles('operator')
  @Get('acts')
  @ApiQuery({ name: 'days', required: false, enum: [...USE_SPANS] })
  acts(@Query('days') days?: string, @Actor() actor?: IntrospectionResult, @Req() req?: Asked): UseActsView {
    return this.use.acts(days ? Number(days) : undefined, scopeOf(actor, req));
  }
}

/** A named member of staff: their countries, or the one picked of them. The setup key on a laptop: every country. */
function scopeOf(actor: IntrospectionResult | undefined, req: Asked | undefined): readonly string[] | null {
  return actor?.staffCountries ? pickedScope(req?.header(COUNTRY_PICKED_HEADER), actor.staffCountries) : null;
}
