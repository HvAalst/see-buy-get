import { NotificationService } from './notification.service';
import { MollieConnectService } from '../../foundation/mollie/mollie-connect.service';
import type { MolliePartnerChange } from '../../foundation/mollie/mollie.types';
import { MailService } from '../../foundation/mail/mail.service';
import { Injectable, Optional } from '@nestjs/common';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsString, MaxLength, MinLength } from 'class-validator';
import { randomBytes } from 'crypto';
import { AuthService } from '../../foundation/auth/auth.service';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { isLookingAlong } from '../../foundation/auth/looking-along';
import { OperatorAccountService } from '../../foundation/entity/operator-account.service';
import { EntityService } from '../../foundation/entity/entity.service';
import type { Entity } from '../../foundation/entity/entity.types';
import { hashPhone, isPlausiblePhone, normalizePhone } from '../../foundation/identity/phone';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { isFor, waitsAt, type Addressed } from './addressed-to';
import { PartnerLedgerView } from './partner-ledger.service';
import { PersonService } from './person.service';
import { drivesWithoutEmail } from './person.types';
import { noticeOf, said, type Said } from './notice-words/say';
import { ReaderLanguageService, addresseeOf } from './reader-language.service';
import { refused } from './notice-words/refuse';
import { ContactCardService } from './contact-card.service';
import { officeSaid } from './office-said';
import { listPage, type ListQuery } from './query';

/**
 * 2026-11-20 — A PARTNER'S OWN PEOPLE (the payments plan, 3c; the owner: "console for staff and partner app with live view";
 * a separate Partner app). Our staff add them by phone number from the partner's own page; they sign in to the Partner app
 * with their phone and their own PIN, say yes, and read live what their company owes its shops, hubs and drivers. Who is in
 * it is our staff's to say, and whether somebody still is, is asked on every request — so taking a person out holds from
 * their next tap. The same discipline as a business's people: an invitation follows the account, never the number.
 */
export interface PartnerMember {
  memberId: string;
  entityId: string;
  phoneHash: string;
  /** The last three digits, so staff can tell two invitations apart. Never the number. */
  phoneEnds: string;
  /** The account that number was certainly for when they were added: the invitation stays theirs if the number moves on. */
  forPersonDid?: string;
  /** Set when they say yes. */
  personDid?: string;
  /** How they appear, and what everything they do is recorded under. Given by our staff. */
  name: string;
  invitedBy: string;
  invitedAt: string;
  joinedAt?: string;
  declinedAt?: string;
  /** Taken out people are KEPT: who read what, and when, stays answerable after they leave. */
  removedAt?: string;
  removedBy?: string;
  /** 2026-12-09 — taken out by SeeBuyGet staff (w2-fleet 3): the partner's own administrators read "SeeBuyGet staff", never the name. */
  removedByStaff?: true;
}

const MAX_MEMBERS = 25;

export class PartnerMemberView {
  @ApiProperty() memberId: string;
  @ApiProperty() name: string;
  @ApiProperty({ description: 'The last three digits of their number.' }) phoneEnds: string;
  @ApiProperty({ enum: ['invited', 'joined', 'declined', 'removed'] }) state: 'invited' | 'joined' | 'declined' | 'removed';
  /** Who of staff added them: staff read the name; the partner's own administrators are not sent it (2026-12-09). */
  @ApiPropertyOptional() invitedBy?: string;
  @ApiProperty() invitedAt: string;
  @ApiPropertyOptional() joinedAt?: string;
  /** 2026-12-09 — when they were taken out (w2-fleet 3). */
  @ApiPropertyOptional() removedAt?: string;
  /** Who took them out: staff read the name; the partner's own administrators read `removedByStaff` instead. */
  @ApiPropertyOptional() removedBy?: string;
  /** 2026-12-09 — taken out by SeeBuyGet staff (w2-fleet 3): said so to the partner's own administrators, never who. */
  @ApiPropertyOptional() removedByStaff?: boolean;
}

/**
 * 2026-12-09 — A PARTNER'S PEOPLE, A PAGE AT A TIME (the coordinator's gap 3; common practice: a list read from the server is
 * searched and paged there, never sent whole). The people taken out and those who said no are kept for good, so the list grows
 * past the 25 who can be in at once; `joined` counts those in now over the whole list, for the fold's line.
 */
export class PartnerMembersPage {
  @ApiProperty({ type: [PartnerMemberView] }) items: PartnerMemberView[];
  @ApiProperty({ description: 'How many match, before the page is cut.' }) total: number;
  @ApiProperty({ description: 'How many are in the Partner app now, over the whole list.' }) joined: number;
}

