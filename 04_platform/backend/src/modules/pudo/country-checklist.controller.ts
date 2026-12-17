import { Body, Controller, Get, Param, Post, Query } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional, ApiQuery } from '@nestjs/swagger';
import { IsObject, IsOptional, IsString, MaxLength } from 'class-validator';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { CompanyReadinessService } from '../../foundation/entity/company-readiness.service';
import { EntityService } from '../../foundation/entity/entity.service';
import { FxService } from '../../foundation/money/fx.service';
import { PresenceService } from '../../foundation/presence/presence.service';
import { ClosedBoxService } from './closed-box.service';
import { waitingLimitsBad, waitingLimitsOf, type WaitingLimits, type WaitingTold } from './country-checklist';
import { CountryChecklistService, type CountryChecklistView } from './country-checklist.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { RecordDeclarationService } from './record-declaration.service';
import { staffOf } from './staff-of';

export class ChecklistTickDto {
  /**
   * The answer. Unclaimed goods: `{ keptDays, notice: app|letter|public, after: kept|charity|destroyed|sold, shopDoes: to_hub|keep }`.
   * A criminal record: `{ asked: [shop|hub|driver] }`, empty where the law asks it of nobody. 2026-12-17 — the country's own waiting
   * limits (`waiting_limits`): `{ recordRemindDays, recordOverdueDays, boxAtShopDays, boxWithDriverDays }`, whole days within bounds;
   * `source` is then why these figures.
   */
  @ApiProperty({ type: 'object', additionalProperties: true, example: { keptDays: 30, notice: 'app', after: 'charity', shopDoes: 'to_hub' } })
  @IsObject()
  value!: Record<string, unknown>;
  /** Where the law can be read: a link, or the act and its article. */
  @IsString() @MaxLength(300) source!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(500) note?: string;
  /** Who is at the keyboard, where the sign-in cannot say (a sandbox's shared key). */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class ChecklistConfirmDto {
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class ChecklistDeclineDto {
  @IsString() @MaxLength(500) reason!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) by?: string;
}

/** 2026-12-17 (round 5, V3) — what new waiting figures would raise at once, per figure: open cases each would cross over the moment it holds. */
export interface WaitingLimitsImpactView {
  country: string;
  /** The figures in force (the country's own, else the defaults). */
  current: WaitingLimits;
  /** The figures asked about. */
  next: WaitingLimits;
  /** For each figure, how many open cases are not raised under the one in force and would be under the new one at once. */
  raised: Record<keyof WaitingLimits, number>;
  /**
   * 2026-12-17 (round 6, Z1) — for each figure, whom those cases reach at once, each counted once: shops, hubs, fleet offices (reminded,
   * their line raised to staff, told on their bell) and drivers (a courier's line, a closed box's driver).
   */
  told: Record<keyof WaitingLimits, WaitingTold>;
}

/** What the console already knows of a country's readiness, read from where it is kept — never a copy. */
export interface CountryReadinessFacts {
  level: string;
  takesGoods: boolean;
  currency?: string;
  /** An exchange rate for the country's money is known: no country switches on for parcels without one. */
  fxRate: boolean;
  /** The company of ours, or the partner, standing or being prepared there, and its readiness list. */
  company?: { entityId: string; name: string; kind: string; status: string; ready: boolean; items: Array<{ key: string; met: boolean; label: string; vars?: Record<string, string | number> }> };
}

/**
 * 2026-12-15 — A COUNTRY'S TICK LIST ON THE CONSOLE (the owner, E8: "give a tick list for every country that is in the process of
 * activation"). Under Where we operate, beside each country: its answers to what its law says (country-checklist.ts), and what is
 * already known of its readiness. An administrator of the country answers, a second member of staff confirms. Administration's.
 */
@Controller('sbg/country-checklists')
export class CountryChecklistController {
  constructor(
    private readonly checklists: CountryChecklistService,
    private readonly presence: PresenceService,
    private readonly entities: EntityService,
    private readonly readiness: CompanyReadinessService,
    private readonly fx: FxService,
    // 2026-12-17 (round 5, V3) — what new waiting figures would raise at once, read where each figure is read.
    private readonly declarations: RecordDeclarationService,
    private readonly boxes: ClosedBoxService,
  ) {}

  /** Every country recorded under Where we operate, and how far its tick list is. */
  @Roles('operator')
  @Get()
  list(): { items: Array<{ country: string; done: number; total: number; waiting: number; unclaimed: boolean }> } {
    return { items: this.checklists.summaries(this.presence.list().map((p) => p.jurisdiction)) };
  }

