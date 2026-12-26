import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';
import { DRIVER_APP_STATES, type DriverAppState } from './fleet.types';
import { TRIP_LINK_MOST } from './live-place';

/*
 * 2026-12-26 — A FLEET'S LIVE MAP (the owner: "I want to make sure that we have a screen where the vehicle/driver is at realtime when they
 * have connections"). Its rows carry times, and the server's own clock beside them: how long ago is counted against it, never against
 * an office computer whose clock is wrong.
 */

export class LiveApp {
  /** In front; put away, or another app over it; or refused the phone's location. */
  @ApiProperty({ enum: DRIVER_APP_STATES }) state: DriverAppState;
  @ApiProperty() at: string;
}

export class LiveTrip {
  @ApiProperty() url: string;
  @ApiProperty() at: string;
}

/** One driver on a shift, and where their vehicle is: the newest reading only, never where it was before. */
export class LiveVehicle {
  @ApiProperty() driverDid: string;
  @ApiProperty() driverName: string;
  @ApiProperty() vehicleId: string;
  @ApiProperty() plate: string;
  @ApiProperty() vehicleClass: string;
  @ApiProperty() startedAt: string;
  @ApiPropertyOptional() location?: { lat: number; lng: number };
  /** When that reading was taken. */
  @ApiPropertyOptional() at?: string;
  /** The driver's phone, or the vehicle's own GPS tracker. */
  @ApiPropertyOptional({ enum: ['app', 'tracker'] }) from?: 'app' | 'tracker';
  @ApiPropertyOptional() speedKmh?: number;
  @ApiPropertyOptional() heading?: number;
  @ApiPropertyOptional() accuracyM?: number;
  /** What the Driver app last said of itself: why a vehicle is quiet. */
  @ApiPropertyOptional({ type: LiveApp }) app?: LiveApp;
  @ApiPropertyOptional() onBreakUntil?: string;
  /** The driver's own link to this trip on Google Maps, where they handed one over. */
  @ApiPropertyOptional({ type: LiveTrip }) trip?: LiveTrip;
}

export class FleetLiveMap {
  /** The server's clock as this was read. */
  @ApiProperty() now: string;
  /** The country keeps an office from seeing where its drivers are (country-checklist.ts, live_map): no vehicle is said. */
  @ApiPropertyOptional() off?: boolean;
  @ApiProperty({ type: [LiveVehicle] }) vehicles: LiveVehicle[];
}

/** What the Driver app says of itself with its heartbeat; nothing where it only says it is there. */
export class DriverPingDto {
  @IsOptional() @IsIn(DRIVER_APP_STATES) @ApiPropertyOptional({ enum: DRIVER_APP_STATES }) app?: DriverAppState;
}

/** The link Google Maps gives for a trip being driven; empty takes it away. */
export class TripLinkDto {
  @IsOptional() @IsString() @MaxLength(TRIP_LINK_MOST) @ApiPropertyOptional() url?: string;
}

export class TripLinkView {
  @ApiPropertyOptional({ type: LiveTrip }) trip?: LiveTrip;
}
