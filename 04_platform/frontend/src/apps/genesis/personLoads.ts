import type { FiscalCard, FiscalCodeBody } from '../../shared/fiscal-codes';
import type { SbgClient } from '../../lib/sbg';
import type { MessageKey } from '../../shared/i18n';
import type { NowWith } from '../../shared/nowWith';
import type { LoadLateView, LoadPhotoView } from '../../shared/LoadContact';
import type { UntakenView } from '../../shared/UntakenLoad';
import { EMPTY_WORK, workBlocker, workBody, type LoadWorkForm, type LoadWorkView } from '../../shared/loadWork';
import { defaultReaderLanguage } from '../../shared/readerLanguage';
import { haversineKm } from '../../shared/geo';
import { emptyLine, linesBody, linesGap, totalsOf, type PackageLineForm, type PackingView } from '../../shared/packageLines';
import type { Marking } from '../../shared/LoadLabels';

/**
 * 2026-11-13 — A PERSON POSTS A LOAD (unusual loads, U5; part 3a): something too big for a shop, posted for drivers to name a
 * price on, and the person chooses one. Where SeeBuyGet only matches, the person pays the driver directly; where a company of
 * ours takes the money, the server says paying up front is coming. The form here, the request, and the person's own loads.
 */
export interface Place {
  label: string;
  pin: { lat: number; lng: number } | null;
}

export interface PersonLoadForm {
  description: string;
  /** 2026-12-24 — what it is made of, a line for each kind of package: how many, the weight of one, its size. One thing is one line. */
  lines: PackageLineForm[];
  /**
   * 2026-12-22 — CMR box 1: the sender's name and address for this load (the owner: "It could read from there and ask for
   * confirmation if it is the right sender address or edit it specific for the form"). Filled from their Settings; changed here
   * for this load only, never written back to their Settings.
   */
  senderName: string;
  senderAddress: string;
  /** They said these are right for this load: one tap on the ones from their Settings, or typing their own. */
  senderConfirmed: boolean;
  from: Place;
  to: Place;
  contactPhone: string;
  note: string;
  work: LoadWorkForm;
  /** 2026-11-15 — who receives it, if not the person: their code reaches them in the Send app or by email (plan R2). */
  receiverName: string;
  receiverPhone: string;
  receiverEmail: string;
  /** 2026-11-27 — the language they read; empty: the sender's own (shared/readerLanguage.tsx). */
  receiverLanguage?: string;
  /** 2026-11-24 — when they pay, where the country lets them choose (route plan part 9): '' is the country's own way. */
  payWay: '' | LoadPayWay;
}

/** 2026-11-24 — when a person pays for a load: to the driver at pickup, or now, held until delivery; how is the country's. */
export type LoadPayWay = 'at_pickup' | 'held';
/** What the server says a pickup's country allows: one or both of those, or paying the driver directly. */
export type LoadPayWays = Array<LoadPayWay | 'direct'>;

/** Whether the person is asked when they pay: only where the country offers both. */
export function choosesPayWay(ways: LoadPayWays | null | undefined): boolean {
  return Boolean(ways?.includes('at_pickup') && ways.includes('held'));
}

export const EMPTY_PERSON_LOAD = (phone = '', kg = ''): PersonLoadForm => ({ description: '', lines: [emptyLine('piece', kg)], senderName: '', senderAddress: '', senderConfirmed: false, from: { label: '', pin: null }, to: { label: '', pin: null }, contactPhone: phone, note: '', work: EMPTY_WORK, receiverName: '', receiverPhone: '', receiverEmail: '', payWay: '' });

/** What still needs saying, in the order the form asks it — or null. */
export function personLoadBlocker(f: PersonLoadForm): MessageKey | null {
  if (f.description.trim().length < 3) return 'send.load.needWhat';
  const packing = linesGap(f.lines);
  if (packing) return packing;
  if (totalsOf(f.lines).weightKg > 40000) return 'send.load.needKg';
  if (!f.from.pin || f.from.label.trim().length < 2) return 'send.load.needFrom';
  if (!f.to.pin || f.to.label.trim().length < 2) return 'send.load.needTo';
  if (!f.contactPhone.trim()) return 'send.load.needPhone';
  // CMR Art. 6(1)(b): the note names the sender and its address.
  if (!f.senderName.trim() || f.senderAddress.trim().length < 3) return 'send.load.needSender';
  if (!f.senderConfirmed) return 'send.load.needSenderConfirm';
  if (f.receiverEmail.trim() && !/^\S+@\S+\.\S+$/.test(f.receiverEmail.trim())) return 'send.load.needEmail';
  return workBlocker(f.work);
}

