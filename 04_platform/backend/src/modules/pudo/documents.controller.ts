import { Body, Controller, Get, Optional, Param, ParseIntPipe, Post, Query } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';
import { Actor } from '../../foundation/auth/actor.decorator';
import { AtTheCounter } from '../../foundation/auth/at-the-counter';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { staffMay } from '../../foundation/auth/staff-roles';
import { Public } from '../../foundation/auth/public.decorator';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { GlosError } from '../../foundation/http/glos-error';
import { AgreementService, agreementSubjects } from '../../foundation/documents/agreement.service';
import { DocumentsService } from '../../foundation/documents/documents.service';
import {
  AgreementDto,
  AgreementSet,
  DecideDocumentDto,
  DOCUMENT_KINDS,
  documentKey,
  documentPath,
  DocumentVersion,
  MyAgreement,
  ProposeDocumentDto,
  ProposeSystemDto,
  PublishedDocument,
  PublishedVersionLine,
  type DocumentKind,
  type SystemText,
} from '../../foundation/documents/documents.types';
import { EntityService } from '../../foundation/entity/entity.service';
import { OperatorAccountService, operatorKey } from '../../foundation/entity/operator-account.service';
import { sameSigner, type Signer } from '../../foundation/entity/same-person';
import { AgentService } from './agent.service';
import { CountryTermsService } from './country-terms.service';
import { DocumentNoticeService } from './document-notice.service';
import { DriverService } from './driver.service';
import { FleetManagerService } from './fleet-manager.service';
import { MdpService } from './mdp.service';
import { staffOf } from './staff-of';
import { VendorService } from './vendor.service';

/** Every role a person or an account signs in as. Staff and a company's administrators agree to nothing here. */
const SIGNED_IN = ['consumer', 'agent', 'driver', 'mdp', 'genesis', 'fleet_manager', 'business'] as const;

/** One line of a document as the console reads it: what is published, what waits, everything written. */
interface StaffLine {
  key: string;
  kind: DocumentKind;
  country?: string;
  path: string;
  current?: DocumentVersion;
  pending?: DocumentVersion;
  /** The waiting version names a company of ours still in draft: it is published by the approval that switches it on. */
  heldFor?: { company: string; country: string };
  /** The system's own text (documents.seed.ts), on a general line whose version in force no longer reads as it. */
  system?: SystemText;
  /** 2027-01-01 — a version everybody was told of, that starts on its day. */
  next?: DocumentVersion;
  /** How many people a version of it is told to. */
  people?: number;
  /** How many agreed to any version of it: they are the ones a version that asks again stops at their next opening. */
  agreedEver: number;
  /** Who of ours could publish it beside the reader, by name. Absent where the staff cannot be read. */
  seconds?: string[];
  versions: DocumentVersion[];
}

/** A company of ours, by every name a text may call it: what a country's text, or the general one, is held against. */
interface NamedCompany {
  country: string;
  names: string[];
}

/**
 * THE TERMS OF USE, WHAT HAPPENS TO PEOPLE'S DATA, AND COOKIES — read by anybody, written by staff, agreed to at every
 * sign-up (the user, 2026-10-25) — the general text, and each country's own (see foundation/documents).
 */
@Controller('sbg')
export class DocumentsController {
  constructor(
    private readonly documents: DocumentsService,
    private readonly agreements: AgreementService,
    @Optional() private readonly agents?: AgentService,
    @Optional() private readonly mdps?: MdpService,
    @Optional() private readonly vendors?: VendorService,
    @Optional() private readonly drivers?: DriverService,
    @Optional() private readonly managers?: FleetManagerService,
    @Optional() private readonly entities?: EntityService,
    @Optional() private readonly countryTerms?: CountryTermsService,
    @Optional() private readonly notices?: DocumentNoticeService,
    @Optional() private readonly staff?: OperatorAccountService,
  ) {}

  /* ------------------------------------------------------------------- anybody -- */

  /** What a sign-up agrees to now — the general documents, and the country's own where it has any. */
  @Public()
  @Get('agreement')
  @ApiQuery({ name: 'country', required: false })
  agreementSet(@Query('country') country?: string): AgreementSet {
    const code = catalogueEntry(country)?.code;
    return { ...(code ? { country: code } : {}), documents: this.documents.agreementSet(code) };
  }

  /** A document as it reads now: the general text, or `?country=` a country's own. */
  @Public()
  @Get('documents/:kind')
  @ApiQuery({ name: 'country', required: false })
  document(@Param('kind') kind: string, @Query('country') country?: string): PublishedDocument {
    return this.documents.publicView(this.documents.current(this.documents.requireKind(kind), this.documents.requireCountry(country)));
  }

