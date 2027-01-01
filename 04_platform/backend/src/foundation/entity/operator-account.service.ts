import { MailService } from '../mail/mail.service';
import { appUrl, formatWhen } from '../mail/mail.templates';
import { Injectable, Optional } from '@nestjs/common';
import { createHash, randomBytes, randomInt, scryptSync, timingSafeEqual } from 'crypto';
import { GlosError } from '../http/glos-error';
import { PersistentMap } from '../store/persistent-map';
import { AuthService } from '../auth/auth.service';
import { STAFF_KEY_PREFIX } from '../auth/setup-key';
import { PASSWORD_WORDS, PasswordTries, keptLocks, spendTime } from '../auth/password-tries';
import { passwordProblem } from '../auth/password-rules';
import { AccessToken } from '../auth/auth.types';
import { newTotpSecret, otpauthUri, verifyTotp } from '../auth/totp';
import { rolesOf, STAFF_ROLES, type StaffRole } from '../auth/staff-roles';
import { catalogueEntry } from '../countries/catalogue';
import { countryName, said, type SayValue } from '../../modules/pudo/notice-words/say';
import { refused } from '../../modules/pudo/notice-words/refuse';
import { EVERY_COUNTRY, countriesLine, countriesOf, holdsEvery, mayGrant, onlyNarrows, reaches } from '../auth/staff-countries';
import { FieldEncryption } from '../data-firewall/field-encryption.service';
import { isSandbox } from '../runtime/sandbox';
import { OperatorAccount, OperatorAccountView, StaffGivenBackView, StaffInvited, StaffProposal, StaffProposalView } from './entity.types';

/** Wrong authenticator codes in a row before that account's code is refused for a while. */
export const MAX_CODE_MISSES = 5;
const CODE_LOCK_MS = 15 * 60 * 1000;
/** A secret offered for setup and never confirmed is replaced after this long. */
const PENDING_MS = 15 * 60 * 1000;
/** A reset one member of staff asked for waits this long for a second. */
const RESET_WAIT_MS = 24 * 60 * 60 * 1000;
/** A staff account one member of staff asked for waits this many days for a second. */
export const STAFF_PROPOSAL_DAYS = 7;
const PROPOSAL_WAIT_MS = STAFF_PROPOSAL_DAYS * 24 * 60 * 60 * 1000;
/** The link a new member of staff is emailed to choose their password works this many hours, once. */
export const STAFF_WELCOME_HOURS = 48;
const WELCOME_MS = STAFF_WELCOME_HOURS * 60 * 60 * 1000;
/** 2027-01-01 — the six digits a colleague tells a new member of staff, typed wrong this often, close the link: a new one has a new code. */
export const MAX_JOIN_MISSES = 5;
/** What became of a new colleague is told to whoever asked for them for this many days, and then no more. */
const NEWCOMER_TOLD_MS = 7 * 24 * 60 * 60 * 1000;
/** 2026-12-25 — the link “Forgot your password?” sends a member of staff works for this many minutes, once. */
export const STAFF_FORGOT_LINK_MINUTES = 60;
/** …and asked for again within this long, nothing new is sent: the one just sent is still good. */
export const STAFF_FORGOT_AGAIN_MS = 2 * 60 * 1000;
/** The setup key takes a sign-in away this many hours after everybody on staff was told — unless one of them stops it. */
export const KEY_REMOVAL_WAIT_HOURS = 24;
const REMOVAL_WAIT_MS = KEY_REMOVAL_WAIT_HOURS * 60 * 60 * 1000;
/** Asked for and neither stopped nor finished, it is forgotten after a week: it has to be asked — and announced — again. */
const REMOVAL_KEPT_MS = 7 * 24 * 60 * 60 * 1000;
/** What the record says did it, where no member of staff did. */
export const SETUP_KEY = 'the setup key';
/** Who is acting on a request for a staff account: a member of staff with their own account, or the setup key. */
export type StaffOrKey = { operatorId: string } | { setupKey: true };

/** What an authenticator app needs: the secret to type, and the same thing as a URI for a QR code. */
export interface TwoStepSetup {
  secret: string;
  uri: string;
}

export type StaffLoginResult = (OperatorAccountView & { token: AccessToken }) | (OperatorAccountView & { setup: TwoStepSetup });

/**
 * TWO-STEP SIGN-IN IS REQUIRED of every member of staff outside a sandbox — the account reaches every country,
 * every company's money and soon other people's accounts, and a password alone is one phishing email from all of
 * it. In a sandbox it is offered and kept once set up (so the seeded staff and the scripts still sign in with a
 * password); `GLOS_STAFF_TWO_STEP=required` makes a sandbox behave like production.
 */
export function twoStepRequired(): boolean {
  return !isSandbox() || process.env.GLOS_STAFF_TWO_STEP === 'required';
}

/**
 * The people who work for the NETWORK — one account each.
 *
 * Until now network staff shared one operator key. It reaches everything and cannot say who is holding it, so the
 * console asked for a name beside it and said plainly that the name was not verified. That made every two-person
 * rule (switching a country on, verifying a company's papers) a rule about two TYPED names: one person with the key
 * could approve their own change by typing somebody else's name.
 *
 * An account here carries a name the network established when it was created, and the token carries that name —
 * so "a different person must approve this" is finally a statement about people. The shared key stays, for exactly
 * two jobs: creating the first of these accounts, and scripts. Outside a sandbox the two-person rules refuse it.
 *
 * Same bargain as a company's administrators (`EntityAdminService`): created by somebody who already has operator
 * rights, never signed up for; a generated password shown once; kept, not deleted, when revoked.
 *
 * And a second step (the user, 2026-10-03: a professional entrance): the password, then the six digits an
 * authenticator app shows. Set up the first time somebody signs in; lost, it is reset only by two OTHER members of
 * staff — the same two-person rule as everything else this console decides.
 *
 * A NEW ACCOUNT TAKES TWO OF THEM (2026-10-11). Until then any one member of staff could make another account alone
 * and was handed its first password. So whoever held ONE staff sign-in — a colleague, or a thief with a stolen
 * session — could make themselves a second person and approve their own decisions: a country switched on,
 * somebody's account moved to another phone number. Every two-person rule in the console rested on a door one
 * person could open. Now one member of staff ASKS for an account and a different one APPROVES it. The first
 * password was at first made at the approval and shown to the one who approved.
 *
 * NO FIRST PASSWORD, AND A SETUP KEY THAT CANNOT BECOME TWO PEOPLE (the user, the same day: "all of your 'not done'
 * should be wired in"). A password shown to the colleague who approved is a password that colleague holds: they could
 * sign in as the new person before handing it over. So there is none. The approval emails the new person a link, to
 * their own address and to nobody else, to choose a password themselves — once, for 48 hours.
 * And the setup key was still a way round every rule: it could take sign-ins away until one was left, and then add.
 * Outside a sandbox it now makes an account alone only while NOBODY can sign in; when exactly one person can, that
 * person asks and the setup key is the second; with two or more it adds nobody. And it takes no sign-in away without
 * everybody on staff being told and a day passing, in which any one of them can stop it — the way back when a sign-in
 * is truly lost, and no quiet way in for whoever finds the key.
 *
 * "FORGOT YOUR PASSWORD?" FOR STAFF (the owner, 2026-12-25: "Staff also get a forgot link"). Until then a member of staff
 * who forgot theirs had their sign-in taken away and made again by two colleagues. Now a link goes to the account's own
 * address: an hour, once, only its fingerprint kept. It changes the PASSWORD and nothing else: the authenticator's code
 * is still asked at the next sign-in, so a mailbox somebody else can read does not open the console by itself. Lost the
 * authenticator too, it is still two other members of staff who reset it.
 *
 * THE LINK ALONE NO LONGER MAKES ANYBODY A MEMBER OF STAFF (2027-01-01, found by walking it). It went to the address as it was typed,
 * and whoever read that mailbox chose the password and set up their own authenticator: one wrong letter, and a stranger held the
 * console. Now six digits are asked beside it, which a colleague who knows the person tells them by phone or face to face: the email
 * never carries them. And whoever comes in promises first, by typing their name, to keep what they see of people to themselves.
 * THE SETUP KEY IS THE SECOND PERSON WHERE NOBODY ELSE COULD BE, and no longer only for somebody alone on staff: with one
 * administrator and one colleague in support, nobody could ever be added again. It gives the key nothing it did not reach before: an
 * administrator takes colleagues away alone, and was then the only one.
 */
