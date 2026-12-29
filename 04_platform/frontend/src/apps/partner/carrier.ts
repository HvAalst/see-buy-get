import type { components } from '../../lib/sbg/schema';
import type { MessageKey } from '../../shared/i18n';
import type { Section } from './logic';

/**
 * 2026-12-26 — A CARRIER'S OWN OFFICE (the owner: "the partner app should handle this while the permission runs via staff console").
 * Where SeeBuyGet only matches, a local company sells the trip in its own name: it asks for the permission here, sets its prices and
 * what each step pays, pays every hand once a week and says so, and reads what SeeBuyGet charges it.
 */
export type CarrierPermit = components['schemas']['CarrierPermitView'];
export type CarrierPrices = components['schemas']['CarrierPricesView'];
export type CarrierPricesInput = components['schemas']['CarrierPricesDto'];
export type CarrierPayWay = components['schemas']['CarrierPayWayView'];
export type CarrierPayWayInput = components['schemas']['CarrierPayWayDto'];
export type CarrierAccounts = components['schemas']['CarrierAccounts'];
export type CarrierFee = components['schemas']['CarrierFeeView'];
export type HandAccount = components['schemas']['HandAccount'];

export const SIZES = ['S', 'M', 'L', 'HEAVY'] as const;
export type Size = (typeof SIZES)[number];
export const PAYS = ['takeIn', 'handover', 'shelving', 'release', 'bagLoad'] as const;
export type Pay = (typeof PAYS)[number];

/** Whether this company's office is a carrier's: it may ask for the permission here, or it has — or had — one. */
export const isCarrier = (p: CarrierPermit | null): boolean => Boolean(p && (p.possible || p.state !== 'none'));

/**
 * The sections a company's office has: a carrier pays and prices; a partner that stands in for us reads what its account pays by itself,
 * and keeps that account (2026-12-29, `bank`). A carrier need not have one: for it that page opens from Money.
 */
export const sectionsOf = (carrier: boolean, bank = false, mail = false): Section[] => [...(carrier ? (['home', 'pay', 'prices', 'money'] as const) : (['home', 'hands', 'money', ...(bank ? (['bank'] as const) : [])] as const)), ...(mail ? (['mail'] as const) : [])];

/** A section this office does not have (a link from a notice about something else) opens on Home. */
export const sectionShown = (section: Section, carrier: boolean, bank = false, mail = false): Section => (sectionsOf(carrier, bank, mail).includes(section) || (section === 'bank' && bank) ? section : 'home');

/* ------------------------------------------------------------ what is still missing -- */

/** What the company does itself in this app; the rest goes to its SeeBuyGet office, for staff to put on its record. */
export interface Missing {
  prices: boolean;
  forStaff: Array<{ key: MessageKey; vars?: Record<string, string> }>;
  /** A rule of the country our own staff still set (its tick list): said, and nothing for the company to do. */
  country: boolean;
}

const RECORD = ['legal_name', 'legal_form', 'registration_number', 'registered_address', 'signing_authority', 'beneficial_owners'];

export function missingOf(p: CarrierPermit): Missing {
  const out: Missing = { prices: false, forStaff: [], country: false };
  const add = (key: MessageKey, vars?: Record<string, string>) => {
    if (!out.forStaff.some((m) => m.key === key && JSON.stringify(m.vars) === JSON.stringify(vars))) out.forStaff.push({ key, ...(vars ? { vars } : {}) });
  };
  for (const item of p.missing) {
    const [kind, ...rest] = item.key.split(':');
    if (item.key === 'carrier_prices') out.prices = true;
    // Its own yes is the tick on this very card, and somebody reading it is in the app.
    else if (item.key === 'carrier_agreed' || item.key === 'carrier_people') continue;
    else if (kind === 'checklist') out.country = true;
    else if (RECORD.includes(item.key)) add('partner.sell.missing.record');
    else if (item.key === 'tax_registration') add('partner.sell.missing.tax');
    else if (item.key === 'doc:certificate_of_incorporation') add('partner.sell.missing.docIncorporation');
    else if (item.key === 'doc:tax_registration_certificate') add('partner.sell.missing.docTax');
    else if (kind === 'licence') add('partner.sell.missing.licence', { number: rest.join(':') });
    else if (kind === 'insurance') add('partner.sell.missing.policy', { number: rest.join(':') });
    else add('partner.sell.missing.other', { name: String((item.vars as { name?: string } | undefined)?.name ?? item.label) });
  }
  return out;
}

/* ------------------------------------------------------------------------ to be paid -- */

/** Who can be paid now: owed for a week that is over, and no payment waiting for the hand's answer. */
export const payable = (a: HandAccount): boolean => a.due.amount > 0.005;

/**
 * 2026-12-29 — WHO A PAYMENT RUN CAN REACH: money sent by phone or bank goes only to a hand whose number is shown. "I paid everybody" said it
 * of one without a number too, who then said it never came — and that counts against the carrier. In cash everybody can be paid.
 */
export const payableBy = (hands: HandAccount[], way: string): HandAccount[] => hands.filter((h) => payable(h) && (way === 'cash' || Boolean(h.payOn)));

