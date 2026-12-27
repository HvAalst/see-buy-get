import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { USE_APPS, UsePart, type UseApp } from './use-days.types';

/**
 * 2026-12-27 — APP HEALTH, slice 5 of analytics.html: each release of each app beside the one before it, the errors in our own code, and what goes
 * less well than it did. From the same counts as "Where people stop" (use-days.types.ts): nobody is in them, and nothing under ten is a number.
 */

/** What can get worse: how many finish what they began, errors, how fast an app opens, how fast the server answers. */
export const HEALTH_MEASURES = ['finish', 'faults', 'open', 'answer'] as const;
export type HealthMeasure = (typeof HEALTH_MEASURES)[number];

/** Fewer than this on either side is not compared: a share of twenty moves by itself. */
export const HEALTH_LEAST = 50;
/** So much of a share lost is worse: ten of every hundred. */
export const HEALTH_POINTS = 0.1;
/** Errors are worse at twice as many per opening, from this many in all and this many per opening on. */
export const HEALTH_FAULTS_LEAST = 20;
export const HEALTH_FAULTS_SHARE = 0.05;
/** Beside the releases: the last days against the ones before them. What breaks without a release of ours shows here. */
export const HEALTH_LATE_DAYS = 2;
export const HEALTH_EARLIER_DAYS = 14;
/** The releases shown of one app, the newest first. */
export const HEALTH_RELEASES = 6;

/** One release of an app, as it did. Every number is absent under ten. */
export class UseReleaseRow {
  /** The name the build gave it; no release is told apart in it for people: they read the day it was first used. */
  version!: string;
  @ApiPropertyOptional() from?: string;
  /** How often it was opened, and of those within 2.5 seconds. */
  @ApiPropertyOptional() opened?: number;
  @ApiPropertyOptional() openedFast?: number;
  @ApiPropertyOptional() answered?: number;
  @ApiPropertyOptional() answeredFast?: number;
  @ApiPropertyOptional() faults?: number;
  @ApiPropertyOptional() begun?: number;
  @ApiPropertyOptional() finished?: number;
}

export class UseHealthRow {
  country!: string;
  @ApiProperty({ enum: USE_APPS }) app!: UseApp;
  @ApiProperty({ type: [UseReleaseRow] }) releases!: UseReleaseRow[];
}

/** One error in our own code: its kind and its place, never its message. */
export class UseFaultRow {
  country!: string;
  @ApiProperty({ enum: USE_APPS }) app!: UseApp;
  name!: string;
  @ApiPropertyOptional() at?: string;
  /** Absent under ten. */
  @ApiPropertyOptional() times?: number;
  @ApiProperty({ type: [UsePart] }) device!: UsePart[];
  @ApiProperty({ type: [UsePart] }) lang!: UsePart[];
  @ApiProperty({ type: [UsePart] }) version!: UsePart[];
  @ApiProperty({ type: [UsePart] }) town!: UsePart[];
}

/** One thing that goes less well than it did: in a release beside the one before, or in the last two days beside the two weeks before. */
export class UseWorseRow {
  country!: string;
  @ApiProperty({ enum: USE_APPS }) app!: UseApp;
  @ApiProperty({ enum: HEALTH_MEASURES }) what!: HealthMeasure;
  /** What people came to do, where `what` is `finish` (USE_PATHS). */
  @ApiPropertyOptional() path?: string;
  /** Shares, 0 to 1: of those who began, of the openings, of the answers. Of `faults`: errors per opening. */
  before!: number;
  now!: number;
  /** The release it began with, by its first day. Absent where no release explains it: then it is the last days against those before. */
  @ApiPropertyOptional() from?: string;
  @ApiPropertyOptional() version?: string;
  /** The day it was first seen. */
  since!: string;
}

export class UseHealthView {
  since!: string;
  days!: number;
  least!: number;
  @ApiProperty({ type: [String] }) countingIn!: string[];
  @ApiProperty({ type: [UseWorseRow] }) worse!: UseWorseRow[];
  @ApiProperty({ type: [UseHealthRow] }) items!: UseHealthRow[];
  @ApiProperty({ type: [UseFaultRow] }) faults!: UseFaultRow[];
}
