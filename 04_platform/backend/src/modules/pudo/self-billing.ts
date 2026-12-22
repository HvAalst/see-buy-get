import { ApiProperty } from '@nestjs/swagger';
import { ACCOUNT_CODES, type AccountCode, type JournalEntry } from '../../foundation/books/books.types';
import { escapeHtml } from '../../foundation/mail/mail.blocks';
import type { FeeInvoiceParty } from './fee-invoice.service';
import { lastDayOf, paperFor, type PaperWord } from './paper-words';
import { PAPER_STYLE, partyHtml } from './store-invoice';

/**
 * 2026-12-22 — SELF-BILLING: THE INVOICE FOR WHAT WE PAY, MADE BY US ON THE PAYEE'S BEHALF (the owner: "go ahead with … self
 * billing. In fact it should be standard wired when a country is switched on"). Common practice for a platform that pays many
 * small suppliers (EU VAT Directive art. 224; the Dutch "factuur uitgereikt door afnemer", the Bulgarian "самофактуриране"):
 * under an agreement in our terms, the company of ours that owes a hub, a courier, a fleet, a shop or a partner for its work
 * makes that party's invoice to us, once a month, and the party accepts it unless it says within 30 days that it is wrong.
 *
 * What it lists is what the books say we owe each party for the month: every piece of work credited to it (a hub's sorting,
 * receiving and passing on; a courier's or a fleet's carriage; a shop's handling; a partner's weekly statement), and every
 * amount taken back. Money paid out is not on it: that is a payment, not a supply. VAT is worked out here, because no
 * earning is booked with one: where the party gave us a VAT number in its own country, the amount we owe it includes the VAT
 * at the company's rate; where it is in another country of ours, the VAT is reverse-charged; where it gave none, none is on it.
 */

export const SELF_BILLED_PAYEES = ['hub', 'courier', 'fleet', 'shop', 'partner'] as const;
export type SelfBilledPayee = (typeof SELF_BILLED_PAYEES)[number];

export const SELF_BILLED_WHATS = ['carriage', 'sorting', 'receiving', 'passing_on', 'handling', 'partner_week', 'taken_back'] as const;
export type SelfBilledWhat = (typeof SELF_BILLED_WHATS)[number];

/** A book entry that credits a party for its work, by kind, and what it was; one that takes an amount back. */
const EARNED: Readonly<Record<string, SelfBilledWhat>> = {
  'driver-payout': 'carriage',
  'sort-labour': 'sorting',
  'receiving-labour': 'receiving',
  'pass-on-labour': 'passing_on',
  'purchased-service': 'handling',
  labour: 'handling',
  'partner-statement': 'partner_week',
  'purchased-service-reversal': 'taken_back',
  'driver-clawback': 'taken_back',
  'labour-clawback': 'taken_back',
};

/** Where a party's earnings are credited: what we owe it, or (a shop of our own country) its balance with us. */
const EARNING_ACCOUNTS: ReadonlySet<AccountCode> = new Set([ACCOUNT_CODES.PAYABLE_PROVIDER, ACCOUNT_CODES.DEPOSIT_AGENT]);

export interface SelfBilledLine {
  at: string;
  what: SelfBilledWhat;
  /** The entry's own reference: a parcel, a bag, a delivery, a load, a week's statement. */
  reference: string;
  /** What we owe for it, VAT included where there is any; an amount taken back is below zero. */
  amount: number;
}

