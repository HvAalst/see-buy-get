import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';

/**
 * 2027-01-01 — STOPPING A SHOP, A HUB, A DRIVER OR A FLEET, WITH A CHECK IN IT (the owner: "the steps and the check … serves as a guard. We
 * keep that as a guide whenever applicable", and "then continue with stopping a shop, hub or driver").
 *
 * A stop was one text box. It is a desk now, over the four stops that were there (AgentService.stopShop, MdpService.stopHub,
 * DriverService.stopDriver, FleetManagerService.stopFleet), which still do the stopping and still say what goes on and what does not.
 *
 * HOW IT GOES
 *  1. Whoever stops somebody says WHAT it is about, WHERE we know it from, and whether they were HEARD. Staff read that; the party does not.
 *  2. They read what stands there now: what is aboard, on the shelf, on its way; and what becomes of it.
 *  3. They write WHY, in words the party reads at once, and until when we look again: a stop is never open-ended.
 *  4. The party may ANSWER, once for each decision, in their own app. A different member of staff looks at an answer within two weeks.
 *  5. That one keeps the stop, with a reason and a new day; or anybody of staff lifts it, whoever stopped it included.
 *
 * The common practice it follows: a platform gives its reasons in writing, a way to object that a person looks at, and an answer within a
 * set time (EU 2019/1150 art. 4 and 11 for businesses; EU 2024/2831 art. 10 and 11 for people who drive). Legal question L129.
 */
export const STOP_KINDS = ['shop', 'hub', 'driver', 'fleet'] as const;
export type StopKind = (typeof STOP_KINDS)[number];

/** How every door of the desk names somebody: their kind and their id, in one word. */
export const whoOf = (kind: StopKind, id: string): string => `${kind}~${id}`;
/** What a door's `who` names, or nothing where it is not one of ours. */
export function readWho(who: string | undefined): { kind: StopKind; id: string } | undefined {
  const at = (who ?? '').indexOf('~');
  const kind = (who ?? '').slice(0, at) as StopKind;
  const id = (who ?? '').slice(at + 1);
  return at > 0 && id && (STOP_KINDS as readonly string[]).includes(kind) ? { kind, id } : undefined;
}

/** What it is about, for staff: goods lost or damaged, somebody in danger, not who they say they are, our terms, money, an authority asks it. */
export const STOP_CAUSES = ['goods', 'safety', 'identity', 'terms', 'money', 'authority', 'other'] as const;
export type StopCause = (typeof STOP_CAUSES)[number];

/** Where we know it from: a case of ours, somebody who told us, one of us who saw it, an authority's letter, our own figures. */
export const STOP_SOURCES = ['case', 'person', 'seen', 'authority', 'figures'] as const;
export type StopSource = (typeof STOP_SOURCES)[number];

/** Whether they were heard before they were stopped. */
export const STOP_HEARD = ['spoke', 'noAnswer', 'notYet'] as const;
export type StopHeard = (typeof STOP_HEARD)[number];

/** A driver alone: stopped now, whatever is aboard; or once what is aboard is brought. */
export const STOP_WHEN = ['now', 'empty'] as const;
export type StopWhen = (typeof STOP_WHEN)[number];

/** How many days until we look again: at least one, at most a month; a week where a stop was made without these steps. */
export const LOOK_AGAIN_MOST = 30;
export const LOOK_AGAIN_DEFAULT = 7;
/**
 * An answer is looked at by somebody else within this many days, and never later than the day we said that we look again: an answer does not
 * push that day back. Given on that day or after it, whoever reads it still has a few days.
 */
export const ANSWER_WITHIN = 14;
export const ANSWER_LEAST = 3;
/** A stop that is over is kept this many months, for whoever asks about it later. */
export const STOP_KEEP_MONTHS = 13;
/** The most of what is written. */
export const STOP_WORDS_MOST = 500;
export const ANSWER_WORDS_MOST = 1000;
/** The most pictures with an answer (the owner, 2027-01-01: "Add the picture anyway"): as many as with a return a buyer asks for. */
export const ANSWER_PHOTOS_MOST = 3;
/** Fewer than this is no reason anybody can answer. */
export const STOP_WORDS_LEAST = 20;

/** One decision to keep a stop, made by somebody else than whoever stopped them. */
export interface StopKept {
  reason: string;
  by: string;
  byKey: string;
  at: string;
  lookAgainBy: string;
  /** What they had said, where they had: this decision answered it. */
  answered?: { words: string; at: string; photoRefs?: string[] };
}

