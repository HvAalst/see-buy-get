import { Body, Controller, Get, Header, HttpCode, Optional, Param, Post, UseGuards } from '@nestjs/common';
import { actingTenant } from '../../foundation/auth/acting';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Public } from '../../foundation/auth/public.decorator';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { RateLimit, RateLimitGuard } from '../../foundation/http/rate-limit.guard';
import { PresenceService } from '../../foundation/presence/presence.service';
import { CodeRouteService } from '../../foundation/sms/code-route.service';
import { CodeWays } from '../../foundation/sms/code-routes.types';
import { SmsService } from '../../foundation/sms/sms.service';
import { DriverInviteService } from './driver-invite.service';
import { DriverInvitationCodeDto, DriverInvitationConfirmDto, DriverInvitationPhone, DriverInvitationView, DriverInviteView, InviteDriverDto } from './driver-invite.types';
import { DriverService } from './driver.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { OtpService } from './otp.service';
import { PersonService } from './person.service';
import { sendPhoneCode, type PhoneCodeSent } from './phone-code';

/**
 * 2026-12-30 — THE DOORS OF A DRIVER'S INVITATION (driver-invite.service.ts). Their own office makes it; whoever opens it reads who asks,
 * has a code sent to the number the office registered, and types it. From there the sign-in is the one everybody has: five digits chosen at
 * `identity/enroll`, and `drivers/session`. Staff make none and use none.
 */
@Controller('sbg')
export class DriverInviteController {
  constructor(
    private readonly invites: DriverInviteService,
    private readonly drivers: DriverService,
    private readonly persons: PersonService,
    private readonly otp: OtpService,
    private readonly presence: PresenceService,
    @Optional() private readonly sms?: SmsService,
    @Optional() private readonly codeRoutes?: CodeRouteService,
  ) {}

  @Roles('fleet_manager')
  @Post('fleet/drivers/:did/invite')
  @Header('Cache-Control', 'private, no-store')
  invite(@Param('did') did: string, @Body() dto: InviteDriverDto, @Actor() actor: IntrospectionResult): DriverInviteView {
    const driver = this.drivers.get(did); // 404 if unknown
    if (actor?.role !== 'fleet_manager' || !driver.managerDid || actingTenant(actor) !== driver.managerDid) throw refused('FORBIDDEN', said('refuse.controller.driverNotInFleet'));
    return this.invites.invite(did, dto.lang);
  }

  /** Few tries: a code is not for guessing. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(40, 15 * 60)
  @Header('Cache-Control', 'no-store')
  @Get('driver-invites/:code')
  read(@Param('code') code: string): DriverInvitationView {
    return this.invites.read(code);
  }

  /** The apps a code may come by, in the country of their number (as `auth/phone/ways`). */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(40, 15 * 60)
  @Header('Cache-Control', 'no-store')
  @Get('driver-invites/:code/ways')
  ways(@Param('code') code: string): CodeWays {
    const to = this.otp.phoneFor(this.invites.phoneOf(code).phone);
    if (this.sms && this.sms.sends() && !this.sms.mayGoTo(to)) return { ways: [] };
    return { ways: this.codeRoutes?.ways(to) ?? [] };
  }

  /** The code, to the number their fleet registered: nobody types a number, and nobody is shown one. */
  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(20, 15 * 60)
  @HttpCode(200)
  @Post('driver-invites/:code/code')
  send(@Param('code') code: string, @Body() dto: DriverInvitationCodeDto): Promise<PhoneCodeSent> {
    return sendPhoneCode({ otp: this.otp, presence: this.presence, persons: this.persons, sms: this.sms }, { phone: this.invites.phoneOf(code).phone, via: dto.via });
  }

  @Public()
  @UseGuards(RateLimitGuard)
  @RateLimit(40, 15 * 60)
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Post('driver-invites/:code/confirm')
  confirm(@Param('code') code: string, @Body() dto: DriverInvitationConfirmDto): DriverInvitationPhone {
    const { phone, again } = this.invites.phoneOf(code);
    this.otp.verify(phone, dto.otp);
    const tester = this.otp.testerConfirms(phone);
    if (tester) this.presence.dropTesterCode(this.otp.phoneFor(phone));
    return { phone, hasPin: (tester || this.otp.isVerified(phone)) && Boolean(this.persons.findByPhone(phone)?.pinHash), again };
  }
}
