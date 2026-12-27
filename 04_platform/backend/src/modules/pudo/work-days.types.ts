import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Whose work is counted (work-days.ts). */
export const WORK_KINDS = ['driver', 'shop'] as const;
export type WorkKind = (typeof WORK_KINDS)[number];

/**
 * What is counted of a day's work.
 * A driver: `parcels` handed on, `loads` delivered; `timed` of them had a promise to be held against and `onTime` kept it; `visited` loads,
 * `firstVisit` of them delivered at the first.
 * A shop: `takenIn` from senders, `arrived` from drivers, `handedOut` to receivers, and `waitedMin`, the minutes those handed out had stood
 * on the shelf.
 */
export const WORK_MEASURES = ['parcels', 'loads', 'timed', 'onTime', 'visited', 'firstVisit', 'takenIn', 'arrived', 'handedOut', 'waitedMin'] as const;
export type WorkMeasure = (typeof WORK_MEASURES)[number];

export const NUMBERS_PERIODS = ['week', 'month', 'year'] as const;
export type NumbersPeriodKind = (typeof NUMBERS_PERIODS)[number];

export const NUMBERS_LIMITS = Object.freeze({
  /** Whole months kept beside the running one: this month beside the same month a year ago. */
  keptMonths: 13,
  /** Weeks the busy hours are drawn from, and the pieces of work under which none is named. */
  busyWeeks: 8,
  busyLeast: 20,
});

export class NumbersPeriodView {
  @ApiProperty({ enum: NUMBERS_PERIODS }) kind!: NumbersPeriodKind;
  from!: string;
  to!: string;
  /** Today is in it: it is not over. */
  running!: boolean;
}

export class NumbersBefore {
  from!: string;
  to!: string;
  total!: number;
  /** Whether it was counted at all: false where it reaches back to before their first counted day, and then nothing is compared. */
  known!: boolean;
}

export class NumbersBar {
  /** A day (YYYY-MM-DD), or in a year a month (YYYY-MM). */
  at!: string;
  count!: number;
}

export class NumbersBusy {
  from!: string;
  to!: string;
  total!: number;
  /** Enough work in it to say when they are busy. */
  enough!: boolean;
  /** Sunday first. */
  @ApiProperty({ type: [Number] }) weekdays!: number[];
  /** By the hour of their own clock, 0 to 23. */
  @ApiProperty({ type: [Number] }) hours!: number[];
  @ApiPropertyOptional() topDay?: number;
  @ApiPropertyOptional() topHour?: number;
  /** The quietest of the days they work. */
  @ApiPropertyOptional() quietDay?: number;
}

export class NumbersParts {
  @ApiPropertyOptional() parcels?: number;
  @ApiPropertyOptional() loads?: number;
  @ApiPropertyOptional() timed?: number;
  @ApiPropertyOptional() onTime?: number;
  @ApiPropertyOptional() visited?: number;
  @ApiPropertyOptional() firstVisit?: number;
  @ApiPropertyOptional() takenIn?: number;
  @ApiPropertyOptional() arrived?: number;
  @ApiPropertyOptional() handedOut?: number;
  @ApiPropertyOptional() waitedMin?: number;
}

export class NumbersRating {
  average!: number;
  count!: number;
  /** Too few ratings for an average to mean anything (rating.service.ts MIN_PUBLIC_RATINGS). */
  isNew!: boolean;
}

/** What a driver or a shop reads of its own work (2026-12-27). */
export class NumbersView {
  @ApiProperty({ enum: WORK_KINDS }) kind!: WorkKind;
  period!: NumbersPeriodView;
  before!: NumbersBefore;
  /** The clock its days and hours are read on. */
  timeZone!: string;
  /** A driver's hand-overs; a shop's parcels over the counter. */
  total!: number;
  parts!: NumbersParts;
  @ApiProperty({ type: [NumbersBar] }) bars!: NumbersBar[];
  busy!: NumbersBusy;
  /** The first day they could have been counted on: nothing before it is a nought. */
  keptFrom!: string;
  @ApiPropertyOptional({ type: NumbersRating }) rating?: NumbersRating;
}
