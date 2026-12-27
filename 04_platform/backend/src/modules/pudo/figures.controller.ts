import { Body, Controller, Get, Param, Post, Query, Req } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional, ApiQuery } from '@nestjs/swagger';
import { IsArray, IsIn, IsObject, IsOptional, IsString, MaxLength } from 'class-validator';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { COUNTRY_PICKED_HEADER, pickedScope } from '../../foundation/auth/staff-country.interceptor';
import { FigureAskDto, FigureAskView, FigureChanges } from './figure-ask.types';
import { FigureAskService } from './figure-ask.service';
import { FIGURE_MEASURES, FIGURE_PERIODS, type FigureAnswer } from './figures';
import { FiguresService, type FigureList, type FigureView } from './figures.service';
import { staffOf } from './staff-of';

export class FigureProposeDto {
  /** Staff words, as typed: 3 to 80 characters. */
  @IsString() @MaxLength(120) name!: string;
  /** count, kg, paid, fee, holdingByUs, onTime, tripHours or shelfHours. A measure the facts do not keep is refused with why, and kept as a wish. */
  @ApiProperty({ enum: FIGURE_MEASURES }) @IsString() @MaxLength(40) measure!: string;
  /** Dimension → the values kept, e.g. `{ outcome: ['delivered'], capital: ['yes'] }`. Dimensions: country, city, capital, place, placeKind, vehicle, handover, border, outcome. */
  @ApiPropertyOptional({ type: 'object', additionalProperties: true }) @IsOptional() @IsObject() filters?: Record<string, unknown>;
  /** A share: of what the filters keep, the part these keep too, e.g. `{ vehicle: ['bike'] }`. */
  @ApiPropertyOptional({ type: 'object', additionalProperties: true }) @IsOptional() @IsObject() share?: Record<string, unknown>;
  /** 0 to 2 of the dimensions, or day, week or month (one by time at most). */
  @ApiPropertyOptional({ type: [String] }) @IsOptional() @IsArray() split?: string[];
  @ApiPropertyOptional({ enum: FIGURE_PERIODS }) @IsOptional() @IsIn(FIGURE_PERIODS as unknown as string[]) period?: string;
  /** Who is at the keyboard, where the sign-in cannot say (a sandbox's shared key). */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class FigureStaffDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class FigureReasonDto {
  @IsString() @MaxLength(500) reason!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) by?: string;
}

/**
 * 2026-12-20 — THE CONSOLE'S FIGURES (figures.ts, figures.service.ts): the named figures, each answered over the daily counts for a period,
 * within the reader's countries only. Read by every working role; added, approved, declined and withdrawn by staff who keep the money
 * (the practice of finance owning the reporting catalogue): one asks, a different one approves.
 */
@Controller('sbg/figures')
export class FiguresController {
  constructor(
    private readonly figures: FiguresService,
    private readonly asks: FigureAskService,
  ) {}

  /** Every figure: built-in first, then those in use and waiting; the wishes the facts could not give; when the counts were last worked out. */
  @Roles('operator')
  @Get()
  list(@Actor() actor?: IntrospectionResult, @Req() req?: { header(name: string): string | undefined }): FigureList & { ai: boolean } {
    // The towns to merge: in the reader's countries only, as the answers are.
    const scope = actor?.staffCountries ? pickedScope(req?.header(COUNTRY_PICKED_HEADER), actor.staffCountries) : null;
    return { ...this.figures.list(this.reader(actor), Date.now(), scope), ai: this.asks.on() };
  }

  /** 2026-12-27 — the largest changes of the last whole week against the one before, over the reader's countries: what moved, never why. */
  @Roles('operator')
  @Get('changes')
  changes(@Actor() actor?: IntrospectionResult, @Req() req?: { header(name: string): string | undefined }): FigureChanges {
    return this.figures.changes(actor?.staffCountries ? pickedScope(req?.header(COUNTRY_PICKED_HEADER), actor.staffCountries) : null);
  }

  /** 2026-12-27 — a question in the reader's own words: which figure answers it, and for which days. The figure is counted when it is opened, over the reader's countries. */
  @Roles('operator')
  @Post('ask')
  ask(@Body() dto: FigureAskDto, @Actor() actor: IntrospectionResult): Promise<FigureAskView> {
    return this.asks.ask(dto.question, staffOf(actor, dto.by));
  }

  /**
   * One figure answered: `period` week (Sunday to Saturday), month or quarter holding `at` (YYYY-MM-DD, today where none), or days from
   * `from` to `to`. Counted over the reader's countries only (the console's country picker narrows it to one of them).
   */
  @Roles('operator')
  @Get(':figureId/answer')
  @ApiQuery({ name: 'period', required: false, enum: FIGURE_PERIODS })
  @ApiQuery({ name: 'at', required: false })
  @ApiQuery({ name: 'from', required: false })
  @ApiQuery({ name: 'to', required: false })
  answer(
    @Param('figureId') figureId: string,
    @Query('period') period?: string,
    @Query('at') at?: string,
    @Query('from') from?: string,
    @Query('to') to?: string,
    @Actor() actor?: IntrospectionResult,
    @Req() req?: { header(name: string): string | undefined },
  ): FigureAnswer & { places?: Record<string, string> } {
    // A named member of staff: their countries, or the one picked of them. The setup key on a laptop: every country.
    const scope = actor?.staffCountries ? pickedScope(req?.header(COUNTRY_PICKED_HEADER), actor.staffCountries) : null;
    return this.figures.answer(figureId, { period, at, from, to }, scope);
  }

  @Roles('operator')
  @Post()
  propose(@Body() dto: FigureProposeDto, @Actor() actor: IntrospectionResult): FigureView {
    const { by, ...def } = dto;
    return this.figures.propose(def, staffOf(actor, by));
  }

  @Roles('operator')
  @Post(':figureId/approve')
  approve(@Param('figureId') figureId: string, @Body() dto: FigureStaffDto, @Actor() actor: IntrospectionResult): FigureView {
    return this.figures.approve(figureId, staffOf(actor, dto?.by));
  }

  @Roles('operator')
  @Post(':figureId/decline')
  decline(@Param('figureId') figureId: string, @Body() dto: FigureReasonDto, @Actor() actor: IntrospectionResult): FigureView {
    return this.figures.decline(figureId, dto.reason, staffOf(actor, dto.by));
  }

  @Roles('operator')
  @Post(':figureId/withdraw')
  withdraw(@Param('figureId') figureId: string, @Body() dto: FigureReasonDto, @Actor() actor: IntrospectionResult): FigureView {
    return this.figures.withdraw(figureId, dto.reason, staffOf(actor, dto.by));
  }

  /** Who reads: nothing is "mine" for a sign-in that cannot say who it is (a sandbox's shared key). */
  private reader(actor: IntrospectionResult | undefined) {
    return actor?.actorName ? staffOf(actor) : undefined;
  }
}