@Injectable()
export class OperatorAccountService {
  /** Keyed by the lower-cased email: one login per person. */
  private readonly accounts = new PersistentMap<string, OperatorAccount>('operator-accounts');
  /** Wrong passwords, counted against the address that was typed — the code from an authenticator has its own count. */
  private readonly tries = new PasswordTries(PASSWORD_WORDS, keptLocks('staff'));
  /** Accounts asked for. Beside the accounts, never among them: nothing here can sign in. */
  private readonly proposals = new PersistentMap<string, StaffProposal>('operator-account-proposals');

  /**
   * 2026-11-01 — the countries a staff account works in (`*` for every country), and those a request touches — the
   * countries asked for and, for a change, the ones held now; null when there is no such account or request.
   */
  accountCountries(operatorId: string): string[] | null {
    const account = [...this.accounts.values()].find((a) => a.operatorId === operatorId);
    return account ? heldCountries(account) : null;
  }

  proposalCountries(proposalId: string): string[] | null {
    const proposal = this.proposals.get(proposalId);
    if (!proposal) return null;
    const asked = proposal.countries ? countriesOf(proposal.countries) : [EVERY_COUNTRY];
    const now = proposal.operatorId ? (this.accountCountries(proposal.operatorId) ?? []) : [];
    return [...new Set([...asked, ...now])];
  }

  /**
   * A wrong password: counted, and answered — the fifth in a quarter of an hour locks the sign-in and tells its
   * holder. An address nobody holds, and one that was taken away, are counted and timed like any other.
   */
  private wrongPassword(key: string, account: OperatorAccount | undefined, password: string, now: number): GlosError {
    if (!account) spendTime(password);
    const { error, locked } = this.tries.wrong(key, now);
    if (locked && account) {
      void this.mail?.send('password-locked', { address: account.email, name: account.name }, { email: account.email, app: 'console', when: new Date(now).toISOString(), until: new Date(locked.until).toISOString(), recovery: 'self-link' });
    }
    return error;
  }

  constructor(
    private readonly auth: AuthService,
    @Optional() private readonly mail?: MailService,
    @Optional() private readonly crypt?: FieldEncryption,
  ) {}

  /**
   * Make a staff account ALONE, with the setup key. The password is generated here and returned exactly once, as
   * `temporaryPassword`: whoever holds the setup key is setting the installation up, and this is their own way in.
   *
   * Outside a sandbox that is allowed only while NOBODY can sign in — the first account, and the first again if every
   * sign-in is ever gone. With one member of staff, that member asks and the setup key approves (`approve`); with two
   * or more the setup key adds nobody. A sandbox is a laptop, where the seeder, the scripts and the tests make as
   * many as they need and the key is anybody's anyway. Whichever it is, everybody already on staff is told.
   */
  create(input: { email: string; name: string }, createdBy: string, now: number = Date.now()): OperatorAccountView & { temporaryPassword: string } {
    const asked = this.checked(input, now);
    if (!isSandbox() && this.signers().length >= 1) {
      throw new GlosError('FORBIDDEN', 'The setup key makes a staff account alone only while nobody can sign in. With one member of staff, that member asks for the account and the setup key approves it; with two or more, a second member of staff approves it.');
    }
    const staff = this.active();
    const password = randomBytes(9).toString('base64url');
    const account = this.make(asked, createdBy, now, undefined, password, [...STAFF_ROLES], [EVERY_COUNTRY]);
    void this.mail?.send('staff-account-added', { address: account.email, name: account.name }, { name: account.name, email: account.email, addedBy: createdBy });
    this.tell(
      staff,
      said('mail.staff-account-news.made.what', { name: asked.name, email: asked.email }),
      said('mail.staff-account-news.made.next'),
      now,
    );
    return { ...viewOf(account, now), temporaryPassword: password };
  }

  /**
   * ASK for a staff account. Nothing is made: nobody can sign in with it until a second, different person approves.
   * Every other member of staff is told at once — it is work for one of them, and it is the alarm when nobody they
   * know asked. Where nobody else on staff could be the second, the setup key is.
   */
  propose(input: { email: string; name: string; roles?: readonly string[]; countries?: readonly string[]; from?: string }, by: { operatorId: string }, now: number = Date.now()): StaffProposalView {
    const asker = this.byId(by.operatorId);
    const asked = this.checked(input, now);
    // Round 38 — the roles they are to hold, said when they are asked for: at least one.
    const roles = this.someRoles(input.roles);
    // 2026-11-01 — the countries they work in: said, or the asker's own; never more than the asker holds.
    const countries = input.countries === undefined ? heldCountries(asker) : this.someCountries(input.countries);
    this.assertMayGrant(asker, countries);
    this.assertLinkCanTravel();
    const proposal: StaffProposal = {
      proposalId: `spr_${randomBytes(8).toString('hex')}`,
      ...asked,
      askedBy: asker.name,
      askedById: asker.operatorId,
      askedAt: new Date(now).toISOString(),
      state: 'asked',
      roles,
      countries,
      ...(input.from?.trim() ? { from: input.from.trim() } : {}),
    };
    this.proposals.set(proposal.proposalId, proposal);
    this.tell(
      this.signers().filter((a) => a.operatorId !== asker.operatorId),
      said('mail.staff-account-news.asked.what', { asker: asker.name, name: asked.name, email: asked.email, roles: rolesSaid(roles), countries: countriesSaid(countries) }),
      said('mail.staff-account-news.asked.next', { asker: asker.name }),
      now,
    );
    return this.proposalView(proposal, asker.operatorId);
  }

  /**
   * The SECOND person says yes — never the one who asked. A member of staff; or the setup key, and then only for
   * somebody nobody else on staff could be the second for.
   *
   * NO PASSWORD IS MADE. The account cannot sign in until its holder has chosen one, by a link emailed to the
   * account's own address and to nobody else. Neither of the two who made the account ever holds a way into it.
   */
  async approve(proposalId: string, by: StaffOrKey, now: number = Date.now()): Promise<StaffInvited> {
    const proposal = this.pending(proposalId, now);
    if (proposal.kind === 'roles') return this.approveRoles(proposal, by, now);
    if (proposal.kind === 'countries') return this.approveCountries(proposal, by, now);
    const approvedBy = 'operatorId' in by ? this.secondFor(proposal, by.operatorId) : this.keyFor(proposal);
    // The second person, too, gives only countries they hold (the setup key, as the second for the only one on staff, follows the asker).
    if ('operatorId' in by) this.assertMayGrant(this.byId(by.operatorId), proposal.countries ? countriesOf(proposal.countries) : [EVERY_COUNTRY]);
    this.assertLinkCanTravel();
    const account = this.make(
      { email: proposal.email, name: proposal.name },
      proposal.askedBy,
      now,
      approvedBy,
      undefined,
      proposal.roles ? rolesOf(proposal.roles) : [...STAFF_ROLES],
      proposal.countries ? countriesOf(proposal.countries) : [EVERY_COUNTRY],
    );
    Object.assign(account, { proposalId: proposal.proposalId, askedById: proposal.askedById, ...(proposal.from ? { from: proposal.from } : {}) });
    Object.assign(proposal, { state: 'approved', decidedBy: approvedBy, decidedAt: new Date(now).toISOString(), operatorId: account.operatorId });
    this.proposals.set(proposal.proposalId, proposal);
    const welcome = await this.welcome(account, now);
    this.tell(
      this.active().filter((a) => a.operatorId === proposal.askedById),
      approvedBy === SETUP_KEY ? said('mail.staff-account-news.approvedByKey.what', { name: proposal.name, email: proposal.email }) : said('mail.staff-account-news.approved.what', { by: approvedBy, name: proposal.name, email: proposal.email }),
      said('mail.staff-account-news.approved.next', { name: proposal.name, hours: STAFF_WELCOME_HOURS }),
      now,
    );
    const { joinCode, ...rest } = welcome;
    // 2027-01-01 — the code is a colleague's to tell. The setup key is nobody in particular: outside a sandbox it is not handed one.
    return { ...viewOf(account, now), ...rest, ...('operatorId' in by || isSandbox() ? { joinCode } : {}) };
  }

