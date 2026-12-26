import { Body, Controller, Delete, Get, Param, Put, UseGuards } from '@nestjs/common';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { actingPerson } from '../../foundation/auth/acting';
import { BegunFormService } from './begun-form.service';
import { BegunFormAnswer, BegunFormDto, BegunFormSaved } from './begun-form.types';
import { AnyMember, BusinessMemberGuard } from './business-member.guard';
import { BusinessService } from './business.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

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

/**
 * 2026-12-26 — THE SAME FOR A FLEET'S OFFICE (the owner: "build the same for fleet"): the driver, the vehicle or the run one of its people
 * began on the phone goes on at the office's computer. Theirs alone: no colleague's, and nobody of ours — a member of staff has no
 * form begun in a fleet, whatever sign-in they hold.
 */
@Controller('sbg')
export class FleetBegunFormController {
  constructor(private readonly forms: BegunFormService) {}

  @Roles('fleet_manager')
  @Get('fleet/me/begun/:kind')
  read(@Param('kind') kind: string, @Actor() actor: IntrospectionResult): BegunFormAnswer {
    const { did, person } = officeOf(actor);
    const begun = this.forms.read(did, person, kind);
    return begun ? { begun } : {};
  }

  @Roles('fleet_manager')
  @Put('fleet/me/begun/:kind')
  keep(@Param('kind') kind: string, @Body() dto: BegunFormDto, @Actor() actor: IntrospectionResult): BegunFormSaved {
    const { did, person } = officeOf(actor);
    this.forms.keep(did, person, kind, dto.form);
    return { kept: true };
  }

  @Roles('fleet_manager')
  @Delete('fleet/me/begun/:kind')
  drop(@Param('kind') kind: string, @Actor() actor: IntrospectionResult): BegunFormSaved {
    const { did, person } = officeOf(actor);
    this.forms.drop(did, person, kind);
    return { kept: false };
  }
}

/** Whose form it is: the fleet their sign-in opens, and the person signed in — never the setup key, which is nobody. */
function officeOf(actor: IntrospectionResult): { did: string; person: string } {
  if (actor?.role !== 'fleet_manager' || !actor.tenant) throw refused('FORBIDDEN', said('refuse.controller.signInAsTheFleet'));
  return { did: actor.tenant, person: actingPerson(actor) };
}
