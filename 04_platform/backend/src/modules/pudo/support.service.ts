import { Injectable, Optional } from '@nestjs/common';
import { randomInt } from 'crypto';
import { reaches } from '../../foundation/auth/staff-countries';
import type { Entity } from '../../foundation/entity/entity.types';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import type { MailDesk } from '../../foundation/mail/mail.desks';
import type { IncomingMail } from '../../foundation/mail/mail-incoming';
import type { MailVia } from '../../foundation/mail/mail.types';
import { maskAddress, MailService } from '../../foundation/mail/mail.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { ContactCardService } from './contact-card.service';
import { isPlausibleEmail, normalizeEmail } from './email-code.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { PartnerLedgerService } from './partner-ledger.service';
import { PartnerMemberService } from './partner-member.service';
import {
  SUPPORT_CATEGORIES,
  URGENT_CATEGORIES,
  type SupportAnswerView,
  type SupportCategory,
  type SupportInboxView,
  type SupportMessageDto,
  type SupportMessageView,
  type SupportPassedOn,
  type SupportReplyView,
  type SupportStatus,
  type SupportTurn,
} from './support.types';
import { oneWorkingDayAfter } from './working-day';

/** A closed message, and the address with it, is kept this long — then it is deleted. Answered is not closed. */
export const SUPPORT_KEPT_DAYS = 180;
/** 2026-12-29 — one that was answered, and to which nobody wrote back for this long, closes by itself: its days begin then. */
export const SUPPORT_CLOSES_AFTER_DAYS = 28;
/** Open messages one address may have at once: a person writing again is fine; a machine writing a hundred is not. */
export const SUPPORT_OPEN_PER_ADDRESS = 5;
/** What is kept of one conversation by email: past it the next one starts another. */
const REPLIES_MOST = 60;
const DAY_MS = 86_400_000;
/** No 0/O or 1/I: a reference is read out on the phone. */
const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const REFERENCE = /\bSBG-[A-HJ-NP-Z2-9]{6}\b/;

interface StoredMessage {
  reference: string;
  category: SupportCategory;
  email: string;
  message: string;
  about?: string;
  from?: string;
  locale?: string;
  at: string;
  status: SupportStatus;
  answers: SupportAnswerView[];
  closedAt?: string;
  closedBy?: string;
  /* 2026-12-29 — by email, to a country's own address. */
  via?: 'mail';
  country?: string;
  desk?: MailDesk;
  subject?: string;
  name?: string;
  files?: string[];
  cut?: boolean;
  unconfirmed?: boolean;
  startedByUs?: boolean;
  replies?: SupportReplyView[];
  passedOn?: SupportPassedOn;
  /** Since when somebody waits for us: their first words, or the last ones after an answer. */
  waitingSince?: string;
  /** The emails it is made of, by their own number: one handed in twice is one. */
  mailIds?: string[];
}

/** Who writes an answer: one of our staff, or somebody of the partner that answers in that country. */
export type SupportHand = { name: string; partner?: { entityId: string; name: string } };

/**
 * WRITING TO US (support.types.ts): the person's message, sorted by what it is about, read and answered by SeeBuyGet
 * staff by email. The person is thanked with a reference; staff read what cannot wait first, then whoever has waited
 * longest; an answer goes to the address given, and is kept with the message. Nobody has to sign in to write — the
 * person who most needs to write is the one who cannot.
 *
 * 2026-12-29 — and what is written to a country's own address (country-mail.service.ts), answered by the partner that stands in for us
 * there. Whose turn it is, is worked out each time it is asked: a partner that is on hold, or that ended, has none from that moment, and
 * its messages are ours to answer without anybody moving them.
 */
@Injectable()
export class SupportService {
  private readonly messages = new PersistentMap<string, StoredMessage>('support-messages');

  // Optional so a hand-built service still keeps what it is sent; without mail, nobody is emailed and nothing else changes.
  constructor(
    @Optional() private readonly mail?: MailService,
    @Optional() private readonly ledger?: PartnerLedgerService,
    @Optional() private readonly cards?: ContactCardService,
    @Optional() private readonly members?: PartnerMemberService,
    @Optional() private readonly events?: EventBus,
  ) {}

  /* ------------------------------------------------------------------------------------------------- written to us -- */