/** One stop, as it is kept beside the record it is about. */
export interface StopCase {
  stopId: string;
  kind: StopKind;
  id: string;
  /** When they were stopped: the same moment as the stop on their record. */
  at: string;
  reason: string;
  by: string;
  byKey: string;
  /** Absent where a stop was made without the steps. */
  cause?: StopCause;
  source?: StopSource;
  sourceWords?: string;
  caseId?: string;
  heard?: StopHeard;
  heardWords?: string;
  lookAgainBy: string;
  kept: StopKept[];
  /** What the party said to the last decision. An earlier one stands with the decision that answered it (`kept`). */
  answer?: { words: string; at: string; answerBy: string; photoRefs?: string[] };
  /** What became of things as it was made. */
  done?: StopDone;
  /** A driver who brought what was aboard first: when nothing was aboard any more. */
  broughtAt?: string;
  ended?: { at: string; why: 'lifted' | 'closed'; reason?: string; by?: string };
}

/** What waits on staff at one stop: an answer, for somebody else than whoever stopped them; or its day to look again. */
export interface StopWaiting {
  who: string;
  stopId: string;
  what: 'answer' | 'look';
  at: string;
  country?: string;
  first: { name: string; key?: string };
}

/** What a stop did, said back to whoever made it: counts, never whose. */
export class StopDone {
  /** A hub's: bags offered for it that go to another hub, or straight to their shop. */
  @ApiPropertyOptional() redirected?: number;
  /** A hub's: bags that wait where they stand, because no other hub takes them. */
  @ApiPropertyOptional() waiting?: number;
  /** A driver's: bags and loads not fetched yet, offered to others. */
  @ApiPropertyOptional() released?: number;
  /** A driver's: loads not fetched yet, for their office to give to another driver. */
  @ApiPropertyOptional() officeLoads?: number;
  /** A driver's: what was aboard. */
  @ApiPropertyOptional() aboard?: number;
  /** A driver's: the shift ended with the stop. */
  @ApiPropertyOptional() shiftEnded?: boolean;
  /** A driver's: they bring what is aboard first. */
  @ApiPropertyOptional() bringsFirst?: boolean;
}

/* ------------------------------------------------------------------------------------------------- what staff read -- */

/**
 * One thing on a stopped driver's vehicle, and where it goes: a bag, a load, or the parcels a counter handed them without a bag, one line per
 * shop they go to.
 */
export class StopAboard {
  @ApiProperty({ enum: ['bag', 'load', 'parcel'] }) what: 'bag' | 'load' | 'parcel';
  /** The bag's, the load's, or a parcel's that goes alone to its shop. Empty where a line is several parcels. */
  code: string;
  /** A bag's parcels, or how many without one go to that shop. */
  @ApiPropertyOptional() parcels?: number;
  /** The hub, the shop or the address it goes to. */
  @ApiPropertyOptional() to?: string;
}

/** Somebody who can be stopped, as the search finds them. */
export class StopFound {
  /** `kind~id`: how every door of the desk names them. */
  who: string;
  @ApiProperty({ enum: STOP_KINDS }) kind: StopKind;
  name: string;
  /** Their town, their badge, their fleet: what tells two of one name apart. */
  @ApiPropertyOptional() line?: string;
  @ApiPropertyOptional() country?: string;
  stopped: boolean;
}

export class StopFoundList {
  @ApiProperty({ type: [StopFound] }) items: StopFound[];
}

export class StopPast {
  at: string;
  reason: string;
  @ApiPropertyOptional() by?: string;
  @ApiPropertyOptional() endedAt?: string;
}

export class StopCaseLine {
  caseId: string;
  kind: string;
  subject: string;
  openedAt: string;
}

export class StopShopNow {
  /** On its shelf, to be collected or to be fetched by a driver. */
  shelf: number;
  /** On their way to it. */
  coming: number;
  /** Booked to be handed in at its counter. */
  booked: number;
}

export class StopHubNow {
  /** Parcels on its floor. */
  floor: number;
  /** Bags offered to drivers for it: placed again. */
  offered: number;
  /** Bags a driver has for it, or fetched already: still brought. */
  coming: number;
  /** The areas no other hub takes now. */
  onlyHubFor: string[];
}

export class StopDriverNow {
  onShift: boolean;
  @ApiPropertyOptional() plate?: string;
  @ApiPropertyOptional() fleet?: string;
  @ApiProperty({ type: [StopAboard] }) aboard: StopAboard[];
  /** Claimed and not fetched: bags, and loads they took themselves. Offered to others with the stop. */
  toFetch: number;
  /** …and loads their office gives to another driver. */
  officeLoads: number;
}