/** 2026-12-27 — further than this, as the crow flies, goods go by ship or by plane: no driver takes a load that far by road. */
export const FAR_BY_ROAD_KM = 4000;

/** How far it goes, in whole hundreds of kilometres, where that is further than a load goes by road — or null. */
export function farByRoad(f: Pick<PersonLoadForm, 'from' | 'to'>): number | null {
  if (!f.from.pin || !f.to.pin) return null;
  const km = haversineKm(f.from.pin, f.to.pin);
  return km > FAR_BY_ROAD_KM ? Math.round(km / 100) * 100 : null;
}

/** The request: only what was said. A person names no rate — the server makes it negotiated. */
export function personLoadBody(f: PersonLoadForm) {
  const work = workBody(f.work);
  return {
    description: f.description.trim(),
    // 2026-12-24 — how many and how heavy together are the lines' own sum: worked out, never asked beside them.
    weightKg: totalsOf(f.lines).weightKg,
    packageLines: linesBody(f.lines),
    // 2026-12-22 — CMR box 1, as they confirmed it for this load.
    ...(f.senderName.trim() && f.senderAddress.trim() ? { sender: { name: f.senderName.trim(), address: f.senderAddress.trim() } } : {}),
    pickupLabel: f.from.label.trim(),
    pickupLocation: f.from.pin!,
    destLabel: f.to.label.trim(),
    destLocation: f.to.pin!,
    contactPhone: f.contactPhone.trim(),
    ...(f.payWay ? { payWay: f.payWay } : {}),
    ...(f.note.trim() ? { instructions: f.note.trim() } : {}),
    // 2026-11-15 — who receives it (plan R2): on their number they see it and its code in the Send app; else by email.
    ...(f.receiverPhone.trim() ? { buyerMobile: f.receiverPhone.trim() } : {}),
    ...(f.receiverEmail.trim() ? { receiverEmail: f.receiverEmail.trim(), receiverLanguage: f.receiverLanguage || defaultReaderLanguage() } : {}),
    ...(f.receiverName.trim() ? { receiverName: f.receiverName.trim() } : {}),
    ...(work ? { work } : {}),
  };
}

/** One of the person's loads, as the posted list says it. */
export interface PersonLoadRow extends PackingView {
  freightId: string;
  code: string;
  /** 2026-12-27 — its public tracking code: shown on its card, and passed on as a link. */
  trackingKey?: string;
  description: string;
  destLabel: string;
  status: string;
  commitMode?: string;
  currency?: string;
  openProposals?: number;
  work?: LoadWorkView;
  /** 2026-11-13 — paid first to SeeBuyGet and held until delivery (part 3b); its delivery code; a price being paid. */
  escrow?: boolean;
  /** 2026-11-24 — whether paying for it asks a phone number (M-Pesa rings one; a payment page needs none). */
  payNeedsPhone?: boolean;
  deliveryCode?: string;
  /** 2026-11-15 — they said it arrived: the driver may deliver without the code. */
  arrivedSaid?: boolean;
  /** 2026-11-16 — the email with the code to the receiver came back: to where, and when. */
  codeMailBounced?: { to: string; at: string };
  awaitingPayment?: string;
  /** 2026-11-15 — delivered: the driver's pay held until, whether a problem can still be reported, what was decided. */
  heldUntil?: string;
  canReport?: boolean;
  reported?: boolean;
  holdWords?: string;
  /** 2026-11-15 — who has it now: the company carrying it and its vehicle; taken, not picked up yet (plan R1). */
  nowWith?: NowWith;
  /** 2026-11-23 — taken over or delivered in Romania or Bulgaria: its UIT or UTN, or the word that none is needed. */
  fiscalCodes?: FiscalCard[];
  fiscalCompliance?: import('../../shared/fiscal-codes').FiscalCompliance;
  /** 2026-12-09 — S7: made without the sender's word: given here in one tap before the driver takes the load over. */
  fiscalWordAwaited?: boolean;
  /** 2026-12-22 — our label on each package, as they chose; and whether that may still change (until the goods are taken over). */
  labelled?: boolean;
  labelsOpen?: boolean;
  /** 2026-12-24 — how its packages are told apart, and the name to write on them, where the load names its receiver. */
  marking?: Marking;
  receiverNamed?: string;
  /** 2026-12-23 — the photographs its note names, whether its driver can be written to, and that it is later than it should be. */
  photos?: LoadPhotoView[];
  canMessage?: boolean;
  late?: LoadLateView;
  /** 2026-12-29 — no driver took it, and it stood there too long: what can be changed; and whether it can be taken back. */
  untaken?: UntakenView;
  canCancel?: boolean;
  scheduledPickupAt?: string;
  maxSpend?: number;
  /** When it is expected: by its drive in one country, or past its border. */
  arrival?: { expectedAt?: string };
  crossing?: { expectedAt?: string };
}

