import { MailService } from '../mail/mail.service';
import { appUrl } from '../mail/mail.templates';
import { isSandbox } from '../runtime/sandbox';
import { said, type SayValue } from '../../modules/pudo/notice-words/say';
import { Injectable, Optional } from '@nestjs/common';
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import { GlosError } from '../http/glos-error';
import { PersistentMap } from '../store/persistent-map';
import { AuthService } from '../auth/auth.service';
import { PASSWORD_WORDS, PasswordTries, keptLocks, spendTime } from '../auth/password-tries';
import { passwordProblem } from '../auth/password-rules';
import { AccessToken } from '../auth/auth.types';
import { EntityService } from './entity.service';
import { EntityAdmin, EntityAdminView } from './entity.types';
import type { ByStaff } from '../mail/mail.staff';

/** Who added or took away a login: a company's administrator by name, or SeeBuyGet staff with their country's office. */
export type DoneBy = SayValue | { byStaff: ByStaff };

/** 2026-12-09 — who made or took away a login, as kept on the record: the sign-in's name, `byStaff` for ours (`auditHand`). */
export type AdminHand = { name: string; byStaff?: true };

export function isByStaff(by: DoneBy): by is { byStaff: ByStaff } {
  return typeof by === 'object' && by !== null && 'byStaff' in by;
}

/**
 * 2026-12-25 — THE LINK TO CHOOSE A PASSWORD (the owner made a login for themselves, was shown no password, and had no way
 * in: "a forgot password link should be emailed"). The one in a new login's first email works two days, as a member of
 * staff's does; the one asked for with "Forgot your password?" an hour, as is usual for a link somebody is waiting for.
 */
export const COMPANY_FIRST_LINK_HOURS = 48;
export const COMPANY_FORGOT_LINK_MINUTES = 60;
/** Asked for again inside this, nothing new is sent: one link in the inbox, not ten. */
export const COMPANY_FORGOT_AGAIN_MS = 2 * 60 * 1000;
/** Which link: the one that comes with a new login (or is sent again for it), or the one for a forgotten password. */
export type PasswordLinkKind = 'first' | 'forgot';

/**
 * The people who administer a COMPANY — a sister, or the group itself.
 *
 * Until now the only way to turn a sister's knobs was an operator token, which is network staff holding
 * one shared key. That is the wrong hand for a commercial decision: what a company charges is its own
 * decision to make and its own to answer for, and "somebody with the operator key changed it" is not an
 * answer. So a company gets administrators of its own, with real credentials and real names attached to
 * what they change.
 *
 * TWO RULES THIS SERVICE EXISTS TO HOLD:
 *
 * 1. **Nobody signs themselves up as the admin of a company.** There is deliberately no public route
 *    into this: an admin is CREATED by somebody who already administers that company — the operator, or
 *    the group's own admin over its sisters. A signup form that could mint "admin of SeeBuyGet Kenya"
 *    for whoever asked would make every other rule here decoration.
 * 2. **Reach follows the company structure, and is not a separate list of permissions.** Your token
 *    carries the entity you administer; you reach that entity, plus any entity that names it as parent.
 *    A sister's admin reaches its own company. The GROUP's admin reaches the group and every sister
 *    under it — which is what a mother company is, expressed once, in the place the structure already
 *    lives. See `EntityService.administrable`.
 */
@Injectable()
export class EntityAdminService {
  /** Keyed by the lower-cased email: one login per person per deployment. */
  private readonly admins = new PersistentMap<string, EntityAdmin>('entity-admins');

  constructor(
    private readonly auth: AuthService,
    private readonly entities: EntityService,
    @Optional() private readonly mail?: MailService,
  ) {}

