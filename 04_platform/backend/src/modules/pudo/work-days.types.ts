import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** Whose work is counted (work-days.ts). */
export const WORK_KINDS = ['driver', 'shop', 'hub', 'store', 'fleet'] as const;
export type WorkKind = (typeof WORK_KINDS)[number];
/** Whose month is kept: one of those, or what ONE driver did for ONE fleet (`crew`, work-days.ts crewId), which that fleet alone reads. */
export type WorkOwner = WorkKind | 'crew';

/**
 * What is counted of a day's work.
 * A driver: `parcels` handed on, `loads` delivered; `timed` of them had a promise to be held against and `onTime` kept it; `visited` loads,
 * `firstVisit` of them delivered at the first.
 * A shop: `takenIn` from senders, `arrived` from drivers, `handedOut` to receivers, and `waitedMin`, the minutes those handed out had stood
 * on the shelf.
 * A fleet: what its drivers did for it, counted as theirs is.
 * A hub: `arrived` and `sentOn`; the minutes those had stood there (`waitedMin`), and how many went on `soon` (HUB_WITHIN_H).
 * A store: `handedIn` at a counter, `soon` after they were sold (STORE_WITHIN_H); `timed` came to their collection point with a promise to be
 * held against and `onTime` kept it; `collected`, with the minutes they waited; and `back`, those that came back to it.
 */
export const WORK_MEASURES = ['parcels', 'loads', 'timed', 'onTime', 'visited', 'firstVisit', 'takenIn', 'arrived', 'handedOut', 'waitedMin', 'sentOn', 'soon', 'handedIn', 'collected', 'back'] as const;
export type WorkMeasure = (typeof WORK_MEASURES)[number];

export const NUMBERS_PERIODS = ['week', 'month', 'year'] as const;
export type NumbersPeriodKind = (typeof NUMBERS_PERIODS)[number];

export const NUMBERS_LIMITS = Object.freeze({
  /** Whole months kept beside the running one: this month beside the same month a year ago. */
  keptMonths: 13,
  /** Weeks the busy hours are drawn from, and the pieces of work under which none is named. */
  busyWeeks: 8,
  busyLeast: 20,
  /** Where one stands, over the same weeks: the work with a promise each needs for it (or the ratings), and how many are compared at the least. */
  standWork: 20,
  standRatings: 5,
  standAmong: 10,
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
  @ApiPropertyOptional() sentOn?: number;
  @ApiPropertyOptional() soon?: number;
  @ApiPropertyOptional() handedIn?: number;
  @ApiPropertyOptional() collected?: number;
  @ApiPropertyOptional() back?: number;
}

export class NumbersRating {
  average!: number;
  count!: number;
  /** Too few ratings for an average to mean anything (rating.service.ts MIN_PUBLIC_RATINGS). */
  isNew!: boolean;
}

export const STANDING_MEASURES = ['onTime', 'rating'] as const;
export type StandingMeasure = (typeof STANDING_MEASURES)[number];
export type StandingQuarter = 1 | 2 | 3 | 4;

/**
 * WHERE ONE STANDS among those who do the same work in the same town: a quarter, never a place in a row, a name or somebody else's figure.
 * `quarter` says how many of the others do better: 1 fewer than a quarter of them, 2 fewer than half, 3 half or more, 4 three quarters or
 * more.
 */
export class NumbersStanding {
  @ApiProperty({ enum: STANDING_MEASURES }) measure!: StandingMeasure;
  @ApiProperty({ enum: [1, 2, 3, 4] }) quarter!: StandingQuarter;
  /** How many were compared, themselves included. */
  among!: number;
  /** The town they work in most; absent where too few work there, and their whole country is taken. */
  @ApiPropertyOptional() town?: string;
  country!: string;
  /** What the one in the middle has: a share from 0 to 1, or stars. */
  middle!: number;
}

/** One driver of a fleet, for its office: what they did FOR THIS FLEET in the period, and nothing of before they joined it. */
export class CrewNumbers {
  did!: string;
  name!: string;
  total!: number;
  parts!: NumbersParts;
  @ApiPropertyOptional({ type: NumbersRating }) rating?: NumbersRating;
}

/**
 * A YEAR LOOKED BACK ON (slice 6): when it was busiest, over the whole of it. What is NOT here is left out on purpose: days worked, days in
 * a row and hours, which would praise somebody for never resting.
 */
export class NumbersYear {
  year!: number;
  /** The busiest date and month, each with what was done in it; the first of two alike. */
  @ApiProperty({ type: NumbersBar }) topDate!: NumbersBar;
  @ApiProperty({ type: NumbersBar }) topMonth!: NumbersBar;
  /** The busiest day of the week (Sunday 0) and hour of their own clock. */
  topDay!: number;
  topHour!: number;
}

/** What a driver, a shop, a hub, a store or a fleet reads of its own work (2026-12-27). */
export class NumbersView {
  @ApiProperty({ enum: WORK_KINDS }) kind!: WorkKind;
  period!: NumbersPeriodView;
  before!: NumbersBefore;
  /** The clock its days and hours are read on. */
  timeZone!: string;
  /** Hand-overs of a driver, or of a fleet's drivers; a shop's parcels over the counter; a hub's in and out; what a store handed in. */
  total!: number;
  parts!: NumbersParts;
  @ApiProperty({ type: [NumbersBar] }) bars!: NumbersBar[];
  busy!: NumbersBusy;
  /** The first day they could have been counted on: nothing before it is a nought. */
  keptFrom!: string;
  @ApiPropertyOptional({ type: NumbersRating }) rating?: NumbersRating;
  /** Hours within which `soon` counts: a hub's sending on, a store's handing in. */
  @ApiPropertyOptional() within?: number;
  @ApiPropertyOptional({ type: NumbersStanding }) standing?: NumbersStanding;
  /** A year read with enough work in it to look back on (NUMBERS_LIMITS.busyLeast). */
  @ApiPropertyOptional({ type: NumbersYear }) year?: NumbersYear;
  /** The year to look back on now: this one in December, the last in January and February. Absent the rest of the year, and with too little in it. */
  @ApiPropertyOptional() recapOf?: number;
  /** A fleet's driver: the company whose office sees what they did for it. */
  @ApiPropertyOptional() seenBy?: string;
  /** A fleet: its drivers, by name and never by how they did. Absent where its country has turned this off. */
  @ApiPropertyOptional({ type: [CrewNumbers] }) crew?: CrewNumbers[];
}
