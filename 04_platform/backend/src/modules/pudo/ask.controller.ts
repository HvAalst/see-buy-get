import { Body, Controller, Get, HttpCode, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiHeader } from '@nestjs/swagger';
import { auditActor } from '../../foundation/auth/acting';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Public } from '../../foundation/auth/public.decorator';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { RateLimit, RateLimitGuard } from '../../foundation/http/rate-limit.guard';
import { AskService } from './ask.service';
import { AskDto, AskHelpedDto, AskHelpedView, AskQuestionList, AskQuestionView, AskSettleDto, AskStaffDto, AskView } from './ask.types';
import { LANG_HEADER, langOf, type AskedIn } from './reader-language.service';

/** 2026-12-24 — QUESTIONS IN THE HELP (ask.service.ts): anybody asks, signed in or not; staff read what our pages did not answer. */
@Controller('sbg')
export class AskController {
  constructor(private readonly asks: AskService) {}

  /**
   * A question, answered from our own pages: the help, the lessons of the app it is asked in, the directory and the countries that are open.
   * No sign-in, and none is read: the answer is the same whoever asks, and says nothing of anybody's parcel or account.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(30, 10 * 60)
  @ApiHeader({ name: LANG_HEADER, required: false, description: 'The language the app speaks: the pages are titled in it. The answer is in the language of the question.' })
  @HttpCode(200)
  @Post('ask')
  ask(@Body() dto: AskDto, @Req() req: AskedIn): Promise<AskView> {
    return this.asks.ask({ question: dto.question, app: dto.app, lang: langOf(req) ?? 'en', ...(dto.country ? { country: dto.country } : {}) });
  }

  /** "Did this answer your question?" A no keeps the question for our staff, without who asked it. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(60, 10 * 60)
  @HttpCode(200)
  @Post('ask/helped')
  helped(@Body() dto: AskHelpedDto): AskHelpedView {
    return this.asks.helped(dto.askId, dto.helped);
  }

  /** A question from a member of staff, answered from the staff's own help. */
  @Roles('operator')
  @HttpCode(200)
  @Post('ops/ask')
  askStaff(@Body() dto: AskStaffDto): Promise<AskView> {
    return this.asks.askStaff(dto.question);
  }

  /** The questions our pages did not answer: open ones by default, the one asked most first. */
  @Roles('operator')
  @Get('ops/questions')
  questions(@Query('status') status?: string): AskQuestionList {
    return this.asks.questions(status === 'done' ? 'done' : 'open');
  }

  /** Done with — a page answers it now, or it is not about SeeBuyGet — or open again. */
  @Roles('operator')
  @HttpCode(200)
  @Post('ops/questions/:id')
  settle(@Param('id') id: string, @Body() dto: AskSettleDto, @Actor() actor: IntrospectionResult): AskQuestionView {
    return this.asks.settle(id, { state: dto.state, ...(dto.settled ? { settled: dto.settled } : {}), ...(dto.note ? { note: dto.note } : {}) }, auditActor(actor, dto.by));
  }
}