  /**
   * Create an administrator for a company.
   *
   * The password is GENERATED here and returned exactly once, the same bargain the vendor's signing
   * secret and the merchant API keys make: a credential somebody else chose for you is a credential you
   * change on first use, and one this service could show twice is one it stores in the clear.
   *
   * IT IS RETURNED AS `temporaryPassword`, and that is not a spelling trick to get past the response
   * mask. The mask strips `password` because a field by that name on a response is a STORED credential
   * escaping — the thing it exists to make structurally impossible. This is the opposite: a value that
   * exists for one response and is a hash everywhere else, exactly like the vendor signing secret the
   * mask's own comment carves out. The distinct name keeps the guard as tight as it was written to be,
   * and it says what this actually is: temporary, and meant to be changed.
   */
  // 2026-12-09 — with no name given, the mail says "SeeBuyGet staff" in its reader's language (weakness C), never an English default.
  // 2026-12-09 (the owner, S6) — where SeeBuyGet staff made it, `{ byStaff }`: the mail says "SeeBuyGet staff" with the office
  // of the company's country, never the staff member's name. A company's own administrator is named, as before.
  // 2026-12-09 (the owner, weakness 5) — `hand` is who did it, KEPT on the record as `createdBy` and read by SeeBuyGet staff
  // only (`listForStaff`, `staffViewOf`); the view returned here and every mail leave it out.
  create(entityId: string, input: { email: string; name: string }, by: DoneBy = { byStaff: {} }, hand?: AdminHand, now: number = Date.now()): EntityAdminView & { temporaryPassword: string; link?: string } {
    const entity = this.entities.get(entityId); // throws NOT_FOUND for an entity that does not exist
    // A customer's business has no administrator logins: its people sign in with their own phone and PIN and are added
    // by its owners. An email-and-password login here would be a way in that skips both, and the check by two of us.
    if (entity.kind === 'business') throw new GlosError('INVALID_STATE', `${entity.name} is a customer’s business: its owners add its people in the Business app`);
    const email = (input.email || '').trim().toLowerCase();
    if (!email.includes('@')) throw new GlosError('VALIDATION_FAILED', 'An administrator needs a real email address to sign in with');
    if (!input.name?.trim()) throw new GlosError('VALIDATION_FAILED', 'Say who this is — every change they make is recorded against this name');
    // 2026-12-25 — a login that was TAKEN AWAY leaves its address free (the owner revoked their own and could not make it
    // again). Its record is kept, under a key of its own: who changed what stays answerable.
    const before = this.admins.get(email);
    if (before && !before.revokedAt) throw new GlosError('CONFLICT', `${email} already administers a company here`);
    if (before) this.shelve(before);

    const password = randomBytes(9).toString('base64url'); // 12 readable characters, system randomness
    const salt = randomBytes(16).toString('hex');
    const admin: EntityAdmin = {
      adminId: `adm_${randomBytes(8).toString('hex')}`,
      email,
      name: input.name.trim(),
      entityId: entity.entityId,
      salt,
      hash: this.hash(password, salt),
      createdAt: new Date().toISOString(),
      ...(hand ? { createdBy: handOf(hand) } : {}),
    };
    this.admins.set(email, admin);
    // 2026-12-25 — and a LINK to choose their own password, in the same email. The first password above works until they
    // have chosen their own; the link is the way in when it was never handed over. Only the link's fingerprint is kept.
    const link = this.issueLink(admin, 'first', now);
    // Told by email that the login exists — never the password, which is handed over in person.
    void this.mail?.send('company-admin-added', { address: email, name: admin.name }, { name: admin.name, email, company: entity.name, link, hours: COMPANY_FIRST_LINK_HOURS, ...(isByStaff(by) ? { byStaff: by.byStaff } : { addedBy: by }) });
    // In a sandbox, where no email leaves, the link is handed back as well (as a member of staff's is).
    return { ...viewOf(admin), temporaryPassword: password, ...(isSandbox() ? { link } : {}) };
  }

