import { Body, Controller, Get, Header, Optional, Param, Post, Query, Res, StreamableFile, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { EntityService } from '../../foundation/entity/entity.service';
import { AbroadParcelRow, CustomsOutcomeDto, abroadRow, dueOf } from './border-parcels.controller';
import { BorderRouteService } from './border-route.service';
import { BusinessMemberGuard } from './business-member.guard';
import { BusinessService, type ActingMember } from './business.service';
import { ParcelService } from './parcel.service';
import { ImportService } from './import.service';
import { ExportService } from './export.service';
import { DeskView, countryDeskRow, deskOf, exportDeskRow, importDeskRow, mandateDeskRow, parcelDeskRow, freightDeskRow } from './clearing-desk';
import { ClearingMandateService } from './clearing-mandate.service';
import { CosignMandateDto, EndMandateDto, MandateAsk, MandateCheck, MandateList, MandateView, NewMandateDto } from './clearing-mandate.types';
import { Public } from '../../foundation/auth/public.decorator';
import { ClearingLicenceService } from './clearing-licence.service';
import { CheckLicenceDto, ClearingLicenceList, ClearingLicenceStaffList, ClearingLicenceView, DeclareLicenceDto, SuspendLicenceDto } from './clearing-licence.types';
import { staffOf } from './staff-of';
import { ClearingReportService } from './clearing-report.service';
import { FreightClearingService } from './freight-clearing.service';
import { AnswerPaymentReportDto, NewPaymentReportDto, NotePaymentReportDto, PaymentReportList, PaymentReportStaffList, PaymentReportStaffRow, PaymentReportView } from './clearing-report.types';
import { RoutingService } from './routing.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/*
 * 2026-11-19 — PARCELS ACROSS A BORDER, STEP 4: THE CLEARING AGENT'S SIDE (the plan "Parcels across a border": "accepting a route,
 * recording release or hold"). Staff name a clearing agent for an arrival country; its owner accepts here, from the Business
 * app. From then its people see the parcels coming into that country and those under customs control, and record what customs
 * decided — released, or held with what it asks and its reference — and when a held one's duty is paid and customs released it,
 * the same acts as the warehouse, so what the receiver owes us and what they are told come out the same. The parcel stays in the
 * warehouse's hands throughout: released, the warehouse sorts it on to our driver for the last leg.
 */

export class ClearingCountryView {
  @ApiProperty() country: string;
  @ApiProperty() name: string;
  @ApiProperty() accepted: boolean;
  @ApiPropertyOptional() acceptedAt?: string;
}

export class ClearingView {
  /** The arrival countries this business is named to clear in, accepted or not yet. */
  @ApiProperty({ type: [ClearingCountryView] }) countries: ClearingCountryView[];
  /** The parcels into the countries it has accepted: coming from abroad, waiting for customs, or held. */
  @ApiProperty({ type: [AbroadParcelRow] }) rows: AbroadParcelRow[];
}

@Controller('sbg')
@UseGuards(BusinessMemberGuard)
export class ClearingController {
  constructor(
    private readonly businesses: BusinessService,
    readonly borders: BorderRouteService,
    private readonly parcels: ParcelService,
    readonly routing: RoutingService,
    readonly entities: EntityService,
    // 2026-12-11 — the Clearing desk reads the imports and exports it clears (the clearing-agent plan, part 1).
    @Optional() private readonly imports?: ImportService,
    @Optional() private readonly exports?: ExportService,
    // 2026-12-11 — the authorisations between traders and their clearing agents (the clearing-agent plan, part 2).
    @Optional() private readonly mandates?: ClearingMandateService,
    // 2026-12-11 — a clearing agent's licence, checked against the authority's list (the clearing-agent plan, part 3).
    @Optional() private readonly licences?: ClearingLicenceService,
    // 2026-12-11 — a payment asked for without a receipt, reported privately (the clearing-agent plan, part 6).
    @Optional() private readonly reports?: ClearingReportService,
    // 2026-12-12 — the road loads it clears at a border (the clearing-agent plan, part 7).
    @Optional() private readonly freightClearing?: FreightClearingService,
  ) {}

  @Roles('business')
  @Get('business/me/clearing')
  view(@Actor() actor: IntrospectionResult): ClearingView {
    return this.viewOf(this.own(actor).entity.entityId);
  }

  /**
   * 2026-12-11 — THE CLEARING DESK (the clearing-agent plan, part 1; the owner, D3): every file this business clears — imports and
   * exports it is appointed on, parcels into the countries it accepted, a country it was named for and has not accepted — what waits
   * on it first. Any member reads it; each act is done on the file itself, at its own door.
   */
  @Roles('business')
  @Get('business/me/clearing/desk')
  desk(@Actor() actor: IntrospectionResult): DeskView {
    return this.deskFor(this.own(actor).entity.entityId);
  }

  /** The same desk, as staff read it: read only, for the company's own country (staff-country-sources). */
  @Roles('operator')
  @Get('clearing/desk/:entityId')
  staffDesk(@Param('entityId') entityId: string): DeskView {
    return this.deskFor(this.entities.get(entityId).entityId);
  }

  /** Its owner accepts clearing in a country it was named for: from then the routes into it count it as their clearer. */
  @Roles('business')
  @Post('business/me/clearing/:country/accept')
  accept(@Param('country') country: string, @Actor() actor: IntrospectionResult): ClearingView {
    const acting = this.own(actor);
    this.businesses.requireOwner(acting);
    this.borders.acceptAsClearer(country, acting.entity.entityId);
    return this.viewOf(acting.entity.entityId);
  }

  /** What customs decided on a parcel into a country it clears in. */
  @Roles('business')
  @Post('business/me/clearing/parcels/:parcelId/customs')
  customs(@Param('parcelId') parcelId: string, @Body() dto: CustomsOutcomeDto, @Actor() actor: IntrospectionResult): AbroadParcelRow {
    const { acting, p } = this.clearing(actor, parcelId);
    const b = p.border!;
    const payee = dto.outcome === 'held' ? this.borders.payeeIn(b.to) : undefined;
    return abroadRow(this.parcels.recordClearance(p.parcelId, { country: b.to, name: byName(acting), entityId: acting.entity.entityId }, dto, Date.now(), { due: dueOf(p, this), ...(payee ? { payee } : {}) }));
  }

  /** A held parcel's duty paid, and customs released it. */
  @Roles('business')
  @Post('business/me/clearing/parcels/:parcelId/paid')
  paid(@Param('parcelId') parcelId: string, @Actor() actor: IntrospectionResult): AbroadParcelRow {
    const { acting, p } = this.clearing(actor, parcelId);
    return abroadRow(this.parcels.confirmDutyPaid(p.parcelId, { country: p.border!.to, name: byName(acting) }));
  }

  /* ------------------------------------------- the authorisation (part 2) -- */

  /** Every authorisation the company gave, as a trader, or holds, as an agent: the newest first. */
  @Roles('business')
  @Get('business/me/mandates')
  mandateList(@Actor() actor: IntrospectionResult): MandateList {
    return { items: this.mandateService().listFor(this.own(actor).entity.entityId) };
  }

  /** Before an appointment: an authorisation already covering this agent in this country, or who may sign a new one. */
  @Roles('business')
  @Get('business/me/mandates/ask')
  mandateAsk(@Actor() actor: IntrospectionResult, @Query('agentEntityId') agentEntityId: string, @Query('country') country?: string): MandateAsk {
    const acting = this.own(actor);
    return this.mandateService().ask(acting.entity.entityId, String(agentEntityId ?? ''), country, this.mandateService().signerOf(actor));
  }

  /** The trader signs one on its own, before any file: an owner, as the company record says. */
  @Roles('business')
  @Post('business/me/mandates')
  mandateNew(@Body() dto: NewMandateDto, @Actor() actor: IntrospectionResult): MandateView {
    const acting = this.own(actor);
    const m = this.mandateService().create(acting.entity.entityId, dto.agentEntityId, dto, this.mandateService().signerOf(actor));
    return this.mandateService().view(m, acting.entity.entityId);
  }

  /** The second of two who sign jointly. */
  @Roles('business')
  @Post('business/me/mandates/:mandateId/sign')
  mandateSign(@Param('mandateId') mandateId: string, @Body() dto: CosignMandateDto, @Actor() actor: IntrospectionResult): MandateView {
    const acting = this.own(actor);
    const m = this.mandateService().requireParty(mandateId, acting.entity.entityId);
    return this.mandateService().view(this.mandateService().cosign(m.mandateId, acting.entity.entityId, dto.signAs, this.mandateService().signerOf(actor)), acting.entity.entityId);
  }

  /** The agent accepts it: one of its people who may act. */
  @Roles('business')
  @Post('business/me/mandates/:mandateId/accept')
  mandateAccept(@Param('mandateId') mandateId: string, @Actor() actor: IntrospectionResult): MandateView {
    const acting = this.own(actor);
    if (!this.businesses.mayAct(acting)) throw refused('FORBIDDEN', said('refuse.clearingDoor.aViewerReadsThisOne'));
    const m = this.mandateService().requireParty(mandateId, acting.entity.entityId);
    return this.mandateService().view(this.mandateService().accept(m.mandateId, acting.entity.entityId, byName(acting)), acting.entity.entityId);
  }

  /** Either company ends it, at once: new files are refused under it, those under way carry on. */
  @Roles('business')
  @Post('business/me/mandates/:mandateId/end')
  mandateEnd(@Param('mandateId') mandateId: string, @Body() dto: EndMandateDto, @Actor() actor: IntrospectionResult): MandateView {
    const acting = this.own(actor);
    if (!this.businesses.mayAct(acting)) throw refused('FORBIDDEN', said('refuse.clearingDoor.aViewerReadsThisOne'));
    const m = this.mandateService().requireParty(mandateId, acting.entity.entityId);
    return this.mandateService().view(this.mandateService().end(m.mandateId, acting.entity.entityId, byName(acting), dto.reason), acting.entity.entityId);
  }

  /** A company's authorisations, as staff read them: read only, for the company's own country (staff-country-sources). */
  @Roles('operator')
  @Get('clearing/mandates/:entityId')
  staffMandates(@Param('entityId') entityId: string): MandateList {
    return { items: this.mandateService().listFor(this.entities.get(entityId).entityId) };
  }

  /** Anybody holding a copy checks it by its fingerprint: the two companies and the terms, never who signed. */
  @Public()
  @Get('mandate-check/:fingerprint')
  mandateCheck(@Param('fingerprint') fingerprint: string): MandateCheck {
    return this.mandateService().check(fingerprint);
  }

  /* ------------------------------------------------- the licence (part 3) -- */

  /** The company's clearing licences, and the countries where one is asked now. */
  @Roles('business')
  @Get('business/me/clearing-licences')
  licenceList(@Actor() actor: IntrospectionResult): ClearingLicenceList {
    return this.licenceService().listFor(this.own(actor).entity.entityId);
  }

  /** The agent records its licence, or a renewal: one of its people who may act. Two of our staff then check it. */
  @Roles('business')
  @Post('business/me/clearing-licences')
  licenceDeclare(@Body() dto: DeclareLicenceDto, @Actor() actor: IntrospectionResult): ClearingLicenceView {
    const acting = this.own(actor);
    if (!this.businesses.mayAct(acting)) throw refused('FORBIDDEN', said('refuse.clearingDoor.aViewerReadsThisOne'));
    return this.licenceService().view(this.licenceService().declare(acting.entity.entityId, dto, byName(acting)));
  }

  /** Every licence recorded, those waiting on a check first: each row for staff of its own country. */
  @Roles('operator')
  @Get('clearing/licences')
  staffLicences(): ClearingLicenceStaffList {
    return { items: this.licenceService().staffList() };
  }

  /** One company's licences, as staff read them: with who checked. */
  @Roles('operator')
  @Get('clearing/licences/:entityId')
  staffLicencesOf(@Param('entityId') entityId: string): ClearingLicenceList {
    return this.licenceService().listFor(this.entities.get(entityId).entityId, Date.now(), true);
  }

  /** Checked against the authority's list: found (the first of two, or the second) or not found, saying where they looked. */
  @Roles('operator')
  @Post('clearing/licences/:entityId/:country/check')
  staffLicenceCheck(@Param('entityId') entityId: string, @Param('country') country: string, @Body() dto: CheckLicenceDto, @Actor() actor: IntrospectionResult): ClearingLicenceView {
    return this.licenceService().view(this.licenceService().check(entityId, country, staffOf(actor, dto.by), dto), Date.now(), true);
  }

  /** The authority suspended it: recorded with its source; new appointments stop at once. */
  @Roles('operator')
  @Post('clearing/licences/:entityId/:country/suspend')
  staffLicenceSuspend(@Param('entityId') entityId: string, @Param('country') country: string, @Body() dto: SuspendLicenceDto, @Actor() actor: IntrospectionResult): ClearingLicenceView {
    return this.licenceService().view(this.licenceService().suspend(entityId, country, staffOf(actor, dto.by), dto), Date.now(), true);
  }

  /** The authority lifted it: recorded with its source; the licence is what it was before. */
  @Roles('operator')
  @Post('clearing/licences/:entityId/:country/lift')
  staffLicenceLift(@Param('entityId') entityId: string, @Param('country') country: string, @Body() dto: SuspendLicenceDto, @Actor() actor: IntrospectionResult): ClearingLicenceView {
    return this.licenceService().view(this.licenceService().lift(entityId, country, staffOf(actor, dto.by), dto), Date.now(), true);
  }

  private licenceService(): ClearingLicenceService {
    if (!this.licences) throw refused('NOT_FOUND', said('refuse.licence.noSuch'));
    return this.licences;
  }

  private mandateService(): ClearingMandateService {
    if (!this.mandates) throw refused('NOT_FOUND', said('refuse.mandate.noSuch'));
    return this.mandates;
  }

  private viewOf(entityId: string): ClearingView {
    const countries = this.borders.clearsFor(entityId);
    const accepted = countries.filter((c) => c.acceptedAt).map((c) => c.country);
    return {
      countries: countries.map((c) => ({ country: c.country, name: c.name, accepted: Boolean(c.acceptedAt), ...(c.acceptedAt ? { acceptedAt: c.acceptedAt } : {}) })),
      rows: this.parcels.abroadInto(accepted).map(abroadRow),
    };
  }

  private deskFor(entityId: string, now: number = Date.now()): DeskView {
    const countries = this.borders.clearsFor(entityId);
    const accepted = countries.filter((c) => c.acceptedAt).map((c) => c.country);
    return deskOf(
      [
        ...countries.filter((c) => !c.acceptedAt).map((c) => countryDeskRow(c, c.namedAt)),
        ...(this.mandates?.awaitingAcceptance(entityId, now) ?? []).map((m) => mandateDeskRow(m, this.mandates!.nameOf(m.traderEntityId))),
        ...(this.imports?.clearedBy(entityId) ?? []).map((f) => importDeskRow(f.consignment, f.fee, f.importerName)),
        ...(this.exports?.clearedBy(entityId) ?? []).map((f) => exportDeskRow(f.consignment, f.fee, f.exporterName)),
        ...(this.freightClearing?.clearedBy(entityId) ?? []).map((c) => freightDeskRow(c)),
        ...this.parcels.abroadInto(accepted).map((p) => parcelDeskRow(abroadRow(p), p.border?.arrived?.at ?? p.border?.handed?.at ?? '')),
      ],
      now,
    );
  }

  /** One of its people who may act, on a parcel into a country it has accepted to clear in — refused by name otherwise. */
  private clearing(actor: IntrospectionResult, parcelId: string): { acting: ActingMember; p: ReturnType<ParcelService['get']> } {
    const acting = this.own(actor);
    if (!this.businesses.mayAct(acting)) throw refused('FORBIDDEN', said('refuse.clearingDoor.aViewerReadsThisOne'));
    const p = this.parcels.get(String(parcelId).trim().toUpperCase());
    if (!p.border || !this.borders.clearsIn(acting.entity.entityId, p.border.to)) throw refused('FORBIDDEN', said('refuse.clearingDoor.doesNotClearCustomsFor', { name: acting.entity.name, parcelId: p.parcelId }));
    return { acting, p };
  }

  /* --------------------------------- a payment asked without a receipt (part 6) -- */

  /**
   * 2026-12-11 — REPORT IT, PRIVATELY (the clearing-agent plan, part 6; D6): a trader or its clearing agent, on the file it
   * happened on. Staff of the country read it; the other party to the file answers beside it where it is about them.
   */
  @Roles('business')
  @Post('business/me/clearing/reports')
  makeReport(@Body() dto: NewPaymentReportDto, @Actor() actor: IntrospectionResult): PaymentReportView {
    const acting = this.own(actor);
    const r = this.reportService().make(dto, { entityId: acting.entity.entityId, name: acting.member.name });
    return this.reportService().viewOf(r, acting.entity.entityId);
  }

  /** 2026-12-12 (W3) — the file the company handed over with its report. Only to the company that made it. */
  @Roles('business')
  @Get('business/me/clearing/reports/:reportId/file')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  myReportFile(@Param('reportId') reportId: string, @Actor() actor: IntrospectionResult, @Res({ passthrough: true }) res: Response): StreamableFile {
    const acting = this.own(actor);
    return fileOut(this.reportService().evidenceOf(reportId, acting.entity.entityId, false), res);
  }

  /** The reports the company made and those about it — `?fileId=` one file's. Never another company's. */
  @Roles('business')
  @Get('business/me/clearing/reports')
  myReports(@Actor() actor: IntrospectionResult, @Query('fileKind') fileKind?: string, @Query('fileId') fileId?: string): PaymentReportList {
    return { items: this.reportService().viewsFor(this.own(actor).entity.entityId, { fileKind, fileId }) };
  }

  /** The company a report is about answers it: once, beside it, with something checkable where it has one. */
  @Roles('business')
  @Post('business/me/clearing/reports/:reportId/answer')
  answerReport(@Param('reportId') reportId: string, @Body() dto: AnswerPaymentReportDto, @Actor() actor: IntrospectionResult): PaymentReportView {
    const acting = this.own(actor);
    return this.reportService().viewOf(this.reportService().answer(reportId, dto, { entityId: acting.entity.entityId, name: acting.member.name }), acting.entity.entityId);
  }

  /** The company that made it takes it back: it stays on record as taken back. */
  @Roles('business')
  @Post('business/me/clearing/reports/:reportId/withdraw')
  withdrawReport(@Param('reportId') reportId: string, @Actor() actor: IntrospectionResult): PaymentReportView {
    const acting = this.own(actor);
    return this.reportService().viewOf(this.reportService().withdraw(reportId, { entityId: acting.entity.entityId, name: acting.member.name }), acting.entity.entityId);
  }

  /** Every report, those nobody on staff has noted yet first: each row for staff of the country the goods are cleared in. */
  @Roles('operator')
  @Get('clearing/reports')
  staffReports(): PaymentReportStaffList {
    return { items: this.reportService().staffList() };
  }

  /** A note of what staff did with it — kept with who wrote it, read by staff alone. */
  @Roles('operator')
  @Post('clearing/reports/:reportId/note')
  noteReport(@Param('reportId') reportId: string, @Body() dto: NotePaymentReportDto, @Actor() actor: IntrospectionResult): PaymentReportStaffRow {
    this.reportService().note(reportId, dto.words, staffOf(actor, dto.by));
    return this.reportService().staffList().find((r) => r.reportId === reportId)!;
  }

  /** 2026-12-12 (W3) — a report's file, as staff of its country read it. */
  @Roles('operator')
  @Get('clearing/reports/:reportId/file')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  staffReportFile(@Param('reportId') reportId: string, @Res({ passthrough: true }) res: Response): StreamableFile {
    return fileOut(this.reportService().evidenceOf(reportId, undefined, true), res);
  }

  private reportService(): ClearingReportService {
    if (!this.reports) throw refused('NOT_FOUND', said('refuse.report.noSuchReport'));
    return this.reports;
  }

  private own(actor: IntrospectionResult): ActingMember {
    if (actor?.role !== 'business') throw refused('FORBIDDEN', said('refuse.clearingDoor.thisIsAClearingAgent'));
    return this.businesses.requireMember(actor);
  }
}

/** Who recorded it: the clearing agent, and which of its people. */
function byName(acting: ActingMember): string {
  return `${acting.entity.name} (${acting.member.name})`;
}

/** A kept file, sent as it was handed over, with its fingerprint said beside it. */
function fileOut(file: { bytes: Buffer; contentType: string; fileName: string; fingerprint: string }, res: Response): StreamableFile {
  res.setHeader('X-Fingerprint', file.fingerprint);
  res.setHeader('Access-Control-Expose-Headers', 'X-Fingerprint');
  return new StreamableFile(file.bytes, { type: file.contentType, disposition: `inline; filename="${file.fileName.replace(/"/g, '')}"` });
}