  /** One country's tick list, with the readiness facts the console already knows. */
  @Roles('operator')
  @Get(':country')
  one(@Param('country') country: string, @Actor() actor: IntrospectionResult): CountryChecklistView & { facts: CountryReadinessFacts } {
    const view = this.checklists.view(country, this.reader(actor));
    return { ...view, facts: this.factsOf(view.country) };
  }

  /**
   * 2026-12-17 (round 5, V3) — WHAT THESE WAITING FIGURES WOULD RAISE AT ONCE, in this country: lowering a figure acts backwards (older
   * cases cross the new line the moment it is confirmed), so the console says how many, per figure, before it is proposed and before a
   * second person confirms it. Read only — the figures in force stay, nothing is noted, nobody told. A figure not given is the one in force;
   * the figures given are checked as a tick checks them, before anything is read.
   */
  @Roles('operator')
  @Get(':country/waiting-limits/impact')
  @ApiQuery({ name: 'recordRemindDays', required: false })
  @ApiQuery({ name: 'recordOverdueDays', required: false })
  @ApiQuery({ name: 'boxAtShopDays', required: false })
  @ApiQuery({ name: 'boxWithDriverDays', required: false })
  waitingImpact(
    @Param('country') country: string,
    @Query('recordRemindDays') recordRemindDays?: string,
    @Query('recordOverdueDays') recordOverdueDays?: string,
    @Query('boxAtShopDays') boxAtShopDays?: string,
    @Query('boxWithDriverDays') boxWithDriverDays?: string,
  ): WaitingLimitsImpactView {
    const q: Partial<Record<keyof WaitingLimits, string>> = { recordRemindDays, recordOverdueDays, boxAtShopDays, boxWithDriverDays };
    const c = this.checklists.view(country).country;
    const current = waitingLimitsOf(c);
    const figure = (k: keyof WaitingLimits) => (q[k] === undefined || q[k] === '' ? current[k] : /^\d{1,4}$/.test(String(q[k]).trim()) ? Number(q[k]) : NaN);
    const next: WaitingLimits = { recordRemindDays: figure('recordRemindDays'), recordOverdueDays: figure('recordOverdueDays'), boxAtShopDays: figure('boxAtShopDays'), boxWithDriverDays: figure('boxWithDriverDays') };
    const wrong = waitingLimitsBad(next);
    if (wrong) throw refused('VALIDATION_FAILED', said('refuse.checklist.figuresOutOfBounds'), { field: wrong });
    const now = Date.now();
    return {
      country: c,
      current,
      next,
      raised: { ...this.declarations.limitImpact(c, next, now), ...this.boxes.limitImpact(c, next, now) },
      told: { ...this.declarations.limitTold(c, next, now), ...this.boxes.limitTold(c, next, now) },
    };
  }

  @Roles('operator')
  @Post(':country/:item/tick')
  tick(@Param('country') country: string, @Param('item') item: string, @Body() dto: ChecklistTickDto, @Actor() actor: IntrospectionResult): CountryChecklistView {
    return this.checklists.tick(country, item, { value: dto.value, source: dto.source, note: dto.note }, staffOf(actor, dto.by));
  }

  @Roles('operator')
  @Post(':country/:item/confirm')
  confirm(@Param('country') country: string, @Param('item') item: string, @Body() dto: ChecklistConfirmDto, @Actor() actor: IntrospectionResult): CountryChecklistView {
    return this.checklists.confirm(country, item, staffOf(actor, dto.by));
  }

  @Roles('operator')
  @Post(':country/:item/decline')
  decline(@Param('country') country: string, @Param('item') item: string, @Body() dto: ChecklistDeclineDto, @Actor() actor: IntrospectionResult): CountryChecklistView {
    return this.checklists.decline(country, item, dto.reason, staffOf(actor, dto.by));
  }

  /** Who reads: nothing is "mine" for a sign-in that cannot say who it is (a sandbox's shared key). */
  private reader(actor: IntrospectionResult | undefined) {
    return actor?.actorName ? staffOf(actor) : undefined;
  }

  private factsOf(country: string): CountryReadinessFacts {
    const resolved = this.presence.resolve(country);
    const currency = catalogueEntry(country)?.currency;
    const company = this.entities.sisterRecordFor(country) ?? this.entities.partnerFor(country, { includeDraft: true });
    const readiness = company ? this.readiness.readinessOf(company.entityId) : undefined;
    return {
      level: resolved.level,
      takesGoods: Boolean(resolved.capabilities.takeIn),
      ...(currency ? { currency } : {}),
      fxRate: Boolean(currency && this.fx.point(currency)),
      ...(company && readiness
        ? { company: { entityId: company.entityId, name: company.name, kind: company.kind, status: company.status ?? 'active', ready: readiness.ready, items: readiness.items } }
        : {}),
    };
  }
}
