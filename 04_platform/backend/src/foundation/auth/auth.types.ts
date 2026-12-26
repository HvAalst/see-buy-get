// M6 auth contracts (T-006, APIG-011 subset). Widened in S2 to carry actor identity.

import { Tier } from '../data-firewall/data-firewall.types';

export type GrantType = 'client_credentials' | 'did';

/**
 * WHICH APP a token belongs to → routing + the default UI register. Orthogonal to `scopes`, which
 * gate individual routes. `anon` is the unauthenticated public (tracking, checkout).
 */
export type ActorRole =
  | 'consumer'
  | 'agent'
  | 'driver'
  | 'mdp'
  | 'genesis'
  | 'fleet_manager'
  /** Administers a COMPANY — a sister, or the group. `tenant` is the entityId; reach follows the
   *  company structure from there (see EntityService.mayAdminister). */
  | 'entity_admin'
  /** A person acting for a customer's BUSINESS (B1) — a shipper, importer, expeditor, clearing agent or yard. `did`
   *  is the business's own, `tenant` its entityId, `personDid` the member. Not an `entity_admin`: that role sets what
   *  a company of ours charges, and a customer's login must never reach a price. */
  | 'business'
  /** 2026-11-20 — A person acting for a PARTNER company (the payments plan, 3c): one of its own people, invited by our staff,
   *  reading what the partner owes its hands. `did` is the partner's own, `tenant` its entityId, `personDid` the member. */
  | 'partner'
  | 'operator'
  | 'anon';

export interface IssueTokenInput {
  /** Subject: a client id (client_credentials) or a DID (did-bound / actor). */
  sub: string;
  type: GrantType;
  ttlSeconds?: number;
  // --- actor claims (participant/actor tokens; omitted for plain machine client_credentials) ---
  role?: ActorRole;
  /** The verified subject DID (equals `sub` for actor tokens). */
  did?: string;
  /** What the caller MAY do — <resource>:<action>[:<reach>], derived from capabilities at mint. */
  scopes?: string[];
  /** Multi-tenancy boundary — a fleet driver/manager's owning managerDid, or an admin's entityId. */
  tenant?: string;
  /**
   * The HUMAN acting, when the token was minted against a named account.
   *
   * Not decoration and not a display string: it is what an audit trail records, and it is here rather
   * than in a request body because a self-asserted name is a name anybody can type. Absent on tokens
   * that are not a person — a machine credential, or the shared operator key, which is exactly why the
   * operator console has to ask somebody to type theirs.
   */
  actorName?: string;
  /** Round 38 — a member of staff's roles, as they were at sign-in (staff-roles.ts). */
  staffRoles?: string[];
  /** 2026-11-01 — the countries a member of staff works in, as they were at sign-in (staff-countries.ts); `*` is every country. */
  staffCountries?: string[];
  /** Assurance level; gates which scopes may be granted (@MinTier). */
  tier?: Tier;
  /**
   * THE PERSON BEHIND THIS TOKEN, when a person opened it.
   *
   * Every role in this network signs in through the same identity spine: a driver, a shopkeeper and a
   * fleet's office all prove a phone and a PIN against `PersonService`, and the role token is minted after
   * that. Until now the person was carried only as `revocationKey` — enough to sign them out, and useless
   * for anything else, because a revocation key is an opaque string that may also be an admin id or an
   * operator's name.
   *
   * Saying it plainly is what lets one account surface serve every app: the avatar, the PIN, the address
   * and the invites belong to the PERSON, not to the driver record or the shop record they happen to be
   * acting as. Absent on a machine credential and on the shared operator key — neither is anybody.
   */
  personDid?: string;
  /**
   * 2026-11-02 — HOW THE PERSON SIGNED IN, where it was not the usual way: 'passkey' when a fingerprint or face on their
   * phone opened it in the PIN's place (modules/pudo/passkeys.ts). Read by a door that must know WHO is at a phone that
   * is not theirs alone — a shop's counter — where whoever can unlock the phone could have been the one.
   */
  openedBy?: 'passkey';
  /**
   * 2026-12-26 — THE COMPUTER THIS SIGN-IN LIVES ON, where a phone connected it (modules/pudo/computer-link.service.ts): its id,
   * carried by every session opened from it, so disconnecting that one computer ends those and nothing else of theirs.
   */
  computer?: string;
  /** Revocation counter, copied from the actor's profile at mint; compared on introspect. */
  tokenVersion?: number;
  /**
   * A SECOND thing this token can be signed out by, when the DID alone is too coarse: every administrator of a
   * company shares the company's DID, so one of them changing a password must not sign out the others — their own
   * key (`entity-admin:<id>`) is what is bumped. A token a PERSON obtained with their PIN carries the person's DID
   * here, so a PIN change also ends the fleet or driver sessions that PIN opened.
   */
  revocationKey?: string;
  /** The key's counter at mint; the token is revoked once the key has moved past it. */
  revocationVersion?: number;
}

export interface AccessToken {
  access_token: string;
  token_type: 'Bearer';
  expires_in: number;
}

/**
 * What the guard attaches to `request.auth`. IMPORTANT: introspect() builds this by an explicit
 * whitelist projection (auth.service.ts) — any claim not copied here is silently dropped. Every actor
 * field below must be projected there or @Actor()/@Scopes() see nothing.
 */
export interface IntrospectionResult {
  active: boolean;
  sub?: string;
  type?: GrantType;
  exp?: number;
  reason?: string;
  // --- actor identity (present on actor tokens) ---
  role?: ActorRole;
  did?: string;
  scopes?: string[];
  tenant?: string;
  /** The named human behind this token, when there is one. See IssueTokenInput.actorName. */
  actorName?: string;
  /** Round 38 — a named member of staff's roles: the doors of theirs (staff-roles.ts). */
  staffRoles?: string[];
  /** 2026-11-01 — the countries they work in (staff-countries.ts). Absent on a token from before countries: every country. */
  staffCountries?: string[];
  tier?: Tier;
  /** The person who signed in, when a person did. See IssueTokenInput.personDid. */
  personDid?: string;
  /** 'passkey' when a fingerprint or face opened it. See IssueTokenInput.openedBy. */
  openedBy?: 'passkey';
  /** The computer it lives on, where a phone connected it. See IssueTokenInput.computer: pass it on to a session opened from this one. */
  computer?: string;
  /** The sign-out key the token answers to; for a staff session `operator:<id>`, which says WHICH member of staff. */
  revocationKey?: string;
}

export interface TokenClaims {
  sub: string;
  type: GrantType;
  iat: number;
  exp: number;
  /** Claim-schema version, so a future shape change is detectable. */
  ver?: 1;
  // --- actor claims ---
  role?: ActorRole;
  did?: string;
  scopes?: string[];
  tenant?: string;
  actorName?: string;
  staffRoles?: string[];
  staffCountries?: string[];
  tier?: Tier;
  /** The person who signed in. See IssueTokenInput.personDid. */
  personDid?: string;
  /** See IssueTokenInput.openedBy. */
  openedBy?: 'passkey';
  /** See IssueTokenInput.computer. */
  computer?: string;
  tokenVersion?: number;
  revocationKey?: string;
  revocationVersion?: number;
}
