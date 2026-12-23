import { Controller, Get, Optional, Param } from '@nestjs/common';
import { Actor } from '../../foundation/auth/actor.decorator';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { Roles } from '../../foundation/auth/scopes.decorator';
import { EntityService } from '../../foundation/entity/entity.service';
import { fiscalWayOf } from '../../foundation/fiscal/fiscal-ways';
import { FEE_TAX_RATE, FeeInvoiceService } from './fee-invoice.service';
import { DetailsMissingRow } from './invoice-details';
import { heldFor, InvoicingView, senderOf } from './invoice-sender';
import { SelfBillingService } from './self-billing.service';
import { StoreInvoiceService } from './store-invoice.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/**
 * 2026-12-22 — HOW A COUNTRY'S COMPANY SENDS ITS INVOICES, FOR THE CONSOLE (invoice-sender.ts). The name they go out under,
 * the VAT number on them, and what a real invoice still waits for, with how many wait. Read by staff and by the company's
 * own administrators, as its tax is; changed where each part is kept: the trade name in its record, the VAT number with its
 * tax. Nothing here changes anything.
 */
@Controller('sbg')
export class InvoicingController {
  constructor(
    private readonly entities: EntityService,
    private readonly storeInvoices: StoreInvoiceService,
    private readonly feeInvoices: FeeInvoiceService,
    @Optional() private readonly selfBilling?: SelfBillingService,
  ) {}

  /**
   * 2026-12-23 — WHO WE PAY WHOSE INVOICE LACKS AN ADDRESS, OR A WORD ON ITS VAT NUMBER (invoice-details.ts): staff who keep the money,
   * each row in the country of the company that owes it. The console's Money screen shows it, and the staff notice opens it.
   */
  @Roles('operator')
  @Get('invoice-details/missing')
  detailsMissing(): DetailsMissingRow[] {
    return this.selfBilling?.detailsMissing() ?? [];
  }

  @Roles('operator', 'entity_admin')
  @Get('entities/:entityId/invoicing')
  invoicing(@Param('entityId') entityId: string, @Actor() actor: IntrospectionResult): InvoicingView {
    const reaches = actor?.role === 'operator' || (actor?.role === 'entity_admin' && this.entities.mayAdminister(actor.tenant, entityId));
    if (!reaches) throw refused('NOT_FOUND', said('refuse.controller.noSuchCompany', { entityId }));
    const entity = this.entities.get(entityId);
    if (entity.kind !== 'sister') return { applies: false, chargesTax: false, missing: [], waiting: 0 };
    const sender = senderOf(entity);
    // Tax on its carriage (any lane), or on our fee to carriers where that is invoiced: then the VAT number must be on it.
    const own = [entity.tax, ...Object.values(entity.taxByLane ?? {})].some((r) => (r?.ratePct ?? 0) > 0);
    const chargesTax = own || (FEE_TAX_RATE[(entity.jurisdiction ?? '').toUpperCase()] ?? 0) > 0;
    const p = sender.party;
    return {
      applies: true,
      ...(fiscalWayOf(entity.jurisdiction) === 'etims' ? { perSale: true } : {}),
      sentAs: p.name,
      ...(entity.record?.tradingName?.trim() ? { tradingName: entity.record.tradingName.trim() } : {}),
      ...(p.legalName ? { legalName: p.legalName } : entity.record?.legalName?.trim() ? { legalName: entity.record.legalName.trim() } : {}),
      ...(p.vatNumber ? { vatNumber: p.vatNumber } : {}),
      ...(p.address ? { address: p.address } : {}),
      chargesTax,
      missing: heldFor(sender, chargesTax),
      waiting: this.storeInvoices.waitingFor(entityId) + this.feeInvoices.waitingFor(entityId) + (this.selfBilling?.waitingFor(entityId) ?? 0),
    };
  }
}