  /**
   * Say no — any member of staff, and the one who asked taking it back. Somebody else's is declined with a reason,
   * and the one who asked is told it. The address is free to be asked for again.
   */
  decline(proposalId: string, by: { operatorId: string }, reason?: string, now: number = Date.now()): { ok: true } {
    const proposal = this.pending(proposalId, now);
    const who = this.byId(by.operatorId);
    const own = proposal.askedById === who.operatorId;
    // Round 38 — a change of somebody's roles is decided by others: they may not wave through their own, nor stop it.
    if (!own && proposal.kind === 'roles' && proposal.operatorId === who.operatorId) throw new GlosError('FORBIDDEN', OWN_ROLES);
    // 2026-11-01 — nor stop a change of their own countries.
    if (!own && proposal.kind === 'countries' && proposal.operatorId === who.operatorId) throw new GlosError('FORBIDDEN', OWN_COUNTRIES);
    const why = reason?.trim();
    if (!own && !why) throw new GlosError('FIELD_REQUIRED', 'Say why — the member of staff who asked is told', { field: 'reason' });
    this.close(proposal, who.name, why, now, who.operatorId);
    if (!own) {
      const roles = proposal.kind === 'roles' || proposal.kind === 'countries';
      this.tell(
        this.active().filter((a) => a.operatorId === proposal.askedById),
        roles
          ? said(proposal.kind === 'countries' ? 'mail.staff-account-news.declinedCountries.what' : 'mail.staff-account-news.declinedRoles.what', { who: who.name, name: proposal.name })
          : said('mail.staff-account-news.declinedAccount.what', { who: who.name, name: proposal.name, email: proposal.email }),
        said(roles ? 'mail.staff-account-news.declined.nextChanged' : 'mail.staff-account-news.declined.nextMade', { reason: (why as string).replace(/[.\s]+$/, '') }),
        now,
      );
    }
    return { ok: true };
  }

  /** The accounts asked for that still wait for a second person, oldest first. `mine` marks the reader's own. */
  waitingFor(readerId: string | undefined, now: number = Date.now()): StaffProposalView[] {
    return this.waiting(now).map((p) => this.proposalView(p, readerId));
  }

  /* ----------------------------------------------- choosing your own password, by a link -- */

  /**
   * WHOSE LINK IS THIS — what the console shows before a password is typed. A link that was used, has lapsed, was
   * replaced by a newer one or was made up all get one answer, which says nothing about any account.
   */
  welcomeFor(token: string, now: number = Date.now()): { email: string; name: string; first: boolean; code: boolean } {
    const account = this.linked(token, now);
    return { email: account.email, name: account.name, first: !account.hash, code: !account.hash && Boolean(account.joinCode) };
  }

  /**
   * They choose their own password, proven by the link they were emailed: a new member of staff their first one, somebody who
   * forgot theirs a new one. The link is spent by it — and only by it: a password that will not do is refused and the link
   * still works. A forgotten one replaced ends every open session, lifts a lock from wrong tries (the mailbox is the proof)
   * and is told to its holder; two-step sign-in stays exactly as it was.
   *
   * THE FIRST ONE takes two things more (2027-01-01): the six digits a colleague told them, which the email does not carry, and their
   * name under the promise to keep what they see here to themselves.
   */
  choosePassword(token: string, password: string, now: number = Date.now(), own: { code?: string; signedAs?: string } = {}): { ok: true; email: string } {
    const account = this.linked(token, now);
    const first = !account.hash;
    if (first) {
      this.checkJoinCode(account, own.code);
      if ((own.signedAs?.trim().length ?? 0) < 2) throw refused('FIELD_REQUIRED', said('refuse.staffWelcome.sign'), { field: 'signedAs' });
    }
    this.assertPassword(password, account);
    if (first) {
      account.promise = { name: own.signedAs!.trim(), at: new Date(now).toISOString() };
      delete account.joinCode;
    }
    account.salt = randomBytes(16).toString('hex');
    account.hash = this.hash(password, account.salt);
    account.passwordChangedAt = new Date(now).toISOString();
    delete account.welcome;
    delete account.reset;
    this.accounts.set(account.email, account);
    this.tries.forget(account.email);
    if (!first) {
      this.auth.revokeAll(operatorKey(account.operatorId));
      void this.mail?.send('password-changed', { address: account.email, name: account.name }, { email: account.email, when: account.passwordChangedAt, app: 'console', recovery: 'self-link' });
    }
    return { ok: true, email: account.email };
  }

  /**
   * 2026-12-25 — "FORGOT YOUR PASSWORD?" — a link to the account's own address, good for an hour and once. ONE ANSWER
   * whatever was typed: an address nobody holds, one taken away and one asked for a moment ago are told nothing different, so
   * the door names nobody on staff. The link is never handed back, not even in a sandbox: this door is open to anybody, and
   * there the outbox shows the email. Somebody who has not chosen their first password yet is sent that link again instead.
   */
  forgot(email: string, now: number = Date.now()): { ok: true } {
    const held = this.accounts.get((email || '').trim().toLowerCase());
    const account = held && !held.revokedAt ? held : undefined;
    const sentAt = account && (account.hash ? account.reset : account.welcome)?.sentAt;
    if (!account || (sentAt && now - Date.parse(sentAt) < STAFF_FORGOT_AGAIN_MS)) return { ok: true };
    // The code was guessed at: only a colleague sends a new link then, with a new code.
    if (!account.hash && joinCodeSpent(account)) return { ok: true };
    if (!account.hash) {
      void this.welcome(account, now);
      return { ok: true };
    }
    const token = randomBytes(24).toString('base64url');
    account.reset = { hash: fingerprint(token), sentAt: new Date(now).toISOString(), until: new Date(now + STAFF_FORGOT_LINK_MINUTES * 60 * 1000).toISOString() };
    this.accounts.set(account.email, account);
    void this.mail?.send('staff-password-link', { address: account.email, name: account.name }, { name: account.name, email: account.email, link: `${appUrl('console')}#welcome=${token}`, minutes: STAFF_FORGOT_LINK_MINUTES }, now);
    return { ok: true };
  }

  /**
   * Send the link again — a new one, and the old one stops working. For an account whose holder has not chosen a
   * password yet: the email did not arrive, or the two days passed. It goes to the account's own address, whoever asks.
   */
  async sendWelcome(operatorId: string, now: number = Date.now()): Promise<StaffInvited> {
    const account = this.byId(operatorId);
    if (account.hash) throw new GlosError('INVALID_STATE', `${account.name} has already chosen a password`);
    this.assertLinkCanTravel();
    return { ...viewOf(account, now), ...(await this.welcome(account, now)) };
  }

  /**
   * Sign in. The password first; then, for an account with two-step sign-in, the code its authenticator shows.
   *
   * An account WITHOUT it, where it is required, gets no token: it gets a secret to put in an authenticator app, and
   * signs in by sending the password again with the first code that app shows. That first code is what turns it on.
   */
  login(email: string, password: string, code?: string, now: number = Date.now()): StaffLoginResult {
    const key = (email || '').trim().toLowerCase();
    this.tries.check(key, now);
    const held = this.accounts.get(key);
    const account = held && !held.revokedAt ? held : undefined;
    // One answer for "no such person" and "wrong password", naming neither.
    if (!account || !this.verify(password, account)) throw this.wrongPassword(key, account, password, now);
    this.tries.forget(key);

    if (account.totpSecret) {
      this.checkCode(account, account.totpSecret, code, now);
    } else if (code?.trim() && account.totpPending) {
      // The first code from the app: it proves the secret arrived, and two-step sign-in is on from here.
      this.checkCode(account, account.totpPending.secret, code, now);
      this.enable(account, now);
    } else if (twoStepRequired()) {
      return { ...viewOf(account), setup: this.offer(account, now) };
    }

    if (!account.lastSeenAt) account.firstInAt = new Date(now).toISOString();
    account.lastSeenAt = new Date(now).toISOString();
    this.accounts.set(account.email, account);
    return {
      ...viewOf(account),
      token: this.auth.mintOperatorSession({ name: account.name, revocationKey: operatorKey(account.operatorId), staffRoles: heldRoles(account), staffCountries: heldCountries(account) }),
    };
  }

  /** Signed in already, and setting up two-step sign-in from Settings (a sandbox, where it is not forced at sign-in). */
  startTwoStep(operatorId: string, now: number = Date.now()): TwoStepSetup {
    const account = this.byId(operatorId);
    if (account.totpSecret) throw new GlosError('INVALID_STATE', 'Two-step sign-in is already on for this account');
    return this.offer(account, now);
  }

  /** The first code from the app turns it on. */
  confirmTwoStep(operatorId: string, code: string, now: number = Date.now()): OperatorAccountView {
    const account = this.byId(operatorId);
    if (account.totpSecret) throw new GlosError('INVALID_STATE', 'Two-step sign-in is already on for this account');
    if (!account.totpPending) throw new GlosError('INVALID_STATE', 'Start the set-up first — it shows the code to scan');
    this.checkCode(account, account.totpPending.secret, code, now);
    this.enable(account, now);
    this.accounts.set(account.email, account);
    return viewOf(account);
  }

