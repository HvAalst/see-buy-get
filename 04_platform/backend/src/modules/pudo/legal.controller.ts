import { Body, Controller, Get, Header, HttpCode, Param, Post, Put, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { isStaffAccount } from '../../foundation/auth/setup-key';
import { staffMay } from '../../foundation/auth/staff-roles';
import { LegalService, type LegalStaff } from './legal.service';
import { LegalAdviserView, LegalAnswerDto, LegalBoardView, LegalQuestionDto, LegalQuestionView, LegalReadDto, LegalSayDto, LegalShareChangeDto, LegalShareDto, LegalWhyDto, type LegalFile } from './legal.types';
import { staffOf } from './staff-of';

/**
 * 2026-12-30 — THE LEGAL QUESTIONS IN THE CONSOLE (legal.service.ts), for staff. Every working role reads them, in the countries they work
 * in; administration writes, decides, and gives an adviser a link. Whoever does it is on record by their own sign-in: what we go by, and
 * who was shown what, is read back years later. The adviser's own doors are legal-advice.controller.ts.
 */
@Controller('sbg/legal')
export class LegalController {
  constructor(private readonly legal: LegalService) {}

  @Roles('operator')
  @Get()
  @Header('Cache-Control', 'private, no-store')
  board(@Actor() actor: IntrospectionResult): LegalBoardView {
    return this.legal.board(readerOf(actor));
  }

  @Roles('operator')
  @Get('questions/:questionId')
  @Header('Cache-Control', 'private, no-store')
  question(@Param('questionId') questionId: string): LegalQuestionView {
    return this.legal.question(questionId);
  }

  @Roles('operator')
  @Post('questions')
  add(@Body() dto: LegalQuestionDto, @Actor() actor: IntrospectionResult): LegalQuestionView {
    return this.legal.add(dto, writerOf(actor, dto.by));
  }

  @Roles('operator')
  @Put('questions/:questionId')
  change(@Param('questionId') questionId: string, @Body() dto: LegalQuestionDto, @Actor() actor: IntrospectionResult): LegalQuestionView {
    return this.legal.change(questionId, dto, writerOf(actor, dto.by));
  }

  /** A note our staff alone read, or a word to one adviser. */
  @Roles('operator')
  @Post('questions/:questionId/words')
  say(@Param('questionId') questionId: string, @Body() dto: LegalSayDto, @Actor() actor: IntrospectionResult): LegalQuestionView {
    return this.legal.say(questionId, dto.words, dto.adviserId, writerOf(actor, dto.by));
  }

  /** What this adviser remarked needs nothing more of us. */
  @Roles('operator')
  @Post('questions/:questionId/read/:adviserId')
  @HttpCode(200)
  read(@Param('questionId') questionId: string, @Param('adviserId') adviserId: string, @Body() dto: LegalReadDto, @Actor() actor: IntrospectionResult): LegalQuestionView {
    return this.legal.markRead(questionId, adviserId, writerOf(actor, dto.by));
  }

  /** What we go by, for these countries: on somebody's word, or an adviser's proposal taken over. */
  @Roles('operator')
  @Post('questions/:questionId/answers')
  answer(@Param('questionId') questionId: string, @Body() dto: LegalAnswerDto, @Actor() actor: IntrospectionResult): LegalQuestionView {
    return this.legal.answer(questionId, dto, writerOf(actor, dto.by));
  }

  @Roles('operator')
  @Post('questions/:questionId/answers/:answerId/take-back')
  @HttpCode(200)
  takeBack(@Param('questionId') questionId: string, @Param('answerId') answerId: string, @Body() dto: LegalWhyDto, @Actor() actor: IntrospectionResult): LegalQuestionView {
    return this.legal.takeBack(questionId, answerId, dto.why, writerOf(actor, dto.by));
  }

  @Roles('operator')
  @Post('questions/:questionId/proposals/:proposalId/decline')
  @HttpCode(200)
  decline(@Param('questionId') questionId: string, @Param('proposalId') proposalId: string, @Body() dto: LegalWhyDto, @Actor() actor: IntrospectionResult): LegalQuestionView {
    return this.legal.decline(questionId, proposalId, dto.why, writerOf(actor, dto.by));
  }

  /** A document an adviser sent with a proposed answer. */
  @Roles('operator')
  @Get('files/:entryId')
  file(@Param('entryId') entryId: string, @Res({ passthrough: true }) res: Response): StreamableFile {
    const { file, bytes } = this.legal.fileFor(entryId);
    return legalFileOut(file, bytes, res);
  }

  /** Give an adviser a link to these questions. */
  @Roles('operator')
  @Post('advisers')
  share(@Body() dto: LegalShareDto, @Actor() actor: IntrospectionResult): LegalAdviserView {
    return this.legal.share(dto, writerOf(actor, dto.by));
  }

  @Roles('operator')
  @Put('advisers/:adviserId')
  changeShare(@Param('adviserId') adviserId: string, @Body() dto: LegalShareChangeDto, @Actor() actor: IntrospectionResult): LegalAdviserView {
    return this.legal.changeShare(adviserId, dto, writerOf(actor, dto.by));
  }

  @Roles('operator')
  @Post('advisers/:adviserId/withdraw')
  @HttpCode(200)
  withdraw(@Param('adviserId') adviserId: string, @Body() dto: LegalReadDto, @Actor() actor: IntrospectionResult): LegalAdviserView {
    return this.legal.withdraw(adviserId, writerOf(actor, dto.by));
  }

  @Roles('operator')
  @Post('advisers/:adviserId/mail')
  @HttpCode(200)
  mail(@Param('adviserId') adviserId: string, @Body() dto: LegalReadDto, @Actor() actor: IntrospectionResult): LegalAdviserView {
    return this.legal.mailLink(adviserId, writerOf(actor, dto.by));
  }
}

const scopeOf = (actor: IntrospectionResult | undefined): Omit<LegalStaff, 'name'> => {
  // The setup key on a laptop is nobody in particular: every country, as everywhere else in the console.
  const named = isStaffAccount(actor);
  return { ...(named && actor?.staffCountries ? { held: actor.staffCountries } : {}), admin: !named || staffMay(actor?.staffRoles, 'admin') };
};
const readerOf = (actor: IntrospectionResult | undefined): LegalStaff => ({ name: actor?.actorName ?? '', ...scopeOf(actor) });
const writerOf = (actor: IntrospectionResult | undefined, typed?: string): LegalStaff => ({ name: staffOf(actor, typed).name, ...scopeOf(actor) });

/** Handed over to be saved, never drawn by the browser: it came from outside. */
export function legalFileOut(file: LegalFile, bytes: Buffer, res: Response): StreamableFile {
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Fingerprint', file.sha256);
  res.setHeader('Access-Control-Expose-Headers', 'X-Fingerprint, Content-Disposition');
  const plain = file.name.replace(/[^A-Za-z0-9 ._-]/g, '_');
  return new StreamableFile(bytes, { type: file.contentType, disposition: `attachment; filename="${plain}"; filename*=UTF-8''${encodeURIComponent(file.name)}` });
}