  /**
   * Change your own password.
   *
   * The other half of handing somebody a generated one: without this, "have them change it" is advice
   * nobody can take, and the person who created the account keeps a working credential for it forever.
   * Verifies the current one rather than trusting the session, because a signed-in tab left open is not
   * proof that the person at it is the account holder.
   */
  changePassword(email: string, current: string, next: string): { ok: true } {
    const key = (email || '').trim().toLowerCase();
    this.tries.check(key);
    const held = this.admins.get(key);
    const admin = held && !held.revokedAt ? held : undefined;
    if (!admin || !this.verify(current, admin)) throw this.wrongPassword(key, admin, current);
    this.tries.forget(key);
    this.assertPassword(next, admin);
    admin.salt = randomBytes(16).toString('hex');
    admin.hash = this.hash(next, admin.salt);
    admin.passwordChangedAt = new Date().toISOString();
    // A link still out is for a password that is no longer the one: it stops working.
    delete admin.link;
    this.admins.set(admin.email, admin);
    // THIS administrator's other sessions end — not the company's, which every other administrator shares.
    this.auth.revokeAll(adminKey(admin.adminId));
    void this.mail?.send('password-changed', { address: admin.email, name: admin.name }, { email: admin.email, when: admin.passwordChangedAt!, app: 'console', recovery: 'self-link' });
    return { ok: true };
  }

  /** Wrong passwords, counted against the address that was typed. */
  // 2026-12-25 — "or reset the password": a company's administrator now can, by the link "Forgot your password?" sends.
  private readonly tries = new PasswordTries(PASSWORD_WORDS, keptLocks('admins'));

  /**
   * A wrong password: counted, and answered — the fifth in a quarter of an hour locks the sign-in and tells its
   * holder. An address nobody holds, and one that was taken away, are counted and timed like any other.
   */
  private wrongPassword(key: string, admin: EntityAdmin | undefined, password: string): GlosError {
    if (!admin) spendTime(password);
    const { error, locked } = this.tries.wrong(key);
    if (locked && admin) {
      void this.mail?.send('password-locked', { address: admin.email, name: admin.name }, { email: admin.email, app: 'console', when: new Date().toISOString(), until: new Date(locked.until).toISOString(), recovery: 'self-link' });
    }
    return error;
  }

  /** Sign in → a token carrying the ENTITY this person administers. */
  login(email: string, password: string): EntityAdminView & { token: AccessToken } {
    const key = (email || '').trim().toLowerCase();
    this.tries.check(key);
    const held = this.admins.get(key);
    const admin = held && !held.revokedAt ? held : undefined;
    // One answer for "no such person" and "wrong password", and it names neither: a login that
    // distinguishes them tells a stranger which of our companies has an administrator called this.
    if (!admin || !this.verify(password, admin)) throw this.wrongPassword(key, admin, password);
    this.tries.forget(key);
    const entity = this.entities.get(admin.entityId);
    admin.lastSeenAt = new Date().toISOString();
    this.admins.set(admin.email, admin);
    return {
      ...viewOf(admin),
      // The DID is the ENTITY's own — an entity is a first-class actor in this system, and this person
      // is acting as the company rather than as themselves. Their NAME is what the audit trail carries.
      token: this.auth.mintActorToken({ role: 'entity_admin', did: entity.did, tenant: entity.entityId, actorName: admin.name, revocationKey: adminKey(admin.adminId) }),
    };
  }

  /* ------------------------------------------------- choosing your own password, by a link -- */

  /**
   * WHOSE LINK IS THIS — what the console shows before a password is typed. A link that was used, has lapsed, was replaced
   * by a newer one or was made up all get one answer, which says nothing about any login.
   */
  passwordLinkFor(token: string, now: number = Date.now()): { email: string; name: string; company: string; first: boolean } {
    const admin = this.linked(token, now);
    return { email: admin.email, name: admin.name, company: this.entities.get(admin.entityId).name, first: !admin.passwordChangedAt };
  }

