import { haversineKm, type GeoPoint } from '../../shared/geo';
import type { Translate } from '../../shared/i18n';
import { sizeClassOf, type CounterPriceRow } from './counterPrice';
import { money, parseDims, type AcceptForm } from './logic';
import type { BookedCarrier, CarrierChoice, CarrierMoney, ParcelSize, TakeInTerms } from './types';

/**
 * 2026-12-26 — A PARCEL TAKEN IN FOR A CARRIER. Where SeeBuyGet only matches, a carrier with our permission sells the trip: this
 * counter says who, at what price, and takes the money for it — in cash, or paid straight to the carrier with its reference. The
 * price is worked out here from the carrier's own list, so it is said with no signal too; the server checks it (CarrierSettleService).
 */

/** The carriers this counter may take a parcel in for — an empty list where none may, undefined where no carrier sells here. */
export const carriersHere = (terms: TakeInTerms | null): CarrierChoice[] | undefined => (terms?.promise === 'theirs' ? terms.carriers : undefined);

/** The one that carries this parcel: the one chosen, or the only one there is. */
export const carrierOf = (carriers: CarrierChoice[] | undefined, chosen: string): CarrierChoice | null =>
  carriers?.find((c) => c.entityId === chosen) ?? (carriers?.length === 1 ? carriers[0] : null);

/** The size of the parcel: as the server worked it out, or on this phone from the sizes it keeps. */
export function sizeHere(derived: { size: ParcelSize } | null, row: CounterPriceRow | null, dims: AcceptForm['dims']): ParcelSize | null {
  if (derived) return derived.size;
  const parsed = parseDims(dims);
  return parsed && row ? ((sizeClassOf(row, parsed) as ParcelSize | undefined) ?? null) : null;
}

/** Near only where both shops' places are known and that close together, as the server says it. */
export const isNear = (from: GeoPoint | undefined, to: GeoPoint | undefined, nearKm: number): boolean => Boolean(from && to && haversineKm(from, to) <= nearKm);

export const priceOf = (c: CarrierChoice, size: ParcelSize, near: boolean): number => (near ? c.near : c.far)[size];

/** A sender can pay it straight: it gave a number or a payment code, and neither changed since yesterday (the server leaves them out then). */
export const takesStraight = (c: Pick<CarrierMoney, 'payTo' | 'payCode'>): boolean => Boolean(c.payTo || c.payCode);

/**
 * How the sender pays: straight to the carrier wherever it can be paid so, unless cash was chosen (2026-12-27, the owner: "We have to
 * avoid cash payments") — and always so where this counter may take no more of its cash, or its country takes none.
 */
export const paidHow = (c: Pick<CarrierMoney, 'payTo' | 'payCode' | 'cashStop'>, f: Pick<AcceptForm, 'carrierPaid'>): 'cash' | 'direct' => (takesStraight(c) && (c.cashStop || f.carrierPaid !== 'cash') ? 'direct' : 'cash');

/** Why this counter may take no more cash for it, in words — or null. */
export function cashStopSaid(c: CarrierMoney, t: Translate): string | null {
  if (!c.cashStop) return null;
  if (c.cashStop === 'country') return t('agent.carrier.stopCountry', { carrier: c.name });
  return t(c.cashStop === 'limit' ? 'agent.carrier.stopLimit' : 'agent.carrier.stopOverdue', { carrier: c.name, amount: money(c.youHold, c.currency) });
}

/** What the money for a carrier still needs — or null: the reference where it was paid straight, the cash handed over where no more may be held. */
function moneyBlock(c: CarrierMoney, f: Pick<AcceptForm, 'carrierPaid' | 'carrierReference'>, t: Translate): string | null {
  if (paidHow(c, f) === 'direct') return f.carrierReference.trim() ? null : t('agent.carrier.referenceFirst', { carrier: c.name });
  return c.cashStop ? t('agent.carrier.handOverFirst', { carrier: c.name }) : null;
}

/** 2026-12-26 — what a trip booked in the Send app still needs before it is taken in, or null: a carrier that stopped since takes nothing. */
export function bookedBlock(c: BookedCarrier | undefined, f: Pick<AcceptForm, 'carrierPaid' | 'carrierReference'>, t: Translate): string | null {
  if (!c) return null;
  return c.sells ? moneyBlock(c, f, t) : t('agent.carrier.stoppedTitle', { carrier: c.name });
}

/** …and what goes with taking it in: how the sender paid its carrier. Nothing for a parcel no carrier sold. */
export function bookedExtras(c: BookedCarrier | undefined, f: Pick<AcceptForm, 'carrierPaid' | 'carrierReference'>): { carrierPaid?: 'cash' | 'direct'; carrierReference?: string } {
  if (!c) return {};
  const paid = paidHow(c, f);
  return { carrierPaid: paid, ...(paid === 'direct' ? { carrierReference: f.carrierReference.trim() } : {}) };
}

/** What a parcel for a carrier still needs — or null. `price` is what the sender was told, null while it is not known. */
export function carrierBlock(carriers: CarrierChoice[] | undefined, f: Pick<AcceptForm, 'carrierEntityId' | 'carrierPaid' | 'carrierReference'>, price: number | null, online: boolean, t: Translate): string | null {
  if (!carriers) return null;
  if (!carriers.length) return t('agent.carrier.noneTitle');
  const c = carrierOf(carriers, f.carrierEntityId);
  if (!c) return t('agent.carrier.pickFirst');
  if (price == null) return t(online ? 'agent.carrier.priceComing' : 'agent.carrier.priceNeedsSignal');
  return moneyBlock(c, f, t);
}

/** What goes with the take-in: the carrier, how it was paid, and the payment's reference. */
export function carrierExtras(carriers: CarrierChoice[] | undefined, f: Pick<AcceptForm, 'carrierEntityId' | 'carrierPaid' | 'carrierReference'>): { carrierEntityId?: string; carrierPaid?: 'cash' | 'direct'; carrierReference?: string } {
  const c = carrierOf(carriers, f.carrierEntityId);
  if (!c) return {};
  const paid = paidHow(c, f);
  return { carrierEntityId: c.entityId, carrierPaid: paid, ...(paid === 'direct' ? { carrierReference: f.carrierReference.trim() } : {}) };
}

/** The sale as the label sheet says it, once it is taken in: whose cash the counter holds, or that it was paid straight. */
export interface SoldFor {
  name: string;
  price: number;
  currency: string;
  paid: 'cash' | 'direct';
}
export const soldSaid = (s: SoldFor, t: Translate): string => t(s.paid === 'direct' ? 'agent.carrier.soldDirect' : 'agent.carrier.soldCash', { carrier: s.name, amount: money(s.price, s.currency) });
