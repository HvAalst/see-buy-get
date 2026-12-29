import { Body, Controller, Get, Headers, HttpCode, Param, Post, Req, UseGuards } from '@nestjs/common';
import type { Request } from 'express';
import { auditActor } from '../../foundation/auth/acting';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { ToLookAlong } from '../../foundation/auth/looking-along';
import { Public } from '../../foundation/auth/public.decorator';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { RateLimit, RateLimitGuard } from '../../foundation/http/rate-limit.guard';
import { CountryMailService } from './country-mail.service';
import { CountryMailPage, IncomingMailAnswer, SwitchCountryMailDto } from './country-mail.types';
import { PartnerMailAnswerDto, PartnerMailFirstDto, PartnerMailPage, PartnerMailPassOnDto } from './partner-mail.types';
import { PartnerMailService } from './partner-mail.service';
import { PartnerMemberService } from './partner-member.service';

/** 2026-12-29 — A COUNTRY'S OWN MAIL ADDRESSES (country-mail.service.ts): set up by our administrators. */
@Controller('sbg/connections/country-mail')
export class CountryMailController {
  constructor(private readonly mail: CountryMailService) {}

  @Roles('operator')
  @Get()
  page(): CountryMailPage {
    return this.mail.page();
  }

  /** An email from each of its two addresses, to whoever asks: both are answered before the addresses are used. */
  @Roles('operator')
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 60 * 60)
  @HttpCode(200)
  @Post(':country/test')
  test(@Param('country') country: string, @Actor() actor: IntrospectionResult): Promise<CountryMailPage> {
    return this.mail.test(country, actor, auditActor(actor));
  }

  @Roles('operator')
  @HttpCode(200)
  @Post(':country')
  switch(@Param('country') country: string, @Body() dto: SwitchCountryMailDto, @Actor() actor: IntrospectionResult): CountryMailPage {
    return this.mail.switch(country, dto.on, auditActor(actor));
  }
}

/** 2026-12-29 — and where what arrives at them is handed in: the server's own front, beside the outbox (foundation/mail/mail.controller.ts). */
@Controller('mail')
export class IncomingMailController {
  constructor(private readonly mail: CountryMailService) {}

  /**
   * AN EMAIL THAT ARRIVED, handed in by our own program at the mail door of the domain (04_platform/mail-in/). Nobody is signed in: it is
   * believed by its signature over the whole email, the address it was sent to and the moment (mail-incoming.ts), and by nothing else.
   * With no key on this server the address answers as if it were not there.
   */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(1200, 15 * 60)
  @HttpCode(200)
  @Post('incoming')
  incoming(
    @Req() req: Request,
    @Headers('x-sbg-mail-to') to?: string,
    @Headers('x-sbg-mail-from') from?: string,
    @Headers('x-sbg-mail-at') at?: string,
    @Headers('x-sbg-mail-sign') sign?: string,
  ): Promise<IncomingMailAnswer> {
    return this.mail.take(req.body, { to: to ?? '', from: from ?? '', at: at ?? '', signature: sign ?? '' });
  }
}

/** 2026-12-29 — THE EMAIL OF ITS COUNTRY, READ AND ANSWERED BY THE PARTNER (partner-mail.service.ts). */
@Controller('sbg/partner/me/messages')
export class PartnerMailController {
  constructor(
    private readonly mail: PartnerMailService,
    private readonly members: PartnerMemberService,
  ) {}

  @Roles('partner')
  @Get()
  @ToLookAlong()
  mine(@Actor() actor: IntrospectionResult): PartnerMailPage {
    return this.mail.page(this.members.requireReader(actor).entity);
  }

  /** To somebody it pays, first. */
  @Roles('partner')
  @UseGuards(RateLimitGuard)
  @RateLimit(30, 60 * 60)
  @HttpCode(200)
  @Post()
  async first(@Body() dto: PartnerMailFirstDto, @Actor() actor: IntrospectionResult): Promise<PartnerMailPage> {
    const { entity, member } = this.members.requireMember(actor);
    await this.mail.first(entity, dto, member.name);
    return this.mail.page(entity);
  }

  @Roles('partner')
  @UseGuards(RateLimitGuard)
  @RateLimit(120, 60 * 60)
  @HttpCode(200)
  @Post(':reference/answer')
  async answer(@Param('reference') reference: string, @Body() dto: PartnerMailAnswerDto, @Actor() actor: IntrospectionResult): Promise<PartnerMailPage> {
    const { entity, member } = this.members.requireMember(actor);
    await this.mail.answer(entity, reference, dto.text, member.name);
    return this.mail.page(entity);
  }

  @Roles('partner')
  @HttpCode(200)
  @Post(':reference/close')
  close(@Param('reference') reference: string, @Actor() actor: IntrospectionResult): PartnerMailPage {
    const { entity, member } = this.members.requireMember(actor);
    this.mail.close(entity, reference, member.name);
    return this.mail.page(entity);
  }

  /** Not for the partner to settle: to us, with why. */
  @Roles('partner')
  @HttpCode(200)
  @Post(':reference/pass-on')
  passOn(@Param('reference') reference: string, @Body() dto: PartnerMailPassOnDto, @Actor() actor: IntrospectionResult): PartnerMailPage {
    const { entity, member } = this.members.requireMember(actor);
    this.mail.passOn(entity, reference, dto.why, member.name);
    return this.mail.page(entity);
  }
}