export class StopFleetNow {
  drivers: number;
  onShift: number;
  /** Loads its drivers have aboard or are to fetch. */
  loads: number;
  bags: number;
  /** Parcels a counter handed them without a bag. */
  parcels: number;
}

/** What stands at somebody now, before they are stopped. */
export class StopSubject extends StopFound {
  /** Why they cannot be stopped: the account is closed, or they take nothing new as it is (not approved yet, or locked over money). */
  @ApiPropertyOptional({ enum: ['closed', 'notWorking'] }) cannot?: 'closed' | 'notWorking';
  /** Whether we hold a number to call, and whose: theirs, or their fleet's office. */
  @ApiProperty({ enum: ['own', 'office'] }) callWho: 'own' | 'office';
  callHeld: boolean;
  @ApiPropertyOptional({ type: StopShopNow }) shop?: StopShopNow;
  @ApiPropertyOptional({ type: StopHubNow }) hub?: StopHubNow;
  @ApiPropertyOptional({ type: StopDriverNow }) driver?: StopDriverNow;
  @ApiPropertyOptional({ type: StopFleetNow }) fleet?: StopFleetNow;
  /** Stopped before, the newest first. */
  @ApiProperty({ type: [StopPast] }) before: StopPast[];
  /** Open cases that are about them. */
  @ApiProperty({ type: [StopCaseLine] }) cases: StopCaseLine[];
}

export class StopSaidLine {
  words: string;
  at: string;
  /** The pictures sent with it that are still kept: half a year after the stop is over they are deleted. */
  @ApiPropertyOptional({ type: [String] }) photoRefs?: string[];
}

export class StopKeptLine {
  reason: string;
  by: string;
  at: string;
  /** What they had said, where this decision answered it. */
  @ApiPropertyOptional({ type: StopSaidLine }) answered?: StopSaidLine;
}

export class StopAnswer {
  words: string;
  at: string;
  /** Until when we answer. */
  answerBy: string;
  /** The pictures sent with it that are still kept. */
  @ApiPropertyOptional({ type: [String] }) photoRefs?: string[];
}

export class StopEnded {
  at: string;
  @ApiProperty({ enum: ['lifted', 'closed'] }) why: 'lifted' | 'closed';
  @ApiPropertyOptional() reason?: string;
  @ApiPropertyOptional() by?: string;
}

/** One stop on staff's list. */
export class StopRow {
  stopId: string;
  who: string;
  @ApiProperty({ enum: STOP_KINDS }) kind: StopKind;
  name: string;
  @ApiPropertyOptional() line?: string;
  @ApiPropertyOptional() country?: string;
  at: string;
  reason: string;
  @ApiPropertyOptional() by?: string;
  @ApiPropertyOptional({ enum: STOP_CAUSES }) cause?: StopCause;
  @ApiPropertyOptional({ enum: STOP_SOURCES }) source?: StopSource;
  @ApiPropertyOptional() sourceWords?: string;
  @ApiPropertyOptional() caseId?: string;
  @ApiPropertyOptional({ enum: STOP_HEARD }) heard?: StopHeard;
  @ApiPropertyOptional() heardWords?: string;
  lookAgainBy: string;
  /** The day to look again is here, or past. */
  due: boolean;
  @ApiPropertyOptional({ type: StopAnswer }) answer?: StopAnswer;
  @ApiProperty({ type: [StopKeptLine] }) kept: StopKeptLine[];
  /** The reader stopped them: somebody else decides whether the stop stays. */
  yours: boolean;
  /** Whose number "call them" dials: their own, or their fleet's office. */
  @ApiProperty({ enum: ['own', 'office'] }) callWho: 'own' | 'office';
  /** Whether we hold that number. */
  callHeld: boolean;
  @ApiPropertyOptional({ type: StopDone }) done?: StopDone;
  /** A driver's: what is on their vehicle now. */
  @ApiProperty({ type: [StopAboard] }) aboard: StopAboard[];
  /** A driver's: they bring it, their shift open until it is done. */
  @ApiPropertyOptional() bringsFirst?: boolean;
  /** A hub's: bags that wait because of the stop. */
  @ApiPropertyOptional() bagsWaiting?: number;
  @ApiPropertyOptional({ type: StopEnded }) ended?: StopEnded;
}

export class StopList {
  @ApiProperty({ type: [StopRow] }) items: StopRow[];
}

