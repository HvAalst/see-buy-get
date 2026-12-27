import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { DRIVER_ISSUES, type DriverIssue } from './rating.service';

/**
 * 2026-12-27 — A LOW RATING IS LOOKED AT BY A PERSON (the owner: "build the rating repair next").
 *
 * Until today a driver rated below 2.5 was offered no loads, by the number alone: nobody of ours looked, the driver could not answer, and
 * no screen of the console said that it had happened. A number may open a question and never decide it (the common practice of platforms
 * that work with drivers, and what the law asks in more and more countries: legal question L114).
 *
 * HOW IT GOES
 *  1. The rating falls below the floor (rating.service.ts belowFloor: three ratings or more). A REVIEW opens. Nothing stops.
 *  2. The driver is told at once, and may say something, once, as long as nobody decided.
 *  3. One member of staff decides, with a reason the driver reads: the loads stay open (at any moment), or no NEW loads for one, two or four
 *     weeks — that only once the driver answered or had the days to. What is aboard or taken on already goes on, and so do bags and parcels.
 *  4. The driver may object, once, while the loads are paused. A DIFFERENT member of staff looks again and either keeps the pause or ends it.
 *  5. A pause ends by itself: when its days are over, when the rating is above the floor again, or when nobody answered an objection.
 */

/** The days a driver has to say something before staff may pause their loads without it. The day itself counts in full. */
export const ANSWER_DAYS = 3;
/** How long a pause may last: one, two or four weeks. It ends by itself. */
export const PAUSE_DAYS = [7, 14, 28] as const;
export type PauseDays = (typeof PAUSE_DAYS)[number];
/** An objection nobody answered in this many days ends the pause: our silence never keeps a driver from work. */
export const OBJECTION_DAYS = 5;
/** After a decision, a new review opens only once this many ratings came in since: nobody is looked at twice for the same ratings. */
export const NEW_RATINGS_AGAIN = 3;
/** A review that is over is kept this many months, for a driver who asks about it later. */
export const KEEP_MONTHS = 13;
/** The most a driver or a member of staff writes. */
export const REVIEW_WORDS_MOST = 1000;

export const REVIEW_ACTS = ['kept', 'paused'] as const;
export type ReviewAct = (typeof REVIEW_ACTS)[number];
/**
 * Why a review is over: the loads stayed open; the rating rose above the floor; the pause's days were over; staff ended the pause; nobody
 * answered the objection; the country turned the rule off.
 */
export const REVIEW_ENDS = ['kept', 'recovered', 'time', 'lifted', 'unanswered', 'switchedOff'] as const;
export type ReviewEnd = (typeof REVIEW_ENDS)[number];
export const REVIEW_STATES = ['open', 'paused', 'over'] as const;
export type ReviewState = (typeof REVIEW_STATES)[number];

/** One review, as it is kept: the driver's words and staff's, who of staff beside each of theirs. */
export interface RatingReview {
  reviewId: string;
  openedAt: string;
  /** The rating that opened it. */
  average: number;
  count: number;
  /** Until when the driver may answer before staff may pause without it. */
  answerBy: string;
  answer?: { words: string; at: string };
  decision?: { act: ReviewAct; reason: string; by: string; byKey: string; at: string; days?: PauseDays; until?: string };
  objection?: { words: string; at: string; answerBy: string };
  /** The second look: another member of staff kept the pause. (Ending it is `lifted`.) */
  second?: { reason: string; by: string; at: string };
  lifted?: { reason: string; by: string; at: string };
  ended?: { at: string; why: ReviewEnd };
}

/* ------------------------------------------------------------------------------------------- what the driver reads -- */

/** One rating behind the number, as the driver reads it: never who gave it. The month and not the day, for the same reason. */
export class MyRatingLine {
  stars: number;
  @ApiProperty({ enum: DRIVER_ISSUES, isArray: true }) issues: DriverIssue[];
  /** The month it was given in (YYYY-MM). */
  month: string;
  /** Given at the counter of a shop or a hub, or about a load. */
  @ApiProperty({ enum: ['counter', 'load'] }) about: 'counter' | 'load';
}

export class MyReviewDecision {
  @ApiProperty({ enum: REVIEW_ACTS }) act: ReviewAct;
  reason: string;
  at: string;
  @ApiPropertyOptional() until?: string;
}

