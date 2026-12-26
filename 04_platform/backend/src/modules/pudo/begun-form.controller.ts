import { Body, Controller, Delete, Get, Param, Put, UseGuards } from '@nestjs/common';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { BegunFormService } from './begun-form.service';
import { BegunFormAnswer, BegunFormDto, BegunFormSaved } from './begun-form.types';
import { AnyMember, BusinessMemberGuard } from './business-member.guard';
import { BusinessService } from './business.service';

/**
 * 2026-12-26 — THE FORMS ONE PERSON BEGAN IN THEIR BUSINESS (begun-form.service.ts): read, kept and dropped by that person alone. Staff
 * pass the role check and are refused by name here, as with everything a business keeps (requireMember). `AnyMember`: what somebody typed
 * is their own, and what they may not send is refused when they send it.
 */
@Controller('sbg')
@UseGuards(BusinessMemberGuard)
export class BegunFormController {
  constructor(
    private readonly forms: BegunFormService,
    private readonly businesses: BusinessService,
  ) {}

  /** What they had typed, or nothing. */
  @Roles('business')
  @Get('business/me/begun/:kind')
  read(@Param('kind') kind: string, @Actor() actor: IntrospectionResult): BegunFormAnswer {
    const { did, person } = this.who(actor);
    const begun = this.forms.read(did, person, kind);
    return begun ? { begun } : {};
  }

  /** As it stands now, in place of what was kept. */
  @AnyMember()
  @Roles('business')
  @Put('business/me/begun/:kind')
  keep(@Param('kind') kind: string, @Body() dto: BegunFormDto, @Actor() actor: IntrospectionResult): BegunFormSaved {
    const { did, person } = this.who(actor);
    this.forms.keep(did, person, kind, dto.form);
    return { kept: true };
  }

  /** Sent, or started again. */
  @AnyMember()
  @Roles('business')
  @Delete('business/me/begun/:kind')
  drop(@Param('kind') kind: string, @Actor() actor: IntrospectionResult): BegunFormSaved {
    const { did, person } = this.who(actor);
    this.forms.drop(did, person, kind);
    return { kept: false };
  }

  private who(actor: IntrospectionResult): { did: string; person: string } {
    const { entity, member } = this.businesses.requireMember(actor);
    return { did: entity.did, person: member.personDid! };
  }
}
