import { Controller, Get, Header, Param, Query } from '@nestjs/common';
import { ApiQuery } from '@nestjs/swagger';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Scopes } from '../../foundation/auth/scopes.decorator';
import { ParcelInvoiceService } from './parcel-invoice.service';
import { ParcelInvoiceView } from './parcel-invoice.types';
import { ParcelService } from './parcel.service';
import { StoreInvoiceList } from './store-invoice';
import { StoreInvoiceService } from './store-invoice.service';
import { VendorService } from './vendor.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/**
 * A STORE PARCEL'S PAPERS, IN THE STORE APP (round 13: "The store, with the label"). The commercial invoice a crossing
 * shipment made in the app goes with, read and printed by the store signed in — three copies, beside the label. Staff
 * read a store's papers, as they read its other records, and change nothing; nobody else sees them: they name the buyer.
 * The store's own system reads the same through the shipping API with its secret key.
 */
@Controller('sbg')
export class StorePapersController {
  constructor(
    private readonly vendors: VendorService,
    private readonly parcels: ParcelService,
    private readonly invoices: ParcelInvoiceService,
    private readonly storeInvoices: StoreInvoiceService,
  ) {}

  @Scopes('vendor:read:self')
  @Get('vendors/:id/parcels/:parcelId/invoice')
  view(@Param('id') id: string, @Param('parcelId') parcelId: string, @Actor() actor: IntrospectionResult): ParcelInvoiceView {
    const parcel = this.crossingParcel(id, parcelId, actor);
    return this.invoices.view(parcel.parcelId, parcel.status === 'Created');
  }

  /** The three copies, one a page: printed with the label, and put in the pouch. */
  @Scopes('vendor:read:self')
  @Get('vendors/:id/parcels/:parcelId/invoice.html')
  @Header('Content-Type', 'text/html; charset=utf-8')
  page(@Param('id') id: string, @Param('parcelId') parcelId: string, @Actor() actor: IntrospectionResult): string {
    const parcel = this.crossingParcel(id, parcelId, actor);
    const current = this.invoices.current(parcel.parcelId);
    if (!current) throw refused('NOT_FOUND', said('refuse.storePapersDoor.thisParcelHasNoCommercial'));
    return this.invoices.htmlFor(current);
  }

  /** 2026-12-22 — the store's monthly invoices (store-invoice.ts), newest month first. Its own records: staff do not read them. */
  @Scopes('vendor:read:self')
  @Get('vendors/:id/invoices')
  monthlyInvoices(@Param('id') id: string, @Actor() actor: IntrospectionResult): StoreInvoiceList {
    return this.storeInvoices.listFor(this.ownStore(id, actor).vendorId);
  }

  /** One monthly invoice as its printable page. */
  @Scopes('vendor:read:self')
  @Get('vendors/:id/invoices/:invoiceId/invoice.html')
  @Header('Content-Type', 'text/html; charset=utf-8')
  monthlyInvoicePage(@Param('id') id: string, @Param('invoiceId') invoiceId: string, @Actor() actor: IntrospectionResult): string {
    return this.storeInvoices.html(invoiceId, this.ownStore(id, actor).vendorId);
  }

  /** A month's statement of account as a page: the balance it began with, every movement, the balance it ended with. */
  @Scopes('vendor:read:self')
  @Get('vendors/:id/statement.html')
  @ApiQuery({ name: 'month', required: false, description: 'YYYY-MM, up to this month; this month where absent.' })
  @Header('Content-Type', 'text/html; charset=utf-8')
  statement(@Param('id') id: string, @Query('month') month: string | undefined, @Actor() actor: IntrospectionResult): string {
    return this.storeInvoices.statement(this.ownStore(id, actor).vendorId, month);
  }

  /** The store itself: its invoices and statements are its own records, as its ledger is (pudo.controller's assertVendorReads). */
  private ownStore(id: string, actor: IntrospectionResult) {
    const vendor = this.vendors.get(id); // 404 if unknown
    if (actor?.role === 'operator') throw refused('FORBIDDEN', said('refuse.controller.aStoreSOwnRecordsAre'));
    if (!actor?.did || actor.did !== vendor.did) throw refused('FORBIDDEN', said('refuse.controller.thisStoreIsNotYoursTo'));
    return vendor;
  }

  /** One of this store's parcels that crosses a border, read by the store itself or by staff. */
  private crossingParcel(id: string, parcelId: string, actor: IntrospectionResult) {
    const vendor = this.vendors.get(id); // 404 if unknown
    if (actor?.role !== 'operator' && (!actor?.did || actor.did !== vendor.did)) throw refused('FORBIDDEN', said('refuse.storePapersDoor.theseAreAnotherStoreS'));
    let parcel;
    try {
      parcel = this.parcels.get(parcelId);
    } catch {
      throw refused('NOT_FOUND', said('refuse.storePapersDoor.noSuchParcelOfYours'));
    }
    if (parcel.vendorId !== vendor.vendorId) throw refused('NOT_FOUND', said('refuse.storePapersDoor.noSuchParcelOfYours'));
    if (!parcel.customs) throw refused('NOT_FOUND', said('refuse.storePapersDoor.thisParcelDoesNotCross'));
    return parcel;
  }
}
