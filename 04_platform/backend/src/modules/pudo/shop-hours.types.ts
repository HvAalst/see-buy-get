import { IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { CLOSURE_REASON_MAX } from './pudo.config';

/**
 * 2026-12-15 — A SHOP PLANS A CLOSURE (E6; shop-closure.ts): its first and last day closed, both counted, and why if it wishes — its
 * own words, read by SeeBuyGet's vetting staff only.
 */
export class PlanClosureDto {
  /** The first day closed (YYYY-MM-DD). */
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) from!: string;
  /** The last day closed (YYYY-MM-DD). */
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) to!: string;
  @IsOptional() @IsString() @MaxLength(CLOSURE_REASON_MAX) reason?: string;
}

/** 2026-12-15 — a closure's last day brought forward. */
export class ShortenClosureDto {
  /** The new last day closed (YYYY-MM-DD): earlier than before, not before its first day, not before today. */
  @IsString() @Matches(/^\d{4}-\d{2}-\d{2}$/) to!: string;
}

/** A closure as vetting staff read it on the shop's row. */
export class ShopClosureRow {
  closureId!: string;
  from!: string;
  /** Its last day as it stands (brought forward where it was called off during it). */
  to!: string;
  /** Why, in the shop's own words. */
  reason?: string;
  plannedAt!: string;
  /** Planned fewer than 14 days before its first day. */
  shortNotice?: boolean;
  /** Going on now. */
  now?: boolean;
}

/**
 * 2026-12-15 — ONE SHOP VETTING STAFF ARE TOLD OF (GET sbg/shop-hours-watch; E6): its hours below a shop's least (open 5 days a week, 8
 * hours on each), or a closure it planned that is still to come or going on — each short-notice one marked. Never closed by itself:
 * staff look, and call it where they need to.
 */
export class ShopHoursWatchRow {
  did!: string;
  shopName!: string;
  country!: string;
  /** Its hours are below the least: how many days of its week are open 8 hours or more. Absent where its hours meet the rule. */
  fullDays?: number;
  /** The days a week and the hours on each a shop keeps at least, for the row to say beside it. */
  leastDays!: number;
  leastDayHours!: number;
  /** Its closures still to come or going on, soonest first. */
  closures!: ShopClosureRow[];
  /** 2026-12-16 (E11) — its planned closed days this calendar year, on its own country's clock, of the most a year allows. */
  year!: ShopClosureYear;
}

/** 2026-12-16 (E11) — a shop's planned closed days in one calendar year (YYYY), of the most a year allows. */
export class ShopClosureYear {
  year!: string;
  closedDays!: number;
  left!: number;
  most!: number;
}