  /**
   * A member of staff lost their authenticator. TWO OTHER members of staff reset it: the first asks, a second —
   * neither of them the person concerned — completes it. Their sessions end and the next sign-in sets it up again.
   * Asked for by somebody signed in with their own account: the shared key cannot tell two people apart.
   */
  resetTwoStep(targetId: string, by: { operatorId: string; name: string }, now: number = Date.now()): OperatorAccountView {
    const account = this.byId(targetId);
    if (by.operatorId === account.operatorId) throw new GlosError('FORBIDDEN', 'Two other members of staff reset your two-step sign-in — not you');
    if (!account.totpSecret) throw new GlosError('INVALID_STATE', `${account.name} has no two-step sign-in to reset`);
    const asked = account.totpReset && now - Date.parse(account.totpReset.at) < RESET_WAIT_MS ? account.totpReset : undefined;
    if (!asked) {
      account.totpReset = { by: by.name, byId: by.operatorId, at: new Date(now).toISOString() };
      this.accounts.set(account.email, account);
      return viewOf(account, now);
    }
    if (asked.byId === by.operatorId) throw new GlosError('CONFLICT', 'A different member of staff must approve the reset you asked for');
    delete account.totpSecret;
    delete account.totpEnabledAt;
    delete account.totpLastStep;
    delete account.totpPending;
    delete account.totpReset;
    account.totpMisses = 0;
    delete account.totpLockedUntil;
    this.accounts.set(account.email, account);
    this.auth.revokeAll(operatorKey(account.operatorId));
    void this.mail?.send(
      'staff-two-step',
      { address: account.email, name: account.name },
      { name: account.name, what: said('mail.staff-two-step.what', { first: asked.by, second: by.name }), next: said('mail.staff-two-step.next'), when: new Date(now).toISOString() },
    );
    return viewOf(account);
  }

  /** Change your own password, proven with the current one. Your other sessions end; nobody else's do. */
  changePassword(email: string, current: string, next: string): { ok: true } {
    const key = (email || '').trim().toLowerCase();
    this.tries.check(key);
    const held = this.accounts.get(key);
    const account = held && !held.revokedAt ? held : undefined;
    if (!account || !this.verify(current, account)) throw this.wrongPassword(key, account, current, Date.now());
    this.tries.forget(key);
    this.assertPassword(next, account);
    if (current === next) throw new GlosError('VALIDATION_FAILED', 'Choose a password different from the current one');
    account.salt = randomBytes(16).toString('hex');
    account.hash = this.hash(next, account.salt);
    account.passwordChangedAt = new Date().toISOString();
    // A link still out is for a password that is no longer the one: it stops working.
    delete account.reset;
    this.accounts.set(account.email, account);
    this.auth.revokeAll(operatorKey(account.operatorId));
    void this.mail?.send('password-changed', { address: account.email, name: account.name }, { email: account.email, when: account.passwordChangedAt!, app: 'console', recovery: 'self-link' });
    return { ok: true };
  }

  /**
   * 2026-12-05 — WHO ON STAFF CAN BE TOLD what waits (staff-notice.service.ts): everybody who can sign in, with the roles and
   * countries that decide what is theirs, and the address an escalation is emailed to. Never a hash or a secret.
   */
  onStaff(): Array<{ operatorId: string; name: string; email: string; roles: StaffRole[]; countries: string[] }> {
    return this.signers().map((a) => ({ operatorId: a.operatorId, name: a.name, email: a.email, roles: heldRoles(a), countries: heldCountries(a) }));
  }

  /**
   * 2026-12-05 — the requests waiting for a second member of staff, for staff notices: the countries they touch (asked for,
   * and held now), who asked (`first`), and for a change of an account, whose (`about`): neither is told of it.
   */
  staffWaiting(now: number = Date.now()): Array<{ proposalId: string; countries: string[]; first: { name: string; key: string }; about?: { name: string; key: string } }> {
    return this.waiting(now).map((p) => {
      const about = p.kind && p.operatorId ? [...this.accounts.values()].find((a) => a.operatorId === p.operatorId) : undefined;
      return {
        proposalId: p.proposalId,
        countries: this.proposalCountries(p.proposalId) ?? [],
        first: { name: p.askedBy, key: operatorKey(p.askedById) },
        ...(about ? { about: { name: about.name, key: operatorKey(about.operatorId) } } : {}),
      };
    });
  }

  /**
   * 2027-01-01 — WHAT BECAME OF A NEW COLLEAGUE, for whoever asked for them (staff-notice.service.ts): given back; decided on by nobody
   * within the week (`unanswered`: the request was gone from the list, and that was all); approved, so that the
   * code waits to be told; the link's two days gone by and nobody came in; the code typed wrong until the link closed; or in. An email
   * said the first two, and nobody was told of the rest.
   */
  newcomers(now: number = Date.now()): Array<{ id: string; opens: string; became: 'declined' | 'unanswered' | 'approved' | 'lapsed' | 'guessed' | 'in'; countries: string[]; staffId: string }> {
    const fresh = (at: string | undefined) => Boolean(at && now - Date.parse(at) < NEWCOMER_TOLD_MS);
    const back = [...this.proposals.values()]
      .filter((p) => !p.kind && fresh(cameBack(p, now)) && (givenBack(p) || !this.settledSince(p)))
      .map((p) => {
        const became = givenBack(p) ? ('declined' as const) : ('unanswered' as const);
        return { id: `${p.proposalId}:${became}`, opens: p.proposalId, became, countries: countriesOf(p.countries ?? [EVERY_COUNTRY]), staffId: p.askedById };
      });
    const made = this.active().flatMap((a) => {
      if (!a.askedById || !a.proposalId) return [];
      const told = (became: 'approved' | 'lapsed' | 'guessed' | 'in', at: string) => [{ id: `${a.operatorId}:${became}:${at}`, opens: a.proposalId!, became, countries: heldCountries(a), staffId: a.askedById! }];
      if (a.hash) return fresh(a.firstInAt) ? told('in', a.firstInAt!) : [];
      if (!a.welcome) return [];
      if (joinCodeSpent(a)) return told('guessed', a.welcome.sentAt);
      return Date.parse(a.welcome.until) <= now ? told('lapsed', a.welcome.until) : told('approved', a.createdAt);
    });
    return [...back, ...made];
  }

  /** 2026-12-14 — members of staff whose sign-in was taken away, and since when: what is kept of them is deleted in time (training). */
  departed(): Array<{ key: string; revokedAt: string }> {
    return [...this.accounts.values()].filter((a) => a.revokedAt).map((a) => ({ key: operatorKey(a.operatorId), revokedAt: a.revokedAt! }));
  }

  /** Every staff account still able to sign in, oldest first. Never a salt, a hash or a secret. */
  list(now: number = Date.now()): OperatorAccountView[] {
    // Not `.map(viewOf)`: that hands the row's position to the view as its clock, and a reset that lapsed a week ago
    // read as still asked for.
    return this.active()
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((a) => viewOf(a, now));
  }

  /**
   * 2027-01-01 — the list as a member of staff who keeps it reads it: with who asked for each and who approved it, who they are to us,
   * and, until they chose a password, the code to tell them. The setup key reads the plain list, and nobody reads this about themselves.
   */
  listForStaff(now: number = Date.now()): OperatorAccountView[] {
    const by = new Map(this.active().map((a) => [a.operatorId, a]));
    return this.list(now).map((v) => {
      const a = by.get(v.operatorId)!;
      return {
        ...v,
        askedBy: a.createdBy,
        ...(a.approvedBy ? { approvedBy: a.approvedBy } : {}),
        ...(a.from ? { from: a.from } : {}),
        ...(!a.hash && a.welcome ? { passwordLinkSentAt: a.welcome.sentAt } : {}),
        ...(!a.hash && a.joinCode ? (joinCodeSpent(a) ? { joinCodeSpent: true } : { joinCode: this.open(a.joinCode.code) }) : {}),
      };
    });
  }

  /** That address was asked for again since, or is on staff by now: nothing is left to go on with. */
  private settledSince(p: StaffProposal): boolean {
    return [...this.proposals.values()].some((x) => !x.kind && x.email === p.email && x.askedAt > p.askedAt) || this.active().some((a) => a.email === p.email);
  }

  /** 2027-01-01 — what the reader asked for that came back to them in the last week: given back, or decided on by nobody. */
  givenBackTo(readerId: string | undefined, now: number = Date.now()): StaffGivenBackView[] {
    if (!readerId) return [];
    return [...this.proposals.values()]
      .flatMap((p) => {
        const at = !p.kind && p.askedById === readerId ? cameBack(p, now) : undefined;
        return at && now - Date.parse(at) < NEWCOMER_TOLD_MS && !this.settledSince(p) ? [{ p, at }] : [];
      })
      .sort((a, b) => b.at.localeCompare(a.at))
      .map(({ p, at }) => ({ proposalId: p.proposalId, email: p.email, name: p.name, roles: rolesOf(p.roles), countries: countriesOf(p.countries ?? [EVERY_COUNTRY]), ...(p.from ? { from: p.from } : {}), ...(givenBack(p) ? { by: p.decidedBy!, why: p.reason ?? '' } : {}), at }));
  }

