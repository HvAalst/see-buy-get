import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { SCREEN_TOPIC_IDS, type ScreenTopicId } from './screen-notices';

/*
 * 2026-12-24 — A TELEVISION CONNECTED FROM THE PHONE (the owner, of a television with a browser: "It would be better, especially for
 * business and hub for example to open the sbg app and connect the screen in a smart way"). The screen opens one short address,
 * seebuyget.com/tv, and SHOWS a code; the hub's or the business's own signed-in phone scans it. Nothing is typed with a remote.
 */

/** What a screen at /tv is given to show, and the secret it keeps to itself: the code connects it, the secret proves which screen it is. */
export class TvAskedView {
  /** Eight letters and digits, shown on the screen as a square code and in two fours. */
  code: string;
  /** The screen's own, never shown: its key once it is connected. */
  secret: string;
  /** How long the code works, in seconds from now: a television's own clock is often wrong. */
  seconds: number;
}

/** The screen's secret, from its own keeping. */
export class TvCollectDto {
  @IsString() @MinLength(20) @MaxLength(200) secret!: string;
}

/** `waiting` nobody has scanned the code yet · `connected` it shows this board from now on · `gone` the code ran out: ask for another. */
export const TV_STATES = ['waiting', 'connected', 'gone'] as const;
export type TvState = (typeof TV_STATES)[number];
export const TV_KINDS = ['hub', 'business', 'shop'] as const;
export type TvKind = (typeof TV_KINDS)[number];

export class TvCollectedView {
  @ApiProperty({ enum: TV_STATES }) state: TvState;
  @ApiPropertyOptional({ enum: TV_KINDS }) kind?: TvKind;
  /** The key the screen keeps: its id and its own secret. */
  @ApiPropertyOptional() key?: string;
  /** Whose board: the hub's, the business's or the shop's name. */
  @ApiPropertyOptional() place?: string;
  /** What the phone named this screen. */
  @ApiPropertyOptional() screenName?: string;
}

/** The code a screen shows, scanned or typed on the phone, and the name the screen is given. */
export class ConnectScreenDto {
  @IsString() @MinLength(6) @MaxLength(20) code!: string;
  @IsString() @MinLength(2) @MaxLength(40) name!: string;
}

/**
 * 2026-12-25 — WHAT COMES THROUGH ON A SCREEN (screen-notices.ts): the topics ticked for it, and whether a new one comes with a
 * sound. What is left out stays as it is; an empty list is a screen that shows its board and nothing else.
 */
export class ScreenThroughDto {
  @ApiPropertyOptional({ enum: SCREEN_TOPIC_IDS, isArray: true }) @IsOptional() @IsArray() @ArrayMaxSize(40) @IsIn(SCREEN_TOPIC_IDS, { each: true }) topics?: ScreenTopicId[];
  @IsOptional() @IsBoolean() sound?: boolean;
}

/**
 * One line a screen says: a topic — the screen says the topic's own words, never the notice's — with how many notices of it stand;
 * or the words of a notice somebody chose to show from their bell.
 */
export class ScreenNoticeView {
  /** New each time something new comes under it: a screen says a line it has not seen large, once. */
  id: string;
  @ApiPropertyOptional({ enum: SCREEN_TOPIC_IDS }) topic?: ScreenTopicId;
  @ApiPropertyOptional() words?: string;
  /** When the newest of it came. */
  at: string;
  count: number;
}

/** A notice shown on the party's screens, and for how many minutes. */
export class ScreenShownView {
  minutes: number;
  /** How many screens it has connected. */
  screens: number;
}
