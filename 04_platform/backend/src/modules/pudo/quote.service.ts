import { Injectable } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { decodeDocument } from '../../foundation/media/decode-document';
import { MAX_DOCUMENT_BYTES } from '../../foundation/entity/company-documents.service';
import { QUOTE_LINE_KINDS, Quote, QuoteLine, QuoteLineKind, QuoteParty, QuoteSubject, QuoteSubjectKind } from './quote.types';
import { refused } from './notice-words/refuse';
import { day, said } from './notice-words/say';

/** One line as the issuer gives it. A `lineId` of a line already on the quotation keeps that line's receipt. */
export interface QuoteLineInput {
  lineId?: string;
  kind: string;
  label?: string;
  amount: number;
}

/** Who is acting on a quotation, as the caller established it. */
export interface QuoteActor {
  name: string;
  entityId?: string;
  did?: string;
  /** SeeBuyGet staff acting for the party (2026-12-08): kept beside the name, which only staff read (import-shown.ts). */
  byStaff?: boolean;
}

/** A name on a quotation, and the staff side beside it where staff acted (2026-12-08). */
function signedAs<K extends string>(key: K, name: string, byStaff?: boolean): Record<K, string> {
  return { [key]: name, ...(byStaff ? { [`${key}Staff`]: true } : {}) } as Record<K, string>;
}

/**
 * QUOTATIONS FOR ANYONE — kept, never collected. See quote.types.ts for the user's words and why.
 *
 * THE RULES IT HOLDS:
 *  1. Only the issuer quotes, re-quotes and changes the figure — and not once it is paid.
 *  2. Only the payer agrees to the figure.
 *  3. Either party confirms it paid, or back to open, always by name and with whatever reference they give. The
 *     history keeps every turn, so "who said this was paid, and when" stays answerable after a correction.
 *  4. Either party may attach the proforma invoice. It is kept as handed over, fingerprinted, and readable by the two
 *     parties alone.
 *
 *  5. 2026-12-11 (part 5) — a quotation may be itemised: the agent's own fee apart from what it pays out. The figure is
 *     then the sum of the lines. Either party may give a line its official receipt at any time, paid or not; a line
 *     without one is never refused (D5). A line that carries its receipt stays on every re-quote.
 *
 * It does not know what an import or a load is. The caller resolves who the parties are from its own record and hands
 * them in; this compares an actor against them and nothing else.
 */
@Injectable()
export class QuoteService {
  private readonly quotes = new PersistentMap<string, Quote>('quotes');
  /** The proforma bytes apart from the record, so listing quotations never carries a file. */
  private readonly files = new PersistentMap<string, string>('quote-files');

  /** The quotation on a piece of work, if there is one. One per subject: a re-quote changes it and says so. */
  forSubject(kind: QuoteSubjectKind, id: string): Quote | undefined {
    return [...this.quotes.values()].find((q) => q.subject.kind === kind && q.subject.id === id);
  }

  get(quoteId: string): Quote {
    const q = this.quotes.get(quoteId);
    if (!q) throw refused('NOT_FOUND', said('refuse.quote.noSuchQuotation'));
    return q;
  }

