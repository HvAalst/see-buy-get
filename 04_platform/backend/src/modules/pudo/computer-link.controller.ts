import { Body, Controller, Headers, HttpCode, Post, UseGuards } from '@nestjs/common';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Public } from '../../foundation/auth/public.decorator';
import { SignedIn } from '../../foundation/auth/scopes.decorator';
import { RateLimit, RateLimitGuard } from '../../foundation/http/rate-limit.guard';
import { ComputerLinkService } from './computer-link.service';
import { ComputerAskDto, ComputerAskedView, ComputerCollectDto, ComputerCollectedView, ComputerConnectDto, ComputerConnectView, ComputerDisconnectDto, ComputerDisconnectView, ComputerLookDto, ComputerLookView, computerNameOf } from './computer-link.types';

const QUARTER_HOUR = 15 * 60;

/**
 * 2026-12-26 — A COMPUTER CONNECTED FROM THE PHONE (computer-link.service.ts). Two doors where nobody is signed in yet, for the
 * computer: a code to show, and whether somebody said yes. Three for whoever is signed in on the phone: what computer this is, yes, and
 * — from anywhere — no longer. The people at a shop's counter and a wall screen are refused at the guard (no mark of theirs here), staff
 * by the table of staff's doors and by the service: a computer is connected by whose sign-in it is, and by nobody for them.
 */
@Controller('sbg/computers')
export class ComputerLinkController {
  constructor(private readonly computers: ComputerLinkService) {}

  /** A code to show beside an app's sign-in for five minutes, and the computer's own secret. Counted per address, of a whole office. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(120, QUARTER_HOUR)
  @Post('ask')
  ask(@Body() dto: ComputerAskDto, @Headers('user-agent') userAgent?: string): ComputerAskedView {
    return this.computers.ask(dto.app, computerNameOf(userAgent));
  }

  /** Has somebody said yes? Asked every few seconds while the code shows — by a whole office behind one address; the sign-in is given once. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(3600, QUARTER_HOUR)
  @HttpCode(200)
  @Post('collect')
  collect(@Body() dto: ComputerCollectDto): ComputerCollectedView {
    return this.computers.collect(dto.secret);
  }

  /** On the phone: what computer shows this code. A POST although it only reads: the phone's keys travel in the body, never in an address. */
  @SignedIn()
  @UseGuards(RateLimitGuard)
  @RateLimit(60, QUARTER_HOUR)
  @HttpCode(200)
  @Post('look')
  look(@Body() dto: ComputerLookDto, @Actor() actor: IntrospectionResult): ComputerLookView {
    return this.computers.look(actor, dto.code, dto.devices);
  }

  /** On the phone: yes, with the PIN or the password again. */
  @SignedIn()
  @UseGuards(RateLimitGuard)
  @RateLimit(30, QUARTER_HOUR)
  @HttpCode(200)
  @Post('connect')
  connect(@Body() dto: ComputerConnectDto, @Actor() actor: IntrospectionResult): ComputerConnectView {
    return this.computers.connect(actor, dto);
  }

  /** One computer disconnected. Nothing asked: it takes something away and gives nothing. */
  @SignedIn()
  @HttpCode(200)
  @Post('disconnect')
  disconnect(@Body() dto: ComputerDisconnectDto, @Actor() actor: IntrospectionResult): ComputerDisconnectView {
    return this.computers.disconnect(actor, dto.id);
  }
}
