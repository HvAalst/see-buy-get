import { Body, Controller, Get, Header, Optional, Param, Post, Query, Res, StreamableFile, UseGuards } from '@nestjs/common';
import { ClearingMandateService } from './clearing-mandate.service';
import type { Response } from 'express';
import { ApiQuery, ApiTags } from '@nestjs/swagger';
import { actingTenant, auditActor } from '../../foundation/auth/acting';
import { Actor } from '../../foundation/auth/actor.decorator';
import { Roles } from '../../foundation/auth/scopes.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { EntityService } from '../../foundation/entity/entity.service';
import { BusinessMemberGuard } from './business-member.guard';
import { RailNoteDto } from './rail-note.types';
import { ExportByRailDto } from './rail-leg.types';
import { FblDto, FblVerifiedDto } from './fbl-note.types';
import { ExportService } from './export.service';
import { SliDraftDto, SliSignDto } from './export-sli.types';
import { PackingCheck, PackingImportDto, PackingSignDto } from './export-packing.types';
import { InvoiceDraftDto, InvoiceSignDto } from './export-invoice.types';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import {
  isExportPaperKey,
  ExportAddPaperDto,
  ExportAppointAgentDto,
  ExportBillOfLadingDto,
  ExportContainerDto,
  ExportDetail,
  ExportEndAgentDto,
  ExportFeeDto,
  ExportFreeDaysDto,
  ExportOwnBoxDto,
  ExportLadenLegDto,
  ExportMomentDto,
  ExportPaperDto,
  ExportPaperRefusalDto,
  ExportRow,
  ExportVgmDto,
  RegisterExportDto,
  AirBookingChangeDto,
  RegisterAirExportDto,
  type ExportPaperKey,
} from './export.types';
import { AnswerCustomsHoldDto, ClearanceStepDto, RecordCustomsHoldDto, ReleaseCustomsHoldDto, WithdrawClearanceStepDto } from './pudo.dto';

/**
 * EXPORTS TO THE PORT (the user, 2026-10-27; design 05_engineering/exports_to_the_port.md). The exporter's — a business, or
 * a company's administrator — to write; network staff read every one and write none: what an exporter booked with its
 * forwarder, what it weighed and which papers it holds are its own word, never staff's in its name.
 */
@ApiTags('sbg')
@Controller('sbg/exports')
@UseGuards(BusinessMemberGuard)
export class ExportController {
  constructor(
    private readonly exports: ExportService,
    private readonly entities: EntityService,
    // 2026-12-11 — who signs the authorisation an appointment runs under (the clearing-agent plan, part 2).
    @Optional() private readonly mandates?: ClearingMandateService,
  ) {}

  @Roles('business', 'entity_admin')
  @Post()
  register(@Body() dto: RegisterExportDto, @Actor() actor: IntrospectionResult) {
    const exporterEntityId = this.ownCompany(actor, dto.exporterEntityId);
    return this.exports.register({ ...dto, exporterEntityId }, auditActor(actor, dto.by));
  }

  /** An export by air (2026-10-29): the booking with the airline, and the road to its cargo terminal. The exporter's to write. */
  @Roles('business', 'entity_admin')
  @Post('air')
  registerAir(@Body() dto: RegisterAirExportDto, @Actor() actor: IntrospectionResult) {
    const exporterEntityId = this.ownCompany(actor, dto.exporterEntityId);
    return this.exports.registerAir({ ...dto, exporterEntityId }, auditActor(actor, dto.by));
  }

  @Roles('business', 'entity_admin', 'operator')
  @ApiQuery({ name: 'entityId', required: false })
  @Get()
  list(@Actor() actor: IntrospectionResult, @Query('entityId') entityId?: string): { items: ExportRow[] } {
    if (actor?.role === 'operator') return { items: this.exports.list(entityId ?? '', { all: !entityId }) };
    return { items: this.exports.list(this.ownCompany(actor, entityId)) };
  }

  @Roles('business', 'entity_admin', 'operator')
  @Get(':exportId')
  detail(@Param('exportId') exportId: string, @Actor() actor: IntrospectionResult): ExportDetail {
    return actor?.role === 'operator' ? this.exports.detail(exportId, '', { all: true }) : this.exports.detail(exportId, this.ownCompany(actor));
  }

