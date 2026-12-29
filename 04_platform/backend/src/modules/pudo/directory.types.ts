import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, Matches, MaxLength } from 'class-validator';
import { LicenceShown } from './clearing-licence.types';
import { GatePin } from './depot.types';

/**
 * THE DIRECTORY (the user, 2026-10-30: "a directory much similar to that of fiata.org but in our own style"; choices in
 * memory decided-2026-10-30-directory). Logistics firms on SeeBuyGet, by country and by what they do: verified
 * forwarders, clearing agents, container depots and hauliers. Listed once verified, unless they take themselves off.
 * Each entry says what the firm says of itself beside what we have seen on SeeBuyGet, and the papers staff checked —
 * named with their dates, never scored. Alphabetical, never ranked. No membership badge of anybody's.
 */
export const DIRECTORY_KINDS = ['forwarder', 'clearing_agent', 'haulier', 'depot'] as const;
export type DirectoryKind = (typeof DIRECTORY_KINDS)[number];

export class DirectoryCheck {
  /** Which paper: a company paper's kind, or `fleet_papers` — for a page to name it in its reader's language. */
  @ApiProperty() paper: string;
  /** What staff checked, in words. */
  @ApiProperty() what: string;
  @ApiProperty() at: string;
}

/** How to reach a firm — only what it chose to show. Shown as buttons, never printed as a list of numbers to copy. */
export class DirectoryContact {
  @ApiPropertyOptional() phone?: string;
  @ApiPropertyOptional() email?: string;
  @ApiPropertyOptional() website?: string;
  @ApiPropertyOptional() address?: string;
  /** 2026-12-29 — its gate on the map, where it put a pin (contact-card.service.ts). */
  @ApiPropertyOptional({ type: GatePin }) location?: GatePin;
  @ApiPropertyOptional() hours?: string;
}

/** What we have seen of the firm's work on SeeBuyGet — counted, never judged. Absent counts are unmeasured, not zero. */
export class DirectorySeen {
  /** A clearing agent: the imports it was appointed on, and how many got on the road. */
  @ApiPropertyOptional() appointed?: number;
  @ApiPropertyOptional() cleared?: number;
  /** A haulier: the loads its drivers delivered on SeeBuyGet. */
  @ApiPropertyOptional() delivered?: number;
  /** A forwarder: the loads it posted that were delivered. */
  @ApiPropertyOptional() arranged?: number;
}

/** What a clearing agent says it clears, and where — its claim, not checked by us. */
export class DirectorySays {
  /** Its specialisms, by their ids (`vehicles`, `sea_container` …). */
  @ApiProperty({ type: [String] }) clears: string[];
  @ApiProperty({ type: [String] }) places: string[];
}

export class DirectoryEntry {
  /** Its public page: seebuyget.com/@handle. */
  @ApiProperty() handle: string;
  @ApiProperty() name: string;
  @ApiProperty({ enum: DIRECTORY_KINDS, isArray: true }) kinds: DirectoryKind[];
  @ApiProperty() country: string;
  /** On SeeBuyGet since. */
  @ApiProperty() since: string;
  /** Its own line about itself — its words, not checked by us. */
  @ApiPropertyOptional() words?: string;
  /** A clearing agent's own list of what it clears and where — its claim, not checked by us. */
  @ApiPropertyOptional({ type: DirectorySays }) says?: DirectorySays;
  /** 2026-12-11 — a clearing agent's licence in its own country, where that country asks one: what was checked, when, against which list. */
  @ApiPropertyOptional({ type: LicenceShown }) licence?: LicenceShown;
  /** 2026-12-12 (part 6's W1) — a clearing agent's company agreed to the code of conduct in force on this day; a fact, no badge. */
  @ApiPropertyOptional() conductAgreed?: string;
  @ApiProperty({ type: DirectorySeen }) seen: DirectorySeen;
  @ApiProperty({ type: [DirectoryCheck] }) checks: DirectoryCheck[];
  @ApiPropertyOptional({ type: DirectoryContact }) contact?: DirectoryContact;
}

export class DirectoryCountry {
  @ApiProperty() country: string;
  @ApiProperty() name: string;
  @ApiProperty() total: number;
  @ApiProperty() forwarder: number;
  @ApiProperty() clearing_agent: number;
  @ApiProperty() haulier: number;
  @ApiProperty() depot: number;
  /** Where to put its marker on the map: the middle of its firms' pins, else none. */
  @ApiPropertyOptional() at?: { lat: number; lng: number };
}

