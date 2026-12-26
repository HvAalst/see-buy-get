import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { BooksService } from '../../foundation/books/books.service';
import { ACCOUNT_CODES } from '../../foundation/books/books.types';
import { EntityService } from '../../foundation/entity/entity.service';
import type { Entity } from '../../foundation/entity/entity.types';
import { escapeHtml } from '../../foundation/mail/mail.blocks';
import { FxService } from '../../foundation/money/fx.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { CarrierPermitService } from './carrier-permit.service';
import type { CarrierFeeInvoiceRow, CarrierFeeView, CarrierSale } from './carrier.types';
import type { FeeInvoiceParty } from './fee-invoice.service';
import { counterScope, invoiceNumber } from './invoice-number';
import { heldFor, senderOf } from './invoice-sender';
import { NotificationService } from './notification.service';
import { day, month as monthShown, noticeOf, said, sumOfMoney } from './notice-words/say';
import { refused } from './notice-words/refuse';
import { lastDayOf, paperFor } from './paper-words';
import type { Parcel } from './pudo.types';
import { PAPER_STYLE, partyHtml } from './store-invoice';

const LOOK_EVERY_MS = 60 * 60_000;
const DAY = 86_400_000;
/** Days to pay our invoice in. */
const PAY_DAYS = 14;
const round2 = (n: number): number => Math.round(n * 100) / 100;
const monthOf = (iso: string): string => iso.slice(0, 7);

interface CarrierFeeInvoice {
  invoiceId: string;
  number: string;
  test: boolean;
  /** The company of ours that invoices it, and the carrier it is made out to. */
  sellerEntityId: string;
  country: string;
  entityId: string;
  month: string;
  issuedAt: string;
  payBy: string;
  currency: string;
  amount: number;
  /** What the parcels were sold for, how many, and our share. */
  sold: number;
  parcels: number;
  feePct: number;
  seller: FeeInvoiceParty;
  buyer: FeeInvoiceParty;
  paid?: { at: string; by: string; reference: string; entryId: string };
}

/**
 * 2026-12-26 — OUR FEE TO A CARRIER THAT SELLS TRIPS WHERE WE ONLY MATCH, ONCE A MONTH. The carrier takes the whole price, so there is nothing
 * for us to keep a share of: each trip is counted at the percentage agreed when it was sold, and the company of ours named in
 * the permission invoices a month's fees when the month is over, numbered in a series of its own. A service from one country to a business
 * in another: no tax of ours on it, the customer accounts for its own ("reverse charged"). It waits where no company of ours is named, or
 * the one named lacks its address. Booked as income the day staff say it was paid, with the transfer's reference.
 */
