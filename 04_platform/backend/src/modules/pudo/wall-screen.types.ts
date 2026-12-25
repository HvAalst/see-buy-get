import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { HubCutOffsView } from './pudo.types';
import { SCREEN_TOPIC_IDS, type ScreenTopicId } from './screen-notices';
import { ScreenNoticeView } from './tv.types';

/*
 * 2026-12-09 — A HUB'S WALL SCREEN, PAIRED ONCE (weakness A2; the owner: "go ahead"). What the hub's owner and supervisors read of
 * its wall screens, and what the paired screen itself reads: the wall board and nothing else. The code it is paired with is on the
 * screen (tv.types.ts, 2026-12-24). A screen is named by the hub ("Dock wall"); who paired and who took it off are the hub's own people, read only inside it.
 */

/** One wall screen of a hub, as its owner and supervisors read it — never its key. */
export class WallScreenView {
  screenId: string;
  name: string;
  pairedAt: string;
  /** Who paired it: "the owner", or the supervisor's name. */
  pairedBy: string;
  @ApiPropertyOptional() removedAt?: string;
  @ApiPropertyOptional() removedBy?: string;
  /** When it last opened the wall board. */
  @ApiPropertyOptional() lastSeenAt?: string;
  /** 2026-12-25 — what comes through on it (screen-notices.ts): the topics ticked, and whether a new one comes with a sound. */
  @ApiProperty({ enum: SCREEN_TOPIC_IDS, isArray: true }) topics: ScreenTopicId[];
  sound: boolean;
}

/** The hub's wall screens: those paired now first, then those taken off (its history), and how many it may have at once. */
export class WallScreensView {
  @ApiProperty({ type: [WallScreenView] }) items: WallScreenView[];
  /** How many are paired now. */
  paired: number;
  /** The most paired at once, at the hub's level now (five; twenty at a sort centre). Fewer than `paired` where its level dropped: those paired keep working, and no more is paired. */
  most: number;
  /**
   * 2026-12-10 — the hour of the hub's clock (0–23) its screens take a new version of the app, set by its owner. Absent: in the
   * hub's quiet hour at night, found by itself (the default).
   */
  @ApiPropertyOptional() reloadHour?: number;
  /** 2026-12-25 — the topics a hub's screen can be told to say, in the tick list's order. */
  @ApiProperty({ enum: SCREEN_TOPIC_IDS, isArray: true }) offered: ScreenTopicId[];
}

/** 2026-12-10 — the hour a hub's wall screens take a new version of the app (0–23 on the hub's clock); left out: found by itself. */
export class SetWallReloadHourDto {
  @IsOptional() @IsInt() @Min(0) @Max(23) hour?: number;
}

/** The wall screen's key, exchanged for a session that opens the wall board and the hub's live view, and nothing else. */
export class WallSessionDto {
  @IsString() @MinLength(20) @MaxLength(200) key!: string;
}

export class WallSessionView {
  screenId: string;
  hubName: string;
  screenName: string;
  @ApiProperty() token: { access_token: string; expires_in?: number };
}

/** One bag on the wall board: where it goes, its bay, how full it is — never a parcel, never a person. */
export class WallBagView {
  code: string;
  status: string;
  @ApiPropertyOptional() destinationNodeId?: string;
  @ApiPropertyOptional() destinationLabel?: string;
  @ApiPropertyOptional() bay?: string;
  unitsUsed: number;
  @ApiPropertyOptional() capacityUnits?: number;
}

/** A late bag on the wall board: closed with no driver come for it ("driver"), or holding a parcel too long ("late"). */
export class WallLateView {
  @ApiProperty({ enum: ['driver', 'late'] }) kind: 'driver' | 'late';
  bag: string;
  since: string;
  @ApiPropertyOptional() to?: string;
}

/**
 * THE WALL BOARD, as a paired wall screen reads it: the hub's name and whether it is open — and, open, its bags going out, how many
 * parcels wait to be sorted, its cut-offs, its late bags and how many bags are on their way. A closed hub says only that.
 */
export class WallBoardView {
  mdpId: string;
  hubName: string;
  screenName: string;
  /** Not approved, or down: the screen says the hub is closed, and nothing else. */
  closed: boolean;
  /**
   * 2026-12-09 — the hub's clock (an IANA zone, e.g. "Africa/Nairobi"): the screen takes a new version of the app in the hub's
   * quiet hour at night on this clock. Absent where the hub's country keeps several clocks: the screen goes by its own.
   */
  @ApiPropertyOptional() clock?: string;
  /** 2026-12-10 — the hour of the hub's clock its owner set for a new version of the app; absent: the quiet hour, found by itself. */
  @ApiPropertyOptional() reloadHour?: number;
  @ApiPropertyOptional({ type: [WallBagView] }) bags?: WallBagView[];
  @ApiPropertyOptional() toSort?: number;
  @ApiPropertyOptional({ type: HubCutOffsView }) cutOffs?: HubCutOffsView;
  @ApiPropertyOptional({ type: [WallLateView] }) late?: WallLateView[];
  @ApiPropertyOptional() coming?: number;
  /** 2026-12-25 — what comes through on this screen now, newest first; and whether a new line comes with a sound. Nothing while the hub is closed. */
  @ApiPropertyOptional({ type: [ScreenNoticeView] }) notices?: ScreenNoticeView[];
  @ApiPropertyOptional() sound?: boolean;
  /** 2026-12-25 — the server's moment of this read, on an open board: what a screen with a wrong clock counts a line's age from. */
  @ApiPropertyOptional() now?: string;
}
