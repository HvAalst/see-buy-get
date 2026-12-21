import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

/** At most this many of each kind: an exact search finds one; a name, a few. */
export const CONSOLE_SEARCH_PER_KIND = 5;
/** A name is searched from this many letters; a code or number from two. */
export const CONSOLE_SEARCH_MIN_NAME = 3;

/** The console screens a hit opens on. */
export const CONSOLE_SEARCH_SCREENS = ['support', 'papers', 'network', 'cases', 'businesses', 'companies'] as const;

/** One thing found: what it is called, a second line, and where it opens. */
export class ConsoleSearchHit {
  /** Its own id: what the reader's countries are told by (staff-country-sources.ts). */
  @ApiProperty() id!: string;
  @ApiProperty() label!: string;
  @ApiPropertyOptional() line?: string;
  /** The console screen it opens on. */
  @ApiProperty({ enum: CONSOLE_SEARCH_SCREENS }) screen!: (typeof CONSOLE_SEARCH_SCREENS)[number];
  /** What that screen is asked to open: a parcel's id, a load's or a bag's code, a shop's name, a hub's, a case's or a company's id. */
  @ApiProperty() open!: string;
  /** 2026-12-21 — a customer: parcels they sent, and parcels sent to them (in the reader's countries). */
  @ApiPropertyOptional() sent?: number;
  @ApiPropertyOptional() received?: number;
}

/** Everything found, by kind; each kind only for staff whose roles open its screen, each row only in the reader's countries. */
export class ConsoleSearchResult {
  @ApiProperty() q!: string;
  @ApiProperty({ type: [ConsoleSearchHit] }) parcels!: ConsoleSearchHit[];
  @ApiProperty({ type: [ConsoleSearchHit] }) loads!: ConsoleSearchHit[];
  @ApiProperty({ type: [ConsoleSearchHit] }) bags!: ConsoleSearchHit[];
  @ApiProperty({ type: [ConsoleSearchHit] }) vehicles!: ConsoleSearchHit[];
  @ApiProperty({ type: [ConsoleSearchHit] }) shops!: ConsoleSearchHit[];
  @ApiProperty({ type: [ConsoleSearchHit] }) hubs!: ConsoleSearchHit[];
  @ApiProperty({ type: [ConsoleSearchHit] }) cases!: ConsoleSearchHit[];
  @ApiProperty({ type: [ConsoleSearchHit] }) companies!: ConsoleSearchHit[];
  @ApiProperty({ type: [ConsoleSearchHit] }) drivers!: ConsoleSearchHit[];
  /** 2026-12-21 — somebody who sends or receives parcels, by their whole number: its ending, and their latest parcel to open. */
  @ApiProperty({ type: [ConsoleSearchHit] }) customers!: ConsoleSearchHit[];
  /** It was a person's number, and somebody signs in with it: the search is noted in "What staff opened". */
  @ApiProperty() byPhone!: boolean;
}