/** What the books read for these lines need: the month's entries of one company and the account a line points at. */
export interface SelfBillingBooks {
  journal(filter?: { entityId?: string }): JournalEntry[];
  accountById(accountId: string): { code: AccountCode; counterparty?: string } | undefined;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;
export const monthOfIso = (iso: string): string => iso.slice(0, 7);

/**
 * Every party one company owes for work done in one month, with its lines, oldest first, per currency: read from the books
 * alone. A line is the part of an entry credited to (or taken back from) the party's own account.
 */
export function selfBilledLinesOf(books: SelfBillingBooks, entityId: string, month: string): Map<string, { payeeId: string; currency: string; lines: SelfBilledLine[] }> {
  const out = new Map<string, { payeeId: string; currency: string; lines: SelfBilledLine[] }>();
  for (const e of books.journal({ entityId })) {
    const what = EARNED[e.kind];
    if (!what || monthOfIso(e.at) !== month) continue;
    // A shop's balance moves for many reasons: only its handling pay and what is taken back from it count here.
    for (const l of e.lines) {
      const account = books.accountById(l.accountId);
      if (!account?.counterparty || !EARNING_ACCOUNTS.has(account.code)) continue;
      if (account.code === ACCOUNT_CODES.DEPOSIT_AGENT && e.kind !== 'labour' && e.kind !== 'labour-clawback') continue;
      // A credit (below zero) is owed to the party; a debit on a take-back entry is taken back from it.
      const amount = -l.amount / 100;
      if (!amount) continue;
      const key = `${account.counterparty}|${e.currency}`;
      const had = out.get(key) ?? { payeeId: account.counterparty, currency: e.currency, lines: [] };
      had.lines.push({ at: e.at, what, reference: e.ref ?? '', amount: round2(amount) });
      out.set(key, had);
    }
  }
  for (const v of out.values()) v.lines.sort((a, b) => a.at.localeCompare(b.at));
  return out;
}

/** How VAT stands on a self-billed invoice. */
export type SelfBilledVat = 'included' | 'reverse' | 'none';

/** included: the party gave us its VAT number in the company's own country; reverse: in another country; none: it gave none. */
export function vatOf(input: { supplierVat?: string; supplierCountry?: string; companyCountry: string; rate: number }): SelfBilledVat {
  if (!input.supplierVat?.trim()) return 'none';
  const theirs = (input.supplierCountry ?? input.companyCountry).toUpperCase();
  if (theirs !== input.companyCountry.toUpperCase()) return 'reverse';
  return input.rate > 0 ? 'included' : 'none';
}

/** The totals: the whole as owed, and where VAT is included, the part before it and the VAT, rounded to the cent once. */
export function selfBilledTotals(lines: SelfBilledLine[], vat: SelfBilledVat, rate: number): { gross: number; net: number; tax: number } {
  const gross = round2(lines.reduce((s, l) => s + l.amount, 0));
  if (vat !== 'included' || rate <= 0) return { gross, net: gross, tax: 0 };
  const net = round2(gross / (1 + rate));
  return { gross, net, tax: round2(gross - net) };
}

export interface SelfBilledInvoice {
  invoiceId: string;
  number: string;
  test: boolean;
  /** The company of ours that owes the party and makes the invoice. */
  entityId: string;
  country: string;
  payeeKind: SelfBilledPayee;
  /** The id the books keep the party under: a hub's id, a person's or a fleet's DID, a partner's company id. */
  payeeId: string;
  month: string;
  issuedAt: string;
  currency: string;
  vat: SelfBilledVat;
  rate: number;
  gross: number;
  net: number;
  tax: number;
  lines: SelfBilledLine[];
  /** The party that did the work: the invoice is its. */
  supplier: FeeInvoiceParty;
  /** The company of ours: the customer, which made the invoice. */
  customer: FeeInvoiceParty;
}

export class SelfBilledRow {
  @ApiProperty() invoiceId: string;
  @ApiProperty() number: string;
  @ApiProperty() test: boolean;
  @ApiProperty({ description: 'The month invoiced, YYYY-MM.' }) month: string;
  @ApiProperty() issuedAt: string;
  @ApiProperty() currency: string;
  @ApiProperty({ description: 'What we owe for the month, VAT included where there is any; below zero is a credit.' }) gross: number;
  @ApiProperty({ enum: ['included', 'reverse', 'none'] }) vat: SelfBilledVat;
}

export const rowOfSelfBilled = (i: SelfBilledInvoice): SelfBilledRow => ({ invoiceId: i.invoiceId, number: i.number, test: i.test, month: i.month, issuedAt: i.issuedAt, currency: i.currency, gross: i.gross, vat: i.vat });

/* ------------------------------------------------------------------ the page -- */

const WHAT_WORD: Record<SelfBilledWhat, PaperWord> = {
  carriage: 'self.what.carriage',
  sorting: 'self.what.sorting',
  receiving: 'self.what.receiving',
  passing_on: 'self.what.passing_on',
  handling: 'self.what.handling',
  partner_week: 'self.what.partner_week',
  taken_back: 'self.what.taken_back',
};

/** The invoice as a page, in the company's language beside English: marked self-billing, every figure from the record. */
export function selfBilledHtml(inv: SelfBilledInvoice): string {
  const e = escapeHtml;
  const paper = paperFor(inv.country);
  const w = paper.w;
  const credit = inv.gross < 0;
  const rows = inv.lines.map((l) => `<tr><td>${e(paper.day(l.at))}</td><td>${e(w(WHAT_WORD[l.what]))}</td><td>${e(l.reference)}</td><td class="n">${e(paper.amount(l.amount, inv.currency))}</td></tr>`).join('');
  const pct = `${Math.round(inv.rate * 10_000) / 100}%`;
  const totals =
    inv.vat === 'included'
      ? `<tr><td>${e(w('fee.amountExclVat'))}</td><td class="n">${e(paper.amount(inv.net, inv.currency))}</td></tr><tr><td>${e(w('fee.vat'))} ${e(pct)}</td><td class="n">${e(paper.amount(inv.tax, inv.currency))}</td></tr>`
      : '';
  const vatNote = inv.vat === 'reverse' ? w('self.reverse') : inv.vat === 'none' ? w('self.noVat') : '';
  return `<!doctype html><html ${paper.htmlAttrs}><head><meta charset="utf-8"><title>${e(inv.number)}</title><style>${PAPER_STYLE}</style></head><body>${
    inv.test ? `<p class="test">${e(w('testInvoice'))}</p>` : ''
  }<h1>${e(credit ? w('creditInvoice') : w('invoice'))} ${e(inv.number)}</h1><p><b>${e(w('self.label'))}</b></p><p>${e(w('invoiceDate'))}: ${e(paper.day(inv.issuedAt))} · ${e(w('period'))}: ${e(paper.period(inv.month))} · ${e(w('taxPoint'))}: ${e(lastDayOf(inv.month))}</p><div class="parties"><div>${e(w('from'))}<br>${partyHtml(inv.supplier, paper)}</div><div>${e(w('to'))}<br>${partyHtml(inv.customer, paper)}</div></div><table><thead><tr><th>${e(w('day'))}</th><th>${e(w('description'))}</th><th>${e(w('self.reference'))}</th><th class="n">${e(w('total'))}</th></tr></thead><tbody>${rows}</tbody></table><table><tbody>${totals}<tr><td><b>${e(w('total'))}</b></td><td class="n"><b>${e(paper.amount(inv.gross, inv.currency))}</b></td></tr></tbody></table>${
    vatNote ? `<p class="note">${e(vatNote)}</p>` : ''
  }<p class="paid">${e(w('self.paid'))}</p><p class="note">${e(w('self.agreement'))}</p></body></html>`;
}
