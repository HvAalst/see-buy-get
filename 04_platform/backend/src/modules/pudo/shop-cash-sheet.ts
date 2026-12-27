import { dayAndHour } from './hub-people';
import { escapeHtml } from '../../foundation/mail/mail.blocks';
import { paperFor, type PaperWord } from './paper-words';
import { toCsv } from './query';
import { counterMoneyOf, type CashUpInput } from './shop-cash-up';
import { PAPER_STYLE } from './store-invoice';

/**
 * 2026-12-27 — A MONTH OF A SHOP'S COUNTER, FOR ITS BOOKKEEPER (the owner: "Build these 4", the second). Cash for a parcel goes into the
 * shop's till, and most of it is not the shop's: it is the price of the parcel, which came off the shop's balance with us, or a carrier's
 * money the shop holds. Booked as it stands in the till, a shop would pay tax on money that is not its own. So each day says how much
 * cash came in and went back, and whose it was: SeeBuyGet's, a carrier's, or the shop's own (what it asks above the price of a parcel, and
 * what a receiver pays for extra days). Beside it, what was paid by phone or QR code, and what of that stayed with the shop.
 *
 * Read from the same lines as the day's cash-up (counterMoneyOf), so the two always agree. What we pay a shop for its work is not here: it is
 * on the invoices we make for the shop. Whether the cash taken for SeeBuyGet is the shop's turnover is the lawyer's (L112).
 */
export interface CashSheetDay {
  /** YYYY-MM-DD on the shop's clock. */
  day: string;
  /** Cash in: parcels and extra days. */
  taken: number;
  givenBack: number;
  /** Of what stayed in the till: ours, carriers', the shop's own. The three are taken − givenBack. */
  forUs: number;
  forCarriers: number;
  own: number;
  /** Paid by phone or QR code, less what went back; and what of it stayed on the shop's balance. */
  otherwise: number;
  otherwiseOwn: number;
}

export interface CashSheet {
  shopDid: string;
  shopName: string;
  country: string;
  /** YYYY-MM. */
  month: string;
  currency: string;
  days: CashSheetDay[];
  total: Omit<CashSheetDay, 'day'>;
  /** Topped up in the month: the shop's cash on its way back to its balance. */
  toppedUp: number;
}

const cents = (n: number): number => Math.round(n * 100) / 100;
const FIGURES = ['taken', 'givenBack', 'forUs', 'forCarriers', 'own', 'otherwise', 'otherwiseOwn'] as const;
type Figure = (typeof FIGURES)[number];
const nothing = (): Record<Figure, number> => ({ taken: 0, givenBack: 0, forUs: 0, forCarriers: 0, own: 0, otherwise: 0, otherwiseOwn: 0 });

export function cashSheetOf(input: Pick<CashUpInput, 'shopDid' | 'ledger' | 'parcels' | 'clock' | 'currency'> & { month: string; shopName: string; country: string }): CashSheet {
  const dayOf = (iso: string | undefined): string | undefined => (typeof iso === 'string' && Number.isFinite(Date.parse(iso)) ? dayAndHour(iso, input.clock).day : undefined);
  const inMonth = (iso: string | undefined): boolean => dayOf(iso)?.slice(0, 7) === input.month;
  const { cash, otherwise } = counterMoneyOf(input, inMonth);
  const days = new Map<string, Record<Figure, number>>();
  const at = (iso: string) => {
    const day = dayOf(iso)!;
    const row = days.get(day) ?? nothing();
    days.set(day, row);
    return row;
  };
  for (const l of cash) {
    const d = at(l.at);
    const way = l.kind === 'given_back' ? -1 : 1;
    if (way > 0) d.taken += l.amount;
    else d.givenBack += l.amount;
    if (l.carrier) d.forCarriers += way * l.amount;
    else {
      d.forUs += way * l.balance;
      d.own += way * (l.amount - l.balance);
    }
  }
  for (const o of otherwise) {
    const d = at(o.at);
    d.otherwise += o.amount;
    d.otherwiseOwn += o.amount - o.balance;
  }
  const total = nothing();
  const list = [...days.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([day, row]) => {
      for (const f of FIGURES) total[f] += row[f];
      return { day, ...rounded(row) };
    });
  const toppedUp = cents(input.ledger.filter((e) => e.did === input.shopDid && e.type === 'TOP_UP' && inMonth(e.at)).reduce((s, e) => s + (e.sign === '+' ? e.amount : -e.amount), 0));
  return { shopDid: input.shopDid, shopName: input.shopName, country: input.country, month: input.month, currency: input.currency, days: list, total: rounded(total), toppedUp };
}