/** 2026-12-09 — the SeeBuyGet office of the partner's country, as that country published it on its own card. No person's name. */
export class PartnerOfficeView {
  @ApiProperty({ description: 'The sister company of the country: "SeeBuyGet Ethiopia".' }) company: string;
  @ApiPropertyOptional() phone?: string;
  @ApiPropertyOptional() email?: string;
  @ApiPropertyOptional() address?: string;
  @ApiPropertyOptional() hours?: string;
  /** 2026-12-09 (S17) — the country's website, where it set one: an https address, shown as a link button. */
  @ApiPropertyOptional() website?: string;
}

/**
 * A partner as one of its people reads it. 2026-12-09 (the owner, S6): only SeeBuyGet staff add a partner's people, so an
 * invitation says "SeeBuyGet staff" with the office of the partner's country — never the name of the member of staff, which
 * stays in the staff view (PartnerMemberView.invitedBy). `office` is absent where the country has not said how to reach it.
 */
export class PartnerMembershipView {
  @ApiProperty() memberId: string;
  @ApiProperty() entityId: string;
  @ApiProperty({ description: 'The partner company.' }) name: string;
  @ApiProperty() country: string;
  @ApiProperty({ enum: ['invited', 'joined'] }) state: 'invited' | 'joined';
  @ApiPropertyOptional({ type: PartnerOfficeView, description: 'The SeeBuyGet office of the partner’s country, where it has said how to reach it.' }) office?: PartnerOfficeView;
}

export class PartnerMembershipList {
  @ApiProperty({ type: [PartnerMembershipView] }) items: PartnerMembershipView[];
}

export class PartnerMeView {
  @ApiProperty() entityId: string;
  @ApiProperty({ description: 'The partner company.' }) name: string;
  @ApiProperty() country: string;
  @ApiProperty() currency: string;
  @ApiProperty({ description: 'The person signed in, as our staff named them.' }) memberName: string;
  /** 2026-12-09 (the owner, weakness 6) — the office of the partner's country, for the Partner app's Settings. Absent where it gave no way to reach it. */
  @ApiPropertyOptional({ type: PartnerOfficeView, description: 'The SeeBuyGet office of the partner’s country, where it has said how to reach it.' }) office?: PartnerOfficeView;
  /** 2026-12-26 — on hold: since when, and why in our staff's words. No new parcel under its name; the rest goes on (PartnerHoldService). */
  @ApiPropertyOptional({ type: 'object', properties: { since: { type: 'string' }, reason: { type: 'string' } }, required: ['since', 'reason'] }) hold?: { since: string; reason: string };
  /**
   * 2026-12-29 — its contact at SeeBuyGet, by name (partner-contact.service.ts; the owner agreed to it): the one member of staff a partner
   * reads the name of. Reached through the office, never by a number of their own.
   */
  @ApiPropertyOptional({ description: 'Its contact at SeeBuyGet, by name. Reached through the office.' }) contact?: string;
  /** 2026-12-29 — one of our staff looking along: nothing can be changed (foundation/auth/looking-along.ts). */
  @ApiPropertyOptional() looking?: boolean;
}

/** What the partner owes, as its own people read it: the record our staff read, with each hand's name as the partner knows it. */
export class PartnerOwedForPartner extends PartnerLedgerView {
  @ApiProperty({ type: 'object', additionalProperties: { type: 'string' }, description: 'Each hand’s name: a shop’s, a hub’s, a courier’s shop-floor label, a fleet’s. Never a phone number.' })
  names: Record<string, string>;
}

export class PartnerToken {
  @ApiProperty() access_token: string;
  @ApiProperty() token_type: 'Bearer';
  @ApiProperty() expires_in: number;
}

export class PartnerSession {
  @ApiProperty({ type: PartnerToken }) token: PartnerToken;
  @ApiProperty({ type: PartnerMeView }) partner: PartnerMeView;
}

export class InvitePartnerMemberDto {
  @ApiProperty({ description: 'The number they sign in with.' })
  @IsString()
  @MinLength(5)
  @MaxLength(32)
  phone: string;

  @ApiProperty({ description: 'Who this is: what they read is recorded under this name.' })
  @IsString()
  @MinLength(1)
  @MaxLength(80)
  name: string;
}

const invitedOf = (m: PartnerMember): Addressed => ({ hash: m.phoneHash, owner: m.forPersonDid });
const stateOf = (m: PartnerMember): PartnerMemberView['state'] => (m.removedAt ? 'removed' : m.declinedAt ? 'declined' : m.joinedAt ? 'joined' : 'invited');