  /** The file the forwarder takes at the gate, printable. */
  @Roles('business', 'entity_admin', 'operator')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Get(':exportId/handover.html')
  handover(@Param('exportId') exportId: string, @Actor() actor: IntrospectionResult): string {
    return actor?.role === 'operator' ? this.exports.handoverHtml(exportId, '', { all: true }) : this.exports.handoverHtml(exportId, this.ownCompany(actor));
  }

  @Roles('business', 'entity_admin')
  @Post(':exportId/container')
  container(@Param('exportId') exportId: string, @Body() dto: ExportContainerDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.setContainer(exportId, this.ownCompany(actor), dto.containerNo);
  }

  @Roles('business', 'entity_admin')
  @Post(':exportId/empty-leg')
  emptyLeg(@Param('exportId') exportId: string, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.mintEmptyLeg(exportId, this.ownCompany(actor), auditActor(actor));
  }

  /** By air: the booking changed — confirmed by the airline, or another flight and latest acceptance time (2026-10-29). */
  @Roles('business', 'entity_admin')
  @Post(':exportId/air/booking')
  airBooking(@Param('exportId') exportId: string, @Body() dto: AirBookingChangeDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.changeAirBooking(exportId, this.ownCompany(actor), dto, auditActor(actor));
  }

  @Roles('business', 'entity_admin')
  @Post(':exportId/laden-leg')
  ladenLeg(@Param('exportId') exportId: string, @Body() dto: ExportLadenLegDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.mintLadenLeg(exportId, this.ownCompany(actor), { weightKg: dto.weightKg, ...(dto.dangerousGoods ? { dangerousGoods: dto.dangerousGoods } : {}) }, auditActor(actor));
  }

  @Roles('business', 'entity_admin')
  @Post(':exportId/vgm')
  vgm(@Param('exportId') exportId: string, @Body() dto: ExportVgmDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.declareVgm(exportId, this.ownCompany(actor), dto, auditActor(actor));
  }

  @Roles('business', 'entity_admin')
  @Post(':exportId/papers')
  paper(@Param('exportId') exportId: string, @Body() dto: ExportPaperDto, @Actor() actor: IntrospectionResult): ExportDetail {
    // The exporter supplies its papers; its appointed agent gives the export entry (the service tells them apart).
    return this.exports.supplyPaper(exportId, this.ownCompany(actor), dto, auditActor(actor));
  }

  @Roles('business', 'entity_admin')
  @Post(':exportId/bill-of-lading')
  billOfLading(@Param('exportId') exportId: string, @Body() dto: ExportBillOfLadingDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.recordBillOfLading(exportId, this.ownCompany(actor), dto.number, auditActor(actor));
  }

  /** The railway's note, where the box goes to the port by rail: held, with what is printed on it — the exporter's, or its agent's by number. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/rail')
  rail(@Param('exportId') exportId: string, @Body() dto: RailNoteDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.holdRail(exportId, this.ownCompany(actor), dto, auditActor(actor));
  }

  /** The forwarder's FIATA bill or waybill, held with what is printed on it — the exporter's, or its agent's by number (2026-10-29). */
  @Roles('business', 'entity_admin')
  @Post(':exportId/fbl')
  fbl(@Param('exportId') exportId: string, @Body() dto: FblDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.holdFbl(exportId, this.ownCompany(actor), dto, auditActor(actor));
  }

  /** What the exporter saw on FIATA's page for an electronic bill, with the result attached: its word, never ours. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/fbl/verified')
  fblVerified(@Param('exportId') exportId: string, @Body() dto: FblVerifiedDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.verifyFbl(exportId, this.ownCompany(actor), dto, auditActor(actor));
  }

  /** By rail to the port: the rail terminal and the train's cut-off there — our truck is timed to it (2026-10-29). */
  @Roles('business', 'entity_admin')
  @Post(':exportId/by-rail')
  byRail(@Param('exportId') exportId: string, @Body() dto: ExportByRailDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.setByRail(exportId, this.ownCompany(actor), dto, auditActor(actor));
  }

  @Roles('business', 'entity_admin')
  @Post(':exportId/by-rail/clear')
  byRoad(@Param('exportId') exportId: string, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.clearByRail(exportId, this.ownCompany(actor));
  }

