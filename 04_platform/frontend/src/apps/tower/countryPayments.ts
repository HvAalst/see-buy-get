import type { components } from '../../lib/sbg';
import { formatNumber, type MessageKey, type Translate } from '../../shared/i18n';
import { cash } from '../../shared/money';
import { stamp, stampDay } from './stamp';

/**
 * 2026-12-26 — HOW MONEY IS PAID IN EACH COUNTRY, as the console says it (backend country-payment.service.ts; the owner: "this requires a
 * country by country solution … we will lose oversight and margin on PSP's"). What each way costs on a usual parcel, whether that is above
 * the limit, what a lawyer said, and which way was chosen. Pure: every line is chosen here and tested here.
 */
export type PaymentCard = components['schemas']['CountryPaymentCard'];
export type PayWay = components['schemas']['CountryPayWay'];
export type PaymentChange = components['schemas']['CountryPaymentChange'];
export type PayWayBody = components['schemas']['PayWayDto'];
export type Licence = PaymentCard['licence'];
export type Tone = 'ok' | 'warn' | 'danger' | 'info' | 'quiet';

export const LICENCES: readonly Licence[] = ['not_asked', 'asked', 'clear', 'needed'];
export const LICENCE_WORD: Record<Licence, { word: MessageKey; tone: Tone }> = {
  not_asked: { word: 'tower.payways.licence.not_asked', tone: 'warn' },
  asked: { word: 'tower.payways.licence.asked', tone: 'info' },
  clear: { word: 'tower.payways.licence.clear', tone: 'ok' },
  needed: { word: 'tower.payways.licence.needed', tone: 'danger' },
};
export const PAID_WORD: Record<PaymentCard['paid'], MessageKey> = {
  carrier: 'tower.payways.paid.carrier',
  partner: 'tower.payways.paid.partner',
  us: 'tower.payways.paid.us',
  nobody: 'tower.payways.paid.nobody',
};
export const STEPS = [1, 2, 3] as const;
export const STEP_WORD: Record<PayWay['step'], MessageKey> = { 1: 'tower.payways.step.1', 2: 'tower.payways.step.2', 3: 'tower.payways.step.3' };
const FROM_WORD: Record<PayWay['from'], MessageKey> = { official: 'tower.payways.source.official', press: 'tower.payways.source.press', not_found: 'tower.payways.source.not_found' };

export const pctShown = (n: number): string => formatNumber(n, { maximumFractionDigits: 2 });

/** What the provider takes, as its price list says it: the share, the fixed part, and its bounds. */
export function feeLine(w: PayWay, currency: string, t: Translate): string {
  if (w.pct === undefined && w.fixed === undefined) return t('tower.payways.fee.unknown');
  const main = [w.pct ? `${pctShown(w.pct)}%` : '', w.fixed ? cash(w.fixed, currency) : ''].filter(Boolean).join(' + ') || t('tower.payways.fee.nothing');
  const more = [
    w.freeUpTo ? t('tower.payways.fee.freeUpTo', { amount: cash(w.freeUpTo, currency) }) : '',
    w.least ? t('tower.payways.fee.least', { amount: cash(w.least, currency) }) : '',
    w.most ? t('tower.payways.fee.most', { amount: cash(w.most, currency) }) : '',
    w.monthly ? t('tower.payways.fee.monthly', { amount: cash(w.monthly, currency) }) : '',
  ].filter(Boolean);
  return [main, ...more].join(' · ');
}

/** What that comes to on a usual parcel. */
export function costLine(w: PayWay, currency: string, t: Translate): string {
  if (w.cost === undefined) return t('tower.payways.unknown');
  return w.cost === 0 ? t('tower.payways.fee.nothing') : `${cash(w.cost, currency)} (${pctShown(w.costPct ?? 0)}%)`;
}

/** Within the limit, above it, or nobody knows: in words, never by its colour alone. */
export function costTag(w: PayWay): { word: MessageKey; tone: Tone } {
  if (w.cost === undefined) return { word: 'tower.payways.cost.ask', tone: 'quiet' };
  return w.over ? { word: 'tower.payways.cost.over', tone: 'warn' } : { word: 'tower.payways.cost.under', tone: 'ok' };
}

/** What the sender pays on top of the price, where that is known. */
export function payerLine(w: PayWay, currency: string, t: Translate): string {
  if (w.payer === undefined) return t('tower.payways.unknown');
  return w.payer ? cash(w.payer, currency) : t('tower.payways.fee.nothing');
}

/** Where its figures come from: a colleague who corrected them is named. */
export const sourceSaid = (w: PayWay, t: Translate): string => (w.editedBy ? t('tower.payways.source.staff', { name: w.editedBy, when: stamp(w.editedAt) }) : t(FROM_WORD[w.from]));

/** The site a figure was read on, without its long address. */
export function hostOf(link: string): string {
  try {
    return new URL(link).hostname.replace(/^www\./, '');
  } catch {
    return link;
  }
}

/** The names of the ways chosen, or nothing. */
export const chosenOf = (c: PaymentCard): string =>
  c.ways
    .filter((w) => w.chosen)
    .map((w) => w.name)
    .join(', ');