@Injectable()
export class CarrierFeeService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('CarrierFees');
  private readonly sales = new PersistentMap<string, CarrierSale>('carrier-sales');
  private readonly salesOf = this.sales.indexBy('carrier', (s) => s.entityId);
  private readonly invoices = new PersistentMap<string, CarrierFeeInvoice>('carrier-fee-invoices');
  private readonly counters = new PersistentMap<string, number>('carrier-fee-counters');
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly entities: EntityService,
    private readonly permits: CarrierPermitService,
    private readonly books: BooksService,
    @Optional() private readonly fx?: FxService,
    @Optional() private readonly notices?: NotificationService,
  ) {}

  onApplicationBootstrap(): void {
    const look = () => {
      try {
        this.issueDue();
      } catch (err) {
        this.logger.warn(`carrier fees: ${(err as Error).message}`);
      }
    };
    look();
    this.timer = setInterval(look, LOOK_EVERY_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /**
   * A trip sold: our share of it, at the percentage in force now. Counted in the month it reached us: one taken in with no signal and sent
   * after its month was invoiced goes on the next invoice, and is never missed.
   */
  sold(parcel: Parcel, feePct: number, now: number = Date.now()): void {
    const c = parcel.carrier;
    if (!c) return;
    this.sales.set(parcel.parcelId, { parcelId: parcel.parcelId, entityId: c.entityId, at: new Date(now).toISOString(), price: c.price, currency: c.currency, feePct, fee: round2((c.price * feePct) / 100), ...(parcel.test ? { test: true } : {}) });
  }

  /** …undone at its counter: no fee. Not where its month was invoiced already — a trip undone weeks later is a credit staff agree. */
  undone(parcelId: string, now: number = Date.now()): void {
    const sale = this.sales.get(parcelId);
    if (sale && !sale.undoneAt) this.sales.set(parcelId, { ...sale, undoneAt: new Date(now).toISOString() });
  }

  /** Every month that is over, invoiced once per carrier, money and series. What waits is made the day it can be. */
  issueDue(now: number = Date.now()): CarrierFeeInvoiceRow[] {
    const made: CarrierFeeInvoiceRow[] = [];
    for (const p of this.permits.known()) {
      const carrier = this.entities.find(p.entityId);
      const seller = this.invoicerOf(p.entityId);
      if (!carrier || !seller) continue;
      const sender = senderOf(seller);
      if (heldFor(sender, false).length) continue;
      for (const g of this.waitingGroups(p.entityId, now)) {
        const year = Number(g.month.slice(0, 4));
        const country = seller.jurisdiction as string;
        const counterKey = `${seller.entityId}:${counterScope(country, year)}:${g.test ? 'test' : 'real'}`;
        const next = (this.counters.get(counterKey) ?? 0) + 1;
        this.counters.set(counterKey, next);
        const inv: CarrierFeeInvoice = {
          invoiceId: `cf_${randomBytes(9).toString('base64url')}`,
          number: invoiceNumber(country, year, 'carrier', next, g.test),
          test: g.test,
          sellerEntityId: seller.entityId,
          country,
          entityId: p.entityId,
          month: g.month,
          issuedAt: new Date(now).toISOString(),
          payBy: new Date(now + PAY_DAYS * DAY).toISOString().slice(0, 10),
          currency: g.currency,
          amount: g.fee,
          sold: g.sold,
          parcels: g.parcels,
          feePct: g.feePct,
          seller: sender.party,
          buyer: senderOf(carrier).party,
        };
        this.invoices.set(inv.invoiceId, inv);
        made.push(rowOf(inv));
        const sum = sumOfMoney(inv.amount, inv.currency);
        void this.notices
          ?.notify(carrier.did, { kind: 'partner_money', ...noticeOf(said('sells.feeInvoice.title', { number: inv.number, month: monthShown(inv.month, inv.month) }), said('sells.feeInvoice.body', { sum, by: day(inv.payBy, inv.payBy) })), link: '/?go=money', tag: `carrier-fee:${inv.invoiceId}` })
          .catch(() => undefined);
      }
    }
    return made;
  }

  /** The fees of months that are over and not invoiced yet, per month, money and series. */
  private waitingGroups(entityId: string, now: number): Array<{ month: string; currency: string; test: boolean; fee: number; sold: number; parcels: number; feePct: number }> {
    const thisMonth = monthOf(new Date(now).toISOString());
    const done = new Set([...this.invoices.values()].filter((i) => i.entityId === entityId).map((i) => `${i.month}|${i.currency}|${i.test}`));
    const groups = new Map<string, { month: string; currency: string; test: boolean; fee: number; sold: number; parcels: number; feePct: number }>();
    for (const s of this.salesOf.of(entityId)) {
      const month = monthOf(s.at);
      const key = `${month}|${s.currency}|${Boolean(s.test)}`;
      if (s.undoneAt || month >= thisMonth || done.has(key)) continue;
      const g = groups.get(key) ?? { month, currency: s.currency, test: Boolean(s.test), fee: 0, sold: 0, parcels: 0, feePct: s.feePct };
      g.fee = round2(g.fee + s.fee);
      g.sold = round2(g.sold + s.price);
      g.parcels += 1;
      // Changed within the month: the invoice says no one percentage, only the sum.
      if (g.feePct !== s.feePct) g.feePct = -1;
      groups.set(key, g);
    }
    return [...groups.values()].filter((g) => g.fee > 0).sort((a, b) => a.month.localeCompare(b.month));
  }

  private invoicerOf(entityId: string): Entity | undefined {
    const id = this.permits.termsOf(entityId)?.feeEntityId;
    const e = id ? this.entities.find(id) : undefined;
    return e?.jurisdiction ? e : undefined;
  }

  viewFor(entityId: string, now: number = Date.now()): CarrierFeeView {
    const carrier = this.entities.get(entityId);
    const thisMonth = monthOf(new Date(now).toISOString());
    const counting = this.salesOf.of(entityId).filter((s) => !s.undoneAt && monthOf(s.at) === thisMonth);
    const waiting = round2(this.waitingGroups(entityId, now).reduce((s, g) => s + g.fee, 0));
    const seller = this.invoicerOf(entityId);
    const invoices = [...this.invoices.values()].filter((i) => i.entityId === entityId).sort((a, b) => b.issuedAt.localeCompare(a.issuedAt));
    return {
      currency: this.permits.currencyOf(carrier),
      feePct: this.permits.termsOf(entityId)?.feePct ?? 0,
      counting: round2(counting.reduce((s, x) => s + x.fee, 0)),
      parcels: counting.length,
      waiting,
      ...(waiting > 0 ? { waitsFor: seller ? ('company_record' as const) : ('no_company' as const) } : {}),
      unpaid: round2(invoices.filter((i) => !i.paid && !i.test).reduce((s, i) => s + i.amount, 0)),
      invoices: invoices.map(rowOf),
    };
  }

  /** Paid, as our staff say it, with the transfer's reference: income of the company that invoiced it, in its own money. */
  markPaid(entityId: string, invoiceId: string, reference: string, by: string, now: number = Date.now()): CarrierFeeView {
    const inv = this.invoices.get(invoiceId);
    if (!inv || inv.entityId !== entityId) throw refused('NOT_FOUND', said('refuse.feeInvoice.noSuchInvoice'));
    if (inv.paid) throw refused('INVALID_STATE', said('refuse.sells.feePaidAlready', { on: day(inv.paid.at.slice(0, 10), inv.paid.at.slice(0, 10)) }));
    if (inv.test) throw refused('INVALID_STATE', said('refuse.sells.testFee'));
    const currency = this.entities.get(inv.sellerEntityId).currency ?? inv.currency;
    const amount = round2(currency === inv.currency ? inv.amount : (this.fx?.convert(inv.amount, inv.currency, currency) ?? inv.amount));
    const entry = this.books.post({
      entityId: inv.sellerEntityId,
      kind: 'carrier-fee-paid',
      ref: inv.invoiceId,
      currency,
      memo: `Invoice ${inv.number} to ${inv.buyer.name}, paid by bank transfer, reference ${reference.trim()}`,
      lines: [
        { code: ACCOUNT_CODES.CASH_CUSTODY, amount },
        { code: ACCOUNT_CODES.REVENUE, amount: -amount },
      ],
    });
    this.invoices.set(invoiceId, { ...inv, paid: { at: new Date(now).toISOString(), by, reference: reference.trim(), entryId: entry.entryId } });
    return this.viewFor(entityId, now);
  }

  /** The invoice as its printable page: to the carrier it is made out to, and to our staff. */
  html(entityId: string, invoiceId: string): string {
    const inv = this.invoices.get(invoiceId);
    if (!inv || inv.entityId !== entityId) throw refused('NOT_FOUND', said('refuse.feeInvoice.noSuchInvoice'));
    return carrierFeeHtml(inv);
  }
}

function rowOf(i: CarrierFeeInvoice): CarrierFeeInvoiceRow {
  return { invoiceId: i.invoiceId, number: i.number, test: i.test, month: i.month, issuedAt: i.issuedAt, payBy: i.payBy, currency: i.currency, amount: i.amount, parcels: i.parcels, sellerName: i.seller.name, ...(i.paid ? { paidAt: i.paid.at, paidReference: i.paid.reference } : {}) };
}

/** The invoice as a page: the language of our company's country first, the English beside it (paper-words.ts). */
export function carrierFeeHtml(inv: CarrierFeeInvoice): string {
  const e = escapeHtml;
  const paper = paperFor(inv.country);
  const w = paper.w;
  const row = (what: string, value: string, strong = false) => `<tr><td>${strong ? '<b>' : ''}${e(what)}${strong ? '</b>' : ''}</td><td class="n">${strong ? '<b>' : ''}${e(value)}${strong ? '</b>' : ''}</td></tr>`;
  return [
    `<!doctype html><html ${paper.htmlAttrs}><head><meta charset="utf-8"><title>${e(inv.number)}</title><style>${PAPER_STYLE}</style></head><body>`,
    inv.test ? `<p class="test">${e(w('testInvoice'))}</p>` : '',
    `<h1>${e(w('invoice'))} ${e(inv.number)}</h1>`,
    `<p>${e(w('invoiceDate'))}: ${e(paper.day(inv.issuedAt))} · ${e(w('period'))}: ${e(paper.period(inv.month))} · ${e(w('taxPoint'))}: ${e(lastDayOf(inv.month))}</p>`,
    `<div class="parties"><div>${e(w('from'))}<br>${partyHtml(inv.seller, paper)}</div><div>${e(w('to'))}<br>${partyHtml(inv.buyer, paper)}</div></div>`,
    `<p>${e(w('carrierFee.what'))}</p><table><tbody>`,
    row(w('carrierFee.parcels'), String(inv.parcels)),
    row(w('carrierFee.sold'), paper.amount(inv.sold, inv.currency)),
    row(inv.feePct >= 0 ? `${w('fee.fee')} (${inv.feePct}%)` : w('fee.fee'), paper.amount(inv.amount, inv.currency)),
    row(w('total'), paper.amount(inv.amount, inv.currency), true),
    `</tbody></table><p>${e(w('self.reverse'))}</p>`,
    inv.test ? '' : `<p class="paid">${e(w('carrierFee.payBy'))}: ${e(paper.day(inv.payBy))} · ${e(inv.number)}</p>`,
    `</body></html>`,
  ].join('');
}
