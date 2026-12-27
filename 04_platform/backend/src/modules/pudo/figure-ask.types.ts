import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { FIGURE_MEASURES, FIGURE_PERIODS, type FigureFilters, type FigureMeasure, type FigurePeriodKind } from './figures';

/** A question about the figures, as a member of staff typed it. */
export class FigureAskDto {
  @IsString() @MinLength(3) @MaxLength(400) question!: string;
  /** Who is at the keyboard, where the sign-in cannot say (a sandbox's shared key). */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) by?: string;
}

/** The period a figure is opened for: a day in it, or from and to. */
export class FigureAskPeriod {
  @ApiProperty({ enum: FIGURE_PERIODS }) kind!: FigurePeriodKind;
  @ApiPropertyOptional() at?: string;
  @ApiPropertyOptional() from?: string;
  @ApiPropertyOptional() to?: string;
}

/** A figure that is not there yet, written out for a person to read, change and propose. Nothing is kept of it until they do. */
export class FigureDrafted {
  name!: string;
  @ApiProperty({ enum: FIGURE_MEASURES }) measure!: FigureMeasure;
  @ApiProperty({ type: 'object', additionalProperties: true }) filters!: FigureFilters;
  @ApiPropertyOptional({ type: 'object', additionalProperties: true }) share?: FigureFilters;
  @ApiProperty({ type: [String] }) split!: string[];
  @ApiProperty({ enum: FIGURE_PERIODS }) period!: FigurePeriodKind;
}

export const FIGURE_ASK_OUTCOMES = ['figure', 'new_figure', 'not_counted', 'by_words'] as const;
export type FigureAskOutcome = (typeof FIGURE_ASK_OUTCOMES)[number];
export const FIGURE_ASK_WHY = ['off', 'no_key', 'enough_today', 'no_answer'] as const;
export type FigureAskWhy = (typeof FIGURE_ASK_WHY)[number];

/**
 * WHAT BECAME OF A QUESTION. `figure`: one of the list, for a period; `new_figure`: none fits, and one is written out to be proposed;
 * `not_counted`: it asks for something we do not count, which is noted. `by_words`: no AI was asked or it gave nothing that can be used, and
 * the console looks for the words in the names of the figures. Never a number: that is counted when the figure is opened.
 */
export class FigureAskView {
  @ApiProperty({ enum: FIGURE_ASK_OUTCOMES }) outcome!: FigureAskOutcome;
  @ApiPropertyOptional() figureId?: string;
  @ApiPropertyOptional({ type: FigureAskPeriod }) period?: FigureAskPeriod;
  @ApiPropertyOptional({ type: FigureDrafted }) drafted?: FigureDrafted;
  /** What was asked for that we do not count, in a few words. */
  @ApiPropertyOptional() wanted?: string;
  @ApiPropertyOptional({ enum: FIGURE_ASK_WHY }) why?: FigureAskWhy;
}

/** ONE LARGE CHANGE: a figure in one place, the last whole week and the one before. What moved, never why. */
export class FigureChange {
  figureId!: string;
  @ApiProperty({ enum: FIGURE_MEASURES }) measure!: FigureMeasure;
  /** A share from 0 to 1, not a count or hours. */
  isShare!: boolean;
  /** What the place is a value of (`country`, `city`, `border`), and the value. */
  by!: string;
  where!: string;
  /** Last week, and the week before; absent where that was fewer than ten, which is all a figure says of it. */
  @ApiPropertyOptional() now?: number;
  @ApiPropertyOptional() before?: number;
}

export class FigureSpan {
  from!: string;
  to!: string;
}

export class FigureChanges {
  week!: FigureSpan;
  before!: FigureSpan;
  /** At most three, the largest first. */
  @ApiProperty({ type: [FigureChange] }) items!: FigureChange[];
  /** How many figures and places had enough in both weeks to be compared: none is not the same as nothing changed. */
  compared!: number;
}
