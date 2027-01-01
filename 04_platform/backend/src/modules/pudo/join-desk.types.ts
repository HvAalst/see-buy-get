import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { VEHICLE_CLASSES, type VehicleClass } from './fleet.config';
import { GeoPoint } from './pudo.types';
import { readWho } from './stop-desk.types';

/**
 * 2027-01-01 — LETTING SOMEBODY IN (the owner: "recommend the next console steps to guard" … "Build them and push"). One of us let a shop, a hub
 * or a driver in with one press, and nothing asked whether the card was theirs. Now what is on the photos is held against what they told us,
 * one thing at a time, before the decision, as the ID photo is deleted with it:
 *
 *  1. THE CARD: whoever checks reads it, and types the last signs of its number. The server holds them against the number on record and says
 *     whether it is the same, never what it is.
 *  2. THE LICENCE: the date is the one on the photo; the one a driver typed gives way to it.
 *  3. THE PLACE of a shop or a hub, and the criminal record of a driver where the law of their country asks it.
 *  4. THE DECISION. Everything the same: one of us lets them in. Something not: the papers go back to them with why, or a second person
 *     lets them in all the same, and why is kept.
 *
 * A fleet and a business are not here: two of us check their papers already.
 */
export const JOIN_KINDS = ['shop', 'hub', 'driver'] as const;
export type JoinKind = (typeof JOIN_KINDS)[number];

/** Somebody by kind and id, `shop~<did>`, as the stop desk names them. A fleet is nobody here. */
export function readJoin(who: string | undefined): { kind: JoinKind; id: string } | undefined {
  const ref = readWho(who);
  return ref && ref.kind !== 'fleet' ? { kind: ref.kind, id: ref.id } : undefined;
}

/** What can be another than they told us: the name on the card, its number, its day is over, the licence, the place. */
export const JOIN_DIFFERS = ['name', 'number', 'over', 'licence', 'place'] as const;
export type JoinDiffers = (typeof JOIN_DIFFERS)[number];

/** Whether the card is valid today. Some countries write no last day on it. */
export const ID_VALID = ['yes', 'over', 'noDate'] as const;
export type IdValid = (typeof ID_VALID)[number];

/** So many last signs of the number on the card are held against the one on record. */
export const NUMBER_SIGNS = 4;
/** The least words for why somebody is let in though something is not the same. */
export const JOIN_WHY_LEAST = 15;
export const JOIN_WHY_MOST = 500;
/** Who was let in though something was not the same is kept this many months, for whoever asks about it later. */
export const JOIN_KEEP_MONTHS = 13;

export class JoinBack {
  @ApiProperty() reason: string;
  @ApiProperty() at: string;
}

export class JoinLicence {
  @ApiPropertyOptional() number?: string;
  @ApiPropertyOptional({ description: 'The last day as they typed it.' }) until?: string;
  @ApiPropertyOptional({ enum: VEHICLE_CLASSES, isArray: true }) classes?: VehicleClass[];
}

export class JoinAsk {
  @ApiProperty({ enum: VEHICLE_CLASSES }) vehicleClass: VehicleClass;
  @ApiProperty() plate: string;
  @ApiProperty() country: string;
}

export class JoinPlace {
  @ApiProperty({ enum: ['pin', 'address'] }) by: 'pin' | 'address';
  @ApiPropertyOptional() address?: string;
  @ApiPropertyOptional({ type: GeoPoint }) at?: GeoPoint;
  @ApiPropertyOptional({ type: GeoPoint }) addressPlace?: GeoPoint;
  @ApiPropertyOptional({ enum: ['street', 'town'] }) foundTo?: 'street' | 'town';
  @ApiPropertyOptional() farKm?: number;
}

