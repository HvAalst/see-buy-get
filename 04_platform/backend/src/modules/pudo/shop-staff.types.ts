import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';
import { SHOP_STAFF_KEY_PREFIX } from '../../foundation/auth/at-the-counter';

// Who a staff sign-in is, and what it is told at the owner's doors, live beside the guard that refuses them.
export { isShopStaff, OWNER_ONLY } from '../../foundation/auth/at-the-counter';

/**
 * THE PEOPLE AT A SHOP'S COUNTER (the user, 2026-10-18: "who is at the counter" → staff sign in with their own phone + PIN).
 *
 * A shop is one account with one email and password, and it was passed round: whoever stood at the counter typed it, and
 * every act was recorded against the shop. Now the owner adds a person by phone number; they accept from their own
 * sign-in; on the shop's phone each signs in with their number and PIN; every counter act is kept under their name; and
 * the owner alone handles money, prices, hours and people. Removing somebody ends their sessions at once.
 *
 * A NUMBER ADDRESSES, IT ADMITS NOBODY: the owner gets the same answer whether or not the number has an account, and the
 * invitation waits for whoever proves the number with their own PIN.
 */
export const MAX_SHOP_STAFF = 10;

/**
 * 2026-12-08 — A HUB'S PEOPLE HAVE A ROLE (hub plan part 7; the owner, D6: "a" — owner, supervisor, clerk). The owner is the hub's
 * own sign-in and does everything. A SUPERVISOR works the "Needs attention" list, sets the cut-off times and adds and takes out the
 * clerks. A CLERK receives, sorts and loads. Somebody added before roles were is a clerk: a role absent is a clerk's. Only the
 * owner makes somebody a supervisor, or a clerk again.
 */
export const HUB_ROLES = ['supervisor', 'clerk'] as const;
export type HubRole = (typeof HUB_ROLES)[number];

/** The key a staff session is revoked by: one per membership, so taking somebody out of one shop ends only that. */
export const STAFF_KEY_PREFIX = SHOP_STAFF_KEY_PREFIX;

export interface ShopStaffMember {
  memberId: string;
  /** The place: a shop's DID, or — where `kind` says hub — a hub's. */
  shopDid: string;
  /** A hub's people (the ISO 28000 check: "a hub's own people by name"); absent, a shop's. */
  kind?: 'hub';
  /** Who the invitation is for until they accept: the number's hash, and the account that number was certainly for. */
  phoneHash: string;
  forPersonDid?: string;
  phoneEnds: string;
  /** What the shop calls them, and what every act of theirs is recorded under. */
  name: string;
  /** 2026-12-08 — at a hub: their role (hub plan part 7, D6). Absent: a clerk. */
  role?: HubRole;
  invitedBy: string;
  invitedAt: string;
  personDid?: string;
  joinedAt?: string;
  declinedAt?: string;
  removedAt?: string;
  removedBy?: string;
  /** 2026-12-15 — a hub's supervisor its owner let see what the hub earned and was paid, since when (E9). Absent: not let in. */
  seesEarnings?: { at: string };
}

export type ShopStaffState = 'invited' | 'working' | 'declined' | 'removed';

/** One of the shop's people, as its owner sees them. */
export class ShopStaffView {
  @ApiProperty() memberId: string;
  @ApiProperty() name: string;
  @ApiProperty({ description: 'The last three digits of the number they were added by.' }) phoneEnds: string;
  @ApiProperty({ enum: ['invited', 'working', 'declined', 'removed'] }) state: ShopStaffState;
  @ApiProperty() invitedAt: string;
  @ApiPropertyOptional() joinedAt?: string;
  @ApiPropertyOptional() removedAt?: string;
  /** 2026-12-08 — one of a hub's people: their role on its floor (hub plan part 7, D6). Absent on a shop's. */
  @ApiPropertyOptional({ enum: HUB_ROLES }) role?: HubRole;
  /** 2026-12-14 — the lessons they passed here whose pass counts now, titled in the reader's language ("Trained"). Working people only. */
  @ApiPropertyOptional({ type: () => [ShopStaffTrained] }) trained?: ShopStaffTrained[];
  /** 2026-12-15 — a hub's supervisor its owner let see what the hub earned and was paid (E9). Absent: not let in. */
  @ApiPropertyOptional() seesEarnings?: boolean;
}

/** 2026-12-15 — the hub's owner lets a supervisor see what the hub earned and was paid, or takes that back (E9). */
export class HubSeesEarningsDto {
  @ApiProperty() @IsBoolean() see!: boolean;
}

/** One lesson a person at a counter or on a floor passed. */
export class ShopStaffTrained {
  @ApiProperty() moduleId: string;
  @ApiProperty() title: string;
}

/** A shop a person was added to, as they see it from their own sign-in. */
export class ShopInvitationView {
  @ApiProperty() memberId: string;
  @ApiProperty() shopDid: string;
  @ApiProperty() shopName: string;
  @ApiProperty({ description: 'What the shop calls them.' }) name: string;
  @ApiProperty({ enum: ['invited', 'working'] }) state: 'invited' | 'working';
  @ApiProperty() invitedAt: string;
  /** A hub's floor rather than a shop's counter; `shopDid` and `shopName` are then the hub's. */
  @ApiPropertyOptional({ enum: ['hub'] }) kind?: 'hub';
}