export class DirectoryIndex {
  @ApiProperty({ type: [DirectoryCountry] }) countries: DirectoryCountry[];
  @ApiProperty() basis: string;
}

export class DirectoryCountryView {
  @ApiProperty() country: string;
  @ApiProperty() name: string;
  @ApiProperty({ type: [DirectoryEntry] }) entries: DirectoryEntry[];
  @ApiProperty() basis: string;
}

/**
 * A FIRM TO CHOOSE, inside the apps (the user, 2026-10-30: "when a business appoints a clearing agent or looks for a
 * carrier, let it pick from the directory"): its entry as the public page shows it, with the id an appointment or an ask
 * names.
 */
export class DirectoryChoice extends DirectoryEntry {
  /** The company's id, or the fleet's. */
  @ApiProperty() id: string;
  /** A haulier this business asked for a contract: when. */
  @ApiPropertyOptional() askedAt?: string;
}

export class DirectoryChoiceView {
  @ApiProperty({ type: [DirectoryChoice] }) items: DirectoryChoice[];
  @ApiProperty() basis: string;
}

export class DirectoryChooseQueryDto {
  /** What the firm does, one or more: `clearing_agent`, or `forwarder,clearing_agent`. */
  @IsString() @Matches(/^[a-z_]+(,[a-z_]+)*$/, { message: 'What the firm does: forwarder, clearing_agent, depot or haulier' }) kind!: string;
}

/** A search across every country: a few words, and what the firm does. */
export class DirectorySearchQueryDto {
  /** Words that must each be found — in its name, its own line, what it says it clears and where, its country, its address. */
  @IsOptional() @IsString() @MaxLength(80) q?: string;
  /** What it does, one or more, with commas. */
  @IsOptional() @IsString() @Matches(/^[a-z_]+(,[a-z_]+)*$/, { message: 'What the firm does: forwarder, clearing_agent, depot or haulier' }) kind?: string;
}

export class DirectorySearchView {
  /** The firms found, alphabetical — at most a hundred; `total` says how many there were. */
  @ApiProperty({ type: [DirectoryEntry] }) entries: DirectoryEntry[];
  @ApiProperty() total: number;
  @ApiProperty() basis: string;
}

/** A business asked a haulier for a carriage contract: the haulier's bell says so. */
export class ContractAskView {
  @ApiProperty() fleetName: string;
  @ApiProperty() askedAt: string;
}

/** A firm's own place in the directory, as it sees it: whether it is listed, its line, and why it may not be. */
export class DirectoryListingView {
  @ApiProperty() listed: boolean;
  /** It may be listed: verified, and doing something the directory lists. */
  @ApiProperty() eligible: boolean;
  @ApiProperty({ enum: DIRECTORY_KINDS, isArray: true }) kinds: DirectoryKind[];
  @ApiPropertyOptional() words?: string;
  @ApiPropertyOptional({ type: DirectoryContact }) contact?: DirectoryContact;
  /** Why it is not shown, in words, where it is not. */
  @ApiPropertyOptional() why?: string;
  @ApiPropertyOptional() handle?: string;
  /** The country whose page it is on: /directory/<country>/. */
  @ApiPropertyOptional() country?: string;
  /** One of its own places is on SeeBuyGet with a pin — what puts its country on the directory's map. */
  @ApiProperty() onMap: boolean;
}

export class DirectoryListingDto {
  /** Shown, or taken off. Left out, it stays as it was — a firm saving only its line. */
  @IsOptional() @IsBoolean() listed?: boolean;
  /** Its own line: what it does and where, in its words. */
  @IsOptional() @IsString() @MaxLength(240) words?: string;
}

/** A fleet's own contact for the directory: only what it ticks to show (a company shows its own contact entry). */
export class FleetDirectoryDto extends DirectoryListingDto {
  @IsOptional() @IsString() @Matches(/^(\+?[\d\s()\-.]{6,24})?$/, { message: 'A phone number: digits, spaces and brackets — or nothing, to show none' }) phone?: string;
  @IsOptional() @IsString() @MaxLength(120) email?: string;
  @IsOptional() @IsString() @MaxLength(200) website?: string;
}