  /** The countries with a version of their own of this document, published: where the general page sends a reader on. */
  @Public()
  @Get('documents/:kind/countries')
  documentCountries(@Param('kind') kind: string): { items: Array<{ country: string; name: string; number: number; publishedAt: string; path: string }> } {
    const k = this.documents.requireKind(kind);
    const items = this.documents
      .countries()
      .map((country) => ({ country, current: this.documents.currentOrNone(k, country) }))
      .filter((c): c is { country: string; current: DocumentVersion } => Boolean(c.current))
      .map(({ country, current }) => ({ country, name: catalogueEntry(country)?.name ?? country, number: current.number!, publishedAt: current.publishedAt!, path: documentPath(k, country) }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return { items };
  }

  /** Every published version of a line, newest first: its number, date and what changed. */
  @Public()
  @Get('documents/:kind/history')
  @ApiQuery({ name: 'country', required: false })
  documentHistory(@Param('kind') kind: string, @Query('country') country?: string): { items: PublishedVersionLine[] } {
    return { items: this.documents.publicHistory(this.documents.requireKind(kind), this.documents.requireCountry(country)) };
  }

  /** One published version, word for word — what somebody agreed to, read back. */
  @Public()
  @Get('documents/:kind/versions/:number')
  @ApiQuery({ name: 'country', required: false })
  documentVersion(@Param('kind') kind: string, @Param('number', ParseIntPipe) number: number, @Query('country') country?: string): PublishedDocument {
    return this.documents.publicView(this.documents.published(this.documents.requireKind(kind), number, this.documents.requireCountry(country)));
  }

  /* ---------------------------------------------------------- the person signed in -- */

  /**
   * Where this sign-in stands: whether they must agree before going on, and to what — for the country they work in, or
   * `?country=` one they are about to sign something up in.
   */
  @Roles(...SIGNED_IN)
  @AtTheCounter()
  @Get('agreement/mine')
  @ApiQuery({ name: 'country', required: false })
  myAgreement(@Actor() actor: IntrospectionResult, @Query('country') country?: string): MyAgreement {
    return this.agreements.mine(actor, catalogueEntry(country)?.code ?? this.countryOf(actor));
  }

  /**
   * AGREE, after signing in — asked of somebody another person signed up (a fleet's driver, a counter colleague), of
   * everybody when a version published since asks them to agree again, and of everybody in a country that publishes
   * documents of its own.
   */
  @Roles(...SIGNED_IN)
  @AtTheCounter()
  @Post('agreement/mine')
  agree(@Body() dto: AgreementDto, @Actor() actor: IntrospectionResult): MyAgreement {
    const subjects = agreementSubjects(actor);
    if (!subjects.length) throw new GlosError('FORBIDDEN', 'Nothing to agree to from this sign-in');
    // The country they work in decides what they agree to; a person with no such record keeps the one they agreed for.
    const country = this.countryOf(actor) ?? this.agreements.latest(subjects)?.country ?? catalogueEntry(dto.country)?.code;
    this.agreements.recordIfNew(subjects, this.agreements.require(dto, country), `app:${actor.role}`, country);
    return this.agreements.mine(actor, country);
  }

  /* --------------------------------------------------------------------- staff -- */

  /**
   * Every line, with what is published, what is waiting, and every version written — the general documents first, then
   * each country with documents of its own — as the console reads them.
   */
  @Roles('operator')
  @Get('documents')
  staffDocuments(@Actor() actor: IntrospectionResult): { items: StaffLine[]; companies: NamedCompany[] } {
    const reader = actor?.actorName && actor.revocationKey ? { name: actor.actorName, key: actor.revocationKey } : undefined;
    const seconds = this.secondsFor(reader);
    const line = (kind: DocumentKind, country?: string): StaffLine | null => {
      const key = documentKey(kind, country);
      const counts = this.agreements.countsFor(key);
      const versions = this.documents.history(kind, country, reader).map((v) => (v.number ? { ...v, agreed: counts[v.number] ?? 0 } : v));
      if (!versions.length && country) return null;
      const current = this.documents.currentOrNone(kind, country);
      const pending = versions.find((v) => v.status === 'proposed');
      const next = versions.find((v) => v.status === 'announced');
      const held = pending ? this.countryTerms?.heldFor(pending) : undefined;
      // A country's own line has no text of the system's: only a general one is inserted with it.
      const system = country ? undefined : this.documents.systemTextIfDifferent(kind);
      return {
        key,
        kind,
        ...(country ? { country } : {}),
        path: documentPath(kind, country),
        ...(current ? { current: { ...current, agreed: counts[current.number!] ?? 0 } } : {}),
        ...(pending ? { pending } : {}),
        ...(held && country ? { heldFor: { company: this.countryTerms!.nameOf(held), country } } : {}),
        ...(system ? { system } : {}),
        ...(next ? { next } : {}),
        ...(this.notices ? { people: this.notices.concerned(kind, country).length } : {}),
        agreedEver: Object.values(counts).reduce((all, n) => all + n, 0),
        ...(seconds ? { seconds } : {}),
        versions,
      };
    };
    const general = DOCUMENT_KINDS.map((kind) => line(kind)!);
    const own = this.documents.countries().flatMap((country) => DOCUMENT_KINDS.map((kind) => line(kind, country)).filter((l): l is StaffLine => Boolean(l)));
    return { items: [...general, ...own], companies: this.companies() };
  }

  /** 2027-01-01 — who of ours may publish a text beside the reader: administration, in every country (staff-country-sources.ts says so of that door). */
  private secondsFor(me: Signer | undefined): string[] | undefined {
    return this.staff
      ?.onStaff()
      .filter((p) => staffMay(p.roles, 'admin') && p.countries.includes('*') && !(me && sameSigner(me, { name: p.name, key: operatorKey(p.operatorId) })))
      .map((p) => p.name)
      .sort((a, b) => a.localeCompare(b));
  }

  private companies(): NamedCompany[] {
    if (!this.entities || !this.countryTerms) return [];
    return this.entities
      .list()
      .filter((e) => e.kind === 'sister' && e.jurisdiction)
      .map((e) => ({ country: e.jurisdiction!, names: this.countryTerms!.namesOf(e) }))
      .filter((c) => c.names.length > 0);
  }

  /** Write a new version — of the general text, or (`country`) of a country's own. It changes nothing until a different member of staff publishes it. */
  @Roles('operator')
  @Post('documents/:kind/versions')
  propose(@Param('kind') kind: string, @Body() dto: ProposeDocumentDto, @Actor() actor: IntrospectionResult): DocumentVersion {
    const who = staffOf(actor, dto.by);
    return this.documents.propose(this.documents.requireKind(kind), { title: dto.title, body: dto.body, changeNote: dto.changeNote, askAgain: dto.askAgain, country: dto.country, from: dto.from, link: dto.link, noticeDays: dto.noticeDays }, who);
  }

  /** Put the system's own text of a general document forward as it is, with the note it carries. A different member of staff publishes it. */
  @Roles('operator')
  @Post('documents/:kind/system')
  proposeSystem(@Param('kind') kind: string, @Body() dto: ProposeSystemDto, @Actor() actor: IntrospectionResult): DocumentVersion {
    return this.documents.proposeSystem(this.documents.requireKind(kind), dto.reads, staffOf(actor, dto.by), Date.now(), dto.noticeDays);
  }

  /**
   * A FIRST TEXT TO WRITE A COUNTRY'S TERMS FROM — naming its company of ours, from the company's own record. Nothing
   * where the country has no company of ours on record (the console then starts from an empty page).
   */
  @Roles('operator')
  @Get('documents/terms/draft')
  @ApiQuery({ name: 'country', required: true })
  termsDraft(@Query('country') country: string): { title: string; body: string; changeNote: string; company: string } | Record<string, never> {
    const code = this.documents.requireCountry(country);
    return (code && this.countryTerms?.draft(code)) || {};
  }

  /** The second person publishes it: from now on it is what everybody it concerns reads, and agrees to — and they are told. */
  @Roles('operator')
  @Post('documents/versions/:versionId/publish')
  publish(@Param('versionId') versionId: string, @Body() dto: DecideDocumentDto, @Actor() actor: IntrospectionResult): DocumentVersion {
    // A country's terms naming a company of ours that is not switched on yet wait for the approval that switches it on:
    // nobody is asked to agree to a company before it exists.
    const held = this.documents.list().find((v) => v.versionId === versionId);
    const company = held ? this.countryTerms?.heldFor(held) : undefined;
    if (company && held?.country) {
      const where = catalogueEntry(held.country)?.name ?? held.country;
      throw new GlosError('INVALID_STATE', `These terms name ${this.countryTerms!.nameOf(company)}, which is not switched on yet. They are published by the approval that switches it on, under Countries — so nobody in ${where} is asked to agree to a company before it exists.`, { reason: 'held_for_switch_on' });
    }
    return this.documents.publish(versionId, staffOf(actor, dto.by));
  }

  /** Decline it — or, by its writer, withdraw it — with a reason that is kept. */
  @Roles('operator')
  @Post('documents/versions/:versionId/decline')
  decline(@Param('versionId') versionId: string, @Body() dto: DecideDocumentDto, @Actor() actor: IntrospectionResult): DocumentVersion {
    return this.documents.decline(versionId, staffOf(actor, dto.by), dto.reason);
  }

  /**
   * THE COUNTRY A SIGN-IN WORKS IN — read off the record it signed in as: a shop's, a hub's, a store's, a courier's (or
   * their fleet's), a fleet's, a business's. A person in the Send app has no such record: their last agreement's country.
   */
  private countryOf(actor: IntrospectionResult | undefined): string | undefined {
    const did = actor?.did;
    if (!did) return undefined;
    try {
      switch (actor?.role) {
        case 'agent':
          return this.agents?.countryOf(this.agents.get(did));
        case 'mdp': {
          const hub = this.mdps?.byDid(did);
          return hub ? this.mdps?.countryOf(hub) : undefined;
        }
        case 'genesis':
          return this.vendors?.byDid(did)?.country;
        case 'driver': {
          const driver = this.drivers?.get(did);
          return driver?.managerDid ? this.managers?.get(driver.managerDid).jurisdiction : driver?.jurisdiction;
        }
        case 'fleet_manager':
          return this.managers?.get(did).jurisdiction;
        case 'business':
          return actor?.tenant ? this.entities?.get(actor.tenant).jurisdiction : undefined;
        default:
          return undefined;
      }
    } catch {
      return undefined;
    }
  }
}