/** A staff session: a sign-in that acts as the shop, under this person's name. */
export class ShopStaffSession {
  @ApiProperty() shopDid: string;
  @ApiProperty() shopName: string;
  @ApiProperty() name: string;
  @ApiProperty({ description: 'Their place at this counter: what the app keeps their acts made without a signal under.' }) memberId: string;
  /** 2026-12-08 — on a hub's floor: their role there, for the screens they are shown (hub plan part 7). The server asks it again at every door. */
  @ApiPropertyOptional({ enum: HUB_ROLES }) role?: HubRole;
  @ApiProperty() token: { access_token: string; expires_in?: number };
}

/**
 * 2026-12-09 — who is signed in on a hub's phone as it stands now (weakness A): the hub's own sign-in (its owner), or one of its
 * people in their role, by their place there. Never their name or number: the phone has those from when they signed in.
 */
export class HubMeView {
  @ApiProperty() hubDid: string;
  @ApiProperty({ enum: ['owner', ...HUB_ROLES] }) hand: 'owner' | HubRole;
  @ApiPropertyOptional({ description: 'Their place at the hub; absent for the hub’s own sign-in.' }) memberId?: string;
}

/** One act at the counter, and who did it. Kept for the shop's owner only — never on the parcel, which other shops read. */
export class CounterAct {
  @ApiProperty() at: string;
  @ApiProperty({ description: 'What was done: took a parcel in, handed one over, … — in the language the app asks in (x-sbg-lang), else English.' }) act: string;
  @ApiPropertyOptional({ description: 'The parcel, bag or load it was about.' }) ref?: string;
  @ApiProperty({ description: 'Who: the person’s name, or "the owner" for the shop’s own sign-in.' }) by: string;
  @ApiProperty() staff: boolean;
}

/** 2026-12-08 — a person's parcels received, sorted and loaded, in one hour of the day (hub plan part 7, D8). */
export class HubHourCounts {
  @ApiProperty({ description: 'The hour on the hub’s clock, 0 to 23.' }) hour: number;
  @ApiProperty() received: number;
  @ApiProperty() sorted: number;
  @ApiProperty() loaded: number;
}

/** 2026-12-08 — a person's parcels sorted into, and loaded from, one bay of the hub (a sort centre's counts). */
export class HubBayCounts {
  @ApiProperty({ description: 'The bay’s name, as the hub named it; empty where the next stop has no bay named.' }) bay: string;
  @ApiProperty() sorted: number;
  @ApiProperty() loaded: number;
}

/** 2026-12-08 — one person's counts on one day: parcels, never hours and never pay. */
export class HubPersonCounts {
  @ApiProperty({ description: 'What the hub calls them; empty for the hub’s own sign-in (`owner`).' }) name: string;
  @ApiPropertyOptional({ description: 'The hub’s own sign-in: its owner.' }) owner?: boolean;
  @ApiPropertyOptional({ description: 'The reader’s own counts.' }) you?: boolean;
  @ApiPropertyOptional({ enum: HUB_ROLES }) role?: HubRole;
  @ApiProperty() received: number;
  @ApiProperty() sorted: number;
  @ApiProperty() loaded: number;
  /** A standard hub and a sort centre: per hour, the hours with something done. */
  @ApiPropertyOptional({ type: [HubHourCounts] }) hours?: HubHourCounts[];
  /** A sort centre: per bay. */
  @ApiPropertyOptional({ type: [HubBayCounts] }) bays?: HubBayCounts[];
}

/**
 * 2026-12-08 — WHO DID HOW MUCH ON A HUB'S FLOOR, PER DAY (hub plan part 7; the owner, D8: "a. It is common practice that the
 * person who acts is linked to their actions"): the parcels each person received, sorted and loaded, read from the floor's own
 * record and kept as long as it is. For the hub's owner and its supervisors; a clerk reads their own. Never hours, never pay, never
 * shown to another hub, a store, a customer or SeeBuyGet staff. Waits on the lawyer (L81) before the first hub with many people.
 */
export class HubPeopleCountsView {
  @ApiProperty() mdpId: string;
  @ApiProperty({ enum: ['thin', 'standard', 'sort_centre'] }) level: 'thin' | 'standard' | 'sort_centre';
  @ApiProperty({ description: 'The day, YYYY-MM-DD, on the hub’s clock.' }) day: string;
  @ApiProperty({ description: 'The clock the day and hours are on: the hub’s country’s, or UTC where it keeps several.' }) clock: string;
  @ApiProperty({ enum: ['day', 'hour', 'bay'], description: 'How fine the counts are at this level: the day’s totals, per hour, or per hour and bay.' }) detail: 'day' | 'hour' | 'bay';
  @ApiProperty({ description: 'Only the reader’s own counts: a clerk reads theirs.' }) onlyYours: boolean;
  @ApiProperty({ type: [HubPersonCounts] }) people: HubPersonCounts[];
}
