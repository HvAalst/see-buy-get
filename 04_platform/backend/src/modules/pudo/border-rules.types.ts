import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { sayEnglish, type Said } from './notice-words/say';

/**
 * CA6 — THE RULES OF CROSSING A BORDER (user, 2026-09-13).
 *
 * Trucks carry the trade between countries, and the road has rules the map does not show: where a border may be
 * crossed and when, the permits and the regional insurance a vehicle must carry, the size the crossing allows —
 * and CABOTAGE: a foreign truck is often not allowed to carry a load inside another country at all.
 *
 * A rule is held per DIRECTION (a Kenyan truck entering Tanzania is not a Tanzanian truck entering Kenya), and
 * the absence of a rule is not permission — the same rule as the crowd-sourced road constraints.
 */
// 2026-11-22 — 'eu': the EU's count (the owner's BG-4, Regulation (EC) No 1072/2009 art. 8 as amended by Regulation (EU) 2020/1055):
// after a load into the country is unloaded, up to three loads inside it within seven days, then four days without — per vehicle.
// Only between two EU countries.
export const CABOTAGE_RULES = ['allowed', 'forbidden', 'eu'] as const;
export type CabotageRule = (typeof CABOTAGE_RULES)[number];

export class BorderCrossingPoint {
  @ApiProperty() name: string;
  /** Opening hours as the post states them ("06:00–22:00", "24 hours"). */
  @ApiPropertyOptional() hours?: string;
  @ApiPropertyOptional() note?: string;
}

export class BorderRule {
  /** The country the vehicle comes FROM (and is registered in, for cabotage). */
  @ApiProperty() from: string;
  /** The country it enters. */
  @ApiProperty() to: string;
  @ApiProperty({ type: [BorderCrossingPoint] }) crossings: BorderCrossingPoint[];
  /** Transit permits a vehicle needs to cross (named as the authority names them). */
  @ApiProperty({ type: [String] }) permits: string[];
  /** Regional insurance it must carry — e.g. the COMESA Yellow Card. */
  @ApiProperty({ type: [String] }) regionalInsurance: string[];
  @ApiPropertyOptional() maxWeightKg?: number;
  @ApiPropertyOptional() maxLengthM?: number;
  @ApiPropertyOptional() maxHeightM?: number;
  /** May a vehicle from `from` carry a load that starts and ends inside `to`? */
  @ApiProperty({ enum: CABOTAGE_RULES }) cabotage: CabotageRule;
  @ApiPropertyOptional() note?: string;
  @ApiProperty() setBy: string;
  @ApiProperty() setAt: string;
}

/** What a driver taking a cross-border load needs to know, before claiming it. */
export class BorderAdvice {
  @ApiProperty() from: string;
  @ApiProperty() to: string;
  /** False where nobody has recorded the crossing: the driver is told that, rather than told nothing. */
  @ApiProperty() recorded: boolean;
  @ApiProperty({ type: [BorderCrossingPoint] }) crossings: BorderCrossingPoint[];
  @ApiProperty({ type: [String] }) permits: string[];
  @ApiProperty({ type: [String] }) regionalInsurance: string[];
  @ApiPropertyOptional() maxWeightKg?: number;
  @ApiPropertyOptional() maxLengthM?: number;
  @ApiPropertyOptional() maxHeightM?: number;
  @ApiPropertyOptional() note?: string;
}

/**
 * BL1 adds NO_TRANSIT_AUTHORITY. It sits in this union because it is the same KIND of thing — something
 * the law forbids this carrier, asked again at every take point — but it is emphatically not cabotage:
 * cabotage is about whose plates may work inside a country, and this is about whether goods that have
 * not been cleared may move at all.
 */
export type BorderRefusalCode = 'CABOTAGE_NOT_PERMITTED' | 'OVER_BORDER_WEIGHT_LIMIT' | 'NO_TRANSIT_AUTHORITY';

export interface BorderRefusal {
  code: BorderRefusalCode;
  message: string;
  /** 2026-11-29 — the message as a phrase (message is exactly its English): a refusal tells the app it in its language. */
  said: Said;
}

/**
 * A border refusal from its phrase: `message` is the phrase's English. The phrase rides on the object but is not enumerable,
 * so a refusal still reads, compares and serialises as { code, message } wherever it is not asked for.
 */
export function borderRefusalOf(code: BorderRefusalCode, s: Said): BorderRefusal {
  const out = { code, message: sayEnglish(s) } as BorderRefusal;
  Object.defineProperty(out, 'said', { value: s, enumerable: false });
  return out;
}
