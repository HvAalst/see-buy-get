import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/**
 * 2026-12-27 — WHERE PEOPLE STOP IN OUR APPS (the owner: "I also want to know where the user faces friction, where they usually drop out against
 * which devices and geographic locations"). Slice 3 of analytics.html: what the server refused. COUNTS AND NOTHING ELSE: per day, country, app and
 * act, how often it was asked for, how often refused and why; beside it the same two numbers per kind of device, per language, per version of the
 * app and per town. No name, number, account, address or internet address, nothing that ties two of them to one person, and no row of a single
 * visit, not even for a day: a request adds one to a number and is forgotten.
 */

/** The apps counted. The console is not one of them: what a member of staff gets wrong is theirs. */
export const USE_APPS = ['driver', 'agent', 'mdp', 'fleet', 'vendor', 'business', 'genesis', 'home', 'partner'] as const;
export type UseApp = (typeof USE_APPS)[number];

/** A kind of device, read off what every browser says of itself: never a make, a model or a number of it. */
export const USE_DEVICES = ['android', 'iphone', 'tablet', 'computer', 'other'] as const;
export type UseDevice = (typeof USE_DEVICES)[number];

/** The ways a count is cut, one at a time: never two together, which would make small groups of people. */
export const USE_CUTS = ['device', 'lang', 'version', 'town'] as const;
export type UseCut = (typeof USE_CUTS)[number];

/** How long a day's counts are kept, and the spans the console reads. */
export const USE_KEPT_DAYS = 90;
export const USE_SPANS = [7, 30, 90] as const;
/** Fewer than this is said as "fewer than ten", never as a number (figures.ts MIN_CELL). And a town is named from this many accounts of a kind. */
export const USE_LEAST = 10;

/** One part of a row: a kind of device, a language, a version or a town. */
export class UsePart {
  name!: string;
  /** A version's first day on this server, to put them in order and to say which is which. */
  @ApiPropertyOptional() from?: string;
  /** How often it was asked for. Absent under ten, and for reads, of which only the refusals are counted. */
  @ApiPropertyOptional() asked?: number;
  /** How often it was refused. Absent under ten. */
  @ApiPropertyOptional() refused?: number;
}

/** Why it was refused: the machine code every refusal carries (error-codes.ts). */
export class UseReason {
  code!: string;
  /** Absent under ten. */
  @ApiPropertyOptional() times?: number;
}

/** One act of one app in one country, over the days read: only those refused at least once. */
export class UseActRow {
  country!: string;
  @ApiProperty({ enum: USE_APPS }) app!: UseApp;
  /** The method and the route as written, with no record's number in it: `POST sbg/parcels/:id/pickup`. */
  act!: string;
  /** Absent under ten, and for reads. */
  @ApiPropertyOptional() asked?: number;
  @ApiPropertyOptional() refused?: number;
  /** Something looked up, not done: only its refusals are counted, so no share can be said. */
  @ApiPropertyOptional() read?: boolean;
  @ApiProperty({ type: [UseReason] }) reasons!: UseReason[];
  @ApiProperty({ type: [UsePart] }) device!: UsePart[];
  @ApiProperty({ type: [UsePart] }) lang!: UsePart[];
  @ApiProperty({ type: [UsePart] }) version!: UsePart[];
  @ApiProperty({ type: [UsePart] }) town!: UsePart[];
}

export class UseActsView {
  /** The first day counted, and how many days. */
  since!: string;
  days!: number;
  /** The number under which only "fewer than" is said. */
  least!: number;
  /** The countries of the reader where counting is switched on: with none, nothing is counted anywhere. */
  @ApiProperty({ type: [String] }) countingIn!: string[];
  @ApiProperty({ type: [UseActRow] }) items!: UseActRow[];
}
