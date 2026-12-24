import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';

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