  /**
   * The holder chooses their own password, proven by the link in their email. The link is spent by it, and only by it: a
   * password that will not do is refused and the link still works. The first password stops working, a lock from wrong
   * tries is lifted (the mailbox is the proof), and every session of this login ends.
   */
  choosePassword(token: string, password: string, now: number = Date.now()): { ok: true; email: string } {
    const admin = this.linked(token, now);
    this.assertPassword(password, admin);
    admin.salt = randomBytes(16).toString('hex');
    admin.hash = this.hash(password, admin.salt);
    admin.passwordChangedAt = new Date(now).toISOString();
    delete admin.link;
    this.admins.set(admin.email, admin);
    this.tries.forget(admin.email);
    this.auth.revokeAll(adminKey(admin.adminId));
    void this.mail?.send('password-changed', { address: admin.email, name: admin.name }, { email: admin.email, when: admin.passwordChangedAt, app: 'console', recovery: 'self-link' });
    return { ok: true, email: admin.email };
  }

  /**
   * SEND THE LINK AGAIN, to the login's own address, whoever asks: a new one, and the old one stops working. For a login whose
   * holder has not chosen a password of their own yet: the email did not arrive, the two days passed, or the first password
   * was never handed over. Somebody who HAS chosen one asks for themselves, with "Forgot your password?".
   */
  sendLink(entityId: string, adminId: string, now: number = Date.now()): EntityAdminView & { link?: string } {
    const admin = [...this.admins.values()].find((a) => a.adminId === adminId && a.entityId === entityId && !a.revokedAt);
    if (!admin) throw new GlosError('NOT_FOUND', 'No such administrator for this company');
    if (admin.passwordChangedAt) throw new GlosError('INVALID_STATE', `${admin.name} has chosen a password of their own. If it is forgotten, they ask for a link themselves: “Forgot your password?” on the sign-in screen`);
    const link = this.issueLink(admin, 'first', now);
    void this.mail?.send('company-password-link', { address: admin.email, name: admin.name }, { name: admin.name, email: admin.email, company: this.entities.get(admin.entityId).name, link, why: 'again', hours: COMPANY_FIRST_LINK_HOURS });
    return { ...viewOf(admin), ...(isSandbox() ? { link } : {}) };
  }

  /**
   * "FORGOT YOUR PASSWORD?" — a link to the login's own address, good for an hour and once. ONE ANSWER whatever was typed:
   * an address nobody holds, one taken away and one asked for a moment ago are told nothing different, so the door names no
   * login. The link is never handed back, not even in a sandbox: this door is open to anybody, and there the outbox shows
   * the email.
   */
  forgot(email: string, now: number = Date.now()): { ok: true } {
    const held = this.admins.get((email || '').trim().toLowerCase());
    const admin = held && !held.revokedAt ? held : undefined;
    if (!admin) return { ok: true };
    if (admin.link?.kind === 'forgot' && now - Date.parse(admin.link.sentAt) < COMPANY_FORGOT_AGAIN_MS) return { ok: true };
    const link = this.issueLink(admin, 'forgot', now);
    void this.mail?.send('company-password-link', { address: admin.email, name: admin.name }, { name: admin.name, email: admin.email, company: this.entities.get(admin.entityId).name, link, why: 'forgot', minutes: COMPANY_FORGOT_LINK_MINUTES });
    return { ok: true };
  }

  /** A FRESH LINK — from now the only one that works for this login. Only its fingerprint is kept. */
  private issueLink(admin: EntityAdmin, kind: PasswordLinkKind, now: number): string {
    const token = randomBytes(24).toString('base64url');
    const ms = kind === 'first' ? COMPANY_FIRST_LINK_HOURS * 60 * 60 * 1000 : COMPANY_FORGOT_LINK_MINUTES * 60 * 1000;
    admin.link = { hash: fingerprint(token), sentAt: new Date(now).toISOString(), until: new Date(now + ms).toISOString(), kind };
    this.admins.set(admin.email, admin);
    return `${appUrl('console')}#password=${token}`;
  }