  /** A message as written. The address must be one an answer can go to; a form-filling machine's is dropped unread. */
  async write(dto: SupportMessageDto, now: number = Date.now()): Promise<{ reference: string }> {
    const email = normalizeEmail(dto.email);
    if (!isPlausibleEmail(email)) throw refused('VALIDATION_FAILED', said('refuse.support.anEmailAddressWeCan'), { field: 'email' });
    const message = dto.message.trim();
    if (message.length < 10) throw refused('VALIDATION_FAILED', said('refuse.support.sayALittleMoreWhat'), { field: 'message' });
    // The field people never see: what fills it is a machine. Thanked like anybody, kept by nobody.
    if (dto.website?.trim()) return { reference: this.newReference() };
    this.sweep(now);
    if (this.openOf(email).length >= SUPPORT_OPEN_PER_ADDRESS) {
      throw refused('RATE_LIMITED', said('refuse.support.youHaveSeveralMessagesWaiting'));
    }
    const stored: StoredMessage = {
      reference: this.newReference(),
      category: dto.category,
      email,
      message,
      ...(dto.about ? { about: dto.about } : {}),
      ...(dto.from ? { from: dto.from } : {}),
      ...(dto.locale ? { locale: dto.locale.slice(0, 12) } : {}),
      at: new Date(now).toISOString(),
      status: 'open',
      answers: [],
    };
    this.messages.set(stored.reference, stored);
    await this.mail?.send('support-received', { address: email }, { reference: stored.reference, category: stored.category, message }, now, { byUs: true });
    return { reference: stored.reference };
  }

  /**
   * An email that arrived at a country's address. An answer to one of ours joins what it answers — where its sender is the one we wrote
   * to, and their domain says so: anybody can write somebody else's address above an email, and words put into another's conversation
   * would be believed. Everything else is a message of its own. The sender hears that it arrived, once, and only where it is surely them.
   */
  async receive(mail: IncomingMail & { country: string; desk: MailDesk }, now: number = Date.now()): Promise<void> {
    this.sweep(now);
    if (mail.messageId && [...this.messages.values()].some((m) => m.mailIds?.includes(mail.messageId!))) return;
    const at = new Date(now).toISOString();
    const known = this.messages.get(REFERENCE.exec(mail.subject.toUpperCase())?.[0] ?? '');
    const answered = known && mail.confirmed && known.email === mail.from && (known.replies?.length ?? 0) < REPLIES_MOST ? known : undefined;
    // Somebody with several messages waiting is not given another number, and nothing they write is lost: it joins the last one.
    const open = answered ? [] : this.openOf(mail.from).filter((m) => m.country === mail.country);
    const into = answered ?? (open.length >= SUPPORT_OPEN_PER_ADDRESS ? open.sort((a, b) => b.at.localeCompare(a.at))[0] : undefined);
    const part = { ...(mail.files.length ? { files: mail.files } : {}), ...(mail.cut ? { cut: true } : {}), ...(mail.confirmed ? {} : { unconfirmed: true }) };
    let m: StoredMessage;
    if (into) {
      const { closedAt: _, closedBy: __, ...rest } = into;
      m = { ...rest, status: 'open', replies: [...(into.replies ?? []), { at, text: mail.text, ...part }].slice(-REPLIES_MOST), waitingSince: into.status === 'open' ? (into.waitingSince ?? into.at) : at, mailIds: [...(into.mailIds ?? []), ...(mail.messageId ? [mail.messageId] : [])].slice(-REPLIES_MOST) };
    } else {
      m = {
        reference: this.newReference(),
        category: mail.desk === 'finance' ? 'money' : 'other',
        email: mail.from,
        message: mail.text,
        at,
        status: 'open',
        answers: [],
        via: 'mail',
        country: mail.country,
        desk: mail.desk,
        ...(mail.subject ? { subject: mail.subject } : {}),
        ...(mail.name ? { name: mail.name } : {}),
        ...part,
        waitingSince: at,
        ...(mail.messageId ? { mailIds: [mail.messageId] } : {}),
      };
    }
    this.messages.set(m.reference, m);
    this.tellPartner(m, now);
    if (into || !mail.confirmed) return;
    await this.mail?.send('support-received', { address: m.email }, { reference: m.reference, category: m.category, message: m.message || (m.files ?? []).join(', '), ...(m.subject ? { subject: m.subject } : {}), byMail: true }, now, this.leaving(m));
  }

