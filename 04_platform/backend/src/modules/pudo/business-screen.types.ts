import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { SCREEN_TOPIC_IDS, type ScreenTopicId } from './screen-notices';
import { ConnectScreenDto, ScreenNoticeView } from './tv.types';

/*
 * 2026-12-24 — A BUSINESS'S SCREENS (the owner: "yes pls, build it"): a television at its dock or in its office that shows, by
 * itself, what is coming in and what is going out. Connected from the Business app (tv.types.ts), named there, told there what to
 * show and of which place, and taken off there. NOBODY SIGNS IN ON IT AND A VISITOR MAY READ IT, so it says no price, no person's
 * name, no supplier's, customer's or carrier's name, and no address: its own number for the order, how many packages, which of its
 * own places or which town, about when, the plate, and how far it has got.
 */

/** What a screen shows: what comes in, what goes out, or both beside each other. */
export const SCREEN_SHOWS = ['both', 'in', 'out'] as const;
export type ScreenShows = (typeof SCREEN_SHOWS)[number];

/** One screen of a business, as its people read it — never its key. */
export class BusinessScreenView {
  screenId: string;
  name: string;
  @ApiProperty({ enum: SCREEN_SHOWS }) shows: ScreenShows;
  /** Of one of its places only. Absent: of all of them. */
  @ApiPropertyOptional() siteId?: string;
  @ApiPropertyOptional() siteName?: string;
  connectedAt: string;
  /** Which of its people connected it. */
  connectedBy: string;
  /** When it last read its board. */
  @ApiPropertyOptional() lastSeenAt?: string;
  /** It read its board within the last few minutes: it is on now. */
  on: boolean;
  @ApiPropertyOptional() removedAt?: string;
  @ApiPropertyOptional() removedBy?: string;
  /** 2026-12-25 — what comes through on it (screen-notices.ts): the topics ticked, and whether a new one comes with a sound. */
  @ApiProperty({ enum: SCREEN_TOPIC_IDS, isArray: true }) topics: ScreenTopicId[];
  sound: boolean;
}

/** One of the places a screen may be told to show: its own delivery places. */
export class BusinessScreenPlace {
  siteId: string;
  name: string;
}

/** The business's screens — connected first, then those taken off — how many it may have at once, and the places to choose from. */
export class BusinessScreensView {
  @ApiProperty({ type: [BusinessScreenView] }) items: BusinessScreenView[];
  connected: number;
  most: number;
  @ApiProperty({ type: [BusinessScreenPlace] }) places: BusinessScreenPlace[];
  /** 2026-12-25 — the topics a business's screen can be told to say, in the tick list's order. */
  @ApiProperty({ enum: SCREEN_TOPIC_IDS, isArray: true }) offered: ScreenTopicId[];
}

export class ConnectBusinessScreenDto extends ConnectScreenDto {
  @ApiPropertyOptional({ enum: SCREEN_SHOWS }) @IsOptional() @IsIn(SCREEN_SHOWS) shows?: ScreenShows;
  @IsOptional() @IsString() @MaxLength(60) siteId?: string;
}

/** A screen's name, what it shows and of which place: what is left out stays; `siteId` empty is every place. */
export class ChangeBusinessScreenDto {
  @IsOptional() @IsString() @MinLength(2) @MaxLength(40) name?: string;
  @ApiPropertyOptional({ enum: SCREEN_SHOWS }) @IsOptional() @IsIn(SCREEN_SHOWS) shows?: ScreenShows;
  @IsOptional() @IsString() @MaxLength(60) siteId?: string;
  /** 2026-12-25 — what comes through on it: the topics ticked, and whether a new one comes with a sound (screen-notices.ts). */
  @ApiPropertyOptional({ enum: SCREEN_TOPIC_IDS, isArray: true }) @IsOptional() @IsArray() @ArrayMaxSize(40) @IsIn(SCREEN_TOPIC_IDS, { each: true }) topics?: ScreenTopicId[];
  @IsOptional() @IsBoolean() sound?: boolean;
}

/** The screen's key, from its own keeping: in the body, so it is in no address and no log. */
export class ScreenKeyDto {
  @IsString() @MinLength(20) @MaxLength(200) key!: string;
}

/**
 * HOW FAR A LOAD HAS GOT, in the few words a wall needs: `waiting` no driver has taken it · `ordered` with its carrier under a
 * contract · `collecting` a driver comes for it · `on_the_way` on the road · `at_border` at a border post · `done` delivered ·
 * `see_app` something is the matter, said in the app and not on a wall.
 */
export const BOARD_STATES = ['waiting', 'ordered', 'collecting', 'on_the_way', 'at_border', 'done', 'see_app'] as const;
export type BoardState = (typeof BOARD_STATES)[number];

/** One load on the board. */
export class BusinessBoardRow {
  /** Its own number for the order where it has one, else the load's code. */
  ref: string;
  /** Coming in: which of its places. Going out: the town, or its own place. Absent where neither is known. */
  @ApiPropertyOptional() place?: string;
  /** Going out, where no town is known: the country. */
  @ApiPropertyOptional() country?: string;
  @ApiPropertyOptional() packages?: number;
  @ApiProperty({ enum: BOARD_STATES }) state: BoardState;
  /** The day it is expected, leaves, or came: YYYY-MM-DD on the board's clock. */
  @ApiPropertyOptional() day?: string;
  today: boolean;
  /** About when it is expected — or, done, when it was delivered. */
  @ApiPropertyOptional() at?: string;
  @ApiPropertyOptional() late?: boolean;
  /** The vehicle to look out for, once a driver has it. */
  @ApiPropertyOptional() plate?: string;
}

/** One side of the board: its loads, soonest first, what arrived today last; how many more there are; and today in numbers. */
export class BusinessBoardSide {
  @ApiProperty({ type: [BusinessBoardRow] }) rows: BusinessBoardRow[];
  /** Loads left off because the list is full. */
  more: number;
  /** Still to come (or to leave) today. */
  today: number;
  late: number;
  /** On the road now. */
  onTheWay: number;
  /** Delivered today. */
  done: number;
}

export class BusinessBoardView {
  businessName: string;
  screenName: string;
  @ApiPropertyOptional() placeName?: string;
  /** The moment this was read, and the clock its days are on (an IANA zone). No clock where the country keeps several and no place says which. */
  now: string;
  @ApiPropertyOptional() clock?: string;
  @ApiPropertyOptional({ type: BusinessBoardSide }) in?: BusinessBoardSide;
  @ApiPropertyOptional({ type: BusinessBoardSide }) out?: BusinessBoardSide;
  /** 2026-12-25 — what comes through on this screen now, newest first; and whether a new line comes with a sound. */
  @ApiProperty({ type: [ScreenNoticeView] }) notices: ScreenNoticeView[];
  sound: boolean;
}