  /**
   * Quote, or re-quote, a piece of work. Called by the issuer. A re-quote of an agreed figure drops the agreement:
   * the payer agreed to a number, not to whatever number comes next.
   */
  quote(
    input: { subject: QuoteSubject; issuer: QuoteParty; payer: QuoteParty; amount?: number; lines?: QuoteLineInput[]; currency: string; note?: string; reference?: string; agreed?: boolean },
    hand: string | { name: string; byStaff?: boolean },
    now = Date.now(),
  ): Quote {
    const by = typeof hand === 'string' ? hand : hand.name;
    const byStaff = typeof hand === 'object' && hand.byStaff ? true : undefined;
    const existing = this.forSubject(input.subject.kind, input.subject.id);
    if (existing?.status === 'paid') throw refused('INVALID_STATE', said('refuse.quote.thisHasBeenConfirmedPaid'));
    // Part 5 — itemised, the figure is the lines' sum; a line with its receipt is never dropped by a re-quote.
    const lines = input.lines?.length ? this.linesOf(input.lines, existing) : undefined;
    if (!lines && existing?.lines?.some((l) => l.receipt)) throw refused('INVALID_STATE', said('refuse.quote.aReceiptedLineStays'), { field: 'lines' });
    const amount = lines ? Math.round(lines.reduce((sum, l) => sum + l.amount * 100, 0)) / 100 : Math.round(Number(input.amount) * 100) / 100;
    if (!(amount > 0)) throw refused('VALIDATION_FAILED', said('refuse.quote.aQuotationNeedsAnAmount'), { field: 'amount' });
    const currency = (input.currency ?? '').trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(currency)) throw refused('VALIDATION_FAILED', said('refuse.quote.sayTheCurrencyAsIts'), { field: 'currency' });
    const at = new Date(now).toISOString();
    const note = input.note?.trim() || undefined;
    const reference = input.reference?.trim().slice(0, 60) || undefined;
    if (existing) {
      Object.assign(existing, { amount, currency, note, reference, issuer: input.issuer, payer: input.payer });
      if (lines) existing.lines = lines;
      else delete existing.lines;
      if (!input.agreed) {
        delete existing.agreedAt;
        delete existing.agreedBy;
        delete existing.agreedByStaff;
      }
      existing.history.push({ at, ...signedAs('by', by, byStaff), what: 'requoted', note: `${amount} ${currency}` });
      this.quotes.set(existing.quoteId, existing);
      return existing;
    }
    const q: Quote = {
      quoteId: `quo_${randomBytes(8).toString('hex')}`,
      subject: input.subject,
      issuer: input.issuer,
      payer: input.payer,
      amount,
      ...(lines ? { lines } : {}),
      currency,
      ...(note ? { note } : {}),
      ...(reference ? { reference } : {}),
      ...(input.agreed ? { agreedAt: at, ...signedAs('agreedBy', by, byStaff) } : {}),
      status: 'open',
      history: [{ at, ...signedAs('by', by, byStaff), what: 'quoted', note: `${amount} ${currency}` }],
      createdAt: at,
      ...signedAs('createdBy', by, byStaff),
    };
    this.quotes.set(q.quoteId, q);
    return q;
  }

  /** The payer agrees to the figure. Agreeing is not paying. */
  agree(quoteId: string, actor: QuoteActor, now = Date.now()): Quote {
    const q = this.get(quoteId);
    if (this.sideOf(q, actor) !== 'payer') throw refused('FORBIDDEN', said('refuse.quote.onlyCanAgreeToThis', { name: q.payer.name }));
    if (q.status === 'paid') throw refused('INVALID_STATE', said('refuse.quote.thisHasAlreadyBeenConfirmed'));
    const at = new Date(now).toISOString();
    delete q.agreedByStaff;
    Object.assign(q, { agreedAt: at, ...signedAs('agreedBy', actor.name, actor.byStaff) });
    q.history.push({ at, ...signedAs('by', actor.name, actor.byStaff), what: 'agreed' });
    this.quotes.set(q.quoteId, q);
    return q;
  }

  /**
   * PAID, OR BACK TO OPEN — confirmed by a party to it, by name. Nothing moves anywhere: this is somebody saying so,
   * and the record says who.
   */
  setStatus(quoteId: string, status: 'open' | 'paid', actor: QuoteActor, paidReference?: string, now = Date.now()): Quote {
    const q = this.get(quoteId);
    if (!this.sideOf(q, actor)) throw refused('NOT_FOUND', said('refuse.quote.noSuchQuotation'));
    // 2026-12-08 — staff who confirmed it for a party are "SeeBuyGet staff" to anybody but staff, never a name.
    if (q.status === status) throw refused('CONFLICT', status === 'paid' ? said('refuse.quote.alreadyConfirmedPaidBy', { by: q.paidByStaff && !actor.byStaff ? said('dispatch2.bagClosed.staff') : String(q.paidBy), on: q.paidAt ? day(q.paidAt.slice(0, 10), q.paidAt.slice(0, 10)) : 'undefined' }) : said('refuse.quote.itIsAlreadyOpen'));
    const at = new Date(now).toISOString();
    const reference = paidReference?.trim().slice(0, 80) || undefined;
    delete q.paidByStaff;
    if (status === 'paid') {
      Object.assign(q, { status, paidAt: at, ...signedAs('paidBy', actor.name, actor.byStaff), ...(reference ? { paidReference: reference } : {}) });
    } else {
      q.status = 'open';
      delete q.paidAt;
      delete q.paidBy;
      delete q.paidReference;
    }
    q.history.push({ at, ...signedAs('by', actor.name, actor.byStaff), what: status, ...(reference ? { note: reference } : {}) });
    this.quotes.set(q.quoteId, q);
    return q;
  }

  /** Attach the proforma invoice — kept as handed over. A newer one replaces it, and the history says so. */
  attachProforma(quoteId: string, actor: QuoteActor, file: { dataUrl: string; fileName?: string }, now = Date.now()): Quote {
    const q = this.get(quoteId);
    if (!this.sideOf(q, actor)) throw refused('NOT_FOUND', said('refuse.quote.noSuchQuotation'));
    const { contentType, bytes } = decodeDocument(file.dataUrl, MAX_DOCUMENT_BYTES);
    const at = new Date(now).toISOString();
    const fingerprint = createHash('sha256').update(bytes).digest('hex');
    const fileName = (file.fileName?.trim() || `proforma-${q.subject.code ?? q.subject.id}`).slice(0, 120);
    q.proforma = { fileName, contentType, size: bytes.length, fingerprint, ...signedAs('addedBy', actor.name, actor.byStaff), addedAt: at };
    this.files.set(q.quoteId, bytes.toString('base64'));
    q.history.push({ at, ...signedAs('by', actor.name, actor.byStaff), what: 'proforma', note: fileName });
    this.quotes.set(q.quoteId, q);
    return q;
  }

  /**
   * 2026-12-11 — THE OFFICIAL RECEIPT FOR ONE LINE (part 5): its number, its file, or both — either party, at any time,
   * paid or not (a receipt usually comes after the paying). A second one adds to the first: a number given later keeps
   * the file given before. Never required: a line without one says so beside it (D5).
   */
  attachReceipt(quoteId: string, lineId: string, actor: QuoteActor, input: { reference?: string; dataUrl?: string; fileName?: string; amount?: number }, now = Date.now()): Quote {
    const q = this.get(quoteId);
    if (!this.sideOf(q, actor)) throw refused('NOT_FOUND', said('refuse.quote.noSuchQuotation'));
    const line = (q.lines ?? []).find((l) => l.lineId === lineId);
    if (!line) throw refused('NOT_FOUND', said('refuse.quote.noSuchLine'));
    const reference = input.reference?.trim().slice(0, 80) || undefined;
    const before = line.receipt;
    // 2026-12-11 (R2) — the amount on the receipt. Alone it only adds to a receipt already given: it is not one by itself.
    if (input.amount != null && !(Number.isFinite(input.amount) && input.amount > 0)) throw refused('VALIDATION_FAILED', said('refuse.quote.receiptAmountAboveZero'), { field: 'amount' });
    const amount = input.amount != null ? Math.round(input.amount * 100) / 100 : undefined;
    const hadOne = Boolean(before?.reference || before?.fingerprint);
    if (!reference && !input.dataUrl && !(amount != null && hadOne)) throw refused('FIELD_REQUIRED', said('refuse.quote.aReceiptNeedsANumber'), { field: 'reference' });
    const at = new Date(now).toISOString();
    let file: { fileName: string; contentType: string; size: number; fingerprint: string } | undefined;
    if (input.dataUrl) {
      const { contentType, bytes } = decodeDocument(input.dataUrl, MAX_DOCUMENT_BYTES);
      const fileName = (input.fileName?.trim() || `receipt-${q.subject.code ?? q.subject.id}-${line.kind}`).slice(0, 120);
      file = { fileName, contentType, size: bytes.length, fingerprint: createHash('sha256').update(bytes).digest('hex') };
      this.files.set(`${q.quoteId}:${line.lineId}`, bytes.toString('base64'));
    } else if (before?.fingerprint && before.fileName && before.contentType && before.size != null) {
      file = { fileName: before.fileName, contentType: before.contentType, size: before.size, fingerprint: before.fingerprint };
    }
    const number = reference ?? before?.reference;
    const printed = amount ?? before?.amount;
    line.receipt = { ...(number ? { reference: number } : {}), ...(printed != null ? { amount: printed } : {}), ...(file ?? {}), ...signedAs('addedBy', actor.name, actor.byStaff), addedAt: at };
    q.history.push({ at, ...signedAs('by', actor.name, actor.byStaff), what: 'receipt', note: `${line.label ?? line.kind}: ${reference ?? file?.fileName ?? before?.reference ?? ''}${amount != null ? ` (${q.currency} ${amount})` : ''}` });
    this.quotes.set(q.quoteId, q);
    return q;
  }

  /** A line's receipt file, for a party to the quotation alone. */
  receiptFile(quoteId: string, lineId: string, actor: QuoteActor): { bytes: Buffer; contentType: string; fileName: string; fingerprint: string } {
    const q = this.get(quoteId);
    const line = (q.lines ?? []).find((l) => l.lineId === lineId);
    const raw = this.sideOf(q, actor) && line ? this.files.get(`${q.quoteId}:${line.lineId}`) : undefined;
    if (!line?.receipt?.fingerprint || !raw) throw refused('NOT_FOUND', said('refuse.quote.noReceiptFileOnThisLine'));
    return { bytes: Buffer.from(raw, 'base64'), contentType: line.receipt.contentType!, fileName: line.receipt.fileName!, fingerprint: line.receipt.fingerprint };
  }

  /** The lines as the issuer gave them, checked. A line kept by its id keeps its receipt; one with a receipt is never dropped. */
  private linesOf(input: QuoteLineInput[], existing: Quote | undefined): QuoteLine[] {
    const before = new Map((existing?.lines ?? []).map((l) => [l.lineId, l]));
    const used = new Set<string>();
    const lines = input.map((l): QuoteLine => {
      if (!(QUOTE_LINE_KINDS as readonly string[]).includes(l.kind)) throw refused('VALIDATION_FAILED', said('refuse.quote.noSuchLineKind'), { field: 'lines' });
      const amount = Math.round(Number(l.amount) * 100) / 100;
      if (!(amount > 0)) throw refused('VALIDATION_FAILED', said('refuse.quote.aQuotationNeedsAnAmount'), { field: 'lines' });
      const label = l.label?.trim().slice(0, 80) || undefined;
      if (l.kind === 'other' && !label) throw refused('FIELD_REQUIRED', said('refuse.quote.sayWhatTheCostIs'), { field: 'lines' });
      const kept = l.lineId && !used.has(l.lineId) ? before.get(l.lineId) : undefined;
      const lineId = kept?.lineId ?? `lin_${randomBytes(6).toString('hex')}`;
      used.add(lineId);
      return { lineId, kind: l.kind as QuoteLineKind, ...(label ? { label } : {}), amount, ...(kept?.receipt ? { receipt: kept.receipt } : {}) };
    });
    if ([...before.values()].some((l) => l.receipt && !used.has(l.lineId))) throw refused('INVALID_STATE', said('refuse.quote.aReceiptedLineStays'), { field: 'lines' });
    return lines;
  }

  /** The proforma's bytes, for a party to the quotation alone. */
  proformaFile(quoteId: string, actor: QuoteActor): { bytes: Buffer; contentType: string; fileName: string; fingerprint: string } {
    const q = this.get(quoteId);
    const raw = this.sideOf(q, actor) ? this.files.get(q.quoteId) : undefined;
    if (!q.proforma || !raw) throw refused('NOT_FOUND', said('refuse.quote.noProformaOnThisQuotation'));
    return { bytes: Buffer.from(raw, 'base64'), contentType: q.proforma.contentType, fileName: q.proforma.fileName, fingerprint: q.proforma.fingerprint };
  }

  /** Which side of a quotation somebody is on. Staff read over the shoulder and are neither. */
  sideOf(q: Quote, actor: QuoteActor | undefined): 'issuer' | 'payer' | null {
    if (!actor) return null;
    const is = (p: QuoteParty) => (p.entityId != null && p.entityId === actor.entityId) || (p.did != null && p.did === actor.did);
    if (is(q.issuer)) return 'issuer';
    if (is(q.payer)) return 'payer';
    return null;
  }
}
