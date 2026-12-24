import { Body, Controller, Delete, Get, Header, Param, Post, Res, StreamableFile, UseGuards } from '@nestjs/common';
import type { Response } from 'express';
import { zplOut } from '../../foundation/label/zpl';
import { Actor } from '../../foundation/auth/actor.decorator';
import { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles, SignedIn } from '../../foundation/auth/scopes.decorator';
import { BusinessMemberGuard } from './business-member.guard';
import { BusinessService } from './business.service';
import { carrierReadsInvoice, CommercialInvoiceService } from './commercial-invoice.service';
import { CommercialInvoice, CommercialInvoiceView, OwnInvoicePaper } from './commercial-invoice.types';
import { DispatchService, markingOf } from './dispatch.service';
import { ConsignmentNoteService } from './consignment-note.service';
import { Freight } from './dispatch.types';
import { freightBand } from './heavy-cargo';
import { packageLabelsHtml, packageLabelsZpl, type PackageLabelInput } from './package-labels';
import { KIND_ENGLISH, packagesOneByOne } from './packing';
import { packingListPage } from './packing-list';
import { OwnPackingListDto, ownPackingListOf, type OwnPackingListView } from './own-packing-list';
import { MediaService } from './media.service';
import { CommercialInvoiceDto, OwnInvoicePaperDto } from './shipping-papers.dto';
import { PackageLabelsView } from './shipping-papers.types';
import { ShipperCodesService } from './shipper-codes.service';
import { AtTheCounter } from '../../foundation/auth/at-the-counter';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/** What staff, a carrier or anybody but the shipper is told at the door that writes an invoice. */
const SHIPPER_ONLY = said('refuse.shippingPapersDoor.aCommercialInvoiceIsTheShippers');
/** Round 38 — what a party to the load the invoice is not for is told at its page. */
const NOT_YOURS_TO_READ = said('refuse.shippingPapersDoor.theCommercialInvoiceIsTheShippers');

/**
 * THE PAPERS A SHIPPER PUTS ON ITS GOODS: the package labels — our code and, under its GS1 company prefix, the global
 * one beside it — and the commercial invoice customs reads at a border, in three copies.
 *
 * Read by whoever reads the load's consignment note (the sender, the carrier, staff). Written only by the business that
 * posted the load: staff read and change none of it, the same rule as every record a company keeps for itself.
 */
@Controller('sbg')
@UseGuards(BusinessMemberGuard)
export class ShippingPapersController {
  constructor(
    private readonly notes: ConsignmentNoteService,
    private readonly codes: ShipperCodesService,
    private readonly invoices: CommercialInvoiceService,
    private readonly businesses: BusinessService,
    private readonly dispatch: DispatchService,
    private readonly media: MediaService,
  ) {}

  /** What the labels will carry: how many, and the SSCC of each package when the shipper's GS1 prefix gave them. */
  @SignedIn()
  @Get('dispatch/freight/:id/package-labels')
  @AtTheCounter()
  labels(@Param('id') id: string, @Actor() actor: IntrospectionResult): PackageLabelsView {
    const f = this.notes.requireReader(id, actor);
    const issued = this.codes.codesFor(f.freightId);
    return {
      freightId: f.freightId,
      labels: Math.max(1, f.packages ?? 1),
      ...(f.packages ? { packages: f.packages } : {}),
      codes: issued?.codes ?? [],
      ...(issued ? { companyPrefix: issued.companyPrefix } : {}),
      ...(issued?.gsin ? { gsin: issued.gsin } : {}),
      ...this.shipToOf(f),
    };
  }

  /** 2026-11-09 — the ship-to GLN on the labels: the place it is delivered to, where the receiver gave one, else the receiver's. */
  private shipToOf(f: Freight): { shipToGln?: string } {
    const note = this.notes.noteFor(f.freightId);
    const gln = note.delivery.gln ?? note.consignee.gln;
    return gln ? { shipToGln: gln } : {};
  }

