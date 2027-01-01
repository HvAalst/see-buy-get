import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { FlagCase } from './flag-case.types';
import { STILL_COMING, type StillComing } from './load-overdue';

/**
 * 2026-12-28 — WHO TO CALL ABOUT A CASE, AND WHAT TO DO (the owner, on a load that had not arrived: "we need a shortcut to the driver
 * information here and a way to take action. otherwise we observe only and we are powerless").
 *
 * A case said what was wrong and asked staff to close it with a reason. Whoever could put it right — the driver, their office, who sent
 * it, the shop — was somewhere else in the console, or nowhere. Now each case names them, with a number to call.
 *
 * A NUMBER IS ASKED FOR ONE AT A TIME, on a live case only, by a member of staff under their own name: the vault keeps a receipt, the
 * case keeps that it was asked and never the number, and a case nobody had becomes theirs, so that two people do not call one driver.
 */
export const CASE_PARTIES = ['driver', 'office', 'sender', 'receiver', 'shop', 'shop_from', 'shop_to', 'hub', 'fleet', 'seller', 'buyer'] as const;
export type CasePartyKind = (typeof CASE_PARTIES)[number];

/** What the driver said on the telephone: when the load comes (load-overdue.ts), or that it was delivered already. */
export const DRIVER_SAID = [...STILL_COMING, 'delivered'] as const;
export type DriverSaid = (typeof DRIVER_SAID)[number];

/** A driver is asked again in their app at most this often from one case. */
export const ASK_AGAIN_MIN = 30;

/** Where the console opens somebody's or something's own record: a courier's papers, a shop or a hub on the Network screen, the rest in Support. */
export class CaseOpens {
  @ApiProperty({ enum: ['drivers', 'shops', 'hubs', 'parcels', 'loads', 'bags'] }) kind!: 'drivers' | 'shops' | 'hubs' | 'parcels' | 'loads' | 'bags';
  @ApiProperty() ref!: string;
}

/** Whether a driver is at work now, and since when: before somebody is rung at night. */
export class CaseAtWork {
  @ApiProperty({ enum: ['on', 'break', 'off'] }) state!: 'on' | 'break' | 'off';
  @ApiPropertyOptional() since?: string;
}

export class CaseParty {
  @ApiProperty({ enum: CASE_PARTIES }) party!: CasePartyKind;
  /** As the console calls them; empty for a person who sends for themselves. */
  @ApiProperty() name!: string;
  /** The driver's pass and the vehicle's plate; the contact a sender named at the door. */
  @ApiPropertyOptional() line?: string;
  /** Whether a number is kept to call them on: asked for apart, never here. */
  @ApiProperty() held!: boolean;
  @ApiPropertyOptional({ type: CaseOpens }) opens?: CaseOpens;
  /** A driver's: whether they are on a shift, and whether their phone takes our notices — where it does not, asking in the app is not heard. */
  @ApiPropertyOptional({ type: CaseAtWork }) atWork?: CaseAtWork;
  @ApiPropertyOptional() takesNotices?: boolean;
  /** 2027-01-01 — how the desk of stops names them (`kind~id`, stop-desk.types.ts), for staff who may stop somebody; absent for a sender. */
  @ApiPropertyOptional() stop?: string;
}

/** The load a case is about, as staff need it before they call. */
export class CaseLoad {
  @ApiProperty() freightId!: string;
  @ApiProperty() code!: string;
  @ApiProperty() status!: string;
  @ApiProperty() from!: string;
  @ApiProperty() to!: string;
  @ApiPropertyOptional() takenOverAt?: string;
  @ApiPropertyOptional() plate?: string;
  /** When it was to arrive, when its driver was asked and its sender told, and what the driver said (load-overdue.ts). */
  @ApiPropertyOptional() expectedAt?: string;
  @ApiPropertyOptional() askedAt?: string;
  @ApiPropertyOptional() toldAt?: string;
  @ApiPropertyOptional({ enum: STILL_COMING }) said?: StillComing;
  @ApiPropertyOptional() saidAt?: string;
  /** 2026-12-29 — one no driver takes: since when it is offered, when it is to be picked up, what it is, and what it pays. */
  @ApiPropertyOptional() offeredSince?: string;
  @ApiPropertyOptional() pickupAt?: string;
  @ApiPropertyOptional() what?: string;
  @ApiPropertyOptional() weightKg?: number;
  @ApiPropertyOptional() most?: number;
  @ApiPropertyOptional() currency?: string;
  /** Drivers name their price for it; otherwise it is taken at each driver's own rate. */
  @ApiPropertyOptional() driversNamePrice?: boolean;
}

/** At most this many fleets are listed under a load nobody takes: the nearest. */
export const FLEETS_SHOWN = 10;

/**
 * 2026-12-29 — A FLEET THAT COULD CARRY A LOAD NOBODY TAKES: active in the country it is picked up in, with a vehicle that fits it. How far
 * is from the fleet's own office to the pickup: where a driver is now is not shown to anybody here.
 */
export class CaseFleet {
  @ApiProperty() did!: string;
  @ApiProperty() name!: string;
  /** How many of its vehicles fit the load, and how many of those are out with a driver now. */
  @ApiProperty() vehicles!: number;
  @ApiProperty() atWork!: number;
  @ApiPropertyOptional() km?: number;
  @ApiProperty() held!: boolean;
}

export class CaseReach {
  @ApiProperty({ type: [CaseParty] }) parties!: CaseParty[];
  @ApiPropertyOptional({ type: CaseLoad }) load?: CaseLoad;
  /** The parcel, the bag or the load itself, where the console shows its steps and papers. */
  @ApiPropertyOptional({ type: CaseOpens }) opens?: CaseOpens;
  /** The driver can be asked in their app now; asked a moment ago, from when again. */
  @ApiProperty() canAsk!: boolean;
  @ApiPropertyOptional() askAgainAt?: string;
  /** What the driver says on the telephone can be recorded here: a load that should have arrived. */
  @ApiProperty() canSay!: boolean;
  /** 2026-12-29 — a load nobody takes: the fleets that could, the nearest first, and how many more there are. */
  @ApiPropertyOptional({ type: [CaseFleet] }) fleets?: CaseFleet[];
  @ApiPropertyOptional() moreFleets?: number;
}

export class CaseNumber {
  @ApiProperty({ enum: CASE_PARTIES }) party!: CasePartyKind;
  /** Which fleet, where there are several. */
  @ApiPropertyOptional() of?: string;
  @ApiProperty() name!: string;
  @ApiProperty() held!: boolean;
  @ApiPropertyOptional() phone?: string;
  /** The case as it is after it: the reader's own from now on, with the look-up in its history. Absent where there was no number to give. */
  @ApiPropertyOptional({ type: FlagCase }) case?: FlagCase;
}

/** Called, and nobody answered. */
export class CaseNoAnswerDto {
  @ApiProperty({ enum: CASE_PARTIES }) @IsIn(CASE_PARTIES) party!: CasePartyKind;
  /** Which fleet, where there are several. */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(200) of?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) by?: string;
}

export class CaseDriverSaidDto {
  @ApiProperty({ enum: DRIVER_SAID }) @IsIn(DRIVER_SAID) said!: DriverSaid;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(80) by?: string;
}
