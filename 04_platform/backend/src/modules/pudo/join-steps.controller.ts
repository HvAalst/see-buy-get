import { Body, Controller, Get, HttpCode, Post, Query, UseGuards } from '@nestjs/common';
import { Public } from '../../foundation/auth/public.decorator';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { RateLimit, RateLimitGuard } from '../../foundation/http/rate-limit.guard';
import { JoinStepsService } from './join-steps.service';
import { JoinStepCounted, JoinStepDto, JoinStepsView } from './join-steps.types';

/** 2026-12-25 — WHERE PEOPLE STOP WHEN THEY SIGN UP (join-steps.service.ts): the front page counts each step; staff read the counts. */
@Controller('sbg')
export class JoinStepsController {
  constructor(private readonly steps: JoinStepsService) {}

  /**
   * A step of a sign-up came on screen. No sign-in, and none is read: nothing of the caller is kept, only the day's count
   * for that country, kind of account and step. One answer whatever was sent that the door could read.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(60, 10 * 60)
  @HttpCode(200)
  @Post('join/steps')
  step(@Body() dto: JoinStepDto): JoinStepCounted {
    this.steps.note(dto);
    return { ok: true };
  }

  /** The steps counted over the last days (30 unless asked, at most 90), the one that stops most people first. */
  @Roles('operator')
  @Get('ops/join-steps')
  read(@Query('days') days?: string): JoinStepsView {
    return this.steps.read(days ? Number(days) : undefined);
  }
}
