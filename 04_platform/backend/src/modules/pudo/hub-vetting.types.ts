import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsOptional, IsString, MaxLength } from 'class-validator';
import { GeoPoint, HubPapers } from './pudo.types';
import { SiteStopShown } from './site-stop';

/** A hub's papers, each the id of a photograph the hub itself took and uploaded. */
export class HubPapersDto {
  /** A copy of the ID of the person who answers for the hub. */
  @IsString() idCopyRef!: string;
  /** The hub's trading licence. */
  @IsString() licenceRef!: string;
  /** The premises: the front, and where bags are kept. */
  @IsArray() @ArrayMinSize(1) @ArrayMaxSize(4) @IsString({ each: true }) photoRefs!: string[];
}

/** A member of staff's decision on a hub's papers. */
export class HubPapersDecisionDto {
  @IsBoolean() approve!: boolean;
  /** Required when refusing: the hub is shown it, and a refusal it cannot act on leaves it where a silent one would. */
  @IsOptional() @IsString() @MaxLength(500) reason?: string;
}

/** A hub whose papers wait for a member of staff: what it said about itself, and the papers to look at. */
export class HubPapersRow {
  mdpId: string;
  did: string;
  name: string;
  country: string;
  zones: string[];
  location: GeoPoint;
  /**
   * 2026-12-09 (w6-hub round 2) — who placed it: `address` where it stands where its typed address placed it (no map or no position at
   * sign-up), until it drops its own pin; approval waits for that pin (MdpService.decidePapers).
   */
  locatedBy: 'pin' | 'address';
  /** Where its typed address places it, beside its own pin. */
  addressPlace?: GeoPoint;
  /** How precisely that place was found: `street`, or the `town` only. */
  addressFoundTo?: 'street' | 'town';
  /** How far its own pin is from its address's place, in km to one decimal — only where that place was found to the street. */
  pinFromAddressKm?: number;
  address?: string;
  contactPhone?: string;
  createdAt: string;
  papers: HubPapers;
  /** 2026-12-09 — stopped by SeeBuyGet staff (the owner's S3; w-stop 2): when, why and which of us, as every staff view of it reads it. */
  stoppedByStaff?: SiteStopShown;
}