  /** When the train brought the box inside the port gate, as the exporter was told. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/by-rail/at-port')
  atPort(@Param('exportId') exportId: string, @Body() dto: ExportMomentDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.recordAtPort(exportId, this.ownCompany(actor), dto.at, auditActor(actor));
  }

  /* ------------------------------------------------------- EX6 the box's clock -- */

  /** How many free days the line gives, outside the terminal (detention) or inside it (demurrage) — the exporter's figure. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/free-days')
  freeDays(@Param('exportId') exportId: string, @Body() dto: ExportFreeDaysDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.claimFreeDays(exportId, this.ownCompany(actor), dto.kind, dto.days, auditActor(actor));
  }

  /** When the empty left the depot, where no load of ours fetched it. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/empty-out')
  emptyOut(@Param('exportId') exportId: string, @Body() dto: ExportMomentDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.recordEmptyOut(exportId, this.ownCompany(actor), dto.at, auditActor(actor));
  }

  /** Loaded on board, from the forwarder's or the line's word: the box's clock stops. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/loaded')
  loaded(@Param('exportId') exportId: string, @Body() dto: ExportMomentDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.recordLoaded(exportId, this.ownCompany(actor), dto.at, auditActor(actor));
  }

  /** The box is the exporter's own (a shipper-owned container) — or the line's after all. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/own-box')
  ownBox(@Param('exportId') exportId: string, @Body() dto: ExportOwnBoxDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.setOwnBox(exportId, this.ownCompany(actor), dto.own, auditActor(actor));
  }

  /* ----------------------------------- EX11 the commercial invoice, from the same lines -- */