/** The number to dial, and nothing where we hold none. Never printed: the console dials it. */
export class StopReach {
  @ApiProperty({ enum: ['own', 'office'] }) who: 'own' | 'office';
  held: boolean;
  @ApiPropertyOptional() phone?: string;
}

/* ------------------------------------------------------------------------------------------------- what they read -- */

/** The stop as the one who is stopped reads it, in their own app: never who of staff. */
export class MyStop {
  stopId: string;
  @ApiProperty({ enum: STOP_KINDS }) kind: StopKind;
  at: string;
  reason: string;
  lookAgainBy: string;
  /** Looked at again, and kept: when, and why. */
  @ApiPropertyOptional() keptAt?: string;
  @ApiPropertyOptional() keptReason?: string;
  /** What they had said, where that decision answered it. */
  @ApiPropertyOptional() keptAnswered?: string;
  /** …and the pictures they had sent with it. */
  @ApiPropertyOptional({ type: [String] }) keptPhotoRefs?: string[];
  @ApiPropertyOptional({ type: StopAnswer }) answer?: StopAnswer;
  /** They may say something now: nothing was said since the last decision. */
  mayAnswer: boolean;
  /** A driver's: what is aboard, where it goes, and whether they bring it. */
  @ApiProperty({ type: [StopAboard] }) aboard: StopAboard[];
  @ApiPropertyOptional() bringsFirst?: boolean;
}

export class MyStopView {
  @ApiPropertyOptional({ type: MyStop }) stop?: MyStop;
}

/* ---------------------------------------------------------------------------------------------------- what is sent -- */

export class StopThemDto {
  @ApiProperty({ enum: STOP_CAUSES }) @IsIn(STOP_CAUSES) cause: StopCause;
  @ApiProperty({ enum: STOP_SOURCES }) @IsIn(STOP_SOURCES) source: StopSource;
  @ApiPropertyOptional({ maxLength: STOP_WORDS_MOST }) @IsOptional() @IsString() @MaxLength(STOP_WORDS_MOST) sourceWords?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) caseId?: string;
  @ApiProperty({ enum: STOP_HEARD }) @IsIn(STOP_HEARD) heard: StopHeard;
  @ApiPropertyOptional({ maxLength: STOP_WORDS_MOST }) @IsOptional() @IsString() @MaxLength(STOP_WORDS_MOST) heardWords?: string;
  /** What they read. */
  @ApiProperty({ minLength: 1, maxLength: STOP_WORDS_MOST }) @IsString() @MinLength(1) @MaxLength(STOP_WORDS_MOST) reason: string;
  @ApiProperty({ minimum: 1, maximum: LOOK_AGAIN_MOST }) @IsInt() @Min(1) @Max(LOOK_AGAIN_MOST) lookInDays: number;
  @ApiPropertyOptional({ enum: STOP_WHEN }) @IsOptional() @IsIn(STOP_WHEN) when?: StopWhen;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) by?: string;
}

export class StopKeepDto {
  /** The stop they read: one made again since is not kept by words about the old one. */
  @IsString() @MaxLength(40) stopId: string;
  @ApiProperty({ minLength: 1, maxLength: STOP_WORDS_MOST }) @IsString() @MinLength(1) @MaxLength(STOP_WORDS_MOST) reason: string;
  @ApiProperty({ minimum: 1, maximum: LOOK_AGAIN_MOST }) @IsInt() @Min(1) @Max(LOOK_AGAIN_MOST) lookInDays: number;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) by?: string;
}

export class StopLiftDto {
  @IsString() @MaxLength(40) stopId: string;
  @ApiProperty({ minLength: 1, maxLength: STOP_WORDS_MOST }) @IsString() @MinLength(1) @MaxLength(STOP_WORDS_MOST) reason: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) by?: string;
}

export class StopBringDto {
  @IsString() @MaxLength(40) stopId: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(120) by?: string;
}

export class StopAnswerDto {
  @IsString() @MaxLength(40) stopId: string;
  @ApiProperty({ maxLength: ANSWER_WORDS_MOST }) @IsString() @MaxLength(ANSWER_WORDS_MOST) words: string;
  /** Pictures they uploaded themselves (POST sbg/media, kind `stop_answer`). */
  @ApiPropertyOptional({ type: [String], maxItems: ANSWER_PHOTOS_MOST })
  @IsOptional() @IsArray() @ArrayMaxSize(ANSWER_PHOTOS_MOST) @IsString({ each: true }) @MaxLength(80, { each: true })
  photoRefs?: string[];
}
