import { Body, Controller, Header, HttpCode, Post, Req, Res, StreamableFile, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { Public } from '../../foundation/auth/public.decorator';
import { RateLimit, RateLimitGuard } from '../../foundation/http/rate-limit.guard';
import { isSandbox } from '../../foundation/runtime/sandbox';
import { legalFileOut } from './legal.controller';
import { LegalService } from './legal.service';
import { AdviceCodeSent, AdviceEnterDto, AdviceFileDto, AdviceLinkDto, AdviceLinkView, AdviceQuestionDto, AdviceQuestionView, AdviceSayDto, AdviceSession, AdviceSessionDto, AdviceView } from './legal.types';
import { screenOf, type AskedIn } from './reader-language.service';

/**
 * 2026-12-30 — THE DOORS OF A LEGAL ADVISER (legal.service.ts). No account with us: a link staff made, and a code to the email address staff
 * wrote down. Everything travels in the body of a request, the link's own code too: an address is written down by every server it passes.
 */
@Public()
@UseGuards(RateLimitGuard)
@Controller('sbg/legal-advice')
export class LegalAdviceController {
  constructor(private readonly legal: LegalService) {}

  /** Who the link is for, before the code: never a question. Few tries: a code is not for guessing. */
  @RateLimit(40, 15 * 60)
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Post('look')
  look(@Body() dto: AdviceLinkDto): AdviceLinkView {
    return this.legal.look(dto.code, dto.session);
  }

  @RateLimit(20, 15 * 60)
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Post('code')
  code(@Body() dto: AdviceLinkDto, @Req() req: AskedIn): AdviceCodeSent {
    const { code } = this.legal.sendCode(dto.code, screenOf(req));
    return isSandbox() ? { sent: true, code } : { sent: true };
  }

  @RateLimit(40, 15 * 60)
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Post('enter')
  enter(@Body() dto: AdviceEnterDto): AdviceSession {
    return this.legal.enter(dto.code, dto.otp);
  }

  @RateLimit(300, 15 * 60)
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Post('read')
  read(@Body() dto: AdviceSessionDto): AdviceView {
    return this.legal.read(dto.code, dto.session);
  }

  @RateLimit(600, 15 * 60)
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Post('opened')
  opened(@Body() dto: AdviceQuestionDto): AdviceQuestionView {
    return this.legal.opened(dto.code, dto.session, dto.questionId);
  }

  /** A remark, or a proposed answer with a document. */
  @RateLimit(100, 15 * 60)
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Post('say')
  say(@Body() dto: AdviceSayDto): AdviceQuestionView {
    return this.legal.advise(dto.code, dto.session, { questionId: dto.questionId, words: dto.words, nations: dto.nations, file: dto.file, fileName: dto.fileName });
  }

  @RateLimit(100, 15 * 60)
  @HttpCode(200)
  @Post('file')
  file(@Body() dto: AdviceFileDto, @Res({ passthrough: true }) res: Response): StreamableFile {
    const { file, bytes } = this.legal.adviceFile(dto.code, dto.session, dto.entryId);
    return legalFileOut(file, bytes, res);
  }
}