  /** Save the invoice — as often as the exporter likes. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/invoice')
  saveInvoice(@Param('exportId') exportId: string, @Body() dto: InvoiceDraftDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.saveInvoice(exportId, this.ownCompany(actor), dto, auditActor(actor));
  }

  /** Sign it: refused while incomplete; frozen as a new version; what it carried for its destination remembered. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/invoice/sign')
  signInvoice(@Param('exportId') exportId: string, @Body() dto: InvoiceSignDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.signInvoice(exportId, this.ownCompany(actor), dto.signatory, auditActor(actor));
  }

  /** The invoice's page: a signed version as signed, or the exporter's own draft. */
  @Roles('business', 'entity_admin', 'operator')
  @ApiQuery({ name: 'version', required: false })
  @ApiQuery({ name: 'draft', required: false })
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'private, no-store')
  @Get(':exportId/invoice.html')
  invoicePage(@Param('exportId') exportId: string, @Actor() actor: IntrospectionResult, @Query('version') version?: string, @Query('draft') draft?: string): string {
    const which = { ...(version ? { version: Number(version) } : {}), ...(draft === '1' || draft === 'true' ? { draft: true } : {}) };
    return actor?.role === 'operator' ? this.exports.invoicePage(exportId, '', which, { all: true }) : this.exports.invoicePage(exportId, this.ownCompany(actor), which);
  }

  /* ------------------------------------------------- EX10 the packing list, imported -- */

  /** Check the shipper's file — its columns, its lines, its problems — keeping nothing. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/packing-list/check')
  checkPacking(@Param('exportId') exportId: string, @Body() dto: PackingImportDto, @Actor() actor: IntrospectionResult): PackingCheck {
    return this.exports.checkPacking(exportId, this.ownCompany(actor), dto);
  }

  /** Import it: refused while a line cannot be kept; how its headings were read is remembered for the business. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/packing-list')
  importPacking(@Param('exportId') exportId: string, @Body() dto: PackingImportDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.importPacking(exportId, this.ownCompany(actor), dto, auditActor(actor));
  }

  /** Sign it: frozen as a new version with the fingerprint of its page. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/packing-list/sign')
  signPacking(@Param('exportId') exportId: string, @Body() dto: PackingSignDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.signPacking(exportId, this.ownCompany(actor), dto.signatory, auditActor(actor));
  }

  /** The list's page: a signed version as signed, or the exporter's own draft. */
  @Roles('business', 'entity_admin', 'operator')
  @ApiQuery({ name: 'version', required: false })
  @ApiQuery({ name: 'draft', required: false })
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'private, no-store')
  @Get(':exportId/packing-list.html')
  packingPage(@Param('exportId') exportId: string, @Actor() actor: IntrospectionResult, @Query('version') version?: string, @Query('draft') draft?: string): string {
    const which = { ...(version ? { version: Number(version) } : {}), ...(draft === '1' || draft === 'true' ? { draft: true } : {}) };
    return actor?.role === 'operator' ? this.exports.packingPage(exportId, '', which, { all: true }) : this.exports.packingPage(exportId, this.ownCompany(actor), which);
  }

  /* --------------------------------------- EX9 the shipper's letter of instruction -- */

  /** Save the form — as often as the exporter likes; nothing is handed over until it is signed. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/sli')
  saveSli(@Param('exportId') exportId: string, @Body() dto: SliDraftDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.saveSli(exportId, this.ownCompany(actor), dto, auditActor(actor));
  }

  /** Sign it: refused while incomplete; frozen as a new version with the fingerprint of its page. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/sli/sign')
  signSli(@Param('exportId') exportId: string, @Body() dto: SliSignDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.signSli(exportId, this.ownCompany(actor), dto.signatory, auditActor(actor));
  }

  /** The letter's page: a signed version as signed (the latest unless one is named), or the exporter's own draft. */
  @Roles('business', 'entity_admin', 'operator')
  @ApiQuery({ name: 'version', required: false })
  @ApiQuery({ name: 'draft', required: false })
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'private, no-store')
  @Get(':exportId/sli.html')
  sliPage(@Param('exportId') exportId: string, @Actor() actor: IntrospectionResult, @Query('version') version?: string, @Query('draft') draft?: string): string {
    const which = { ...(version ? { version: Number(version) } : {}), ...(draft === '1' || draft === 'true' ? { draft: true } : {}) };
    return actor?.role === 'operator' ? this.exports.sliPage(exportId, '', which, { all: true }) : this.exports.sliPage(exportId, this.ownCompany(actor), which);
  }

  /* ------------------------------------------------------- EX8 the agent's fee -- */

  /** The appointed agent quotes its fee: a quotation to the exporter, never a payment through us. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/fee')
  quoteFee(@Param('exportId') exportId: string, @Body() dto: ExportFeeDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.quoteFee(exportId, this.ownCompany(actor), dto, auditActor(actor));
  }

  /** The exporter agrees to the figure. Whether it is paid, either of them says on the quotation itself. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/fee/accept')
  acceptFee(@Param('exportId') exportId: string, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.acceptFee(exportId, this.ownCompany(actor), auditActor(actor));
  }

  /* --------------------------------------------------- EX7 the clearing agent -- */

  /** Appoint a clearing agent, chosen from the agents' directory — the exporter's decision alone. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/agent')
  appointAgent(@Param('exportId') exportId: string, @Body() dto: ExportAppointAgentDto, @Actor() actor: IntrospectionResult): ExportDetail {
    const own = this.ownCompany(actor);
    const authorise = dto.authorise ? { terms: dto.authorise, signer: this.mandates?.signerOf(actor) } : undefined;
    return this.exports.appointAgent(exportId, own, dto.agentEntityId, auditActor(actor), Date.now(), authorise);
  }

  /** End the appointment: at once, and the agent is told. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/agent/end')
  endAgent(@Param('exportId') exportId: string, @Body() dto: ExportEndAgentDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.endAgent(exportId, this.ownCompany(actor), auditActor(actor), dto.reason);
  }

  /** Ask for a paper these goods need — the exporter, or its appointed clearing agent. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/papers/add')
  addPaper(@Param('exportId') exportId: string, @Body() dto: ExportAddPaperDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.addPaper(exportId, this.ownCompany(actor), dto, auditActor(actor));
  }

  /** Off the list again: only by whoever asked for it, and only while nothing was given for it. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/papers/:key/remove')
  removePaper(@Param('exportId') exportId: string, @Param('key') key: string, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.removePaper(exportId, this.ownCompany(actor), paperKey(key));
  }

  /** The appointed agent accepts a paper. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/papers/:key/accept')
  acceptPaper(@Param('exportId') exportId: string, @Param('key') key: string, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.acceptPaper(exportId, this.ownCompany(actor), paperKey(key), auditActor(actor));
  }

  /** The appointed agent sends a paper back, with its reason; the exporter is told. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/papers/:key/refuse')
  refusePaper(@Param('exportId') exportId: string, @Param('key') key: string, @Body() dto: ExportPaperRefusalDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.refusePaper(exportId, this.ownCompany(actor), paperKey(key), dto.reason, auditActor(actor));
  }

  /**
   * The paper attached on a line, for the exporter, its appointed agent, or staff. One the caller may not read answers
   * NOT FOUND, never FORBIDDEN — the import's rule: a probe learns nothing about what exists.
   */
  @Roles('business', 'entity_admin', 'operator')
  @Get(':exportId/papers/:key/file')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  paperFile(@Param('exportId') exportId: string, @Param('key') key: string, @Actor() actor: IntrospectionResult, @Res({ passthrough: true }) res: Response): StreamableFile {
    const file = actor?.role === 'operator' ? this.exports.paperFile(exportId, '', paperKey(key), { all: true }) : this.exports.paperFile(exportId, this.ownCompany(actor), paperKey(key));
    res.setHeader('X-Fingerprint', file.fingerprint);
    res.setHeader('X-Fingerprint-Intact', String(file.intact));
    res.setHeader('Access-Control-Expose-Headers', 'X-Fingerprint, X-Fingerprint-Intact');
    return new StreamableFile(file.bytes, { type: file.contentType });
  }

  /* ----------------------------- 2026-12-11 the clearance, step by step (part 4) -- */

  /** The appointed agent records a step: duty assessed, duty paid, released. The exporter is told. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/steps')
  recordStep(@Param('exportId') exportId: string, @Body() dto: ClearanceStepDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.recordStep(exportId, this.ownCompany(actor), { key: dto.key, at: dto.at, reference: dto.reference, note: dto.note }, auditActor(actor));
  }

  /** A step recorded wrongly, taken back with why: it stays, marked. A release stands. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/steps/:key/withdraw')
  withdrawStep(@Param('exportId') exportId: string, @Param('key') key: string, @Body() dto: WithdrawClearanceStepDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.withdrawStep(exportId, this.ownCompany(actor), key, dto.reason, auditActor(actor));
  }

  /** What customs did to the goods: recorded by the exporter or its agent; the other is told and answers beside it. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/customs-holds')
  recordCustomsHold(@Param('exportId') exportId: string, @Body() dto: RecordCustomsHoldDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.recordCustomsHold(exportId, this.ownCompany(actor), { kind: dto.kind, at: dto.at, note: dto.note }, auditActor(actor));
  }

  /** The other side's account of the same hold. Never a deletion. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/customs-holds/:holdId/answer')
  answerCustomsHold(@Param('exportId') exportId: string, @Param('holdId') holdId: string, @Body() dto: AnswerCustomsHoldDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.answerCustomsHold(exportId, this.ownCompany(actor), holdId, dto.stance, dto.note, auditActor(actor));
  }

  /** It ended. Once: a release date that moves is not a record. */
  @Roles('business', 'entity_admin')
  @Post(':exportId/customs-holds/:holdId/release')
  releaseCustomsHold(@Param('exportId') exportId: string, @Param('holdId') holdId: string, @Body() dto: ReleaseCustomsHoldDto, @Actor() actor: IntrospectionResult): ExportDetail {
    return this.exports.releaseCustomsHold(exportId, this.ownCompany(actor), holdId, dto.at);
  }

  /** The company this sign-in acts for — its own and no other. Staff act for none here (the roles above keep them out). */
  private ownCompany(actor: IntrospectionResult, typed?: string): string {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.exportDoor.anExportIsTheExporter'));
    const own = actingTenant(actor);
    if (!own) throw refused('FORBIDDEN', said('refuse.exportDoor.thisSignInCarriesNo'));
    if (typed && typed !== own) throw refused('FORBIDDEN', said('refuse.exportDoor.youActForOneCompany'));
    return this.entities.get(own).entityId;
  }
}

/** A paper's key from the path — one of the four this export keeps, or no such paper. */
function paperKey(key: string): ExportPaperKey {
  if (!isExportPaperKey(key)) throw refused('NOT_FOUND', said('refuse.exportDoor.noSuchPaperOnThis'));
  return key as ExportPaperKey;
}
