import { Injectable, Logger, OnModuleInit, Optional } from '@nestjs/common';
import { randomInt } from 'crypto';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { StaffCountryRegistry } from '../../foundation/auth/staff-country.registry';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { EntityService } from '../../foundation/entity/entity.service';
import { OperatorAccountService, operatorKey } from '../../foundation/entity/operator-account.service';
import { type CountryDesks, countryMailDomain, deskAddresses, MAIL_DESKS, type MailDesk } from '../../foundation/mail/mail.desks';
import { incomingKey, isOurs, readIncoming, type IncomingEnvelope } from '../../foundation/mail/mail-incoming';
import { MailService } from '../../foundation/mail/mail.service';
import { PresenceService } from '../../foundation/presence/presence.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { AccountService } from './account.service';
import type { CountryMailPage, CountryMailRow, CountryMailState, IncomingMailAnswer } from './country-mail.types';
import { refused } from './notice-words/refuse';
import { countryName, said } from './notice-words/say';
import { PersonService } from './person.service';
import { ReaderLanguageService } from './reader-language.service';
import { SupportService } from './support.service';

interface KeptCountryMail {
  country: string;
  /** The domain all of this is about: where the server names another one since, nothing here counts any more. */
  domain: string;
  test?: { at: string; by: string; desks: Record<MailDesk, { code: string; sent: boolean; cameAt?: string }> };
  on?: { at: string; by: string };
  notTakenSince?: string;
  lastAt?: string;
  automatic?: number;
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const newCode = (): string => `TEST-${Array.from({ length: 6 }, () => CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)]).join('')}`;
const CODE = /\bTEST-[A-HJ-NP-Z2-9]{6}\b/;

/**
 * 2026-12-29 — A COUNTRY'S OWN MAIL ADDRESSES (foundation/mail/mail.desks.ts; the owner's third decision: support@ethiopia.seebuyget.com).
 *
 * NONE IS USED BEFORE IT WAS SEEN TO WORK BOTH WAYS. An address that sends and does not receive is worse than none: people answer, and
 * nobody ever knows. So an administrator sends themselves a test from each of the two, answers both, and only when both answers have
 * arrived here can the country be switched on. Should the provider later stop taking a country's address, its emails leave from our own
 * sender, whoever set it up reads since when, and no email is lost over it.
 *
 * What arrives at an address goes to the people who answer there (support.service.ts). What arrives for a country that is not switched on,
 * or for a name that does not exist, is turned away at the door, so that whoever wrote hears it from their own mail program.
 */
@Injectable()
export class CountryMailService implements OnModuleInit {
  private readonly logger = new Logger(CountryMailService.name);
  private readonly kept = new PersistentMap<string, KeptCountryMail>('country-mail');

  constructor(
    private readonly mail: MailService,
    private readonly entities: EntityService,
    private readonly presence: PresenceService,
    private readonly support: SupportService,
    @Optional() private readonly staff?: OperatorAccountService,
    @Optional() private readonly persons?: PersonService,
    @Optional() private readonly accounts?: AccountService,
    @Optional() private readonly registry?: StaffCountryRegistry,
    @Optional() private readonly readers?: ReaderLanguageService,
  ) {}

  onModuleInit(): void {
    this.mail.useDesks({
      desksOf: (country) => this.desksOf(country),
      countryOf: (address) => this.countryOf(address),
      notTaken: (country) => this.notTaken(country),
    });
  }

  /* ----------------------------------------------------------------------------------- what an email is written with -- */

  isOn(country: string | undefined): boolean {
    return Boolean(country && this.of(country)?.on);
  }

  desksOf(country: string | undefined): CountryDesks | undefined {
    return country && this.isOn(country) ? this.desks(country.toUpperCase()) : undefined;
  }

  private desks(country: string): CountryDesks {
    const name = nameOf(country);
    const partner = this.support.partnerAt(country);
    const company = partner ? this.entities.find(partner.entityId) : this.entities.forJurisdiction(country);
    const legal = company ? (this.entities.recordOf(company.entityId).legalName ?? company.name) : undefined;
    const number = company?.record?.registrationNumber;
    return {
      country,
      name,
      addresses: deskAddresses(name, this.domain()),
      ...(partner ? { answers: partner.name } : {}),
      ...(legal ? { company: { name: legal, ...(number ? { number } : {}) } } : {}),
    };
  }