  /* ----------------------------------------------------------------------------------------------------- read by us -- */

  /**
   * For staff: messages in one state, urgent first, then oldest first; and how many are open per category. `scope` — the countries it is
   * read for, none for all of them; one that came from an app names no country, and is for whoever works in every one of them
   * (`everywhere`), whatever they picked. The counts say no more than the list does.
   */
  inbox(status: SupportStatus = 'open', now: number = Date.now(), scope: readonly string[] | null = null, everywhere = true): SupportInboxView {
    this.sweep(now);
    const all = [...this.messages.values()].filter((m) => (m.country ? reaches(scope ?? undefined, [m.country]) : everywhere));
    const openBy = new Map<string, number>();
    for (const m of all) if (m.status === 'open') openBy.set(m.email, (openBy.get(m.email) ?? 0) + 1);
    const items = all
      .filter((m) => m.status === status)
      .sort((a, b) => Number(this.urgent(b)) - Number(this.urgent(a)) || (status === 'open' ? since(a).localeCompare(since(b)) : b.at.localeCompare(a.at)))
      .map((m) => this.view(m, (openBy.get(m.email) ?? 0) - (m.status === 'open' ? 1 : 0), now));
    const counts = SUPPORT_CATEGORIES.map((category) => ({ category, open: all.filter((m) => m.status === 'open' && m.category === category).length }));
    return { status, counts, items, keptDays: SUPPORT_KEPT_DAYS };
  }

  /** The country a message was sent to, for staff separated by country. None: written from an app, read by whoever works in every country. */
  countriesOf(reference: string): string[] | null {
    const m = this.messages.get(reference.trim().toUpperCase());
    return m ? (m.country ? [m.country] : []) : null;
  }

  /** A member of staff answers: by email, to the address given, and the answer is kept with the message. A partner's people, where it is theirs. */
  async answer(reference: string, text: string, by: string | SupportHand, now: number = Date.now()): Promise<SupportMessageView> {
    const hand = typeof by === 'string' ? { name: by } : by;
    const m = this.require(reference, hand.partner?.entityId);
    if (m.status === 'closed') throw refused('INVALID_STATE', said('refuse.support.thisMessageIsClosedA'));
    if (hand.partner) this.requireTurn(m, hand.partner.entityId);
    const answer = text.trim();
    if (!answer) throw refused('VALIDATION_FAILED', said('refuse.support.writeTheAnswer'), { field: 'text' });
    // Handed to the mail before it is recorded. `mailed` says whether it LEFT: until a mail provider is wired it waits in
    // the outbox, and the console says so beside the answer rather than letting it read as sent. The mail is signed
    // "SeeBuyGet support", never the member's name (the owner, 2026-12-09): who answered stays here, for staff only.
    const asked = m.replies?.at(-1)?.text || m.message;
    const handed = (await this.mail?.send('support-answer', { address: m.email }, { reference: m.reference, asked, answer, ...(m.subject ? { subject: m.subject } : {}) }, now, this.leaving(m))) ?? false;
    const next: StoredMessage = { ...m, status: 'answered', answers: [...m.answers, this.written(hand, answer, handed, now)] };
    this.messages.set(m.reference, next);
    this.changed(next);
    return this.view(next, 0, now);
  }

  /** Done with: kept for SUPPORT_KEPT_DAYS from now, then deleted with the address. A partner closes what was answered, and nothing else. */
  close(reference: string, by: string | SupportHand, now: number = Date.now()): SupportMessageView {
    const hand = typeof by === 'string' ? { name: by } : by;
    const m = this.require(reference, hand.partner?.entityId);
    if (m.status === 'closed') return this.view(m, 0, now);
    if (hand.partner) {
      this.requireTurn(m, hand.partner.entityId);
      if (!m.answers.length) throw refused('INVALID_STATE', said('refuse.support.answerOrPassOn'));
    }
    const next: StoredMessage = { ...m, status: 'closed', closedAt: new Date(now).toISOString(), closedBy: hand.name };
    this.messages.set(m.reference, next);
    this.changed(next);
    return this.view(next, 0, now);
  }

  /* ---------------------------------------------------------------------------------------- the partner that answers -- */

  /** The partner that answers in a country: the one that stands in for us there, switched on and not on hold. */
  partnerAt(country: string | undefined): Entity | undefined {
    const partner = this.ledger?.partnerAt(country);
    return partner?.hold ? undefined : partner;
  }

