import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { escapeHtml } from '../../foundation/mail/mail.blocks';
import type { FeeInvoiceParty } from './fee-invoice.service';
import { lastDayOf, paperFor, type Paper, type PaperWord } from './paper-words';
import type { VendorSettlement } from './vendor.service';

/**
 * 2026-12-22 — A STORE'S AND A BUSINESS'S MONTHLY INVOICE (the money audit, slice 4: "those apps still have no statement to
 * download"). Common practice for a carrier that bills a prepaid balance (a collective invoice, "verzamelfactuur"): once a
 * month, per company of ours that sold to it, one invoice listing every sale of that month: each parcel's carriage, a
 * holding or a hub's receiving, our fee on a top-up, and money given back as a credit line. Each line carries the tax the
 * books hold for it: the invoice restates the books and never works a tax out again.
 *
 * Kenya is left out: KRA eTIMS already gives every sale there its own tax invoice (fiscal-invoice.service.ts), and a second
 * invoice for the same sale would double it. A damage payout (CLAIM) is no sale and the top-up itself is the store's own
 * money: neither is invoiced. Both are on the statement, which lists every movement of the month with its running balance.
 *
 * Months are calendar months in UTC, as the fee invoices' are (fee-invoice.service.ts).
 */

export const STORE_INVOICE_WHATS = ['shipment', 'holding', 'hub_receiving', 'top_up_fee', 'rebate'] as const;
export type StoreInvoiceWhat = (typeof STORE_INVOICE_WHATS)[number];

export interface StoreInvoiceLine {
  at: string;
  what: StoreInvoiceWhat;
  parcelId?: string;
  /** What the store paid, tax included; a credit line (money given back) is negative. */
  gross: number;
  tax: number;
  net: number;
  /** The tax rate as a fraction (0.21), the one the books' tax was charged at. */
  rate: number;
}

export interface StoreInvoiceRate {
  rate: number;
  net: number;
  tax: number;
}

export interface StoreInvoice {
  invoiceId: string;
  number: string;
  /** The seller's money in was test money when it was made: a series of its own, so the real one has no test in it. */
  test: boolean;
  entityId: string;
  country: string;
  vendorId: string;
  /** The calendar month invoiced, YYYY-MM (UTC). */
  month: string;
  issuedAt: string;
  currency: string;
  /** The tax's own name in the seller's country (BTW, VAT). */
  taxLabel: string;
  gross: number;
  net: number;
  tax: number;
  rates: StoreInvoiceRate[];
  lines: StoreInvoiceLine[];
  seller: FeeInvoiceParty;
  buyer: FeeInvoiceParty;
}

export class StoreInvoiceRow {
  @ApiProperty() invoiceId: string;
  @ApiProperty() number: string;
  @ApiProperty() test: boolean;
  @ApiProperty({ description: 'The month invoiced, YYYY-MM.' }) month: string;
  @ApiProperty() issuedAt: string;
  @ApiProperty() currency: string;
  @ApiProperty({ description: 'Tax included; below zero where more was given back than sold.' }) gross: number;
  @ApiProperty() tax: number;
  @ApiProperty({ description: 'How many lines: parcels, fees and money given back.' }) lines: number;
  @ApiProperty({ description: 'The company of ours it is from.' }) seller: string;
}

export class StoreInvoiceList {
  @ApiProperty({ type: [StoreInvoiceRow] }) items: StoreInvoiceRow[];
  @ApiPropertyOptional({ description: 'Where invoices are made by the tax authority instead, sale by sale (Kenya: KRA eTIMS).' }) perSale?: boolean;
}