  /** The login a link belongs to: not taken away, this very link, and inside its time. */
  private linked(token: string, now: number): EntityAdmin {
    const print = fingerprint((token || '').trim());
    const admin = [...this.admins.values()].find((a) => !a.revokedAt && a.link?.hash === print);
    if (!admin || Date.parse(admin.link!.until) <= now) throw new GlosError('WINDOW_EXPIRED', 'This link has been used, or it has lapsed. Ask for a new one with “Forgot your password?” on the sign-in screen.');
    return admin;
  }

  /** A password for a console that sets prices: long, and not one that is easy to guess. */
  private assertPassword(next: string, admin: EntityAdmin): void {
    if ((next ?? '').length < 10) throw new GlosError('VALIDATION_FAILED', 'A password for a console that sets prices needs at least 10 characters');
    if (passwordProblem(next, [admin.email, admin.name], 10) === 'guessable') throw new GlosError('PASSWORD_GUESSABLE', 'That password is too easy to guess. Avoid a common word with a number on the end, your own name or email address, only digits, and runs like 12345678 or qwerty.');
  }

  /**
   * A login taken away is kept under a key of its own, never under its address: the address is free for a new login, and
   * the old record cannot be written over the new one.
   */
  private shelve(admin: EntityAdmin): void {
    if (this.admins.get(admin.email)?.adminId === admin.adminId) this.admins.delete(admin.email);
    this.admins.set(goneKey(admin.adminId), admin);
  }

  /** Who administers this company. Never the salt or the hash, and never anybody else's company. */
  list(entityId: string): EntityAdminView[] {
    return [...this.admins.values()]
      .filter((a) => a.entityId === entityId && !a.revokedAt)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map(viewOf);
  }

  /**
   * Revoke a login. KEPT, not deleted: the record is what makes "who changed this rate in March" still
   * answerable after somebody leaves the company.
   */
  // 2026-12-09 — with no name given, the mail says who in its reader's language (weakness C). Where SeeBuyGet staff took it
  // away, `{ byStaff }` (the owner, S6): "SeeBuyGet staff" with the office of the country, never a name of staff.
  // 2026-12-09 (the owner, weakness 5) — `hand` is kept as `revokedBy`, read by SeeBuyGet staff only.
  revoke(entityId: string, adminId: string, by: DoneBy = said('lines.byCompanyAdministrator'), hand?: AdminHand): EntityAdminView {
    const admin = [...this.admins.values()].find((a) => a.adminId === adminId && a.entityId === entityId);
    if (!admin) throw new GlosError('NOT_FOUND', 'No such administrator for this company');
    // Taken away already: nothing is done, or said, a second time.
    if (admin.revokedAt) return viewOf(admin);
    admin.revokedAt = new Date().toISOString();
    if (hand) admin.revokedBy = handOf(hand);
    // 2026-12-25 — its link dies with it, and its address is free for a login made again (shelve).
    delete admin.link;
    this.shelve(admin);
    // Revoking a login used to leave its open sessions working for the rest of their ten hours.
    this.auth.revokeAll(adminKey(admin.adminId));
    const company = this.entities.get(admin.entityId).name;
    void this.mail?.send('access-removed', { address: admin.email, name: admin.name }, { email: admin.email, what: said('mail.access-removed.whatAdmin', { company }), when: admin.revokedAt!, ...(isByStaff(by) ? { byStaff: by.byStaff } : { removedBy: by }) });
    return viewOf(admin);
  }

  /**
   * 2026-12-09 — THE ADMINISTRATORS AS SEEBUYGET STAFF READ THEM (the owner, weakness 5): every login of the company, the ones
   * taken away too (newest last), with who made each and who took it away. For a staff door only — the company reads `list`.
   */
  listForStaff(entityId: string): EntityAdminView[] {
    // 2026-12-09 (w2-fleet 4) — the logins that work: those taken away grow with every one ever taken away, and are read a page at a
    // time from their own list (`takenAwayForStaff`), searched there.
    return [...this.admins.values()]
      .filter((a) => a.entityId === entityId && !a.revokedAt)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map(staffViewOf);
  }