  /** 2027-01-01 — somebody who was on staff before the promise was asked at the door makes it from Settings. Made once. */
  promise(operatorId: string, name: string, now: number = Date.now()): OperatorAccountView {
    const account = this.byId(operatorId);
    if ((name ?? '').trim().length < 2) throw refused('FIELD_REQUIRED', said('refuse.staffWelcome.sign'), { field: 'name' });
    if (!account.promise) {
      account.promise = { name: name.trim(), at: new Date(now).toISOString() };
      this.accounts.set(account.email, account);
    }
    return viewOf(account, now);
  }

  /** One account, as the console shows it — what the signed-in person's own Settings reads. */
  view(operatorId: string): OperatorAccountView {
    return viewOf(this.byId(operatorId));
  }

  /** Take a login away, and end its open sessions at once. KEPT: the decisions it made still need a name. */
  revoke(operatorId: string, by: string, now: number = Date.now()): OperatorAccountView {
    const account = [...this.accounts.values()].find((a) => a.operatorId === operatorId);
    if (!account) throw new GlosError('NOT_FOUND', 'No such staff account');
    if (account.revokedAt) return viewOf(account, now);
    Object.assign(account, { revokedAt: new Date(now).toISOString(), revokedBy: by });
    this.accounts.set(account.email, account);
    this.auth.revokeAll(operatorKey(account.operatorId));
    // What they asked for goes with them: an account asked for from a sign-in that had to be taken away is not one
    // for a colleague to approve in good faith a day later.
    for (const p of this.waiting(now)) {
      if (p.askedById === operatorId) this.close(p, by, 'The member of staff who asked no longer has a sign-in.', now);
    }
    void this.mail?.send('access-removed', { address: account.email, name: account.name }, { email: account.email, what: said('mail.access-removed.whatStaff'), removedBy: by, when: account.revokedAt! });
    return viewOf(account);
  }

  /**
   * THE SETUP KEY TAKES A SIGN-IN AWAY — announced, and a day later.
   *
   * A member of staff takes a colleague's sign-in away at once: a sign-in in the wrong hands must not wait. The setup
   * key is nobody in particular, and whoever holds it could otherwise empty the staff list and start again as two
   * people. So outside a sandbox its first asking only ANNOUNCES it: everybody on staff is told, the one concerned
   * included, and any one of them can stop it. A day later, not stopped, the key can finish. That is the way back when
   * a sign-in is truly lost — somebody alone on staff who lost their phone — and it is no quiet way in.
   */
  removeByKey(operatorId: string, now: number = Date.now()): OperatorAccountView {
    if (isSandbox()) return this.revoke(operatorId, SETUP_KEY, now);
    const account = this.byId(operatorId);
    const asked = account.removal && now - Date.parse(account.removal.askedAt) < REMOVAL_KEPT_MS ? account.removal : undefined;
    if (!asked) {
      account.removal = { askedAt: new Date(now).toISOString() };
      this.accounts.set(account.email, account);
      this.tell(
        this.active(),
        said('mail.staff-account-news.removalAsked.what', { name: account.name, email: account.email }),
        said('mail.staff-account-news.removalAsked.next', { hours: KEY_REMOVAL_WAIT_HOURS }),
        now,
      );
      return viewOf(account, now);
    }
    const from = Date.parse(asked.askedAt) + REMOVAL_WAIT_MS;
    if (now < from) {
      throw new GlosError('INVALID_STATE', `Everybody on staff has been told. The setup key can finish this from ${formatWhen(new Date(from).toISOString())}, unless a member of staff stops it first`);
    }
    delete account.removal;
    return this.revoke(operatorId, SETUP_KEY, now);
  }

  /** Any member of staff — the one concerned included — stops what the setup key asked for. Everybody else is told. */
  stopRemoval(operatorId: string, by: { operatorId: string }, now: number = Date.now()): OperatorAccountView {
    const who = this.byId(by.operatorId);
    const account = this.byId(operatorId);
    if (!account.removal) throw new GlosError('INVALID_STATE', `Nobody asked to take the sign-in of ${account.name} away`);
    delete account.removal;
    this.accounts.set(account.email, account);
    this.tell(
      this.active().filter((a) => a.operatorId !== who.operatorId),
      said('mail.staff-account-news.removalStopped.what', { who: who.name, name: account.name }),
      said('mail.staff-account-news.removalStopped.next'),
      now,
    );
    return viewOf(account, now);
  }

  /* ------------------------------------------------------------------ internals -- */

  /** Every account that has not been taken away — whether or not its holder has chosen a password yet. */
  private active(): OperatorAccount[] {
    return [...this.accounts.values()].filter((a) => !a.revokedAt);
  }

  /** Everybody who CAN SIGN IN: not taken away, and with a password. Who counts as "on staff" for every rule of two. */
  private signers(): OperatorAccount[] {
    return this.active().filter((a) => Boolean(a.hash));
  }

  /**
   * Is there NOBODY on staff who could be their second: no other who can sign in, holds administration and works in these countries?
   * 2027-01-01 — it was "the only one able to sign in": one colleague with support alone, and the setup key no longer helped either.
   */
  private nobodyElseCould(askedById: string, countries: readonly string[] | undefined): boolean {
    const signers = this.signers();
    const asked = countries ? countriesOf(countries) : [EVERY_COUNTRY];
    return signers.some((a) => a.operatorId === askedById) && !signers.some((a) => a.operatorId !== askedById && heldRoles(a).includes('admin') && mayGrant(heldCountries(a), asked));
  }

  /** The second person, when it is a member of staff: anybody on staff but the one who asked. Their name, for the record. */
  private secondFor(proposal: StaffProposal, operatorId: string): string {
    const approver = this.byId(operatorId);
    if (proposal.askedById === approver.operatorId) throw new GlosError('CONFLICT', 'A second member of staff has to approve — not the one who asked');
    return approver.name;
  }

  /** The second person, when it is the SETUP KEY: only where nobody else on staff could be it. */
  private keyFor(proposal: StaffProposal): string {
    if (!this.nobodyElseCould(proposal.askedById, proposal.countries)) {
      throw new GlosError('FORBIDDEN', 'A second member of staff approves this. The setup key approves only where nobody else on staff could: nobody who holds administration and works in the countries asked for.');
    }
    return SETUP_KEY;
  }

  /**
   * Outside a sandbox the link to choose a password goes by email and in no other way. With no email leaving the
   * server, that is said before anything is asked for or made — not found out by a new colleague waiting for it.
   */
  private assertLinkCanTravel(): void {
    if (isSandbox() || this.mail?.connection().sends) return;
    throw new GlosError('INVALID_STATE', 'No email leaves this server yet, and a new member of staff is sent the link to choose their password by email and in no other way. Set email up first: Connections shows what is missing.');
  }

  /** A password for a console with operator rights: long, and not one that is easy to guess. */
  private assertPassword(next: string, account: OperatorAccount): void {
    if ((next ?? '').length < 10) throw new GlosError('VALIDATION_FAILED', 'A password for a console with operator rights needs at least 10 characters');
    if (passwordProblem(next, [account.email, account.name], 10) === 'guessable') throw new GlosError('PASSWORD_GUESSABLE', 'That password is too easy to guess. Avoid a common word with a number on the end, your own name or email address, only digits, and runs like 12345678 or qwerty.');
  }

  /**
   * A FRESH LINK to choose a password — from now the only one that works — emailed to the account's own address and to
   * nobody else. Only its fingerprint is kept. In a sandbox, where no email leaves, the link is handed back as well.
   */
  private async welcome(account: OperatorAccount, now: number): Promise<{ sent: boolean; link?: string; passwordLinkUntil: string; joinCode: string }> {
    // The code stays the same while it was not guessed at: told once, a link sent again does not make it wrong.
    if (!account.joinCode || joinCodeSpent(account)) account.joinCode = { code: this.seal(String(randomInt(0, 1_000_000)).padStart(6, '0')), misses: 0 };
    const token = randomBytes(24).toString('base64url');
    const until = new Date(now + WELCOME_MS).toISOString();
    account.welcome = { hash: fingerprint(token), sentAt: new Date(now).toISOString(), until };
    this.accounts.set(account.email, account);
    const link = `${appUrl('console')}#welcome=${token}`;
    const addedBy = account.approvedBy ? `${account.createdBy} and ${account.approvedBy}` : account.createdBy;
    const sent = (await this.mail?.send('staff-account-welcome', { address: account.email, name: account.name }, { name: account.name, email: account.email, addedBy, link, hours: STAFF_WELCOME_HOURS }, now)) ?? false;
    return { sent, passwordLinkUntil: until, joinCode: this.open(account.joinCode.code), ...(isSandbox() ? { link } : {}) };
  }