  /** The labels as a printable page: one 100 × 150 mm label a package. */
  @SignedIn()
  @Get('dispatch/freight/:id/package-labels.html')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'private, no-store')
  @AtTheCounter()
  labelsHtml(@Param('id') id: string, @Actor() actor: IntrospectionResult): string {
    return packageLabelsHtml(this.labelInput(this.notes.requireReader(id, actor)));
  }

  /**
   * Round 27 — the same labels for a thermal label printer (ZPL, 203 dpi, 100 × 150 mm): what is sent to the printer as it
   * is. Read by whoever reads the labels' page.
   */
  @SignedIn()
  @Get('dispatch/freight/:id/package-labels.zpl')
  @Header('Cache-Control', 'private, no-store')
  @AtTheCounter()
  labelsZpl(@Param('id') id: string, @Actor() actor: IntrospectionResult, @Res({ passthrough: true }) res: Response): string {
    return zplOut(res, packageLabelsZpl(this.labelInput(this.notes.requireReader(id, actor))));
  }

  /** What a load's labels carry, printed on a page or by a thermal printer alike. */
  private labelInput(f: Freight): PackageLabelInput {
    const note = this.notes.noteFor(f.freightId);
    const issued = this.codes.codesFor(f.freightId);
    // The shipper's own range where it gave one (2026-11-03), as the note prints it — never 2–8 °C on a frozen load.
    const band = freightBand(f);
    const invoice = this.invoices.current(f.freightId);
    return {
      loadCode: f.code,
      description: f.description,
      ...(f.trackingKey ? { trackingKey: f.trackingKey } : {}),
      ...(note.trackingUrl ? { trackingUrl: note.trackingUrl } : {}),
      from: { name: note.sender.name, place: f.pickupLabel, ...(note.takingOver.country ? { country: note.takingOver.country } : {}), ...(note.sender.gln ? { gln: note.sender.gln } : {}) },
      to: { name: note.consignee.name, place: f.destLabel, ...(note.delivery.country ? { country: note.delivery.country } : {}), ...(note.consignee.gln ? { gln: note.consignee.gln } : {}) },
      // 2026-11-09 — the ship-to (AI 410): the place's GLN where the receiver gave one, else the receiver's own.
      ...this.shipToOf(f),
      ...(f.packages ? { packages: f.packages } : {}),
      ...(f.packageLines ? { units: packagesOneByOne(f.packageLines).map((l) => ({ kind: KIND_ENGLISH[l.kind], kg: l.weightKg, ...(l.contents ? { contents: l.contents } : {}) })) } : {}),
      codes: issued?.codes ?? [],
      ...(issued ? { companyPrefixLength: issued.companyPrefix.length } : {}),
      ...(issued?.gsin ? { gsin: issued.gsin } : {}),
      grossKg: f.weightKg,
      marks: [f.fragile ? 'Fragile' : '', band ? `Keep ${band.minC} °C to ${band.maxC} °C` : '', note.goods.dangerous ? 'Dangerous goods' : ''].filter(Boolean),
      ...(invoice ? { papers: `In the pouch: commercial invoice ${invoice.number}, ${invoice.copies} copies` } : {}),
    };
  }

  /**
   * 2026-12-24 — THE LOAD'S PACKING LIST, printed from its lines (packing-list.ts): for whoever reads its consignment note, and for the
   * business it was sent to. No price stands on it, so there is one list for all of them.
   */
  @SignedIn()
  @Get('dispatch/freight/:id/packing-list.html')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'private, no-store')
  @AtTheCounter()
  packingList(@Param('id') id: string, @Actor() actor: IntrospectionResult): string {
    const { f } = this.notes.readerOf(id, actor);
    if (!f.packageLines?.length) throw refused('NOT_FOUND', said('refuse.shippingPapersDoor.thisLoadHasNoPackingList'));
    const note = this.notes.noteFor(f.freightId);
    const marking = markingOf(f);
    return packingListPage({
      code: f.code,
      description: f.description,
      ...(note.trackingUrl ? { trackingUrl: note.trackingUrl } : {}),
      ...(f.orderRef ?? f.externalOrderId ? { reference: f.orderRef ?? f.externalOrderId } : {}),
      sender: note.sender,
      consignee: note.consignee,
      from: note.takingOver.place,
      to: note.delivery.place,
      lines: f.packageLines,
      grossKg: f.weightKg,
      ...(note.goods.volumeM3 != null ? { volumeM3: note.goods.volumeM3 } : {}),
      ...(marking ? { marking } : {}),
      countries: [f.pickupCountry, f.destCountry].filter((c): c is string => Boolean(c)),
    });
  }

  /**
   * 2026-12-24 — THE PACKING LIST ITS SENDER ALREADY HAD, attached to the load (own-packing-list.ts): a PDF or a photograph, in place of
   * the one before it. The sender's own paper, as its labels are its own to choose: staff attach nothing in its name. Until pickup.
   */
  @SignedIn()
  @Post('dispatch/freight/:id/packing-list/own')
  attachPackingList(@Param('id') id: string, @Body() dto: OwnPackingListDto, @Actor() actor: IntrospectionResult): { ownPackingList: OwnPackingListView } {
    const did = this.senderOf(id, actor);
    // Asked before a byte is kept: a list refused here leaves no file behind.
    this.dispatch.assertPackingListOpen(id);
    const { mediaId } = this.media.upload({ ownerDid: did, kind: 'packing_list', dataUrl: dto.dataUrl, document: true });
    this.media.adopt(mediaId, did, { type: 'freight', id }, 'packing_list');
    const f = this.dispatch.setOwnPackingList(id, did, { mediaId, contentType: this.media.get(mediaId)!.contentType });
    return { ownPackingList: ownPackingListOf(f)! };
  }

  /** …and taken off again, by the sender, until the goods are taken over: the file is deleted. */
  @SignedIn()
  @Delete('dispatch/freight/:id/packing-list/own')
  removePackingList(@Param('id') id: string, @Actor() actor: IntrospectionResult): { removed: true } {
    this.dispatch.setOwnPackingList(id, this.senderOf(id, actor), undefined);
    return { removed: true };
  }

  /**
   * …read by the readers of the load's note: its sender, the driver who has it and their fleet, and the business it was sent to. Never
   * staff here, as with the load's photographs: they open a paper through the record they decide on.
   */
  @SignedIn()
  @Get('dispatch/freight/:id/packing-list/own')
  @Header('Cache-Control', 'private, no-store')
  @Header('X-Content-Type-Options', 'nosniff')
  @AtTheCounter()
  ownPackingList(@Param('id') id: string, @Actor() actor: IntrospectionResult): StreamableFile {
    if (actor?.role === 'operator') throw refused('NOT_FOUND', said('refuse.mediaDoor.noSuchMedia'));
    const { f } = this.notes.readerOf(id, actor);
    if (!f.ownPackingList) throw refused('NOT_FOUND', said('refuse.shippingPapersDoor.noPackingListAttached'));
    const { bytes, contentType } = this.media.blob(f.ownPackingList.mediaId);
    return new StreamableFile(bytes, { type: contentType });
  }

  /** Whoever sent the load, by their own sign-in. To anybody else there is no such load; staff are told it is not theirs to do. */
  private senderOf(freightId: string, actor: IntrospectionResult | undefined): string {
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.shippingPapersDoor.packingListIsTheSenders'));
    const f = this.notes.requireReader(freightId, actor);
    if (!actor?.did || !this.notes.isShipper(f, actor.did)) throw refused('FORBIDDEN', said('refuse.shippingPapersDoor.packingListIsTheSenders'));
    return actor.did;
  }

  /** The load's commercial invoice: the one it travels with now, and the ones it replaced. */
  @SignedIn()
  @Get('dispatch/freight/:id/commercial-invoice')
  @AtTheCounter()
  invoice(@Param('id') id: string, @Actor() actor: IntrospectionResult): CommercialInvoiceView {
    const f = this.notes.requireReader(id, actor);
    if (!this.readsInvoice(f, actor)) return this.invoices.withheldView(f, this.dispatch.postedByBusiness(f));
    return this.invoices.view(f, this.mayWrite(f, actor), this.dispatch.postedByBusiness(f));
  }

  /**
   * Write and sign the load's commercial invoice — or a new one in place of the last, which stays on the record. The
   * business that posted the load, by a member who may act; staff are refused by name, because a staff sign-in passes
   * every role check.
   */
  @Roles('business')
  @Post('dispatch/freight/:id/commercial-invoice')
  writeInvoice(@Param('id') id: string, @Body() dto: CommercialInvoiceDto, @Actor() actor: IntrospectionResult): CommercialInvoice {
    if (actor?.role !== 'business') throw refused('FORBIDDEN', SHIPPER_ONLY);
    const f = this.notes.requireReader(id, actor);
    const acting = this.businesses.requireMember(actor);
    if (!this.invoices.isShipper(f, acting.entity)) throw refused('FORBIDDEN', SHIPPER_ONLY);
    return this.invoices.issue(f, { entity: acting.entity, name: acting.member.name }, dto);
  }

  /**
   * The shipper says its own paper invoice travels with the goods (or takes that back): the goods may then be taken
   * over without an invoice written here. The business that posted the load; staff are refused by name.
   */
  @Roles('business')
  @Post('dispatch/freight/:id/commercial-invoice/own-paper')
  ownPaper(@Param('id') id: string, @Body() dto: OwnInvoicePaperDto, @Actor() actor: IntrospectionResult): { ownPaper: OwnInvoicePaper | null } {
    if (actor?.role !== 'business') throw refused('FORBIDDEN', SHIPPER_ONLY);
    const f = this.notes.requireReader(id, actor);
    const acting = this.businesses.requireMember(actor);
    if (!this.invoices.isShipper(f, acting.entity)) throw refused('FORBIDDEN', SHIPPER_ONLY);
    return { ownPaper: this.invoices.sayOwnPaper(f, { entity: acting.entity, name: acting.member.name }, dto.travels) ?? null };
  }

  /** The invoice as a printable page: three copies, one a page. */
  @SignedIn()
  @Get('dispatch/freight/:id/commercial-invoice.html')
  @Header('Content-Type', 'text/html; charset=utf-8')
  @Header('Cache-Control', 'private, no-store')
  @AtTheCounter()
  invoiceHtml(@Param('id') id: string, @Actor() actor: IntrospectionResult): string {
    const f = this.notes.requireReader(id, actor);
    if (!this.readsInvoice(f, actor)) throw refused('FORBIDDEN', NOT_YOURS_TO_READ);
    const current = this.invoices.current(f.freightId);
    if (!current) throw refused('NOT_FOUND', said('refuse.shippingPapersDoor.thisLoadHasNoCommercial'));
    return this.invoices.htmlFor(current);
  }

  /**
   * Round 38 — WHO READS THE INVOICE ITSELF (the user: "Carrier from pickup, cross-border only"): the shipper and staff,
   * always; on the carrier's side only the driver carrying a load across a border, from pickup on. Every other party to the
   * load is told whether an invoice travels, and no more.
   */
  private readsInvoice(f: Freight, actor: IntrospectionResult | undefined): boolean {
    if (actor?.role === 'operator') return true;
    if (actor?.did && this.notes.isShipper(f, actor.did)) return true;
    // 2026-12-12 — its clearing agents declare the goods from it (part 7).
    if (actor?.did && this.notes.isAgent(f, actor.did)) return true;
    return carrierReadsInvoice(f, actor?.did);
  }

  private mayWrite(f: Freight, actor: IntrospectionResult | undefined): boolean {
    if (actor?.role !== 'business') return false;
    try {
      const acting = this.businesses.requireMember(actor);
      return this.businesses.mayAct(acting) && this.invoices.isShipper(f, acting.entity) && f.status !== 'delivered' && f.status !== 'cancelled';
    } catch {
      return false;
    }
  }
}