  /** Which country somebody we write to is in: where the shop, hub, store, vehicle or fleet they sign in with is; else the country their app reads. */
  private countryOf(address: string): string | undefined {
    const person = quietly(() => this.persons?.findByEmail(address));
    const dids = [...(person?.roles ?? []).filter((r) => r.status === 'active').map((r) => r.entityDid), ...(quietly(() => this.accounts?.didsOfEmail(address)) ?? [])];
    for (const did of dids) {
      for (const kind of ['counter', 'vendor', 'driver', 'fleet'] as const) {
        const country = this.registry?.countriesOf(kind, did)?.[0];
        if (country) return country;
      }
    }
    return this.readers?.ofAddress(address)?.wordsCountry;
  }

  private notTaken(country: string, now: number = Date.now()): void {
    const k = this.of(country);
    if (!k?.on || k.notTakenSince) return;
    this.kept.set(k.country, { ...k, notTakenSince: new Date(now).toISOString() });
    this.logger.error(`The mail provider does not send from the addresses of ${k.country} any more: its emails leave from our own sender`);
  }

  /* ------------------------------------------------------------------------------------------------- setting it up -- */

  page(): CountryMailPage {
    const from = this.mail.connection();
    const countries = new Set([...this.presence.list().filter((p) => p.level !== 'observed').map((p) => p.jurisdiction), ...[...this.kept.values()].map((k) => k.country)]);
    return {
      domain: this.domain(),
      placeholder: from.fromIsPlaceholder,
      listening: Boolean(incomingKey()),
      items: [...countries].filter(Boolean).map((c) => this.row(c)).sort((a, b) => a.name.localeCompare(b.name)),
    };
  }

  /** An email from each of the two addresses to whoever asks, to be answered. Whoever asks is one of us, with an account of their own. */
  async test(country: string, actor: Pick<IntrospectionResult, 'revocationKey'>, by: string, now: number = Date.now()): Promise<CountryMailPage> {
    const c = this.known(country);
    const me = this.staff?.onStaff().find((p) => operatorKey(p.operatorId) === actor.revocationKey);
    if (!me) throw refused('FORBIDDEN', said('refuse.countryMail.ownSignIn'));
    if (!incomingKey()) throw refused('INVALID_STATE', said('refuse.countryMail.notListening'));
    const { addresses, name } = this.desks(c);
    const desks = {} as NonNullable<KeptCountryMail['test']>['desks'];
    for (const desk of MAIL_DESKS) {
      const code = newCode();
      const sent = await this.mail.send('country-mail-test', { address: me.email, name: me.name }, { country: countryName(name, c), address: addresses[desk], code }, now, { desk, desks: this.desks(c), only: true });
      desks[desk] = { code, sent };
    }
    const was = this.of(c);
    this.kept.set(c, { country: c, domain: this.domain(), test: { at: new Date(now).toISOString(), by, desks }, ...(was?.on ? { on: was.on } : {}), ...(was?.lastAt ? { lastAt: was.lastAt } : {}), ...(was?.automatic ? { automatic: was.automatic } : {}), ...(was?.notTakenSince && !(desks.support.sent && desks.finance.sent) ? { notTakenSince: was.notTakenSince } : {}) });
    return this.page();
  }

  switch(country: string, on: boolean, by: string, now: number = Date.now()): CountryMailPage {
    const c = this.known(country);
    const k = this.of(c);
    if (on && !k?.on) {
      if (!k || this.stateOf(k) !== 'ready') throw refused('INVALID_STATE', said('refuse.countryMail.answerBothFirst'));
      const { notTakenSince: _, ...rest } = k;
      this.kept.set(c, { ...rest, on: { at: new Date(now).toISOString(), by } });
    }
    if (!on && k?.on) {
      const { on: _, notTakenSince: __, ...rest } = k;
      this.kept.set(c, rest);
    }
    return this.page();
  }

  /* --------------------------------------------------------------------------------------------------- what arrives -- */