  /** The six digits a colleague told them. Wrong five times, the link is closed: whoever guesses does not know who gave them out. */
  private checkJoinCode(account: OperatorAccount, typed: string | undefined): void {
    if (!account.joinCode) return;
    const code = (typed ?? '').replace(/\D/g, '');
    if (!code) throw refused('FIELD_REQUIRED', said('refuse.staffWelcome.typeTheCode'), { field: 'code' });
    if (code === this.open(account.joinCode.code)) return;
    account.joinCode = { ...account.joinCode, misses: account.joinCode.misses + 1 };
    this.accounts.set(account.email, account);
    if (joinCodeSpent(account)) throw refused('INVALID_STATE', said('refuse.staffWelcome.codeSpent'));
    throw refused('AUTH_FAILED', said('refuse.staffWelcome.notRight', { left: MAX_JOIN_MISSES - account.joinCode.misses }), { field: 'code' });
  }

  /**
   * The account a link belongs to: not taken away, this very link — the first password's, or a forgotten one's — and inside
   * its time. (A link is forgotten the moment a password is chosen by it.)
   */
  private linked(token: string, now: number): OperatorAccount {
    const print = fingerprint((token || '').trim());
    for (const account of this.active()) {
      const link = [account.welcome, account.reset].find((l) => l?.hash === print);
      if (!link || Date.parse(link.until) <= now) continue;
      if (!account.hash && joinCodeSpent(account)) throw refused('INVALID_STATE', said('refuse.staffWelcome.codeSpent'));
      return account;
    }
    throw new GlosError('WINDOW_EXPIRED', 'This link has been used, or it has lapsed. Ask for a new one with “Forgot your password?” on the sign-in screen.');
  }

  private proposalView(p: StaffProposal, readerId: string | undefined): StaffProposalView {
    return {
      proposalId: p.proposalId,
      email: p.email,
      name: p.name,
      askedBy: p.askedBy,
      askedAt: p.askedAt,
      until: new Date(Date.parse(p.askedAt) + PROPOSAL_WAIT_MS).toISOString(),
      mine: p.askedById === readerId,
      forSetupKey: p.kind === 'roles' || p.kind === 'countries' ? false : this.nobodyElseCould(p.askedById, p.countries),
      roles: p.roles ? rolesOf(p.roles) : [...STAFF_ROLES],
      countries: p.countries ? countriesOf(p.countries) : [EVERY_COUNTRY],
      ...(p.kind ? { kind: p.kind } : {}),
      ...(p.from ? { from: p.from } : {}),
      ...(p.kind === 'roles' && p.operatorId ? { operatorId: p.operatorId, rolesNow: this.rolesNow(p.operatorId), aboutYou: p.operatorId === readerId } : {}),
      ...(p.kind === 'countries' && p.operatorId ? { operatorId: p.operatorId, countriesNow: this.countriesNow(p.operatorId), aboutYou: p.operatorId === readerId } : {}),
    };
  }

  /**
   * Round 38 — ASK THAT A MEMBER OF STAFF HOLD OTHER ROLES (the user: "Four roles"). Nothing changes until a second member
   * of staff approves: who holds the money or the administration of the network is a decision two people make, as an
   * account is. Everybody on staff is told. One waiting at a time for a person.
   */
  proposeRoles(operatorId: string, roles: readonly string[], by: { operatorId: string }, now: number = Date.now()): StaffProposalView {
    const asker = this.byId(by.operatorId);
    const target = this.byId(operatorId);
    if (target.revokedAt) throw new GlosError('INVALID_STATE', `${target.name}'s sign-in was taken away: there are no roles to change`);
    const next = this.someRoles(roles);
    if (next.join() === heldRoles(target).join()) throw new GlosError('VALIDATION_FAILED', `${target.name} holds ${rolesLine(next)} already`);
    const waiting = this.waiting(now).find((p) => p.kind === 'roles' && p.operatorId === target.operatorId);
    if (waiting) throw new GlosError('CONFLICT', `${waiting.askedBy} already asked to change ${target.name}'s roles. A second person approves or declines that one first`);
    const proposal: StaffProposal = {
      proposalId: `spr_${randomBytes(8).toString('hex')}`,
      email: target.email,
      name: target.name,
      askedBy: asker.name,
      askedById: asker.operatorId,
      askedAt: new Date(now).toISOString(),
      state: 'asked',
      kind: 'roles',
      operatorId: target.operatorId,
      roles: next,
    };
    this.proposals.set(proposal.proposalId, proposal);
    this.tell(
      this.signers().filter((a) => a.operatorId !== asker.operatorId),
      said('mail.staff-account-news.rolesAsked.what', { asker: asker.name, name: target.name, roles: rolesSaid(next), before: rolesSaid(heldRoles(target)) }),
      said('mail.staff-account-news.rolesAsked.next', { asker: asker.name }),
      now,
    );
    return this.proposalView(proposal, asker.operatorId);
  }

  /** The second person approves a change of roles — never the one who asked, and never the setup key. The person is signed out. */
  private approveRoles(proposal: StaffProposal, by: StaffOrKey, now: number): StaffInvited {
    if (!('operatorId' in by)) throw new GlosError('FORBIDDEN', 'A change of roles is approved by a second member of staff, never by the setup key');
    if (by.operatorId === proposal.operatorId) throw new GlosError('FORBIDDEN', OWN_ROLES);
    const approvedBy = this.secondFor(proposal, by.operatorId);
    const target = this.byId(proposal.operatorId!);
    const before = heldRoles(target);
    target.roles = rolesOf(proposal.roles);
    this.accounts.set(target.email, target);
    Object.assign(proposal, { state: 'approved', decidedBy: approvedBy, decidedAt: new Date(now).toISOString() });
    this.proposals.set(proposal.proposalId, proposal);
    // Signed out: the token they hold says the roles they had. Their next sign-in carries the new ones.
    this.auth.revokeAll(operatorKey(target.operatorId));
    this.tell(
      this.active().filter((a) => a.operatorId === target.operatorId || a.operatorId === proposal.askedById),
      said('mail.staff-account-news.rolesChanged.what', { name: target.name, roles: rolesSaid(heldRoles(target)), before: rolesSaid(before), askedBy: proposal.askedBy, approvedBy }),
      said('mail.staff-account-news.rolesChanged.next', { name: target.name }),
      now,
    );
    return { ...viewOf(target, now), sent: true };
  }

  /**
   * 2026-11-01 — ASK THAT A MEMBER OF STAFF WORK IN OTHER COUNTRIES (the owner: "those assigned to a country can not login
   * to any other country without the right credentials"). Nothing changes until a second member of staff approves; both
   * give only countries they hold themselves, and every country only from every country. Everybody on staff is told.
   */
  proposeCountries(operatorId: string, countries: readonly string[], by: { operatorId: string }, now: number = Date.now()): StaffProposalView {
    const asker = this.byId(by.operatorId);
    const target = this.byId(operatorId);
    if (target.revokedAt) throw new GlosError('INVALID_STATE', `${target.name}'s sign-in was taken away: there are no countries to change`);
    const next = this.someCountries(countries);
    this.assertMayGrant(asker, next);
    if (next.join() === heldCountries(target).join()) throw new GlosError('VALIDATION_FAILED', `${target.name} works in ${countriesLine(next)} already`);
    const waiting = this.waiting(now).find((p) => p.kind === 'countries' && p.operatorId === target.operatorId);
    if (waiting) throw new GlosError('CONFLICT', `${waiting.askedBy} already asked to change ${target.name}'s countries. A second person approves or declines that one first`);
    const proposal: StaffProposal = {
      proposalId: `spr_${randomBytes(8).toString('hex')}`,
      email: target.email,
      name: target.name,
      askedBy: asker.name,
      askedById: asker.operatorId,
      askedAt: new Date(now).toISOString(),
      state: 'asked',
      kind: 'countries',
      operatorId: target.operatorId,
      roles: heldRoles(target),
      countries: next,
    };
    this.proposals.set(proposal.proposalId, proposal);
    this.tell(
      this.signers().filter((a) => a.operatorId !== asker.operatorId),
      said('mail.staff-account-news.countriesAsked.what', { asker: asker.name, name: target.name, countries: countriesSaid(next), before: countriesSaid(heldCountries(target)) }),
      said('mail.staff-account-news.countriesAsked.next', { asker: asker.name }),
      now,
    );
    return this.proposalView(proposal, asker.operatorId);
  }

