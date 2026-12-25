import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { ParcelSize } from './pudo.types';
import { SCREEN_TOPIC_IDS, type ScreenTopicId } from './screen-notices';
import { ScreenNoticeView } from './tv.types';

/** The sizes a parcel is taken in as, for the contract. */
const PARCEL_SIZES: ParcelSize[] = ['S', 'M', 'L', 'HEAVY'];

/*
 * 2026-12-24 — A SHOP'S SCREENS (the owner, the day the television worked for a hub and a business: "What I am expecting to see also
 * for a shop is parcels expected to come in, to go out and shelves where to take from to handover and at take in the selected shelve
 * row and column number/color"). A television at the counter shows, by itself: what is coming to the shop, what waits to leave it
 * and on which shelf place each stands, and — large, the moment it happens — where the parcel just taken in goes and where the one
 * being handed out is taken from.
 *
 * NOBODY SIGNS IN ON IT AND A CUSTOMER MAY READ IT. So it says no name, no telephone, no code that hands a parcel out and no money:
 * the end of the number on the parcel's own sticker, its size, its shelf place, and how it comes or whom it waits for.
 */

/** One screen of a shop, as its owner reads it — never its key. */
export class ShopScreenView {
  screenId: string;
  name: string;
  connectedAt: string;
  /** When it last read its board. */
  @ApiPropertyOptional() lastSeenAt?: string;
  /** It read its board within the last few minutes: it is on now. */
  on: boolean;
  @ApiPropertyOptional() removedAt?: string;
  /** 2026-12-25 — what comes through on it (screen-notices.ts): the topics ticked, and whether a new one comes with a sound. */
  @ApiProperty({ enum: SCREEN_TOPIC_IDS, isArray: true }) topics: ScreenTopicId[];
  sound: boolean;
}

/** The shop's screens — connected first, then those taken off — and how many it may have at once. */
export class ShopScreensView {
  @ApiProperty({ type: [ShopScreenView] }) items: ShopScreenView[];
  connected: number;
  most: number;
  /** 2026-12-25 — the topics a shop's screen can be told to say, in the tick list's order. */
  @ApiProperty({ enum: SCREEN_TOPIC_IDS, isArray: true }) offered: ScreenTopicId[];
}

/** How a parcel comes: `driver` a driver has it · `hub` it stands at a hub on its way here · `booked` somebody booked to hand it in at this counter. */
export const SHOP_IN_WAYS = ['driver', 'hub', 'booked'] as const;
export type ShopInWay = (typeof SHOP_IN_WAYS)[number];

/** One parcel on its way to the shop. */
export class ShopBoardInRow {
  /** The end of the number on its sticker: enough for the person who holds it, of no use to somebody reading the wall. */
  ref: string;
  @ApiProperty({ enum: SHOP_IN_WAYS }) way: ShopInWay;
  @ApiProperty({ enum: PARCEL_SIZES }) size: ParcelSize;
  /** Later than it was promised. */
  @ApiPropertyOptional() late?: boolean;
}

export class ShopBoardIn {
  @ApiProperty({ type: [ShopBoardInRow] }) rows: ShopBoardInRow[];
  /** Parcels left off because the list is full. */
  more: number;
  /** With a driver or at a hub, on their way here. */
  onTheWay: number;
  /** Booked to be handed in here, not brought yet. */
  booked: number;
  late: number;
}

/** Whom a parcel waits for: its `receiver`, who collects it here, or a `driver`, who takes it on. */
export const SHOP_OUT_FOR = ['driver', 'receiver'] as const;
export type ShopOutFor = (typeof SHOP_OUT_FOR)[number];

/** One parcel that waits to leave the shop, and where it stands. */
export class ShopBoardOutRow {
  ref: string;
  @ApiProperty({ enum: SHOP_OUT_FOR }) for: ShopOutFor;
  @ApiProperty({ enum: PARCEL_SIZES }) size: ParcelSize;
  /** Its shelf place as it is stored (Green-3): the screen says it in its reader's language, with the column's letter. */
  @ApiPropertyOptional() slot?: string;
  /** In a bag, or going into the one that is filling: the bag's code. */
  @ApiPropertyOptional() bag?: string;
  /** Since when it has waited here. */
  since: string;
  /** Not collected within its days: it still waits for its receiver. */
  @ApiPropertyOptional() long?: boolean;
}

export class ShopBoardOut {
  @ApiProperty({ type: [ShopBoardOutRow] }) rows: ShopBoardOutRow[];
  more: number;
  /** Waiting for a driver. */
  drivers: number;
  /** On the shelf for their receivers. */
  receivers: number;
  /** Of those, not collected within their days. */
  long: number;
}

/** `put` the parcel just taken in goes there · `take` the parcel being handed out is taken from there. */
export const SHOP_NOW_KINDS = ['put', 'take'] as const;
export type ShopNowKind = (typeof SHOP_NOW_KINDS)[number];

/** WHAT THE COUNTER IS DOING NOW: one parcel and its place, shown large for a few minutes. */
export class ShopBoardNow {
  @ApiProperty({ enum: SHOP_NOW_KINDS }) kind: ShopNowKind;
  ref: string;
  @ApiPropertyOptional() slot?: string;
  @ApiPropertyOptional() bag?: string;
  at: string;
}

/** The shelf as the shop set it up, so the screen can draw it and mark a place on it; and how many places are free. */
export class ShopBoardShelf {
  rows: number;
  cols: number;
  places: number;
  free: number;
}

export class ShopBoardView {
  shopName: string;
  screenName: string;
  /** The moment this was read, and the clock its hours are on (an IANA zone), where the shop's country or pin says one. */
  now: string;
  @ApiPropertyOptional() clock?: string;
  @ApiProperty({ type: ShopBoardShelf }) shelf: ShopBoardShelf;
  /** Newest first; empty when nothing was taken in or looked up in the last minutes. */
  @ApiProperty({ type: [ShopBoardNow] }) doing: ShopBoardNow[];
  /** Places named in `doing` beyond those shown. */
  doingMore: number;
  @ApiProperty({ type: ShopBoardIn }) in: ShopBoardIn;
  @ApiProperty({ type: ShopBoardOut }) out: ShopBoardOut;
  /** 2026-12-25 — what comes through on this screen now, newest first; and whether a new line comes with a sound. */
  @ApiProperty({ type: [ScreenNoticeView] }) notices: ScreenNoticeView[];
  sound: boolean;
}
