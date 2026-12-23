import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { BooksService } from '../../foundation/books/books.service';
import { ACCOUNT_CODES } from '../../foundation/books/books.types';
import { EntityService } from '../../foundation/entity/entity.service';
import { fiscalWayOf } from '../../foundation/fiscal/fiscal-ways';
import { PaymentHubService } from '../../foundation/payment-hub/payment-hub.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { companyParty, type FeeInvoiceParty } from './fee-invoice.service';
import { invoiceDetailsFirst } from './country-checklist';
import { counterScope, invoiceNumber } from './invoice-number';
import { heldFor, senderOf, type InvoiceSender } from './invoice-sender';
import { NotificationService } from './notification.service';
import { ParcelService } from './parcel.service';
import type { Vendor } from './pudo.types';
import { linesByCompany, monthOf, rowOf, statementHtml, statementOf, storeInvoiceHtml, totalsOf, type EntryRead, type StoreInvoice, type StoreInvoiceList } from './store-invoice';
import { VendorService, type VendorSettlement } from './vendor.service';
import { money, month as monthShown, noticeOf, said } from './notice-words/say';
import { refused } from './notice-words/refuse';

/** How often the server looks for a month to invoice. */
const LOOK_EVERY_MS = 60 * 60_000;

/**
 * THE MONTHLY INVOICES OF STORES AND BUSINESSES (store-invoice.ts says what is on them). Made once an hour for every month
 * that has ended, once per store, month and company of ours; numbered in one unbroken series per company and year of their
 * own (`NL-2026-S00001`), apart from the fee invoices' series. Where the company's money in is still test money the invoice
 * is a test one, in a series of its own, so the real series never has a test in it. A Kenyan company's sales are left out:
 * eTIMS invoices each one.
 */