/** Whether the lawyer comes first there and has not answered: nothing is chosen until then. */
export const waitsForLawyer = (c: PaymentCard): boolean => c.lawyerFirst && c.licence !== 'clear';

/** The day the figures were read; long ago is said to be long ago; never looked into is said too. */
export function readSaid(c: PaymentCard, t: Translate): string {
  if (!c.readOn) return t('tower.payways.notRead');
  return c.old ? t('tower.payways.old', { day: stampDay(c.readOn) }) : stampDay(c.readOn);
}

/** The usual parcel: what was sold, or an example until enough was. */
export function parcelSaid(c: PaymentCard, t: Translate): string {
  if (!c.parcel) return t('tower.payways.unknown');
  const amount = cash(c.parcel, c.currency);
  return c.parcelsCounted ? t('tower.payways.parcel.sold', { amount, n: c.parcelsCounted }) : t('tower.payways.parcel.example', { amount });
}

const CHANGE_WORD: Record<PaymentChange['what'], MessageKey> = {
  way: 'tower.payways.change.way',
  removed: 'tower.payways.change.removed',
  chosen: 'tower.payways.change.chosen',
  unchosen: 'tower.payways.change.unchosen',
  ceiling: 'tower.payways.change.ceiling',
  licence: 'tower.payways.change.licence',
};

/** One line of what changed; what somebody wrote with it stands behind it as they wrote it. */
export function changeSaid(c: PaymentChange, t: Translate): string {
  const name = c.what === 'licence' ? t((LICENCE_WORD[c.name as Licence] ?? LICENCE_WORD.not_asked).word) : (c.name ?? '');
  const line = t(CHANGE_WORD[c.what], { by: c.by, name, pct: c.note ?? '' });
  return c.note && c.what !== 'ceiling' ? `${line}: ${c.note}` : line;
}

/* ------------------------------------------------------------- the figures, corrected -- */

export const FIGURES = ['pct', 'fixed', 'freeUpTo', 'least', 'most', 'monthly', 'payer'] as const;
export type Figure = (typeof FIGURES)[number];
export const FIGURE_WORD: Record<Figure, MessageKey> = {
  pct: 'tower.payways.f.pct',
  fixed: 'tower.payways.f.fixed',
  freeUpTo: 'tower.payways.f.freeUpTo',
  least: 'tower.payways.f.least',
  most: 'tower.payways.f.most',
  monthly: 'tower.payways.f.monthly',
  payer: 'tower.payways.f.payer',
};

/** The form as it is typed: every figure as text, so an empty box stays empty — which says that nobody publishes it. */
export type WayForm = Record<Figure, string> & { id: string; name: string; step: string; link: string; note: string; several: boolean };

export function wayForm(w?: PayWay): WayForm {
  const figures = Object.fromEntries(FIGURES.map((k) => [k, w?.[k] === undefined ? '' : String(w[k])])) as Record<Figure, string>;
  return { ...figures, id: w?.id ?? '', name: w?.name ?? '', step: String(w?.step ?? 1), link: w?.link ?? '', note: w?.note ?? '', several: w?.several ?? false };
}

/** A figure with a comma or a point; undefined where the box is empty, null where it is no figure. */
export function figureOf(typed: string): number | undefined | null {
  const v = typed.trim().replace(/\s/g, '').replace(',', '.');
  if (!v) return undefined;
  return /^\d+(\.\d+)?$/.test(v) ? Number(v) : null;
}

/** The key a way that staff add is kept under: from its name, and never one the research uses. */
export function wayIdOf(name: string): string {
  const latin = name.normalize('NFKD').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  // A name in another alphabet leaves nothing of it: its letters' numbers then, so that two such names are not one key.
  const other = [...name.trim()].map((c) => (c.codePointAt(0) ?? 0).toString(36)).join('');
  return `own-${(latin || other).slice(0, 50)}`;
}

/** What the form sends, or null while something in it is missing or no figure. A fee needs the page it was read on. */
export function wayReady(f: WayForm): { id: string; body: PayWayBody } | null {
  const id = f.id || wayIdOf(f.name);
  const numbers = FIGURES.map((k) => [k, figureOf(f[k])] as const);
  if (f.name.trim().length < 2 || numbers.some(([, n]) => n === null)) return null;
  const link = f.link.trim();
  if (link && !/^https?:\/\/[^\s/]+\.[^\s/]+/i.test(link)) return null;
  if ((f.pct.trim() || f.fixed.trim()) && !link) return null;
  return {
    id,
    body: {
      name: f.name.trim(),
      step: Number(f.step) as PayWay['step'],
      ...Object.fromEntries(numbers.filter(([, n]) => n !== undefined)),
      several: f.several,
      ...(link ? { link } : {}),
      ...(f.note.trim() ? { note: f.note.trim() } : {}),
    },
  };
}

/** What the card's own form sends, or null while it cannot: an answer of the lawyer's comes with what they said. */
export function cardReady(limit: string, licence: Licence, note: string): { ceilingPct: number; licence: Licence; licenceNote: string } | null {
  const pct = figureOf(limit);
  if (pct === null || pct === undefined || pct > 50) return null;
  if ((licence === 'clear' || licence === 'needed') && note.trim().length < 10) return null;
  return { ceilingPct: pct, licence, licenceNote: note.trim() };
}
