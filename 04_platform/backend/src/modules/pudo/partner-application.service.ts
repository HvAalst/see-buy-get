import { Injectable, Optional } from '@nestjs/common';
import { randomInt } from 'crypto';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { EntityService } from '../../foundation/entity/entity.service';
import { isPlausiblePhone, normalizePhone } from '../../foundation/identity/phone';
import { MailService } from '../../foundation/mail/mail.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { isPlausibleEmail, normalizeEmail } from './email-code.service';
import { countryName, noticeLangOf, said } from './notice-words/say';
import { refused } from './notice-words/refuse';
import type { PartnerApplicationView, PartnerApplications, PartnerApplyDto } from './partner-application.types';
import { PartnerMemberService } from './partner-member.service';

/** A decided application, and the person's details with it, is kept this long — then it is deleted. */
export const APPLICATION_KEPT_DAYS = 180;
/** Open ones an address or a number may have at once: a second company is fine, a machine is not. */
export const APPLICATIONS_OPEN = 3;
const DAY_MS = 86_400_000;
/** No 0/O or 1/I: a reference is read out on the phone. */
const REF_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

/**
 * A COMPANY APPLIES TO BECOME A PARTNER (partner-application.types.ts), from the page at seebuyget.com/partner. It is thanked with a
 * reference by email; our staff read it in The companies, and one of them goes on with it — a company is made as a draft and the
 * person is invited to the Partner app, where it says yes, sets its prices and sees what is still missing — or says why not now. Nothing
 * is agreed by it: a partner starts only after its papers are complete and two members of staff agreed, as before.
 */
@Injectable()
export class PartnerApplicationService {
  private readonly applications = new PersistentMap<string, PartnerApplicationView>('partner-applications');

  constructor(
    private readonly entities: EntityService,
    private readonly members: PartnerMemberService,
    @Optional() private readonly mail?: MailService,
  ) {}

  async apply(dto: PartnerApplyDto, now: number = Date.now()): Promise<{ reference: string }> {
    const company = dto.company?.trim();
    if (!company) throw refused('FIELD_REQUIRED', said('refuse.apply.company'), { field: 'company' });
    const country = catalogueEntry(dto.country?.toUpperCase());
    if (!country) throw refused('FIELD_REQUIRED', said('refuse.apply.country'), { field: 'country' });
    const contact = dto.contact?.trim();
    if (!contact) throw refused('FIELD_REQUIRED', said('refuse.apply.contact'), { field: 'contact' });
    const email = normalizeEmail(dto.email);
    if (!isPlausibleEmail(email)) throw refused('VALIDATION_FAILED', said('refuse.support.anEmailAddressWeCan'), { field: 'email' });
    // With its country code: it is the number that signs in, and a Dutch company's does not start with Kenya's.
    const typed = (dto.phone ?? '').replace(/[\s().-]/g, '').replace(/^00/, '+');
    if (!typed.startsWith('+') || !isPlausiblePhone(typed)) throw refused('PHONE_INVALID', said('refuse.apply.phone'), { field: 'phone' });
    const phone = normalizePhone(typed);
    const about = dto.about?.trim() ?? '';
    if (about.length < 20) throw refused('VALIDATION_FAILED', said('refuse.apply.tellMore'), { field: 'about' });
    // The field people never see: what fills it is a machine. Thanked like anybody, kept by nobody.
    if (dto.website?.trim()) return { reference: this.newReference() };
    this.sweep(now);
    const open = [...this.applications.values()].filter((a) => a.state === 'open' && (a.email === email || a.phone === phone)).length;
    if (open >= APPLICATIONS_OPEN) throw refused('RATE_LIMITED', said('refuse.apply.several'));
    const a: PartnerApplicationView = {
      reference: this.newReference(),
      company,
      country: country.code,
      contact,
      email,
      phone,
      about,
      ...(dto.locale ? { locale: dto.locale.slice(0, 12) } : {}),
      at: new Date(now).toISOString(),
      state: 'open',
    };
    this.applications.set(a.reference, a);
    await this.write(a, 'received');
    return { reference: a.reference };
  }