@Injectable()
export class PartnerMemberService {
  private readonly members = new PersistentMap<string, PartnerMember>('partner-members');

  constructor(
    private readonly entities: EntityService,
    private readonly persons: PersonService,
    private readonly auth: AuthService,
    // 2026-11-26 — every member told when the counters' Mollie account is connected or disconnected.
    @Optional() private readonly mollie?: MollieConnectService,
    @Optional() private readonly mail?: MailService,
    // 2026-11-26 — and in the partner's own bell (the Partner app), where every member reads it.
    @Optional() private readonly notices?: NotificationService,
    // 2026-11-27 — each member's email in the language they read their app in.
    @Optional() private readonly readers?: ReaderLanguageService,
    // 2026-12-09 — the office of the partner's country, said to its people in place of a staff member's name.
    @Optional() private readonly contacts?: ContactCardService,
    // 2026-12-29 — whether a number is one of our own staff's: they look along from the console, and are no partner's people.
    @Optional() private readonly staff?: OperatorAccountService,
  ) {
    this.persons.onNumberLeft((personDid, fromHash) => this.keepWith(personDid, fromHash));
    this.mollie?.onPartnerChange((c) => this.tellMollieChange(c));
    // 2026-12-02 — a person's phone, enrolled with the partner's sign-in, is the partner's to reach only while they are
    // in it: asked as every push leaves, as a business's is.
    this.notices?.onDeviceAsked?.((sub) => !sub.personDid || sub.role !== 'partner' || this.stillIn(sub.ownerDid, sub.personDid));
  }

  /** 2026-12-29 — its contact's name, and who of our staff may look along: told by the services that know (they read this one). */
  private contactName: (entityId: string) => string | undefined = () => undefined;
  private mayLook: (entityId: string, staffKey: string) => boolean = () => false;
  readContact(fn: (entityId: string) => string | undefined): void {
    this.contactName = fn;
  }
  readLookers(fn: (entityId: string, staffKey: string) => boolean): void {
    this.mayLook = fn;
  }

  /** Is this person a joined member of the partner with this DID, now? Never throws. */
  stillIn(partnerDid: string, personDid: string): boolean {
    const entity = this.entities.byDid(partnerDid);
    return Boolean(entity?.kind === 'partner' && this.joined(entity.entityId, personDid));
  }

  /**
   * 2026-11-26 — THE COUNTERS' MOLLIE ACCOUNT CHANGED: every member who joined is told by email — who did it, and which company's
   * account it is now — so a member who connected an account that is not the company's own is seen at once. Never a text.
   */
  private tellMollieChange(c: MolliePartnerChange): void {
    const entity = this.entities.get(c.entityId);
    // 2026-11-26 — in phrases, so each member reads it in their own language; 2026-11-27 — and the email beside it.
    const org = c.organization?.name
      ? c.organization.registrationNumber
        ? said('partner.mollie.account.registered', { name: c.organization.name, registration: c.organization.registrationNumber })
        : c.organization.name
      : said('partner.mollie.account.unnamed');
    const on = c.change === 'connected';
    const headlineSaid = said(on ? 'partner.mollie.connected.title' : 'partner.mollie.disconnected.title', { partner: entity.name });
    // 2026-12-09 (the owner, weakness 6) — where SeeBuyGet staff made the change, its people read "SeeBuyGet staff" and, in the
    // email, the office of the partner's country — never the staff member's name (kept for staff on the connection). Its own
    // person is named, as before.
    const whatSaid = c.byStaff
      ? said(on ? 'partner.mollie.connected.whatStaff' : 'partner.mollie.disconnected.whatStaff', { account: org })
      : said(on ? 'partner.mollie.connected.what' : 'partner.mollie.disconnected.what', { by: c.by, account: org });
    const office = c.byStaff ? this.contacts?.officeOf(entity.jurisdiction) : undefined;
    const nextSaid = said(on ? 'partner.mollie.connected.next' : 'partner.mollie.disconnected.next');
    void this.notices
      ?.notify(entity.did, { kind: 'security', ...noticeOf(headlineSaid, said('bell.twoParts', { what: whatSaid, next: nextSaid })), link: '/?go=money', tag: `mollie:${c.entityId}:${c.at}`, data: { change: c.change } })
      .catch(() => undefined);
    for (const m of this.members.values()) {
      if (m.entityId !== c.entityId || !m.personDid || m.removedAt || !m.joinedAt) continue;
      let address: string | undefined;
      try {
        const person = this.persons.findByDid(m.personDid);
        address = person ? this.persons.emailOf(person) : undefined;
      } catch {
        address = undefined;
      }
      // 2026-11-27 — in the language this member reads their app in, where all of it is written there.
      if (address) void this.mail?.send('account-safety', addresseeOf(this.readers, m.personDid, address), { headline: headlineSaid, what: whatSaid, next: nextSaid, when: c.at, ...(office ? { office } : {}) }).catch(() => false);
    }
  }