  /**
   * The second person approves a change of countries — never the one who asked, and never the setup key. The person
   * themselves may be the second ONLY to a change that takes countries away (a narrower reach is never a way in, and with
   * two on staff there is nobody else); one that adds a country is somebody else's to approve. They are signed out.
   */
  private approveCountries(proposal: StaffProposal, by: StaffOrKey, now: number): StaffInvited {
    if (!('operatorId' in by)) throw new GlosError('FORBIDDEN', 'A change of countries is approved by a second member of staff, never by the setup key');
    const target = this.byId(proposal.operatorId!);
    const before = heldCountries(target);
    const next = countriesOf(proposal.countries);
    if (by.operatorId === target.operatorId && !onlyNarrows(before, next)) throw new GlosError('FORBIDDEN', OWN_COUNTRIES);
    const approvedBy = this.secondFor(proposal, by.operatorId);
    this.assertMayGrant(this.byId(by.operatorId), next);
    target.countries = next;
    this.accounts.set(target.email, target);
    Object.assign(proposal, { state: 'approved', decidedBy: approvedBy, decidedAt: new Date(now).toISOString() });
    this.proposals.set(proposal.proposalId, proposal);
    // Signed out: the token they hold says the countries they had. Their next sign-in carries the new ones.
    this.auth.revokeAll(operatorKey(target.operatorId));
    this.tell(
      this.active().filter((a) => a.operatorId === target.operatorId || a.operatorId === proposal.askedById),
      said('mail.staff-account-news.countriesChanged.what', { name: target.name, countries: countriesSaid(next), before: countriesSaid(before), askedBy: proposal.askedBy, approvedBy }),
      said('mail.staff-account-news.countriesChanged.next', { name: target.name }),
      now,
    );
    return { ...viewOf(target, now), sent: true };
  }

  /** The countries a person works in now, for a change of countries to be read beside. */
  private countriesNow(operatorId: string): string[] {
    try {
      return heldCountries(this.byId(operatorId));
    } catch {
      return [];
    }
  }

  /** Countries as asked: catalogued codes, or every country — at least one. */
  private someCountries(raw: readonly unknown[] | undefined): string[] {
    const countries = countriesOf(raw);
    if (!countries.length) throw new GlosError('VALIDATION_FAILED', 'Say which countries they work in — at least one', { field: 'countries' });
    return countries;
  }

  /** Nobody gives a country they do not hold — and every country only somebody who holds every country. */
  private assertMayGrant(giver: OperatorAccount, countries: readonly string[]): void {
    if (!mayGrant(heldCountries(giver), countries)) {
      throw new GlosError('FORBIDDEN', `${giver.name} works in ${countriesLine(heldCountries(giver))}, and gives only countries they work in themselves — every country only somebody who holds every country`);
    }
  }

  /** The roles a person holds now, for a change of roles to be read beside. */
  private rolesNow(operatorId: string): StaffRole[] {
    try {
      return heldRoles(this.byId(operatorId));
    } catch {
      return [];
    }
  }

  /** Roles as asked: known ones, at least one. */
  private someRoles(raw: readonly unknown[] | undefined): StaffRole[] {
    const roles = rolesOf(raw);
    if (!roles.length) throw new GlosError('VALIDATION_FAILED', 'Say which roles they hold: support, vetting, money or administration — at least one', { field: 'roles' });
    return roles;
  }

  /** What was typed, tidied — and refused when that address has an account, or one already asked for and waiting. */
  private checked(input: { email: string; name: string }, now: number): { email: string; name: string } {
    const email = (input.email || '').trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) throw new GlosError('VALIDATION_FAILED', 'Network staff need a real email address to sign in with');
    const name = input.name?.trim();
    if (!name) throw new GlosError('VALIDATION_FAILED', 'Say who this is — every decision they make is recorded against this name');
    // A sign-in that was taken away leaves its address free: the person may come back, and somebody locked out gets a new one.
    const held = this.accounts.get(email);
    if (held && !held.revokedAt) throw new GlosError('CONFLICT', `${email} already has a staff account`);
    const waiting = this.waiting(now).find((p) => p.email === email);
    if (waiting) throw new GlosError('CONFLICT', `${waiting.askedBy} already asked for a staff account for ${email}. A second person approves or declines that one first`);
    return { email, name };
  }

  /**
   * THE ACT: a staff account. With `password` it can sign in at once (the setup key's own first account); without, it
   * cannot until its holder has chosen one by the link emailed to them.
   */
  private make(asked: { email: string; name: string }, createdBy: string, now: number, approvedBy?: string, password?: string, roles: StaffRole[] = [], countries: string[] = [EVERY_COUNTRY]): OperatorAccount {
    // The record of a sign-in that was taken away is KEPT — its decisions still need its name — beside the address it
    // gives up, never under it.
    const old = this.accounts.get(asked.email);
    if (old) {
      this.accounts.delete(asked.email);
      this.accounts.set(`${old.email}#${old.operatorId}`, old);
    }
    const salt = password ? randomBytes(16).toString('hex') : '';
    const account: OperatorAccount = {
      operatorId: `opr_${randomBytes(8).toString('hex')}`,
      email: asked.email,
      name: asked.name,
      salt,
      hash: password ? this.hash(password, salt) : '',
      createdAt: new Date(now).toISOString(),
      createdBy,
      ...(approvedBy ? { approvedBy } : {}),
      roles,
      countries,
    };
    this.accounts.set(account.email, account);
    return account;
  }

  /** Asked for, not yet decided, and not waiting longer than a week. Oldest first. */
  private waiting(now: number): StaffProposal[] {
    return [...this.proposals.values()]
      .filter((p) => p.state === 'asked' && Date.parse(p.askedAt) + PROPOSAL_WAIT_MS > now)
      .sort((a, b) => a.askedAt.localeCompare(b.askedAt));
  }

  /** One that can still be decided — or the reason it cannot. */
  private pending(proposalId: string, now: number): StaffProposal {
    const proposal = this.proposals.get(proposalId);
    if (!proposal) throw new GlosError('NOT_FOUND', 'Nobody asked for that staff account');
    if (proposal.state !== 'asked') throw new GlosError('INVALID_STATE', `This was already ${proposal.state} by ${proposal.decidedBy}`);
    if (Date.parse(proposal.askedAt) + PROPOSAL_WAIT_MS <= now) {
      throw new GlosError('INVALID_STATE', `This waited ${STAFF_PROPOSAL_DAYS} days for a second member of staff and has lapsed. Ask for the account again`);
    }
    return proposal;
  }

  private close(proposal: StaffProposal, by: string, reason: string | undefined, now: number, byId?: string): void {
    Object.assign(proposal, { state: 'declined', decidedBy: by, decidedAt: new Date(now).toISOString(), ...(byId ? { decidedById: byId } : {}), ...(reason ? { reason } : {}) });
    this.proposals.set(proposal.proposalId, proposal);
  }

  /**
   * 2026-11-30 — a national rule of a country was set aside, confirmed, enforced again or had a number changed
   * (national-rule.service.ts): said by email to every administrator who works in that country, the one who did it too.
   * How many were told.
   */
  tellAdministratorsOf(country: string, what: SayValue, next: SayValue, now: number): number {
    const to = [...this.accounts.values()].filter((a) => !a.revokedAt && a.hash && heldRoles(a).includes('admin') && reaches(heldCountries(a), [country.toUpperCase()]));
    for (const a of to) void this.mail?.send('national-rule-news', { address: a.email, name: a.name }, { what, next, when: new Date(now).toISOString() });
    return to.length;
  }

  /** Said to members of staff by email, each in their own: who is on staff decides who can approve what. */
  private tell(to: OperatorAccount[], what: SayValue, next: SayValue, now: number): void {
    for (const a of to) void this.mail?.send('staff-account-news', { address: a.email, name: a.name }, { what, next, when: new Date(now).toISOString() });
  }

  /**
   * 2026-11-27 — the sign-in key of the member of staff an address belongs to (operatorKey): whose language an email to it is
   * written in (reader-language.service.ts). Nothing for an address that is nobody's on staff, or whose account was taken away.
   */
  staffKeyOfEmail(email: string): string | undefined {
    const a = this.accounts.get(email.trim().toLowerCase()) ?? [...this.accounts.values()].find((x) => x.email.toLowerCase() === email.trim().toLowerCase());
    return a && !a.revokedAt ? operatorKey(a.operatorId) : undefined;
  }

  private byId(operatorId: string): OperatorAccount {
    const account = [...this.accounts.values()].find((a) => a.operatorId === operatorId && !a.revokedAt);
    if (!account) throw new GlosError('NOT_FOUND', 'No such staff account');
    return account;
  }

  /** A secret for the app, kept until its first code arrives — the same one for fifteen minutes, so a reload does not change the QR code under somebody scanning it. */
  private offer(account: OperatorAccount, now: number): TwoStepSetup {
    const fresh = account.totpPending && now - Date.parse(account.totpPending.at) < PENDING_MS;
    if (!fresh) {
      account.totpPending = { secret: this.seal(newTotpSecret()), at: new Date(now).toISOString() };
      this.accounts.set(account.email, account);
    }
    const secret = this.open(account.totpPending!.secret);
    return { secret, uri: otpauthUri('SeeBuyGet', account.email, secret) };
  }

  private enable(account: OperatorAccount, now: number): void {
    account.totpSecret = account.totpPending!.secret;
    account.totpEnabledAt = new Date(now).toISOString();
    delete account.totpPending;
  }

  /** The code for one sealed secret. Wrong five times in a row and this account's code is refused for fifteen minutes. */
  private checkCode(account: OperatorAccount, sealed: string, code: string | undefined, now: number): void {
    if (account.totpLockedUntil && Date.parse(account.totpLockedUntil) > now) {
      // 2026-12-08 — the sign-in's second step, said in the language the console asks in (the same code, status and params).
      throw refused('RATE_LIMITED', said('refuse.staffCode.tooManyWrong'));
    }
    if (!code?.trim()) throw refused('FIELD_REQUIRED', said('refuse.staffCode.typeTheCode'), { field: 'code' });
    const step = verifyTotp(this.open(sealed), code, now, account.totpLastStep ?? -1);
    if (step === null) {
      account.totpMisses = (account.totpMisses ?? 0) + 1;
      if (account.totpMisses >= MAX_CODE_MISSES) {
        account.totpLockedUntil = new Date(now + CODE_LOCK_MS).toISOString();
        account.totpMisses = 0;
      }
      this.accounts.set(account.email, account);
      throw refused('AUTH_FAILED', said('refuse.staffCode.notRight'), { field: 'code' });
    }
    // A code is good once: the same six digits seen over a shoulder do not open a second session.
    account.totpLastStep = step;
    account.totpMisses = 0;
    delete account.totpLockedUntil;
  }

  /** Secrets rest encrypted under the vault key, like every other thing this server must be able to read back. */
  private seal(secret: string): string {
    return this.crypt ? `enc:${this.crypt.encrypt(secret)}` : secret;
  }

  private open(sealed: string): string {
    return sealed.startsWith('enc:') && this.crypt ? this.crypt.decrypt(sealed.slice(4)) : sealed;
  }

  private hash(password: string, salt: string): string {
    return scryptSync(password, salt, 64).toString('hex');
  }

  private verify(password: string, account: OperatorAccount): boolean {
    // No password chosen yet: nothing signs in, whatever is typed.
    if (!account.hash) return false;
    const candidate = Buffer.from(this.hash(password || '', account.salt), 'hex');
    const stored = Buffer.from(account.hash, 'hex');
    return candidate.length === stored.length && timingSafeEqual(candidate, stored);
  }
}