/** What the books say about one row's entry: whose sale it was, in what money, what kind of sale, and its tax (minor units). */
export interface EntryRead {
  entityId: string;
  currency: string;
  kind: string;
  taxMinor: number;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;
export const monthOf = (iso: string): string => iso.slice(0, 7);

/** What the line is, from the row and the books entry it projects; undefined where the row is not a sale or money given back. */
export function whatOf(row: Pick<VendorSettlement, 'type'>, kind: string): StoreInvoiceWhat | undefined {
  if (row.type === 'TOP_UP_FEE') return 'top_up_fee';
  if (row.type === 'REBATE') return 'rebate';
  if (row.type !== 'BILLING') return undefined;
  if (kind === 'holding') return 'holding';
  if (kind === 'hub-receiving') return 'hub_receiving';
  return 'shipment';
}

/**
 * The rate a line's tax was charged at. The parcel's own rate or the company's, where it gives back the tax the books hold
 * to the cent; else the rate the figures themselves say, to a hundredth of a percent. Never a rate that would not give back
 * the tax on the line.
 */
export function rateOf(net: number, tax: number, known: Array<number | undefined>): number {
  if (!tax || !net) return 0;
  for (const r of known) if (typeof r === 'number' && r > 0 && Math.abs(round2(Math.abs(net) * r) - Math.abs(tax)) <= 0.011) return r;
  return Math.round((Math.abs(tax) / Math.abs(net)) * 10_000) / 10_000;
}

/**
 * One month's invoice lines for one store, per company of ours that sold to it. Rows without a books entry (written before
 * the books existed) and rows whose entry cannot be read are left out: an invoice states only what the books hold.
 */
export function linesByCompany(
  rows: VendorSettlement[],
  month: string,
  read: (entryId: string) => EntryRead | undefined,
  knownRates: (row: VendorSettlement, entityId: string) => Array<number | undefined>,
): Map<string, { currency: string; lines: StoreInvoiceLine[] }> {
  const out = new Map<string, { currency: string; lines: StoreInvoiceLine[] }>();
  for (const row of rows) {
    if (!row.entryId || monthOf(row.at) !== month) continue;
    const entry = read(row.entryId);
    if (!entry) continue;
    const what = whatOf(row, entry.kind);
    if (!what) continue;
    const credit = row.sign === '+';
    const gross = round2(credit ? -row.amount : row.amount);
    const taxAbs = Math.abs(entry.taxMinor) / 100;
    const tax = round2(credit ? -taxAbs : taxAbs);
    const net = round2(gross - tax);
    const line: StoreInvoiceLine = { at: row.at, what, ...(row.parcelId ? { parcelId: row.parcelId } : {}), gross, tax, net, rate: rateOf(net, tax, knownRates(row, entry.entityId)) };
    const had = out.get(entry.entityId) ?? { currency: entry.currency, lines: [] };
    had.lines.push(line);
    out.set(entry.entityId, had);
  }
  for (const v of out.values()) v.lines.sort((a, b) => a.at.localeCompare(b.at));
  return out;
}

/** The invoice's figures: the sums of its lines, and per rate the amount before tax and the tax (what an invoice must state). */
export function totalsOf(lines: StoreInvoiceLine[]): { gross: number; net: number; tax: number; rates: StoreInvoiceRate[] } {
  const gross = round2(lines.reduce((s, l) => s + l.gross, 0));
  const tax = round2(lines.reduce((s, l) => s + l.tax, 0));
  const byRate = new Map<number, StoreInvoiceRate>();
  for (const l of lines) {
    const had = byRate.get(l.rate) ?? { rate: l.rate, net: 0, tax: 0 };
    had.net = round2(had.net + l.net);
    had.tax = round2(had.tax + l.tax);
    byRate.set(l.rate, had);
  }
  return { gross, net: round2(gross - tax), tax, rates: [...byRate.values()].sort((a, b) => b.rate - a.rate) };
}

export function rowOf(inv: StoreInvoice): StoreInvoiceRow {
  return { invoiceId: inv.invoiceId, number: inv.number, test: inv.test, month: inv.month, issuedAt: inv.issuedAt, currency: inv.currency, gross: inv.gross, tax: inv.tax, lines: inv.lines.length, seller: inv.seller.name };
}

/* ------------------------------------------------------------------ the statement -- */

export interface StatementLine {
  at: string;
  type: VendorSettlement['type'];
  sign: '+' | '-';
  amount: number;
  parcelId?: string;
  /** The balance after this line. */
  balance: number;
}

export interface Statement {
  month: string;
  currency: string;
  opening: number;
  moneyIn: number;
  moneyOut: number;
  closing: number;
  lines: StatementLine[];
}

/**
 * A MONTH'S STATEMENT OF ACCOUNT: the balance it began with, every movement in it oldest first with the balance after it,
 * and the balance it ended with. Every row counts here, the top-ups and damage payouts too: it is the balance's story, not
 * a list of sales.
 */
export function statementOf(rows: VendorSettlement[], month: string, currency: string): Statement {
  const ordered = [...rows].sort((a, b) => a.at.localeCompare(b.at));
  let balance = 0;
  let moneyIn = 0;
  let moneyOut = 0;
  const lines: StatementLine[] = [];
  let opening = 0;
  for (const r of ordered) {
    const m = monthOf(r.at);
    if (m > month) break;
    const signed = r.sign === '+' ? r.amount : -r.amount;
    balance = round2(balance + signed);
    if (m < month) {
      opening = balance;
      continue;
    }
    if (r.sign === '+') moneyIn = round2(moneyIn + r.amount);
    else moneyOut = round2(moneyOut + r.amount);
    lines.push({ at: r.at, type: r.type, sign: r.sign, amount: r.amount, ...(r.parcelId ? { parcelId: r.parcelId } : {}), balance });
  }
  return { month, currency, opening, moneyIn, moneyOut, closing: round2(opening + moneyIn - moneyOut), lines };
}

/* ------------------------------------------------------------------ the pages -- */

/*
 * 2026-12-22 — In the language of the seller's country with the English beside it, for every country (paper-words.ts; the
 * owner: "standard wired when a country is switched on, local and english language"). A country whose language the apps do
 * not speak gets English alone.
 */

const pct = (rate: number): string => `${Math.round(rate * 10_000) / 100}%`;

const WHAT_WORD: Record<StoreInvoiceWhat, PaperWord> = {
  shipment: 'what.shipment',
  holding: 'what.holding',
  hub_receiving: 'what.hub_receiving',
  top_up_fee: 'what.top_up_fee',
  rebate: 'what.rebate',
};

const TYPE_WORD: Record<VendorSettlement['type'], PaperWord> = {
  TOP_UP: 'type.TOP_UP',
  TOP_UP_FEE: 'what.top_up_fee',
  BILLING: 'type.BILLING',
  REBATE: 'what.rebate',
  CLAIM: 'type.CLAIM',
};

export const PAPER_STYLE =
  'body{font-family:system-ui,sans-serif;color:#1a1a1a;margin:24px;font-size:14px}h1{font-size:20px;margin:0 0 4px}.test{color:#b00020;font-weight:700}.parties{display:flex;flex-wrap:wrap;gap:32px;margin:16px 0}table{border-collapse:collapse;width:100%;margin:12px 0}td,th{border-bottom:1px solid #ddd;padding:6px 4px;text-align:start;vertical-align:top}.n{text-align:end;white-space:nowrap}.paid{margin-top:12px;font-weight:600}.note{margin-top:8px}';

/** A party as a paper names it: the name, the legal name under it, the address, its registration and its VAT number. */
export function partyHtml(p: FeeInvoiceParty, paper: Paper): string {
  const e = escapeHtml;
  return [`<b>${e(p.name)}</b>`, p.legalName ? e(p.legalName) : '', p.address ? e(p.address) : '', p.registrationNumber ? `${e(paper.w('registration'))}: ${e(p.registrationNumber)}` : '', p.vatNumber ? `${e(paper.w('vatNumber'))}: ${e(p.vatNumber)}` : ''].filter(Boolean).join('<br>');
}

/** The invoice as a page: every figure from the record, nothing worked out on the page. */
export function storeInvoiceHtml(inv: StoreInvoice): string {
  const e = escapeHtml;
  const paper = paperFor(inv.country);
  const w = paper.w;
  const credit = inv.gross < 0;
  const title = credit ? w('creditInvoice') : w('invoice');
  const rows = inv.lines
    .map((l) => `<tr><td>${e(paper.day(l.at))}</td><td>${e(w(WHAT_WORD[l.what]))}</td><td>${e(l.parcelId ?? '')}</td><td class="n">${e(pct(l.rate))}</td><td class="n">${e(paper.amount(l.net, inv.currency))}</td><td class="n">${e(paper.amount(l.tax, inv.currency))}</td><td class="n">${e(paper.amount(l.gross, inv.currency))}</td></tr>`)
    .join('');
  const label = e(inv.taxLabel);
  const rates = inv.rates
    .map((r) => `<tr><td>${e(w('amountBefore'))} ${label} ${e(pct(r.rate))}</td><td class="n">${e(paper.amount(r.net, inv.currency))}</td></tr><tr><td>${label} ${e(pct(r.rate))}</td><td class="n">${e(paper.amount(r.tax, inv.currency))}</td></tr>`)
    .join('');
  return `<!doctype html><html ${paper.htmlAttrs}><head><meta charset="utf-8"><title>${e(inv.number)}</title><style>${PAPER_STYLE}</style></head><body>${
    inv.test ? `<p class="test">${e(w('testInvoice'))}</p>` : ''
  }<h1>${e(title)} ${e(inv.number)}</h1><p>${e(w('invoiceDate'))}: ${e(paper.day(inv.issuedAt))} · ${e(w('period'))}: ${e(paper.period(inv.month))} · ${e(w('taxPoint'))}: ${e(lastDayOf(inv.month))}</p><div class="parties"><div>${e(w('from'))}<br>${partyHtml(inv.seller, paper)}</div><div>${e(w('to'))}<br>${partyHtml(inv.buyer, paper)}</div></div><table><thead><tr><th>${e(w('day'))}</th><th>${e(w('description'))}</th><th>${e(w('parcel'))}</th><th class="n">${label}</th><th class="n">${e(w('beforeTax'))}</th><th class="n">${label}</th><th class="n">${e(w('total'))}</th></tr></thead><tbody>${rows}</tbody></table><table><tbody>${rates}<tr><td><b>${e(w('total'))}</b></td><td class="n"><b>${e(paper.amount(inv.gross, inv.currency))}</b></td></tr></tbody></table><p class="paid">${e(
    credit ? w('putBack') : w('paidFromBalance'),
  )}</p></body></html>`;
}

/** The month's statement as a page: the balance it began with, every movement, and the balance it ended with. */
export function statementHtml(st: Statement, holder: FeeInvoiceParty, seller: FeeInvoiceParty | undefined, country: string, today: string): string {
  const e = escapeHtml;
  const paper = paperFor(country);
  const w = paper.w;
  const rows = st.lines
    .map((l) => `<tr><td>${e(paper.day(l.at))}</td><td>${e(w(TYPE_WORD[l.type]))}</td><td>${e(l.parcelId ?? '')}</td><td class="n">${e(l.sign === '+' ? paper.amount(l.amount, st.currency) : '')}</td><td class="n">${e(l.sign === '-' ? paper.amount(l.amount, st.currency) : '')}</td><td class="n">${e(paper.amount(l.balance, st.currency))}</td></tr>`)
    .join('');
  const none = st.lines.length ? '' : `<tr><td colspan="6">${e(w('nothingMoved'))}</td></tr>`;
  return `<!doctype html><html ${paper.htmlAttrs}><head><meta charset="utf-8"><title>${e(w('statement'))} ${e(st.month)}</title><style>${PAPER_STYLE}</style></head><body><h1>${e(w('statementOfAccount'))}</h1><p>${e(w('period'))}: ${e(paper.period(st.month))} · ${e(w('madeOn'))}: ${e(today)}</p><div class="parties">${
    seller ? `<div>${e(w('from'))}<br>${partyHtml(seller, paper)}</div>` : ''
  }<div>${e(w('forHolder'))}<br>${partyHtml(holder, paper)}</div></div><table><thead><tr><th>${e(w('day'))}</th><th>${e(w('description'))}</th><th>${e(w('parcel'))}</th><th class="n">${e(w('moneyIn'))}</th><th class="n">${e(w('moneyOut'))}</th><th class="n">${e(w('balance'))}</th></tr></thead><tbody><tr><td></td><td><b>${e(w('opening'))}</b></td><td></td><td></td><td></td><td class="n"><b>${e(paper.amount(st.opening, st.currency))}</b></td></tr>${rows}${none}<tr><td></td><td><b>${e(w('closing'))}</b></td><td></td><td class="n">${e(paper.amount(st.moneyIn, st.currency))}</td><td class="n">${e(paper.amount(st.moneyOut, st.currency))}</td><td class="n"><b>${e(paper.amount(st.closing, st.currency))}</b></td></tr></tbody></table><p>${e(
    w('notAnInvoice'),
  )}</p></body></html>`;
}