  /**
   * 2026-12-26 — THE COMPANY WAS PUT ON HOLD, OR LET GO ON (PartnerHoldService): in its own bell, and by email to every person who joined,
   * in the language each reads in — why, since when, what goes on, and the office of the country to answer. A platform that stops a
   * company's trade tells it why in writing, at the moment it does.
   */
  tellHold(entityId: string, c: { on: boolean; reason?: string; at: string }): void {
    const entity = this.partner(entityId);
    const title = said(c.on ? 'hold.on.title' : 'hold.off.title', { name: entity.name });
    const body = c.on ? said('hold.on.body', { reason: c.reason ?? '' }) : said('hold.off.body');
    void this.notices?.notify(entity.did, { kind: 'partner_money', ...noticeOf(title, body), link: '/?go=home', tag: `hold:${entityId}:${c.at}` }).catch(() => undefined);
    const office = this.contacts?.officeOf(entity.jurisdiction);
    for (const { personDid, address } of this.addressesOf(entityId)) {
      void this.mail?.send('partner-hold', addresseeOf(this.readers, personDid, address), { company: entity.name, on: c.on, when: c.at, ...(c.reason ? { reason: c.reason } : {}), ...(office ? { office } : {}) }).catch(() => false);
    }
  }

  /** 2026-12-29 — who looks after the company at SeeBuyGet, the first time and when it changes: in its own bell, by name. */
  tellContact(entityId: string, name: string, at: string): void {
    const entity = this.partner(entityId);
    void this.notices
      ?.notify(entity.did, { kind: 'partner_money', ...noticeOf(said('partner.contact.title', { name }), said('partner.contact.body', { name, partner: entity.name })), link: '/?go=home', tag: `partner-contact:${entityId}:${at}` })
      .catch(() => undefined);
  }

  /**
   * 2026-12-29 — THE ACCOUNT FOR SEEBUYGET MONEY (partner-account.service.ts): another one given by somebody of the company, one confirmed,
   * or one that was not right. In its own bell; and, where another was given, by email to every person who joined — a changed bank account is
   * how payments are stolen, and the one who changed it is the only one who would not tell.
   */
  tellAccount(entityId: string, c: { what: 'given' | 'confirmed' | 'turned_down'; bank: string; ends: string; by?: string; reason?: string; at: string }): void {
    const entity = this.partner(entityId);
    const account = said('partner.account.name', { bank: c.bank, ends: c.ends });
    const link = '/?go=bank';
    const tag = `partner-account:${entityId}:${c.at}`;
    if (c.what !== 'given') {
      const words = c.what === 'confirmed' ? noticeOf(said('partner.account.confirmed.title'), said('partner.account.confirmed.body', { account })) : noticeOf(said('partner.account.turnedDown.title'), said('partner.account.turnedDown.body', { account, reason: c.reason ?? '' }));
      void this.notices?.notify(entity.did, { kind: 'partner_money', ...words, link, tag }).catch(() => undefined);
      return;
    }
    const headline = said('partner.account.given.title', { partner: entity.name });
    const what = said('partner.account.given.what', { by: c.by ?? '', account });
    const next = said('partner.account.given.next');
    void this.notices?.notify(entity.did, { kind: 'security', ...noticeOf(headline, said('bell.twoParts', { what, next })), link, tag }).catch(() => undefined);
    for (const { personDid, address } of this.addressesOf(entityId)) void this.mail?.send('account-safety', addresseeOf(this.readers, personDid, address), { headline, what, next, when: c.at }).catch(() => false);
  }

