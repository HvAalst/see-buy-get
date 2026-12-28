import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsInt, IsOptional, Max, Min } from 'class-validator';

/**
 * 2026-12-28 — VISITS TO OUR SITE, AND HOW MANY BECOME A SIGN-UP (the owner: "are we able to build a tracker to see what new visitors click first on
 * our site and the conversion rate to sign up?"). A sign-up's own steps were counted already (join-steps.types.ts); what came before it was seen by
 * nobody. Now the public site counts, by itself: opened, first tapped, a sign-up begun, a sign-up finished — and, for somebody who sends, a first
 * parcel or load booked.
 *
 * COUNTS AND NOTHING ELSE, as in use-days.types.ts: per day and country, how many visits came how far; beside it the same numbers by where they came
 * from, by the first page, by the first tap, by what they signed up as, by kind of device and by language, ONE CUT AT A TIME. No name, number,
 * address or internet address, no number for a visit or a browser, and nothing that ties two visits to one person: who looks today and signs up
 * tomorrow is two visits. The phone writes nothing down for it (shared/visits.ts).
 *
 * WHOSE VISITS: of somebody nobody has signed in as on that browser. A visit on a browser where one of our apps was signed in to is counted as that
 * (`known`) and no further, or the people who work with us every day would hide how many new ones there are.
 */

/** How far a visit came, in order. `known` stands apart: a browser that has signed in to one of our apps, counted once and no further. */
export const VISIT_STAGES = ['open', 'tap', 'begin', 'finish', 'book'] as const;
export type VisitStage = (typeof VISIT_STAGES)[number];
export const VISIT_AT = ['known', ...VISIT_STAGES] as const;
export type VisitAt = (typeof VISIT_AT)[number];

/**
 * Where they came from, as the phone groups it: the address of the page before never leaves the phone. `again`: the page was opened afresh in the middle
 * of a visit (a reload, the phone closed it), so it is no new visit and what came before is not known any more.
 */
export const VISIT_FROM = ['search', 'ai', 'social', 'site', 'invite', 'poster', 'ad', 'icon', 'direct', 'again'] as const;
/** The page of ours they came in on. `send` and `shop`: the first page of those apps, opened in a browser by somebody new there (the poster's two codes). */
export const VISIT_LANDED = ['front', 'send', 'shop', 'join', 'help', 'town', 'directory', 'about', 'profile', 'other', 'again'] as const;
/** What they tapped first (`data-tap` in the site's screens). `start`, `measure`: on the first page of the Send app; `how`: of the Shop app. `page`: something else on a page that is not the front page. */
export const VISIT_TAPS = ['send', 'track', 'agents', 'verify', 'earn', 'business', 'price', 'near', 'journey', 'join-pudo', 'join-driver', 'join-mdp', 'join-vendor', 'join-fleet', 'roles', 'question', 'help', 'freight', 'signin', 'language', 'install', 'foot', 'start', 'measure', 'how', 'page', 'other', 'again'] as const;
/** What they signed up as: the front page's kinds of account, a sender in the Send app, a business in the Business app. */
export const VISIT_AS = ['pudo', 'driver', 'mdp', 'vendor', 'fleet', 'sender', 'business'] as const;

/** The ways the visits are cut, one at a time. */
export const VISIT_CUTS = ['from', 'landed', 'first', 'as', 'device', 'lang'] as const;
export type VisitCut = (typeof VISIT_CUTS)[number];

/** What the site added up: so many visits came this far. */
export class VisitDto {
  @ApiProperty({ enum: VISIT_AT }) @IsIn([...VISIT_AT]) at!: VisitAt;
  /** Not said of a browser that had signed in to one of our apps: it is counted as that, and nothing beside it. */
  @ApiPropertyOptional({ enum: VISIT_FROM }) @IsOptional() @IsIn([...VISIT_FROM]) from?: string;
  @ApiPropertyOptional({ enum: VISIT_LANDED }) @IsOptional() @IsIn([...VISIT_LANDED]) landed?: string;
  @ApiPropertyOptional({ enum: VISIT_TAPS }) @IsOptional() @IsIn([...VISIT_TAPS]) first?: string;
  @ApiPropertyOptional({ enum: VISIT_AS }) @IsOptional() @IsIn([...VISIT_AS]) as?: string;
  @IsInt() @Min(1) @Max(20) n!: number;
}

/** How many came how far. Each is absent under ten. */
export class VisitNumbers {
  @ApiPropertyOptional() opened?: number;
  @ApiPropertyOptional() tapped?: number;
  @ApiPropertyOptional() began?: number;
  @ApiPropertyOptional() finished?: number;
  @ApiPropertyOptional() booked?: number;
}

/** One part of the visits: one place they came from, one first tap, one kind of device. */
export class VisitPart extends VisitNumbers {
  name!: string;
}

/** The days just before, as many of them: to say whether it goes better. Only where the counts reach that far back. */
export class VisitBefore {
  @ApiPropertyOptional() opened?: number;
  @ApiPropertyOptional() finished?: number;
}

/** The visits of the days read, and every cut of them. */
export class VisitRead extends VisitNumbers {
  /** Visits on a browser that had signed in to one of our apps: not among the others. */
  @ApiPropertyOptional() known?: number;
  @ApiPropertyOptional({ type: VisitBefore }) before?: VisitBefore;
  @ApiProperty({ type: [VisitPart] }) from!: VisitPart[];
  @ApiProperty({ type: [VisitPart] }) landed!: VisitPart[];
  @ApiProperty({ type: [VisitPart] }) first!: VisitPart[];
  @ApiProperty({ type: [VisitPart] }) as!: VisitPart[];
  @ApiProperty({ type: [VisitPart] }) device!: VisitPart[];
  @ApiProperty({ type: [VisitPart] }) lang!: VisitPart[];
}

export class VisitRow extends VisitRead {
  country!: string;
}

export class VisitsView {
  /** The first day counted, and how many days. */
  since!: string;
  days!: number;
  /** The number under which only "fewer than" is said. */
  least!: number;
  /** The countries of the reader where visits are counted. */
  @ApiProperty({ type: [String] }) countingIn!: string[];
  /** All of the reader's countries together, where more than one had visits. */
  @ApiPropertyOptional({ type: VisitRead }) total?: VisitRead;
  /** One for each country with visits, the most visited first. */
  @ApiProperty({ type: [VisitRow] }) items!: VisitRow[];
}
