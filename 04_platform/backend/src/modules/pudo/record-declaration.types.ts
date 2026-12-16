import { Equals, IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';

/**
 * 2026-12-16 — A DECLARATION MISSING (E5): a shop, a hub or a driver let in where the country's law did not yet ask a criminal record,
 * and its tick list turned it on since. One row of vetting staff's queue (GET sbg/record-declarations/missing).
 */
export class MissingDeclarationRow {
  /** A shop's or a hub's owner declares it; a driver's record is checked by vetting staff themselves. */
  kind!: 'shop' | 'hub' | 'driver';
  /** The shop's DID, the hub's id, the driver's DID. */
  id!: string;
  name!: string;
  country!: string;
  /** When its owner was asked for it in their app (a shop or a hub): absent until the next sweep asks. */
  askedAt?: string;
  /**
   * 2026-12-16 — since when it is missing: its owner asked (a shop or a hub), or (a courier) listed for staff. One missing more than
   * 30 days is told to vetting staff. Absent until the next sweep.
   */
  missingSince?: string;
}

/** What a shop's or a hub's owner reads in their app: whether their country asks a declaration they have not made. */
export class RecordDeclarationView {
  missing!: boolean;
}

/** The owner's declaration, ticked in their app: the same words as at sign-up. */
export class DeclareRecordDto {
  @IsBoolean() @Equals(true) declare!: boolean;
}

/** Vetting staff checked a driver's record themselves. */
export class RecordCheckedDto {
  @IsOptional() @IsString() @MaxLength(120) by?: string;
}
