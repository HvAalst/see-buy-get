import { formatDate, formatMoney, type Translate } from '../../shared/i18n';
import { PALETTE } from '../../shared/palette';
import type { ConsumerPaid, ConsumerRefund, PaymentRow } from './types';

/**
 * 2026-12-22 — WHAT A SENDER PAID, AND THE RECEIPT FOR IT (the money audit).
 *
 * A sender paid online, by phone or in cash at the counter, and until now only the online booking said so — and only
 * until the parcel was handed in. Common practice for anything paid in an app is a list of payments in the account,
 * each with a receipt to print or keep: the company it was paid to (name, address, tax number), the date, what for,
 * the total and the tax inside it. These are the words and the sheet; the list itself is Account › Payments.
 */

type T = Translate;

const WAY = { online: 'send.payments.way.online', phone: 'send.payments.way.phone', counter: 'send.payments.way.counter', carrier: 'send.payments.way.carrier' } as const;

/** How it was paid, in words: "Paid online", "Paid by phone", "Paid at the shop", "Paid to the carrier". */
export function paidWay(paid: Pick<ConsumerPaid, 'way'>, t: T): string {
  return t(WAY[paid.way]);
}

/** The tax inside the total, as the receipt says it ("Including BTW 21%: €1.38"); empty with no tax, or no name for it. */
export function taxLine(paid: Pick<ConsumerPaid, 'tax' | 'taxLabel' | 'taxPct' | 'currency'>, t: T): string {
  if (!paid.tax || !paid.taxLabel) return '';
  const tax = paid.taxPct != null ? `${paid.taxLabel} ${paid.taxPct}%` : paid.taxLabel;
  return t('send.receipt.taxIncluded', { tax, amount: formatMoney(paid.tax, paid.currency) });
}

/** The money going back after a paid booking was called off: on its way, or to follow. */
export function refundLine(refund: ConsumerRefund, t: T): string {
  return t(refund.state === 'asked' ? 'send.payments.refundAsked' : 'send.payments.refundWaiting', { amount: formatMoney(refund.amount, refund.currency) });
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] as string);

/** The receipt as one clean page: pure, so a test reads exactly what is printed. */
export function receiptHtml(row: PaymentRow, t: T): string {
  const seller = row.seller;
  const route = row.from && row.to ? t('send.receipt.route', { from: row.from, to: row.to }) : '';
  const tax = taxLine(row, t);
  const lines = [
    `<h1>${esc(t('send.receipt.title'))}</h1>`,
    seller
      ? `<section class="from"><p class="k">${esc(t('send.receipt.paidTo'))}</p><p class="b">${esc(seller.name)}</p>${seller.address ? `<p>${esc(seller.address)}</p>` : ''}${seller.taxNumber ? `<p>${esc(t('send.receipt.taxNumber', { number: seller.taxNumber }))}</p>` : ''}</section>`
      : '',
    `<table>`,
    `<tr><th>${esc(t('send.receipt.number'))}</th><td>${esc(row.parcelId)}</td></tr>`,
    `<tr><th>${esc(t('send.receipt.date'))}</th><td>${esc(formatDate(row.at, { dateStyle: 'long', timeStyle: 'short' }))}</td></tr>`,
    `<tr><th>${esc(paidWay(row, t))}</th><td>${esc(t('send.receipt.for', { parcel: row.trackingKey ?? row.parcelId }))}${route ? `<br>${esc(route)}` : ''}</td></tr>`,
    `<tr class="total"><th>${esc(t('send.receipt.total'))}</th><td>${esc(formatMoney(row.amount, row.currency))}</td></tr>`,
    `</table>`,
    tax ? `<p class="tax">${esc(tax)}</p>` : '',
    row.refund ? `<p class="note">${esc(refundLine(row.refund, t))}</p>` : '',
    row.test ? `<p class="note">${esc(t('send.receipt.test'))}</p>` : '',
  ];
  return `<!doctype html><html><head><meta charset="utf-8"><title>${esc(t('send.receipt.title'))} ${esc(row.parcelId)}</title><style>
    @page { margin: 16mm; }
    body { font: 15px/1.5 system-ui, -apple-system, 'Segoe UI', Roboto, sans-serif; color: ${PALETTE.tx}; margin: 0; max-width: 150mm; }
    h1 { font-size: 24px; margin: 0 0 6mm; }
    .from p { margin: 0; } .from .k { font-size: 13px; color: ${PALETTE.tx2}; } .from .b { font-weight: 700; }
    table { width: 100%; border-collapse: collapse; margin-top: 6mm; }
    th, td { text-align: left; vertical-align: top; padding: 2.5mm 0; border-bottom: 1px solid ${PALETTE.bd}; }
    th { width: 42%; font-weight: 600; padding-right: 4mm; }
    .total th, .total td { font-size: 18px; font-weight: 700; border-bottom: 0; }
    .tax { margin: 1mm 0 0; color: ${PALETTE.tx2}; } .note { margin-top: 5mm; font-weight: 600; }
  </style></head><body>${lines.join('')}</body></html>`;
}

/** Opens the receipt on a page of its own and asks to print it (or save it as a PDF). False when the pop-up was blocked. */
export function printReceipt(row: PaymentRow, t: T): boolean {
  const win = globalThis.open?.('', '_blank', 'width=640,height=800');
  if (!win) return false;
  win.document.write(receiptHtml(row, t));
  win.document.close();
  win.focus();
  // Printed after the page settles — straight away prints a blank page in some browsers (as print-qr.ts).
  win.setTimeout(() => win.print(), 250);
  return true;
}