export class MyRatingReview {
  reviewId: string;
  @ApiProperty({ enum: REVIEW_STATES }) state: ReviewState;
  openedAt: string;
  answerBy: string;
  /** The driver may say something now: open, undecided, and nothing said yet. */
  mayAnswer: boolean;
  /** The driver may object now: paused, and not objected yet. */
  mayObject: boolean;
  @ApiPropertyOptional() answer?: { words: string; at: string };
  @ApiPropertyOptional({ type: MyReviewDecision }) decision?: MyReviewDecision;
  @ApiPropertyOptional() objection?: { words: string; at: string; answerBy: string };
  @ApiPropertyOptional() second?: { reason: string; at: string };
  @ApiPropertyOptional() lifted?: { reason: string; at: string };
  @ApiPropertyOptional() ended?: { at: string; why: ReviewEnd };
}

export class MyRatingView {
  average: number;
  count: number;
  /** Fewer than three ratings: no number is shown yet, to anybody. */
  isNew: boolean;
  /** Below this, somebody of SeeBuyGet looks. */
  limit: number;
  /** Whether SeeBuyGet looks at low ratings in the country the driver works in. */
  on: boolean;
  /** In how many days an objection is answered, or the pause is over. */
  objectionDays: number;
  @ApiProperty({ type: [MyRatingLine] }) ratings: MyRatingLine[];
  /** The review that runs, or the last one there was. */
  @ApiPropertyOptional({ type: MyRatingReview }) review?: MyRatingReview;
}

/* ------------------------------------------------------------------------------------------------ what staff read -- */

export class ReviewRatingRow {
  stars: number;
  @ApiProperty({ enum: DRIVER_ISSUES, isArray: true }) issues: DriverIssue[];
  at: string;
  @ApiPropertyOptional() by?: string;
  /** The load it is about, by its code; left out for one given at a counter. */
  @ApiPropertyOptional() load?: string;
}

export class ReviewBefore {
  openedAt: string;
  average: number;
  @ApiPropertyOptional({ enum: REVIEW_ACTS }) act?: ReviewAct;
  @ApiPropertyOptional() reason?: string;
  @ApiPropertyOptional() by?: string;
  @ApiPropertyOptional() until?: string;
  @ApiPropertyOptional({ enum: REVIEW_ENDS }) ended?: ReviewEnd;
}

export class RatingReviewRow {
  did: string;
  name: string;
  @ApiPropertyOptional() country?: string;
  /** The fleet the driver drives for: its office reads the reason of a pause too. */
  @ApiPropertyOptional() fleet?: string;
  reviewId: string;
  @ApiProperty({ enum: REVIEW_STATES }) state: ReviewState;
  openedAt: string;
  /** The rating that opened it, and the rating now. */
  average: number;
  count: number;
  averageNow: number;
  countNow: number;
  answerBy: string;
  /** Whether staff may pause now: the driver answered, or had the days to. */
  mayPause: boolean;
  @ApiPropertyOptional() answer?: { words: string; at: string };
  @ApiPropertyOptional() decision?: { act: ReviewAct; reason: string; by: string; at: string; days?: number; until?: string };
  @ApiPropertyOptional() objection?: { words: string; at: string; answerBy: string };
  /** The reader paused these loads: the objection is for somebody else. */
  @ApiPropertyOptional() yours?: boolean;
  @ApiPropertyOptional() second?: { reason: string; by: string; at: string };
  @ApiPropertyOptional() lifted?: { reason: string; by: string; at: string };
  @ApiPropertyOptional() ended?: { at: string; why: ReviewEnd };
  @ApiProperty({ type: [ReviewRatingRow] }) ratings: ReviewRatingRow[];
  @ApiProperty({ type: [ReviewBefore] }) before: ReviewBefore[];
}

/* ------------------------------------------------------------------------------------------------------ what is sent -- */

export class RatingWordsDto {
  /** The review the driver was looking at: words about another are refused. */
  @IsString() @MaxLength(40) reviewId!: string;
  @IsString() @MaxLength(REVIEW_WORDS_MOST) words!: string;
}

export class ReviewReasonDto {
  /** The review the member of staff was looking at: a decision about one that is over is refused. */
  @IsString() @MaxLength(40) reviewId!: string;
  /** Written for the driver, who reads it word for word. */
  @IsString() @MaxLength(REVIEW_WORDS_MOST) reason!: string;
  @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class PauseLoadsDto extends ReviewReasonDto {
  @ApiProperty({ enum: PAUSE_DAYS }) @IsIn(PAUSE_DAYS) days!: PauseDays;
}
