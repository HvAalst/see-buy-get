import { Injectable, Logger, Optional } from '@nestjs/common';
import { checkAddress, formatAddress, type AddressParts } from '../../foundation/countries/address-format';
import { randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import { refused } from './notice-words/refuse';
import { said, type Said } from './notice-words/say';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { DidService } from '../../foundation/did/did.service';
import { AuthService } from '../../foundation/auth/auth.service';
import { RestingAccounts } from '../../foundation/auth/resting-accounts';
import { AccessToken } from '../../foundation/auth/auth.types';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { MailBounces } from '../../foundation/mail/mail-bounces.service';
import { hashEmail, hashPhone, isPlausiblePhone, normalizePhone } from '../../foundation/identity/phone';
import { PASSWORD_WORDS, PasswordTries, keptLocks, spendTime } from '../../foundation/auth/password-tries';
import { assertPassword } from '../../foundation/auth/password-rules';
import { isPlausibleEmail, normalizeEmail } from './email-code.service';
import { IdentityVault } from '../../foundation/data-firewall/identity-vault.service';
import { MediaService } from './media.service';
import { DEVICE_UNUSED_DAYS, DeviceBook, DeviceSeen, KnownDevice } from './person-devices';
import { DevicePasskey, UNLOCK_TTL_MS, UnlockGrant, UnlockTickets, deviceHashOf } from './passkeys';
import type { CarKeyFound, DeviceCarKey } from './car-keys';
import type { LinkedComputer } from './computer-link.types';
import { OldNumber, Person, PersonRole, PersonView, PhoneChange, ROLE_TO_ACTOR, RoleLink, hasNoPhone, noPhoneKey, toView } from './person.types';
import { codeSaid } from './notice-words/codes';

/** Wrong-PIN attempts before the PIN locks. From then on only a code sent to the phone opens it again. */
export const MAX_PIN_ATTEMPTS = 5;
/**
 * HOW MANY DIGITS A PIN HAS. Five (the user, 2026-10-11: "a five digit pin is safer and commonly used for banking
 * apps rather than 4"). It was four. Now that a PIN is only looked at on a device a code confirmed, its job is to
 * stop whoever is holding that device, and five gives them a tenth of the chance in their five tries. And four is
 * what a mobile-money PIN and a bank card's are: a PIN of another length cannot simply be the same one.
 * Every app reads the same number from `shared/account/pin.ts`.
 */
export const PIN_LENGTH = 5;
const PIN_RE = new RegExp(`^\\d{${PIN_LENGTH}}$`);

/**
 * THE PINS SOMEBODY WHO KNOWS YOU TRIES FIRST.
 *
 * Five wrong guesses lock a PIN, so a PIN has to survive five — and somebody who knows you knows to start with
 * mostly one digit (11111, 12121, 11222), a straight run up or down (12345, 98765, 78901), every second number
 * (13579, 24680), the same three over again (12312) or the keypad's middle column (02580). Refused at the moment
 * a PIN is chosen. Written for any length, so that the number of digits is one line and not a rewrite.
 */
const KEYPAD_COLUMN = ['2580', '0852'];
export function isGuessablePin(pin: string): boolean {
  if (!PIN_RE.test(pin)) return false;
  const d = pin.split('').map(Number);
  // Fewer than three different digits.
  if (new Set(d).size < 3) return true;
  // A run: each digit the same step on from the one before, round the dial.
  const runs = (step: number) => d.every((x, i) => i === 0 || x === (d[i - 1] + step + 10) % 10);
  if (runs(1) || runs(-1) || runs(2) || runs(-2)) return true;
  // The same three digits over again.
  if (d.every((x, i) => i < 3 || x === d[i - 3])) return true;
  // The keypad's middle column, read down or up, with a digit before or after it.
  return KEYPAD_COLUMN.some((column) => pin.startsWith(column) || pin.endsWith(column));
}

/** How long a number change can be undone. */
export const NUMBER_UNDO_MS = 24 * 60 * 60 * 1000;
/**
 * How long the old number stays the account's after a move, counted from the move: what is sent to it still arrives,
 * and nobody else can open an account on it. The user, 2026-10-08: seven days, in which the holder is reminded to block
 * it themselves; then it is let go.
 */
export const OLD_NUMBER_KEPT_MS = 7 * 24 * 60 * 60 * 1000;
const KEPT_DAYS = OLD_NUMBER_KEPT_MS / (24 * 60 * 60 * 1000);
const keptForAnother = (): Said => said('refuse.person.keptForAnother', { days: KEPT_DAYS });

/** "a…@example.com" — enough for its owner to recognise, not enough for anybody else to use. */
function maskEmail(email: string): string {
  const at = email.indexOf('@');
  return at > 0 ? `${email[0]}…${email.slice(at)}` : '…';
}

/** What a DID made for an account with no phone number names as its controller: no number, and no address either. */
const NOBODYS_NUMBER = 'no-number';

/** Locked — by the five wrong guesses, or by the old fifteen-minute window while it still runs. */
function pinLocked(person: Person, now: number = Date.now()): boolean {
  return Boolean(person.pinLockedAt) || Boolean(person.pinLockedUntil && person.pinLockedUntil > now);
}

/**
 * PersonService — the identity spine (S20). "One person, one account, many roles."
 *
 * A Person is keyed by their verified phone (as a peppered hash — never the cleartext number) and
 * carries a set of RoleLinks. The existing role logins (PUDO account, fleet code, vendor secret) keep
 * working unchanged and simply ATTACH a role to the person by phone; the consumer role is minted here
 * by phone+OTP, then reopened by a 4-digit PIN. Acting as any held role mints an actor token through
 * the exact S2/S3 machinery (`AuthService.mintActorToken`) — there is no new authorization model, only
 * a person who is allowed to mint tokens for the roles they hold.
 */
@Injectable()
export class PersonService {
  private readonly logger = new Logger(PersonService.name);
  // Durable: a person IS an account (the PIN is a real credential; the roles are real access). Losing
  // these on a restart would sign every consumer out permanently and orphan their role links.
  private readonly persons = new PersistentMap<string, Person>('sbg-persons'); // keyed by phoneHash
  /** The devices each person's PIN works on: the ones a code to their phone was typed on. Durable. */
  private readonly devices = new DeviceBook(new PersistentMap<string, KnownDevice>('person-devices'));
  /** 2026-12-23 — wrong passwords at an email address, counted and locked as at every other email door (password-tries.ts). */
  private readonly tries = new PasswordTries(PASSWORD_WORDS, keptLocks('persons'));
  /** 2026-11-02 — what a fingerprint or face unlocked: one use, two minutes, redeemed where the PIN is checked (passkeys.ts). */
  private readonly unlocks = new UnlockTickets();
  // Derived index personDid → phoneHash, so an authenticated request (token.did = personDid) resolves
  // in O(1). Rebuilt from the durable map at construction and kept in step on every save().
  private readonly byDid = new Map<string, string>();
  // And emailHash → personDid: one inbox, one account, found without the address.
  private readonly byEmail = new Map<string, string>();
  /** Whoever has to hear that somebody's recovery email is no longer the one it was. Registered, not injected. */
  private readonly whenEmailChanged: Array<(personDid: string) => void> = [];
  /** Whoever keeps something addressed to a phone number, and has to hear that an account is moving off one. */
  private readonly whenNumberLeft: Array<(personDid: string, fromHash: string) => void> = [];
  /**
   * EVERY DID AT REST: a muted person's own, and each shop, driver, fleet and store they own. Derived from the durable
   * map at construction and kept in step on every save(), so "is this resting?" — asked by every notification, email
   * and finder — is one lookup, never a walk over every person.
   */
  private readonly resting = new Set<string>();
  private readonly restingOf = new Map<string, string[]>();

  constructor(
    private readonly dids: DidService,
    private readonly auth: AuthService,
    private readonly vault: IdentityVault,
    private readonly media: MediaService,
    // Optional so a hand-built module keeps compiling; without it a locked PIN is still locked, just not announced.
    @Optional() private readonly events?: EventBus,
    // Optional for the same reason; without it nobody is told their email came back, and nothing else changes.
    @Optional() private readonly bounces?: MailBounces,
    // Optional for the same reason; without it a mute is kept and shown, and nobody else hears of it.
    @Optional() private readonly rest?: RestingAccounts,
  ) {
    for (const p of this.persons.values()) {
      this.byDid.set(p.personDid, p.phoneHash);
      if (p.emailHash) this.byEmail.set(p.emailHash, p.personDid);
      this.indexRest(p);
    }
    this.rest?.answerForDid((did) => this.resting.has(did));
    this.rest?.answerForAddress((address) => Boolean(this.findByEmail(address)?.mutedAt));
    this.auth.onPersonToken((personDid) => this.noteSignIn(personDid));
  }

  // --- lookups ---

  findByPhone(phone: string): Person | undefined {
    const key = hashPhone(phone);
    return key ? this.persons.get(key) : undefined;
  }

  findByHash(phoneHash: string): Person | undefined {
    return phoneHash ? this.persons.get(phoneHash) : undefined;
  }

  findByDid(personDid: string): Person | undefined {
    const key = this.byDid.get(personDid);
    return key ? this.persons.get(key) : undefined;
  }

  /** For an authenticated request: resolve the person the token acts as, or 404. */
  /** The person a driver's or a shop's registration belongs to — whoever signs in as it. Nobody, for a record no person was ever linked to. */
  findByEntity(entityDid: string): Person | undefined {
    for (const person of this.persons.values()) if (person.roles.some((r) => r.entityDid === entityDid && r.role !== 'consumer')) return person;
    return undefined;
  }

  requireByDid(personDid: string): Person {
    const person = this.findByDid(personDid);
    if (!person) throw refused('NOT_FOUND', said('refuse.person.notFound'));
    return person;
  }

  // --- creation + role linking ---

  /**
   * Find-or-create the person for a phone. Generates a pseudonymous personDid whose controller carries
   * the phoneHash, never the number — the SBG core keeps only the hash (a future central account service
   * owns the cleartext). Idempotent: the same number always resolves to the same person, which is exactly
   * what makes retroactive role/parcel linking work.
   */
  ensurePerson(phone: string): Person {
    if (!isPlausiblePhone(phone)) throw refused('PHONE_INVALID', said('refuse.person.phoneInvalid'));
    const phoneHash = hashPhone(phone);
    const existing = this.persons.get(phoneHash);
    if (existing) return existing;
    // A number an account moved off in the last week is still that account's: to move back to in the first day, and
    // for what is sent to it in all seven.
    if (this.keptFor(phoneHash)) throw refused('INVALID_STATE', keptForAnother(), { field: 'phone' });

    const personDid = this.dids.generate(`person:${phoneHash}`, { role: 'person' }).id;
    const person: Person = { personDid, phoneHash, roles: [], createdAt: new Date().toISOString() };
    this.save(person);
    return person;
  }

  /**
   * Attach a role to the person for `phone` (creating the person if new). The single entry point every
   * existing login path funnels through — a PUDO signup, a fleet-code login, a vendor registration —
   * so one human across many roles is always one person. Idempotent per (role, entityDid): re-linking
   * updates status/tenant rather than duplicating. For the consumer role the entity IS the person.
   */
  attachRole(phone: string, role: PersonRole, entityDid: string, tenant?: string, status: RoleLink['status'] = 'active'): Person {
    // Guard BEFORE creating the person: a non-consumer role must name a real entity, or we would leave an
    // orphan person carrying a link to nothing (which would only fail later, at switch time).
    if (role !== 'consumer' && !entityDid) throw refused('FIELD_REQUIRED', said('refuse.person.roleEntityRequired'));
    return this.link(this.ensurePerson(phone), role, entityDid, tenant, status);
  }

  /**
   * 2026-12-23 — A ROLE GIVEN TO SOMEBODY WHO IS SIGNED IN, by who they are and not by a number: a fleet signed up with an email
   * address has an office's number to call, which is nobody's sign-in and must open nothing.
   */
  attachRoleTo(personDid: string, role: PersonRole, entityDid: string, tenant?: string): Person {
    if (role !== 'consumer' && !entityDid) throw refused('FIELD_REQUIRED', said('refuse.person.roleEntityRequired'));
    return this.link(this.requireByDid(personDid), role, entityDid, tenant, 'active');
  }

  private link(person: Person, role: PersonRole, entityDid: string, tenant: string | undefined, status: RoleLink['status']): Person {
    const linkedDid = role === 'consumer' ? person.personDid : entityDid;
    const existing = person.roles.find((r) => r.role === role && r.entityDid === linkedDid);
    if (existing) {
      existing.status = status;
      if (tenant !== undefined) existing.tenant = tenant;
    } else {
      person.roles.push({ role, entityDid: linkedDid, tenant, status, linkedAt: new Date().toISOString() });
    }
    this.save(person);
    return person;
  }

  /**
   * 2026-12-25 — A ROLE TAKEN OFF EVERYBODY WHO HOLDS IT, because what it points at is gone (a fleet's sign-up removed for papers
   * that never came, FleetPapersDueService). The person stays, with every other role: only this link goes. How many held it.
   */
  dropRole(role: PersonRole, entityDid: string): number {
    if (role === 'consumer' || !entityDid) return 0;
    let dropped = 0;
    for (const person of [...this.persons.values()]) {
      const kept = person.roles.filter((r) => !(r.role === role && r.entityDid === entityDid));
      if (kept.length === person.roles.length) continue;
      person.roles = kept;
      this.save(person);
      dropped += 1;
    }
    return dropped;
  }

  /** 2026-11-09 — a role given to the person behind a number already known by its hash (a hub's counter, from its owner's sign-in). */
  attachRoleByPhoneHash(phoneHash: string, role: PersonRole, entityDid: string): void {
    const person = this.persons.get(phoneHash);
    if (!person || person.roles.some((r) => r.role === role && r.entityDid === entityDid)) return;
    person.roles.push({ role, entityDid, status: 'active', linkedAt: new Date().toISOString() });
    this.save(person);
  }

  // --- self-managed profile (S29): a display name + an avatar ---

  /**
   * Set the person's own profile. A display NAME is PII, so it goes to the Identity Vault (never the
   * operational core) — created lazily the first time, updated in place after, so the opaque handle is
   * stable. An AVATAR is an image the person already uploaded to MediaService: we verify they own it,
   * link it to the person (starting its account-doc retention clock indirectly — kept while linked), and
   * purge the previous avatar's bytes so a person keeps exactly one. Both fields are optional and
   * independent (a caller may set just the name, just the avatar, or both).
   */
  setProfile(personDid: string, input: { displayName?: string; avatarMediaId?: string; address?: string; addressParts?: AddressParts }, actingAs?: string): Person {
    const person = this.requireByDid(personDid);

    /*
     * THE VAULT FIELDS, WRITTEN ONCE AND MERGED — and the merge is not tidiness, it is the bug.
     *
     * `IdentityVault.update` REPLACES the record: it re-encrypts whatever object it is handed, with no
     * notion of a partial write. While the person's record held one field that was invisible; the moment it
     * holds two, writing a name and an address in the same breath means the second call silently erases
     * what the first just stored. Caught by the end-to-end test setting both and reading back neither.
     *
     * So: read the current record, apply only what was asked for, write the whole thing back.
     *
     * WHERE THEY LIVE goes here beside the name for the same reason the name does. A home address is the
     * most sensitive field a courier hands this product — it is what turns "a driver who was near the
     * warehouse" into a person somebody can be sent to — so the operational core keeps an opaque ref and
     * never the street, and every read is an audited consent receipt.
     *
     * The address is CLEARABLE: an empty string removes it. Somebody who typed their address and thought
     * better of it must be able to take it back, and a field that can only ever be set is one nobody
     * should fill in. A display name is not clearable, because it is what other people see you as.
     */
    // THE ADDRESS IN ITS COUNTRY'S PARTS (2026-10-30): checked by the field before anything is written, and kept with the
    // one line every paper prints — that line is what invoices, notes and receipts read, so none of them changes.
    const parts = input.addressParts ? checkAddress(input.addressParts) : undefined;
    if (parts) input = { ...input, address: formatAddress(parts) };
    if (input.displayName !== undefined || input.address !== undefined) {
      const name = input.displayName?.trim();
      if (input.displayName !== undefined) {
        if (!name) throw refused('FIELD_REQUIRED', said('refuse.person.nameEmpty'));
        if (name.length > 80) throw refused('INVALID_INPUT', said('refuse.person.nameTooLong'));
      }
      const address = input.address?.trim();
      // One line typed: 240 at most. One made from a country's parts may be longer, each part being held to 120 already.
      if (address !== undefined && address.length > (parts ? 1200 : 240)) throw refused('INVALID_INPUT', said('refuse.person.addressTooLong'));

      // The vault store is in-memory while person.vaultRef is persisted, so after a restart a stale ref
      // must re-seed rather than throw NotFoundException out of update() — see profile() for the read side.
      const live = Boolean(person.vaultRef && this.vault.exists(person.vaultRef));
      const held = live ? this.vault.reveal(person.vaultRef as string, { purpose: 'self-profile-update', requesterDid: person.personDid }) : undefined;
      const next = {
        ...(held ?? {}),
        fullName: name ?? held?.fullName ?? '',
        ...(input.address !== undefined ? { address: address || undefined, addressParts: parts && address ? parts : undefined } : {}),
      };
      if (live) this.vault.update(person.vaultRef as string, next);
      else person.vaultRef = this.vault.store(next, { region: 'local' }).vaultRef;
    }

    if (input.avatarMediaId !== undefined) {
      const next = input.avatarMediaId.trim() || undefined;
      if (next) {
        // The person must actually OWN this media — media.link() is best-effort and does NOT check, so
        // without this a caller could pin any known media id onto their own profile.
        const ref = this.media.get(next);
        // 2026-11-12 — OR UPLOADED BY THE ACCOUNT THEY ACT AS NOW (the owner: "in the driver app I can't upload a profile
        // picture"): an app uploads under the driver's or the shop's own id, never the person's — the token ties the two.
        if (!ref || (ref.ownerDid !== personDid && (!actingAs || ref.ownerDid !== actingAs))) throw refused('FORBIDDEN', said('refuse.person.imageNotYours'));
        // It must be an image uploaded AS an avatar. Re-kinding an evidence photo (a PoD/dispute the person
        // owns) to {type:'person'}/'account-doc' would strip it out of its retention bin AND detach it from
        // its parcel, so a later holdParcelForDispute()/anchorParcelTerminal() no longer protects it — and a
        // subsequent avatar replace would purgeByOwner() it, hard-deleting locked evidence mid-case. Refuse.
        if (ref.kind !== 'avatar') throw refused('INVALID_INPUT', said('refuse.person.imageNotAvatar'));
        this.media.link(next, { type: 'person', id: personDid }, 'avatar');
        // The person's, from now: replaced later from any of their apps, its bytes are purged as theirs.
        if (ref.ownerDid !== personDid) this.media.adoptAvatar(next, personDid);
      }
      if (person.avatarMediaId && person.avatarMediaId !== next) {
        this.media.purgeByOwner(person.avatarMediaId, personDid); // one avatar per person — drop the old bytes
      }
      person.avatarMediaId = next;
    }

    this.save(person);
    return person;
  }

  /**
   * The person's self-view profile fields. `displayName` is a genuine PII reveal (audited consent
   * receipt) — call it only for the person acting as themselves, never for a counterparty projection.
   * Reveal is guarded by vault.exists(): the vault kept its records in memory until it was made durable,
   * so a person enrolled before that holds a ref to nothing, and it must degrade to "no name" rather than
   * throw and 404 the whole authenticated surface (this method is on the hot path of me/enroll/login/setProfile).
   */
  profile(person: Person): { displayName?: string; avatarMediaId?: string; address?: string; addressParts?: AddressParts } {
    const held = person.vaultRef && this.vault.exists(person.vaultRef)
      ? this.vault.reveal(person.vaultRef, { purpose: 'self-profile', requesterDid: person.personDid })
      : undefined;
    // One reveal for both fields rather than two: each call writes a consent receipt, and a log that says
    // this person's record was opened twice to draw one screen makes the audit trail harder to read, not safer.
    const parts = held?.address && held.addressParts && typeof held.addressParts === 'object' ? (held.addressParts as AddressParts) : undefined;
    return { displayName: held?.fullName || undefined, avatarMediaId: person.avatarMediaId, ...(held?.address ? { address: held.address } : {}), ...(parts ? { addressParts: parts } : {}) };
  }

  /** The full self-view: the PII-free projection plus the revealed profile. For the acting person ONLY. */
  view(person: Person, now: number = Date.now()): PersonView {
    return {
      ...toView(person),
      ...this.oldNumberView(person, now),
      ...this.profile(person),
      ...(person.pinChangedAt ? { pinChangedAt: person.pinChangedAt } : {}),
      // Only a bounce for good: a full mailbox clears by itself, and is not a thing to alarm somebody about.
      ...(person.emailVerifiedAt && this.bounces?.stoppedKey(person.emailHash) === 'hard' ? { emailBounced: true } : {}),
    };
  }

  // --- consumer auth (phone + OTP → PIN) ---

  /**
   * Enroll (or return) the consumer for an OTP-verified phone. Requires the phone to have been verified
   * through the OtpService already (the controller runs the OTP step first, exactly as signup does), so
   * this never trusts an unverified number. Optionally sets the PIN in the same step (the phone-first
   * happy path). Returns a consumer actor token.
   */
  enroll(phone: string, otpVerified: boolean, pin?: string, deviceKey?: string): { person: Person; isNew: boolean; token: AccessToken; device: string } {
    if (!otpVerified) throw refused('PHONE_NOT_VERIFIED', said('refuse.person.phoneNotVerified'));
    const before = this.findByPhone(phone);
    const isNew = !before;
    const hadPin = Boolean(before?.pinHash);
    // Is this a device the PIN already worked on? Asked BEFORE anything is forgotten below.
    const known = this.devices.knows(before?.personDid, deviceKey);
    const person = this.attachRole(phone, 'consumer', ''); // entityDid resolved to personDid inside
    // 2026-11-04 — THE PIN THEY ALREADY HAVE, typed again: a sign-in on this device, not a replacement. Somebody signing up for
    // a second app (a carried sign-up, or a code) types the PIN they use; it must not put every other phone of theirs out.
    const same = pin !== undefined && hadPin && before !== undefined && this.verifyPin(pin, before);
    const replaced = pin !== undefined && hadPin && !same;
    if (same) {
      // A lock from wrong tries is lifted by the code, as a new PIN lifts it; nothing else about the PIN changes — its
      // fingerprint unlocks and car keys stay, and every phone it works on still does.
      const held = this.requireByDid(person.personDid);
      held.pinAttempts = 0;
      held.pinLockedAt = undefined;
      held.pinLockedUntil = undefined;
      this.save(held);
    }
    if (pin !== undefined && !same) {
      this.setPin(person.personDid, pin);
      // A PIN replaced by a code — forgotten, or locked by wrong tries — is a PIN somebody may have been guessing
      // at, or a phone that changed hands. Every device it worked on has to be confirmed again; this one is, below.
      if (hadPin) this.devices.forgetAll(person.personDid);
    }
    // THE CODE WAS TYPED ON THIS DEVICE: it is the moment the device becomes one this person's PIN works on. A
    // device that already was keeps the key it has — a new key for every code would fill a person's ten with one phone.
    const device = known && !replaced ? (deviceKey as string) : this.devices.add(person.personDid);
    if (known && !replaced) this.devices.used(person.personDid, device);
    // THE HOLDER IS TOLD, on the channel whoever has the phone cannot read: a PIN replaced, or their PIN now working
    // somewhere it never had. Not at a first sign-up, and not for somebody who has no PIN to protect.
    if (replaced) this.tellSignIn(GlosEvent.Pudo.PersonPinReplaced, person, { newDevice: !known });
    else if (hadPin && !known) this.tellSignIn(GlosEvent.Pudo.PersonDeviceConfirmed, person, {});
    return { person: this.requireByDid(person.personDid), isNew, token: this.mintConsumerToken(person), device };
  }

  /* ------------------------------------------- 2026-12-23: signing up and in with an email address -- */

  /**
   * HOW THE HOLDER OF THIS ADDRESS SIGNS IN: with it and a password, or with a phone number and a PIN. Nothing where nobody
   * holds it. Told only to somebody who has just typed a code sent to that very inbox (identity/email/verify).
   */
  signsInWith(email: string): 'password' | 'phone' | undefined {
    const person = this.findByEmail(email);
    return person ? (person.passwordHash ? 'password' : 'phone') : undefined;
  }

  /**
   * SIGN UP WITH AN EMAIL ADDRESS AND A PASSWORD — or come back with them. The caller has proved the inbox by a code. A new
   * address is a new account, with no phone number until its holder adds one. An account that has the address already is
   * signed in to with ITS password (a wrong one counts, as at the door) and is never given another here; one that signs in
   * with a phone number is told so, for nobody but the person reading its inbox gets this far.
   */
  enrollWithEmail(email: string, password: string, deviceKey?: string): { person: Person; isNew: boolean; token: AccessToken; device: string } {
    const address = normalizeEmail(email);
    const holder = this.findByEmail(address);
    if (holder) {
      this.checkPassword(address, holder, password);
      const device = this.devices.knows(holder.personDid, deviceKey) ? (deviceKey as string) : this.devices.add(holder.personDid);
      this.devices.used(holder.personDid, device);
      return { person: holder, isNew: false, token: this.mintConsumerToken(holder), device };
    }
    this.assertEmailFree(address);
    assertPassword(password, [address]);
    const personDid = this.dids.generate(`person:${NOBODYS_NUMBER}`, { role: 'person' }).id;
    const person: Person = { personDid, phoneHash: noPhoneKey(personDid), roles: [], createdAt: new Date().toISOString() };
    this.link(person, 'consumer', '', undefined, 'active');
    this.setEmail(personDid, address);
    this.keepPassword(person, password);
    this.tries.forget(address);
    return { person, isNew: true, token: this.mintConsumerToken(person), device: this.devices.add(personDid) };
  }

  /**
   * EMAIL ADDRESS AND PASSWORD, ON A PHONE OR BROWSER THIS PERSON CONFIRMED BY A CODE. The device first, as for a PIN: anywhere
   * else the password is not looked at, whoever types it and whether or not anybody holds the address, so nobody guesses at it
   * from afar, nobody locks somebody else out, and nothing here says who has an account.
   */
  loginWithPassword(email: string, password: string | undefined, device?: string): { person: Person; token: AccessToken } {
    const address = normalizeEmail(email);
    const person = this.findByEmail(address);
    if (!this.devices.knows(person?.personDid, device)) throw refused('DEVICE_NOT_KNOWN', said('refuse.person.deviceNotKnownEmail'));
    this.checkPassword(address, person, password);
    const known = person as Person;
    this.devices.used(known.personDid, device);
    return { person: known, token: this.mintConsumerToken(known, undefined, this.computerHere(known.personDid, device)) };
  }

  /** ONE DOOR, TWO WAYS THROUGH IT: the email address and its password where an address was given, else the phone number and its PIN. */
  signIn(dto: { phone?: string; pin?: string; unlock?: string; email?: string; password?: string; device?: string }): { person: Person; token: AccessToken; unlocked?: UnlockGrant } {
    if (dto.email?.trim()) return this.loginWithPassword(dto.email, dto.password, dto.device);
    return this.loginWithPin(dto.phone ?? '', dto.pin, dto.device, dto.unlock);
  }

  /** THIS DEVICE, CONFIRMED BY THE CODE TO THE INBOX — and the password asked in the same breath, so the inbox alone opens nothing. */
  trustDeviceByEmail(email: string, password: string): string {
    const address = normalizeEmail(email);
    const person = this.findByEmail(address);
    this.checkPassword(address, person, password);
    const known = person as Person;
    const device = this.devices.add(known.personDid);
    this.tellSignIn(GlosEvent.Pudo.PersonDeviceConfirmed, known, { by: 'email' });
    return device;
  }

  /**
   * THE PASSWORD FORGOTTEN. The caller has proved the inbox. Where the account is the address and nothing else, the inbox is the
   * way back in: a new password, every phone and browser forgotten but this one, everybody signed out. An account that has a
   * phone number has a second way in, and that one is asked for: on a device it never used, the inbox alone does not replace its
   * password — signing in with the number and the PIN does, under Settings.
   */
  resetPassword(email: string, password: string, deviceKey?: string): { person: Person; device: string } {
    const address = normalizeEmail(email);
    assertPassword(password, [address]);
    const person = this.findByEmail(address);
    const known = this.devices.knows(person?.personDid, deviceKey);
    if (!person || !person.passwordHash || (!hasNoPhone(person) && !known)) throw refused('INVALID_STATE', said('refuse.person.passwordInSettings'), { field: 'email' });
    this.keepPassword(person, password);
    this.tries.forget(address);
    this.devices.forgetAll(person.personDid, known ? deviceKey : undefined);
    this.auth.revokeAll(person.personDid);
    return { person, device: known ? (deviceKey as string) : this.devices.add(person.personDid) };
  }

  /**
   * CHOOSE A PASSWORD, OR ANOTHER ONE, SIGNED IN — the PIN again, or the password it replaces where there is no PIN. The first one
   * opens a second door and ends nobody's sign-in; replacing one signs everybody out, for that is why it is done.
   */
  setPasswordForPerson(personDid: string, secret: string, password: string): { person: Person; replaced: boolean } {
    this.confirmPin(personDid, secret);
    const person = this.requireByDid(personDid);
    const address = this.emailOf(person);
    if (!address) throw refused('FIELD_REQUIRED', said('refuse.identity.addEmailFirst'), { field: 'email' });
    assertPassword(password, [address, this.profile(person).displayName]);
    const replaced = Boolean(person.passwordHash);
    if (replaced && this.matches(password, person.passwordHash, person.passwordSalt)) throw refused('PASSWORD_GUESSABLE', said('refuse.account.passwordDifferent'), { field: 'newPassword' });
    this.keepPassword(person, password);
    this.tries.forget(address);
    if (replaced) this.auth.revokeAll(personDid);
    return { person, replaced };
  }

  private keepPassword(person: Person, password: string): void {
    person.passwordSalt = randomBytes(16).toString('hex');
    person.passwordHash = this.hashPin(password, person.passwordSalt);
    person.passwordChangedAt = new Date().toISOString();
    this.save(person);
  }

  /**
   * THE CHECK EVERY PASSWORD OF A PERSON'S GOES THROUGH, counted against the address it is typed at. Nobody at that address, or
   * somebody with no password, takes as long and is answered the same. `signedIn`: a wrong one is a 403 there, never the 401 an
   * app reads as "your sign-in ended".
   */
  private checkPassword(address: string, person: Person | undefined, password: string | undefined, signedIn = false): void {
    this.tries.check(address);
    if (!person?.passwordHash) spendTime(password);
    if (person?.passwordHash && this.matches(password ?? '', person.passwordHash, person.passwordSalt)) {
      this.tries.forget(address);
      return;
    }
    const { error, locked } = this.tries.wrong(address);
    if (locked && person) this.tellSignIn(GlosEvent.Pudo.PersonPasswordLocked, person, { until: new Date(locked.until).toISOString() });
    if (signedIn && !locked) throw refused('PASSWORD_WRONG', said('refuse.person.notYourPassword'));
    throw error;
  }

  /** Is this the key of a device this person's PIN already works on? */
  knowsDevice(personDid: string | undefined, deviceKey: string | undefined): boolean {
    return this.devices.knows(personDid, deviceKey);
  }

  /** Who is told about their sign-in: the person, and every driver record they sign in as (a driver reads the Driver app). */
  private tellSignIn(event: string, person: Person, more: Record<string, unknown>): void {
    const driverDids = person.roles.filter((r) => r.role === 'driver' && r.status === 'active').map((r) => r.entityDid);
    void this.events?.publish(event, { personDid: person.personDid, driverDids, ...more }, { source: 'pudo' }).catch(() => undefined);
  }

  /**
   * THIS DEVICE, CONFIRMED — for somebody who has an account and a PIN and is on a device that has neither been
   * seen before. The caller has checked the code to the phone; what comes back is the key the PIN will be asked
   * with. It changes nothing about the person: the PIN is the one they had.
   */
  trustDevice(phone: string): string {
    const person = this.findByPhone(phone);
    // Said to somebody who has just typed a code sent to this very number: it tells them about their own phone.
    if (!person) throw refused('NOT_FOUND', said('refuse.person.noAccountForNumber'));
    const device = this.devices.add(person.personDid);
    if (person.pinHash) this.tellSignIn(GlosEvent.Pudo.PersonDeviceConfirmed, person, {});
    return device;
  }

  /**
   * 2026-12-26 — A COMPUTER CONNECTED FROM THIS PERSON'S PHONE (computer-link.service.ts, which checked the phone and the PIN): one of
   * the places their sign-in works from now, signed in with a session marked with the computer. They are told, in the bell and by
   * email: the code on a screen can be put in front of somebody by a stranger.
   */
  signInComputer(personDid: string, computer: LinkedComputer, now: number = Date.now()): { person: Person; token: AccessToken; device: string } {
    const person = this.requireByDid(personDid);
    const device = this.devices.add(personDid, now, computer);
    this.tellSignIn(GlosEvent.Pudo.PersonDeviceConfirmed, person, { by: 'computer', computer: computer.name });
    return { person, token: this.auth.mintActorToken({ role: 'consumer', did: personDid, personDid, computer: computer.id }), device };
  }

  /** One of this person's computers, disconnected: forgotten here; its sessions are ended by the caller. */
  forgetComputer(personDid: string, id: string): boolean {
    return this.devices.forgetComputer(personDid, id);
  }

  /** The connected computer this key belongs to, where it is one: a session opened there is marked with it, and ends with it. */
  computerHere(personDid: string, key: string | undefined): string | undefined {
    return this.devices.computerOf(personDid, key);
  }

  /** Which of these keys is a phone or browser of this person's: its place in the list, or -1. */
  whichDevice(personDid: string, keys: string[] | undefined): number {
    return this.devices.whichOf(personDid, keys);
  }

  /** How many devices this person's PIN works on — for their own account screen. */
  deviceCount(personDid: string): number {
    return this.devices.count(personDid);
  }

  /**
   * THE PHONES AND BROWSERS THIS PERSON'S PIN WORKS ON, for their own Settings: how many, when each was confirmed
   * and last used, and which one is asking. Dates and nothing else — no key and no name of a device is kept to show.
   * `keys` is what the asking browser holds (one per number that ever signed in on it); the one that is this
   * person's marks "this one".
   */
  devicesOf(personDid: string, keys?: string[], now: number = Date.now()): { count: number; here: boolean; unusedDays: number; devices: DeviceSeen[] } {
    const mine = keys?.[this.devices.whichOf(personDid, keys, now)];
    const devices = this.devices.list(personDid, mine, now);
    return { count: devices.length, here: devices.some((d) => d.here), unusedDays: DEVICE_UNUSED_DAYS, devices };
  }

  /**
   * FORGET EVERY OTHER PHONE AND BROWSER. The PIN again — an open session is not proof of who is holding the phone —
   * through the same check and the same lock as the door. Every session ends, the asker's too (a token carries the
   * person as its revocation key), so a phone that was forgotten is also signed out; the one this was done on keeps
   * its key and signs back in with the PIN. With no key of this person's among `keys`, nothing is kept.
   */
  forgetOtherDevices(personDid: string, pin: string, keys?: string[]): { forgotten: number; kept: boolean } {
    this.confirmPin(personDid, pin);
    const mine = keys?.[this.devices.whichOf(personDid, keys)];
    const forgotten = this.devices.forgetAll(personDid, mine);
    this.auth.revokeAll(personDid);
    return { forgotten, kept: Boolean(mine) };
  }

  /**
   * FORGET THIS ONE — for whoever signed in on a computer that is not theirs. No PIN: it takes something away from
   * whoever holds this device and gives nothing. `which` is the place of the forgotten key in `keys`, so the browser
   * can drop its copy. The person's other phones stay signed in: this is signing out of ONE place, and the app that
   * asked drops its own session as any sign-out does.
   */
  forgetThisDevice(personDid: string, keys?: string[]): { forgotten: boolean; which: number } {
    const which = this.devices.whichOf(personDid, keys);
    return { forgotten: this.devices.forget(personDid, keys?.[which]), which };
  }

  /**
   * IS THIS A PIN SOMEBODY MAY CHOOSE — the right number of digits, and not one that is easy to guess. It changes
   * nothing and knows nobody, so a door can ask it before anything else (`identity/enroll` does, ahead of the email).
   */
  assertPin(pin: string): void {
    if (!PIN_RE.test(pin || '')) throw refused('PIN_INVALID', said('refuse.person.pinLength', { length: PIN_LENGTH }), { length: PIN_LENGTH });
    if (isGuessablePin(pin)) {
      throw refused('PIN_GUESSABLE', said('refuse.person.pinGuessable'), { reason: 'guessable' });
    }
  }

  /**
   * Set or change the person's 5-digit PIN (scrypt-hashed) and clear any lockout.
   *
   * The ONE place a PIN is chosen — enrolling, a forgotten PIN after a code, a change — so the guessable ones are
   * refused here and nowhere else, and no door can choose one by going round.
   */
  setPin(personDid: string, pin: string): void {
    this.assertPin(pin);
    const person = this.requireByDid(personDid);
    person.pinSalt = randomBytes(16).toString('hex');
    person.pinHash = this.hashPin(pin, person.pinSalt);
    person.pinAttempts = 0;
    person.pinLockedAt = undefined;
    person.pinLockedUntil = undefined;
    person.pinChangedAt = new Date().toISOString();
    this.save(person);
    // 2026-11-02 — every fingerprint-or-face unlock made with the PIN before goes with it, from every device (passkeys.ts):
    // a PIN somebody else may have learnt must not outlive being changed by way of a passkey it let them make.
    this.devices.dropAllPasskeys(personDid);
    this.unlocks.dropFor(personDid);
    // 2026-11-02 — and every car key made with it ("Messages in the car", car-keys.ts), for the same reason: a key that
    // reads and answers this person's chats must not outlive the PIN that was typed to make it.
    this.devices.dropAllCars(personDid);
  }

  /**
   * Reopen the app with a phone + PIN — no OTP. A 4-digit PIN is only 10⁴ wide, so the lock is the credential's
   * real strength: after MAX_PIN_ATTEMPTS wrong tries it locks, and only a code sent to the phone opens it again.
   * Returns a consumer actor token.
   *
   * 2026-11-02 — OR AN UNLOCK TICKET IN THE PIN'S PLACE (`unlock`): what a fingerprint or face on THIS device was just
   * checked for (PasskeyService.unlock). It is taken here, at the one check every PIN door goes through, so a driver's,
   * a fleet office's and the Send app's door each keep their own token, roles, limits and lockouts — and a door that
   * forgot to pass the ticket on simply refuses. The device is asked first, exactly as for a PIN; then the lock; then
   * the ticket, which opens only this person, on this number, on this device, with the passkey it was made with.
   */
  loginWithPin(phone: string, pin: string | undefined, device?: string, unlock?: string): { person: Person; token: AccessToken; unlocked?: UnlockGrant } {
    const person = this.findByPhone(phone);
    /*
     * THE PIN IS LOOKED AT ONLY ON A DEVICE THIS PERSON CONFIRMED BY A CODE. Asked FIRST, and answered the same
     * way for a number nobody has, a number with no PIN, somebody else's device key and no key at all: without a
     * device of this person's there is no PIN to guess at, from anywhere, and nothing here says who has an account.
     * A 403 of its own, because every app's answer to it is one thing: send the code.
     */
    if (!this.devices.knows(person?.personDid, device)) {
      throw refused('DEVICE_NOT_KNOWN', said('refuse.person.deviceNotKnown'));
    }
    // Do not reveal whether the phone is registered — same error either way.
    if (!person || !person.pinHash || !person.pinSalt) throw refused('AUTH_FAILED', said('refuse.person.wrongPhoneOrPin'));
    const unlocked = unlock ? this.redeemUnlock(person, device as string, unlock) : undefined;
    if (!unlocked) this.checkPin(person, pin ?? '', 'AUTH_FAILED', said('refuse.person.wrongPhoneOrPin'));
    // The right PIN, on this device, today: what its owner is shown, and what its ninety days are counted from.
    this.devices.used(person.personDid, device);
    // Opened by a fingerprint or face: the token says so, and a shop's counter will not take it (shop-staff.controller.ts).
    return { person, token: this.mintConsumerToken(person, unlocked ? 'passkey' : undefined, this.computerHere(person.personDid, device)), ...(unlocked ? { unlocked } : {}) };
  }

  /* ------------------------------------------- 2026-11-02: unlock with fingerprint or face (passkeys.ts) -- */

  /**
   * THE TICKET, TAKEN — once, whatever happens next. A locked PIN locks this too (the lock is the account's sign-in's,
   * and only a code to the phone opens it). Refused when it ran out, was used, is somebody else's, was made on another
   * device or for another number, or when the passkey it was made with is no longer on this device: turned off, or
   * replaced. The right one resets the wrong-PIN count, as the right PIN does.
   */
  private redeemUnlock(person: Person, device: string, ticket: string): UnlockGrant {
    if (pinLocked(person)) throw refused('PIN_LOCKED', said('refuse.person.pinLocked'));
    const grant = this.unlocks.take(ticket);
    if (!grant || grant.owner !== person.personDid || grant.address !== person.phoneHash || grant.deviceHash !== deviceHashOf(device)) {
      throw refused('UNLOCK_FAILED', said('refuse.person.unlockUsedUp'));
    }
    if (this.devices.passkeyOf(person.personDid, device)?.id !== grant.credentialId) {
      throw refused('UNLOCK_OFF', said('refuse.person.unlockOff'));
    }
    if (person.pinAttempts || person.pinLockedUntil) {
      person.pinAttempts = 0;
      person.pinLockedUntil = undefined;
      this.save(person);
    }
    return grant;
  }

  /** Locked by wrong PINs (or wrong unlocks): only a code to the phone opens it again. */
  isPinLocked(person: Person): boolean {
    return pinLocked(person);
  }

  /** Which of the asking browser's keys is this person's, and the passkey on that device, if one was turned on there. */
  passkeyHere(personDid: string, keys: string[] | undefined): { which: number; key?: string; passkey?: DevicePasskey } {
    const which = this.devices.whichOf(personDid, keys);
    const key = which >= 0 ? keys?.[which] : undefined;
    return { which, ...(key ? { key } : {}), ...(key ? { passkey: this.devices.passkeyOf(personDid, key) } : {}) };
  }

  /** The passkey on this device of this person's — what a sign-in screen's unlock is checked against. */
  passkeyOf(personDid: string | undefined, key: string | undefined): DevicePasskey | undefined {
    return this.devices.passkeyOf(personDid, key);
  }

  /** Turn it on, on a device of this person's. The caller has checked the PIN and the phone's answer. */
  setPasskey(personDid: string, key: string, passkey: DevicePasskey): boolean {
    return this.devices.setPasskey(personDid, key, passkey);
  }

  /** Turn it off here — and every unlock it handed out goes with it. The device stays one the PIN works on. */
  dropPasskey(personDid: string, key: string | undefined): DevicePasskey | undefined {
    const dropped = this.devices.dropPasskey(personDid, key);
    if (dropped) this.unlocks.dropFor(personDid);
    return dropped;
  }

  /** It unlocked: the phone's counter as it now stands. */
  passkeyUsed(personDid: string, key: string, counter: number): void {
    this.devices.passkeyUsed(personDid, key, counter);
  }

  /* ------------------------------------------------ 2026-11-02: messages in the car (car-keys.ts) -- */

  /** Which of the asking browser's keys is this person's, and the car key on that device, where one was turned on there. */
  carHere(personDid: string, keys: string[] | undefined): { which: number; key?: string; car?: DeviceCarKey } {
    const which = this.devices.whichOf(personDid, keys);
    const key = which >= 0 ? keys?.[which] : undefined;
    const car = key ? this.devices.carOf(personDid, key) : undefined;
    return { which, ...(key ? { key } : {}), ...(car ? { car } : {}) };
  }

  /** Turn it on, on a device of this person's. The caller has checked the PIN. */
  setCarKey(personDid: string, key: string, car: DeviceCarKey): boolean {
    return this.devices.setCar(personDid, key, car);
  }

  /** Turn it off here. The device stays one the PIN works on. */
  dropCarKey(personDid: string, key: string | undefined): DeviceCarKey | undefined {
    return this.devices.dropCar(personDid, key);
  }

  /** The car key with this hash, on a device still known — or nothing. */
  findCarKey(keyHash: string, now: number = Date.now()): CarKeyFound | undefined {
    return this.devices.findCar(keyHash, now);
  }

  /** Change a car key in place: its Firebase token, its language, its day of use. */
  updateCarKey(keyHash: string, change: (car: DeviceCarKey) => DeviceCarKey, now: number = Date.now()): boolean {
    return this.devices.updateCar(keyHash, change, now);
  }

  /** The car keys that read this driver record's chats — the phones a message to it wakes. */
  carKeysOfDriver(driverDid: string, now: number = Date.now()): CarKeyFound[] {
    return this.devices.carsOfDriver(driverDid, now);
  }

  /** The phone's fingerprint or face checked out: a ticket for the door, two minutes, one use. */
  issueUnlock(person: Person, device: string, credentialId: string, now: number = Date.now()): { ticket: string; expiresAt: number } {
    const expiresAt = now + UNLOCK_TTL_MS;
    return { ticket: this.unlocks.issue({ owner: person.personDid, address: person.phoneHash, deviceHash: deviceHashOf(device), credentialId, expiresAt }, now), expiresAt };
  }

  /**
   * A DOOR THAT MINTS NOTHING SPENT THE TICKET — the fleet office's "which fleets are mine" — and the door that signs
   * in comes next. A fresh ticket for that door, bound the same and running out WHEN THE FIRST ONE DID: nothing is ever
   * signed in more than two minutes after the finger or face was checked.
   */
  relayUnlock(grant: UnlockGrant): string {
    return this.unlocks.issue({ ...grant });
  }

  /**
   * AN UNLOCK THAT DID NOT CHECK OUT, on a device of this person's — a signature that is not its passkey's. Counted with
   * the wrong PINs, against the same lock: a second way to the door is not a second set of tries.
   */
  failedUnlock(person: Person): never {
    this.countWrong(person);
    throw refused('UNLOCK_FAILED', said('refuse.person.unlockNotChecked'));
  }

  /**
   * The PIN of the person who is SIGNED IN, asked again at the moment that decides who is driving: the start of a
   * shift. A phone left signed in — in a cab, on a shared charger — is not proof of who is holding it, and a
   * colleague who picks it up must not be able to start a day's work in somebody else's name. Same counter, same
   * lock as the door: an open session is not an unlimited guessing seat.
   */
  confirmPin(personDid: string, pin: string): void {
    const person = this.requireByDid(personDid);
    // 2026-12-23 — somebody who signed up with an email address has no PIN: their password is what they are asked for again.
    if (!person.pinHash && person.passwordHash) return this.checkPassword(this.emailOf(person) ?? personDid, person, pin, true);
    if (!person.pinHash || !person.pinSalt) throw refused('PIN_INVALID', said('refuse.person.noPinYet'));
    this.checkPin(person, pin, 'PIN_WRONG', said('refuse.person.notYourPin'));
  }

  /**
   * THE CHECK EVERY PIN GOES THROUGH. A wrong one counts; the fifth locks; a locked PIN stays locked until the
   * phone is verified by code again; and the person is told, because somebody who knows their number is trying.
   *
   * At the DOOR a wrong PIN is AUTH_FAILED (401): nobody is signed in. From somebody ALREADY signed in it is
   * PIN_WRONG (403): their session is fine, and an app that reads a 401 as 'your sign-in ended' would otherwise
   * sign a driver out for a mistyped digit — which the change-PIN screen did.
   */
  private checkPin(person: Person, pin: string, code: 'AUTH_FAILED' | 'PIN_WRONG', wrong: Said): void {
    if (pinLocked(person)) throw refused('PIN_LOCKED', said('refuse.person.pinLocked'));
    if (!this.verifyPin(pin, person)) {
      this.countWrong(person);
      throw refused(code, wrong);
    }
    // The right PIN, and when: what is read when somebody tells staff this account's PIN is lost.
    person.pinAttempts = 0;
    person.pinLockedUntil = undefined;
    person.pinUsedAt = new Date().toISOString();
    this.save(person);
  }

  /**
   * ONE MORE WRONG TRY — a wrong PIN, or (2026-11-02) an unlock that did not check out. The fifth locks, and the person
   * is told; the locking one is answered PIN_LOCKED from here.
   */
  private countWrong(person: Person): void {
    person.pinAttempts = (person.pinAttempts ?? 0) + 1;
    const lockedNow = person.pinAttempts >= MAX_PIN_ATTEMPTS;
    if (lockedNow) person.pinLockedAt = new Date().toISOString();
    this.save(person);
    if (lockedNow) {
      this.tellLocked(person);
      throw refused('PIN_LOCKED', said('refuse.person.pinLocked'));
    }
  }

  /** Who is told a PIN locked: the person themselves, and every driver record they sign in as. */
  private tellLocked(person: Person): void {
    const driverDids = person.roles.filter((r) => r.role === 'driver' && r.status === 'active').map((r) => r.entityDid);
    void this.events?.publish(GlosEvent.Pudo.PersonPinLocked, { personDid: person.personDid, driverDids }, { source: 'pudo' }).catch(() => undefined);
  }

  /**
   * Change your PIN — proven with the CURRENT PIN, through the same check sign-in uses, so a wrong guess here counts
   * toward the lockout exactly as it would at the door. Every other session is signed out; this device gets a fresh one.
   */
  /**
   * Change the PIN of the person who is SIGNED IN, proven with their current PIN.
   *
   * The same check, reached by who the token says they are rather than by a phone number in the body. That
   * matters: `changePin(phone, …)` will change the PIN of whatever account that number names, so an app
   * calling it on behalf of a signed-in person is one typo — or one hostile body — away from changing
   * somebody else's credential, and checking afterwards is too late because the change has happened.
   *
   * The wrong-PIN counter and the lockout are the door's, unchanged: an open session is not proof of who
   * is holding the phone, and a session left open at a counter must not become an unlimited guessing seat.
   */
  changePinForPerson(personDid: string, currentPin: string, newPin: string, computer?: string): { person: Person; token: AccessToken } {
    const person = this.requireByDid(personDid);
    this.checkPin(person, currentPin, 'PIN_WRONG', said('refuse.person.notYourCurrentPin'));
    if (currentPin === newPin) throw refused('PIN_INVALID', said('refuse.person.pinSame'));
    this.setPin(person.personDid, newPin);
    this.auth.revokeAll(person.personDid);
    const updated = this.requireByDid(person.personDid);
    return { person: updated, token: this.mintConsumerToken(updated, undefined, computer) };
  }

  changePin(phone: string, currentPin: string, newPin: string, device?: string): { person: Person; token: AccessToken } {
    const { person } = this.loginWithPin(phone, currentPin, device);
    if (currentPin === newPin) throw refused('PIN_INVALID', said('refuse.person.pinSame'));
    this.setPin(person.personDid, newPin);
    this.auth.revokeAll(person.personDid);
    const updated = this.requireByDid(person.personDid);
    return { person: updated, token: this.mintConsumerToken(updated, undefined, this.computerHere(person.personDid, device)) };
  }

  // --- the recovery email ---

  findByEmail(email: string): Person | undefined {
    const did = this.byEmail.get(hashEmail(email));
    return did ? this.findByDid(did) : undefined;
  }

  /** Refuse an address another account already holds — asked BEFORE anything is created, so a refusal costs nothing. */
  assertEmailFree(email: string, forPersonDid?: string): void {
    if (!isPlausibleEmail(email)) throw refused('VALIDATION_FAILED', said('refuse.person.emailInvalid'), { field: 'email' });
    const holder = this.byEmail.get(hashEmail(email));
    if (holder && holder !== forPersonDid) throw refused('DUPLICATE', said('refuse.person.emailTaken'), { field: 'email', register: 'person' });
  }

  /**
   * Record the person's recovery email. The CALLER has confirmed it with a code — this never trusts an address
   * nobody proved they read, because it becomes a way into the account. One inbox, one account.
   */
  setEmail(personDid: string, email: string, now: number = Date.now()): Person {
    const person = this.requireByDid(personDid);
    const address = normalizeEmail(email);
    this.assertEmailFree(address, personDid);
    this.mergeVault(person, { email: address }, 'account-safety-update');
    // REPLACED, not set for the first time and not confirmed again as the same one: what was sent to the old
    // address was sent to a mailbox this person no longer vouches for.
    const replaced = Boolean(person.emailHash) && person.emailHash !== hashEmail(address);
    if (person.emailHash) this.byEmail.delete(person.emailHash);
    person.emailHash = hashEmail(address);
    person.emailMasked = maskEmail(address);
    person.emailVerifiedAt = new Date(now).toISOString();
    this.save(person);
    if (replaced) for (const tell of this.whenEmailChanged) tell(person.personDid);
    return person;
  }

  /** Be told when somebody's recovery email is replaced by another address. Not when it is first given. */
  onEmailChanged(listener: (personDid: string) => void): void {
    this.whenEmailChanged.push(listener);
  }

  /** The address itself, for sending — revealed from the vault, never kept beside the person. */
  emailOf(person: Person): string | undefined {
    if (!person.emailVerifiedAt || !person.vaultRef || !this.vault.exists(person.vaultRef)) return undefined;
    const held = this.vault.reveal(person.vaultRef, { purpose: 'account-safety', requesterDid: person.personDid });
    return typeof held.email === 'string' && held.email ? held.email : undefined;
  }

  // --- a number that moves ---

  /** The account a number was moved OFF in the last day, if any — the old number is still its to move back to. */
  movedFrom(phoneHash: string, now: number = Date.now()): Person | undefined {
    if (!phoneHash) return undefined;
    for (const p of this.persons.values()) if (p.phoneChange?.fromHash === phoneHash && Date.parse(p.phoneChange.undoUntil) > now) return p;
    return undefined;
  }

  /**
   * WHOSE A NUMBER IS, FOR CERTAIN, RIGHT NOW — the account that something addressed to it should be kept by.
   *
   * A number an account moved OFF is still that account's while it is kept for it (`keptFor`: a week, unless its
   * holder blocks it sooner): nobody else can take it meanwhile. A number an account moved ONTO in the last day is not
   * certain yet: the move can be undone, and what was addressed to that number must not go back to another number with
   * the account.
   */
  settledAt(phoneHash: string, now: number = Date.now()): Person | undefined {
    if (!phoneHash) return undefined;
    const held = this.keptFor(phoneHash, now);
    if (held) return held;
    const here = this.persons.get(phoneHash);
    if (!here) return undefined;
    return here.phoneChange && Date.parse(here.phoneChange.undoUntil) > now ? undefined : here;
  }

  /**
   * Be told when an account moves off a number, BEFORE it does: what is addressed to that number and to no account is
   * theirs, and has to be kept by the account before the number can be anybody else's. Not told of an undo — the
   * account goes back to a number that was held for it, and takes nothing from the one it leaves.
   */
  onNumberLeft(listener: (personDid: string, fromHash: string) => void): void {
    this.whenNumberLeft.push(listener);
  }

  /**
   * THE ACCOUNT A NUMBER IS STILL KEPT FOR: it moved off it less than a week ago and its holder has not blocked it.
   * Judged from WHEN it moved, never from whether the sweep has been round yet — or there would be an hour, between
   * the undo window closing and the sweep noticing, in which the number was nobody's.
   */
  keptFor(phoneHash: string, now: number = Date.now()): Person | undefined {
    if (!phoneHash) return undefined;
    for (const p of this.persons.values()) {
      if (p.phoneChange?.fromHash === phoneHash && Date.parse(p.phoneChange.at) + OLD_NUMBER_KEPT_MS > now) return p;
      if (p.oldNumber?.hash === phoneHash && Date.parse(p.oldNumber.until) > now) return p;
    }
    return undefined;
  }

  /** Every account with an old number on record — still to be undone, still kept, or waiting to be let go. */
  withNumberChange(): Person[] {
    return [...this.persons.values()].filter((p) => p.phoneChange || p.oldNumber);
  }

  /**
   * The collection codes of this account's parcels are NOT SHOWN until then. The user, 2026-10-08: right, for an
   * account that was moved WITHOUT its PIN — by its inbox, or by two members of staff. Collecting the goods is the one
   * thing an undo cannot give back, so for the day in which the move can be undone, whoever moved it cannot read what
   * a shop will ask for. Not for somebody who moved their own account with their PIN.
   */
  codesHeldUntil(personDid: string | undefined, now: number = Date.now()): string | undefined {
    const change = personDid ? this.findByDid(personDid)?.phoneChange : undefined;
    if (!change || change.how === 'self' || Date.parse(change.undoUntil) <= now) return undefined;
    return change.undoUntil;
  }

  /** The move of this account can still be undone until then — however it was moved. What cannot be taken back waits for it. */
  undoOpenUntil(personDid: string | undefined, now: number = Date.now()): string | undefined {
    const change = personDid ? this.findByDid(personDid)?.phoneChange : undefined;
    return change && Date.parse(change.undoUntil) > now ? change.undoUntil : undefined;
  }

  /**
   * MOVE THE ACCOUNT TO ANOTHER NUMBER. The caller has proved who is asking (their PIN, their inbox, or two
   * members of staff) and that the new number is theirs (a code to it). Everything the person is — roles, PIN,
   * name, history keyed to them — stays; the key they are found under changes. The old number is remembered for
   * 24 hours so the move can be undone, and stays the account's for a week (OldNumber); nobody else can take it
   * meanwhile. An account has ONE old number: an earlier one still kept is let go by this move, and its register
   * prints come back in `freed` for the caller to release.
   */
  movePhone(personDid: string, newPhone: string, how: PhoneChange['how'], now: number = Date.now()): { person: Person; fromHash: string; freed: PhoneChange['held'] } {
    if (!isPlausiblePhone(newPhone)) throw refused('PHONE_INVALID', said('refuse.person.phoneInvalid'), { field: 'phone' });
    const person = this.requireByDid(personDid);
    const toHash = hashPhone(newPhone);
    if (toHash === person.phoneHash) throw refused('INVALID_STATE', said('refuse.person.phoneSame'), { field: 'phone' });
    if (this.persons.get(toHash)) throw refused('DUPLICATE', said('refuse.person.phoneTaken'), { field: 'phone', register: 'person' });
    if (this.keptFor(toHash, now)) throw refused('INVALID_STATE', keptForAnother(), { field: 'phone' });
    if (person.phoneChange && Date.parse(person.phoneChange.undoUntil) > now) {
      throw refused('INVALID_STATE', said('refuse.person.changedRecently'));
    }
    const fromHash = person.phoneHash;
    // First, and before anything of the person's changes: a keeper that fails here has stopped a move that had not begun.
    for (const keep of this.whenNumberLeft) keep(person.personDid, fromHash);
    this.closeUndo(person, now);
    const freed = person.oldNumber?.held ?? [];
    person.oldNumber = undefined;
    person.phoneChange = {
      fromHash,
      at: new Date(now).toISOString(),
      undoUntil: new Date(now + NUMBER_UNDO_MS).toISOString(),
      how,
      ...(person.pinHash && person.pinSalt ? { pinHash: person.pinHash, pinSalt: person.pinSalt } : {}),
      held: [],
    };
    this.persons.delete(fromHash);
    // No device goes with a number that moves: the next PIN sign-in is confirmed by a code to the number it is now.
    this.devices.forgetAll(person.personDid);
    person.phoneHash = toHash;
    this.mergeVault(person, { phone: normalizePhone(newPhone) }, 'number-change');
    this.save(person);
    return { person, fromHash, freed };
  }

  /**
   * 2026-12-23 — THE FIRST NUMBER of an account made with an email address. Nothing is moved: there is no number to go back to, to
   * keep for a week or to block, and every phone and browser its password works on still does. The caller has proved who is
   * asking and that the number is theirs.
   */
  addPhone(personDid: string, phone: string, now: number = Date.now()): Person {
    if (!isPlausiblePhone(phone)) throw refused('PHONE_INVALID', said('refuse.person.phoneInvalid'), { field: 'phone' });
    const person = this.requireByDid(personDid);
    const toHash = hashPhone(phone);
    if (!hasNoPhone(person)) throw refused('INVALID_STATE', said('refuse.person.phoneSame'), { field: 'phone' });
    if (this.persons.get(toHash)) throw refused('DUPLICATE', said('refuse.person.phoneTaken'), { field: 'phone', register: 'person' });
    if (this.keptFor(toHash, now)) throw refused('INVALID_STATE', keptForAnother(), { field: 'phone' });
    this.persons.delete(person.phoneHash);
    person.phoneHash = toHash;
    this.mergeVault(person, { phone: normalizePhone(phone) }, 'number-change');
    this.save(person);
    return person;
  }

  /** Note the register prints still held on the old number, so the sweep can free them when the window closes. */
  holdPrints(personDid: string, held: PhoneChange['held']): void {
    const person = this.requireByDid(personDid);
    if (!person.phoneChange) return;
    person.phoneChange.held = held;
    this.save(person);
  }

  /** The PIN as it was BEFORE the move — what the owner knows, whatever the mover has done to the PIN since. */
  originalPinMatches(person: Person, pin: string): boolean {
    const c = person.phoneChange;
    if (!c?.pinHash || !c.pinSalt) return false;
    const candidate = Buffer.from(this.hashPin(pin || '', c.pinSalt), 'hex');
    const known = Buffer.from(c.pinHash, 'hex');
    return candidate.length === known.length && timingSafeEqual(candidate, known);
  }

  /** One more wrong try at undoing with the old number. Returns how many that makes. */
  noteUndoMiss(person: Person): number {
    if (!person.phoneChange) return 0;
    person.phoneChange.undoAttempts = (person.phoneChange.undoAttempts ?? 0) + 1;
    this.save(person);
    return person.phoneChange.undoAttempts;
  }

  /**
   * PUT THE NUMBER BACK. The PIN goes back to what it was and is LOCKED: whoever moved the number knew the PIN (or
   * held the inbox), so the owner chooses a new one with a code to the number that is theirs again. Every session ends.
   */
  undoMove(personDid: string, now: number = Date.now()): Person {
    const person = this.requireByDid(personDid);
    const change = person.phoneChange;
    if (!change || Date.parse(change.undoUntil) <= now) throw refused('INVALID_STATE', said('refuse.person.noChangeToUndo'));
    this.persons.delete(person.phoneHash);
    // Whoever had the account in between confirmed devices of their own: none of them survives the undo.
    this.devices.forgetAll(person.personDid);
    person.phoneHash = change.fromHash;
    person.pinHash = change.pinHash;
    person.pinSalt = change.pinSalt;
    person.pinAttempts = 0;
    person.pinLockedAt = new Date(now).toISOString();
    person.phoneChange = undefined;
    this.mergeVault(person, { phone: undefined }, 'number-change-undo');
    this.save(person);
    this.auth.revokeAll(person.personDid);
    return person;
  }

  /**
   * The undo window closed: the change stands, and what was kept to undo it — the PIN as it was — is dropped. The old
   * number stays the account's for the rest of its week.
   */
  private closeUndo(person: Person, now: number): void {
    const change = person.phoneChange;
    if (!change || Date.parse(change.undoUntil) > now) return;
    person.phoneChange = undefined;
    person.oldNumber = { hash: change.fromHash, since: change.at, until: new Date(Date.parse(change.at) + OLD_NUMBER_KEPT_MS).toISOString(), held: change.held };
    this.save(person);
  }

  /**
   * WHAT TIME HAS CLOSED, for one account: the undo window, and then the week the old number is kept. `freed` when the
   * old number was let go just now, with the register prints for the caller to release.
   */
  settleMove(personDid: string, now: number = Date.now()): { freed: boolean; held: PhoneChange['held'] } {
    const person = this.requireByDid(personDid);
    this.closeUndo(person, now);
    const old = person.oldNumber;
    if (!old || Date.parse(old.until) > now) return { freed: false, held: [] };
    person.oldNumber = undefined;
    this.save(person);
    return { freed: true, held: old.held };
  }

  /**
   * THE HOLDER BLOCKS THEIR OWN OLD NUMBER: it stops being the account's now instead of at the end of its week. Not
   * while the move can still be undone — the old number is where the account would go back to. Returns the register
   * prints to release.
   */
  blockOldNumber(personDid: string, now: number = Date.now()): PhoneChange['held'] {
    const person = this.requireByDid(personDid);
    const undo = this.undoOpenUntil(personDid, now);
    if (undo) throw refused('INVALID_STATE', said('refuse.person.undoStillOpen'), { until: undo });
    this.closeUndo(person, now);
    const old = person.oldNumber;
    if (!old) throw refused('INVALID_STATE', said('refuse.person.noOldNumber'));
    person.oldNumber = undefined;
    this.save(person);
    return old.held;
  }

  /** The old number an account still has, the move being past undoing: what its holder is reminded of, once a day. */
  oldNumberOf(personDid: string, now: number = Date.now()): OldNumber | undefined {
    const old = this.findByDid(personDid)?.oldNumber;
    return old && Date.parse(old.until) > now ? old : undefined;
  }

  /** The holder was reminded of their old number today. */
  noteOldNumberReminded(personDid: string, day: string): void {
    const person = this.requireByDid(personDid);
    if (!person.oldNumber) return;
    person.oldNumber.remindedOn = day;
    this.save(person);
  }

  /** What the account's own Settings say of the old number: kept until when, and whether it can be blocked yet. */
  private oldNumberView(person: Person, now: number): Pick<PersonView, 'oldNumber'> {
    const change = person.phoneChange;
    const since = person.oldNumber?.since ?? change?.at;
    const until = person.oldNumber?.until ?? (change ? new Date(Date.parse(change.at) + OLD_NUMBER_KEPT_MS).toISOString() : undefined);
    if (!since || !until || Date.parse(until) <= now) return {};
    return { oldNumber: { since, until, canBlock: !this.undoOpenUntil(person.personDid, now) } };
  }

  // --- role switching ---

  /** The person's default identity token — acting as themselves (the consumer surface). */
  mintConsumerToken(person: Person, openedBy?: 'passkey', computer?: string): AccessToken {
    // `did` and `personDid` are the same string here — a consumer acts as themselves — and it is still
    // stated, so the account surface can ask one question ("who is the person?") of every token it sees
    // rather than special-casing the one role where the answer happens to sit in another field.
    return this.auth.mintActorToken({ role: 'consumer', did: person.personDid, personDid: person.personDid, ...(openedBy ? { openedBy } : {}), ...(computer ? { computer } : {}) });
  }

  /**
   * "Act as: Me · Driver · Shop." Mint an actor token for a role the person holds — the same token the
   * role's own app carries, with that role's scopes and tenant. The person is allowed to mint it purely
   * because they hold the (active) RoleLink; no new authz.
   */
  mintForRole(person: Person, role: PersonRole, computer?: string): { role: PersonRole; entityDid: string; token: AccessToken } {
    const link = person.roles.find((r) => r.role === role && r.status === 'active');
    if (!link) throw refused('ROLE_NOT_HELD', said('refuse.person.roleNotHeld', { role: codeSaid('role', role) }));
    // ONE PHONE AT A TIME for a driver, exactly as at the driver app's own door (see driverSignIn).
    if (role === 'driver') this.auth.revokeAll(link.entityDid);
    const token = role === 'consumer'
      ? this.mintConsumerToken(person, undefined, computer)
      : // Carries the person, so changing their PIN also ends the role sessions that PIN opened.
        this.auth.mintActorToken({ role: ROLE_TO_ACTOR[role], did: link.entityDid, tenant: link.tenant, revocationKey: person.personDid, personDid: person.personDid, ...(computer ? { computer } : {}) });
    return { role, entityDid: link.entityDid, token };
  }

  // --- migration (fold existing role accounts onto persons by phone) ---

  /**
   * A role now belongs to a different tenant — a driver moved fleets. Every person holding that link is re-pointed,
   * so their next sign-in carries the new fleet; the people touched are returned, because the sessions they already
   * hold still carry the old one and have to end.
   */
  retenant(role: PersonRole, entityDid: string, tenant: string | undefined): Person[] {
    const touched: Person[] = [];
    for (const person of this.persons.values()) {
      const links = person.roles.filter((r) => r.role === role && r.entityDid === entityDid && r.tenant !== tenant);
      if (!links.length) continue;
      for (const link of links) link.tenant = tenant;
      this.persons.set(person.phoneHash, person);
      touched.push(person);
    }
    return touched;
  }

  /**
   * Best-effort link of an already-provisioned role entity to a person. Used by the boot migration to
   * fold pre-S20 accounts onto person identities: it never throws (a bad/absent phone is skipped and
   * logged), so a migration hiccup can never block startup or the existing role apps. Returns true if a
   * link was made.
   */
  tryAttachRole(phone: string | undefined, role: PersonRole, entityDid: string, tenant?: string): boolean {
    if (!phone || !isPlausiblePhone(phone)) return false;
    try {
      this.attachRole(phone, role, entityDid, tenant);
      return true;
    } catch (err) {
      this.logger.warn(`Could not link ${role} ${entityDid} to a person: ${(err as Error).message}`);
      return false;
    }
  }

  // --- at rest (the user, 2026-10-22: "an account can be muted by the user") ---

  /**
   * THE OWNER MUTES THEIR ACCOUNT. It rests: nothing new reaches it (RestingAccounts says what that means to each
   * sender and finder), and what it already holds goes on. Keyed to the person, so it covers every role they own at
   * once — the account is the phone number, and its roles are what they do with it. Muting again changes nothing.
   */
  mute(personDid: string, now: number = Date.now()): Person {
    const person = this.requireByDid(personDid);
    if (!person.mutedAt) {
      person.mutedAt = new Date(now).toISOString();
      this.save(person);
      // 2026-12-09 — a fleet they own rests with them: its drivers are told (FleetBlockWatch).
      void this.events?.publish(GlosEvent.Pudo.AccountRestChanged, { personDid, resting: true }, { source: 'pudo' }).catch(() => undefined);
    }
    return person;
  }

  /** …and wakes it. Everything is offered to it again from this moment; nothing missed while it rested is replayed. */
  unmute(personDid: string): Person {
    const person = this.requireByDid(personDid);
    if (person.mutedAt) {
      delete person.mutedAt;
      this.save(person);
      void this.events?.publish(GlosEvent.Pudo.AccountRestChanged, { personDid, resting: false }, { source: 'pudo' }).catch(() => undefined);
    }
    return person;
  }

  /** Every person, for a sweep that has to look at each (the 48-month notice). Never for a request. */
  everyone(): Person[] {
    return [...this.persons.values()];
  }

  /** They were told it can be closed: keep that, from the first time, and when it was last said. */
  markClosable(personDid: string, now: number = Date.now()): Person {
    const person = this.requireByDid(personDid);
    const at = new Date(now).toISOString();
    person.closableSince ??= at;
    person.closableNoticeAt = at;
    this.save(person);
    return person;
  }

  /**
   * THE OWNER CLOSES THEIR ACCOUNT (the user, 2026-10-22: personal details only). Their name, address and email leave
   * the vault, the photo goes, the PIN and every device it worked on go, and the phone number is let go: the record is
   * kept under a key that is nobody's number, so the same phone can sign up again as somebody new and finds nothing
   * of this account. Every session ends. Its roles are suspended; each role's own record is forgotten by its service
   * (AccountClosingService does the whole, in order). Closing twice changes nothing.
   */
  close(personDid: string, now: number = Date.now()): Person {
    const person = this.requireByDid(personDid);
    if (person.closedAt) return person;
    if (person.vaultRef && this.vault.exists(person.vaultRef)) this.vault.forget(person.vaultRef, { purpose: 'account-closed', requesterDid: personDid });
    delete person.vaultRef;
    this.media.purgeByOwner(person.avatarMediaId, personDid);
    delete person.avatarMediaId;
    this.devices.forgetAll(personDid);
    if (person.emailHash) this.byEmail.delete(person.emailHash);
    for (const field of ['emailHash', 'emailMasked', 'emailVerifiedAt', 'pinHash', 'pinSalt', 'pinAttempts', 'pinLockedAt', 'pinLockedUntil', 'pinUsedAt', 'pinChangedAt', 'passwordHash', 'passwordSalt', 'passwordChangedAt', 'phoneChange', 'oldNumber', 'mutedAt', 'closableNoticeAt'] as const) delete person[field];
    person.roles = person.roles.map((r) => ({ ...r, status: 'suspended' }));
    person.closedAt = new Date(now).toISOString();
    this.persons.delete(person.phoneHash);
    person.phoneHash = `closed:${personDid}`;
    this.save(person);
    this.auth.revokeAll(personDid);
    return person;
  }

  /** Is this DID — a person, or a shop, driver, fleet or store a person owns — at rest? */
  isResting(did: string | undefined): boolean {
    return Boolean(did) && this.resting.has(did as string);
  }

  /** The day of the last sign-in, written at most once a day (a sign-in writes nothing else here). */
  private noteSignIn(personDid: string, now: number = Date.now()): void {
    const person = this.findByDid(personDid);
    if (!person) return;
    const today = new Date(now).toISOString().slice(0, 10);
    if (person.lastSignInAt?.slice(0, 10) === today) return;
    person.lastSignInAt = new Date(now).toISOString();
    this.persons.set(person.phoneHash, person);
  }

  /** Keep the resting index in step with one person: their own DID and every role they own, or none of them. */
  private indexRest(person: Person): void {
    for (const did of this.restingOf.get(person.personDid) ?? []) this.resting.delete(did);
    this.restingOf.delete(person.personDid);
    // A closed account rests for good: nothing new reaches it, and no finder offers what it owned.
    if (!person.mutedAt && !person.closedAt) return;
    const dids = [person.personDid, ...person.roles.filter((r) => r.role !== 'consumer' && r.entityDid).map((r) => r.entityDid)];
    for (const did of dids) this.resting.add(did);
    this.restingOf.set(person.personDid, dids);
  }

  // --- internals ---

  private save(person: Person): void {
    this.persons.set(person.phoneHash, person);
    this.byDid.set(person.personDid, person.phoneHash);
    if (person.emailHash) this.byEmail.set(person.emailHash, person.personDid);
    this.indexRest(person);
  }

  /** Read the person's vault record, apply only what was asked, write the whole thing back — `update` REPLACES. */
  private mergeVault(person: Person, patch: Record<string, unknown>, purpose: string): void {
    const live = Boolean(person.vaultRef && this.vault.exists(person.vaultRef));
    const held = live ? this.vault.reveal(person.vaultRef as string, { purpose, requesterDid: person.personDid }) : undefined;
    const next = { ...(held ?? {}), fullName: held?.fullName ?? '', ...patch };
    if (live) this.vault.update(person.vaultRef as string, next);
    else person.vaultRef = this.vault.store(next, { region: 'local' }).vaultRef;
  }

  private hashPin(pin: string, salt: string): string {
    return scryptSync(pin, salt, 64).toString('hex');
  }

  private verifyPin(pin: string, person: Person): boolean {
    return this.matches(pin, person.pinHash, person.pinSalt);
  }

  private matches(typed: string, hash: string | undefined, salt: string | undefined): boolean {
    if (!hash || !salt) return false;
    const candidate = Buffer.from(this.hashPin(typed || '', salt), 'hex');
    const known = Buffer.from(hash, 'hex');
    return candidate.length === known.length && timingSafeEqual(candidate, known);
  }
}