@Injectable()
export class StoreInvoiceService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('StoreInvoices');
  private readonly invoices = new PersistentMap<string, StoreInvoice>('store-invoices');
  /** The last number given, per company, year and series: `${entityId}:${year}:${test ? 'test' : 'real'}`. */
  private readonly counters = new PersistentMap<string, number>('store-invoice-counters');
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  /** Real invoices held back on the last look, per company: what they wait for is on the console (invoice-sender.ts). */
  private held = new Map<string, number>();

  constructor(
    private readonly vendors: VendorService,
    private readonly books: BooksService,
    private readonly entities: EntityService,
    private readonly parcels: ParcelService,
    @Optional() private readonly hub?: PaymentHubService,
    @Optional() private readonly notifications?: NotificationService,
  ) {}

  onApplicationBootstrap(): void {
    void this.issueDue().catch((err) => this.logger.warn(`store invoices: ${(err as Error).message}`));
    this.timer = setInterval(() => void this.issueDue().catch(() => undefined), LOOK_EVERY_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** Every month that has ended, invoiced once: per store and company of ours, the month's sales and money given back. */
  async issueDue(now: number = Date.now()): Promise<StoreInvoice[]> {
    if (this.running) return [];
    this.running = true;
    try {
      return await this.issue(now);
    } finally {
      this.running = false;
    }
  }

  private async issue(now: number): Promise<StoreInvoice[]> {
    const thisMonth = monthOf(new Date(now).toISOString());
    const made = new Set([...this.invoices.values()].map((i) => `${i.vendorId}|${i.month}|${i.entityId}`));
    const byVendor = new Map<string, Map<string, VendorSettlement[]>>();
    for (const row of this.vendors.everySettlement()) {
      if (!row.entryId || (row.type !== 'BILLING' && row.type !== 'TOP_UP_FEE' && row.type !== 'REBATE')) continue;
      const month = monthOf(row.at);
      if (month >= thisMonth) continue;
      const months = byVendor.get(row.vendorId) ?? new Map<string, VendorSettlement[]>();
      months.set(month, [...(months.get(month) ?? []), row]);
      byVendor.set(row.vendorId, months);
    }
    const out: StoreInvoice[] = [];
    const held = new Map<string, number>();
    for (const [vendorId, months] of [...byVendor.entries()].sort(([a], [b]) => a.localeCompare(b))) {
      if (!this.vendors.has(vendorId)) continue;
      const vendor = this.vendors.get(vendorId);
      for (const [month, rows] of [...months.entries()].sort(([a], [b]) => a.localeCompare(b))) {
        const groups = linesByCompany(rows, month, (id) => this.read(id), (row, entityId) => this.ratesKnown(row, entityId));
        for (const [entityId, { currency, lines }] of [...groups.entries()].sort(([a], [b]) => a.localeCompare(b))) {
          if (made.has(`${vendorId}|${month}|${entityId}`) || !lines.length) continue;
          const company = this.entities.find(entityId);
          // Kenya: KRA eTIMS gives every sale its own invoice already.
          if (!company || fiscalWayOf(company.jurisdiction) === 'etims') continue;
          // A REAL INVOICE WAITS until it can be a valid one: our VAT number where it carries tax, and our registered address.
          const test = !this.liveMoneyIn(company.entityId);
          const sender = senderOf(company);
          if (!test && heldFor(sender, lines.some((l) => l.tax !== 0)).length) {
            held.set(entityId, (held.get(entityId) ?? 0) + 1);
            continue;
          }
          const inv = this.make(vendor, company, month, currency, lines, now, test, sender);
          made.add(`${vendorId}|${month}|${entityId}`);
          out.push(inv);
          await this.tell(vendor, inv);
        }
      }
    }
    this.held = held;
    return out;
  }

  /** Real invoices of a company held back on the last look: its VAT number or address is not recorded yet. */
  waitingFor(entityId: string): number {
    return this.held.get(entityId) ?? 0;
  }

  private make(vendor: Vendor, company: NonNullable<ReturnType<EntityService['find']>>, month: string, currency: string, lines: StoreInvoice['lines'], now: number, test: boolean, sender: InvoiceSender): StoreInvoice {
    const country = (company.jurisdiction ?? vendor.country).toUpperCase();
    const year = month.slice(0, 4);
    const counterKey = `${company.entityId}:${counterScope(country, Number(year))}:${test ? 'test' : 'real'}`;
    const next = (this.counters.get(counterKey) ?? 0) + 1;
    this.counters.set(counterKey, next);
    const inv: StoreInvoice = {
      invoiceId: `si_${randomBytes(9).toString('base64url')}`,
      number: invoiceNumber(country, Number(year), 'store', next, test),
      test,
      entityId: company.entityId,
      country,
      vendorId: vendor.vendorId,
      month,
      issuedAt: new Date(now).toISOString(),
      currency,
      taxLabel: EntityService.resolveTax(company).label,
      ...totalsOf(lines),
      lines,
      seller: sender.party,
      buyer: this.buyerOf(vendor),
    };
    this.invoices.set(inv.invoiceId, inv);
    return inv;
  }

  /**
   * 2026-12-23 — WHETHER ITS ADDRESS COMES FIRST: the invoice for what it pays must carry the buyer's address, so where its country asks
   * details first (country-checklist.ts invoiceDetailsFirst) no money is paid in before one is given. Not where the tax authority takes
   * each sale itself, nor where no company of ours sells to it.
   */
  addressNeeded(vendorId: string): boolean {
    const vendor = this.vendors.get(vendorId);
    const sister = this.entities.find(this.vendors.entityIdOrNone(vendor));
    const country = sister?.jurisdiction;
    return Boolean(country && fiscalWayOf(country) !== 'etims' && invoiceDetailsFirst(country) && !this.buyerOf(vendor).address?.trim());
  }

  /** Before a payment in is asked for: refused while the address is missing; its app asks it in the same sheet. */
  assertAddress(vendorId: string): void {
    if (this.addressNeeded(vendorId)) throw refused('INVOICE_DETAILS_NEEDED', said('refuse.storeInvoice.addressFirst'), { field: 'address' });
  }

  /** A store's or a business's invoices, newest month first; `perSale` where its country's tax authority invoices each sale. */
  listFor(vendorId: string): StoreInvoiceList {
    const vendor = this.vendors.get(vendorId);
    const items = [...this.invoices.values()]
      .filter((i) => i.vendorId === vendorId)
      .sort((a, b) => b.month.localeCompare(a.month) || Number(a.test) - Number(b.test) || a.number.localeCompare(b.number))
      .map(rowOf);
    const sister = this.entities.find(this.vendors.entityIdOrNone(vendor));
    return { items, ...(sister && fiscalWayOf(sister.jurisdiction) === 'etims' ? { perSale: true } : {}) };
  }

  /** The invoice as its printable page: only to the store or business it is made out to. */
  html(invoiceId: string, vendorId: string): string {
    const inv = this.invoices.get(invoiceId);
    if (!inv || inv.vendorId !== vendorId) throw refused('NOT_FOUND', said('refuse.feeInvoice.noSuchInvoice'));
    return storeInvoiceHtml(inv);
  }

  /** A month's statement of account as a page; this month's so far where none is asked. */
  statement(vendorId: string, month: string | undefined, now: number = Date.now()): string {
    const vendor = this.vendors.get(vendorId);
    const thisMonth = monthOf(new Date(now).toISOString());
    const asked = (month ?? '').trim() || thisMonth;
    const ok = /^\d{4}-(0[1-9]|1[0-2])$/.test(asked) && asked <= thisMonth;
    if (!ok) throw refused('VALIDATION_FAILED', said('refuse.storeInvoice.month'), { field: 'month' });
    const sister = this.entities.find(this.vendors.entityIdOrNone(vendor));
    const currency = this.vendors.currencyOf(vendor) ?? '';
    const st = statementOf([...this.vendors.settlementsFor(vendorId)].reverse(), asked, currency);
    return statementHtml(st, this.buyerOf(vendor), sister ? senderOf(sister).party : undefined, sister?.jurisdiction ?? vendor.country, new Date(now).toISOString().slice(0, 10));
  }

  /* ------------------------------------------------------------------ reading -- */

  /** The books entry a row projects: whose sale, its money, its kind, and the tax it holds (minor units). */
  private read(entryId: string): EntryRead | undefined {
    const entry = this.books.entry(entryId);
    if (!entry) return undefined;
    let taxMinor = 0;
    for (const line of entry.lines) if (this.books.accountById(line.accountId)?.code === ACCOUNT_CODES.PAYABLE_TAX) taxMinor += line.amount;
    return { entityId: entry.entityId, currency: entry.currency, kind: entry.kind, taxMinor };
  }

  /** The rates a line's tax may have been charged at: its parcel's own, then the company's. */
  private ratesKnown(row: VendorSettlement, entityId: string): Array<number | undefined> {
    let parcelRate: number | undefined;
    if (row.parcelId) {
      try {
        parcelRate = this.parcels.get(row.parcelId).taxPct;
      } catch {
        parcelRate = undefined;
      }
    }
    const company = this.entities.find(entityId);
    return [parcelRate, company ? EntityService.resolveTax(company).ratePct : undefined];
  }

  /** Whether the company takes real money in now (a live key on its own provider); otherwise its invoices are test ones. */
  private liveMoneyIn(entityId: string): boolean {
    try {
      return this.hub?.account(entityId, 'in').live ?? false;
    } catch {
      return false;
    }
  }

  /** Who the invoice is made out to: a business by its company record, a store by the name and address it gave. */
  private buyerOf(vendor: Vendor): FeeInvoiceParty {
    const company = vendor.business ? this.entities.find(vendor.business.entityId) : undefined;
    if (company) {
      // 2026-12-23 — what the business says about itself under its own details (its registration, tax number and address), where a company
      // record of ours does not say it: its invoices went out without any of them. A tax number is a VAT number where it is written as one.
      const own = company.business;
      const tax = own?.taxNo?.toUpperCase().replace(/[\s.-]/g, '');
      return {
        ...(own?.registrationNo ? { registrationNumber: own.registrationNo } : {}),
        ...(tax && /^[A-Z]{2}[A-Z0-9]{6,18}$/.test(tax) ? { vatNumber: tax } : {}),
        ...(own?.address?.trim() ? { address: own.address.trim() } : {}),
        ...companyParty(company, vendor.name),
      };
    }
    return { name: vendor.name, ...(vendor.address ? { address: vendor.address } : {}) };
  }

  private async tell(vendor: Vendor, inv: StoreInvoice): Promise<void> {
    if (!this.notifications) return;
    const to = vendor.business?.did ?? vendor.did;
    if (!to) return;
    try {
      await this.notifications.notify(to, {
        kind: 'store_invoice',
        ...noticeOf(
          said('storeInvoice.told.title', { kind: said(inv.test ? 'feeInvoice.kind.test' : 'feeInvoice.kind.invoice'), number: inv.number, month: monthShown(monthWords(inv.month), inv.month) }),
          said(vendor.business ? 'storeInvoice.told.bodyBusiness' : 'storeInvoice.told.bodyStore', { sum: money(`${inv.currency} ${inv.gross.toFixed(2)}`, inv.gross, inv.currency), n: inv.lines.length }),
        ),
        tag: `store-invoice:${inv.invoiceId}`,
        data: { invoiceId: inv.invoiceId },
      });
    } catch (err) {
      this.logger.warn(`store invoice ${inv.number} could not be told: ${(err as Error).message}`);
    }
  }
}

function monthWords(month: string): string {
  const [y, m] = month.split('-').map(Number);
  return `${new Date(Date.UTC(y, m - 1, 1)).toLocaleString('en', { month: 'long', timeZone: 'UTC' })} ${y}`;
}