/** One who waits for a second person, or was let in by two. */
export class JoinRow {
  @ApiProperty() who: string;
  @ApiProperty({ enum: JOIN_KINDS }) kind: JoinKind;
  @ApiProperty() name: string;
  @ApiPropertyOptional() country?: string;
  @ApiProperty({ enum: ['waits', 'in'] }) state: 'waits' | 'in';
  @ApiProperty({ enum: JOIN_DIFFERS, isArray: true }) differs: JoinDiffers[];
  @ApiProperty() why: string;
  @ApiProperty() by: string;
  @ApiProperty() at: string;
  @ApiProperty({ description: 'The reader asked for it: somebody else decides.' }) yours: boolean;
  @ApiPropertyOptional() second?: string;
  @ApiPropertyOptional() secondAt?: string;
}

export class JoinList {
  @ApiProperty({ type: [JoinRow] }) items: JoinRow[];
}

/** Everything the decision is taken on. No ID number: only whether there is one. */
export class JoinSheet {
  @ApiProperty() who: string;
  @ApiProperty({ enum: JOIN_KINDS }) kind: JoinKind;
  @ApiProperty() name: string;
  @ApiPropertyOptional() country?: string;
  @ApiPropertyOptional() since?: string;
  @ApiPropertyOptional() sentAt?: string;
  @ApiPropertyOptional({ description: 'The name of the person, as they typed it at sign-up.' }) person?: string;
  @ApiPropertyOptional({ description: 'The name their invoices carry.' }) company?: string;
  @ApiPropertyOptional() registration?: string;
  @ApiPropertyOptional({ type: JoinBack, description: 'Papers of theirs went back before.' }) back?: JoinBack;
  @ApiProperty() numberHeld: boolean;
  @ApiPropertyOptional() idPhoto?: string;
  @ApiPropertyOptional() licencePhoto?: string;
  @ApiProperty({ type: [String] }) placePhotos: string[];
  @ApiPropertyOptional({ type: JoinLicence }) licence?: JoinLicence;
  @ApiPropertyOptional({ type: JoinAsk }) ask?: JoinAsk;
  @ApiPropertyOptional({ type: JoinPlace }) place?: JoinPlace;
  @ApiProperty({ description: 'The law of their country asks it, and nobody has checked it yet.' }) recordToCheck: boolean;
  @ApiPropertyOptional({ type: JoinRow }) waits?: JoinRow;
  @ApiPropertyOptional({ type: [String], description: 'Who else of us can be the second person.' }) seconds?: string[];
}

export class JoinNumberDto {
  @IsString() @MaxLength(40) end: string;
}
export class JoinNumberView {
  @ApiProperty() same: boolean;
}

export class JoinLetInDto {
  @IsOptional() @IsBoolean() sameName?: boolean;
  @IsOptional() @IsString() @MaxLength(40) numberEnd?: string;
  @ApiPropertyOptional({ enum: ID_VALID }) @IsOptional() @IsIn(ID_VALID) idValid?: IdValid;
  @IsOptional() @IsBoolean() licenceSame?: boolean;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) licenceUntil?: string;
  @IsOptional() @IsBoolean() placeSame?: boolean;
  @IsOptional() @IsBoolean() recordClear?: boolean;
  @IsOptional() @IsString() @MaxLength(JOIN_WHY_MOST) why?: string;
  @IsOptional() @IsString() @MaxLength(120) by?: string;
}

export class JoinSecondDto {
  /** When the first of us asked: what was read is what is decided on. */
  @IsString() @MaxLength(40) at: string;
  @IsOptional() @IsString() @MaxLength(120) by?: string;
}

export class JoinBackDto {
  @IsString() @MaxLength(JOIN_WHY_MOST) reason: string;
  @IsOptional() @IsString() @MaxLength(120) by?: string;
}

/** What became of it: in, waiting for a second person, or back to them. */
export class JoinDone {
  @ApiProperty({ enum: ['in', 'waits', 'back'] }) state: 'in' | 'waits' | 'back';
  @ApiPropertyOptional({ type: JoinRow }) row?: JoinRow;
}