  /** An email handed in by our own program at Cloudflare (mail-in/): believed by its signature alone. */
  async take(raw: unknown, envelope: IncomingEnvelope, now: number = Date.now()): Promise<IncomingMailAnswer> {
    const key = incomingKey();
    if (!key) throw refused('NOT_FOUND', said('refuse.countryMail.notListening'));
    if (!Buffer.isBuffer(raw) || !raw.length || !isOurs(raw, envelope, key, now)) throw refused('FORBIDDEN', said('refuse.countryMail.notSigned'));
    // Signed as they were written into a header; read as the addresses they are.
    const at = this.deskAt(decoded(envelope.to));
    if (!at) return { ok: false, refuse: 'nobody' };
    const mail = await readIncoming(raw, decoded(envelope.from));
    // Not a message anybody can read: nothing to keep, and nothing the sender could do better.
    if (!mail) return { ok: true };
    const code = CODE.exec(mail.subject)?.[0];
    if (code && this.cameBack(at.country, at.desk, code, now)) return { ok: true };
    const k = this.of(at.country);
    if (!k?.on) return { ok: false, refuse: 'nobody' };
    // A machine's answer, or one of our own emails that came round: counted, never answered.
    if (mail.automatic || mail.from.endsWith(`.${this.domain()}`) || mail.from.endsWith(`@${this.domain()}`)) {
      this.kept.set(k.country, { ...k, automatic: (k.automatic ?? 0) + 1 });
      return { ok: true };
    }
    this.kept.set(k.country, { ...k, lastAt: new Date(now).toISOString() });
    await this.support.receive({ ...mail, country: at.country, desk: at.desk }, now);
    return { ok: true };
  }

  private deskAt(address: string): { country: string; desk: MailDesk } | undefined {
    const wanted = address.trim().toLowerCase().replace(/\+[^@]*@/, '@');
    for (const k of this.kept.values()) {
      const addresses = deskAddresses(nameOf(k.country), this.domain());
      const desk = MAIL_DESKS.find((d) => addresses[d] === wanted);
      if (desk) return { country: k.country, desk };
    }
    return undefined;
  }

  private cameBack(country: string, desk: MailDesk, code: string, now: number): boolean {
    const k = this.of(country);
    if (!k?.test || k.test.desks[desk].code !== code) return false;
    const one = { ...k.test.desks[desk], cameAt: k.test.desks[desk].cameAt ?? new Date(now).toISOString() };
    this.kept.set(k.country, { ...k, test: { ...k.test, desks: { ...k.test.desks, [desk]: one } } });
    return true;
  }

  /* --------------------------------------------------------------------------------------------------------- inside -- */

  private domain(): string {
    return countryMailDomain(this.mail.connection().from);
  }

  /** What is kept of a country, where it is about the domain in use now. */
  private of(country: string): KeptCountryMail | undefined {
    const k = this.kept.get(country.toUpperCase());
    return k?.domain === this.domain() ? k : undefined;
  }

  private stateOf(k: KeptCountryMail | undefined): CountryMailState {
    if (k?.on) return 'on';
    if (!k?.test) return 'off';
    return MAIL_DESKS.every((d) => k.test!.desks[d].cameAt) ? 'ready' : 'testing';
  }

  private row(country: string): CountryMailRow {
    const k = this.of(country);
    const name = nameOf(country);
    const addresses = deskAddresses(name, this.domain());
    const partner = this.support.partnerAt(country);
    return {
      country,
      name,
      state: this.stateOf(k),
      ...addresses,
      ...(partner ? { partner: partner.name } : {}),
      ...(k?.test ? { testedAt: k.test.at, testedBy: k.test.by, tries: MAIL_DESKS.map((desk) => ({ desk, address: addresses[desk], sent: k.test!.desks[desk].sent, ...(k.test!.desks[desk].cameAt ? { cameAt: k.test!.desks[desk].cameAt } : {}) })) } : {}),
      ...(k?.on ? { onSince: k.on.at, onBy: k.on.by } : {}),
      ...(k?.notTakenSince ? { notTakenSince: k.notTakenSince } : {}),
      ...(k?.lastAt ? { lastAt: k.lastAt } : {}),
      automatic: k?.automatic ?? 0,
    };
  }

  private known(country: string): string {
    const c = country.trim().toUpperCase();
    if (!catalogueEntry(c) || !this.page().items.some((i) => i.country === c)) throw refused('NOT_FOUND', said('refuse.countryMail.noSuchCountry'));
    return c;
  }
}

const nameOf = (country: string): string => catalogueEntry(country)?.name ?? country;

const decoded = (address: string): string => quietly(() => decodeURIComponent(address)) ?? address;

function quietly<T>(f: () => T): T | undefined {
  try {
    return f();
  } catch {
    return undefined;
  }
}