/** A driver's price on it, and the person's price back where they gave one. */
export interface LoadOffer {
  proposalId: string;
  price: number;
  note?: string;
  status: string;
  counter?: { price: number; note?: string };
  /** What the person pays for it, all in (a load paid first), and whether the driver took their price back. */
  charge?: number;
  counterTaken?: string;
}

/** The person's payment for a load paid first. */
export interface LoadPaymentView {
  state: 'awaiting' | 'paid' | 'lapsed' | 'refunded' | 'delivered' | 'reversed';
  amount: number;
  currency: string;
  price: number;
  until: string;
  phoneMasked?: string;
  /** 2026-11-24 — the page to pay on, where the country's way has one (iDEAL in the Netherlands). */
  link?: string;
  instructions?: string;
  reference?: string;
  pushed?: boolean;
  owedBack?: number;
  /** 2026-11-25 — where it goes back: the account paid from (through Mollie), or the number paid from, with the next payout. */
  backTo?: 'account' | 'number';
}

export function personLoadApi(sbg: SbgClient) {
  return {
    post: (body: ReturnType<typeof personLoadBody>) => sbg.request((c) => c.POST('/v1/sbg/dispatch/freight', { body: body as never })),
    mine: (older?: boolean) => sbg.request((c) => c.GET('/v1/sbg/dispatch/posted', older ? { params: { query: { older: '1' as const } } } : {})),
    /** 2026-11-23 — a new UIT or UTN for a load, or the word that none is needed. */
    fiscalCodes: (freightId: string, body: { ro?: FiscalCodeBody; bg?: FiscalCodeBody; indemnity?: true }) => sbg.request((c) => c.POST('/v1/sbg/dispatch/freight/{id}/fiscal-codes', { params: { path: { id: freightId } }, body: body as never })),
    offers: (freightId: string) => sbg.request((c) => c.GET('/v1/sbg/dispatch/freight/{id}/proposals', { params: { path: { id: freightId } } })),
    accept: (proposalId: string) => sbg.request((c) => c.POST('/v1/sbg/dispatch/proposals/{id}/accept', { params: { path: { id: proposalId } } })),
    decline: (proposalId: string) => sbg.request((c) => c.POST('/v1/sbg/dispatch/proposals/{id}/decline', { params: { path: { id: proposalId } } })),
    counter: (proposalId: string, price: number) => sbg.request((c) => c.POST('/v1/sbg/dispatch/proposals/{id}/counter', { params: { path: { id: proposalId } }, body: { price } })),
    // 2026-11-13 — a load paid first (part 3b): pay to accept, read the payment, say it arrived.
    pay: (freightId: string, proposalId: string, phone?: string) => sbg.request((c) => c.POST('/v1/sbg/dispatch/freight/{id}/pay', { params: { path: { id: freightId } }, body: { proposalId, ...(phone ? { phone } : {}) } })),
    /** 2026-11-24 — when a person may pay for a load picked up at a pin (route plan part 9). */
    payWays: (pin: { lat: number; lng: number }) => sbg.request((c) => c.GET('/v1/sbg/dispatch/freight/pay-ways', { params: { query: { lat: String(pin.lat), lng: String(pin.lng) } } })),
    payment: (freightId: string) => sbg.request((c) => c.GET('/v1/sbg/dispatch/freight/{id}/payment', { params: { path: { id: freightId } } })),
    arrived: (freightId: string) => sbg.request((c) => c.POST('/v1/sbg/dispatch/freight/{id}/arrived', { params: { path: { id: freightId } }, body: { spokeToReceiver: true } })),
    /** 2026-11-16 — the code email to the receiver came back: send the code to another address. */
    receiverEmail: (freightId: string, email: string) => sbg.request((c) => c.POST('/v1/sbg/dispatch/freight/{id}/receiver-email', { params: { path: { id: freightId } }, body: { email } })),
  };
}
