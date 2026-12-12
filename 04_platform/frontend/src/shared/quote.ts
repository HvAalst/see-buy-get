import { readerLocale, type MessageKey, type Translate } from './i18n';

/**
 * A QUOTATION as the screens read it — the figure one party asked another to pay, the proforma, and open or paid.
 *
 * The user, 2026-10-04: "we don't manage the clearing agent's fee, but we do handle quotations for anyone. Like proforma
 * invoices are common so we have a field for it, but the user needs to confirm open/paid. That keeps all vital
 * information in one place." So nothing here is money we hold: "paid" is a party saying so, by name.
 */
export interface QuoteParty {
  name: string;
  entityId?: string;
  did?: string;
}

export interface QuoteEvent {
  at: string;
  /** 2026-12-08 — absent for a party where SeeBuyGet staff acted for one (`byStaff`); staff read the name. */
  by?: string;
  byStaff?: boolean;
  what: 'quoted' | 'requoted' | 'proforma' | 'receipt' | 'agreed' | 'paid' | 'open';
  note?: string;
}

/**
 * 2026-12-11 — WHAT ONE LINE OF A QUOTATION IS FOR (the clearing-agent plan, part 5): the agent's own fee, or a cost it pays
 * out for the trader. A levy is named by the agent in its label ("IDF", "railway levy"): no country's own names here.
 */
export const QUOTE_LINE_KINDS = ['agent_fee', 'duty_tax', 'levy', 'port_storage', 'permit', 'other'] as const;
export type QuoteLineKind = (typeof QUOTE_LINE_KINDS)[number];

/** The official receipt for one line: its number, its file, or both. */
export interface QuoteReceiptView {
  reference?: string;
  /** 2026-12-11 (R2) — the amount printed on the receipt, where whoever gave it said so. */
  amount?: number;
  fileName?: string;
  contentType?: string;
  size?: number;
  fingerprint?: string;
  addedBy?: string;
  addedByStaff?: boolean;
  addedAt: string;
}

export interface QuoteLineView {
  lineId: string;
  kind: QuoteLineKind;
  label?: string;
  amount: number;
  receipt?: QuoteReceiptView;
}

export interface QuoteView {
  quoteId: string;
  subject: { kind: 'import' | 'freight' | 'booking' | 'export' | 'clearing'; id: string; code?: string };
  issuer: QuoteParty;
  payer: QuoteParty;
  amount: number;
  /** 2026-12-11 — itemised (part 5): the agent's own fee apart from what it pays out; the figure is their sum. */
  lines?: QuoteLineView[];
  currency: string;
  note?: string;
  reference?: string;
  proforma?: { fileName: string; contentType: string; size: number; fingerprint: string; addedBy?: string; addedByStaff?: boolean; addedAt: string };
  agreedAt?: string;
  agreedBy?: string;
  agreedByStaff?: boolean;
  status: 'open' | 'paid';
  paidAt?: string;
  /** 2026-12-08 — absent for a party where SeeBuyGet staff confirmed it paid (`paidByStaff`). */
  paidBy?: string;
  paidByStaff?: boolean;
  paidReference?: string;
  history: QuoteEvent[];
  createdAt: string;
  createdBy?: string;
  createdByStaff?: boolean;
}

/** "18,000 ETB" — the figure as it was quoted, never converted. */
export function quoteFigure(q: Pick<QuoteView, 'amount' | 'currency'>): string {
  return `${q.amount.toLocaleString(readerLocale(), { maximumFractionDigits: 2 })} ${q.currency}`;
}

/** How a quotation reads in a list: settled once a party said so, otherwise still somebody's to pay. */
export function quoteTone(q: Pick<QuoteView, 'status'> | null | undefined): 'ok' | 'warn' | 'quiet' {
  if (!q) return 'quiet';
  return q.status === 'paid' ? 'ok' : 'warn';
}

/**
 * 2026-12-08 — WHO DID IT on a quotation or an import, in the reader's language (the staff-names sweep, family D): the name
 * where the reader is given one (staff, or a party reading its own or the other party's people); "SeeBuyGet staff" where staff
 * stood in for a party and no name came; otherwise nothing.
 */
export function quoteWho(name: string | undefined, byStaff: boolean | undefined, t: Translate): string {
  return name ? name : byStaff ? t('common.seeBuyGetStaff') : '';
}