  /** What was written to its country's addresses, as the partner reads it: also what it passed on, and what we answered in its place. */
  forPartner(entityId: string, now: number = Date.now()): SupportMessageView[] {
    this.sweep(now);
    const order: Record<SupportStatus, number> = { open: 0, answered: 1, closed: 2 };
    return [...this.messages.values()]
      .filter((m) => this.readBy(m, entityId))
      .sort((a, b) => order[a.status] - order[b.status] || (a.status === 'open' ? since(a).localeCompare(since(b)) : lastOf(b).localeCompare(lastOf(a))))
      .map((m) => this.view(m, 0, now));
  }

  /** Not for the partner to settle: to us, with why. From here it reads what we answer, and answers no more. */
  passOn(reference: string, why: string, hand: SupportHand & { partner: { entityId: string; name: string } }, now: number = Date.now()): SupportMessageView {
    const m = this.require(reference, hand.partner.entityId);
    this.requireTurn(m, hand.partner.entityId);
    const words = why.trim();
    if (words.length < 3) throw refused('VALIDATION_FAILED', said('refuse.support.sayWhyPassedOn'), { field: 'why' });
    const { closedAt: _, closedBy: __, ...rest } = m;
    const next: StoredMessage = { ...rest, status: 'open', waitingSince: new Date(now).toISOString(), passedOn: { at: new Date(now).toISOString(), by: hand.name, why: words } };
    this.messages.set(m.reference, next);
    this.changed(next);
    return this.view(next, 0, now);
  }

  /** The partner writes first, to somebody it works with, from its country's address: a conversation like any other, begun by us. */
  async first(to: { email: string; name: string }, words: { desk: MailDesk; subject: string; text: string }, country: string, hand: SupportHand, now: number = Date.now()): Promise<SupportMessageView> {
    const via = this.mail?.deskFor(country, words.desk);
    if (!via) throw refused('INVALID_STATE', said('refuse.support.addressNotOn'));
    const email = normalizeEmail(to.email);
    const reference = this.newReference();
    const at = new Date(now).toISOString();
    const [subject, text] = [words.subject.replace(/\s+/g, ' ').trim(), words.text.trim()];
    const handed = (await this.mail?.send('support-first', { address: email, name: to.name }, { reference, subject, text }, now, via)) ?? false;
    const m: StoredMessage = { reference, category: words.desk === 'finance' ? 'money' : 'other', email, name: to.name, message: '', at, status: 'answered', answers: [this.written(hand, text, handed, now)], via: 'mail', country, desk: words.desk, subject, startedByUs: true };
    this.messages.set(reference, m);
    this.changed(m);
    return this.view(m, 0, now);
  }

  /** What a partner has not answered in time: for its contact with us (staff-notice.sources.ts). */
  late(now: number = Date.now()): Array<{ reference: string; country: string; entityId: string; since: string }> {
    return [...this.messages.values()].flatMap((m) => {
      if (m.status !== 'open') return [];
      const partner = this.turnOf(m);
      return partner && this.dueOf(m) <= now ? [{ reference: m.reference, country: m.country!, entityId: partner.entityId, since: since(m) }] : [];
    });
  }

  /* -------------------------------------------------------------------------------------------------------- inside -- */

  private turnOf(m: StoredMessage): Entity | undefined {
    return m.via === 'mail' && !m.passedOn ? this.partnerAt(m.country) : undefined;
  }

  /** Where our emails about it leave from: the desk it came to; and whether its foot says that a partner answers, which is so only while one does. */
  private leaving(m: StoredMessage): MailVia {
    return { ...this.mail?.deskFor(m.country, m.desk), ...(this.turnOf(m) ? {} : { byUs: true }) };
  }

  private readBy(m: StoredMessage, entityId: string): boolean {
    return m.via === 'mail' && this.ledger?.partnerAt(m.country)?.entityId === entityId;
  }

  private requireTurn(m: StoredMessage, entityId: string): void {
    if (this.turnOf(m)?.entityId !== entityId) throw refused('INVALID_STATE', said('refuse.support.weAnswerThisOne'));
  }