/** The day the first of them has to be paid by, and the first day the shops would stop. */
export function deadlines(a: CarrierAccounts): { by?: string; stops?: string } {
  const due = a.hands.filter(payable);
  const first = (days: Array<string | undefined>) => days.filter((d): d is string => Boolean(d)).sort()[0];
  return { by: first(due.map((h) => h.payBy)), stops: first(due.filter((h) => h.overdue).map((h) => h.stopsOn)) };
}

/**
 * 2026-12-29 — A NUMBER MONEY IS SENT TO, inside a sentence of any language: held left to right, for in an Arabic line its groups were drawn
 * in reverse order, and whoever typed it over paid somebody else. (U+2066 … U+2069: a <bdi> for plain text.)
 */
export const payNumber = (n: string): string => `\u2066${n}\u2069`;

/** The payment list as a bank or a phone-money office takes it: who, on what, how much. */
export function payRows(a: CarrierAccounts, kindOf: (h: HandAccount) => string): Array<Array<string | number>> {
  return a.hands.filter(payable).map((h) => [h.name, kindOf(h), h.payOn ?? '', h.due.amount, a.currency, h.due.steps, h.due.firstDay ?? '', h.due.lastDay ?? '']);
}

/* --------------------------------------------------------------------------- prices -- */

/** The form as it is typed: every figure as text, so an empty box stays empty. */
export interface PriceForm {
  near: Record<Size, string>;
  far: Record<Size, string>;
  pays: Record<Pay, string>;
  cashLimit: string;
}

/** 2026-12-26 — where a sender pays it directly, as it is typed and scanned: an empty one is none. */
export interface PayWayForm {
  payTo: string;
  code: string;
}

export const payWayForm = (w: CarrierPayWay): PayWayForm => ({ payTo: w.payTo ?? '', code: w.code ?? '' });

/** What goes to the server: each only where it changed, empty where it is taken off — or null where nothing did. */
export function payWayChange(kept: CarrierPayWay, f: PayWayForm): CarrierPayWayInput | null {
  const payTo = f.payTo.trim();
  const body = { ...(payTo !== (kept.payTo ?? '') ? { payTo } : {}), ...(f.code !== (kept.code ?? '') ? { code: f.code } : {}) };
  return Object.keys(body).length ? body : null;
}

const text = (n: number | undefined): string => (n == null ? '' : String(n));

export function priceForm(p: CarrierPrices): PriceForm {
  const row = (of: CarrierPrices['near']) => Object.fromEntries(SIZES.map((s) => [s, text(of?.[s])])) as Record<Size, string>;
  // The figures every company starts from are in no country's money: a list never set starts empty, never at them.
  const pays = Object.fromEntries(PAYS.map((k) => [k, p.paysSet ? text(p.pays[k]) : ''])) as Record<Pay, string>;
  return { near: row(p.near), far: row(p.far), pays, cashLimit: text(p.cashLimit) };
}

/** A figure as typed, with a comma or a point; null where it is none. */
export function figure(s: string): number | null {
  const v = s.trim().replace(/\s/g, '').replace(',', '.');
  if (!v || !/^\d+(\.\d+)?$/.test(v)) return null;
  return Math.round(Number(v) * 100) / 100;
}

/** What the lowest price leaves once the shops are paid: known as soon as one price and the four shop steps are filled in. */
export function leaves(f: PriceForm): { least: number; shops: number; left: number } | null {
  const prices = [...SIZES.map((s) => figure(f.near[s])), ...SIZES.map((s) => figure(f.far[s]))].filter((n): n is number => n != null && n > 0);
  const steps = (['takeIn', 'handover', 'shelving', 'release'] as const).map((k) => figure(f.pays[k]));
  if (!prices.length || steps.some((n) => n == null)) return null;
  const least = Math.min(...prices);
  const shops = Math.round((steps as number[]).reduce((a, b) => a + b, 0) * 100) / 100;
  return { least, shops, left: Math.round((least - shops) * 100) / 100 };
}

/** What is still to fill in before it can be saved, or what it sends. */
export function pricesReady(f: PriceForm): { missing: 'prices' | 'pays' | 'limit' | 'tooMuch' } | { body: CarrierPricesInput } {
  const list = (of: Record<Size, string>) => Object.fromEntries(SIZES.map((s) => [s, figure(of[s])])) as Record<Size, number | null>;
  const near = list(f.near);
  const far = list(f.far);
  if (SIZES.some((s) => !near[s] || !far[s])) return { missing: 'prices' };
  const pays = Object.fromEntries(PAYS.map((k) => [k, figure(f.pays[k])])) as Record<Pay, number | null>;
  if (PAYS.some((k) => pays[k] == null)) return { missing: 'pays' };
  const limit = f.cashLimit.trim() ? figure(f.cashLimit) : undefined;
  if (limit === null || limit === 0) return { missing: 'limit' };
  if ((leaves(f)?.left ?? 0) <= 0) return { missing: 'tooMuch' };
  return {
    body: {
      near: near as Record<Size, number>,
      far: far as Record<Size, number>,
      pays: pays as Record<Pay, number>,
      ...(limit ? { cashLimit: limit } : {}),
    },
  };
}