/**
 * `now` is the clock of whatever just acted. The view used to read the wall clock while the act it answers read the
 * one it was given, so a reset asked for "now" in a test pinned to a past date showed as already expired: the two
 * halves of one answer disagreed about what time it was.
 */
function viewOf(a: OperatorAccount, now: number = Date.now()): OperatorAccountView {
  return {
    operatorId: a.operatorId,
    email: a.email,
    name: a.name,
    createdAt: a.createdAt,
    twoStep: Boolean(a.totpSecret),
    roles: heldRoles(a),
    countries: heldCountries(a),
    ...(a.lastSeenAt ? { lastSeenAt: a.lastSeenAt } : {}),
    ...(a.passwordChangedAt ? { passwordChangedAt: a.passwordChangedAt } : {}),
    ...(a.revokedAt ? { revokedAt: a.revokedAt } : {}),
    ...(a.totpReset && now - Date.parse(a.totpReset.at) < RESET_WAIT_MS ? { twoStepResetAskedBy: a.totpReset.by } : {}),
    ...(!a.hash && a.welcome ? { passwordLinkUntil: a.welcome.until } : {}),
    ...(a.removal && now - Date.parse(a.removal.askedAt) < REMOVAL_KEPT_MS ? { removalFrom: new Date(Date.parse(a.removal.askedAt) + REMOVAL_WAIT_MS).toISOString() } : {}),
    ...(a.proposalId ? { proposalId: a.proposalId } : {}),
    ...(a.firstInAt ? { firstInAt: a.firstInAt } : {}),
    ...(a.promise ? { promisedAt: a.promise.at, promisedAs: a.promise.name } : {}),
  };
}

/** The six digits were typed wrong until the link closed. */
const joinCodeSpent = (a: Pick<OperatorAccount, 'joinCode'>): boolean => (a.joinCode?.misses ?? 0) >= MAX_JOIN_MISSES;
/** When it came back to whoever asked: given back, or its week gone by with nobody's decision. Absent while it waits, or once it is settled. */
const cameBack = (p: StaffProposal, now: number): string | undefined => {
  if (givenBack(p)) return p.decidedAt;
  const until = Date.parse(p.askedAt) + PROPOSAL_WAIT_MS;
  return p.state === 'asked' && until <= now ? new Date(until).toISOString() : undefined;
};
/** Declined by a colleague: not taken back by whoever asked, and not fallen with their own sign-in. */
const givenBack = (p: StaffProposal): boolean => p.state === 'declined' && Boolean(p.decidedById) && p.decidedById !== p.askedById;

/** Round 38 — said to somebody at a change of their own roles: two OTHER people decide it, the one who asked and a second. */
const OWN_ROLES = 'A change of your own roles is decided by somebody else: whoever asked for it, and a second member of staff';

/** 2026-11-01 — said to somebody at a change of their own countries: others decide one that adds; they may only agree to fewer. */
const OWN_COUNTRIES = 'A change of your own countries is decided by somebody else: whoever asked for it, and a second member of staff. You may approve one yourself only when it takes countries away';

/** 2026-11-01 — the countries a person works in: theirs, or every country on an account from before countries. */
export function heldCountries(a: Pick<OperatorAccount, 'countries'>): string[] {
  return holdsEvery(a.countries) ? [EVERY_COUNTRY] : countriesOf(a.countries);
}

/** Round 38 — the roles a person holds: theirs, or all four on an account from before roles (a sandbox's; production starts empty). */
export function heldRoles(a: Pick<OperatorAccount, 'roles'>): StaffRole[] {
  return a.roles ? rolesOf(a.roles) : [...STAFF_ROLES];
}

/** 2026-11-27 — a list said as phrases: "a", "a and b", "a, b and c" (the English of rolesLine and countriesLine). */
function listSaid(items: SayValue[]): SayValue {
  if (items.length === 1) return items[0];
  let head = items[0];
  for (const item of items.slice(1, -1)) head = said('mail.staff-account-news.list.comma', { a: head, b: item });
  return said('mail.staff-account-news.list.and', { a: head, b: items[items.length - 1] });
}

/** Roles as the reader's language says them: the same words as rolesLine. */
function rolesSaid(roles: readonly StaffRole[]): SayValue {
  if (!roles.length) return said('mail.staff-account-news.role.none');
  return listSaid(roles.map((r) => said(`mail.staff-account-news.role.${r}` as 'mail.staff-account-news.role.admin')));
}

/** Countries as the reader's language says them: the same words as countriesLine. */
function countriesSaid(countries: readonly string[] | undefined): SayValue {
  if (holdsEvery(countries)) return said('mail.staff-account-news.country.every');
  if (!countries!.length) return said('mail.staff-account-news.country.none');
  return listSaid(countries!.map((c) => countryName(catalogueEntry(c)?.name ?? c, c)));
}

/** Roles as a sentence says them. */
function rolesLine(roles: readonly StaffRole[]): string {
  const words = roles.map((r) => (r === 'admin' ? 'administration' : r));
  return words.length > 1 ? `${words.slice(0, -1).join(', ')} and ${words[words.length - 1]}` : (words[0] ?? 'no role');
}

/** What is kept of a link's token: enough to know it again, never enough to use it. */
function fingerprint(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/** The sign-out key of one staff account: operator tokens have no DID to be signed out by. */
export function operatorKey(operatorId: string): string {
  return `${STAFF_KEY_PREFIX}${operatorId}`;
}

/** The staff account behind an operator token — none for the shared setup key, which is nobody in particular. */
export function staffIdOf(revocationKey: string | undefined): string | undefined {
  return revocationKey?.startsWith(STAFF_KEY_PREFIX) ? revocationKey.slice(STAFF_KEY_PREFIX.length) : undefined;
}
