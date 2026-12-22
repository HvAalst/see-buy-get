import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { escapeHtml } from '../../foundation/mail/mail.blocks';
import type { FeeInvoiceParty } from './fee-invoice.service';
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

const MONTHS_NL = ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'];
const MONTHS_EN = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Dutch first and the English beside it where the seller is Dutch (the fee invoices' way); English elsewhere. */
const sayer = (dutch: boolean) => (nl: string, en: string): string => (dutch ? `${nl} / ${en}` : en);

function period(month: string, dutch: boolean): string {
  const [y, m] = month.split('-').map(Number);
  return dutch ? `${MONTHS_NL[m - 1]} ${y} / ${MONTHS_EN[m - 1]} ${y}` : `${MONTHS_EN[m - 1]} ${y}`;
}

function amount(n: number, currency: string, dutch: boolean): string {
  return `${currency} ${n.toLocaleString(dutch ? 'nl-NL' : 'en-GB', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

const pct = (rate: number): string => `${Math.round(rate * 10_000) / 100}%`;

const WHAT_WORDS: Record<StoreInvoiceWhat, [string, string]> = {
  shipment: ['Verzending', 'Shipment'],
  holding: ['Bewaren', 'Holding'],
  hub_receiving: ['Ontvangst in de hub', 'Hub receiving'],
  top_up_fee: ['Kosten opwaarderen', 'Top-up fee'],
  rebate: ['Teruggegeven', 'Given back'],
};

const TYPE_WORDS: Record<VendorSettlement['type'], [string, string]> = {
  TOP_UP: ['Opwaardering', 'Top-up'],
  TOP_UP_FEE: ['Kosten opwaarderen', 'Top-up fee'],
  BILLING: ['Betaald', 'Paid'],
  REBATE: ['Teruggegeven', 'Given back'],
  CLAIM: ['Schadevergoeding', 'Damage payout'],
};

const STYLE =
  'body{font-family:system-ui,sans-serif;color:#1a1a1a;margin:24px;font-size:14px}h1{font-size:20px;margin:0 0 4px}.test{color:#b00020;font-weight:700}.parties{display:flex;flex-wrap:wrap;gap:32px;margin:16px 0}table{border-collapse:collapse;width:100%;margin:12px 0}td,th{border-bottom:1px solid #ddd;padding:6px 4px;text-align:left;vertical-align:top}.n{text-align:right;white-space:nowrap}.paid{margin-top:12px;font-weight:600}';

function partyHtml(p: FeeInvoiceParty, dutch: boolean): string {
  const e = escapeHtml;
  const w = sayer(dutch);
  return [`<b>${e(p.name)}</b>`, p.legalName ? e(p.legalName) : '', p.address ? e(p.address) : '', p.registrationNumber ? `${w('KvK', 'Registration')}: ${e(p.registrationNumber)}` : '', p.vatNumber ? `${w('Btw-nummer', 'VAT number')}: ${e(p.vatNumber)}` : ''].filter(Boolean).join('<br>');
}

/** The invoice as a page: every figure from the record, nothing worked out on the page. */
export function storeInvoiceHtml(inv: StoreInvoice): string {
  const e = escapeHtml;
  const dutch = inv.country === 'NL';
  const w = sayer(dutch);
  const credit = inv.gross < 0;
  const title = credit ? w('Creditfactuur', 'Credit invoice') : w('Factuur', 'Invoice');
  const rows = inv.lines
    .map((l) => `<tr><td>${e(l.at.slice(0, 10))}</td><td>${e(w(...WHAT_WORDS[l.what]))}</td><td>${e(l.parcelId ?? '')}</td><td class="n">${e(pct(l.rate))}</td><td class="n">${e(amount(l.net, inv.currency, dutch))}</td><td class="n">${e(amount(l.tax, inv.currency, dutch))}</td><td class="n">${e(amount(l.gross, inv.currency, dutch))}</td></tr>`)
    .join('');
  const label = e(inv.taxLabel);
  const rates = inv.rates
    .map((r) => `<tr><td>${e(w('Bedrag excl.', 'Amount excl.'))} ${label} ${e(pct(r.rate))}</td><td class="n">${e(amount(r.net, inv.currency, dutch))}</td></tr><tr><td>${label} ${e(pct(r.rate))}</td><td class="n">${e(amount(r.tax, inv.currency, dutch))}</td></tr>`)
    .join('');
  return `<!doctype html><html lang="${dutch ? 'nl' : 'en'}"><head><meta charset="utf-8"><title>${e(inv.number)}</title><style>${STYLE}</style></head><body>${
    inv.test ? `<p class="test">${e(w('TESTFACTUUR: er is geen echt geld betaald.', 'TEST INVOICE: no real money was paid.'))}</p>` : ''
  }<h1>${e(title)} ${e(inv.number)}</h1><p>${e(w('Factuurdatum', 'Date'))}: ${e(inv.issuedAt.slice(0, 10))} · ${e(w('Periode', 'Period'))}: ${e(period(inv.month, dutch))}</p><div class="parties"><div>${e(w('Van', 'From'))}<br>${partyHtml(inv.seller, dutch)}</div><div>${e(w('Aan', 'To'))}<br>${partyHtml(inv.buyer, dutch)}</div></div><table><thead><tr><th>${e(w('Datum', 'Date'))}</th><th>${e(w('Omschrijving', 'Description'))}</th><th>${e(w('Pakket', 'Parcel'))}</th><th class="n">${label}</th><th class="n">${e(w('Excl.', 'Excl.'))}</th><th class="n">${label}</th><th class="n">${e(w('Totaal', 'Total'))}</th></tr></thead><tbody>${rows}</tbody></table><table><tbody>${rates}<tr><td><b>${e(w('Totaal', 'Total'))}</b></td><td class="n"><b>${e(amount(inv.gross, inv.currency, dutch))}</b></td></tr></tbody></table><p class="paid">${e(
    credit ? w('Teruggezet op je tegoed.', 'Put back on your balance.') : w('Voldaan: betaald uit je tegoed bij ons.', 'Paid: taken from your balance with us.'),
  )}</p></body></html>`;
}

/** The month's statement as a page: the balance it began with, every movement, and the balance it ended with. */
export function statementHtml(st: Statement, holder: FeeInvoiceParty, seller: FeeInvoiceParty | undefined, dutch: boolean, today: string): string {
  const e = escapeHtml;
  const w = sayer(dutch);
  const rows = st.lines
    .map((l) => `<tr><td>${e(l.at.slice(0, 10))}</td><td>${e(w(...TYPE_WORDS[l.type]))}</td><td>${e(l.parcelId ?? '')}</td><td class="n">${e(l.sign === '+' ? amount(l.amount, st.currency, dutch) : '')}</td><td class="n">${e(l.sign === '-' ? amount(l.amount, st.currency, dutch) : '')}</td><td class="n">${e(amount(l.balance, st.currency, dutch))}</td></tr>`)
    .join('');
  const none = st.lines.length ? '' : `<tr><td colspan="6">${e(w('Geen bewegingen in deze maand.', 'Nothing moved this month.'))}</td></tr>`;
  return `<!doctype html><html lang="${dutch ? 'nl' : 'en'}"><head><meta charset="utf-8"><title>${e(w('Overzicht', 'Statement'))} ${e(st.month)}</title><style>${STYLE}</style></head><body><h1>${e(w('Rekeningoverzicht', 'Statement of account'))}</h1><p>${e(w('Periode', 'Period'))}: ${e(period(st.month, dutch))} · ${e(w('Gemaakt op', 'Made on'))}: ${e(today)}</p><div class="parties">${
    seller ? `<div>${e(w('Van', 'From'))}<br>${partyHtml(seller, dutch)}</div>` : ''
  }<div>${e(w('Voor', 'For'))}<br>${partyHtml(holder, dutch)}</div></div><table><thead><tr><th>${e(w('Datum', 'Date'))}</th><th>${e(w('Omschrijving', 'Description'))}</th><th>${e(w('Pakket', 'Parcel'))}</th><th class="n">${e(w('Bij', 'In'))}</th><th class="n">${e(w('Af', 'Out'))}</th><th class="n">${e(w('Saldo', 'Balance'))}</th></tr></thead><tbody><tr><td></td><td><b>${e(w('Beginsaldo', 'Opening balance'))}</b></td><td></td><td></td><td></td><td class="n"><b>${e(amount(st.opening, st.currency, dutch))}</b></td></tr>${rows}${none}<tr><td></td><td><b>${e(w('Eindsaldo', 'Closing balance'))}</b></td><td></td><td class="n">${e(amount(st.moneyIn, st.currency, dutch))}</td><td class="n">${e(amount(st.moneyOut, st.currency, dutch))}</td><td class="n"><b>${e(amount(st.closing, st.currency, dutch))}</b></td></tr></tbody></table><p>${e(
    w('Dit overzicht is geen factuur: de facturen staan per maand in de app.', 'This statement is not an invoice: the invoices are in the app, one a month.'),
  )}</p></body></html>`;
}