  /**
   * 2026-12-31 — THE KEY ITS SHOPS AND DRIVERS ARE PAID WITH (payment-hub.service.ts): put in, taken away, or switched on. Every person who
   * joined is told of the first two by email as well: whoever holds such a key can pay from the account. Never a name of our staff.
   */
  tellKey(entityId: string, c: { what: 'given' | 'taken' | 'live'; ends: string; test?: boolean; by?: string; at: string }): void {
    const entity = this.partner(entityId);
    const link = '/?go=money';
    const tag = `partner-key:${entityId}:${c.at}`;
    if (c.what === 'live') {
      void this.notices?.notify(entity.did, { kind: 'partner_money', ...noticeOf(said('partner.key.live.title'), said('partner.key.live.body', { ends: c.ends })), link, tag }).catch(() => undefined);
      return;
    }
    const given = c.what === 'given';
    const headline = said(given ? 'partner.key.given.title' : 'partner.key.taken.title', { partner: entity.name });
    const what = c.by ? said(given ? 'partner.key.given.what' : 'partner.key.taken.what', { by: c.by, ends: c.ends }) : said(given ? 'partner.key.given.whatStaff' : 'partner.key.taken.whatStaff', { ends: c.ends });
    const next = said(!given ? 'partner.key.taken.next' : c.test ? 'partner.key.given.nextTest' : 'partner.key.given.next');
    void this.notices?.notify(entity.did, { kind: 'security', ...noticeOf(headline, said('bell.twoParts', { what, next })), link, tag }).catch(() => undefined);
    for (const { personDid, address } of this.addressesOf(entityId)) void this.mail?.send('account-safety', addresseeOf(this.readers, personDid, address), { headline, what, next, when: c.at }).catch(() => false);
  }

  /** 2026-12-29 — something on one page of its app that waits for it: its account (partner-bank.service.ts), or an email (support.service.ts). */
  tellOf(entityId: string, go: 'bank' | 'mail', title: Said, body: Said, tag: string): void {
    void this.notices?.notify(this.partner(entityId).did, { kind: go === 'bank' ? 'partner_money' : 'message', ...noticeOf(title, body), link: `/?go=${go}`, tag }).catch(() => undefined);
  }

  /** Where each person who joined this partner is written to, by the email of their own account. */
  private addressesOf(entityId: string): Array<{ personDid: string; address: string }> {
    return [...this.members.values()].flatMap((m) => {
      if (m.entityId !== entityId || !m.personDid || m.removedAt || !m.joinedAt) return [];
      try {
        const person = this.persons.findByDid(m.personDid);
        const address = person ? this.persons.emailOf(person) : undefined;
        return address ? [{ personDid: m.personDid, address }] : [];
      } catch {
        return [];
      }
    });
  }

  /* ------------------------------------------------------------------ our staff -- */

  /** Add somebody by the number they sign in with. The same answer whether or not the number has an account. */
  invite(entityId: string, input: { phone: string; name: string }, by: string, now: number = Date.now()): PartnerMemberView {
    const partner = this.partner(entityId);
    if (!isPlausiblePhone(input.phone ?? '')) throw refused('PHONE_INVALID', said('refuse.partnerMember.enterThePhoneNumberThey'), { field: 'phone' });
    const name = input.name?.trim();
    if (!name) throw refused('FIELD_REQUIRED', said('refuse.partnerMember.sayWhoThisIsWhat'), { field: 'name' });
    const phoneHash = hashPhone(input.phone);
    const live = this.live(partner.entityId);
    if (live.some((m) => m.phoneHash === phoneHash)) throw refused('CONFLICT', said('refuse.partnerMember.thatNumberIsAlreadyIn'), { field: 'phone' });
    if (live.length >= MAX_MEMBERS) throw refused('INVALID_STATE', said('refuse.partnerMember.aPartnerCanHavePeople', { MAX_MEMBERS }));
    const settled = this.persons.settledAt(phoneHash, now);
    this.refuseOurOwn(settled);
    const member: PartnerMember = {
      memberId: `pm_${randomBytes(8).toString('hex')}`,
      entityId: partner.entityId,
      phoneHash,
      phoneEnds: normalizePhone(input.phone).replace(/\D/g, '').slice(-3),
      ...(settled ? { forPersonDid: settled.personDid } : {}),
      name,
      invitedBy: by,
      invitedAt: new Date(now).toISOString(),
    };
    this.members.set(member.memberId, member);
    return viewOf(member);
  }

  /**
   * 2026-12-29 — NOBODY OF OUR STAFF IS A PARTNER'S PERSON. As one they could change its prices, connect its payment account and say a shop
   * was paid, on a phone we do not see — and one administrator could put themselves in alone. Told by the confirmed email of the account
   * behind the number; asked when they are added, and again when they say yes. They look along from the console instead.
   */
  private refuseOurOwn(person: ReturnType<PersonService['findByDid']>): void {
    if (!person || !this.staff) return;
    const email = this.persons.emailOf(person);
    if (email && this.staff.staffKeyOfEmail(email)) throw refused('FORBIDDEN', said('refuse.partnerMember.staffNumber'), { field: 'phone' });
  }

