import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * THE PILOT, WEEK BY WEEK (the user, 2026-10-18: "pilot metrics + Lost"). The compendium's own four numbers (Ch 17.3,
 * "MVP success metrics", and the Control Tower Playbook's Monday table), counted per week and FROZEN once the week is
 * over: a week's numbers are a record of that week, never worked out again from data that has since moved on.
 *
 *   handshake rate  > 95%  (warn < 92%)  — of the parcels due onto a bus at a counter handover, the share scanned on
 *   loss rate       < 1%   (warn > 1.5%) — parcels declared lost or reported damaged, per parcel taken in that week
 *   take-in time    < 30 s (warn > 45 s) — the median time from starting a take-in at the counter to taking it in
 *   shop retention  > 80% at week 8      — of the shops that worked a counter in the pilot's first week, the share
 *                                          that worked one this week
 *
 * Weeks run Monday 00:00 to Monday 00:00, UTC.
 */
export const PILOT_TARGETS = {
  handshake: { target: 0.95, warn: 0.92 },
  loss: { target: 0.01, warn: 0.015 },
  takeInSeconds: { target: 30, warn: 45 },
  retention: { target: 0.8, atWeek: 8 },
} as const;

/** A take-in timed at the counter: longer than this was interrupted, not slow, and is not counted. */
export const TAKE_IN_MAX_S = 900;

/** One counter handover: what was due onto the bus, and what the shop scanned onto it. */
export interface HandoverRecord {
  at: string;
  agentDid: string;
  /** Parcels the manifest expected, and of those how many were left behind. */
  expected: number;
  handed: number;
  missed: number;
  /** 2026-12-13 — a driver of ours took it, so was asked to confirm the sheet; their answer: when, and how many they said were not with them. */
  driverAsked?: boolean;
  driverAnsweredAt?: string;
  driverMissing?: number;
}

/** One take-in, timed at the counter. Kept beside the parcel, never on it. */
export interface TakeInRecord {
  parcelId: string;
  agentDid: string;
  at: string;
  /** Absent where the app did not time it (2026-12-13: kept for how its sticker was read alone). */
  seconds?: number;
  /** 2026-12-13 — how the sticker's code reached the app: read by the camera, or typed by hand. */
  entry?: 'scanned' | 'typed';
}

/** 2026-12-13 — a shop is named among those typing by hand from this many take-ins in a week, a third or more typed; five at most. */
export const TYPED_SHOP_MIN = 5;
export const TYPED_SHOP_SHARE = 1 / 3;
export const TYPED_SHOPS_SHOWN = 5;

export class PilotHandshake {
  @ApiProperty({ description: 'Parcels scanned onto a bus at a counter handover.' }) handed: number;
  @ApiProperty({ description: 'Parcels due onto a bus and left behind, whatever the reason.' }) missed: number;
  @ApiPropertyOptional({ description: 'handed ÷ (handed + missed); absent when no parcel was due.' }) rate?: number;
  @ApiPropertyOptional({ description: '2026-12-13 — hand-overs to a driver of ours, each asked to confirm its sheet.' }) driverAsked?: number;
  @ApiPropertyOptional({ description: '2026-12-13 — of those, answered: every parcel with the driver.' }) driverConfirmed?: number;
  @ApiPropertyOptional({ description: '2026-12-13 — parcels drivers said were not with them, on the sheets they answered.' }) driverSaidMissing?: number;
  @ApiPropertyOptional({ type: () => [PilotShortShop], description: '2026-12-13 — the shops whose drivers said a sheet was short this week; five at most.' }) shortShops?: PilotShortShop[];
}

/** 2026-12-13 — a shop whose drivers said a hand-over sheet was short this week: followed up with the shop and the driver. */
export class PilotShortShop {
  @ApiProperty() agentDid: string;
  @ApiProperty() shopName: string;
  @ApiProperty({ description: 'Its sheets a driver said were short.' }) sheets: number;
  @ApiProperty({ description: 'Parcels said not with the driver.' }) parcels: number;
}

export class PilotLoss {
  @ApiProperty({ description: 'Parcels declared lost this week and not found by the time the week was frozen.' }) lost: number;
  @ApiProperty({ description: 'Problems reported on parcels this week (a counter or a receiver).' }) damaged: number;
  @ApiProperty({ description: 'Parcels taken in this week.' }) takenIn: number;
  @ApiPropertyOptional({ description: '(lost + damaged) ÷ taken in; absent when nothing was taken in.' }) rate?: number;
}

/** 2026-12-13 — a shop that typed many of its stickers by hand this week: followed up (a camera, a torn label, a habit). */
export class PilotTypedShop {
  @ApiProperty() agentDid: string;
  @ApiProperty() shopName: string;
  @ApiProperty({ description: 'Its take-ins whose sticker was read or typed.' }) entries: number;
  @ApiProperty({ description: 'Of those, typed by hand.' }) typed: number;
}

export class PilotTakeIn {
  @ApiProperty({ description: 'Take-ins timed at the counter this week.' }) timed: number;
  @ApiPropertyOptional({ description: 'Their median, in seconds.' }) medianSeconds?: number;
  @ApiPropertyOptional({ description: 'The slowest one in ten, in seconds.' }) p90Seconds?: number;
  @ApiPropertyOptional({ description: '2026-12-13 — take-ins whose sticker the app said was read by the camera or typed.' }) entries?: number;
  @ApiPropertyOptional({ description: '2026-12-13 — of those, typed by hand.' }) typed?: number;
  @ApiPropertyOptional({ type: [PilotTypedShop], description: '2026-12-13 — the shops that typed the most by hand this week: at least 5 take-ins, a third or more typed; five at most.' }) typedShops?: PilotTypedShop[];
}

export class PilotRetention {
  @ApiProperty({ description: 'Which week of the pilot this is: 1 is the week the first parcel was taken in.' }) pilotWeek: number;
  @ApiProperty({ description: 'Shops that worked a counter in the pilot’s first week.' }) original: number;
  @ApiProperty({ description: 'Of those, the ones that worked a counter this week.' }) active: number;
  @ApiPropertyOptional() rate?: number;
}

export class PilotWeek {
  @ApiProperty({ description: 'The week by its first day, a Sunday, e.g. 2026-10-25: a week runs Sunday to Saturday, UTC.' }) week: string;
  from: string;
  to: string;
  @ApiProperty({ description: 'False for the week still running: its numbers are "so far" and are not kept.' }) frozen: boolean;
  @ApiPropertyOptional({ description: 'When the week was frozen, and the fingerprint of what was frozen.' }) frozenAt?: string;
  @ApiPropertyOptional() sha256?: string;
  handshake: PilotHandshake;
  loss: PilotLoss;
  takeIn: PilotTakeIn;
  @ApiPropertyOptional({ description: 'Absent until a first parcel has been taken in anywhere.' }) retention?: PilotRetention;
}

export class PilotTargetsView {
  handshake: number;
  handshakeWarn: number;
  loss: number;
  lossWarn: number;
  takeInSeconds: number;
  takeInWarnSeconds: number;
  retention: number;
  retentionAtWeek: number;
}

export class PilotBoard {
  @ApiProperty({ description: 'The week still running, so far.' }) thisWeek: PilotWeek;
  @ApiProperty({ type: [PilotWeek], description: 'Frozen weeks, newest first.' }) weeks: PilotWeek[];
  targets: PilotTargetsView;
}
