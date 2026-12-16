import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * 2026-12-16 — A BOX STAFF CLOSED GOES TO THE HUB (E8, `shopDoes: 'to_hub'`; closed-box.service.ts): what the shop, the driver, the
 * hub and staff each see of it, and what they send.
 */

/** One closed box waiting at the shop for the next driver going to its hub. */
export class ShopClosedBoxView {
  parcelId: string;
  /** The hub it goes to, by name. */
  hubName: string;
  /** When staff closed it. */
  closedAt: string;
  size?: string;
}

export class ShopClosedBoxesView {
  @ApiProperty({ type: [ShopClosedBoxView] }) items: ShopClosedBoxView[];
}

export class ShopClosedBoxHandDto {
  /** The driver's pass, from their phone, as every hand-over to a driver reads it. */
  @IsString() @MaxLength(80) driverBadgeId: string;
  /** The closed boxes scanned out to them. */
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(50) @IsString({ each: true }) parcelIds: string[];
}

export class ShopClosedBoxHandedView {
  handed: string[];
  hubName: string;
  /** The driver they went to, by the name they go by. */
  driverName?: string;
}

/** A closed box as the driver sees it: to collect at a shop where they take a bag for its hub, or with them. */
export class DriverClosedBoxView {
  parcelId: string;
  hubName: string;
  /** The shop it is collected at (to collect only). */
  shopName?: string;
  /** When it came to where it is. */
  since: string;
}

export class DriverClosedBoxesView {
  @ApiProperty({ type: [DriverClosedBoxView] }) toCollect: DriverClosedBoxView[];
  @ApiProperty({ type: [DriverClosedBoxView] }) withMe: DriverClosedBoxView[];
}

/** A closed box as its hub sees it: on its way with a driver, or kept here for disposal. */
export class HubClosedBoxView {
  parcelId: string;
  shopName?: string;
  driverName?: string;
  /** When it came to where it is. */
  since: string;
  closedAt: string;
  /**
   * 2026-12-16 (E10) — from when staff can record what was done with it: its days after notice over. From then it reports itself to
   * the staff who deal with disposal (staff notice `disposal`), each morning until they do. The hub is not paid for keeping it.
   */
  readyFrom: string;
}

export class HubClosedBoxesView {
  @ApiProperty({ type: [HubClosedBoxView] }) coming: HubClosedBoxView[];
  @ApiProperty({ type: [HubClosedBoxView] }) kept: HubClosedBoxView[];
}

export class HubClosedBoxTakeInDto {
  /** The box's label, scanned. */
  @IsString() @MaxLength(80) code: string;
}

export class ClosedBoxDisposedDto {
  /** Anything staff add to the record of what was done (where it went, a receipt's number). */
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(300) note?: string;
}

export class ClosedBoxDoneView {
  parcelId: string;
  /** What was done, under the rule as it stood when the box was closed: kept | charity | destroyed | sold. */
  after: string;
  at: string;
  by: string;
}