  /** Who is in the partner's app, who is invited, and who said no or was taken out — newest first. */
  membersOf(entityId: string): PartnerMemberView[] {
    this.partner(entityId);
    return [...this.members.values()]
      .filter((m) => m.entityId === entityId)
      .sort((a, b) => Number(Boolean(a.removedAt || a.declinedAt)) - Number(Boolean(b.removedAt || b.declinedAt)) || b.invitedAt.localeCompare(a.invitedAt))
      .map(viewOf);
  }

  /**
   * 2026-12-09 — WHO IS IN THE PARTNER, AS ITS OWN ADMINISTRATORS READ IT (w2-fleet 3): the same list, the people taken out too, with
   * when and "SeeBuyGet staff" where staff took them out — never the name of who of staff added or took out anybody.
   */
  membersForCompany(entityId: string): PartnerMemberView[] {
    return this.membersOf(entityId).map(companyViewOf);
  }

  /**
   * 2026-12-09 — the same lists, searched and a page at a time (gap 3): staff find by name, the last digits, the state and who of
   * staff added or took out; the partner's own administrators by what they are sent — never a staff name, so never found by one.
   */
  membersPage(entityId: string, q: ListQuery | undefined, forCompany: boolean): PartnerMembersPage {
    const rows = forCompany ? this.membersForCompany(entityId) : this.membersOf(entityId);
    const page = listPage(rows, q, (m) => [m.name, m.phoneEnds, m.state, m.invitedBy, m.removedBy]);
    return { ...page, joined: rows.filter((m) => m.state === 'joined').length };
  }

  /** Whether a company administrator signed in for `adminEntityId` reaches this partner (the company structure's reach). */
  administers(adminEntityId: string | undefined, entityId: string): boolean {
    return Boolean(adminEntityId) && this.entities.mayAdminister(adminEntityId, entityId);
  }

  /**
   * Take somebody out, by name: from their next tap they read nothing more. Kept on the record. 2026-12-09 (w2-fleet 3) — only
   * SeeBuyGet staff do it, and the person is told — in their own bell and by email — that SeeBuyGet staff took them out, with the
   * office of the partner's country to ask; never who of staff (kept on the record, for staff).
   */
  remove(entityId: string, memberId: string, by: string, now: number = Date.now()): PartnerMemberView {
    const partner = this.partner(entityId);
    const member = this.live(entityId).find((m) => m.memberId === memberId);
    if (!member) throw refused('NOT_FOUND', said('refuse.partnerMember.thereIsNoSuchPerson'));
    member.removedAt = new Date(now).toISOString();
    member.removedBy = by;
    member.removedByStaff = true;
    this.members.set(member.memberId, member);
    // Their phone goes with their place: nothing more of the partner's is posted to it.
    if (member.personDid) this.notices?.dropDevicesOf?.(partner.did, member.personDid);
    this.tellRemoved(partner, member);
    return viewOf(member);
  }

  /**
   * 2026-12-09 — THE PERSON TAKEN OUT IS TOLD (w2-fleet 3): in the bell of their own account (the one they sign in to the Partner app
   * with) and by email where their account gives one, in the language they read in — "SeeBuyGet staff took you out of {partner}",
   * with the office of the partner's country. One never joined is told only where the invitation was certainly theirs.
   */
  private tellRemoved(partner: Entity, member: PartnerMember): void {
    const personDid = member.personDid ?? member.forPersonDid;
    if (!personDid) return;
    const office = this.contacts?.officeOf(partner.jurisdiction);
    const headlineSaid = said('partner.removed.title', { partner: partner.name });
    const whatSaid = said('partner.removed.what', { partner: partner.name });
    const nextSaid = said(office ? 'partner.removed.nextOffice' : 'partner.removed.next', { ...(office ? { office: officeSaid(office) } : {}) });
    void this.notices
      ?.notify(personDid, { kind: 'security', ...noticeOf(headlineSaid, said('bell.twoParts', { what: whatSaid, next: nextSaid })), link: '/', tag: `partner-removed:${member.memberId}`, data: { entityId: partner.entityId } })
      .catch(() => undefined);
    let address: string | undefined;
    try {
      const person = this.persons.findByDid(personDid);
      address = person ? this.persons.emailOf(person) : undefined;
    } catch {
      address = undefined;
    }
    if (address) void this.mail?.send('account-safety', addresseeOf(this.readers, personDid, address), { headline: headlineSaid, what: whatSaid, next: nextSaid, when: member.removedAt!, ...(office ? { office } : {}) }).catch(() => false);
  }