  /** For our staff: the open ones first, whoever waited longest at the top; then the decided ones, newest first. */
  list(now: number = Date.now()): PartnerApplications {
    this.sweep(now);
    const items = [...this.applications.values()].sort(
      (x, y) => Number(y.state === 'open') - Number(x.state === 'open') || (x.state === 'open' ? x.at.localeCompare(y.at) : (y.decidedAt ?? '').localeCompare(x.decidedAt ?? '')),
    );
    return { items: items.map((a) => ({ ...a })), keptDays: APPLICATION_KEPT_DAYS };
  }

  /** Go on with it, or not now with why: one member of staff, and the company is written to the same moment. */
  async decide(reference: string, takeOn: boolean, note: string | undefined, by: string, now: number = Date.now()): Promise<PartnerApplicationView> {
    const a = this.applications.get(reference.trim().toUpperCase());
    if (!a) throw refused('NOT_FOUND', said('refuse.apply.noSuch'));
    if (a.state !== 'open') throw refused('INVALID_STATE', said('refuse.apply.decided'));
    const why = note?.trim();
    if (!takeOn && !why) throw refused('FIELD_REQUIRED', said('refuse.apply.sayWhyNot'), { field: 'note' });
    const decided = { decidedAt: new Date(now).toISOString(), decidedBy: by };
    let next: PartnerApplicationView;
    if (takeOn) {
      const made = this.entities.createCompany({ kind: 'partner', jurisdiction: a.country, name: a.company }, { name: by, byStaff: true });
      this.members.invite(made.entityId, { phone: a.phone, name: a.contact }, by, now);
      next = { ...a, ...decided, state: 'taken_on', entityId: made.entityId };
    } else {
      next = { ...a, ...decided, state: 'not_now', note: why };
    }
    this.applications.set(a.reference, next);
    await this.write(next, takeOn ? 'taken_on' : 'not_now');
    return { ...next };
  }

  /** What waits for a member of staff (staff-notice.sources.ts), asked every hour: the decided ones past their days go then too, read or not. */
  staffWaiting(now: number = Date.now()): Array<{ reference: string; country: string }> {
    this.sweep(now);
    return [...this.applications.values()].filter((a) => a.state === 'open').map((a) => ({ reference: a.reference, country: a.country }));
  }

  /** 2026-12-29 — the country it wants to work in, for the contact chosen with it. */
  countryOf(reference: string): string | undefined {
    return this.applications.get(reference.trim().toUpperCase())?.country;
  }

  /** The country it wants to work in: whose staff read it and decide (StaffCountryRegistry). */
  countriesOf(reference: string): string[] | null {
    const a = this.applications.get(reference.trim().toUpperCase());
    return a ? [a.country] : null;
  }

  private async write(a: PartnerApplicationView, step: 'received' | 'taken_on' | 'not_now'): Promise<void> {
    const lang = noticeLangOf(a.locale);
    const country = countryName(catalogueEntry(a.country)?.name ?? a.country, a.country);
    await this.mail?.send('partner-application', { address: a.email, lang }, { reference: a.reference, company: a.company, country, step, ...(step === 'not_now' && a.note ? { reason: a.note } : {}) }).catch(() => false);
  }

  private newReference(): string {
    for (;;) {
      let ref = 'SBG-';
      for (let i = 0; i < 6; i += 1) ref += REF_ALPHABET[randomInt(0, REF_ALPHABET.length)];
      if (!this.applications.has(ref)) return ref;
    }
  }

  private sweep(now: number): void {
    for (const [ref, a] of this.applications) {
      if (a.state !== 'open' && a.decidedAt && now - Date.parse(a.decidedAt) > APPLICATION_KEPT_DAYS * DAY_MS) this.applications.delete(ref);
    }
  }
}
