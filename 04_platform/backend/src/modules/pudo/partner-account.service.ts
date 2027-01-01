import { Injectable, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { FieldEncryption } from '../../foundation/data-firewall/field-encryption.service';
import { CompanyDocumentService } from '../../foundation/entity/company-documents.service';
import { CompanyReadinessService, type ReadinessItem } from '../../foundation/entity/company-readiness.service';
import { EntityService } from '../../foundation/entity/entity.service';
import type { Entity } from '../../foundation/entity/entity.types';
import { sameSigner, type Signer } from '../../foundation/entity/same-person';
import { ibanProblem, SEPA_IBAN_LENGTH } from '../../foundation/payouts/iban';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { accountOf } from './bank-file';
import { CarrierPermitService } from './carrier-permit.service';
import { partnerAccountOn } from './country-checklist';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import type { AccountState, AccountWanted, PartnerAccountChecked, PartnerAccountEvent, PartnerAccountShown, PartnerAccountStaffView, PartnerAccountTurnedDown, PartnerAccountView } from './partner-bank.types';
import { PartnerContactService } from './partner-contact.service';
import { PartnerMemberService } from './partner-member.service';

type Signed = { name: string; key?: string; at: string };
interface KeptAccount {
  accountId: string;
  bankName: string;
  holder: string;
  /** The whole number, sealed: opened for our staff who check it, and to see that a file is about this account. */
  numberSealed: string;
  ends: string;
  currency: string;
  /** The bank's letter, among the company's papers. */
  documentId: string;
  givenBy: string;
  givenAt: string;
  /**
   * The company said yes to what the account is for, and that we read its lines, when it gave it. 2027-01-01 — signed, not ticked: the name as
   * it was written, the person who was signed in, the end of the number they sign in with and wrote again, and which wording they read.
   */
  agreed: { at: string; name: string; key: string; phoneEnds: string; terms: string };
  first?: Signed;
  second?: Signed;
  turnedDown?: Signed & { reason: string };
  /** Another was given before this one was decided on. */
  withdrawnAt?: string;
  /** Another was confirmed in its place. */
  replacedAt?: string;
}
interface AccountBook {
  entityId: string;
  /** As they were given, the last one last. None is ever taken out: which account was in use when is what a dispute asks. */
  accounts: KeptAccount[];
}

/** The key of the line it adds to a partner's readiness: its papers are counted without it (partner-standing.service.ts). */
export const PARTNER_ACCOUNT_ITEM = 'partner_account';

/**
 * 2026-12-29 — THE ACCOUNT A PARTNER KEEPS FOR SEEBUYGET MONEY ALONE (partner-bank.types.ts).
 *
 * Common practice where a company works under another's name: one account for that work and nothing else, opened by the partner at its own
 * bank in its own name, which the other may read and never pay from. The partner gives it in its own app with a letter of its bank and its
 * yes; one of our staff says that number, name and letter agree, a different one confirms — and of the two, one at least is not its contact
 * (2026-12-31: whoever of the two came first, so two of us never block each other). A partner that stands in for us does not start before that. A new account goes the same way, and until it is confirmed the
 * old one stays the one in use: a changed bank account is how payments are stolen, so its people are told of every change.
 */
@Injectable()
export class PartnerAccountService {
  private readonly books = new PersistentMap<string, AccountBook>('partner-accounts');

  constructor(
    private readonly entities: EntityService,
    private readonly documents: CompanyDocumentService,
    private readonly permits: CarrierPermitService,
    @Optional() private readonly crypt?: FieldEncryption,
    @Optional() private readonly members?: PartnerMemberService,
    @Optional() private readonly contacts?: PartnerContactService,
    @Optional() readiness?: CompanyReadinessService,
  ) {
    readiness?.also((entity) => this.readinessOf(entity));
  }

  /* ---------------------------------------------------------------------------------------- read -- */

  /** Whether this partner has to have one. A carrier that sells its own trips earns its own money: it may, and does not have to. */
  wantedOf(entity: Entity): AccountWanted {
    if (entity.kind !== 'partner' || !partnerAccountOn(entity.jurisdiction)) return 'off';
    return this.permits.possibleIn(entity.jurisdiction) ? 'optional' : 'needed';
  }

  currencyOf(entity: Entity): string {
    return this.entities.amountsFor(entity.entityId).currency ?? entity.currency ?? '';
  }

  /** The one in use, with its whole number: for the service that lays a file beside it. */
  currentOf(entityId: string): (PartnerAccountShown & { number: string }) | undefined {
    const a = this.inUse(entityId);
    return a ? { ...shown(a), number: this.open(a.numberSealed) } : undefined;
  }

  viewFor(entityId: string): PartnerAccountView {
    const entity = this.partner(entityId);
    const [current, waiting, down] = [this.inUse(entityId), this.waiting(entityId), this.down(entityId)];
    return { wanted: this.wantedOf(entity), currency: this.currencyOf(entity), ...(current ? { current: shown(current) } : {}), ...(waiting ? { waiting: shown(waiting) } : {}), ...(down ? { turnedDown: down } : {}) };
  }

  staffView(entityId: string, reader: Signer): PartnerAccountStaffView {
    const entity = this.partner(entityId);
    const [current, waiting, down] = [this.inUse(entityId), this.waiting(entityId), this.down(entityId)];
    const legalName = this.entities.recordOf(entityId).legalName;
    return {
      entityId,
      name: entity.name,
      country: entity.jurisdiction ?? '',
      ...(legalName ? { legalName } : {}),
      wanted: this.wantedOf(entity),
      currency: this.currencyOf(entity),
      ...(current ? { current: this.whole(entityId, current, reader) } : {}),
      ...(waiting ? { waiting: this.whole(entityId, waiting, reader) } : {}),
      ...(down ? { turnedDown: down } : {}),
      history: historyOf(this.accountsOf(entityId)),
    };
  }

  /** The letter one account was given with. */
  letterOf(entityId: string, accountId: string): { bytes: Buffer; contentType: string } {
    this.partner(entityId);
    const a = this.accountsOf(entityId).find((x) => x.accountId === accountId);
    if (!a) throw refused('NOT_FOUND', said('refuse.partnerBank.nothingToCheck'));
    return this.documents.file(entityId, a.documentId);
  }

  /** Where it stands, for a list: `first` and `second` wait for our staff. */
  stateOf(entityId: string): AccountState {
    const w = this.waiting(entityId);
    if (w) return w.first ? 'second' : 'first';
    return this.inUse(entityId) ? 'confirmed' : this.down(entityId) ? 'turned_down' : 'none';
  }

  /** When something last happened with it, and when it was confirmed. */
  timesOf(entityId: string): { lastAt?: string; confirmedAt?: string } {
    const lastAt = historyOf(this.accountsOf(entityId))[0]?.at;
    const confirmedAt = this.inUse(entityId)?.second?.at;
    return { ...(lastAt ? { lastAt } : {}), ...(confirmedAt ? { confirmedAt } : {}) };
  }

  /** Every partner that has to have one, and those that gave one anyway. */
  partners(): Entity[] {
    return this.entities.list().filter((e) => e.kind === 'partner' && (this.wantedOf(e) === 'needed' || this.books.has(e.entityId)));
  }

  /** What waits for our staff: one to look at, or one that a second person confirms (staff-notice.sources.ts). */
  staffWaiting(): Array<{ entityId: string; country: string; at: string; first?: { name: string; key?: string } }> {
    return this.partners().flatMap((e) => {
      const w = this.waiting(e.entityId);
      return w ? [{ entityId: e.entityId, country: e.jurisdiction ?? '', at: w.first?.at ?? w.givenAt, ...(w.first ? { first: { name: w.first.name, key: w.first.key } } : {}) }] : [];
    });
  }

  private readinessOf(entity: Entity): ReadinessItem[] {
    if (this.wantedOf(entity) !== 'needed') return [];
    const currency = this.currencyOf(entity);
    return [{ key: PARTNER_ACCOUNT_ITEM, met: Boolean(this.inUse(entity.entityId)), label: `A bank account of its own in ${currency || 'its money'}, only for SeeBuyGet money: given by the company in the Partner app with a letter of its bank, and confirmed by two of us`, vars: { currency } }];
  }

  /* ---------------------------------------------------------------------------------- the partner -- */

  /** The company gives its account, with its bank's letter and its yes. One given before and not decided on yet makes room. */
  give(entityId: string, input: { bankName: string; holder: string; number: string; letter: string; agreed: boolean; signedName: string; signedPhone: string; terms: string }, by: { name: string; key: string }, now: number = Date.now()): PartnerAccountView {
    const entity = this.partner(entityId);
    if (this.wantedOf(entity) === 'off') throw refused('INVALID_STATE', said('refuse.partnerBank.notAskedHere'));
    if (!input.agreed) throw refused('FIELD_REQUIRED', said('refuse.partnerBank.sayYesFirst'), { field: 'agreed' });
    const bankName = input.bankName?.trim();
    const holder = input.holder?.trim();
    if (!bankName) throw refused('FIELD_REQUIRED', said('refuse.partnerBank.whichBank'), { field: 'bankName' });
    if (!holder) throw refused('FIELD_REQUIRED', said('refuse.partnerBank.whoseName'), { field: 'holder' });
    const signedName = input.signedName?.replace(/\s+/g, ' ').trim() ?? '';
    if (!/\p{L}.*\p{L}/u.test(signedName)) throw refused('FIELD_REQUIRED', said('refuse.partnerBank.whoAgrees'), { field: 'signedName' });
    if (this.members && !this.members.signsInWith(by.key, input.signedPhone)) throw refused('VALIDATION_FAILED', said('refuse.partnerBank.notYourNumber'), { field: 'signedPhone' });
    const number = accountOf(input.number ?? '');
    if (!numberReads(number)) throw refused('VALIDATION_FAILED', said('refuse.partnerBank.numberReadsWrong'), { field: 'number' });
    const current = this.inUse(entityId);
    if (current && this.open(current.numberSealed) === number) throw refused('CONFLICT', said('refuse.partnerBank.thatOneIsInUse'), { field: 'number' });
    const before = this.accountsOf(entityId);
    const ends = number.slice(-4);
    const same = before.filter((a) => a.ends === ends).length;
    // The paper first: a file that is no paper refuses here, before anything is kept.
    const paper = this.documents.upload({ entityId, kind: 'bank_confirmation', title: `${bankName} …${ends}`, dataUrl: input.letter, relatesTo: same ? `…${ends}/${same + 1}` : `…${ends}`, by: by.name, byKey: by.key }, now);
    const at = new Date(now).toISOString();
    const given: KeptAccount = { accountId: `pa_${randomBytes(8).toString('hex')}`, bankName, holder, numberSealed: this.seal(number), ends, currency: this.currencyOf(entity), documentId: paper.documentId, givenBy: by.name, givenAt: at, agreed: { at, name: signedName, key: by.key, phoneEnds: input.signedPhone.replace(/\D/g, '').slice(-3), terms: input.terms } };
    this.books.set(entityId, { entityId, accounts: [...before.map((a) => (isWaiting(a) ? { ...a, withdrawnAt: at } : a)), given] });
    // Somebody of the company gave ANOTHER account: everybody of the company hears it, before it is used.
    if (current) this.members?.tellAccount(entityId, { what: 'given', bank: bankName, ends, by: by.name, at });
    return this.viewFor(entityId);
  }

  /* --------------------------------------------------------------------------------------- staff -- */

  /** Right, said by one and confirmed by a different one; or not right, by either, with why: the company reads it. */
  decide(entityId: string, input: { accountId: string; right: boolean; reason?: string }, staff: { name: string; key: string }, now: number = Date.now()): PartnerAccountStaffView {
    this.partner(entityId);
    const a = this.waiting(entityId);
    if (!a || a.accountId !== input.accountId) throw refused('INVALID_STATE', said('refuse.partnerBank.nothingToCheck'));
    const at = new Date(now).toISOString();
    const signed: Signed = { name: staff.name, key: staff.key, at };
    const paper = this.documents.get(entityId, a.documentId);
    if (!input.right) {
      const reason = input.reason?.trim();
      if (!reason) throw refused('FIELD_REQUIRED', said('refuse.partnerBank.sayWhatIsWrong'), { field: 'reason' });
      if (paper.status === 'awaiting_verification' || paper.status === 'verified') this.documents.reject(entityId, a.documentId, staff.name, reason, now);
      this.keep(entityId, { ...a, turnedDown: { ...signed, reason } });
      this.members?.tellAccount(entityId, { what: 'turned_down', bank: a.bankName, ends: a.ends, reason, at });
      return this.staffView(entityId, staff);
    }
    if (!a.first) {
      this.keep(entityId, { ...a, first: signed });
      return this.staffView(entityId, staff);
    }
    if (sameSigner(a.first, staff)) throw refused('FORBIDDEN', said('refuse.partnerBank.anotherConfirms'));
    // Somebody who is not its contact looked at it first: then its contact may be the second.
    if (this.contacts?.isContact(entityId, a.first.key)) this.contacts.refuseContact(entityId, staff.key);
    if (paper.status === 'awaiting_verification') this.documents.verify(entityId, a.documentId, staff.name, now, staff.key);
    else if (paper.status !== 'verified') throw refused('INVALID_STATE', said('refuse.partnerBank.letterDoesNotCount'));
    const before = this.inUse(entityId);
    if (before) this.keep(entityId, { ...before, replacedAt: at });
    this.keep(entityId, { ...a, second: signed });
    this.members?.tellAccount(entityId, { what: 'confirmed', bank: a.bankName, ends: a.ends, at });
    return this.staffView(entityId, staff);
  }

  /* -------------------------------------------------------------------------------------- inside -- */

  private accountsOf(entityId: string): KeptAccount[] {
    return this.books.get(entityId)?.accounts ?? [];
  }
  private inUse(entityId: string): KeptAccount | undefined {
    return this.accountsOf(entityId).filter((a) => a.second && !a.replacedAt).pop();
  }
  private waiting(entityId: string): KeptAccount | undefined {
    return this.accountsOf(entityId).filter(isWaiting).pop();
  }
  /** Turned down, and nothing given since. */
  private down(entityId: string): PartnerAccountTurnedDown | undefined {
    const last = this.accountsOf(entityId).slice(-1)[0];
    return last?.turnedDown ? { bankName: last.bankName, ends: last.ends, at: last.turnedDown.at, reason: last.turnedDown.reason } : undefined;
  }

  private whole(entityId: string, a: KeptAccount, reader: Signer): PartnerAccountChecked {
    const number = this.open(a.numberSealed);
    const also = [...this.books.values()].find((b) => b.entityId !== entityId && b.accounts.some((x) => x.ends === a.ends && !x.turnedDown && !x.withdrawnAt && !x.replacedAt && this.open(x.numberSealed) === number));
    const alsoOf = also ? this.entities.find(also.entityId)?.name : undefined;
    return { ...shown(a), number, documentId: a.documentId, ...(a.agreed ? { agreedEnds: a.agreed.phoneEnds } : {}), ...(a.first ? { firstBy: a.first.name, firstAt: a.first.at, ...(sameSigner(a.first, reader) ? { firstMine: true } : this.contacts?.isContact(entityId, a.first.key) && this.contacts.isContact(entityId, reader.key) ? { bothContacts: true } : {}) } : {}), ...(alsoOf ? { alsoOf } : {}) };
  }

  private keep(entityId: string, next: KeptAccount): void {
    this.books.set(entityId, { entityId, accounts: this.accountsOf(entityId).map((a) => (a.accountId === next.accountId ? next : a)) });
  }

  private seal(s: string): string {
    return this.crypt ? `enc:${this.crypt.encrypt(s)}` : s;
  }
  private open(s: string): string {
    return s.startsWith('enc:') && this.crypt ? this.crypt.decrypt(s.slice(4)) : s;
  }

  private partner(entityId: string): Entity {
    const entity = this.entities.find(entityId);
    if (!entity || entity.kind !== 'partner') throw refused('NOT_FOUND', said('refuse.partnerMember.thereIsNoSuchPartner'));
    return entity;
  }
}

const isWaiting = (a: KeptAccount): boolean => !a.second && !a.turnedDown && !a.withdrawnAt;
const shown = (a: KeptAccount): PartnerAccountShown => ({ accountId: a.accountId, bankName: a.bankName, holder: a.holder, ends: a.ends, currency: a.currency, givenAt: a.givenAt, givenBy: a.givenBy, ...(a.second ? { confirmedAt: a.second.at } : {}), ...(a.agreed ? { agreedBy: a.agreed.name, agreedAt: a.agreed.at } : {}) });
/** A number of a country that writes its accounts as an IBAN is checked as one; elsewhere a bank's own number, with at least five signs. */
function numberReads(n: string): boolean {
  if (n.length < 5 || n.length > 34 || !/\d{3}/.test(n)) return false;
  return /^[A-Z]{2}\d{2}/.test(n) && SEPA_IBAN_LENGTH[n.slice(0, 2)] ? ibanProblem(n) === undefined : true;
}
/** Everything that happened with its accounts, newest first. */
function historyOf(accounts: KeptAccount[]): PartnerAccountEvent[] {
  return accounts
    .flatMap((a): PartnerAccountEvent[] => [
      { at: a.givenAt, by: a.givenBy, what: 'given', ends: a.ends },
      ...(a.first ? [{ at: a.first.at, by: a.first.name, what: 'first' as const, ends: a.ends }] : []),
      ...(a.second ? [{ at: a.second.at, by: a.second.name, what: 'confirmed' as const, ends: a.ends }] : []),
      ...(a.turnedDown ? [{ at: a.turnedDown.at, by: a.turnedDown.name, what: 'turned_down' as const, ends: a.ends, reason: a.turnedDown.reason }] : []),
    ])
    .reverse()
    .sort((x, y) => y.at.localeCompare(x.at));
}