const rounded = (row: Record<Figure, number>): Record<Figure, number> => Object.fromEntries(FIGURES.map((f) => [f, cents(row[f])])) as Record<Figure, number>;

const HEAD: ReadonlyArray<[Figure, PaperWord]> = [
  ['taken', 'cash.taken'],
  ['givenBack', 'cash.givenBack'],
  ['forUs', 'cash.forUs'],
  ['forCarriers', 'cash.forCarriers'],
  ['own', 'cash.own'],
  ['otherwise', 'cash.otherwise'],
  ['otherwiseOwn', 'cash.otherwiseOwn'],
];
/** Up to eight columns headed in two languages on one A4: the headings break their lines, a figure and a date never do. */
const SHEET_STYLE = 'table{font-size:12px}th{vertical-align:bottom}th.n{white-space:normal}td{white-space:nowrap}td[colspan]{white-space:normal}';

/** A column nothing moved in all month is left off: most shops never hold a carrier's cash. */
const shownHead = (s: CashSheet) => HEAD.filter(([f]) => f === 'taken' || f === 'givenBack' || f === 'forUs' || f === 'own' || Math.abs(s.total[f]) > 0.005 || s.days.some((d) => Math.abs(d[f]) > 0.005));

/** The month as a page to print or keep, in the country's language with the English beside it. */
export function cashSheetHtml(s: CashSheet, madeOn: string): string {
  const e = escapeHtml;
  const paper = paperFor(s.country);
  const w = paper.w;
  const head = shownHead(s);
  const money = (n: number) => e(paper.amount(n, s.currency));
  const row = (label: string, figures: Record<Figure, number>, bold = false) =>
    `<tr><td>${bold ? `<b>${e(label)}</b>` : e(label)}</td>${head.map(([f]) => `<td class="n">${bold ? `<b>${money(figures[f])}</b>` : money(figures[f])}</td>`).join('')}</tr>`;
  const body = s.days.length ? s.days.map((d) => row(paper.day(d.day), d)).join('') + row(w('total'), s.total, true) : `<tr><td colspan="${head.length + 1}">${e(w('nothingMoved'))}</td></tr>`;
  return (
    `<!doctype html><html ${paper.htmlAttrs}><head><meta charset="utf-8"><title>${e(w('cash.sheet'))} ${e(s.month)}</title><style>${PAPER_STYLE}${SHEET_STYLE}</style></head><body>` +
    `<h1>${e(w('cash.sheet'))}</h1><p>${e(w('period'))}: ${e(paper.period(s.month))} · ${e(w('madeOn'))}: ${e(madeOn)}</p><p>${e(w('forHolder'))}: <b>${e(s.shopName)}</b></p>` +
    `<table><thead><tr><th>${e(w('day'))}</th>${head.map(([, word]) => `<th class="n">${e(w(word))}</th>`).join('')}</tr></thead><tbody>${body}</tbody></table>` +
    `<p>${e(w('cash.toppedUp'))}: <b>${money(s.toppedUp)}</b></p><p class="note">${e(w('cash.whose'))}</p><p class="note">${e(w('cash.notHere'))}</p></body></html>`
  );
}

/** …and as a file a bookkeeper's program reads: every column, a line for each day. */
export function cashSheetCsv(s: CashSheet): string {
  const w = paperFor(s.country).w;
  return toCsv(
    [w('day'), ...HEAD.map(([, word]) => w(word)), 'Currency'],
    s.days.map((d) => [d.day, ...HEAD.map(([f]) => d[f]), s.currency]),
  );
}