  /* ------------------------------------------------------- a person, as themselves -- */

  /** The partners this person is in, and the ones they are invited to. */
  mine(personDid: string): PartnerMembershipView[] {
    const person = this.persons.requireByDid(personDid);
    return [...this.members.values()]
      .filter((m) => !m.removedAt && !m.declinedAt && (m.personDid === personDid || (!m.joinedAt && isFor(invitedOf(m), person))))
      .flatMap((m) => {
        const entity = this.entities.find(m.entityId);
        if (!entity || entity.kind !== 'partner') return [];
        // Who of our staff added them is staff's alone to read (the owner, 2026-12-09): the person reads the office.
        const office = this.contacts?.officeOf(entity.jurisdiction);
        return [{ memberId: m.memberId, entityId: m.entityId, name: entity.name, country: entity.jurisdiction ?? '', state: m.joinedAt ? ('joined' as const) : ('invited' as const), ...(office ? { office } : {}) }];
      });
  }

  /** Say yes — as the person whose number it was addressed to, signed in with their own PIN. */
  accept(personDid: string, memberId: string, now: number = Date.now()): PartnerMembershipView {
    const member = this.invitationFor(personDid, memberId);
    if (drivesWithoutEmail(this.persons.requireByDid(personDid))) throw refused('FIELD_REQUIRED', said('refuse.identity.emailBeforeCompany'), { field: 'email' });
    this.refuseOurOwn(this.persons.findByDid(personDid));
    member.personDid = personDid;
    member.joinedAt = new Date(now).toISOString();
    this.members.set(member.memberId, member);
    return this.mine(personDid).find((m) => m.memberId === memberId)!;
  }

  /** Say no. Kept, so our staff see it was declined rather than wondering. */
  decline(personDid: string, memberId: string, now: number = Date.now()): { declined: true } {
    const member = this.invitationFor(personDid, memberId);
    member.declinedAt = new Date(now).toISOString();
    this.members.set(member.memberId, member);
    return { declined: true };
  }

  /**
   * A session for one partner, for a person who is in it: the token carries the partner's own DID and its entityId as the
   * tenant, the person's name for the record, and the person — so changing their PIN ends this session too.
   */
  session(personDid: string, entityId: string, computer?: string): PartnerSession {
    const entity = this.partner(entityId);
    const member = this.joined(entityId, personDid);
    if (!member) throw refused('NOT_FOUND', said('refuse.partnerMember.noSuchPartner'));
    const token = this.auth.mintActorToken({ role: 'partner', did: entity.did, tenant: entity.entityId, actorName: member.name, personDid, revocationKey: personDid, ...(computer ? { computer } : {}) });
    return { token: token as unknown as PartnerToken, partner: this.meOf(entity, member) };
  }

  /* ------------------------------------------------------- acting for the partner -- */

  /** WHO IS READING, ASKED AGAIN ON EVERY REQUEST: still in this partner, which is still a partner. */
  requireMember(actor: IntrospectionResult | undefined): { member: PartnerMember; entity: Entity } {
    if (actor?.role !== 'partner' || !actor.tenant || !actor.personDid) throw refused('FORBIDDEN', said('refuse.partnerMember.thisNeedsAPartnerApp'));
    const entity = this.entities.find(actor.tenant);
    const member = entity?.kind === 'partner' ? this.joined(entity.entityId, actor.personDid) : undefined;
    if (!entity || !member) throw refused('FORBIDDEN', said('refuse.partnerMember.youAreNoLongerIn'));
    return { member, entity };
  }

  /** 2027-01-01 — whether this is the number somebody signs in with: asked where they write it under what they agree to. */
  signsInWith(personDid: string, phone: string): boolean {
    const hash = hashPhone(phone ?? '');
    return Boolean(hash) && this.persons.findByDid(personDid)?.phoneHash === hash;
  }

  /**
   * 2026-12-29 — WHO IS READING, where nothing is changed: one of its people, or one of our staff looking along who still may. Every door
   * that changes something asks requireMember, which a look never passes: the guard is the first lock, this is the second.
   */
  requireReader(actor: IntrospectionResult | undefined): { entity: Entity } {
    if (!isLookingAlong(actor)) return { entity: this.requireMember(actor).entity };
    const entity = actor?.tenant ? this.entities.find(actor.tenant) : undefined;
    if (!entity || entity.kind !== 'partner' || !this.mayLook(entity.entityId, actor!.revocationKey as string)) throw refused('FORBIDDEN', said('refuse.partnerLook.ended'), { reason: 'look_ended' });
    return { entity };
  }