  private written(hand: SupportHand, text: string, handed: boolean, now: number): SupportAnswerView {
    return { by: hand.name, ...(hand.partner ? { partner: hand.partner.name } : {}), at: new Date(now).toISOString(), text, mailed: handed && (this.mail?.delivers() ?? false) };
  }

  /** When an answer is due, by the days that country works. */
  private dueOf(m: StoredMessage): number {
    const partner = this.partnerAt(m.country);
    return oneWorkingDayAfter(Date.parse(since(m)), m.country, partner ? this.cards?.of(partner.entityId)?.closedDates : undefined);
  }

  private tellPartner(m: StoredMessage, now: number): void {
    const partner = this.turnOf(m);
    this.changed(m);
    if (!partner) return;
    const address = this.mail?.deskFor(m.country, m.desk)?.desks.addresses[m.desk ?? 'support'] ?? '';
    this.members?.tellOf(partner.entityId, 'mail', said('partner.mail.title', { subject: m.subject || m.reference }), said('partner.mail.body', { name: m.name ?? maskAddress(m.email), address }), `partner-mail:${m.reference}:${since(m)}:${now}`);
  }

  /** Whoever has it open reads it at once (live.service.ts). */
  private changed(m: StoredMessage): void {
    const partnerEntityId = m.via === 'mail' ? this.ledger?.partnerAt(m.country)?.entityId : undefined;
    if (partnerEntityId) void this.events?.publish(GlosEvent.Pudo.PartnerMail, { partnerEntityId, reference: m.reference }, { source: 'pudo' }).catch(() => undefined);
  }

  private openOf(email: string): StoredMessage[] {
    return [...this.messages.values()].filter((m) => m.email === email && m.status === 'open');
  }

  /** One message; for a partner, one it reads — another's is no message at all. */
  private require(reference: string, partnerId?: string): StoredMessage {
    const m = this.messages.get(reference.trim().toUpperCase());
    if (!m || (partnerId && !this.readBy(m, partnerId))) throw refused('NOT_FOUND', said('refuse.support.noMessageWithThatReference'));
    return m;
  }

  private urgent(m: StoredMessage): boolean {
    return URGENT_CATEGORIES.includes(m.category);
  }

  private view(m: StoredMessage, others: number, now: number = Date.now()): SupportMessageView {
    const { mailIds: _, waitingSince: __, via, ...rest } = m;
    const partner = this.turnOf(m);
    const turn: SupportTurn = partner ? { kind: 'partner', entityId: partner.entityId, name: partner.name } : { kind: 'staff' };
    const due = m.status === 'open' && via === 'mail' ? this.dueOf(m) : undefined;
    return {
      ...rest,
      via: via ?? 'app',
      answers: [...m.answers],
      replies: [...(m.replies ?? [])],
      turn,
      urgent: this.urgent(m),
      others: Math.max(0, others),
      ...(due !== undefined ? { dueAt: new Date(due).toISOString(), ...(due <= now ? { late: true } : {}) } : {}),
    };
  }

  private newReference(): string {
    for (;;) {
      let ref = 'SBG-';
      for (let i = 0; i < 6; i += 1) ref += REF_ALPHABET[randomInt(0, REF_ALPHABET.length)];
      if (!this.messages.has(ref)) return ref;
    }
  }

  /** What was answered and heard nothing more of is closed; a closed message past its keeping is deleted, the address with it. */
  private sweep(now: number): void {
    for (const [ref, m] of this.messages) {
      if (m.status === 'answered') {
        const last = Date.parse(m.answers.at(-1)?.at ?? m.at);
        if (now - last > SUPPORT_CLOSES_AFTER_DAYS * DAY_MS) this.messages.set(ref, { ...m, status: 'closed', closedAt: new Date(last + SUPPORT_CLOSES_AFTER_DAYS * DAY_MS).toISOString() });
      }
      const closed = this.messages.get(ref);
      if (closed?.status === 'closed' && closed.closedAt && now - Date.parse(closed.closedAt) > SUPPORT_KEPT_DAYS * DAY_MS) this.messages.delete(ref);
    }
  }
}

const since = (m: Pick<StoredMessage, 'waitingSince' | 'at'>): string => m.waitingSince ?? m.at;
const lastOf = (m: Pick<StoredMessage, 'answers' | 'replies' | 'at'>): string => [m.at, m.answers.at(-1)?.at ?? '', m.replies?.at(-1)?.at ?? ''].sort().at(-1)!;
