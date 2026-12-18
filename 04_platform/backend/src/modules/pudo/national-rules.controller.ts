import { Body, Controller, Get, Param, Post } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, IsString, MaxLength } from 'class-validator';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Public } from '../../foundation/auth/public.decorator';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { NationalRuleService, type NationalRuleView } from '../../foundation/national-rules/national-rule.service';
import { ruleNumber, ruleState } from '../../foundation/national-rules/national-rules';
import { FISCAL_COUNTRIES, FISCAL_RULE_OF, FISCAL_RULES } from './fiscal-codes';
import { noBsnCountries } from './id-numbers';
import { COUNTRY_CATALOGUE } from '../../foundation/countries/catalogue';
import { criminalRecordCountries, type RecordWho } from './country-checklist';
import { staffOf } from './staff-of';

export class RuleHoldDto {
  @ApiProperty({ enum: ['warn', 'hold'] })
  @IsIn(['warn', 'hold']) state!: 'warn' | 'hold';
  @IsString() @MaxLength(500) reason!: string;
  /** Where the change of the law can be read: a link, or the gazette and its number. */
  @IsString() @MaxLength(300) source!: string;
  /** The day it is looked at again, YYYY-MM-DD: at most 30 days on. */
  @IsString() @MaxLength(10) reviewOn!: string;
  /** Who is at the keyboard, where the sign-in cannot say (a sandbox's shared key). */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class RuleConfirmDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class RuleEnforceDto {
  @IsString() @MaxLength(500) reason!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class RuleNumberDto {
  @IsString() @MaxLength(40) key!: string;
  @IsInt() value!: number;
  @IsString() @MaxLength(500) reason!: string;
  @IsString() @MaxLength(300) source!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) by?: string;
}

/**
 * 2026-11-30 — NATIONAL RULES ON THE STAFF CONSOLE (the owner: "When regulations change we should be able to 'On Hold'
 * the regulation via the country staff console"). Each rule one country's law asks for, the state it is in, who set it
 * aside and until when, its numbers and its changes; an administrator of that country sets it to warn only or on hold,
 * a second confirms, either enforces it again, and its numbers follow the law without a release. Administration's.
 */
@Controller('sbg/national-rules')
export class NationalRulesController {
  constructor(private readonly rules: NationalRuleService) {}

  @Roles('operator')
  @Get()
  view(@Actor() actor: IntrospectionResult) {
    // Read by a sign-in that cannot say who it is (a sandbox's shared key) too: nothing is "mine" then.
    const me = actor?.actorName ? staffOf(actor) : undefined;
    return this.rules.view(me);
  }

  /**
   * What a screen needs before it asks: the codes a load is asked now, by country — a country whose rule is on hold is
   * not here, and one that only warns says so. A screen keeps no list of its own (a nation's rules stay national).
   */
  // 2026-11-30 — public: it says what a country's law asks and its figures, nothing of anybody; every app's form reads it
  // before sign-in decides anything (shared/fiscal-codes.ts).
  @Public()
  @Get('asked')
  asked(): { fiscalCodes: Array<{ country: string; kind: string; state: 'enforced' | 'warn'; days: number; weightKg?: number; valueRon?: number }>; noBsn: string[]; criminalRecord: Array<{ country: string; who: RecordWho[]; staffTicks?: true }> } {
    const now = Date.now();
    return {
      fiscalCodes: FISCAL_COUNTRIES.flatMap((c) => {
        const state = ruleState(FISCAL_RULE_OF[c], now);
        if (state === 'hold') return [];
        const rule = FISCAL_RULE_OF[c];
        return [{ country: c, kind: FISCAL_RULES[c].kind, state, days: ruleNumber(rule, 'days'), ...(c === 'RO' ? { weightKg: ruleNumber('ro-uit', 'weightKg'), valueRon: ruleNumber('ro-uit', 'valueRon') } : {}) }];
      }),
      // 2026-12-05 — where an ID number is never the citizen service number, and an ID photo is sent with it covered: every
      // screen that asks for an ID number or an ID photo says so there (shared/idNumbers.ts), from this list alone.
      noBsn: noBsnCountries(now),
      // 2026-12-15 — where a country's law asks a criminal record, and of whom (shop, hub, driver; E5): a sign-up form asks for the
      // declaration, and a console offers its box, only there (shared/criminalRecordAsked.ts). Nowhere else is it asked.
      criminalRecord: criminalRecordCountries(COUNTRY_CATALOGUE.map((c) => c.code)),
    };
  }

  @Roles('operator')
  @Post(':country/:rule/hold')
  hold(@Param('country') country: string, @Param('rule') rule: string, @Body() dto: RuleHoldDto, @Actor() actor: IntrospectionResult): NationalRuleView {
    return this.rules.hold(country, rule, dto, staffOf(actor, dto.by));
  }

  @Roles('operator')
  @Post(':country/:rule/confirm')
  confirm(@Param('country') country: string, @Param('rule') rule: string, @Body() dto: RuleConfirmDto, @Actor() actor: IntrospectionResult): NationalRuleView {
    return this.rules.confirm(country, rule, staffOf(actor, dto.by));
  }

  @Roles('operator')
  @Post(':country/:rule/enforce')
  enforce(@Param('country') country: string, @Param('rule') rule: string, @Body() dto: RuleEnforceDto, @Actor() actor: IntrospectionResult): NationalRuleView {
    return this.rules.enforce(country, rule, dto, staffOf(actor, dto.by));
  }

  @Roles('operator')
  @Post(':country/:rule/number')
  number(@Param('country') country: string, @Param('rule') rule: string, @Body() dto: RuleNumberDto, @Actor() actor: IntrospectionResult): NationalRuleView {
    return this.rules.setNumber(country, rule, dto, staffOf(actor, dto.by));
  }
}