  me(actor: IntrospectionResult | undefined): PartnerMeView {
    if (isLookingAlong(actor)) return this.meForLook(this.requireReader(actor).entity.entityId, actor?.actorName ?? '');
    const { member, entity } = this.requireMember(actor);
    return this.meOf(entity, member);
  }

  /** The same, for one of our staff looking along: the partner's own page, with who looks. */
  meForLook(entityId: string, name: string): PartnerMeView {
    return { ...this.meOf(this.partner(entityId), { name }), looking: true };
  }

  /* ------------------------------------------------------------- an account's life -- */

  /** An account closed: every place it held in a partner is closed with it, its name and number gone. */
  forgetPerson(personDid: string, phoneHash: string, now: number = Date.now()): number {
    let touched = 0;
    for (const m of this.members.values()) {
      if (m.personDid !== personDid && m.forPersonDid !== personDid && m.phoneHash !== phoneHash) continue;
      m.removedAt ??= new Date(now).toISOString();
      m.removedBy ??= 'Closed by its owner';
      m.name = 'Closed account';
      m.phoneHash = `closed:${personDid}`;
      m.phoneEnds = '';
      this.members.set(m.memberId, m);
      touched += 1;
    }
    return touched;
  }

  /** An account is moving off a number: every open invitation still addressed to that number and to no account is theirs. */
  keepWith(personDid: string, fromHash: string): number {
    let kept = 0;
    for (const m of this.members.values()) {
      if (m.joinedAt || m.removedAt || m.declinedAt || !waitsAt(invitedOf(m), fromHash)) continue;
      m.forPersonDid = personDid;
      this.members.set(m.memberId, m);
      kept += 1;
    }
    return kept;
  }

  private meOf(entity: Entity, member: Pick<PartnerMember, 'name'>): PartnerMeView {
    // 2026-12-09 — and the office of its country, read now from that country's own card: the Partner app's Settings shows it.
    const office = this.contacts?.officeOf(entity.jurisdiction);
    const contact = this.contactName(entity.entityId);
    return { ...(contact ? { contact } : {}), entityId: entity.entityId, name: entity.name, country: entity.jurisdiction ?? '', currency: this.entities.amountsFor(entity.entityId).currency ?? entity.currency ?? '', memberName: member.name, ...(office ? { office } : {}), ...(entity.hold ? { hold: { since: entity.hold.at, reason: entity.hold.reason } } : {}) };
  }

  private partner(entityId: string): Entity {
    const entity = this.entities.find(entityId);
    if (!entity || entity.kind !== 'partner') throw refused('NOT_FOUND', said('refuse.partnerMember.thereIsNoSuchPartner'));
    return entity;
  }

  private live(entityId: string): PartnerMember[] {
    return [...this.members.values()].filter((m) => m.entityId === entityId && !m.removedAt && !m.declinedAt);
  }

  private joined(entityId: string, personDid: string): PartnerMember | undefined {
    return this.live(entityId).find((m) => m.personDid === personDid && m.joinedAt);
  }

  private invitationFor(personDid: string, memberId: string): PartnerMember {
    const person = this.persons.requireByDid(personDid);
    const member = this.members.get(memberId);
    // One answer for "no such invitation" and "not yours": an invitation id is not a way to learn whose number is whose.
    if (!member || member.joinedAt || member.removedAt || member.declinedAt || !isFor(invitedOf(member), person)) throw refused('NOT_FOUND', said('refuse.partnerMember.noSuchInvitation'));
    return member;
  }
}

function viewOf(m: PartnerMember): PartnerMemberView {
  return {
    memberId: m.memberId,
    name: m.name,
    phoneEnds: m.phoneEnds,
    state: stateOf(m),
    invitedBy: m.invitedBy,
    invitedAt: m.invitedAt,
    ...(m.joinedAt ? { joinedAt: m.joinedAt } : {}),
    ...(m.removedAt ? { removedAt: m.removedAt } : {}),
    ...(m.removedBy ? { removedBy: m.removedBy } : {}),
    ...(m.removedByStaff ? { removedByStaff: true } : {}),
  };
}

/**
 * 2026-12-09 — a person of the partner as its own administrators read them (w2-fleet 3): built from the staff view by leaving the
 * names of staff out, so a name added to the staff view later is not sent here by accident. "Closed by its owner" is no staff name.
 */
function companyViewOf(v: PartnerMemberView): PartnerMemberView {
  const shown: PartnerMemberView = { ...v };
  delete shown.invitedBy;
  if (shown.removedByStaff) delete shown.removedBy;
  return shown;
}
