import { Equals, IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * 2026-12-16 — A DECLARATION MISSING (E5): a shop, a hub or a driver let in where the country's law did not yet ask a criminal record,
 * and its tick list turned it on since. One row of vetting staff's queue (GET sbg/record-declarations/missing).
 */
export class MissingDeclarationRow {
  /**
   * A shop's or a hub's owner declares it; a driver's record is checked by vetting staff themselves. 2026-12-17 (round 4, P1) — `fleet`:
   * a fleet office whose drivers' checks are still missing past its country's limit after it was asked: staff chase the office, never
   * tick its drivers (E12).
   */
  kind!: 'shop' | 'hub' | 'driver' | 'fleet';
  /** The shop's DID, the hub's id, the driver's DID, the fleet office's DID. */
  id!: string;
  name!: string;
  country!: string;
  /** When its owner was asked for it in their app (a shop or a hub): absent until the next sweep asks. */
  askedAt?: string;
  /**
   * 2026-12-16 — since when it is missing: its owner asked (a shop or a hub), or (a courier) listed for staff. One missing more than
   * 30 days (2026-12-17: the country's own figure) is told to vetting staff. Absent until the next sweep. A fleet office's line: its
   * oldest ask among the drivers listed.
   */
  missingSince?: string;
  /** 2026-12-17 — a fleet office's line: how many of its drivers in this country are past the limit, unchecked. */
  drivers?: number;
  /** 2026-12-17 — a fleet office's line: the office's number, for staff to call it in one tap. */
  phone?: string;
}

/** What a shop's or a hub's owner reads in their app: whether their country asks a declaration they have not made. */
export class RecordDeclarationView {
  missing!: boolean;
  /** 2026-12-18 (L95 (5)) — asked again: the last declaration is older than the country re-checks. */
  again?: true;
  /** 2026-12-18 (L95 (7)) — no new work comes to it until it is made: the country turned off working meanwhile. */
  holds?: true;
}

/** The owner's declaration, ticked in their app: the same words as at sign-up. */
export class DeclareRecordDto {
  @IsBoolean() @Equals(true) declare!: boolean;
}

/** Vetting staff checked a driver's record themselves. */
export class RecordCheckedDto {
  @IsOptional() @IsString() @MaxLength(120) by?: string;
}
