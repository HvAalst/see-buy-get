import { Injectable, Logger, Optional } from '@nestjs/common';
import { countryName, noticeOf, said } from './notice-words/say';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { DocumentsService, type PublishOccasion } from '../../foundation/documents/documents.service';
import { MailService } from '../../foundation/mail/mail.service';
import { AgreementService } from '../../foundation/documents/agreement.service';
import { documentKey, documentPath, type DocumentVersion } from '../../foundation/documents/documents.types';
import { EntityService } from '../../foundation/entity/entity.service';
import { AgentService } from './agent.service';
import { CountryNoticeService } from './country-notice.service';
import { DriverService } from './driver.service';
import { FleetManagerService } from './fleet-manager.service';
import { MdpService } from './mdp.service';
import { NotificationService } from './notification.service';
import { PersonService } from './person.service';
import { VendorService } from './vendor.service';

/**
 * A NEW VERSION OF WHAT PEOPLE AGREED TO, TOLD IN THE BELL (the user, 2026-10-25: "privacy text needs to stay true, but it
 * needs a notification in the bell for the users that the terms of use are updated").
 *
 * Every published version of the terms of use, the data notice or the cookie statement is told to everybody it concerns,
 * in the bell of the app they use: everybody with an account for the general text, everybody in the country for a
 * country's own. Said is what changed — the note its writer left for exactly these readers — and whether they will be
 * asked to agree to it, or have nothing to do. Never a text message, and never an email: the bell is where it is read.
 *
 * ONE OCCASION IS MORE THAN WORDING: a company of ours switched on in a country, publishing that country's terms naming
 * it (CountryTermsService). Who people there work with changes that day, so it is said as that — and by email as well
 * to those registered there who gave an address, as every change to a country is: the Hub app has no inbox to read it in.
 */
@Injectable()
export class DocumentNoticeService {
  private readonly logger = new Logger(DocumentNoticeService.name);

  constructor(
    documents: DocumentsService,
    private readonly notifications: NotificationService,
    private readonly agents: AgentService,
    private readonly mdps: MdpService,
    private readonly vendors: VendorService,
    private readonly managers: FleetManagerService,
    private readonly drivers: DriverService,
    private readonly persons: PersonService,
    private readonly entities: EntityService,
    @Optional() private readonly agreements?: AgreementService,
    @Optional() private readonly countries?: CountryNoticeService,
    @Optional() private readonly mail?: MailService,
  ) {
    documents.whenPublished((version, occasion) => {
      void this.tellPublished(version, occasion).catch((err) => this.logger.warn(`telling a new ${version.kind} version failed: ${(err as Error).message}`));
    });
  }

  /**
   * Whose bell it rings: every shop, hub, store, fleet, courier, business and person for the general text; for a
   * country's own, those registered there and the people who agreed to that country's documents. Each once.
   */
  recipients(country?: string): string[] {
    const dids = new Set<string>();
    if (country) {
      const code = catalogueEntry(country)?.code ?? country;
      for (const r of this.countries?.recipientsIn(code) ?? []) dids.add(r.did);
      for (const e of this.entities.list()) if (e.kind === 'business' && e.jurisdiction === code) dids.add(e.did);
      for (const did of this.agreements?.personsIn(code) ?? []) dids.add(did);
    } else {
      for (const a of this.agents.list()) dids.add(a.did);
      for (const m of this.mdps.list()) dids.add(m.did);
      for (const v of this.vendors.list()) dids.add(v.did);
      for (const m of this.managers.list()) dids.add(m.did);
      for (const d of this.drivers.list()) dids.add(d.did);
      for (const e of this.entities.list()) if (e.kind === 'business') dids.add(e.did);
      for (const person of this.persons.everyone()) dids.add(person.personDid);
    }
    return [...dids].filter(Boolean);
  }

  /**
   * 2026-12-11 — A VERSION OF THE CODE OF CONDUCT (the clearing-agent plan, part 6) concerns the clearing agents alone: those
   * that agreed to it, and — for a country's own text — those of them registered there. An agent that never agreed is asked
   * when it publishes what it clears; nobody else has anything to read in it.
   */
  conductRecipients(country?: string): string[] {
    const code = country ? (catalogueEntry(country)?.code ?? country) : undefined;
    const dids = new Set<string>();
    for (const id of this.agreements?.companiesThatAgreed('conduct') ?? []) {
      const e = this.entities.find(id);
      if (e?.did && (!code || e.jurisdiction === code)) dids.add(e.did);
    }
    return [...dids];
  }

  /** Tell everybody a published version concerns. Returns how many were told. */
  async tellPublished(version: DocumentVersion, occasion?: PublishOccasion): Promise<number> {
    if (version.status !== 'published' || !version.number) return 0;
    const where = version.country ? catalogueEntry(version.country)?.name ?? version.country : undefined;
    // 2026-11-27 — the country by its own name in each language.
    const whereSaid = where && version.country ? countryName(where, version.country) : (where ?? '');
    const named = where && !version.title.includes(where) ? said('documentNotice.named', { title: version.title, where: whereSaid }) : version.title;
    const established = version.country ? occasion?.established?.company : undefined;
    // A country's first text is new to everybody there: not "a new version" of anything they read.
    const titleSaid = established
      ? said('documentNotice.established.title', { company: established, where: whereSaid })
      : version.number === 1
        ? said('documentNotice.first.title', { named })
        : said('documentNotice.newVersion.title', { named });
    const conduct = version.kind === 'conduct';
    const asked = said(version.askAgain ? (conduct ? 'documentNotice.asked.agreeConduct' : 'documentNotice.asked.agree') : 'documentNotice.asked.read');
    const bodySaid = established
      ? said('documentNotice.established.body', { company: established, where: whereSaid, ask: said(version.askAgain ? 'documentNotice.established.askAgree' : 'documentNotice.established.askRead') })
      : said('documentNotice.changed.body', { note: version.changeNote.replace(/\s*$/, ''), dot: /[.!?]$/.test(version.changeNote.trim()) ? '' : '.', asked });
    const notice = noticeOf(titleSaid, bodySaid);
    const key = documentKey(version.kind, version.country);
    let told = 0;
    for (const did of conduct ? this.conductRecipients(version.country) : this.recipients(version.country)) {
      try {
        // One per line on a phone: a newer version replaces an older one's notice there; the inbox keeps them all.
        await this.notifications.notify(did, {
          kind: 'terms_updated',
          ...notice,
          link: documentPath(version.kind, version.country),
          tag: `document:${key}`,
          data: { key, number: version.number, askAgain: version.askAgain, ...(established ? { established } : {}) },
        });
        told += 1;
      } catch (err) {
        this.logger.warn(`a new ${key} version not told to ${did}: ${(err as Error).message}`);
      }
    }
    if (established && version.country) await this.mailEstablished(version.country, established, version.askAgain);
    return told;
  }

  /** A company of ours switched on, by email to everybody registered in its country who gave an address. */
  private async mailEstablished(country: string, company: string, asked: boolean): Promise<void> {
    if (!this.mail) return;
    const name = catalogueEntry(country)?.name ?? country;
    for (const r of this.countries?.recipientsIn(country) ?? []) {
      if (!r.email) continue;
      try {
        await this.mail.send('country-established', { address: r.email, name: r.name }, { country: countryName(name, country), company, asked, app: r.app });
      } catch (err) {
        this.logger.warn(`the switch-on of ${company} not emailed to ${r.did}: ${(err as Error).message}`);
      }
    }
  }
}