  /**
   * 2026-12-09 — THE LOGINS TAKEN AWAY, AS SEEBUYGET STAFF READ THEM (w2-fleet 4; rule: every staff list is searched and paged): newest
   * taken away first, with who made each and who took it away, searched by name, address or either hand. For a staff door only.
   */
  takenAwayForStaff(entityId: string): EntityAdminView[] {
    return [...this.admins.values()]
      .filter((a) => a.entityId === entityId && a.revokedAt)
      .sort((a, b) => (b.revokedAt ?? '').localeCompare(a.revokedAt ?? ''))
      .map(staffViewOf);
  }

  /** One login as staff read it, with who made it and who took it away. For a staff door only. */
  staffViewOf(entityId: string, adminId: string): EntityAdminView | undefined {
    const admin = [...this.admins.values()].find((a) => a.adminId === adminId && a.entityId === entityId);
    return admin ? staffViewOf(admin) : undefined;
  }

  /** The name behind a token, for the audit trail. Absent for an operator, who has no account here. */
  // 2026-12-25 — a login taken away is kept under its own key (shelve): its name is still found, the last one taken away first.
  nameOf(email: string): string | undefined {
    const key = (email || '').trim().toLowerCase();
    const held = this.admins.get(key);
    if (held) return held.name;
    const gone = [...this.admins.values()].filter((a) => a.email === key).sort((a, b) => (b.revokedAt ?? '').localeCompare(a.revokedAt ?? ''));
    return gone[0]?.name;
  }

  private hash(password: string, salt: string): string {
    return scryptSync(password, salt, 64).toString('hex');
  }

  private verify(password: string, admin: EntityAdmin): boolean {
    const candidate = Buffer.from(this.hash(password || '', admin.salt), 'hex');
    const stored = Buffer.from(admin.hash, 'hex');
    return candidate.length === stored.length && timingSafeEqual(candidate, stored);
  }
}

function viewOf(a: EntityAdmin): EntityAdminView {
  return {
    adminId: a.adminId,
    email: a.email,
    name: a.name,
    entityId: a.entityId,
    createdAt: a.createdAt,
    ...(a.lastSeenAt ? { lastSeenAt: a.lastSeenAt } : {}),
    ...(a.revokedAt ? { revokedAt: a.revokedAt } : {}),
    // 2026-12-25 — a working login whose holder has not chosen a password of their own yet, and how long the link in their
    // email works: what the list offers "Send the link again" by. Never the link, and never its fingerprint.
    ...(!a.revokedAt && !a.passwordChangedAt ? { passwordNotChosen: true as const, ...(a.link ? { passwordLinkUntil: a.link.until } : {}) } : {}),
  };
}

/**
 * 2026-12-09 — the same, with who made the login and who took it away: SeeBuyGet staff's alone to read (the owner, weakness 5).
 * Built as its own function so the company's view (`viewOf`) cannot pick the names up by accident.
 */
function staffViewOf(a: EntityAdmin): EntityAdminView {
  return {
    ...viewOf(a),
    ...(a.createdBy ? { createdBy: handOf(a.createdBy) } : {}),
    ...(a.revokedBy ? { revokedBy: handOf(a.revokedBy) } : {}),
  };
}

/** What is kept of a link's token: enough to know it again, never enough to use it. */
function fingerprint(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** Where a login taken away is kept: by its own id, so its address is free again. */
function goneKey(adminId: string): string {
  return `gone:${adminId}`;
}

/** Who did it, as kept: the name, and `byStaff` only where it is true. */
function handOf(h: AdminHand): AdminHand {
  return { name: h.name, ...(h.byStaff ? { byStaff: true as const } : {}) };
}

/** The sign-out key of one administrator — their sessions share the company's DID, so the DID alone is too coarse. */
/** The key one administrator's sessions answer to — which says WHICH administrator a token belongs to. */
export function adminKey(adminId: string): string {
  return `entity-admin:${adminId}`;
}