/** A cost paid out for the trader, as against the agent's own fee: the lines that can show "No receipt". */
export function isDisbursement(kind: QuoteLineKind): boolean {
  return kind !== 'agent_fee';
}

/** The agent's own fee and what it pays out, each summed: the split the quotation exists to show. */
export function lineSplit(lines: readonly Pick<QuoteLineView, 'kind' | 'amount'>[]): { fee: number; out: number } {
  const sum = (ls: readonly Pick<QuoteLineView, 'amount'>[]) => Math.round(ls.reduce((s, l) => s + l.amount * 100, 0)) / 100;
  return { fee: sum(lines.filter((l) => !isDisbursement(l.kind))), out: sum(lines.filter((l) => isDisbursement(l.kind))) };
}

/** One line of the fee form as typed. `lineId` keeps a line already on the quotation — and its receipt. */
export interface FeeLineDraft {
  lineId?: string;
  kind: QuoteLineKind;
  label: string;
  amount: string;
  /** It carries its receipt: it stays on the quotation, so the form offers no "Remove" for it. */
  receipted?: boolean;
}

/**
 * The form's lines to start from: the quotation's own where it is itemised, its whole figure as the agent's fee where it is
 * not, and one empty fee line where there is none yet.
 */
export function draftLinesOf(q: Pick<QuoteView, 'amount' | 'lines'> | null | undefined): FeeLineDraft[] {
  if (q?.lines?.length) return q.lines.map((l) => ({ lineId: l.lineId, kind: l.kind, label: l.label ?? '', amount: String(l.amount), ...(l.receipt ? { receipted: true } : {}) }));
  return [{ kind: 'agent_fee', label: '', amount: q ? String(q.amount) : '' }];
}

/**
 * 2026-12-11 (R4) — A QUOTATION GIVEN AS ONE FIGURE, opened in the line form: it opens as the agent's own fee, which is wrong
 * where the figure held duty or other costs paid out. Said beside the form, so the agent splits it before sending.
 */
export function wasOneFigure(q: Pick<QuoteView, 'lines'> | null | undefined): boolean {
  return Boolean(q) && !q!.lines?.length;
}

/** 2026-12-11 (R2) — the receipt's own amount, where it was given and differs from the line's. Nothing where the two agree. */
export function receiptDiffers(l: Pick<QuoteLineView, 'amount' | 'receipt'>): number | null {
  const printed = l.receipt?.amount;
  return printed != null && Math.round(printed * 100) !== Math.round(l.amount * 100) ? printed : null;
}

/**
 * 2026-12-11 (R3) — "NO RECEIPT" ONLY ONCE THE QUOTATION IS PAID. Before the paying there is nothing to have a receipt for, and
 * the words read as a reproach. Still never a refusal (D5).
 */
export function saysNoReceipt(q: Pick<QuoteView, 'status'>, l: Pick<QuoteLineView, 'kind' | 'receipt'>): boolean {
  return q.status === 'paid' && isDisbursement(l.kind) && !l.receipt;
}

/** Why the lines cannot be sent yet, or null: every line a real amount, and "another cost" named. */
export function linesBlocker(lines: readonly FeeLineDraft[]): MessageKey | null {
  if (!lines.length || lines.some((l) => !(Number(l.amount) > 0))) return 'quote.lines.needAmount';
  if (lines.some((l) => l.kind === 'other' && !l.label.trim())) return 'quote.lines.needLabel';
  return null;
}

/** The lines as the server takes them. */
export function linesBody(lines: readonly FeeLineDraft[]): Array<{ lineId?: string; kind: QuoteLineKind; label?: string; amount: number }> {
  return lines.map((l) => ({ ...(l.lineId ? { lineId: l.lineId } : {}), kind: l.kind, ...(l.label.trim() ? { label: l.label.trim() } : {}), amount: Number(l.amount) }));
}

/** What the lines come to together, as the server will sum them. */
export function linesTotal(lines: readonly FeeLineDraft[]): number {
  return Math.round(lines.reduce((s, l) => s + (Number(l.amount) > 0 ? Number(l.amount) * 100 : 0), 0)) / 100;
}

/** A three-letter currency, the server's own test. */
export function currencyReady(value: string): boolean {
  return /^[A-Za-z]{3}$/.test(value.trim());
}
