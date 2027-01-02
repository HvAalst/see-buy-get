import { assertSiteTakes, scaleCounts, weightDiffers } from './site-tools';
import { formerlyOf } from './former-names';
import { Injectable, Logger, OnApplicationBootstrap, Optional } from '@nestjs/common';
import { GlosError } from '../../foundation/http/glos-error';
import { randomBytes } from 'crypto';
import { PartnerLedgerService } from './partner-ledger.service';
import { testMoneyCounts } from './test-money';
import { PaymentHubService, viewOf as hubViewOf } from '../../foundation/payment-hub/payment-hub.service';
import type { HubPaymentView } from '../../foundation/payment-hub/hub.types';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { FxService } from '../../foundation/money/fx.service';
import { hashPhone } from '../../foundation/identity/phone';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { LedgerService } from '../../foundation/ledger/ledger.service';
import { DidService } from '../../foundation/did/did.service';
import { AgentService } from './agent.service';
import { PresenceService } from '../../foundation/presence/presence.service';
import { catalogueEntry, isKnownCurrency } from '../../foundation/countries/catalogue';
import { WalletGateService } from './wallet-gate.service';
import { CorridorService } from './corridor.service';
import { ShelfService } from './shelf.service';
import { FleetService } from './fleet.service';
import type { Amounts } from './amounts';
import { counterCashOn, returnToSenderOn, senderPaysHoldingOn } from './country-checklist';
import type { CounterPayDoor, CounterPayFor, CounterPayOffer, PaidAtCounter } from './counter-pay.types';
import { DEFAULT_TAX_LABEL, LABEL_TZ_OFFSET_MIN, LABOUR_FEE, NETWORK_CURRENCY, NOT_SEEN_H, OTP_MAX_ATTEMPTS, PARCEL_LATE_GRACE_H, SIZE_TRANSPORT_FACTOR, SIZE_WEIGHT_KG, UNCOLLECTED_H, VOID_WINDOW_MS, WHOLESALE, classifySize, coverFor, holdingFeeFor, taxOn, withPlatformFee } from './pudo.config';
import { EntityService } from '../../foundation/entity/entity.service';
import type { ResolvedTax } from '../../foundation/entity/entity.types';
import { capSaid, standingOf, unseenStanding, type CustodyStanding } from './custody-cap';
import { DriverService, idUnseen } from './driver.service';
import { SecurityDeclarationService } from './security-declaration.service';
import { RiskRegisterService } from './risk-register.service';
import { Agent, Birthplace, HandoverManifest, ConsumerParcelView, type ConsumerPaid, type ConsumerPaymentRow, RunningLate, CustodyKind, CustodyLeg, DisputeDecision, DisputeOrigin, DisputeOutcomeView, Parcel, ParcelDirection, ParcelWeightFound, ParcelScan, ParcelSize, ParcelStatus, PaymentMode, PaidOnline, PhygitalLabel, ShippingPolicy, LOSABLE_STATUSES, isCollectable, type WaitingTerms, JourneyPlan, CustomsDeclaration, ParcelBorder, inCustoms, abroadAsideAt, COUNTER_REFUSAL_REASONS, type CounterRefusalReason } from './pudo.types';
import { stampLastLeg } from './last-leg';
import type { PublicWay } from './parcel-way';
import { foundNoteOf, scanNoteOf, scanShown, type ScanShown } from './load-shown';
import { currencyForJurisdiction } from '../../foundation/money/currency';
import { BORDER_HOLD_DAYS, HOLDING_FEE_MAX_DAYS } from './pudo.config';
import { VendorService } from './vendor.service';
import { VehicleService } from './vehicle.service';
import { MediaService } from './media.service';
import { CargoService } from './cargo.service';
import { CargoNature } from './cargo.types';
import { requireNoGoodsWithOwnRules } from './country';
import { declareFor } from './customs';
import type { ShipmentQuote } from './routing.service';
import type { BookedRoute } from './border-routes.types';
import { paginate, textMatch, toCsv, withinDates, type Page } from './query';
import { PersonService } from './person.service';
import { isFor, readerOf, waitsAt, type Addressed, type Reader } from './addressed-to';
import { handedAt, whenSeen, type Step } from './observed-at';
import { FINDING_WORDS, whereSaid, type UnitHold } from './tamper.types';
import { parcelLabelZpl } from './parcel-label';
import { OurGlnBook } from './our-gln.book';
import { ShipperCodesService, vendorCoder } from './shipper-codes.service';
import { DropOffHoldService } from './drop-off-hold.service';
import type { OffPlanSaid, RouteKeeper } from './route-plan.types';
import { haversineKm } from './geo';

const LABEL_MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * The creation date as printed on a label — "13 Aug 2026", shifted to the network's operating offset so
 * a parcel minted just after midnight locally does not print yesterday's date. Date only: the point is
 * "how long has this box been here", which a time would only clutter. An unparseable/missing stamp
 * prints nothing rather than the word "Invalid" on a customer's parcel.
 */
/** Once a parcel reaches one of these it can never be released again, so its code stops being shown. */
import type { NowWithView } from './now-with.types';

const TERMINAL_STATUSES = new Set<ParcelStatus>(['Delivered', 'Disputed', 'Voided']);

/**
 * A peer-send release code: 4 digits, because it is read over a phone call and typed at a counter by
 * people who may not read well. Short is only safe because the attempt budget burns it after
 * OTP_MAX_ATTEMPTS — guessing, not brute force, is the threat it has to survive.
 */
export function releaseOtp(): string {
  return String(Math.floor((parseInt(randomBytes(2).toString('hex'), 16) / 65536) * 9000 + 1000));
}

export function labelDate(iso?: string): string {
  const t = iso ? new Date(iso).getTime() : NaN;
  if (!Number.isFinite(t)) return '';
  const d = new Date(t + LABEL_TZ_OFFSET_MIN * 60_000);
  return `${d.getUTCDate()} ${LABEL_MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** The vendor shipment-register query (R0) — mirrors VendorOrdersQueryDto, all optional. */
export interface VendorOrdersQuery {
  q?: string;
  status?: string;
  pudo?: string;
  from?: string;
  to?: string;
  paid?: 'paid' | 'unpaid';
  sort?: 'newest' | 'oldest' | 'cost_desc' | 'cost_asc';
  limit?: string;
  offset?: string;
  /** 2026-11-29 — with the archived ones (finished more than 60 days ago) too. */
  older?: string;
}

/** One row of the vendor shipment register — the list projection, now carrying the DID, buyer + products. */
export interface VendorOrderRow {
  parcelId: string;
  /** Round 35 — held under the tamper protocol. */
  held?: UnitHold;
  did?: string;
  externalOrderId?: string;
  status: ParcelStatus;
  paidStatus?: 'unpaid' | 'ParcelPaid';
  buyer: string; // the buyer's mobile (the vendor's own customer, provided at checkout)
  buyerEmail?: string;
  products: string; // item names, human-readable ("Ankara shirt ×2, Kitenge scarf")
  destZone: string;
  destAgentDid?: string;
  size: ParcelSize;
  shipmentCost?: number;
  buyerCharge?: number;
  currency: string; // what those two amounts ARE — the selling sister's money, not the network's
  routeMode?: 'flexible' | 'locked';
  collectionCode?: string;
  trackingKey?: string;
  binSlot?: string;
  createdAt: string;
  /** Called off at a hub (2026-10-27): the parcel bringing it back. */
  returnParcelId?: string;
  /** The parcel bringing back one called off at a hub: that one, which the store collects again at the shop it handed it in at. */
  returnOf?: string;
  /** Called off at a hub and going to the store's own door as a load: that load's code. */
  returnLoadCode?: string;
}

/**
 * Store-wide shipment counts for the console header — computed over the WHOLE store, never a filtered
 * page. The register list is paginated and filterable, so the "N unpaid — top up" nudge and the spoken
 * summary MUST come from here, not from the visible page, or filtering to (say) Delivered would report
 * zero unpaid and hide unreleased labels.
 */
export interface VendorOrderStats {
  total: number;
  unpaid: number; // paidStatus !== 'ParcelPaid' — labels still waiting on the balance
  active: number; // still moving: not yet Delivered, not Voided
}

/** Count a vendor's parcels store-wide (PURE — the owner scope is applied by the caller via list({vendorId})). */
export function vendorOrderStatsOf(rows: Parcel[]): VendorOrderStats {
  let unpaid = 0;
  let active = 0;
  for (const p of rows) {
    if (p.paidStatus !== 'ParcelPaid') unpaid += 1;
    if (p.status !== 'Delivered' && p.status !== 'Voided') active += 1;
  }
  return { total: rows.length, unpaid, active };
}

/**
 * 2026-11-23 — what a parcel keeps of the road route it is sold on: the route, its central hub and its fleet, as they stood (step 3b).
 * 2026-12-09 — …and the route's price card it was priced at (per size, at the ends), so a parcel weighed at its counter or moved
 * within its sending country is priced from it again, whatever has become of the route since (F1, RoutingService.bookedRoadOf).
 */
function roadKeptOf(quote: Pick<ShipmentQuote, 'byRoad' | 'roadCard'>): Pick<Parcel, 'roadRoute' | 'roadCard'> {
  if (!quote.byRoad) return {};
  const c = quote.roadCard;
  return { roadRoute: { ...quote.byRoad }, ...(c?.prices ? { roadCard: { prices: { ...c.prices }, ...(c.ends ? { ends: { from: { ...c.ends.from }, to: { ...c.ends.to } } } : {}) } } : {}) };
}

/** 2026-11-08 — what a parcel's price was made of on its country's price card, where one priced it (zone pricing, step 3). */
function zoneStampOf(quote: ShipmentQuote): Pick<Parcel, 'zonePrice'> {
  const z = quote.zone;
  return z ? { zonePrice: { cardVersion: z.version, zoneMapVersion: z.zoneMapVersion, from: z.from, to: z.to, band: z.band, billableKg: z.billableKg, amount: z.amount, lines: z.lines.map((l) => ({ ...l })), ...(z.plannedCost != null ? { plannedCost: z.plannedCost } : {}) } } : {};
}

/** Each stop's own fee as the parcel is sold, in its own money (Parcel.stopFees): what a hub is paid at its sort. */
/**
 * 2026-11-13 — THE PRICE A PERSON'S SEND IS STAMPED WITH, from its quote (always the locked leg — see createConsumerSend): at
 * booking, and again at the counter where a scale that counts weighs it (site-tools.ts, T2). One place, so the two never drift.
 */
function peerSendPriceOf(quote: ShipmentQuote): Partial<Parcel> {
  const routeMode = 'locked' as const;
  const chosen = quote.locked;
  return {
    routeMode,
    routeKm: quote.totalKm,
    lockedPerKm: quote.perKm.min,
    nodeFees: quote.nodeFees,
    stopFees: stopFeesOf(quote),
    ...passOnFeesOf(quote),
    ...zoneStampOf(quote),
    transportCost: chosen.transport,
    platformFee: Math.round((chosen.total - chosen.base) * 100) / 100,
    platformFeePct: quote.platformFeePct, // the rate quoted, locked to this parcel
    // …and what that rate was MADE of, for the same reason: a knob turned tomorrow must not rewrite
    // why a shipment sold today was priced as it was.
    rateStack: { costOfRiskPct: quote.rates.costOfRiskPct, profitOnRiskPct: quote.rates.profitOnRiskPct, marginPct: quote.rates.marginPct },
    // …and the size factor the transport was quoted at, for exactly the same reason. It is a network
    // constant today, but it is one somebody will retune — and the flexible rebate RE-COMPUTES this
    // parcel's real cost at delivery. Unstamped, retuning it would silently re-price every parcel
    // already sold and in the air, which is the one thing this whole block exists to prevent.
    transportFactor: quote.transportFactor,
    // …and the tax, which is stamped for a reason the knobs above do not have: a rate is changed by a
    // government on a date, and every sale before it was correctly taxed at the old one. Recomputing
    // from today's rate would restate history that the authority itself does not restate.
    taxPct: quote.tax.ratePct,
    taxLabel: quote.tax.label,
    shipmentTax: chosen.tax,
    // …and the cover inside the platform fee. Stamped for the same reason and one more: a refund must
    // release exactly what the billing set aside, and a knob turned in between must not change that.
    shipmentProvision: chosen.provision,
    currency: quote.currency, // the cash the shop will take at the counter is in a named money
    fx: quote.fx,
    sellerEntityId: quote.sellerEntityId,
    // GROSS — the price the sender was shown (the Send app shows `locked.gross`) and the cash the counter collects.
    // It was `total`, the price BEFORE tax, while the charge below takes the tax out of it: with a rate set, the sender
    // paid the tax short and the company owed the authority money it never collected (found 2026-10-18, building eTIMS).
    shipmentCost: chosen.gross,
    ceilingCost: quote.flexible.gross, // the money HELD, so gross — the rebate gives back the same kind
    ceilingTax: quote.flexible.tax,
    ceilingProvision: quote.flexible.provision, // …and the tax within it, so the rebate can un-owe exactly what was owed
  };
}

/** 2026-11-19 — whether a parcel abroad clears where it is said to: at its arrival warehouse, or in its arrival country (step 4). */
/** 2026-12-12 — the clearing agent's company, where an agent recorded customs' decision (part 8). */
function agentOf(hub: { mdpId: string; name: string } | { country: string; name: string; entityId?: string }): { byEntityId?: string } {
  return 'entityId' in hub && hub.entityId ? { byEntityId: hub.entityId } : {};
}

function clearsHere(b: NonNullable<Parcel['border']>, where: { mdpId: string; name: string } | { country: string; name: string }): boolean {
  return 'mdpId' in where ? b.arrival.mdpId === where.mdpId : b.to === where.country;
}

/** 2026-11-19 — a parcel abroad as its sender and receiver read it (step 3). */
function abroadViewOf(p: Parcel): NonNullable<ConsumerParcelView['abroad']> {
  const b = p.border!;
  const c = b.clearance;
  const stage = c?.decision?.choice === 'give_up' ? 'given_up' : !b.arrived ? 'on_way' : !c ? 'customs' : inCustoms(p) ? 'held' : 'released';
  // Not paid in time, and not given up: its sender may name someone else there (once), or give it up (D19).
  const choices: Array<'someone_else' | 'give_up'> | undefined = c?.lapsedAt && stage === 'held' ? (c.decision ? ['give_up'] : ['someone_else', 'give_up']) : undefined;
  return {
    to: b.to,
    stage,
    ...(choices ? { choices } : {}),
    ...(c?.decision ? { decision: c.decision.choice } : {}),
    ...(stage === 'held' && c ? { held: { amount: c.amount ?? 0, currency: c.currency ?? '', reference: c.reference ?? '', ...(c.payee ? { payee: c.payee } : {}), ...(c.payBy ? { payBy: c.payBy } : {}), ...(c.lapsedAt ? { lapsed: true } : {}) } } : {}),
    ...(b.due ? { due: { amount: b.due.total, currency: b.due.currency, paid: Boolean(p.payAtCollection?.paidAt) } } : {}),
  };
}

function stopFeesOf(quote: ShipmentQuote): NonNullable<Parcel['stopFees']> {
  return quote.nodes.map((n) => ({ type: n.type, id: n.id, fee: n.nativeFee, currency: n.currency }));
}

/** 2026-12-15 — each hub on the way at its own pass-on fee as the parcel is sold, and the parcel's share of it in the price (E4). */
function passOnFeesOf(quote: ShipmentQuote): Pick<Parcel, 'passOnFees'> {
  return quote.passOn?.length ? { passOnFees: quote.passOn.map((p) => ({ id: p.id, perBag: p.perBag, share: p.nativeFee, currency: p.currency })) } : {};
}

/** Products as a human string: "Ankara shirt ×2, Kitenge scarf". */
function vendorProducts(p: Parcel): string {
  return (p.items ?? []).map((i) => (i.qty > 1 ? `${i.name} ×${i.qty}` : i.name)).join(', ');
}

function vendorOrderSort(sort?: VendorOrdersQuery['sort']): (a: Parcel, b: Parcel) => number {
  switch (sort) {
    case 'oldest':
      return (a, b) => a.acceptedAt.localeCompare(b.acceptedAt);
    case 'cost_desc':
      return (a, b) => (b.shipmentCost ?? 0) - (a.shipmentCost ?? 0);
    case 'cost_asc':
      return (a, b) => (a.shipmentCost ?? 0) - (b.shipmentCost ?? 0);
    default:
      return (a, b) => b.acceptedAt.localeCompare(a.acceptedAt); // newest first
  }
}

/**
 * Filter + search + sort a vendor's parcels for the register (PURE — the owner scope is applied by the
 * caller via list({vendorId})). Search `q` is a case-insensitive substring over the order-ref, DID,
 * sticker id, tracking key, buyer mobile/email, destination zone and product names.
 */
export function filterVendorParcels(rows: Parcel[], q: VendorOrdersQuery): Parcel[] {
  let out = rows;
  if (q.status) out = out.filter((p) => p.status === q.status);
  if (q.pudo) out = out.filter((p) => p.destAgentDid === q.pudo);
  if (q.paid) out = out.filter((p) => (q.paid === 'paid' ? p.paidStatus === 'ParcelPaid' : p.paidStatus !== 'ParcelPaid'));
  if (q.from || q.to) out = out.filter((p) => withinDates(p.acceptedAt, q.from, q.to));
  if (q.q) {
    out = out.filter((p) =>
      textMatch([p.parcelId, p.did, p.externalOrderId, p.trackingKey, p.receiverMobile, p.buyerEmail, p.destZone, ...(p.items?.map((i) => i.name) ?? [])], q.q),
    );
  }
  return [...out].sort(vendorOrderSort(q.sort));
}

/**
 * What a parcel's money IS — the currency it was quoted and will be billed in.
 *
 * The SELLING sister's, stamped at mint. A parcel written before prices named their unit was necessarily
 * in this deployment's own currency, because there was only one; defaulting on READ keeps the old rows and
 * the new ones answering the same question, exactly as a site's country does.
 */
export function parcelCurrency(p: Parcel): string {
  return p.currency ?? NETWORK_CURRENCY;
}

/**
 * Whether the company that carried this parcel PAYS A CLAIM FROM ITS OWN BOOKS — which it does only where it has
 * stated cover, stamped on the parcel when it was made. Where it has not, nobody of ours has anything to decide on
 * a reported problem: it ends in the damage claim report and nothing else.
 */
export function paysItself(p: Pick<Parcel, 'coverLimit'>): boolean {
  return p.coverLimit != null && p.coverLimit > 0;
}

/** What is written on a case that closed itself with the report. Never shown as somebody's reasoning: nobody reasoned. */
/** One parcel has one report. Said to whoever reports a second time on a parcel whose first report is already made. */
export const ALREADY_REPORTED = 'A problem was already reported on this parcel, and its damage claim report was made then. One parcel has one report: pass that one on, and tell whoever you pass it to what you have found since.';

export const REPORT_ONLY_NOTE = 'No company of the network decides a claim on this parcel or pays one. A damage claim report was made from the record.';

/**
 * How a parcel's dispute ended, for the people on it — or nothing while it is open or there never was one.
 * The decision and the reason given; the award and who it goes to. Nothing of who decided it (a name inside
 * the network), of how it was funded, or of what the receiver wrote.
 */
export function disputeOutcomeOf(p: Parcel): DisputeOutcomeView | undefined {
  const d = p.dispute;
  if (!d || d.state !== 'resolved' || !d.decision || !d.decidedAt) return undefined;
  const award = d.award ?? 0;
  return {
    origin: d.origin,
    decision: d.decision,
    note: d.note ?? '',
    decidedAt: d.decidedAt,
    ...(award > 0 ? { award, currency: d.currency ?? parcelCurrency(p), paidTo: d.paidTo?.kind === 'vendor' ? ('store' as const) : ('sender' as const) } : {}),
  };
}

/** Project a Parcel to a register row (adds the DID, buyer + product names the raw list lacked). */
/**
 * The DETAIL a store gets for one of its own orders: the list row, plus everything about that sale it is
 * entitled to reconcile — and nothing about how the price was built.
 */
export interface VendorOrderDetail extends VendorOrderRow {
  /** 2026-11-13 — weighed later at a hub, unlike what the store said, and its answer. */
  weightFound?: ParcelWeightFound;
  /** Round 29 — its SSCC, under the store's GS1 prefix: given once it was paid, printed on its label. */
  sscc?: string;
  /** The damage claim report made when a problem was reported on this order: the store reads it at `GET parcels/:id/damage-report`. */
  damageReport?: { number: string };
  originAgentDid?: string;
  buyerMobile?: string;
  subtotal?: number;
  contentPhotoRef?: string;
  items?: Parcel['items'];
  /** Its steps: when, what and the note — never who took one (load-shown.ts scanShown). */
  scans?: ScanShown[];
  /** The ONE platform fee line, and the rate it was charged at. Never the three layers inside it. */
  platformFee?: number;
  platformFeePct?: number;
  shipmentTax?: number;
  taxPct?: number;
  taxLabel?: string;
  declaredValue?: number;
  coverLimit?: number;
  shipmentPremium?: number;
  /** Operator-only markers are absent by construction here, not deleted: see vendorOrderDetailOf. */
}

/**
 * ONE order, as the store that sold it may read it — PICKED, never the stored parcel.
 *
 * Two fields are the reason this changed shape: `rateStack` and `shipmentProvision`. They are the
 * sister's three rate layers and the slice of them set aside against claims, and the decision has always
 * been that a merchant sees ONE platform fee while the split stays internal. `provision / base` IS the
 * cost-of-risk rate, so publishing the money publishes the rate by division — the same defect the public
 * quote had, on the other side of the network.
 *
 * What a merchant DOES get is everything about their own sale: what they were charged, the fee inside it,
 * the tax and what it is called, the cover they bought, their own customer's details and the parcel's
 * journey. More than the list gives, because this is the screen where a store reconciles one order.
 */
export function vendorOrderDetailOf(p: Parcel, say: SayWhy = inEnglish): VendorOrderDetail {
  return {
    ...vendorOrderRowOf(p),
    originAgentDid: p.originAgentDid,
    buyerMobile: p.receiverMobile,
    subtotal: p.subtotal,
    contentPhotoRef: p.contentPhotoRef,
    items: p.items,
    ...(p.sscc ? { sscc: p.sscc } : {}),
    // 2026-12-08 — the journey, never who took each step: a shop's, driver's or hub's id, or the name of the SeeBuyGet staff who
    // called it off, gave it a new code or released it from a hold. No store screen reads it; the store's API gets the same.
    scans: p.scans.map((s) => scanShown(s, say)),
    // The one fee line, and the rate it was charged at — a business partner reconciling their books is
    // owed our take. Stripe and Shopify show theirs, and hiding it reads as evasive.
    platformFee: p.platformFee,
    platformFeePct: p.platformFeePct,
    // Tax is the customer's own money and they are entitled to see it named.
    shipmentTax: p.shipmentTax,
    taxPct: p.taxPct,
    taxLabel: p.taxLabel,
    // The cover they bought, which is what an upheld damage award is checked against.
    declaredValue: p.declaredValue,
    coverLimit: p.coverLimit,
    shipmentPremium: p.shipmentPremium,
    ...(p.dispute || p.lost ? { damageReport: { number: `DCR-${p.parcelId}` } } : {}),
    // 2026-11-13 — weighed later at a hub, unlike what the store said, and its answer (site tools, T2).
    ...(p.weightFound ? { weightFound: p.weightFound } : {}),
  };
}

export function vendorOrderRowOf(p: Parcel): VendorOrderRow {
  return {
    parcelId: p.parcelId,
    did: p.did,
    externalOrderId: p.externalOrderId,
    status: p.status,
    paidStatus: p.paidStatus,
    buyer: p.receiverMobile,
    buyerEmail: p.buyerEmail,
    products: vendorProducts(p),
    destZone: p.destZone,
    destAgentDid: p.destAgentDid,
    size: p.size,
    shipmentCost: p.shipmentCost,
    buyerCharge: p.buyerCharge,
    currency: parcelCurrency(p),
    routeMode: p.routeMode,
    collectionCode: p.collectionCode,
    trackingKey: p.trackingKey,
    binSlot: p.binSlot,
    createdAt: p.acceptedAt,
    // Round 35 — held under the tamper protocol: the store whose goods they are sees what was found, where, since when.
    ...(p.held ? { held: p.held } : {}),
    // Called off at a hub: the two parcels read as one story — the one coming back, and the one it brings back.
    ...(p.returnParcelId ? { returnParcelId: p.returnParcelId } : {}),
    ...(p.returnOf ? { returnOf: p.returnOf.parcelId } : {}),
    ...(p.returnLoad ? { returnLoadCode: p.returnLoad.code } : {}),
  };
}

/** Render matched parcels as the vendor's shipment CSV export. */
export function vendorOrdersToCsv(rows: Parcel[]): string {
  return toCsv(
    ['Order', 'Shipment DID', 'Buyer', 'Products', 'Status', 'Paid', 'Destination', 'Shipping cost', 'Buyer charge', 'Currency', 'Created'],
    // The currency is the PARCEL's, not the network's: a store selling out of another country bills in its
    // own sister's money, and an export that stamped every row 'KES' would be quietly wrong for that store.
    rows.map((p) => [p.externalOrderId ?? p.parcelId, p.did ?? '', p.receiverMobile, vendorProducts(p), p.status, p.paidStatus ?? '', p.destZone, p.shipmentCost ?? '', p.buyerCharge ?? '', parcelCurrency(p), p.acceptedAt]),
  );
}

/* ------------------------------- rate impact — what a margin change actually did ---------------------- */

/** One contiguous spell at a single margin rate: what it earned, and what it did to volume. */
export interface RateSpell {
  feePct: number;
  shipments: number;
  gross: number; // what customers were charged in total
  margin: number; // the sister's cut of it
  avgMargin: number; // per shipment — the easy half to predict
  from: string;
  to: string;
}

/**
 * Group priced shipments into contiguous SPELLS at each margin rate, in time order.
 *
 * Spells, not totals by rate: a network that goes 2% → 5% → 2% has three of them, and merging the two
 * 2% periods would hide exactly the comparison the view exists for. What a rate earned per parcel is
 * arithmetic anyone can do in their head; what it did to the NUMBER of parcels is the part that can only
 * be observed, and the part that decides whether the change was worth making.
 *
 * Walk-up cash parcels carry no margin (they are priced by the wholesale/retail spread, a different
 * product), so they are counted separately rather than diluting the rates they were never sold at.
 */
export function rateImpactOf(rows: Parcel[], homeEntityId: string, entityId: string): { spells: RateSpell[]; unpriced: number } {
  const mine = rows.filter((p) => (p.collectingEntityId ?? homeEntityId) === entityId);
  const priced = mine.filter((p) => p.platformFeePct != null && p.shipmentCost != null).sort((a, b) => a.acceptedAt.localeCompare(b.acceptedAt));
  const spells: RateSpell[] = [];
  for (const p of priced) {
    const pct = p.platformFeePct!;
    const last = spells[spells.length - 1];
    if (!last || last.feePct !== pct) {
      spells.push({ feePct: pct, shipments: 0, gross: 0, margin: 0, avgMargin: 0, from: p.acceptedAt, to: p.acceptedAt });
    }
    const spell = spells[spells.length - 1];
    spell.shipments += 1;
    spell.gross = Math.round((spell.gross + (p.shipmentCost ?? 0)) * 100) / 100;
    spell.margin = Math.round((spell.margin + (p.platformFee ?? 0)) * 100) / 100;
    spell.to = p.acceptedAt;
  }
  for (const s of spells) s.avgMargin = Math.round((s.margin / s.shipments) * 100) / 100;
  return { spells, unpriced: mine.length - priced.length };
}

/* ----------------------- agent parcel-history register (R4) — the parcels through a shop --------------- */

/** The AGENT register is about the shop's OWN handling, not the buyer — so it carries only parcel / route /
 *  status facts: no buyer PII, no collection code. A shop's parcels are those where it is the drop-off
 *  (origin) OR the collection point (dest). */
export interface AgentParcelsQuery {
  q?: string; // parcel id / shipment DID / tracking key / zone
  status?: string;
  role?: 'origin' | 'dest'; // took it IN (drop-off) vs handing it OUT (collection)
  from?: string; // ISO or YYYY-MM-DD (inclusive)
  to?: string;
  sort?: 'newest' | 'oldest';
  limit?: number | string;
  offset?: number | string;
  /** 2026-11-29 — with the archived ones (finished more than 60 days ago) too. */
  older?: string;
}

export interface AgentParcelRow {
  parcelId: string;
  did?: string;
  status: ParcelStatus;
  role: 'origin' | 'dest';
  originZone: string;
  destZone: string;
  size: ParcelSize;
  trackingKey?: string;
  createdAt: string;
  /** 2026-12-16 — a closed box dealt with under its country's rule: what was done, said in place of "Voided". */
  dealtWith?: ParcelScan['dealtWith'];
  /** 2026-12-17 — kept aboard its vehicle when the driver's shift ended, and still there (E13): why, and since when. */
  leftAboard?: { why: NonNullable<ParcelScan['leftAboard']>; at: string };
}

/* ------------------------------------------------ birthplace, custody, ownership (the parcel's own facts) */

/**
 * Where this parcel came into being — recorded since the birthplace slice, RECONSTRUCTED before it.
 *
 * The reconstruction is honest rather than clever: an older parcel names the shop that first held it, which
 * for a counter parcel IS where it was born, and for a store order is the nearest true thing we kept.
 */
export function birthplaceOf(p: Parcel): Birthplace | undefined {
  if (p.birthplace) return p.birthplace;
  if (p.originAgentDid) return { kind: p.vendorId ? 'store' : 'counter', atId: p.originAgentDid, label: p.originZone ?? 'origin', at: p.acceptedAt };
  return undefined;
}

/**
 * Who is holding it right now — the open custody leg.
 *
 * For a parcel written before custody was recorded, the answer is RECONSTRUCTED from its status and last
 * scan. That reconstruction is a reading, not a record: it says where the parcel was, and infers from that
 * who must have had it. Anything that needs proof (a damage claim) should say so when it is relying on it.
 */
/**
 * PLAN VERSUS WHAT HAPPENED, for a parcel that has arrived: was it ready by the time it was promised, how late if not,
 * and did it go through the shops and hubs it was planned through. Nothing for a parcel with no kept plan, or one not
 * yet ready to collect. `routeKept` is absent where the custody chain was never recorded (an older parcel).
 */
/** Where the network holds a parcel on its way, by its status: the shop it was handed in at, the road, a hub. */
const ON_ITS_WAY: Partial<Record<ParcelStatus, RunningLate['where']>> = { At_PUDO: 'shop', On_Bus: 'road', At_MDP: 'hub' };

/**
 * IS IT RUNNING LATE? Only while the network holds it on its way, and only against the promise KEPT when it was taken
 * in (`plan`) — never against an estimate worked out afresh. Not before it was handed in (that is the sender's own
 * time), and not once it is ready to collect (it has arrived: `planVsActual` says how late it was). The one rule
 * behind the notice, the tracking page and the parcel list, so they cannot disagree.
 */
export function runningLate(p: Pick<Parcel, 'plan' | 'status'>, now: number = Date.now()): RunningLate | undefined {
  const where = ON_ITS_WAY[p.status];
  if (!where || !p.plan?.pickupReadyAt) return undefined;
  const late = (now - Date.parse(p.plan.pickupReadyAt)) / 3_600_000;
  if (!(late > PARCEL_LATE_GRACE_H)) return undefined;
  return { promisedAt: p.plan.pickupReadyAt, lateHours: Math.round(late * 10) / 10, where };
}

export function planVsActual(p: Pick<Parcel, 'plan' | 'readyAt' | 'custody'>): { promisedAt: string; readyAt: string; onTime: boolean; lateHours: number; routeKept?: boolean; offPlan?: number } | undefined {
  if (!p.plan || !p.readyAt) return undefined;
  const late = (Date.parse(p.readyAt) - Date.parse(p.plan.pickupReadyAt)) / 3_600_000;
  const lateHours = late > 0 ? Math.round(late * 10) / 10 : 0;
  // The places it was held, in order, without the drivers between them — and each once, however often it was scanned.
  const held = (p.custody ?? []).filter((l) => l.holderKind === 'shop' || l.holderKind === 'hub').map((l) => l.holderId).filter((id, i, all) => id !== all[i - 1]);
  // 2026-11-06 — a hub's custody is kept under its NAME, its stop under its id: either one is that hub. Compared by id
  // alone, no parcel through a hub ever read as having kept its route.
  const planned = p.plan.hops.filter((h) => h.type !== 'dock');
  // …and the steps it took off the plan (not the price's: a route that changed between the booking and the take-in is the
  // network's, before it moved at all). The plan made again afterwards would otherwise read as a route kept.
  const offPlan = (p.plan.offPlan ?? []).filter((s) => s.reason !== 'priced_other_way').length;
  const keptTheWay = held.length === planned.length && held.every((id, i) => id === planned[i].id || id === planned[i].label);
  return {
    promisedAt: p.plan.pickupReadyAt,
    readyAt: p.readyAt,
    onTime: late <= 0,
    lateHours,
    ...(p.custody?.length ? { routeKept: keptTheWay && offPlan === 0 } : {}),
    ...(offPlan ? { offPlan } : {}),
  };
}

export function custodianOf(p: Parcel): CustodyLeg | undefined {
  const open = (p.custody ?? []).find((l) => !l.to);
  if (open) return open;
  if (p.custody?.length) return undefined; // a closed chain: nobody holds it (delivered, voided)
  const last = p.scans[p.scans.length - 1];
  if (!last) return undefined;
  const kind: CustodyKind | undefined =
    p.status === 'On_Bus' ? 'driver' : p.status === 'At_MDP' ? 'hub' : p.status === 'Delivered' ? 'receiver' : p.status === 'At_PUDO' || isCollectable(p.status) ? 'shop' : undefined;
  return kind ? { holderId: last.by, holderKind: kind, from: last.at, note: 'reconstructed from the scan trail' } : undefined;
}

/**
 * Who held it at a given moment — the question a damage claim actually asks.
 *
 * Answerable only from a recorded chain: a status trail says where a parcel WAS, which is a different thing
 * from who was answerable for it. Undefined means we do not know, and saying so is the point.
 */
export function custodyAt(p: Parcel, iso: string): CustodyLeg | undefined {
  const t = new Date(iso).getTime();
  if (!Number.isFinite(t)) return undefined;
  // The LAST leg that covers the instant, and both ends are inclusive: a hand-off is a moment two parties
  // share, and the honest answer to "who had it at exactly then" is the one who ended up with it. It also
  // keeps a leg that opened and closed inside the same millisecond answerable rather than invisible.
  let held: CustodyLeg | undefined;
  for (const leg of p.custody ?? []) {
    const from = new Date(leg.from).getTime();
    const to = leg.to ? new Date(leg.to).getTime() : Number.POSITIVE_INFINITY;
    if (t >= from && t <= to) held = leg;
  }
  return held;
}

/** The two owners of a parcel, which are different parties and do not change as it travels. */
export interface ParcelOwnership {
  /** The SHIPMENT: whoever bought the carriage. They pay, they may void it, refunds return to them. */
  shipment: { kind: 'store' | 'sender'; id?: string };
  /** The GOODS: whoever the parcel is for. They inspect, they dispute, and only they hold the release secret. */
  goods: { kind: 'receiver'; phoneHash?: string };
}

/**
 * Ownership, stated rather than implied.
 *
 * "Who owns a parcel" has two answers and the system has always known both without naming either: the
 * sender owns the contract of carriage, the receiver owns what is inside. Custody is neither — it is the
 * chain of hands between them, and the network only ever appears there. The phone hash never leaves the
 * operator boundary; it is here so a dispute can be tied to a person, not so a view can print one.
 */
export function ownershipOf(p: Parcel): ParcelOwnership {
  return {
    shipment: p.vendorId ? { kind: 'store', id: p.vendorId } : { kind: 'sender', id: p.senderPhoneHash },
    goods: { kind: 'receiver', phoneHash: p.receiverPhoneHash },
  };
}

/** This shop's relation to a parcel: the drop-off (origin) or the collection point (dest). */
export function agentParcelRole(p: Parcel, agentDid: string): 'origin' | 'dest' {
  return p.originAgentDid === agentDid ? 'origin' : 'dest';
}

export function agentParcelRowOf(p: Parcel, agentDid: string): AgentParcelRow {
  return { parcelId: p.parcelId, did: p.did, status: p.status, role: agentParcelRole(p, agentDid), originZone: p.originZone, destZone: p.destZone, size: p.size, trackingKey: p.trackingKey, createdAt: p.acceptedAt, ...(dealtWithOf(p) ? { dealtWith: dealtWithOf(p) } : {}), ...(leftAboardOf(p) ? { leftAboard: leftAboardOf(p) } : {}) };
}

/** Filter + search + sort a shop's parcels for its history register (PURE — the owner scope + the
 *  list({agentDid}) that restricts to THIS shop's parcels are the caller's). */
export function filterAgentParcels(rows: Parcel[], agentDid: string, q: AgentParcelsQuery): Parcel[] {
  let out = rows;
  if (q.status) out = out.filter((p) => p.status === q.status);
  // A same-shop parcel (2026-11-05) is both this shop's to take in and its to hand over: it answers either filter.
  if (q.role) out = out.filter((p) => agentParcelRole(p, agentDid) === q.role || (p.originAgentDid === agentDid && p.destAgentDid === agentDid));
  if (q.from || q.to) out = out.filter((p) => withinDates(p.acceptedAt, q.from, q.to));
  if (q.q) out = out.filter((p) => textMatch([p.parcelId, p.did, p.trackingKey, p.originZone, p.destZone], q.q));
  return [...out].sort(q.sort === 'oldest' ? (a, b) => a.acceptedAt.localeCompare(b.acceptedAt) : (a, b) => b.acceptedAt.localeCompare(a.acceptedAt));
}

export function agentParcelsToCsv(rows: Parcel[], agentDid: string): string {
  return toCsv(
    ['Parcel', 'Shipment DID', 'Role', 'Status', 'From', 'To', 'Size', 'Tracking', 'Date'],
    rows.map((p) => [p.parcelId, p.did ?? '', agentParcelRole(p, agentDid), p.status, p.originZone, p.destZone, p.size, p.trackingKey ?? '', p.acceptedAt]),
  );
}
import { qrSvgGroup } from '../../foundation/label/qr';
import { carrierLine } from './parcel-label';
import { soldBy } from './bought-by';
import { CARRIER_NEAR_KM, type CarrierAtIntake, type CarrierChoice, type CarrierPaid, type CarrierQuote, type CarrierSize, type ParcelCarrier, type ParcelCarrierBooked } from './carrier.types';
import { gs1_128SvgGroup, gs1_128Width, ssccHumanReadable, ssccSpaced } from '../../foundation/gs1/gs1';
import { inEnglish, refused, whyOf, type SayWhy } from './notice-words/refuse';
import { codeSaid } from './notice-words/codes';
import type { ParcelSale } from './sale.types';
import { wholeLangOf, said, sayEnglish, day as dayShown, at as momentShown, clock as clockShown, money as moneyShown, sumOfMoney, countryName as countryShown, number as numberShown, listOf as listOfShown, type Said, type SayValue } from './notice-words/say';
import type { NoticeKey } from './notice-words/catalog';
import { uncoveredMs } from './shop-closure';
import { factDayOf } from './fact-days';
import { workDaysOfParcel } from './work-days';

/**
 * 2026-12-09 — a note written on a step as it is first made (a parcel's first step): its English, and its phrase kept beside it so
 * each reader is told it in their language (ParcelScan noteSaid; weakness C).
 */
function noteLine(n: Said): { note: string; noteSaid: Said } {
  return { note: sayEnglish(n), noteSaid: n };
}

/** 2026-12-26 — a sender can pay this carrier itself at the counter: it gave a number or a payment code, and neither changed since yesterday. */
const takesStraight = (c: Pick<CarrierChoice, 'payTo' | 'payCode'>): boolean => Boolean(c.payTo || c.payCode);

/** Whether the two shops are near enough for a carrier's near price: as the crow flies (carrier.types CARRIER_NEAR_KM). */
function nearOf(from: { location?: { lat: number; lng: number } }, to?: { location?: { lat: number; lng: number } }): boolean {
  return Boolean(to?.location && from.location && haversineKm(from.location, to.location) <= CARRIER_NEAR_KM);
}

/** A note as it is kept in the custody chain, which keeps words: a phrase's English. */
function noteText(n: string | Said): string {
  return typeof n === 'string' ? n : sayEnglish(n);
}

/** What a tamper finding is, said in the reader's language (the English as FINDING_WORDS has it). */
function findingSaid(f: string): SayValue {
  return f in FINDING_WORDS ? said(`dispatch.finding.${f}` as NoticeKey) : f;
}

/**
 * 2026-11-06 — LATE, OR ON TIME, against the time it was promised (never moved): late once that time has passed, or where
 * the plan as made again expects it after that time, or its people were told it would be; on time otherwise.
 */
export function dueOf(plan: Pick<JourneyPlan, 'pickupReadyAt' | 'expectedAt' | 'lateTold'>, now: number): 'late' | 'on_time' | undefined {
  const promised = Date.parse(plan.pickupReadyAt);
  if (!Number.isFinite(promised)) return undefined; // no promise to measure against: neither said
  const after = (iso?: string) => iso !== undefined && Date.parse(iso) > promised;
  return now > promised || after(plan.expectedAt) || after(plan.lateTold) ? 'late' : 'on_time';
}

/** The list's late-or-on-time, while it is on its way under a plan kept stop by stop; nothing otherwise. */
function dueField(p: Parcel): { due?: 'late' | 'on_time' } {
  if (!p.plan || p.plan.at === undefined || !(p.status === 'At_PUDO' || p.status === 'On_Bus' || p.status === 'At_MDP')) return {};
  const due = dueOf(p.plan, Date.now());
  return due ? { due } : {};
}

/**
 * 2026-12-31 — A BOOKED PARCEL AS THE SHOP THAT TOOK IT IN IS ANSWERED: its record without the code that opens it and without anybody's
 * number. The whole record went out, with the four digits (or the store order's collection code) the receiver shows at the end. No
 * screen drew them, but whoever read the answer on the counter's device had them, and at a shop a parcel is both handed in at and
 * collected from that is everything needed to hand it to nobody (the rehearsal of the mystery box).
 * A walk-up's code is still answered at the counter: its sender has no other way.
 */
export function takenInView(p: Parcel): Parcel {
  const { otp: _otp, otpAttempts: _tries, otpLockedAt: _locked, collectionCode: _code, collectProxy: _proxy, senderMobile: _from, receiverMobile: _to, senderPhoneHash: _fromHash, receiverPhoneHash: _toHash, ...shown } = p;
  return shown as Parcel;
}

/** PG2 — the OPERATIONAL projection of a parcel for the shared agent/hub list surface: everything the
 *  counter, handover and sort screens work with, NOTHING personal — no phones or hashes, no handover
 *  secrets (collection code / OTP), no label or scan bodies, no dispute material. The raw record leaves
 *  only on owner-scoped or operator surfaces. */
export function operationalParcelView(p: Parcel, holding?: { amount: number; currency: string }) {
  return {
    parcelId: p.parcelId,
    // 2026-11-06 — late or on time, while it is on its way (the owner: "when we show 'late' we can also show 'on time'").
    // Absent where no plan is kept stop by stop.
    ...dueField(p),
    did: p.did,
    direction: p.direction,
    size: p.size,
    weightKg: p.weightKg,
    dimensionsCm: p.dimensionsCm,
    fragile: p.fragile,
    cargoClass: p.cargoClass,
    natureCode: p.natureCode,
    originAgentDid: p.originAgentDid,
    originZone: p.originZone,
    destZone: p.destZone,
    destAgentDid: p.destAgentDid,
    committedNodeDid: p.committedNodeDid,
    corridorId: p.corridorId,
    toteId: p.toteId,
    atMdpId: p.atMdpId,
    driverBadgeId: p.driverBadgeId,
    binSlot: p.binSlot,
    status: p.status,
    paymentMode: p.paymentMode,
    paidStatus: p.paidStatus,
    shipmentCost: p.shipmentCost,
    vendorId: p.vendorId,
    externalOrderId: p.externalOrderId,
    trackingKey: p.trackingKey,
    // 2026-12-30 — sold in a chat: the counter knows before the buyer stands there that this one is looked at and paid first.
    ...(p.sale && !p.sale.backAt ? { sale: { orderId: p.sale.orderId, paid: Boolean(p.sale.paidAt) } } : {}),
    shortShippedAt: p.shortShippedAt,
    shortShipReason: p.shortShipReason,
    acceptedAt: p.acceptedAt,
    handedToBusAt: p.handedToBusAt,
    deliveredAt: p.deliveredAt,
    readyAt: p.readyAt,
    /**
     * Whether this parcel has been waiting to be collected longer than it should.
     *
     * DERIVED HERE rather than in the app, so the threshold has one home. A shopkeeper's screen and an
     * operator's flag disagreeing about what "overdue" means is the kind of thing nobody notices until two
     * people are arguing across a counter about whose number is right.
     *
     * Absent unless it is actually waiting — a boolean that is false on every parcel in every other state
     * invites a list filtered on it to look sensible and mean nothing.
     */
    ...(isCollectable(p.status) && p.readyAt && Date.now() - new Date(p.readyAt).getTime() > UNCOLLECTED_H * 3_600_000
      ? { overdue: true as const }
      : {}),
    // Round 35 — held under the tamper protocol: the shop and the hub holding it see that it is set apart, and why.
    ...(p.held ? { held: p.held } : {}),
    // 2026-11-18 — set aside for the route abroad (step 2c): to hand to its carrier, or under customs control — never sorted.
    ...(abroadAsideAt(p) ? { abroadAside: abroadAsideAt(p) } : {}),
    // 2026-11-19 — from abroad (step 3): what the counter takes at release is our clearance fee and the last leg.
    ...(p.border ? { crossedFrom: p.border.from } : {}),
    // Called off at a hub (2026-10-27): the box it is, under its old label — the hub puts this one's label over that one.
    ...(p.returnOf ? { returnOf: p.returnOf } : {}),
    // A person's goods turned round at a hub (2026-10-27): what the counter takes in cash from them, as they collect it.
    ...(dueShown(p) ? { payAtCollection: dueShown(p) } : {}),
    unclaimedAt: p.unclaimedAt,
    /**
     * What is owed for the shelf slot, right now.
     *
     * On the view rather than left to the caller, for the same reason `overdue` is: the counter about to
     * charge somebody and the screen that told them the number must not be able to disagree. Absent when
     * nothing is owed, so a list filtered on it cannot quietly include every parcel in the network.
     *
     * `holding` is the figure ParcelService.holdingOwed gives — in the holding shop's money, its ceiling converted —
     * which the parcel list passes; alone, a parcel's own arithmetic, for a view built without the service.
     */
    ...(p.unclaimedAt && (holding?.amount ?? holdingFeeFor({ unclaimedAt: p.unclaimedAt, shipmentCost: p.shipmentCost, settled: p.holdingSettled, perDay: p.holdingFeePerDay })) > 0
      ? {
          holdingOwed: holding?.amount ?? holdingFeeFor({ unclaimedAt: p.unclaimedAt, shipmentCost: p.shipmentCost, settled: p.holdingSettled, perDay: p.holdingFeePerDay }),
          ...(holding ? { holdingCurrency: holding.currency } : {}),
        }
      : {}),
  };
}

/**
 * What the counter takes in cash as a parcel is collected, as every screen shows it: the sum and its money; where part of it is the days
 * its first parcel waited before its sender took it back (2026-12-18), that part and its days; and `fromShop` where it comes back from a
 * shop nobody collected it at — never a hub — so the counter says which. Undefined once paid, or where nothing is taken.
 */
export function dueShown(p: Parcel): { amount: number; currency: string; holding?: number; holdingDays?: number; fromShop?: true } | undefined {
  const due = p.payAtCollection;
  if (!due || due.paidAt) return undefined;
  return {
    amount: due.amount,
    currency: due.currency,
    ...(due.holding && due.holding > 0 ? { holding: due.holding, ...(due.holdingDays ? { holdingDays: due.holdingDays } : {}) } : {}),
    ...(p.returnOf?.atAgentDid ? { fromShop: true as const } : {}),
  };
}

/** How a booking is paid as it is handed in: to its carrier, or — 2026-12-27 — by phone or QR code to our own company, by that payment's number. */
export interface BookingPaid {
  carrierPaid?: CarrierPaid;
  carrierReference?: string;
  paymentId?: string;
  /** What that payment was asked for, where it is not the parcel itself: a buyer's return, by its code. */
  paidAs?: { for: 'buyer_return'; ref: string };
}

interface AcceptInput {
  /** 2026-12-13 — the counter asked the sender: nothing in it is on the list of goods we never carry (checked at the door). */
  nothingForbidden?: boolean;
  /** 2026-11-20 — the payment by phone asked for this parcel at this counter (4b). 2026-12-27 — or by phone or QR code to our own company. */
  paymentId?: string;
  /** 2026-11-08 — a walk-up to another shop priced from its country's price card (the controller works it out), and the price the counter showed. */
  walkInQuote?: ShipmentQuote;
  expectedTotal?: number;
  agentDid: string;
  parcelId: string; // pre-printed QR sticker id
  size?: ParcelSize; // legacy declared tier; DERIVED from dimensionsCm+weightKg when those are supplied
  dimensionsCm?: { l: number; w: number; h: number }; // the redesigned counter measures the parcel
  weightKg?: number;
  destZone: string;
  senderMobile: string;
  receiverMobile: string;
  dropoffPhotoRef: string; // mandatory
  paymentMode?: PaymentMode;
  fragile?: boolean;
  natureCode?: CargoNature; // S30: primary cargo nature (default GEN)
  destPudoDid?: string; // optional: nominate the destination PUDO up front (enables MDP pre-sort routing)
  /** 2026-11-05 — a parcel collected at the shop taking it in: its price, from the route (one stop, the shop's fee once). */
  sameShopQuote?: ShipmentQuote;
  /** 2026-11-18 — to a shop in another country (step 2b): the route it is booked on and its price by it (the controller works both out), and its declaration. */
  abroadRoute?: BookedRoute;
  abroadQuote?: ShipmentQuote;
  abroad?: { contents: string; itemCount: number; declaredValue: number; currency: string; invoicePhotoRef: string; contentsPhotoRef: string; seal: string; senderName: string; receiverName: string };
  /** 2026-11-23 — to a shop in another EU country, on its road route: the sender's word on what it does not hold (BG-2). */
  noGoodsWithOwnRules?: boolean;
  /** 2026-12-26 — where a carrier sells the trip: which one, how its sender paid it, and the reference of a payment straight to it. */
  carrierEntityId?: string;
  carrierPaid?: CarrierPaid;
  carrierReference?: string;
  observedAt?: string; // round 23: when the counter took it in, by its phone's clock (a take-in kept with no signal)
}

/**
 * WHEN A STEP WAS DONE (round 23: "Counters' writes keep their time"). A shop's or a hub's custody step kept on the phone
 * with no signal is dated when it was done — the phone's time within limits, never before the parcel's step before it
 * (observed-at.ts `handedAt`) — and when it reached SeeBuyGet is kept beside it, where that is later.
 *
 * A step heard of as it happens: dated now.
 */
const stepNow = (): Step => ({ at: new Date().toISOString() });

export interface HandoverResult {
  manifestId: string;
  driverBadgeId: string;
  driverDid?: string; // REP2 — the fleet driver who took the batch (rateable); absent for a legacy corridor driver
  corridorId?: string;
  vehicle: 'bus' | 'truck';
  handed: string[];
  /** 2026-11-06 — one not handed over because its plan goes another way says the stop it goes to, as `planned`. */
  rejected: Array<{ parcelId: string; reason: string; planned?: string }>;
  // S25 — the completeness gate makes the manifest legible: `expected` is every waiting parcel that
  // belongs on THIS bus (this shop → the driver's corridor destination); `missed` is the ones that were
  // not scanned. A clean run has `missed: []`. A knowing short-ship returns them here with shortShipped.
  expected: string[];
  missed: string[];
  shortShipped: boolean;
}

/**
 * WHAT THE COUNTER SAYS OUT LOUD, before goods are accepted: whose promise this is, and what it covers.
 *
 * One answer for the walk-up form and the booked-parcel confirm card alike, because a shopkeeper cannot
 * consent to a risk the screen never named — and a screen that computes the promise its own way is a
 * screen that will one day name a different one from the claim that follows.
 *
 *   coverBasis  declared         the shipper declared a value and paid for it — covered to `coverLimit`
 *               free-limit       nothing declared; the sister's free limit applies
 *               no-stated-limit  a sister answers, but has stated no limit: claims are decided case by case
 *               none             nobody of ours answers, so nothing is covered — ZERO by construction
 */
export interface TakeInTerms {
  promise: 'ours' | 'theirs' | 'none';
  /** The shop's country and its standing, so the words can name the state and not only the country. */
  jurisdiction: string;
  level: string;
  /** The sister that answers — its name, never its id. Absent unless the promise is ours. */
  answeredBy?: string;
  coverLimit: number;
  coverBasis: 'declared' | 'free-limit' | 'no-stated-limit' | 'none';
  currency: string;
  /** Whether cash we answer for may cross this counter. False wherever the promise is not ours. */
  cashAccepted: boolean;
  /**
   * P4 — whether this shop can actually be PAID for the work, here. False where the promise is ours but the
   * country cannot be paid out in: the shop is owed, the debt stays on the books, and the counter says so
   * before the goods are accepted rather than on the day the shopkeeper expected money.
   */
  paidOut: boolean;
  /**
   * 2026-11-20 — where the sender pays by phone, before the label (the payments plan, 4b; P3-c "payment by phone only"): to whom,
   * and how much — the partner's own price for a parcel. Absent where the counter takes cash, or where nobody can be paid yet.
   */
  payByPhone?: { to: string; price: number; currency: string; qr?: boolean };
  /** 2026-12-27 — a payment by phone or QR code to our own company works at this counter, and how: offered first, cash second. */
  counterPay?: CounterPayOffer;
  /**
   * 2026-11-20 — where nobody holds money (Matched; P4-g, the owner: "we mention for parcels that no one of sbg facilitates the
   * distribution of the pay among the beneficiaries"): the carrier pays the hubs, the drivers and the shop at the far end itself.
   */
  carrierPays?: boolean;
  /** 2026-12-26 — the carriers with our permission this counter may take a parcel in for, by name, each with its prices. Empty: none here yet. */
  carriers?: CarrierChoice[];
  /** 2026-12-26 — the partner of this country is on hold: nothing new for now, and not because this country takes no parcels. */
  onHold?: boolean;
}

/** 2026-12-26 — the carriers' desk, as the counter asks it (CarrierSettleService says itself here): who may sell, and what a sale moves. */
export interface CarrierDesk {
  choicesFor(agentDid: string, country: string, at?: string): CarrierChoice[];
  priceFor(entityId: string, size: CarrierSize, near: boolean, at?: string): number | undefined;
  sold(parcel: Parcel, country: string): void;
  undone(parcel: Parcel): void;
}

/**
 * ParcelService (P-005, ↔ M2/M4 light). The 3-screen agent flow on the backend:
 * Accept (QR + size + destination + mandatory drop-off photo → wallet charge → ledger anchor) →
 * Handover (scan driver badge → manifest, scan each parcel → On_Bus) → Arrive + Pickup (OTP to the
 * receiver) → Void (5-minute reverse-logistics window). Every transition is anchored and emitted on
 * the shared event bus, so SSE/M5 can graduate onto these signals later.
 */
/** Round 38 — a parcel past its origin shop's hands: handed on, on its way or arrived. Counted as a hand-over the shop completed. */
const HANDED_ON_FROM_ORIGIN: ReadonlyArray<ParcelStatus> = ['On_Bus', 'At_MDP', 'Ready_For_Pickup', 'Unclaimed', 'Delivered'];
/** Round 38 — a parcel whose custody did not end well: not counted as handed on. */
const UNFINISHED_CUSTODY: ReadonlyArray<ParcelStatus> = ['On_Bus', 'Lost', 'Disputed', 'Voided'];

/**
 * 2026-11-29 — WHEN A PARCEL IS DONE, for the archive (the owner: "60 days is fine"; 05_engineering/scaling_plan.md, step 3).
 * A parcel delivered or cancelled, with nothing open on it: 60 days after that it leaves the server's memory and stays in
 * the database, found by its code as before. NOT done, whatever its age:
 *  - anything still on its way, on a shelf, lost (it may be found), in dispute, or returned (its way back is another parcel's);
 *  - one that has EVER had a damage report, a loss or a hold on it — the case list reads those as a whole;
 *  - one not paid, or with money still to take at collection.
 * The time is when it was delivered, else its last step.
 */
export function parcelDoneAt(p: Parcel): number | undefined {
  if (p.status !== 'Delivered' && p.status !== 'Voided') return undefined;
  // 2026-12-16 — a box staff closed, still on its way to its hub or kept there: in the network's hands, so not done (E8).
  if (closedBoxOpen(p)) return undefined;
  if (p.dispute || p.lost || p.held || p.disputeReason || p.buyerDisputeReason) return undefined;
  if (p.status === 'Delivered' && p.paidStatus === 'unpaid') return undefined;
  if (p.payAtCollection && !p.payAtCollection.paidAt) return undefined;
  const at = Date.parse(p.deliveredAt ?? p.scans?.[p.scans.length - 1]?.at ?? p.acceptedAt);
  return Number.isFinite(at) ? at : undefined;
}

/** 2026-12-16 — what was done with a closed box at its end, under its country's rule (its last step's), or nothing. */
export function dealtWithOf(p: Pick<Parcel, 'status' | 'scans'>): ParcelScan['dealtWith'] | undefined {
  return p.status === 'Voided' ? p.scans?.[p.scans.length - 1]?.dealtWith : undefined;
}

/**
 * 2026-12-17 — kept aboard when its driver's shift ended, and on the vehicle still (E13; its last step's): why, and since when — else
 * nothing. A step after it (a hand-over, the bag emptied at its stop) ends it.
 */
export function leftAboardOf(p: Pick<Parcel, 'status' | 'scans'>): { why: NonNullable<ParcelScan['leftAboard']>; at: string } | undefined {
  const last = p.status === 'On_Bus' ? p.scans?.[p.scans.length - 1] : undefined;
  return last?.leftAboard ? { why: last.leftAboard, at: last.at } : undefined;
}

/**
 * 2026-12-16 — A BOX STAFF CLOSED UNDER A RULE THAT SENDS IT TO THE HUB, not yet dealt with (E8, closed-box.service.ts): at its shop,
 * with a driver, or kept at the hub until staff record what was done with it.
 */
export function closedBoxOpen(p: Pick<Parcel, 'status' | 'disposal'>): boolean {
  return p.status === 'Voided' && Boolean(p.disposal?.toHub) && !p.disposal?.done;
}

/**
 * 2026-12-09 — SET ASIDE AT A HUB FOR ITS LOAD (w-stop 4): returned there, pointing at the load that takes it to its door (called
 * off by its store, or a person's goods going home), and not yet handed on — its holder is not the load's driver, nor whoever it went
 * home to. Entered by closeAsGoingHome; left by handOnHome (to the driver, then home) and by a reroute to a shop (its load gone).
 */
export function waitsForLoad(p: Pick<Parcel, 'status' | 'returnLoad' | 'atMdpId' | 'custody'>): boolean {
  if (p.status !== 'Returned' || !p.returnLoad || !p.atMdpId) return false;
  const holder = p.custody?.find((l) => !l.to)?.holderKind;
  return holder !== 'driver' && holder !== 'sender' && holder !== 'receiver';
}

@Injectable()
export class ParcelService implements OnApplicationBootstrap {
  private readonly logger = new Logger(ParcelService.name);
  // Durable: a parcel in flight (money charged, custody held) must survive a restart. Persistence is
  // driven through scan() — the near-universal transition point — plus the few post-scan mutations.
  private readonly parcels = new PersistentMap<string, Parcel>('pudo-parcels');
  // 2026-11-29 — lookups by index (05_engineering/scaling_plan.md, step 1): a shop's parcels, a store's, one by its tracking key.
  private readonly parcelsOfAgent = this.parcels.indexBy('agent', (p) => [p.originAgentDid, p.destAgentDid]);
  private readonly parcelsOfVendor = this.parcels.indexBy('vendor', (p) => p.vendorId);
  private readonly parcelByTracking = this.parcels.indexBy('trackingKey', (p) => p.trackingKey);
  // 2026-12-08 — what stands at a hub (hub plan part 1): read by the hub's floor without reading the network's parcels.
  /** 2026-12-26 — booked with a carrier and not handed in yet, by that carrier. */
  private readonly parcelsBookedWith = this.parcels.indexBy('bookedWith', (p) => (p.status === 'Created' ? p.carrierBooked?.entityId : undefined));
  private readonly parcelsAtHub = this.parcels.indexBy('atHub', (p) => p.atMdpId);
  // 2026-12-09 — what stands on a hub's floor NOW (hub plan part 9): a parcel keeps the hub it was last at after it leaves, so the
  // list above grows with every parcel a hub ever passed on; the floor's own list holds only those there now (At_MDP).
  private readonly parcelsOnHubFloor = this.parcels.indexBy('onHubFloor', (p) => (p.status === 'At_MDP' ? p.atMdpId : undefined));
  // 2026-12-09 — what is set aside at a hub for the load that takes it to its door (the weaknesses of 12-09, w-stop 4): a parcel
  // returned there stays 'Returned' and filed under the hub for good, so the hub's list of everything ever returned grows with every
  // one; this holds only those still waiting for their load's driver (waitingForLoad).
  private readonly parcelsWaitingForLoad = this.parcels.indexBy('waitingForLoad', (p) => (waitsForLoad(p) ? p.atMdpId : undefined));
  // 2026-12-16 — the boxes staff closed that go to a hub, not yet dealt with (E8): under '*' all of them, and under their hub.
  private readonly parcelsClosedBox = this.parcels.indexBy('closedBox', (p) => (closedBoxOpen(p) ? ['*', p.disposal!.toHub!.mdpId] : undefined));
  // 2026-11-29 — what a parcel's history is read by once the old ones are archived (step 3): the numbers it is addressed
  // from and to, its buyer's email, and who carried it. Declared before the rule: an archived parcel is found under these.
  private readonly parcelsOfPhone = this.parcels.indexBy('phone', (p) => [p.senderPhoneHash, p.receiverPhoneHash]);

  /** 2026-12-21 — the parcels a number sent or was sent (the console's search finds a customer by it). */
  ofPhoneHash(phoneHash: string): Parcel[] {
    return phoneHash ? this.parcelsOfPhone.all(phoneHash) : [];
  }
  private readonly parcelsOfBuyerEmail = this.parcels.indexBy('buyerEmail', (p) => p.buyerEmail?.trim().toLowerCase());
  // 2026-12-20 — the parcels that ended on a day (fact-days.ts factDayOf): the hourly count redoes yesterday and today from these alone.
  private readonly parcelsEndedOn = this.parcels.indexBy('factDay', (p) => factDayOf(p));
  // 2026-12-27 — the parcels handed over on a day (work-days.ts): the hourly count of each one's work redoes yesterday and today from these.
  private readonly parcelsWorkedOn = this.parcels.indexBy('workDay', (p) => workDaysOfParcel(p));
  private readonly parcelsOfRider = this.parcels.indexBy('rider', (p) => p.scans?.filter((s) => s.status === 'On_Bus').map((s) => s.by));
  private readonly archiving = this.parcels.archiveWhen(parcelDoneAt);
  /**
   * WHICH ACCOUNT EACH SIDE OF A PARCEL BELONGS TO — kept here, beside the parcels, and never on one. A parcel is
   * handed back whole to the shop that takes it in and read by every desk that works it; an account's id on it would
   * tell a shop, for any number it cares to type, whether that number has an account. (The same reason a business
   * keeps who posted a load beside the load.) Keyed by parcel id.
   */
  private readonly keptBy = new PersistentMap<string, { receiver?: string; sender?: string }>('pudo-parcel-accounts');
  /** 2026-11-29 — the parcels an account is a side of, by account: what its own list is read from (rebuilt when the server starts). */
  private readonly keptOf = new Map<string, Set<string>>();
  private keptNote(parcelId: string, kept: { receiver?: string; sender?: string }): void {
    for (const account of [kept.receiver, kept.sender]) {
      if (!account) continue;
      let ids = this.keptOf.get(account);
      if (!ids) this.keptOf.set(account, (ids = new Set<string>()));
      ids.add(parcelId);
    }
  }

  constructor(
    private readonly agents: AgentService,
    private readonly presence: PresenceService,
    private readonly gate: WalletGateService,
    private readonly corridors: CorridorService,
    private readonly shelf: ShelfService,
    private readonly fleet: FleetService,
    private readonly ledger: LedgerService,
    private readonly events: EventBus,
    private readonly vendors: VendorService,
    private readonly vehicles: VehicleService,
    private readonly media: MediaService,
    private readonly cargo: CargoService,
    private readonly dids: DidService,
    private readonly entities: EntityService,
    // The accounts, to know whose a number certainly is when a parcel is addressed to it. Optional so the specs that
    // build this by hand keep working: without it a parcel belongs to no account and is found by its number alone.
    @Optional() private readonly persons?: PersonService,
    // Round 29 — a store's GS1 prefix, for the SSCC its paid parcels are given.
    @Optional() private readonly codes?: ShipperCodesService,
    // Round 38 — who a rider is, for the custody cap: independent or a fleet's, and in which country. Optional for the specs.
    @Optional() private readonly drivers?: DriverService,
    // Round 39 — the security declarations: no new work without one in force. Optional for the specs.
    @Optional() private readonly declarations?: SecurityDeclarationService,
    // Round 39 — the risk register: a corridor rated high takes parcels only in a sealed bag, and nothing at night.
    @Optional() private readonly risk?: RiskRegisterService,
    // A holding fee is in the holding shop's money, its ceiling the journey's price converted at today's rate (2026-10-25).
    @Optional() private readonly fx?: FxService,
    // 2026-11-05 — the places held at drop-off shops for bookings (pre-drop-off). Optional for the specs.
    @Optional() private readonly holds?: DropOffHoldService,
    // 2026-11-09 — the GLN SeeBuyGet gave the collection point a parcel goes to: printed on its label.
    @Optional() private readonly ourGlns?: OurGlnBook,
    // 2026-11-20 — where a partner contracts and pays (Partnered), its own list prices a shop's steps (the payments plan, 3a).
    @Optional() private readonly partners?: PartnerLedgerService,
    // 2026-11-20 — the payment hub: a walk-up in a partner's country is paid by phone into the partner's account (4b).
    @Optional() private readonly hub?: PaymentHubService,
  ) {
    // Registered here rather than called from the move: an account cannot leave a number without this being asked.
    this.persons?.onNumberLeft((personDid, fromHash) => this.keepWith(personDid, fromHash));
    for (const [parcelId, kept] of this.keptBy) this.keptNote(parcelId, kept);
  }

  /** The account a number is certainly for right now — who a parcel being addressed to it is kept by. */
  private accountAt(phoneHash: string | undefined): string | undefined {
    return phoneHash ? this.persons?.settledAt(phoneHash)?.personDid : undefined;
  }

  /** Who the goods are addressed to, and the account they belong to once one is certain. See addressed-to.ts. */
  receiverOf(p: Parcel): Addressed {
    return { hash: p.receiverPhoneHash, owner: this.keptBy.get(p.parcelId)?.receiver };
  }

  /** The same for whoever sent it. A store is not a person and has neither. */
  senderOf(p: Parcel): Addressed {
    return { hash: p.senderPhoneHash, owner: this.keptBy.get(p.parcelId)?.sender };
  }

  /** 2026-12-18 (L20) — the account that sent this parcel: kept with it, or the one at its sender's number. None for a store's. */
  senderAccountOf(p: Parcel): string | undefined {
    if (p.vendorId) return undefined;
    return this.senderOf(p).owner ?? this.accountAt(p.senderPhoneHash);
  }

  /** Parcels this account sent or is to receive that are not finished — what stops it being closed. */
  openFor(personDid: string): number {
    let open = 0;
    for (const p of this.parcels.values()) {
      const kept = this.keptBy.get(p.parcelId);
      if ((kept?.receiver === personDid || kept?.sender === personDid) && !['Delivered', 'Voided', 'Returned', 'Lost'].includes(p.status)) open += 1;
    }
    return open;
  }

  /**
   * ITS OWNER CLOSED THEIR ACCOUNT (2026-10-22): their number leaves every parcel they sent or received, and the key
   * it was found by is replaced with one that is nobody's — so whoever holds that number next is never shown these.
   * The parcels stay, with every step and photograph: they are the other party's record too.
   */
  forgetPerson(phoneHash: string, personDid: string, email?: string): number {
    const closed = `closed:${personDid}`;
    let touched = 0;
    // Of any age (2026-11-29): the archived ones are read back, and a parcel changed here is a live record again.
    const theirs = new Set<Parcel>([...this.parcelsOfPhone.all(phoneHash), ...(email ? this.parcelsOfBuyerEmail.all(email.trim().toLowerCase()) : [])]);
    for (const p of theirs) {
      let changed = false;
      if (p.senderPhoneHash === phoneHash) {
        p.senderPhoneHash = closed;
        p.senderMobile = '';
        changed = true;
      }
      if (p.receiverPhoneHash === phoneHash) {
        p.receiverPhoneHash = closed;
        p.receiverMobile = '';
        changed = true;
      }
      if (email && p.buyerEmail && p.buyerEmail.trim().toLowerCase() === email.trim().toLowerCase()) {
        delete p.buyerEmail;
        changed = true;
      }
      if (!changed) continue;
      this.parcels.set(p.parcelId, p);
      touched += 1;
    }
    return touched;
  }

  /** How many parcels this account has waiting to be collected — said in the notice that its number was changed. */
  waitingFor(personDid: string): number {
    let waiting = 0;
    for (const p of this.parcels.values()) if (isCollectable(p.status) && this.keptBy.get(p.parcelId)?.receiver === personDid) waiting += 1;
    return waiting;
  }

  /**
   * THE RELEASE CODE A SIDE OF A PARCEL IS SHOWN, or none. Who may see it, and when, differs by how the parcel was
   * born (see toConsumerView) — stated once here, because the same question is asked when codes have to be replaced:
   * exactly the ones an account could have read.
   */
  private codeShownTo(p: Parcel, relation: 'received' | 'sent'): string | undefined {
    const isPeerSend = !p.vendorId;
    // 2026-12-30 — SOLD IN A CHAT (sale.service.ts): the digits are the buyer's alone, never their seller's, who could collect with them the goods
    // somebody paid for; and once the buyer did not take it they are nobody's, until the seller collects it themselves with new ones.
    if (p.sale && !p.sale.backAt && (relation === 'sent' || p.sale.unwantedAt)) return undefined;
    const secret = p.collectionCode ?? p.otp;
    const audienceOk = relation === 'received' || isPeerSend; // the sender is a party only on a peer send
    // isCollectable, not Ready_For_Pickup: a parcel whose free window has run out is still collectable,
    // and hiding the receiver's own code at exactly the moment they are being urged to come would be a
    // notice telling somebody to collect a parcel and an app refusing to show them how.
    // Turned round at a hub, a peer send's code is dead: the goods go back under another parcel, with a code of its own.
    const stageOk = isPeerSend ? !TERMINAL_STATUSES.has(p.status) && p.status !== 'Returned' : isCollectable(p.status);
    return secret && audienceOk && stageOk ? secret : undefined;
  }

  /** Until when this parcel's receiver is not shown its code — their account was moved without its PIN — or not at all. */
  codeHeldUntil(p: Parcel, now: number = Date.now()): string | undefined {
    return this.persons?.codesHeldUntil(this.receiverOf(p).owner, now);
  }

  /**
   * THE CODES AN ACCOUNT COULD READ ARE REPLACED. When a number change is undone, whoever had the account for those
   * hours read them; when an account is recovered without its PIN, the phone it was on may be in somebody's hands
   * with them on its screen. Exactly the codes its own screens showed — its parcels' release codes, on whichever
   * side it stands, and the code of anybody it named to collect — and never one it could not have seen. The other
   * side of a parcel is told its code has changed, as for any reissue; this account is told by the notice about the
   * move itself. A locked code stays locked: this replaces what was read, it does not forgive wrong tries.
   */
  rotateCodesOf(personDid: string): number {
    let rotated = 0;
    for (const p of this.parcels.values()) {
      const kept = this.keptBy.get(p.parcelId);
      const receives = kept?.receiver === personDid;
      if (!receives && kept?.sender !== personDid) continue;
      const read = this.codeShownTo(p, receives ? 'received' : 'sent');
      const proxy = receives && !TERMINAL_STATUSES.has(p.status) ? p.collectProxy : undefined;
      if (!read && !proxy) continue;
      if (read && p.collectionCode) {
        do p.collectionCode = `COL-${randomBytes(4).toString('hex').toUpperCase()}`;
        while (p.collectionCode === read);
      } else if (read) {
        do p.otp = releaseOtp();
        while (p.otp === read);
      }
      if (proxy) {
        const was = proxy.code;
        do proxy.code = `COL-${randomBytes(4).toString('hex').toUpperCase()}`;
        while (proxy.code === was);
      }
      // The history is read by both sides of a parcel: it says the code changed, and nothing of whose account moved.
      this.scan(p, p.status, 'network', said('scanNote.codeChanged'));
      this.persist(p);
      if (read) {
        void this.events
          .publish(GlosEvent.Pudo.ParcelReleaseCodeReissued, { parcelId: p.parcelId, destAgentDid: p.destAgentDid, vendorId: p.vendorId, externalOrderId: p.externalOrderId, quietFor: personDid }, { source: 'pudo' })
          .catch(() => undefined);
      }
      rotated += 1;
    }
    return rotated;
  }

  /** Name the account a side of a parcel belongs to. It only ever ADDS: a side an account has is never given to another. */
  private keep(parcelId: string, side: { receiver?: string; sender?: string }): void {
    const had = this.keptBy.get(parcelId) ?? {};
    const receiver = had.receiver ?? side.receiver;
    const sender = had.sender ?? side.sender;
    if (receiver === had.receiver && sender === had.sender) return;
    this.keptBy.set(parcelId, { ...(receiver ? { receiver } : {}), ...(sender ? { sender } : {}) });
    this.keptNote(parcelId, { receiver, sender });
  }

  /**
   * AN ACCOUNT IS MOVING OFF A NUMBER: every parcel still addressed to that number and to no account is theirs, on
   * whichever side, and is kept by the account from now on. Without this the parcels stay behind with the number —
   * out of the sight of the person they are for, and, once the number is free, in the sight of whoever has it next,
   * collection code and all. Returns how many it kept.
   */
  keepWith(personDid: string, fromHash: string): number {
    let kept = 0;
    for (const p of this.parcelsOfPhone.all(fromHash)) {
      const received = waitsAt(this.receiverOf(p), fromHash);
      const sent = waitsAt(this.senderOf(p), fromHash);
      if (!received && !sent) continue;
      this.keep(p.parcelId, { ...(received ? { receiver: personDid } : {}), ...(sent ? { sender: personDid } : {}) });
      kept += 1;
    }
    return kept;
  }

  /**
   * The tax on a flat WHOLESALE charge to a shop — the walk-up cash path, which has no quote to carry one.
   *
   * The sale here is the sister's to the SHOP (which then sells on to the person at the counter and keeps
   * that spread off-platform), so it is the shop's own sister's rate that applies, on the PUDO lane.
   *
   * Falls back to no tax rather than throwing, the same way `freightFeePct` falls back — a bookkeeping
   * lookup must never be the thing that stops a parcel being taken in. The fallback is honest today
   * because it can only be reached by a shop with no resolvable sister, which is already a broken state
   * with louder symptoms than this one.
   */
  private wholesaleTax(agentDid: string): ResolvedTax {
    try {
      return this.entities.taxFor(this.agents.entityIdOf(this.agents.get(agentDid)), 'pudo');
    } catch {
      return { ratePct: 0, label: DEFAULT_TAX_LABEL };
    }
  }

  /**
   * What the company that contracts this shop charges and pays, in its own money (amounts.ts). Where no company of
   * ours contracts it, the work is bought by whoever SOLD the shipment, so it is that company's list — and what every
   * company starts from when there is neither.
   */
  private amountsAt(agentDid: string, sellerEntityId?: string): Amounts & { currency?: string } {
    let own: string | undefined;
    let country: string | undefined;
    try {
      const agent = this.agents.get(agentDid);
      own = this.agents.entityIdOrNone(agent);
      country = this.agents.countryOf(agent);
    } catch {
      own = undefined;
    }
    // 2026-12-26 — a parcel a carrier sold in its own name is paid at that carrier's list, whoever's shop this is.
    if (this.partners?.isCarrier(sellerEntityId)) return this.entities.amountsFor(sellerEntityId);
    // 2026-11-20 — no company of ours here: the partner's own list, where a partner contracts and pays (3a); 2026-11-24 — on a
    // parcel a company of ours sold too: that company buys the step from the partner at the partner's list (route plan part 4).
    return this.entities.amountsFor(own ?? this.partners?.ratesEntityAt(country) ?? sellerEntityId);
  }

  /**
   * 2026-11-24 — the company of ours that sold a parcel, or none: the partner's own, or one this server no longer knows (part 4).
   * 2026-12-26 — or the carrier that sold it in its own name, where we only match: who pays every step on it.
   */
  sellerOfOrNone(parcelId: string): string | undefined {
    try {
      return soldBy(this.require(parcelId));
    } catch {
      return undefined;
    }
  }

  /**
   * WHAT A SHOP IS PAID AT LEAST FOR A PARCEL IT HANDLES (the user, 2026-10-26: "shops are at minimum paid the fee they
   * set"): its own fee — the one it advertised when the parcel was sold (`stopFees`), else its fee now — where that fee is
   * in the money its pay is in. None where it is not: a shop no company of ours contracts is paid the seller's list, in the
   * seller's money, while its own fee is in its country's.
   */
  private shopFloorOf(agentDid: string, parcel: Pick<Parcel, 'stopFees' | 'sellerEntityId' | 'carrier'>): number | undefined {
    let shop: Agent;
    try {
      shop = this.agents.get(agentDid);
    } catch {
      return undefined;
    }
    const payIn = this.amountsAt(agentDid, soldBy(parcel)).currency ?? NETWORK_CURRENCY;
    const sold = parcel.stopFees?.find((s) => s.type === 'pudo' && s.id === agentDid);
    if (sold) return sold.currency === payIn ? Math.round(sold.fee * 100) / 100 : undefined;
    // Never sold through this shop (a walk-up, or a parcel that came to another counter): its fee now, in its own company's
    // money — the money it is paid in, where a company of ours contracts it.
    return this.agents.entityIdOrNone(shop) ? Math.round(shop.pricePerParcel * 100) / 100 : undefined;
  }

  /**
   * The origin shop's pay for taking a parcel in: its company's take-in pay, or its own fee where that is more. Its only pay
   * by the parcel at that end (a hand-over is paid by the batch, on top), so its own fee is met here.
   */
  private takeInPayOf(agentDid: string, parcel: Parcel): number {
    return Math.max(this.amountsAt(agentDid, soldBy(parcel)).labourFee, this.shopFloorOf(agentDid, parcel) ?? 0);
  }

  /**
   * The receiving shop's pay for shelving a parcel: its company's shelving pay, or its own fee where that is more — met the
   * moment the parcel is on its shelf, whether or not anybody ever comes for it. What was paid beyond the shelving pay is
   * kept on the parcel, and the release then pays only what its company's release pay adds beyond the shop's own fee.
   */
  private payShelving(agentDid: string, parcel: Parcel): void {
    const list = this.amountsAt(agentDid, soldBy(parcel)).shelvingFee;
    // A SAME-SHOP parcel (2026-11-05): the shop's own fee was met at take-in, on its one stay — the owner: "the shop's fee
    // once". Its shelving pays the company's shelving pay, and nothing more is paid ahead of its release.
    const pay = parcel.originAgentDid === agentDid && this.isSameShop(parcel) ? list : Math.max(list, this.shopFloorOf(agentDid, parcel) ?? 0);
    if (pay > list) parcel.floorPaidAhead = { did: agentDid, amount: Math.round((pay - list) * 100) / 100 };
    else delete parcel.floorPaidAhead;
    parcel.shelvingLabour = pay;
    this.gate.payLabour(agentDid, pay, parcel.parcelId, 'parcel', soldBy(parcel), 'shelving');
    this.noteShopPaid(agentDid, parcel, pay);
  }

  /**
   * 2026-11-06 — A STOP'S PAY, KEPT ON THE PARCEL'S PLAN AS IT IS PAID (the owner: "I follow point 1 to 6"): which stop, how
   * much, in its money, and whether the parcel was priced through it — so a lane can say what the ways not priced cost.
   * Nothing for a parcel with no plan kept stop by stop, or none priced stop by stop (then nothing can be told apart).
   */
  notePaid(parcel: Parcel, stop: { type: 'pudo' | 'mdp'; id: string; label: string }, amount: number, currency: string, now: number = Date.now()): void {
    const plan = parcel.plan;
    if (!plan || plan.at === undefined || !parcel.stopFees?.length || !(amount > 0)) return;
    const priced = parcel.stopFees.some((s) => s.type === stop.type && s.id === stop.id);
    (plan.paid ??= []).push({ ...stop, amount: Math.round(amount * 100) / 100, currency, priced, at: new Date(now).toISOString() });
    this.notePlan(parcel);
  }

  /** A shop's pay for a parcel, kept on its plan (notePaid), in the money it is paid in. */
  private noteShopPaid(agentDid: string, parcel: Parcel, amount: number): void {
    this.notePaid(parcel, { type: 'pudo', id: agentDid, label: this.agents.find(agentDid)?.shopName ?? agentDid }, amount, this.amountsAt(agentDid, soldBy(parcel)).currency ?? NETWORK_CURRENCY);
  }

  /** The release pay, paid and kept (notePaid). */
  private payRelease(agentDid: string, parcel: Parcel): void {
    const pay = this.releasePayOf(agentDid, parcel);
    this.gate.payLabour(agentDid, pay, parcel.parcelId, 'parcel', soldBy(parcel), 'release');
    this.noteShopPaid(agentDid, parcel, pay);
  }

  /** The receiving shop's pay for releasing a parcel: its company's release pay, less what of its own fee it was paid ahead
   *  at shelving — never below nothing. Another counter that releases it is paid the release pay in full. */
  private releasePayOf(agentDid: string, parcel: Parcel): number {
    const list = this.amountsAt(agentDid, soldBy(parcel)).releaseFee;
    const ahead = parcel.floorPaidAhead?.did === agentDid ? parcel.floorPaidAhead.amount : 0;
    return Math.max(0, Math.round((list - ahead) * 100) / 100);
  }

  /** What a day of holding costs at the shop that holds this parcel TODAY, and in what money. */
  holdingRateNow(parcel: Parcel): { perDay: number; currency: string } {
    const list = parcel.destAgentDid ? this.amountsAt(parcel.destAgentDid, soldBy(parcel)) : this.entities.amountsFor(soldBy(parcel) ?? parcel.collectingEntityId);
    return { perDay: list.holdingFeePerDay, currency: list.currency ?? NETWORK_CURRENCY };
  }

  /**
   * 2026-12-18 — WHAT WAITING AT A SHOP COSTS, SAID BEFORE IT RUNS (the owner: "make sure it is communicated to senders and receivers that
   * waiting costs money where we didn't tell them"). From the one place each figure is kept: the free time (UNCOLLECTED_H), the day's
   * rate of the company whose shop it waits at (its amounts' holdingFeePerDay, as holdingRateNow reads it), the days the holding stops
   * at (HOLDING_FEE_MAX_DAYS) — never more than the journey cost — and the country's two switches for goods nobody collects: offered
   * back to its sender (returnToSenderOn) and the sender paying the days it waited (senderPaysHoldingOn). Undefined where a day costs
   * nothing there: then nothing is said about cost at all.
   */
  waitingTermsAt(destAgentDid: string | undefined, sellerEntityId?: string): WaitingTerms | undefined {
    if (!destAgentDid) return undefined;
    let list: Amounts & { currency?: string };
    let country: string | undefined;
    try {
      list = this.amountsAt(destAgentDid, sellerEntityId);
      country = this.agents.countryOf(this.agents.get(destAgentDid));
    } catch {
      return undefined;
    }
    const perDay = list.holdingFeePerDay;
    if (!(perDay > 0)) return undefined;
    return {
      freeDays: Math.round(UNCOLLECTED_H / 24),
      perDay,
      currency: list.currency ?? NETWORK_CURRENCY,
      maxDays: HOLDING_FEE_MAX_DAYS,
      backToSender: returnToSenderOn(country),
      senderPaysDays: senderPaysHoldingOn(country),
    };
  }

  /**
   * …and for a parcel, as its sender, its receiver and its public page read it: the terms of the shop it goes to, at the rate fixed on
   * it once its free time ended; while it waits free, when that ends; once it ended, what waiting has cost so far and over how many days.
   * Undefined where nothing would be said: a day costs nothing there, or a parcel that will never wait on a shelf (its own door, ended).
   */
  waitingOf(p: Parcel, now: number = Date.now()): WaitingTerms | undefined {
    if (TERMINAL_STATUSES.has(p.status) || p.status === 'Returned') return undefined;
    const terms = this.waitingTermsAt(p.destAgentDid, soldBy(p));
    if (!terms) return undefined;
    // Once its free time ended, the rate fixed on it then — in the money of the shop holding it.
    const fixed: Partial<Pick<WaitingTerms, 'perDay' | 'currency'>> = p.unclaimedAt && p.holdingFeePerDay != null ? { perDay: p.holdingFeePerDay, currency: this.holdingTermsOf(p).currency } : {};
    if (fixed.perDay === 0) return undefined;
    const freeUntil = p.status === 'Ready_For_Pickup' && p.readyAt && !p.unclaimedAt ? new Date(Date.parse(p.readyAt) + UNCOLLECTED_H * 3_600_000).toISOString() : undefined;
    const owed = p.unclaimedAt && isCollectable(p.status) ? this.holdingOwed(p, now) : undefined;
    const days = owed ? this.holdingDaysOf(p, now).days : undefined;
    return { ...terms, ...fixed, ...(freeUntil ? { freeUntil } : {}), ...(owed && owed.amount > 0 ? { owed: owed.amount, days } : {}) };
  }

  /** What a day of holding THIS parcel costs: the rate fixed when its free time ended, else today's. */
  holdingTermsOf(parcel: Parcel): { perDay: number; currency: string } {
    const now = this.holdingRateNow(parcel);
    return { perDay: parcel.holdingFeePerDay ?? now.perDay, currency: now.currency };
  }

  /**
   * WHAT HOLDING THIS PARCEL HAS COST SO FAR, AND IN WHICH MONEY — the one figure the counter asks for, the receiver's
   * app shows, a store's return offer carries and the network pays a shop on a write-off. Asked here by all of them, so
   * no two can disagree in front of a customer.
   *
   * In the money of the shop that holds it (the user, 2026-10-25: a parcel sold in one country and held in another is
   * charged in the HOLDING shop's money): the receiver pays at that counter, the shop is paid in it, and the daily rate
   * is that shop's company's own. The ceiling — never more than the journey cost — is the journey's price converted
   * into that money at today's rate. Within one country the two are one money and nothing is converted.
   */
  holdingOwed(parcel: Parcel, now: number = Date.now()): { amount: number; currency: string } {
    const currency = this.holdingTermsOf(parcel).currency;
    const ceiling = parcel.shipmentCost != null ? this.inMoney(parcel.shipmentCost, parcelCurrency(parcel), currency) : undefined;
    return { amount: holdingFeeFor({ unclaimedAt: parcel.unclaimedAt, now, shipmentCost: ceiling, settled: parcel.holdingSettled, perDay: parcel.holdingFeePerDay }), currency };
  }

  /**
   * 2026-12-18 — THE DAYS BEHIND THAT FIGURE, AND WHAT ONE COSTS: started days since its free time ended, at most HOLDING_FEE_MAX_DAYS,
   * counted as holdingFeeFor counts them, and the day's rate fixed on the parcel. `capped`: those days at that rate came to more than the
   * journey cost, so the figure stops there. Said beside the figure on a return offer, so nobody is asked for a sum without its reason.
   */
  holdingDaysOf(parcel: Parcel, now: number = Date.now()): { days: number; perDay: number; currency: string; capped: boolean } {
    const terms = this.holdingTermsOf(parcel);
    const since = parcel.unclaimedAt ? Date.parse(parcel.unclaimedAt) : NaN;
    const days = Number.isFinite(since) && now > since ? Math.min(Math.ceil((now - since) / 86_400_000), HOLDING_FEE_MAX_DAYS) : 0;
    const ceiling = parcel.shipmentCost != null ? this.inMoney(parcel.shipmentCost, parcelCurrency(parcel), terms.currency) : undefined;
    const capped = ceiling !== undefined && ceiling > 0 && days * terms.perDay > ceiling + 1e-9;
    return { days, perDay: terms.perDay, currency: terms.currency, capped };
  }

  /**
   * An amount in another money at today's rate. A limit between our own books (a holding fee's ceiling) is converted
   * at the market rate; a sum somebody is CHARGED (a store paying a shop's holding fee in its own money) carries the
   * buffer every converted price carries, the buyer bearing the movement (FxService). Undefined where no rate is
   * known: a figure in the wrong money is worse than none (a holding fee then runs to its days alone).
   */
  inMoney(amount: number, from: string, to: string, charged = false): number | undefined {
    if (from === to) return amount;
    if (!this.fx) return undefined;
    try {
      return Math.round((charged ? this.fx.convertForQuote(amount, from, to) : this.fx.convert(amount, from, to)) * 100) / 100;
    } catch {
      return undefined;
    }
  }

  /**
   * The parcels a driver was handed OVER A COUNTER and has not yet delivered — not in a bag, scanned to their badge.
   * A bag or a freight load is found where those are kept (DispatchService.activeCargo); these were found nowhere,
   * so a driver holding five parcels counted as holding nothing.
   */
  onBusWith(badgeId: string | undefined): Parcel[] {
    if (!badgeId) return [];
    return [...this.parcels.values()].filter((p) => p.status === 'On_Bus' && p.driverBadgeId === badgeId && !p.toteId);
  }

  /** 2027-01-01 — and how many all these drivers hold together: one look through the parcels for a whole fleet, never one for each driver. */
  onBusWithAny(badges: ReadonlySet<string>): number {
    let n = 0;
    for (const p of this.parcels.values()) if (p.status === 'On_Bus' && !p.toteId && p.driverBadgeId && badges.has(p.driverBadgeId)) n += 1;
    return n;
  }

  /**
   * TAKEN OVER ON THE ROAD (VehicleBreakdownService): the parcels a shop handed a driver, and those in the bags they
   * carried, go on with the driver who took them over at the broken-down vehicle. The chain of hands says so — a new
   * holder from now, and how — so a damage claim later knows who held each one when; a loose parcel moves to the new
   * driver's badge, where their counter will find it.
   */
  takenOverOnTheRoad(parcelIds: readonly string[], to: { driverDid: string; badgeId?: string }, note: string | Said): void {
    const step = stepNow();
    for (const parcelId of parcelIds) {
      const parcel = this.parcels.get(parcelId);
      if (!parcel) continue;
      this.handTo(parcel, 'driver', to.driverDid, note, step);
      if (parcel.status === 'On_Bus' && !parcel.toteId && to.badgeId) parcel.driverBadgeId = to.badgeId;
      this.parcels.set(parcelId, parcel);
    }
  }

  /** DT — mint the shipment's stable GLOS identity (the digital twin's DID) at parcel creation. Anchored +
   *  resolvable; the reusable sticker parcelId is the human handle, this is the shipment's global id. */
  private mintShipmentDid(parcelId: string, direction: ParcelDirection): string {
    return this.dids.generate(`shipment:${parcelId}`, { role: 'shipment', direction }).id;
  }

  /**
   * O4 retroactive linking (S21): backfill sender/receiver phone hashes on parcels created before the
   * hash existed, so a person's past sends and receipts surface the moment they verify the matching
   * number. Idempotent (only stamps a missing hash) and best-effort — never blocks boot. A literal
   * 'vendor' sender hashes to '' and is left unstamped (a vendor is not a person).
   */
  onApplicationBootstrap(): void {
    let stamped = 0;
    for (const p of this.parcels.values()) {
      let changed = false;
      if (p.senderPhoneHash === undefined) { const h = hashPhone(p.senderMobile); if (h) { p.senderPhoneHash = h; changed = true; } }
      if (p.receiverPhoneHash === undefined) { const h = hashPhone(p.receiverMobile); if (h) { p.receiverPhoneHash = h; changed = true; } }
      if (changed) { this.parcels.set(p.parcelId, p); stamped++; }
    }
    if (stamped) this.logger.log(`Backfilled phone hashes on ${stamped} parcel(s).`);
  }

  // --- the authenticated consumer's parcels (S21) ---

  /**
   * Every parcel somebody is a party to, split by their side, newest first.
   *
   * THEIRS means the account's once a parcel belongs to one, and the number's until then (addressed-to.ts) — so an
   * account that moved to a new number still has every parcel it had, and whoever signs up with the old number
   * afterwards has none of them.
   */
  partyTo(reader: Reader | string, say: SayWhy = inEnglish): { sent: ConsumerParcelView[]; received: ConsumerParcelView[] } {
    const who = readerOf(reader);
    if (!who.phoneHash) return { sent: [], received: [] };
    const sent: ConsumerParcelView[] = [];
    const received: ConsumerParcelView[] = [];
    // Theirs by number or by account, of any age (2026-11-29): found by index, the archived ones read back.
    const theirs = new Map<string, Parcel>();
    for (const p of this.parcelsOfPhone.all(who.phoneHash)) theirs.set(p.parcelId, p);
    for (const id of (who.personDid && this.keptOf.get(who.personDid)) || []) {
      const p = theirs.has(id) ? undefined : this.parcels.get(id);
      if (p) theirs.set(id, p);
    }
    for (const p of theirs.values()) {
      // Receiver takes precedence if (rarely) a person sends to themselves — it is the actionable side.
      if (isFor(this.receiverOf(p), who)) received.push(this.toConsumerView(p, who, false, say));
      else if (isFor(this.senderOf(p), who)) sent.push(this.toConsumerView(p, who, false, say));
    }
    const byNewest = (a: ConsumerParcelView, b: ConsumerParcelView) => (a.updatedAt < b.updatedAt ? 1 : -1);
    return { sent: sent.sort(byNewest), received: received.sort(byNewest) };
  }

  /** One parcel the caller is a party to (owner-scoped) — the authenticated twin + timeline, or 404. */
  consumerParcel(id: string, reader: Reader | string, say: SayWhy = inEnglish): ConsumerParcelView {
    const who = readerOf(reader);
    const p = this.parcels.get(id);
    if (!p || !who.phoneHash || (!isFor(this.receiverOf(p), who) && !isFor(this.senderOf(p), who))) {
      throw refused('NOT_FOUND', said('refuse.parcel.noSuchParcel')); // do not confirm a parcel exists to a non-party
    }
    return this.toConsumerView(p, who, true, say); // detail: carries the in-app collect token
  }

  /**
   * The parcel a receiver may act on, for callers OUTSIDE this class.
   *
   * Returns it rather than a boolean, and 404s rather than 403s, for the same reason receiverParcel does:
   * telling a stranger that a parcel exists but is not theirs is telling them something about somebody
   * else's business.
   */
  requireReceiver(id: string, reader: Reader | string): Parcel {
    return this.receiverParcel(id, readerOf(reader));
  }

  /** Whether this reader sent it: what lets a person read the tax invoice for their own send. */
  sentBy(id: string, reader: Reader | string): boolean {
    const p = this.parcels.get(id);
    return Boolean(p) && isFor(this.senderOf(p!), readerOf(reader));
  }

  /** The parcel a RECEIVER may act on (PoD / dispute) — receiver-scoped, or 404 (existence not confirmed). */
  private receiverParcel(id: string, who: Reader): Parcel {
    const p = this.parcels.get(id);
    if (!p || !who.phoneHash || !isFor(this.receiverOf(p), who)) throw refused('NOT_FOUND', said('refuse.parcel.noSuchParcel'));
    return p;
  }

  /**
   * S23 — the receiver attaches their own delivered-state photo (proof of what they received). Their
   * record, kept alongside the agent's handover photo; not a dispute. Only after delivery, only theirs.
   */
  attachPod(id: string, reader: Reader | string, byDid: string, photoRef: string, say: SayWhy = inEnglish): ConsumerParcelView {
    const who = readerOf(reader);
    const p = this.receiverParcel(id, who);
    if (p.status !== 'Delivered') throw refused('INVALID_STATE', said('refuse.parcel.addAPhotoOnceTheParcel'));
    if (!photoRef) throw refused('PHOTO_REQUIRED', said('refuse.parcel.aPhotoIsRequired'));
    this.media.requireHeld(photoRef, byDid, { type: 'parcel', id: p.parcelId }); // round 31 — theirs, of this parcel alone
    p.buyerPodPhotoRef = photoRef;
    this.media.adopt(photoRef, byDid, { type: 'parcel', id: p.parcelId }, 'pod'); // shipment-proof; already terminal → anchor
    this.media.anchorParcelTerminal(p.parcelId);
    this.persist(p);
    return this.toConsumerView(p, who, true, say);
  }

  /**
   * S23 — the receiver files a delivery dispute from their app (reason + delivered-state photo) → Disputed.
   * Routed by origin (O3): a VENDOR order notifies the vendor via the S15 HMAC outbox (the ParcelDisputed
   * relay skips non-vendor parcels); a PEER send routes to the control tower (the Buyer_Dispute flag) and
   * the sender (their sent twin flips to Disputed). Adjudication stays control-tower/ops.
   */
  buyerDispute(id: string, reader: Reader | string, byDid: string, reason: string, photoRef: string, say: SayWhy = inEnglish): ConsumerParcelView {
    const who = readerOf(reader);
    const p = this.receiverParcel(id, who);
    if (p.status !== 'Delivered') throw refused('INVALID_STATE', said('refuse.parcel.youCanReportAProblemOnce'));
    // ONE REPORT TO A PARCEL. A case that closed itself with a report leaves the parcel "delivered" again, so a second
    // report would open a second case over the first — and the report already handed to an insurer would describe a
    // problem that is no longer on the record.
    if (p.dispute) throw refused('INVALID_STATE', said('refuse.parcel.alreadyReported'));
    if (!reason?.trim() || !photoRef) throw refused('DISPUTE_INCOMPLETE', said('refuse.parcel.aReasonAndAPhotoAre'));
    // The problem photo must be its OWN media, not the delivered-state PoD reused — else one image serves
    // two roles and its retention gets confused (S26). Force a distinct capture.
    if (photoRef === p.buyerPodPhotoRef) throw refused('DISPUTE_INCOMPLETE', said('refuse.parcel.takeANewPhotoOfThe'));
    this.media.requireHeld(photoRef, byDid, { type: 'parcel', id: p.parcelId }); // round 31 — theirs, taken for this
    // The goods are already with the receiver here, so a closed case returns the parcel to Delivered —
    // which is what it factually is, whatever the outcome of the claim about its condition.
    p.dispute = { state: 'open', origin: 'buyer', fromStatus: p.status, reason, raisedBy: byDid, raisedAt: new Date().toISOString() };
    p.status = 'Disputed';
    p.buyerDisputeReason = reason;
    p.buyerDisputePhotoRef = photoRef; // the problem-photo gets its OWN durable home — never overwrites the PoD
    p.buyerDisputedBy = byDid;
    // S26: link the problem photo to the dispute-evidence bin, and put ALL the parcel's evidence (the PoD
    // that delivery already put on a 90-day clock + this photo) on one dispute-evidence clock, so the proof
    // needed to adjudicate is not swept mid-case and the dispute photo's clock actually starts.
    this.media.adopt(photoRef, byDid, { type: 'parcel', id: p.parcelId }, 'dispute');
    this.media.holdParcelForDispute(p.parcelId);
    p.disputeReason = p.disputeReason ?? reason; // the vendor callback + control-tower flag read this field
    // The scan note stays generic: the free-text reason lives in buyerDisputeReason (receiver-gated), so it
    // is never copied into the timeline, which both parties (including the sender) can read.
    this.scan(p, 'Disputed', byDid, said('scanNote.buyerDispute'));
    void this.events.publish(GlosEvent.Pudo.ParcelDisputed, { parcelId: id, reason, photoProofRef: photoRef, vendorId: p.vendorId, externalOrderId: p.externalOrderId, origin: 'buyer' }, { source: 'pudo' }).catch(() => undefined);
    this.makeReport(p);
    if (!paysItself(p)) this.closeWithReport(p);
    return this.toConsumerView(p, who, true, say);
  }

  /**
   * Full order detail for the external merchant console (`GET /vendors/:id/orders/:parcelId`).
   *
   * PICKED field by field — see `vendorOrderDetailOf`. It used to be the stored parcel with two fields
   * deleted, which is the shape S25 already caught once: a deny-list only knows about the fields that
   * existed when somebody last thought about it, and every money field added since had joined a merchant's
   * screen on the day it was written.
   */
  vendorOrderView(vendorId: string, parcelId: string, say: SayWhy = inEnglish): VendorOrderDetail {
    const p = this.require(parcelId);
    if (p.vendorId !== vendorId) throw refused('NOT_FOUND', said('refuse.parcel.orderDoesNotBelongToThis'));
    return vendorOrderDetailOf(p, say);
  }

  private toConsumerView(p: Parcel, who: Reader, withToken = false, say: SayWhy = inEnglish): ConsumerParcelView {
    const relation = isFor(this.receiverOf(p), who) ? 'received' : 'sent';
    // An account moved WITHOUT its PIN is not shown a code for the day in which the move can be undone — neither a
    // parcel's own, nor the one of somebody named to collect it. Asked of the account that is READING.
    const heldUntil = this.persons?.codesHeldUntil(who.personDid);
    const holding = this.holdingOwed(p);
    // 2026-11-06 — its shop closed: the shops the driver with it picked, to choose from (its receiver only).
    const shopChoice = relation === 'received' ? this.shopChoiceView?.(p.parcelId) : undefined;
    const view: ConsumerParcelView = {
      parcelId: p.parcelId,
      did: p.did, // DT — the twin's stable id
      relation,
      // 2026-11-21 — paid online when booked (5a): to its sender, and the label to print at home, until it is handed in.
      ...(relation === 'sent' && p.paidOnline ? { paidOnline: { at: p.paidOnline.at, amount: p.paidOnline.amount, currency: p.paidOnline.currency, test: p.paidOnline.test } } : {}),
      ...(relation === 'sent' && p.paidOnline && p.label?.svg && p.status === 'Created' ? { label: p.label.svg } : {}),
      // 2026-12-22 — what its sender paid, on every parcel and not only while booked; and, paid online and called off, the money back.
      ...(relation === 'sent' && this.paidOf(p) ? { paid: this.paidOf(p) } : {}),
      ...(relation === 'sent' && p.paidOnline && this.refundView?.(p.parcelId) ? { refund: this.refundView(p.parcelId) } : {}),
      ...(relation === 'sent' && p.weightFound ? { weightFound: p.weightFound } : {}),
      ...(shopChoice ? { shopChoice } : {}),
      direction: p.direction,
      status: p.status,
      originZone: p.originZone,
      destZone: p.destZone,
      size: p.size,
      fragile: p.fragile,
      items: p.items,
      trackingKey: p.trackingKey,
      vendorOrder: Boolean(p.vendorId),
      // 2026-12-30 — sold in a chat: what its buyer pays its seller before it is handed over, and whether the seller has it.
      ...(p.sale && !p.sale.backAt ? { sale: { total: p.sale.total, currency: p.sale.currency, lookFirst: p.sale.lookFirst, paid: Boolean(p.sale.paidAt), ...(p.sale.waitingSince ? { waiting: true } : {}), ...(p.sale.unwantedAt ? { unwanted: true } : {}) } } : {}),
      ...(this.isSameShop(p) ? { sameShop: true } : {}),
      ...((p.carrier ?? p.carrierBooked) ? { carriedBy: (p.carrier ?? p.carrierBooked)!.name } : {}),
      // 2026-11-06 — the sender's own booking, not dropped off yet: where, and what the counter takes for it — so they may move it.
      ...(relation === 'sent' && !p.vendorId && p.status === 'Created' && p.originAgentDid ? { dropOff: { did: p.originAgentDid, shopName: this.agents.find(p.originAgentDid)?.shopName ?? '', price: p.carrierBooked?.price ?? p.shipmentCost ?? 0, ...((p.carrierBooked?.currency ?? p.currency) ? { currency: p.carrierBooked?.currency ?? p.currency } : {}), ...(p.carrierBooked ? { carrier: this.bookedCarrierNow(p, p.carrierBooked) } : {}) } } : {}),
      createdAt: p.acceptedAt,
      updatedAt: p.scans.length ? p.scans[p.scans.length - 1].at : p.acceptedAt,
      // 2026-12-09 — each step's note in the reader's language (C2), as the shop's and the store's timelines say it.
      // 2026-12-17 — a step kept aboard when its driver's shift ended carries why (E13): the reason only, never the driver's own words.
      timeline: p.scans.map((s) => ({ at: s.at, status: s.status, note: scanNoteOf(s, say), ...(s.dealtWith ? { dealtWith: s.dealtWith } : {}), ...(s.leftAboard ? { leftAboard: s.leftAboard } : {}) })),
      // 2026-12-16 — a closed box dealt with under its country's rule: said so, in place of "Voided".
      ...(dealtWithOf(p) ? { dealtWith: dealtWithOf(p) } : {}),
      // 2026-12-17 — kept aboard its vehicle overnight, and still there (E13): why, and since when.
      ...(leftAboardOf(p) ? { leftAboard: leftAboardOf(p) } : {}),
      // 2026-11-15 — who has it now, named as we contract with them (plan R1): to its sender and its receiver alike.
      ...this.nowWithOf(p),
      ...(runningLate(p) ? { runningLate: runningLate(p) } : {}),
      // 2026-12-13 — its way, stop by stop: the shops and hubs, passed, here, next (parcel-way.ts). To its sender and its receiver alike.
      ...(this.wayFor(p) ? { way: this.wayFor(p) } : {}),
      // 2026-12-18 — what waiting at its shop costs, before it runs: to its sender and its receiver alike (waitingOf).
      ...(this.waitingOf(p) ? { waiting: this.waitingOf(p) } : {}),
      // 2026-12-29 — at the shop, and its receiver not reached in the app: to its sender, with the place to pass on.
      ...(relation === 'sent' && isCollectable(p.status) && this.untoldView?.(p) ? { tellReceiver: this.placeToPassOn(p) } : {}),
      // 2026-11-19 — a parcel abroad: where it stands at customs, and what is paid and to whom (step 3).
      ...(p.border ? { abroad: abroadViewOf(p) } : {}),
      // The receiver's OWN photos + free-text reason are theirs alone — the sender's sent-twin sees the
      // status flip to Disputed, never the buyer's evidence or the words they wrote for the control tower.
      podPhotoRef: relation === 'received' ? p.buyerPodPhotoRef : undefined,
      disputePhotoRef: relation === 'received' ? p.buyerDisputePhotoRef : undefined,
      disputeReason: relation === 'received' && p.status === 'Disputed' ? (p.buyerDisputeReason ?? p.disputeReason) : undefined,
      ...(disputeOutcomeOf(p) ? { disputeOutcome: disputeOutcomeOf(p) } : {}),
      // The receiver's to open and pass on — and the sender's to read and keep a copy of (the user, 2026-10-15).
      ...(p.dispute || p.lost ? { damageReport: { number: `DCR-${p.parcelId}` } } : {}),
      // Declared lost by staff after a search, and found again: when, and in the words staff wrote — never who. Where the server
      // wrote where it turned up (found in a bag), said in the reader's language (2026-12-09, C2).
      ...(p.lost ? { lost: { declaredAt: p.lost.declaredAt, reason: p.lost.reason, ...(p.lost.foundAt ? { foundAt: p.lost.foundAt, foundNote: foundNoteOf(p.lost, say) } : {}) } } : {}),
      // Turned round at a hub (2026-10-27): on the parcel taking goods back, the one it takes back (its only party is their
      // sender). On the one turned round, its sender reads which parcel takes it back; its receiver only that it went back —
      // the goods are not theirs to follow.
      ...(p.returnOf ? { returnOf: p.returnOf.parcelId } : {}),
      // …except goods already on their way back to their sender (returnOf): those are the reader's own, coming to them — to a
      // shop, or to their own door as a load (2026-10-27).
      ...(p.returnParcelId || p.returnLoad ? (relation === 'sent' && p.returnParcelId ? { returnParcelId: p.returnParcelId } : relation === 'received' && !p.returnOf ? { wentBack: true } : {}) : {}),
      // The closed-window facts, receiver-only — see ConsumerParcelView. The owed figure is DERIVED here
      // rather than left to the app, so the number somebody reads on their phone and the number the
      // counter asks for cannot come from two different pieces of arithmetic.
      ...(relation === 'received'
        ? {
            unclaimedAt: p.unclaimedAt,
            extensionsUsed: p.extensionsUsed,
            receiverResponse: p.receiverResponse,
            relinquishedAt: p.relinquishedAt,
            // 2026-12-14 — nobody answered before its holding stopped: staff decide now, and it is still theirs till then.
            ...(p.noAnswerAt ? { noAnswerAt: p.noAnswerAt } : {}),
            ...(p.collectProxy ? { collectProxy: { name: p.collectProxy.name, ...(heldUntil || p.otpLockedAt ? {} : { code: p.collectProxy.code }) } } : {}),
            // It was sent to a number this account has moved off, and reached it because the number is still its own.
            // The sender does not know: the receiver is the one who can tell them.
            ...(Boolean(p.receiverPhoneHash) && p.receiverPhoneHash !== who.phoneHash && !TERMINAL_STATUSES.has(p.status) ? { sentToOldNumber: true } : {}),
            // The figure and the money the counter will ask for (collect) — never a bare figure the receiver must guess.
            ...(p.unclaimedAt && holding.amount > 0 ? { holdingOwed: holding.amount, holdingCurrency: holding.currency } : {}),
            // Turned round at a hub (2026-10-27): what the counter takes in cash as they collect it — the way back.
            // 2026-12-18 — with the days its first parcel waited, where they are part of it (dueShown).
            ...(dueShown(p) ? { payAtCollection: dueShown(p) } : {}),
          }
        : {}),
    };
    // The in-app release token — QR (scanned) + the code (typed/spoken fallback). Detail view only, so the
    // secret leaves the vault of the twin no wider than it must. Who may see it, and when, differs by how
    // the parcel was born:
    //
    //  - VENDOR ORDER (S22, unchanged): the RECEIVER only, and only once it is collectable. The store is
    //    the buyer's relay, so nobody else needs it from us.
    //  - PEER SEND: the SENDER as well, from the moment they hand the parcel over — they are the source of
    //    the code in the physical world and the only free channel to a receiver with no smartphone ("your
    //    code is 4821", over the call they were making anyway). Withholding it from the sender is what
    //    forced the destination shop to read the code aloud, which is no check at all. The receiver sees it
    //    from mint too: there is nothing to collect early, and a code you can look up before you travel is
    //    the difference between a wasted trip and a collected parcel.
    if (withToken) {
      const secret = this.codeShownTo(p, relation);
      // Said, not just withheld: the screen tells them from when it shows, so nobody stands at a counter wondering.
      if (secret && heldUntil) view.codeHeldUntil = heldUntil;
      // 2027-01-02 — closed by too many wrong ones: it opens nothing any more, so it is not shown, and a new one is a tap away (renewOwnCode).
      else if (secret && p.otpLockedAt) view.codeClosed = true;
      else if (secret) view.collectToken = { code: secret, qrPayload: `sbg:collect:${secret}` };
    }
    return view;
  }

  /**
   * P3 — WHOSE PROMISE, WHO ANSWERS, AND WHAT IS COVERED, for goods taken in at this shop.
   *
   * Computed from the same presence the door refuses with, so the words on the counter and the refusal
   * behind them cannot drift apart. Cover passes through `coverCeiling`: where no provision can pay an
   * award, the figure is zero because nothing can honour a larger one — not because nobody set it.
   */
  takeInTerms(agentDid: string, payerJurisdiction?: string): TakeInTerms {
    const agent = this.agents.get(agentDid);
    const country = this.agents.countryOf(agent);
    const promise = this.presence.takeInPromise(country, payerJurisdiction);
    const { level, heldSince } = this.presence.resolve(country);
    if (promise !== 'ours') {
      const phone = promise === 'theirs' ? this.phonePriceAt(country) : undefined;
      const carrierPays = promise === 'theirs' && !this.partners?.partnerAt(country);
      // 2026-12-26 — by name: the carriers with our permission, each with its prices and what this shop earns.
      const carriers = carrierPays ? this.desk?.choicesFor(agentDid, country) : undefined;
      return { promise, jurisdiction: country, level, coverLimit: 0, coverBasis: 'none', currency: phone?.currency ?? carriers?.[0]?.currency ?? NETWORK_CURRENCY, ...(carriers ? { carriers } : {}), cashAccepted: false, paidOut: false, ...(heldSince ? { onHold: true } : {}), ...(phone ? { payByPhone: phone } : {}), ...(carrierPays ? { carrierPays: true } : {}) };
    }
    // This country's sister where one exists; otherwise the payer's, the leg here being a service it bought.
    const entityId = this.agents.entityIdOrNone(agent) ?? (payerJurisdiction ? this.entities.forJurisdiction(payerJurisdiction)?.entityId : undefined);
    const entity = entityId ? this.entities.get(entityId) : undefined;
    const limit = entity ? this.presence.coverCeiling(entity.jurisdiction, this.entities.insuranceFor(entity.entityId).freeLimit) : 0;
    const counterPay = this.counterPay?.offerAt(agentDid);
    return {
      promise,
      jurisdiction: country,
      level,
      ...(entity ? { answeredBy: entity.name } : {}),
      coverLimit: limit,
      coverBasis: limit > 0 ? 'free-limit' : 'no-stated-limit',
      currency: entity?.currency ?? NETWORK_CURRENCY,
      // 2026-12-27 — a country that takes no cash at its counters: refused only where a payment by phone or QR code works.
      cashAccepted: this.presence.can(country, 'cashOnDelivery') && (!counterPay || counterCashOn(country)),
      ...(counterPay ? { counterPay } : {}),
      paidOut: this.presence.can(country, 'payouts'),
    };
  }

  /**
   * The same terms for a parcel booked BEFORE it reached the counter. Its cover was stamped when it was
   * sold, so that figure — not today's free limit — is what the counter repeats.
   */
  intakeTermsFor(parcel: Parcel): TakeInTerms {
    const terms = this.takeInTerms(parcel.originAgentDid!, this.payerJurisdictionOf(parcel));
    if (terms.promise !== 'ours' || parcel.coverLimit == null) return terms;
    const declared = Boolean(parcel.declaredValue) && parcel.coverLimit > 0;
    return {
      ...terms,
      coverLimit: parcel.coverLimit,
      coverBasis: declared ? 'declared' : parcel.coverLimit > 0 ? 'free-limit' : 'no-stated-limit',
      currency: parcelCurrency(parcel),
    };
  }

  /** Where the money for a booked parcel came from: the sister that sold it. Absent for a walk-up. */
  private payerJurisdictionOf(parcel: Parcel): string | undefined {
    const entityId = parcel.collectingEntityId ?? parcel.sellerEntityId;
    return entityId ? this.entities.get(entityId).jurisdiction : undefined;
  }

  /**
   * The door for a parcel booked elsewhere. P2 asked it only of the walk-up, so a country moved down the
   * ladder still let a pre-paid parcel in; this asks the same question and stamps the same answer.
   */
  private admitBooked(parcel: Parcel, agentDid: string): void {
    const agent = this.agents.get(agentDid);
    const promise = this.presence.takeInPromise(this.agents.countryOf(agent), this.payerJurisdictionOf(parcel));
    if (promise === 'none') {
      this.presence.refuseHeld(this.agents.countryOf(agent));
      throw refused('FORBIDDEN', said('refuse.parcel.nothingCanBeTakenInAt', { shopName: agent.shopName, country: this.agents.countryOf(agent) }));
    }
    parcel.takeInPromise = promise;
  }

  /**
   * P2b — THE MINT'S DOOR. A quote asked its own door when it was priced, but a HELD quote is redeemed
   * without being priced again, and a country can move down the ladder in between. So the mint asks again:
   * may we charge anyone anywhere on this route, and may the shops at its ends take goods in at all.
   */
  private requireSellable(quote: ShipmentQuote, shopDids: Array<string | undefined>): void {
    // A shop held over its national ID is named by no new parcel, at either end.
    for (const did of shopDids) this.agents.assertNamedAtMint(did);
    // A purchased stop (P4) is bought by the seller, so it only has to be allowed to take goods in.
    // 2026-12-26 — a partner on hold takes in nothing new (requireTakeIn).
    for (const node of quote.nodes ?? []) node.purchased ? this.presence.requireTakeIn(node.country, false) : this.presence.require(node.country, 'merchantOfRecord');
    if (quote.sellerEntityId) this.presence.require(this.entities.get(quote.sellerEntityId).jurisdiction, 'merchantOfRecord');
    for (const did of shopDids) if (did) this.presence.requireTakeIn(this.agents.countryOf(this.agents.get(did)), false);
  }

  /** Screen 1 — Accept Parcel (ingest). */
  /**
   * 2026-11-13 — TEST MODE (T4, T5): where a parcel touches a country being tested, everyone named on it must be on that
   * country's test list, so no member of the public is drawn in; and the parcel is marked a test, counted in no report.
   * `refuse` false: it already happened (a take-in kept with no signal) — marked, not refused.
   */
  private testMarkOf(countries: Array<string | undefined>, people: Array<{ phone?: string; phoneHash?: string; who: Said }>, refuse = true): { test?: true } {
    const testing = [...new Set(countries.filter((c): c is string => Boolean(c)))].filter((c) => this.presence.testing(c));
    if (refuse) {
      for (const c of testing) {
        for (const p of people) {
          const hash = p.phoneHash ?? (p.phone ? hashPhone(p.phone) : undefined);
          if (!this.presence.isTester(c, hash)) this.presence.requireTester(c, undefined, p.who);
        }
      }
    }
    return testing.length ? { test: true } : {};
  }

  /**
   * 2026-11-18 — A PARCEL ABROAD AT THE COUNTER (step 2b): nothing for a parcel staying in the country; for one to another, the
   * route, its price and its declaration, or refused by name — no route on, no declaration, not cash, an invoice in no money,
   * the same photo given twice, a photo we do not hold. Asked before anything is written.
   */
  private abroadOf(input: AcceptInput, agent: ReturnType<AgentService['get']>): { route: BookedRoute; quote: ShipmentQuote; customs: CustomsDeclaration; declaration: NonNullable<AcceptInput['abroad']>; border: Omit<ParcelBorder, 'papers'> } | undefined {
    if (!input.destPudoDid) return undefined;
    const dest = this.agents.get(input.destPudoDid);
    const from = this.agents.countryOf(agent);
    const to = this.agents.countryOf(dest);
    if (to === from) return undefined;
    // 2026-11-23 — to another EU country it goes on its road route, priced by it (the controller worked it out): no parcel abroad.
    if (input.walkInQuote?.byRoad) return undefined;
    const name = (c: string) => catalogueEntry(c)?.name ?? c;
    if (!input.abroadRoute || !input.abroadQuote) {
      throw refused('CUSTOMS_INCOMPLETE', said('refuse.parcel.shopNameIsInAnotherCountryAnd', { shopName: dest.shopName, fromName: countryShown(name(from), from), toName: countryShown(name(to), to) }), { fromCountry: from, toCountry: to });
    }
    const d = input.abroad;
    if (!d) throw refused('CUSTOMS_INCOMPLETE', said('refuse.parcel.shopNameIsInAnotherCountrySo', { shopName: dest.shopName }), { missing: ['declaration'] });
    if ((input.paymentMode ?? 'cash') !== 'cash' && !input.paymentId) throw refused('INVALID_INPUT', said('refuse.parcel.aParcelAbroadIsPaidAt'), { field: 'paymentMode' });
    if (!isKnownCurrency(d.currency)) throw refused('INVALID_INPUT', said('refuse.parcel.currencyIsNotACurrencyAny', { currency: d.currency }), { field: 'abroad.currency' });
    if (new Set([input.dropoffPhotoRef, d.invoicePhotoRef, d.contentsPhotoRef]).size !== 3) {
      throw refused('PHOTO_REQUIRED', said('refuse.parcel.theParcelItsInvoiceAndWhat'), { field: 'abroad.invoicePhotoRef' });
    }
    this.media.requireHeld(d.invoicePhotoRef, input.agentDid, { type: 'parcel', id: input.parcelId }, 'abroad.invoicePhotoRef');
    this.media.requireHeld(d.contentsPhotoRef, input.agentDid, { type: 'parcel', id: input.parcelId }, 'abroad.contentsPhotoRef');
    const route = input.abroadRoute;
    const customs = declareFor({
      crossings: input.abroadQuote.crossings,
      items: [{ name: d.contents.trim(), qty: d.itemCount }],
      declaredValue: d.declaredValue,
      currency: d.currency.trim().toUpperCase(),
      exporterId: hashPhone(input.senderMobile) || input.agentDid,
      importerRef: hashPhone(input.receiverMobile) || undefined,
      namedPlace: `${dest.shopName}, ${dest.zone}`,
      at: new Date().toISOString(),
      context: 'This parcel',
    });
    const size = input.abroadQuote.size === 'HEAVY' ? 'L' : input.abroadQuote.size;
    return {
      route,
      quote: input.abroadQuote,
      customs,
      declaration: d,
      border: {
        from: route.from,
        to: route.to,
        departure: { ...route.departure },
        arrival: { ...route.arrival },
        carrier: { ...route.carrier },
        routePrice: route.prices[size],
        currency: route.prices.currency,
        seal: d.seal.trim(),
        invoicePhotoRef: d.invoicePhotoRef,
        senderName: d.senderName.trim(),
        receiverName: d.receiverName.trim(),
      },
    };
  }

  accept(input: AcceptInput): Parcel {
    if (this.parcels.has(input.parcelId)) throw refused('PARCEL_EXISTS', said('refuse.parcel.parcelParcelIdAlreadyExists', { parcelId: input.parcelId }));
    if (!input.dropoffPhotoRef) throw refused('PHOTO_REQUIRED', said('refuse.parcel.aDropOffPhotoIsMandatory'));
    // Round 31 — the shop's own photo, of this parcel and nothing else: refused before anything is written.
    this.media.requireHeld(input.dropoffPhotoRef, input.agentDid, { type: 'parcel', id: input.parcelId }, 'dropoffPhotoRef');
    // 2026-11-05 — SAME-SHOP COLLECTION: a parcel collected at the shop taking it in (it was refused). It needs its price,
    // which the route works out — one stop, the shop's fee once, no transport — and is handed in by the controller.
    const sameShop = Boolean(input.destPudoDid) && input.destPudoDid === input.agentDid;
    if (sameShop && !input.sameShopQuote) throw refused('INVALID_STATE', said('refuse.parcel.aParcelCollectedWhereItIs'));
    // 2026-11-08 — the price the counter showed is the one collected: a card's price that moved since is refused, before
    // anything is written, so the counter can say the new one. Not a take-in kept with no signal (step 3b): it happened, the
    // cash changed hands then, and it is priced at the card in force at that moment — a refusal now would only stop the
    // phone's queue. The counter compares the two when it is told the take-in arrived.
    const priced = (sameShop ? input.sameShopQuote : (input.abroadQuote ?? input.walkInQuote))?.locked.gross;
    const late = whenSeen(input.observedAt).receivedAt != null;
    if (!late && input.expectedTotal != null && priced != null && Math.abs(priced - input.expectedTotal) > 0.005) {
      throw refused('PRICE_CHANGED', said('refuse.parcel.thePriceIsNowPricedNot', { priced, expectedTotal: input.expectedTotal }), { expected: input.expectedTotal, now: priced });
    }
    const agent = this.agents.get(input.agentDid);
    // 2026-11-18 — A PARCEL ABROAD (the plan "Parcels across a border", step 2b). To a shop in another country only on a route
    // that is on, priced by it (the controller works both out), declared at this counter — what it holds, what it is worth from
    // its invoice, the seal put on it, who sends and who receives it — and paid here in cash. Refused by name before anything is
    // written. Compared shop to shop, as before: a counter with no route there still cannot paper a parcel for a border.
    const abroad = this.abroadOf(input, agent);
    // 2026-11-23 — A WALK-UP ON A ROAD ROUTE (step 3b): paid here in cash, as any parcel to another country, and only with the
    // sender's word that it holds no alcohol, tobacco, medicines or weapons (BG-2). Refused before anything is written.
    if (input.walkInQuote?.byRoad) {
      if ((input.paymentMode ?? 'cash') !== 'cash' && !input.paymentId) throw refused('INVALID_INPUT', said('refuse.parcel.aParcelToAnotherCountryIs'), { field: 'paymentMode' });
      requireNoGoodsWithOwnRules(input.walkInQuote.withinUnion, input.noGoodsWithOwnRules, 'noGoodsWithOwnRules', input.natureCode);
    }
    /**
     * THE DOOR: may goods be taken in here at all, and under WHOSE promise?
     *
     * Asked at the counter rather than trusted from registration, because a country can move down the
     * ladder while a shop stands open. A walk-up is paid AT this counter, so the payer sits in the
     * shop's own country and there is no second jurisdiction to weigh; a shipment paid for somewhere
     * else is the other path, and it is P4.
     */
    const country = this.agents.countryOf(agent);
    // The terms the counter was shown (P3) — the same computation, so the stamp below is what was said.
    const terms = this.takeInTerms(input.agentDid);
    // 2026-12-26 — a hold stops new parcels: a sender who paid by phone at this counter before it is still served.
    const promise = terms.onHold && this.askedBeforeHold(input, country) ? 'theirs' : terms.promise;
    // A parcel abroad is ours to price and to collect for: the route needs a company of ours selling here.
    if (abroad && promise !== 'ours') throw refused('FORBIDDEN', said('refuse.parcel.aParcelAbroadIsTakenIn', { country: countryShown(catalogueEntry(this.agents.countryOf(agent))?.name ?? this.agents.countryOf(agent), this.agents.countryOf(agent)) }));
    if (promise === 'none') {
      // One refusal, in words about THIS shop and THIS country — not about daughter companies, and not
      // at the far end of a money path the shopkeeper cannot see.
      // COMING (2026-10-25): the shop signed up before its country opened — said as that, and when it changes.
      if (this.agents.notOpenYet(agent)) throw refused('COUNTRY_NOT_OPEN', said('refuse.parcel.seebuygetIsNotOpenInCountry', { country: countryShown(catalogueEntry(country)?.name ?? country, country), shopName: agent.shopName }));
      this.presence.refuseHeld(country);
      throw refused('FORBIDDEN', said('refuse.parcel.nothingCanBeTakenInAt', { shopName: agent.shopName, country }));
    }

    // A walk-up is a parcel MADE here: a shop held over its national ID starts none, however it is paid for —
    // and none is made here for a held shop to hand out.
    this.agents.assertMayTakeIn(input.agentDid);
    // Round 38 — a new shop holds no more than its company's cap for it: asked before anything is written.
    this.assertShopWithinCap(input.agentDid);
    // Round 39 — and takes nothing new in without its security declaration in force.
    this.assertShopDeclared(input.agentDid);
    this.agents.assertNamedAtMint(input.destPudoDid);

    // 2026-12-27 — PAID BY PHONE OR QR CODE AT THIS COUNTER, TO OUR OWN COMPANY: priced and charged as cash is, with the payment put on
    // the shop's balance first (counter-pay.service.ts). So it is a cash parcel to everything below, and to an undo.
    const byCounter = promise === 'ours' ? input.paymentId : undefined;
    const mode: PaymentMode = byCounter ? 'cash' : (input.paymentMode ?? 'cash');

    /**
     * WHERE THE PROMISE IS THE CARRIER’S, NO MONEY OF OURS MOVES — so there is nothing for us to
     * charge. Cash at the counter is OUR cash: it consumes a platform credit and posts against a float
     * we do not hold there. The carrier prices and collects its own work, so this refuses by name
     * rather than booking a fee into a company that does not exist in that country.
     */
    if (promise === 'theirs' && mode === 'cash') this.presence.require(country, 'cashOnDelivery');
    // 2026-11-20 — NOT IN CASH, THEN BY PHONE, FIRST (the payments plan, 4b; P4-a "the payment comes before the label"): under a
    // partner's promise, a paid payment into the partner's account for this very parcel, asked at this counter; under ours, the
    // counter takes cash, and a walk-up sent as anything else is refused. Asked before anything is written.
    const byPhone = mode !== 'cash' ? this.phonePaidFor(input, promise, country, agent.shopName) : undefined;

    // 2026-12-27 — a country that takes no cash at its counters: the sender pays by phone or QR code first.
    if (promise === 'ours' && mode === 'cash' && !byCounter && !late) this.refuseCash(input.agentDid);
    // 'No money, no scan' gate applies to cash parcels (they consume a platform credit). One the sender paid by phone or QR code puts in
    // the money itself: only a shop that is closed to everything new refuses it.
    const gate = mode === 'cash' ? this.gate.canTransact(input.agentDid) : undefined;
    if (gate && !(byCounter ? gate.paidOk : gate.ok)) {
      throw refused('WALLET_INSUFFICIENT', said('refuse.parcel.insufficientFundsTopUpToAccept'));
    }
    // 2026-11-20 — …and the parcel's REAL price, not one parcel at the list price: covered by the float and its credit, asked
    // before anything is written (the payments plan, P4-a). It used to be asked only as the charge was tried, after the parcel
    // was kept — so a parcel whose route cost more than the float covered stayed kept, label and all, and unpaid.
    const price = promise === 'ours' && mode === 'cash' ? this.walkUpDue(input, sameShop, abroad) : 0;
    const paid = byCounter ? this.paidAtThisCounter(byCounter, { agentDid: input.agentDid, for: 'take_in', ref: input.parcelId, due: this.walkUpAsked(input, sameShop, abroad) }) : undefined;
    if (price > (paid?.amount ?? 0)) this.gate.requireCharge(input.agentDid, price - (paid?.amount ?? 0));

    // The redesigned counter MEASURES the parcel (dims + weight) → derive the tier + cargo class exactly
    // like the vendor/Send mint (createInbound), so a size can't be under-declared. Dims present → derive
    // (defaulting the kg for classification when weight is absent, mirroring the sibling); no dims → trust
    // the legacy declared size tier.
    const size: ParcelSize = input.dimensionsCm ? classifySize({ ...input.dimensionsCm, kg: input.weightKg ?? SIZE_WEIGHT_KG[input.size ?? 'M'] }) : input.size ?? 'M';
    const weightKg = input.weightKg ?? SIZE_WEIGHT_KG[size];
    // 2026-11-13 — where it came from (T2): a weight typed at a counter whose scale counts is weighed; otherwise the sender's word.
    const counter = this.agents.get(input.agentDid);
    const weightSource: Parcel['weightSource'] = input.weightKg == null ? undefined : scaleCounts(counter.tools, this.agents.countryOf(counter), Date.now()) ? 'weighed' : 'declared';
    const dimsCm: [number, number, number] | undefined = input.dimensionsCm ? [input.dimensionsCm.l, input.dimensionsCm.w, input.dimensionsCm.h] : undefined;
    // S30: derive the cargo class from the measurements (dims + weight). A class needing dedicated
    // transport can never be a counter parcel — refuse it here so a genuinely heavy walk-up is sent to the
    // dedicated-freight lane instead of onto the bus (the counter can't book freight yet — a later slice).
    const natureCode: CargoNature = input.natureCode ?? 'GEN';
    const cargoClass = this.cargo.classify({ kg: weightKg, dimsCm });
    if (this.cargo.dedicatedRequired(cargoClass)) {
      throw refused('CARGO_REQUIRES_DEDICATED', said('refuse.parcel.cargoClassCargoClassIsTooLarge', { cargoClass }));
    }
    // Taken in when the counter did it: a walk-up kept on the phone with no signal is not taken in when the signal came back.
    const taken = handedAt(input.observedAt, Date.now(), []);
    const now = taken.at;
    const received = taken.receivedAt ? { receivedAt: taken.receivedAt } : {};
    // 2026-11-13 — test mode: the sender and the receiver on the test list, refused before anything is written.
    const testMark = this.testMarkOf(
      [this.agents.countryOf(agent), input.destPudoDid ? this.agents.countryOf(this.agents.get(input.destPudoDid)) : undefined, ...(input.walkInQuote?.nodes ?? []).map((n) => n.country)],
      [{ phone: input.senderMobile, who: said('refuse.presence.what.sendingFromThisNumber') }, { phone: input.receiverMobile, who: said('refuse.presence.what.sendingToThisNumber') }],
      !taken.receivedAt,
    );
    // 2026-12-26 — where we only match, the trip is sold by a carrier with our permission, by name, at its price: refused with none.
    const soldTrip = promise === 'theirs' && this.desk && !this.partners?.partnerAt(country) ? this.tripSoldBy(this.desk, input, country, size, late, agent) : undefined;
    const anchorTxId = this.ledger.anchor({ p: input.parcelId, a: input.agentDid, s: size, dest: input.destZone, photo: input.dropoffPhotoRef, at: now, ...received }).txId;
    const parcel: Parcel = {
      parcelId: input.parcelId,
      did: this.mintShipmentDid(input.parcelId, 'outbound'), // DT — the twin's stable GLOS identity, minted at creation
      ...(input.nothingForbidden ? { forbiddenWord: { at: new Date().toISOString(), by: 'counter' as const } } : {}),
      direction: 'outbound',
      size,
      dimensionsCm: input.dimensionsCm,
      weightKg,
      ...(weightSource ? { weightSource } : {}),
      ...(weightSource === 'weighed' ? { weighed: { kg: weightKg, at: now, by: input.agentDid, siteName: counter.shopName } } : {}),
      cargoClass,
      natureCode,
      fragile: input.fragile ?? false,
      originAgentDid: input.agentDid,
      committedNodeDid: input.agentDid,
      originZone: agent.zone,
      destZone: input.destZone,
      destAgentDid: input.destPudoDid, // optional nominated destination PUDO (else set at arrive)
      // R1 — a walk-up is paid at this counter, so the shop's own sister collects.
      // Absent where the promise is the carrier’s: no sister of ours is party to it, and naming one
      // would post into a company that does not operate in that country.
      // …and the cover the counter STATED, so a claim is judged against the words the shopkeeper read out
      // rather than a sanity bound nobody was told about. Zero keeps its meaning: no limit stated.
      ...(promise === 'ours' ? { collectingEntityId: this.agents.entityIdOf(agent), coverLimit: terms.coverLimit } : {}),
      // Kept on the parcel rather than derived later: a country can move while goods sit on a shelf,
      // and the promise made at the counter is the promise that was made.
      takeInPromise: promise,
      // 2026-11-20 — the carrier pays every hand itself, where nobody holds money (P4-g): said on its label.
      ...(promise === 'theirs' && !this.partners?.partnerAt(country) ? { carrierPays: true } : {}),
      ...(soldTrip ? { carrier: soldTrip } : {}),
      senderMobile: input.senderMobile,
      receiverMobile: input.receiverMobile,
      senderPhoneHash: hashPhone(input.senderMobile) || undefined,
      receiverPhoneHash: hashPhone(input.receiverMobile) || undefined,
      ...testMark,
      dropoffPhotoRef: input.dropoffPhotoRef,
      paymentMode: mode,
      status: 'At_PUDO',
      acceptedAt: now,
      // The release code is born HERE, with the sender standing at the counter — not at the far end when
      // the parcel arrives. It used to be minted by arrive() and handed to the destination agent, which
      // meant the only party who could hand the goods over was also the only party who knew the secret:
      // they read it aloud and the customer repeated it back, so the check proved nothing. Now the sender
      // leaves with it (drop-off slip / their twin) and passes it to the receiver over the channel they
      // already use, exactly as a store tells its buyer. The releasing shop never sees it.
      otp: releaseOtp(),
      otpAttempts: 0,
      // Walk-up parcels track too (S14): the sender SMS carries this key, exactly as the
      // vendor flow's does. Public surface, no PII — inbound parcels had it since day one
      // and the counter flow simply never minted one.
      trackingKey: `T-${randomBytes(5).toString('hex').toUpperCase()}`,
      // Born at this counter — and held by it from the same moment, because a walk-up is created BY the
      // shop taking it. The sender's own leg happened off the network, on the way here.
      birthplace: { kind: 'counter', atId: input.agentDid, label: agent.shopName, location: agent.location, at: now },
      custody: [{ holderId: input.agentDid, holderKind: 'shop', from: now, ...noteLine(said('custodyNote.takenInAtCounter')), ...received }],
      scans: [{ at: now, status: 'CREATED', by: input.agentDid, note: agent.shopName, anchorTxId, ...received }],
    };
    // DT — a printable label at creation for OUTBOUND too (the counter flow never issued one). Direction-aware:
    // shows the public tracking key, not a collection code. Persisted so it can be reprinted.
    if (sameShop && input.sameShopQuote) Object.assign(parcel, this.pricedFrom(input.sameShopQuote));
    // 2026-11-18 — a parcel abroad keeps its price by its route, its declaration, and the route as it stood (step 2b).
    else if (abroad) Object.assign(parcel, this.pricedFrom(abroad.quote), { customs: abroad.customs, contentPhotoRef: abroad.declaration.contentsPhotoRef, border: { ...abroad.border, papers: { svg: '' } } });
    // A walk-up priced from its country's card keeps that price and what it was made of, as a booking does.
    else if (input.walkInQuote) Object.assign(parcel, this.pricedFrom(input.walkInQuote));
    // 2026-11-23 — and the sender's word, where it goes on a road route to another EU country.
    if (input.walkInQuote?.withinUnion) parcel.withinUnion = { ...input.walkInQuote.withinUnion, saidNoneAt: now };
    // A same-shop parcel goes on this shop's shelf now: the slot FIRST, before the parcel is kept — a full shelf refuses
    // the take-in with nothing written, rather than keeping a parcel that is ready to collect and on no shelf.
    if (sameShop) parcel.binSlot = this.shelf.assign(input.agentDid, parcel.parcelId, parcel.size);
    // 2026-11-05 — any other walk-up is told where it goes, as a booking is: the open bag for its next stop, or a shelf slot.
    else this.placeTakenIn(parcel, input.agentDid);
    if (byPhone) Object.assign(parcel, { paidStatus: 'ParcelPaid', paidByPhone: byPhone });
    if (paid) Object.assign(parcel, { paidStatus: 'ParcelPaid', paidAtCounter: paid });
    parcel.label = this.label(parcel);
    if (parcel.border) parcel.border.papers = { svg: this.borderPapers(parcel) };
    this.parcels.set(parcel.parcelId, parcel);
    if (byPhone) this.hub?.use(byPhone.paymentId, parcel.parcelId);
    // 2026-12-27 — what the sender paid goes onto the shop's balance, before the parcel's price comes off it below.
    if (paid) this.counterPay!.use(paid.paymentId, paid.amount, parcel.parcelId);
    // The account each number is certainly for today, so the parcel stays theirs when the number does not.
    this.keep(parcel.parcelId, { sender: this.accountAt(parcel.senderPhoneHash), receiver: this.accountAt(parcel.receiverPhoneHash) });
    // S26: attach the drop-off proof to this parcel → shipment-proof bin (clock starts at terminal state).
    this.media.adopt(input.dropoffPhotoRef, input.agentDid, { type: 'parcel', id: parcel.parcelId }, 'dropoff');
    if (abroad) {
      this.media.adopt(abroad.declaration.invoicePhotoRef, input.agentDid, { type: 'parcel', id: parcel.parcelId }, 'invoice');
      this.media.adopt(abroad.declaration.contentsPhotoRef, input.agentDid, { type: 'parcel', id: parcel.parcelId }, 'content');
    }

    /**
     * OUR MONEY MOVES ONLY WHERE OUR PROMISE STANDS.
     *
     * A parcel taken in under the carrier's promise is a RECORD, not a transaction: no shipping charged
     * to a float we do not hold, no labour accrued by a company that does not operate there. What the
     * network still does is the thing it went there to do — hold the custody chain, and prove it.
     */
    if (promise === 'ours' && mode === 'cash' && (sameShop || abroad || input.walkInQuote) && parcel.shipmentCost != null) {
      // Collected in cash against the price its route gave — the shop's fee once, our fee, the tax — and remitted, tax and
      // all, as a Send parcel's is; then the shop is paid its take-in, which meets its own fee (takeInPayOf).
      const due = parcel.shipmentCost ?? 0;
      if (due > 0) this.gate.chargeShipping(input.agentDid, due, parcel.parcelId, parcel.shipmentTax, parcel.shipmentProvision);
      const pay = this.takeInPayOf(input.agentDid, parcel);
      parcel.intakeLabour = pay;
      this.gate.payLabour(input.agentDid, pay, parcel.parcelId, 'parcel', parcel.sellerEntityId, 'take_in');
    } else if (promise === 'ours') {
      if (mode === 'cash') {
        const rule = this.wholesaleTax(input.agentDid);
        // What a parcel costs at this shop's company today — kept on the parcel, like the tax rate beside it.
        const price = this.amountsAt(input.agentDid).wholesale;
        parcel.intakeCharge = price;
        // 2026-12-22 — what the sender was asked in cash: the shop's own price per parcel ("You charge … per parcel"); the
        // network's price comes off its balance, and the difference is the shop's. What its cash-up counts (shop-cash-up.ts).
        const asked = this.agents.find(input.agentDid)?.pricePerParcel;
        if (typeof asked === 'number' && asked >= 0) parcel.counterAsked = Math.round(asked * 100) / 100;
        const bill = taxOn(price, rule.ratePct);
        // Stamped, so the void refund reverses the rate this parcel was CHARGED at rather than whatever
        // the sister's rate happens to be at the moment somebody voids it. `shipmentTax` deliberately
        // stays unset: this parcel has no `shipmentCost`, and a tax stamped on a cost that does not exist
        // is a figure nothing can be reconciled against.
        parcel.taxPct = rule.ratePct;
        parcel.taxLabel = rule.label;
        this.gate.chargeShipping(input.agentDid, bill.gross, parcel.parcelId, bill.tax);
      } else {
        const pay = this.takeInPayOf(input.agentDid, parcel);
        parcel.intakeLabour = pay;
        this.gate.payLabour(input.agentDid, pay, parcel.parcelId, 'parcel', parcel.sellerEntityId, 'take_in');
      }
    } else if (promise === 'theirs') {
      /*
       * 2026-11-20 — …and where that carrier is the partner of a Partnered country, the partner owes the shop its take-in,
       * at its own rates: on the partner's record and the shop's own, named — never on our books (the payments plan, 3a).
       * Kept on the parcel only when it was owed, so a void takes back exactly that; nothing anywhere else.
       */
      const pay = this.takeInPayOf(input.agentDid, parcel);
      if (parcel.carrier) {
        // 2026-12-26 — the carrier that sold it owes the shop its take-in; its cash, where the shop took it, comes off that.
        this.desk?.sold(parcel, country);
        if (this.gate.payLabour(input.agentDid, pay, parcel.parcelId, 'parcel', soldBy(parcel), 'take_in')) parcel.intakeLabour = pay;
      } else if (this.gate.owedByPartner(input.agentDid, pay, parcel.parcelId, 'parcel', 'take_in')) parcel.intakeLabour = pay;
    }


    void this.events.publish(GlosEvent.Pudo.ParcelAccepted, { parcelId: parcel.parcelId, agentDid: input.agentDid, destZone: input.destZone, mode: paid ? 'prepaid' : mode }, { source: 'pudo' }).catch(() => undefined);
    if (sameShop) this.shelveHere(parcel, input.agentDid, { at: now, ...received }, said('scanNote.takenInHere', { shelf: parcel.binSlot }));
    return parcel;
  }

  /** Screen 2 — Give to Bus (handover). Scan driver badge → manifest; scan each parcel; finish at 100%.
   * The badge resolves first to a registered fleet driver (with their coupled vehicle + capacity and
   * handling rules enforced); failing that, to a legacy corridor driver.
   *
   * S25 completeness gate — the compendium's "finish at 100%" made real. The server itself computes the
   * EXPECTED manifest (every parcel waiting at this shop bound for the driver's corridor destination) and
   * refuses (INCOMPLETE_MANIFEST) if the scan omits any of them, so a bus can never quietly pull away with
   * parcels left on the shelf. The only way past a short load is an explicit `acknowledgeShortShip` (with a
   * reason): those parcels are flagged for the control tower instead of silently forgotten. */
  handover(input: {
    agentDid: string;
    driverBadgeId: string;
    parcelIds: string[];
    acknowledgeShortShip?: boolean;
    shortShipReason?: string;
    observedAt?: string;
    /** 2026-11-06 — said for every parcel here whose plan does not go this bus's way (movement unification). */
    offPlan?: OffPlanSaid;
  }): HandoverResult {
    const { fleet, badgeId, corridorId, corridorDestZone, vehicleType } = this.busFor(input.driverBadgeId);
    // 2026-12-07 — nothing new onto a driver whose fleet SeeBuyGet staff stopped: said across the counter as only that they cannot
    // now, before the counter is asked about what is waiting (W5). What they bring to this counter is taken in as ever.
    if (fleet) this.fleet.assertTakesNew?.(fleet.driverDid, 'counter');

    // The expected manifest: every parcel waiting at THIS shop bound for the corridor's destination. The
    // agent app's accept picker only offers destZones served by a corridor from here, and an inbound stamps
    // the final dest zone, so in the direct-corridor model these are exactly the parcels this bus carries.
    // (Conservative for a future multi-hop leg: a parcel routed onward via an MDP has a different destZone
    // and simply isn't demanded here — the gate never blocks on a parcel it can't prove belongs on the bus.)
    const expected = this.dueOnto(input.agentDid, corridorDestZone).map((p) => p.parcelId);
    const scanned = new Set(input.parcelIds);
    const unscanned = expected.filter((id) => !scanned.has(id));

    // The gate: a short load caused by simply NOT SCANNING an expected parcel is refused unless the agent
    // knowingly acknowledges it — nothing is mutated on the refusal path (all-or-acknowledged-nothing). A
    // parcel the agent DID scan but the vehicle cannot carry (fragile / over-weight / full) is not a silent
    // omission the agent can fix, so it is never blocked; it is reconciled and short-shipped below instead.
    if (unscanned.length && !input.acknowledgeShortShip) {
      throw refused(
        'INCOMPLETE_MANIFEST',
        said('refuse.parcel.busParcelsStillWaiting', { count: unscanned.length }),
        { missed: unscanned, expected, corridorId },
      );
    }

    const handed: string[] = [];
    const rejected: Array<{ parcelId: string; reason: string; planned?: string }> = [];
    const manifestId = `man_${randomBytes(6).toString('hex')}`;
    // 2026-11-05 — weighed from what the vehicle carries already: its bags, its loads and what other counters handed it. It
    // started at an empty vehicle, so a bike filled at one counter was filled again at the next.
    const room = fleet ? this.roomOf?.(fleet.driverDid) : undefined;
    let loadKg = fleet && room !== undefined ? fleet.capacityKg - room : 0;
    // S30: the natures already ON this vehicle, so each new parcel can be checked against the whole manifest
    // (the platform's first pairwise cargo awareness — before this, a manifest accumulated blind).
    const loadedNatures: CargoNature[] = [];
    // Round 39 — a rider whose security declaration (or whose fleet's) is not in force takes nothing new on: refused whole,
    // before anything is written, in words for the counter.
    if (fleet) this.declarations?.assertMayCarry(fleet.driverDid, Date.now(), true);
    // Round 39 — a corridor rated high takes no loose parcel (they go in a bag on a coded seal), and nothing at night.
    this.risk?.assertCorridorAllows(this.corridors.listCorridors().find((c) => c.corridorId === corridorId), { loose: true, country: this.agents.countryOf(this.agents.get(input.agentDid)) });
    // Round 38 — a new independent rider carries no more than their company's cap: the rest stay at the counter, said why.
    const riderNow = fleet ? this.riderStanding(fleet.driverDid) : undefined;
    const riderRoom = riderNow ? Math.max(0, riderNow.cap - riderNow.holds) : Number.POSITIVE_INFINITY;

    for (const parcelId of input.parcelIds) {
      const parcel = this.parcels.get(parcelId);
      if (!parcel) { rejected.push({ parcelId, reason: 'unknown' }); continue; }
      if (parcel.originAgentDid !== input.agentDid) { rejected.push({ parcelId, reason: 'not_at_this_pudo' }); continue; }
      // Declared lost and now in the shop's hands: it does not leave until SeeBuyGet marks it found.
      if (parcel.status === 'Lost') { rejected.push({ parcelId, reason: 'declared_lost' }); continue; }
      // Round 35 — held under the tamper protocol: set apart, and not on the bus until operations releases it.
      if (parcel.held) { rejected.push({ parcelId, reason: 'held' }); continue; }
      if (parcel.status !== 'At_PUDO') { rejected.push({ parcelId, reason: `status_${parcel.status}` }); continue; }
      // 2026-12-13 — IN A BAG AT THIS SHOP (filling, sealed or claimed by a driver): it leaves in its bag, never loose — or the bag's
      // list and the vehicle's would both claim it, and the bag would arrive short against its seal. Asked of the shop's bags, as
      // filling a bag asks (the parcel's own note of its bag can be out of date); its own note where no bags are registered.
      if (this.bagHolding ? this.bagHolding(input.agentDid, parcelId) : parcel.toteId) { rejected.push({ parcelId, reason: 'in_a_bag' }); continue; }
      // 2026-11-06 — ITS NEXT STEP BY ITS PLAN (movement unification). A bus to an area takes a parcel to a shop there, never
      // through a hub: one whose plan says another way goes onto it only with the counter's reason, kept on the parcel.
      const offPlan = this.routeKeeper?.offPlan(parcel, corridorDestZone, { loose: true });
      if (offPlan && !input.offPlan) { rejected.push({ parcelId, reason: 'off_plan', planned: offPlan.label }); continue; }
      // 2026-12-13 — WITH NO PLAN (none could be made when it was taken in), by its area, as the list of what is due onto this bus
      // reads it: a parcel for another area goes only with the counter's reason, as one whose plan goes another way does.
      if (!this.routeKeeper?.nextStop(parcel) && parcel.destZone !== corridorDestZone && !input.offPlan) { rejected.push({ parcelId, reason: 'off_plan', planned: parcel.destZone }); continue; }
      const nature: CargoNature = parcel.natureCode ?? 'GEN';
      // S30 cargo compatibility (applies to ANY driver — it is parcel-vs-parcel, not vehicle-specific): this
      // parcel must be able to share the vehicle with everything already loaded. A strictly INCOMPATIBLE pair
      // (cement dust + fresh produce, LPG + anything) is refused; SEGREGATE passes at parcel granularity
      // because each parcel is its own sealed, labelled package. The left-behind is short-shipped below.
      if (loadedNatures.some((n) => !this.cargo.canShareVehicle(nature, n))) {
        rejected.push({ parcelId, reason: 'incompatible_cargo' });
        continue;
      }
      // Vehicle handling rules (fleet drivers only): per-parcel weight, cargo capability, fragile, capacity.
      if (fleet) {
        if (parcel.weightKg > fleet.maxParcelKg) { rejected.push({ parcelId, reason: `over_${fleet.maxParcelKg}kg_for_vehicle` }); continue; }
        // S30: the vehicle must actually have the capability this nature demands (perishable → a cold-chain
        // body, hazardous → a hazmat-capable vehicle) — the enforcement side of the previously-dead flags.
        const cap = this.cargo.requiredCapability(nature);
        if (cap && !fleet.vehicle[cap]) { rejected.push({ parcelId, reason: `vehicle_missing_${cap}` }); continue; }
        if (parcel.fragile && !fleet.allowsFragile) { rejected.push({ parcelId, reason: 'fragile_not_allowed_on_vehicle' }); continue; }
        if (loadKg + parcel.weightKg > fleet.capacityKg) { rejected.push({ parcelId, reason: 'vehicle_full' }); continue; }
      }
      if (handed.length >= riderRoom) { rejected.push({ parcelId, reason: 'custody_cap' }); continue; }

      loadedNatures.push(nature);
      parcel.status = 'On_Bus';
      parcel.corridorId = corridorId;
      parcel.driverBadgeId = badgeId;
      parcel.shortShippedAt = undefined; // it made the bus after all — clear any earlier short-ship marker
      parcel.shortShipReason = undefined;
      // The real carrier rate → the flexible rebate. Only a rate in the parcel's own money (the settling company's,
      // DriverService.rateCurrencyOf): a Ugandan van's shillings read as a Kenyan parcel's would refund nothing, and
      // the other way round nearly everything. Another money: the rate the parcel was quoted at stands in.
      if (fleet && parcel.actualPerKm == null && this.drivers?.rateCurrencyOf(fleet.vehicle) === parcelCurrency(parcel)) parcel.actualPerKm = fleet.vehicle.pricePerKm;
      const step = this.stepAt(parcel, input.observedAt);
      parcel.handedToBusAt = step.at;
      loadKg += parcel.weightKg;
      this.handTo(parcel, 'driver', this.driverIdOf(badgeId), said('custodyNote.handedToBus', { manifest: manifestId }), step);
      this.scan(parcel, 'On_Bus', badgeId, said('scanNote.manifest', { manifest: manifestId }), step);
      handed.push(parcelId);
      if (offPlan && input.offPlan) this.routeKeeper!.leave(parcel, corridorDestZone, input.agentDid, input.offPlan);
      void this.events.publish(GlosEvent.Pudo.ParcelHandedToBus, { parcelId, driverBadgeId: badgeId, corridorId, manifestId }, { source: 'pudo' }).catch(() => undefined);
    }

    // Reconcile completeness against what ACTUALLY loaded, not merely what was scanned: any expected parcel
    // still on the shelf — whether the agent chose to leave it (acknowledged) OR the vehicle rejected it
    // (fragile / over-weight / full) — is a genuine left-behind. Stamp each so the control tower sees it now
    // (the Short_Shipped monitor flag), not after the 48 h stagnant window.
    const handedSet = new Set(handed);
    const rejectionReason = new Map(rejected.map((r) => [r.parcelId, r.reason]));
    const operatorReason = (input.shortShipReason ?? '').trim() || 'not loaded';
    const missed = expected.filter((id) => !handedSet.has(id) && this.parcels.get(id)?.status === 'At_PUDO');
    if (missed.length) {
      // Written together: every parcel left behind in one write, not one rewrite of the whole store each (writeTogether).
      this.writeTogether(() => {
        for (const parcelId of missed) {
          const parcel = this.parcels.get(parcelId)!; // guaranteed At_PUDO by the filter above
          // Left behind when the bus left, which is when the handover was done.
          const step = this.stepAt(parcel, input.observedAt);
          parcel.shortShippedAt = step.at;
          // The vehicle's concrete rejection reason wins; otherwise the agent's acknowledged reason.
          parcel.shortShipReason = rejectionReason.get(parcelId) ?? operatorReason;
          // The scan note stays GENERIC: the reason lives on shortShipReason (control-tower only), never in the
          // timeline that BOTH the sender and receiver twins can read via toConsumerView (mirrors buyerDispute, S23).
          this.scan(parcel, 'At_PUDO', badgeId, said('scanNote.shortShipManifest', { manifest: manifestId }), step);
          void this.events.publish(GlosEvent.Pudo.ParcelShortShipped, { parcelId, driverBadgeId: badgeId, corridorId, manifestId, reason: parcel.shortShipReason }, { source: 'pudo' }).catch(() => undefined);
        }
      });
    }

    // Pay the agent the handover fee once for the batch.
    // 2026-11-24 — in a Partnered country, the sheet's parcels a company of ours sold owe the partner their share (route plan part 4).
    if (handed.length) this.gate.payLabour(input.agentDid, this.amountsAt(input.agentDid).handoverFee, manifestId, 'manifest', undefined, 'handover', handed.map((id) => this.sellerOfOrNone(id)));

    // REP2 — surface the DID of the fleet driver who took the batch, so the shop can rate them for this leg
    // (a legacy corridor-whitelist driver has no registry DID and isn't rateable → undefined).
    return { manifestId, driverBadgeId: badgeId, driverDid: fleet ? fleet.driverDid : undefined, corridorId, vehicle: fleet ? vehicleType : this.corridors.chooseVehicle(loadKg), handed, rejected, expected, missed, shortShipped: missed.length > 0 };
  }

  /**
   * THE BUS'S LIST (the user, 2026-10-18: "scan at the bus handover"). After the driver's pass, what this shop must scan
   * onto this bus — the same parcels the handover's completeness gate will ask for, from the same calculation, so the
   * list the shop scans against and the list the server holds it to cannot differ. Nothing is changed by reading it.
   */
  handoverManifest(agentDid: string, driverBadgeId: string): HandoverManifest {
    const bus = this.busFor(driverBadgeId);
    return {
      corridorId: bus.corridorId,
      destZone: bus.corridorDestZone,
      ...(bus.fleet ? { driverDid: bus.fleet.driverDid } : {}),
      parcels: this.dueOnto(agentDid, bus.corridorDestZone).map((p) => ({
        parcelId: p.parcelId,
        size: p.size,
        destZone: p.destZone,
        ...(p.binSlot ? { binSlot: p.binSlot } : {}),
        ...(p.fragile ? { fragile: true } : {}),
        ...(p.shortShippedAt ? { leftBehindBefore: p.shortShippedAt } : {}),
      })),
    };
  }

  /** The bus a driver's badge is on: a registered fleet driver's corridor, with its vehicle's rules — or a legacy corridor driver's. */
  private busFor(driverBadgeId: string) {
    const fleet = this.fleet.resolveBadge(driverBadgeId);
    if (fleet) {
      if (!fleet.corridorId) throw refused('INVALID_STATE', said('refuse.parcel.driverIsNotAssignedToA'));
      const corridor = this.corridors.requireCorridor(fleet.corridorId);
      return { fleet, badgeId: fleet.badgeId, corridorId: corridor.corridorId, corridorDestZone: corridor.destZone, vehicleType: fleet.vehicleType };
    }
    const driver = this.corridors.driverByBadge(driverBadgeId);
    if (!driver) {
      // 2026-12-04 — a driver of ours who cannot take a load now is said as such, not as a badge nobody has — and never why
      // (the second review of 12-04), as a counter's bag load says it.
      const ours = this.fleet.passHolder(driverBadgeId);
      throw refused('INVALID_INPUT', ours ? this.fleet.cannotLoadSaid(ours, 'counter') : said('refuse.parcel.unknownDriverBadgeNotARegistered'));
    }
    const corridor = this.corridors.requireCorridor(driver.corridorId);
    return { fleet, badgeId: driver.badgeId, corridorId: corridor.corridorId, corridorDestZone: corridor.destZone, vehicleType: driver.vehicleType };
  }

  /** What is due onto a bus at this shop: every parcel waiting here bound for the corridor's destination. */
  private dueOnto(agentDid: string, destZone: string): Parcel[] {
    // A parcel held under the tamper protocol is not due onto anything: it is set apart until operations releases it.
    return this.list({ status: 'At_PUDO', agentDid }).filter((p) => p.originAgentDid === agentDid && !p.held && this.dueOnBusTo(p, destZone));
  }

  /**
   * 2026-11-06 — DUE ONTO A BUS TO THIS AREA: by its plan, where it has one — its next stop a shop there — and never a parcel
   * already in a bag, which goes with its bag (it was asked for here too, and could be handed over twice). Without a plan,
   * by its area as before.
   */
  private dueOnBusTo(p: Parcel, destZone: string): boolean {
    if (p.toteId) return false;
    if (this.routeKeeper?.nextStop(p)) return !this.routeKeeper.offPlan(p, destZone, { loose: true });
    return p.destZone === destZone;
  }

  /**
   * Arrival at the destination PUDO → Ready_For_Pickup, shelved and waiting.
   *
   * It no longer issues (or returns) the release code. The code was minted with the parcel and is held by
   * the sender and receiver; the shop that is about to hand the goods over must not be the shop that
   * knows the secret, or "the customer tells you the code" degrades into "you tell the customer the code".
   * A pre-slice parcel that arrives without one is given a code here as a fallback — that record's secret
   * genuinely does not exist yet, and refusing the arrival would strand real goods on a real shelf.
   */
  arrive(parcelId: string, destAgentDid: string, observedAt?: string): { parcelId: string; status: string; binSlot: string } {
    const parcel = this.require(parcelId);
    this.refuseIfLost(parcel);
    this.refuseIfHeld(parcel);
    if (parcel.status !== 'On_Bus') throw refused('INVALID_STATE', said('refuse.parcel.parcelIsStatusExpectedOnBus', { status: codeSaid('parcel', parcel.status) }));
    const step = this.stepAt(parcel, observedAt);
    // A SLOT FIRST, and nothing else until there is one. The record was marked ready to collect and THEN asked for
    // a slot: on a full shelf the ask was refused, and the parcel stayed marked ready, in no slot, with nobody told
    // — and could not be scanned again, because it was no longer "on the bus". A six-slot shop is full by lunchtime.
    const slot = this.shelf.assign(destAgentDid, parcelId, parcel.size); // small parcels may bundle
    // 2026-11-06 — its own shop closed, and this one of those offered it: this shop's, the step kept (ShopChoiceService).
    if (parcel.destAgentDid && parcel.destAgentDid !== destAgentDid) this.shopChoiceArrive?.(parcelId, destAgentDid);
    parcel.status = 'Ready_For_Pickup';
    parcel.destAgentDid = destAgentDid;
    if (!parcel.otp && !parcel.collectionCode) parcel.otp = releaseOtp(); // legacy record, minted before the code moved to genesis
    parcel.otpAttempts = 0;
    parcel.otpLockedAt = undefined;
    parcel.binSlot = slot;
    this.stampLastLeg(parcel); // 2026-12-20 — the vehicle of the leg ending here, before the hand-over closes it
    this.handTo(parcel, 'shop', destAgentDid, said('custodyNote.arrivedAtCollectionPoint'), step);
    this.routeKeeper?.arrived(parcel, destAgentDid, destAgentDid); // 2026-11-06 — never refused: kept, and planned on from here
    parcel.readyAt = step.at; // when the wait began — see Parcel.readyAt; on the shelf since it arrived, however late we heard
    // The shelving half, paid HERE rather than at release. Receiving, scanning and committing a shelf
    // slot is finished work at this moment, and it stays finished whether or not anybody ever comes. At least the
    // shop's own fee from this moment (payShelving).
    this.payShelving(destAgentDid, parcel);
    this.scan(parcel, 'Ready_For_Pickup', destAgentDid, said('scanNote.arrivedShelf', { shelf: parcel.binSlot }), step);
    void this.events.publish(GlosEvent.Pudo.ParcelReadyForPickup, { parcelId, destAgentDid, binSlot: parcel.binSlot }, { source: 'pudo' }).catch(() => undefined);
    // No secret in this response: the customer brings the code, the shop checks it.
    return { parcelId, status: parcel.status, binSlot: parcel.binSlot };
  }

  /** 2026-12-27 — payments by phone or QR code to our own company at a counter (CounterPayService registers itself). */
  private counterPay?: CounterPayDoor;
  registerCounterPay(door: CounterPayDoor): void {
    this.counterPay = door;
  }

  /** A payment asked at this counter for this very thing, paid, and enough for what it costs now: or refused before anything is written. */
  private paidAtThisCounter(paymentId: string, want: { agentDid: string; for: CounterPayFor; ref: string; due: number }): PaidAtCounter {
    if (!this.counterPay) throw refused('SHIPMENT_NOT_PAID', said('refuse.parcel.noPaymentForParcelIdWasAsked', { parcelId: want.ref }));
    return this.counterPay.paidFor(paymentId, want);
  }

  /**
   * 2026-12-27 — WHERE A COUNTRY TAKES NO CASH AT ITS COUNTERS (counterCashOn), a sender or receiver pays by phone or QR code first. Asked
   * only where that works, in the money it works in: a counter is never closed by it. One taken in with no signal is not asked: it
   * happened, and refusing it would only keep it on the phone.
   */
  private refuseCash(agentDid: string, currency?: string): void {
    const shop = this.agents.get(agentDid);
    if (counterCashOn(this.agents.countryOf(shop))) return;
    const offer = this.counterPay?.offerAt(agentDid);
    if (!offer || (currency && currency.toUpperCase() !== offer.currency.toUpperCase())) return;
    throw refused('SHIPMENT_NOT_PAID', said('refuse.counterPay.cashOffHere', { shopName: shop.shopName }));
  }

  /** 2026-12-26 — the carriers' desk (CarrierSettleService registers itself): absent where it is not on this server. */
  private desk?: CarrierDesk;
  registerCarrierDesk(desk: CarrierDesk): void {
    this.desk = desk;
  }

  /**
   * 2026-12-26 — WHO SELLS THIS TRIP, WHERE WE ONLY MATCH: the carrier the counter said, one with our permission, at its price for this
   * size and distance — or refused, before anything is written: nobody may sell here, the one said may not, its price moved since
   * the counter showed it, or it takes no more cash at this shop. A take-in kept with no signal is asked by its moment: who might sell
   * then, at the price of then, and its cash is counted whatever the shop holds — it changed hands already.
   */
  private tripSoldBy(desk: CarrierDesk, input: AcceptInput, country: string, size: ParcelSize, late: boolean, agent: Agent): ParcelCarrier {
    const at = late ? new Date(whenSeen(input.observedAt).at).toISOString() : undefined;
    const choices = desk.choicesFor(input.agentDid, country, at);
    const place = countryShown(catalogueEntry(country)?.name ?? country, country);
    if (!choices.length) throw refused('FORBIDDEN', said('refuse.parcel.noCarrierSellsHere', { country: place }));
    const choice = input.carrierEntityId ? choices.find((c) => c.entityId === input.carrierEntityId) : choices.length === 1 ? choices[0] : undefined;
    if (!choice) throw refused('FIELD_REQUIRED', said(input.carrierEntityId ? 'refuse.parcel.thatCarrierSellsNoMore' : 'refuse.parcel.sayWhichCarrier'), { field: 'carrierEntityId', carriers: choices.map((c) => c.name) });
    const dest = input.destPudoDid ? this.agents.get(input.destPudoDid) : undefined;
    if (dest && this.agents.countryOf(dest) !== country) throw refused('FORBIDDEN', said('refuse.parcel.aCarrierSellsWithinItsCountry', { carrier: choice.name, country: place }), { field: 'destPudoDid' });
    const near = nearOf(agent, dest);
    const price = desk.priceFor(choice.entityId, size, near, at) ?? (near ? choice.near : choice.far)[size];
    if (!late && input.expectedTotal != null && Math.abs(price - input.expectedTotal) > 0.005) {
      throw refused('PRICE_CHANGED', said('refuse.parcel.thePriceIsNowPricedNot', { priced: price, expectedTotal: input.expectedTotal }), { expected: input.expectedTotal, now: price });
    }
    return { entityId: choice.entityId, name: choice.name, price, currency: choice.currency, ...this.paidToCarrier(choice, input, late) };
  }

  /** In cash at this counter, or straight to the carrier with the payment's reference: refused where it cannot be. */
  private paidToCarrier(choice: CarrierChoice, input: { carrierPaid?: CarrierPaid; carrierReference?: string }, late: boolean): Pick<ParcelCarrier, 'paid' | 'reference'> {
    const paid = input.carrierPaid ?? 'cash';
    const reference = input.carrierReference?.trim();
    if (paid === 'direct') {
      // Taken in with no signal, it was paid already, to what the counter showed then.
      if (!late && !takesStraight(choice)) throw refused('INVALID_INPUT', said('refuse.parcel.thatCarrierTakesCash', { carrier: choice.name }), { field: 'carrierPaid' });
      if (!reference) throw refused('FIELD_REQUIRED', said('refuse.parcel.giveThePaymentReference', { carrier: choice.name }), { field: 'carrierReference' });
    } else if (!late && choice.cashStop) {
      if (choice.cashStop === 'country') throw refused('SHIPMENT_NOT_PAID', said('refuse.counterPay.carrierNoCash', { carrier: choice.name }), { field: 'carrierPaid' });
      throw refused('INVALID_STATE', said(choice.cashStop === 'limit' ? 'refuse.parcel.cashLimitReached' : 'refuse.parcel.cashOverdue', { carrier: choice.name, amount: sumOfMoney(choice.youHold, choice.currency) }));
    }
    return { paid, ...(paid === 'direct' ? { reference } : {}) };
  }

  /* ---------------------------------------- 2026-12-26: a carrier's trip booked in the Send app -- */

  /**
   * A TRIP BOOKED WITH A CARRIER, WHERE WE ONLY MATCH (the owner: "the weaknesses should be fixed"; before, such a trip was sold at a
   * counter only). The sender chooses the carrier and sees its price in the Send app, as for any booking; the shop takes the money for the
   * carrier when the parcel is handed in, or the sender pays the carrier straight there. The sale is written then, at the price shown.
   */
  private carrierCountryOf(originAgentDid: string): string | undefined {
    if (!this.desk) return undefined;
    const country = this.agents.countryOf(this.agents.get(originAgentDid));
    return this.presence.takeInPromise(country) === 'theirs' && !this.partners?.partnerAt(country) ? country : undefined;
  }

  /** Whether a parcel from this shop is sold by a carrier in its own name, not by a company of ours or a partner that stands in for us. */
  soldByCarriersFrom(originAgentDid: string): boolean {
    return this.carrierCountryOf(originAgentDid) !== undefined;
  }

  /** What each carrier that sells here asks for it between these two shops, the lowest first; refused in words where none does. */
  carrierQuote(originAgentDid: string, destAgentDid: string, size: CarrierSize): CarrierQuote {
    const origin = this.agents.get(originAgentDid);
    const dest = this.agents.get(destAgentDid);
    const shown = countryShown(catalogueEntry(this.agents.countryOf(origin))?.name ?? this.agents.countryOf(origin), this.agents.countryOf(origin));
    const country = this.carrierCountryOf(originAgentDid);
    if (!country) throw refused('INVALID_STATE', said('refuse.sells.notInThisCountry', { country: shown }));
    this.agents.assertNamedAtMint(originAgentDid);
    this.agents.assertNamedAtMint(destAgentDid);
    if (this.agents.countryOf(dest) !== country) throw refused('FORBIDDEN', said('refuse.sells.withinTheCountryOnly', { country: shown }), { field: 'dest' });
    const near = nearOf(origin, dest);
    const carriers = this.desk!.choicesFor(originAgentDid, country)
      .map((c) => ({ entityId: c.entityId, name: c.name, price: (near ? c.near : c.far)[size], currency: c.currency, straight: takesStraight(c) }))
      .sort((a, b) => a.price - b.price || a.name.localeCompare(b.name));
    if (!carriers.length) throw refused('FORBIDDEN', said('refuse.sells.nobodySellsYet', { country: shown }), { reason: 'no_carrier' });
    return { country, size, near, carriers };
  }

  /** The carrier the sender chose, at the price they were shown: refused with the new one where it changed since. */
  private carrierToBook(input: { originAgentDid: string; destAgentDid: string; carrier?: { entityId?: string; expectedTotal?: number } }, size: CarrierSize): ParcelCarrierBooked {
    const { carriers, near } = this.carrierQuote(input.originAgentDid, input.destAgentDid, size);
    const asked = input.carrier?.entityId;
    const c = asked ? carriers.find((x) => x.entityId === asked) : carriers.length === 1 ? carriers[0] : undefined;
    if (!c) throw refused('FIELD_REQUIRED', said(asked ? 'refuse.parcel.thatCarrierSellsNoMore' : 'refuse.parcel.sayWhichCarrier'), { field: 'carrierEntityId', carriers: carriers.map((x) => x.name) });
    const expected = input.carrier?.expectedTotal;
    if (expected != null && Math.abs(expected - c.price) > 0.005) throw refused('PRICE_CHANGED', said('refuse.identity.priceChanged', { price: numberShown(c.price.toFixed(2), c.price, 2) }), { newTotal: c.price });
    return { entityId: c.entityId, name: c.name, price: c.price, currency: c.currency, near };
  }

  /** The booked carrier at this shop's counter now, or nothing where it takes no new parcels. */
  private bookedChoice(parcel: Parcel, booked: ParcelCarrierBooked, at?: string): CarrierChoice | undefined {
    if (!parcel.originAgentDid) return undefined;
    const country = this.agents.countryOf(this.agents.get(parcel.originAgentDid));
    return this.desk?.choicesFor(parcel.originAgentDid, country, at).find((c) => c.entityId === booked.entityId);
  }

  private bookedCarrierNow(parcel: Parcel, booked: ParcelCarrierBooked): { name: string; sells: boolean; straight: boolean } {
    const choice = this.bookedChoice(parcel, booked);
    return { name: booked.name, sells: Boolean(choice), straight: Boolean(choice && takesStraight(choice)) };
  }

  /** What it costs now: the price booked — or, weighed into another size on a scale that counts, the carrier's price for that size. */
  private bookedPriceAt(parcel: Parcel, booked: ParcelCarrierBooked, size: ParcelSize, at?: string): number {
    return size === parcel.size ? booked.price : (this.desk?.priceFor(booked.entityId, size, booked.near, at) ?? booked.price);
  }

  /** The counter, before it takes a booked trip in: the carrier, what to take, how, and what the shop earns. */
  carrierAtIntake(parcel: Parcel, kg?: number): CarrierAtIntake | undefined {
    const booked = parcel.carrierBooked;
    if (!booked || parcel.status !== 'Created') return undefined;
    const choice = this.bookedChoice(parcel, booked);
    const size = kg == null ? parcel.size : classifySize({ ...(parcel.dimensionsCm ?? { l: 1, w: 1, h: 1 }), kg });
    return {
      entityId: booked.entityId,
      name: booked.name,
      price: this.bookedPriceAt(parcel, booked, size),
      currency: booked.currency,
      sells: Boolean(choice),
      youEarn: choice?.youEarn ?? 0,
      youHold: choice?.youHold ?? 0,
      ...(choice?.payTo ? { payTo: choice.payTo } : {}),
      ...(choice?.payCode ? { payCode: choice.payCode, ...(choice.payee ? { payee: choice.payee } : {}) } : {}),
      ...(choice?.payPausedUntil ? { payPausedUntil: choice.payPausedUntil } : {}),
      ...(choice?.cashLimit ? { cashLimit: choice.cashLimit } : {}),
      ...(choice?.cashStop ? { cashStop: choice.cashStop } : {}),
    };
  }

  /** The booked trip sold, as the shop takes it in: by the carrier the sender chose and no other, refused by name where it stopped since. */
  private bookedTripSold(parcel: Parcel, booked: ParcelCarrierBooked, size: ParcelSize, how: { carrierPaid?: CarrierPaid; carrierReference?: string }, observedAt?: string): ParcelCarrier {
    const seen = whenSeen(observedAt);
    const late = seen.receivedAt != null;
    const at = late ? new Date(seen.at).toISOString() : undefined;
    const choice = this.bookedChoice(parcel, booked, at);
    if (!choice) throw refused('INVALID_STATE', said('refuse.sells.bookedCarrierStopped', { carrier: booked.name }), { reason: 'carrier_stopped' });
    return { entityId: booked.entityId, name: booked.name, price: this.bookedPriceAt(parcel, booked, size, at), currency: booked.currency, ...this.paidToCarrier(choice, how, late) };
  }

  /** Booked with this carrier and not handed in yet, with the account that booked it: who is told when the carrier stops. */
  bookedWith(carrierEntityId: string): Array<{ parcelId: string; senderDid?: string }> {
    return this.parcelsBookedWith.of(carrierEntityId).map((p) => {
      const senderDid = this.senderOf(p).owner;
      return { parcelId: p.parcelId, ...(senderDid ? { senderDid } : {}) };
    });
  }

  /** 2026-11-05 — handed in and collected at the one shop: no road, no hub, no driver. */
  isSameShop(parcel: Pick<Parcel, 'originAgentDid' | 'destAgentDid'>): boolean {
    return Boolean(parcel.destAgentDid) && parcel.originAgentDid === parcel.destAgentDid;
  }

  /**
   * 2026-11-20 — WHERE THE SENDER PAYS BY PHONE (4b): a country where a partner contracts and pays (Partnered, its partner
   * switched on), through the payment hub, at the partner's own price for a parcel. Nowhere else yet: where nobody holds money
   * (Matched) the carrier collects its own, as before (P4-g, asked); our own counters take cash.
   */
  private phonePriceAt(country: string): { to: string; price: number; currency: string; qr?: boolean } | undefined {
    const partner = this.hub ? this.partners?.partnerAt(country) : undefined;
    if (!partner || !this.phoneMoneyCounts(partner.entityId, country)) return undefined;
    // The partner's OWN figure for a parcel — never the figure every company starts from, which is in nobody's money.
    const price = partner.amounts?.wholesale;
    if (typeof price !== 'number' || !(price > 0)) return undefined;
    // 2026-11-26 — asked by a QR code where the partner's own account takes payments by a page (Mollie, the European Union).
    const qr = this.hub?.collectsBy(partner.entityId) === 'qr';
    return { to: partner.name, price, currency: this.entities.amountsFor(partner.entityId).currency ?? partner.currency ?? NETWORK_CURRENCY, ...(qr ? { qr: true } : {}) };
  }

  /** 2026-12-31 — a payment into the partner's account is one: real money, or test money where only testers work (test-money.ts). */
  private phoneMoneyCounts(partnerEntityId: string, country: string): boolean {
    return testMoneyCounts(this.presence, country) || Boolean(this.hub?.real(partnerEntityId, 'in'));
  }

  /**
   * A WALK-UP NOT PAID IN CASH (4b): paid by phone, at this counter, for this parcel — or refused, before anything is written.
   * Under a partner's promise: the payment asked here for this parcel, into the partner's account, paid, for its price, and
   * not taken for another parcel. Under ours: the counter takes the payment in cash. Where nobody holds money yet: as before.
   */
  private phonePaidFor(input: AcceptInput, promise: 'ours' | 'theirs' | 'none', country: string, shopName: string): NonNullable<Parcel['paidByPhone']> | undefined {
    if (promise === 'ours') {
      this.refuseCash(input.agentDid);
      if (this.presence.can(country, 'cashOnDelivery')) throw refused('SHIPMENT_NOT_PAID', said('refuse.parcel.atShopNameTheSenderPaysIn', { shopName }));
      throw refused('SHIPMENT_NOT_PAID', said('refuse.parcel.shopNameCanTakeNoPaymentYet', { shopName }));
    }
    const partner = promise === 'theirs' ? this.partners?.partnerAt(country) : undefined;
    if (!partner) return undefined;
    // Where a partner contracts and pays, nothing is taken in unpaid — not even on a server without the payment hub.
    if (!this.hub || !this.phoneMoneyCounts(partner.entityId, country)) throw refused('INVALID_STATE', said('refuse.parcel.paymentByPhoneIsNotSet', { partnerName: partner.name }));
    const due = this.phonePriceAt(country);
    if (!due) throw refused('INVALID_STATE', said('refuse.parcel.partnerNameHasNotSetWhatA', { partnerName: partner.name }));
    if (!input.paymentId) throw refused('SHIPMENT_NOT_PAID', said('refuse.parcel.theSenderPaysByPhoneFirst'));
    const p = this.hub.get(input.paymentId);
    if (!p || p.kind !== 'in' || p.ownerEntityId !== partner.entityId || p.reference !== input.parcelId || p.siteId !== input.agentDid) {
      throw refused('SHIPMENT_NOT_PAID', said('refuse.parcel.noPaymentForParcelIdWasAsked', { parcelId: input.parcelId }));
    }
    if (p.state === 'asked') throw refused('SHIPMENT_NOT_PAID', p.byQr ? said('refuse.parcel.paymentStillOpenQr') : said('refuse.parcel.paymentStillWaitingPhone', { phoneEnds: p.phoneEnds }));
    if (p.state !== 'paid') throw refused('SHIPMENT_NOT_PAID', said('refuse.parcel.thePaymentDidNotGoThrough'));
    // 2026-12-31 — paid in test money, and the country opened to everybody since: that was no payment.
    if (p.test && !testMoneyCounts(this.presence, country)) throw refused('SHIPMENT_NOT_PAID', said('refuse.parcel.thePaymentDidNotGoThrough'));
    if (p.usedFor && p.usedFor !== input.parcelId) throw refused('SHIPMENT_NOT_PAID', said('refuse.parcel.thatPaymentWasForUsedFor', { usedFor: p.usedFor }));
    if (p.amount + 0.005 < due.price) throw refused('PRICE_CHANGED', said('refuse.parcel.thePaymentWasAmountAndA', { amount: p.amount, price: due.price }), { expected: p.amount, now: due.price });
    return { paymentId: p.paymentId, amount: p.amount, currency: p.currency, test: p.test, partnerEntityId: partner.entityId };
  }

  /**
   * 4b — THE PAYMENT BY PHONE, ASKED BY THE COUNTER taking a walk-up in: a prompt on the payer's phone, into the partner's account,
   * for the partner's price. Refused for a parcel number already taken in, and where the counter does not take payment by phone.
   */
  async askPhonePayment(agentDid: string, parcelId: string, phone: string | undefined, now: number = Date.now()): Promise<HubPaymentView> {
    const id = parcelId.trim().toUpperCase();
    if (this.parcels.has(id)) throw refused('PARCEL_EXISTS', said('refuse.parcel.parcelIdAlreadyExists', { id }));
    const agent = this.agents.get(agentDid);
    const country = this.agents.countryOf(agent);
    // 2026-12-26 — nobody is asked to pay for a parcel its partner, on hold, takes no more: said as that.
    this.presence.refuseHeld(country);
    const pays = this.presence.takeInPromise(country) === 'theirs' ? this.partners?.partnerAt(country) : undefined;
    if (pays && !this.phoneMoneyCounts(pays.entityId, country)) throw refused('INVALID_STATE', said('refuse.parcel.paymentByPhoneIsNotSet', { partnerName: pays.name }));
    const due = this.presence.takeInPromise(country) === 'theirs' ? this.phonePriceAt(country) : undefined;
    const partner = due ? this.partners?.partnerAt(country) : undefined;
    if (!due || !partner || !this.hub) throw refused('FORBIDDEN', said('refuse.parcel.atShopNameTheSenderDoesNot', { shopName: agent.shopName }));
    // 2026-11-26 — by a QR code, no phone is asked; by a prompt, the phone is the one the prompt rings.
    if (!due.qr && !phone?.trim()) throw refused('FIELD_REQUIRED', said('refuse.parcel.giveThePhoneThePaymentIs'), { field: 'phone' });
    const p = await this.hub.collect(partner.entityId, { reference: id, amount: due.price, ...(due.qr ? {} : { payerPhone: phone }), description: `Parcel ${id}, taken in at ${agent.shopName}`, siteId: agentDid }, now);
    return hubViewOf(p);
  }

  /** The walk-up's payment by phone was asked at this counter before its partner was put on hold: the money is with the partner already. */
  private askedBeforeHold(input: Pick<AcceptInput, 'agentDid' | 'parcelId' | 'paymentId'>, country: string): boolean {
    const p = input.paymentId ? this.hub?.get(input.paymentId) : undefined;
    const since = this.presence.resolve(country).heldSince;
    return Boolean(p && since && p.siteId === input.agentDid && p.reference === input.parcelId && p.askedAt < since);
  }

  /** 4b — where the counter's payment stands now, asked of its provider; the counter that asked it alone reads it. */
  async phonePaymentState(agentDid: string, paymentId: string, now: number = Date.now()): Promise<HubPaymentView> {
    const p = this.hub?.get(paymentId);
    if (!p || p.siteId !== agentDid) throw refused('NOT_FOUND', said('refuse.parcel.noPaymentAskedAtThisCounter'));
    return hubViewOf(await this.hub!.settle(paymentId, now));
  }

  /**
   * 2026-11-20 — what a cash walk-up is charged, worked out as accept() charges it: its route's price where it has one
   * (collected where it is handed in, abroad, or priced from the country's card), else one parcel at the shop company's list
   * price, tax and all (P4-a). Asked before the parcel is kept; the charge itself follows from the parcel as kept.
   */
  private walkUpDue(input: Pick<AcceptInput, 'agentDid' | 'sameShopQuote' | 'walkInQuote'>, sameShop: boolean, abroad: { quote: ShipmentQuote } | undefined): number {
    const quoted = sameShop ? input.sameShopQuote : abroad ? abroad.quote : input.walkInQuote;
    if (quoted) return quoted.locked.gross;
    return taxOn(this.amountsAt(input.agentDid).wholesale, this.wholesaleTax(input.agentDid).ratePct).gross;
  }

  /**
   * 2026-12-27 — what the sender of a walk-up is asked at the counter: its route's price where it has one; else the shop's own price for a
   * parcel, which it asks in cash too, and what is above the network's price stays the shop's, on its balance.
   */
  private walkUpAsked(input: Pick<AcceptInput, 'agentDid' | 'sameShopQuote' | 'walkInQuote'>, sameShop: boolean, abroad: { quote: ShipmentQuote } | undefined): number {
    const quoted = sameShop ? input.sameShopQuote : abroad ? abroad.quote : input.walkInQuote;
    const own = this.agents.find(input.agentDid)?.pricePerParcel;
    if (!quoted && typeof own === 'number' && own > 0) return Math.round(own * 100) / 100;
    return this.walkUpDue(input, sameShop, abroad);
  }

  /**
   * 2026-12-27 — WHAT A PARCEL HANDED IN WITH NO BOOKING COSTS, for a payment by phone or QR code asked before it is taken in. Refused as
   * the take-in would be — the number is taken, the shop may take nothing in, the price moved — so nobody pays for a parcel this
   * counter then turns away. What the take-in alone can check (its photo, a declaration) is put right there, with the payment kept.
   */
  walkUpToPay(input: Pick<AcceptInput, 'agentDid' | 'parcelId' | 'size' | 'dimensionsCm' | 'weightKg' | 'destPudoDid' | 'sameShopQuote' | 'walkInQuote' | 'abroadQuote'>): { amount: number; currency: string } {
    if (this.parcels.has(input.parcelId)) throw refused('PARCEL_EXISTS', said('refuse.parcel.parcelIdAlreadyExists', { id: input.parcelId }));
    const agent = this.agents.get(input.agentDid);
    if (this.takeInTerms(input.agentDid).promise !== 'ours') throw refused('FORBIDDEN', said('refuse.counterPay.notHere', { shopName: agent.shopName }));
    this.agents.assertMayTakeIn(input.agentDid);
    this.assertShopWithinCap(input.agentDid);
    this.assertShopDeclared(input.agentDid);
    this.agents.assertNamedAtMint(input.destPudoDid);
    if (!this.gate.canTransact(input.agentDid).paidOk) throw refused('WALLET_INSUFFICIENT', said('refuse.parcel.insufficientFundsTopUpToAccept'));
    const kg = input.weightKg ?? SIZE_WEIGHT_KG[input.size ?? 'M'];
    const cargoClass = this.cargo.classify({ kg, dimsCm: input.dimensionsCm ? [input.dimensionsCm.l, input.dimensionsCm.w, input.dimensionsCm.h] : undefined });
    if (this.cargo.dedicatedRequired(cargoClass)) throw refused('CARGO_REQUIRES_DEDICATED', said('refuse.parcel.cargoClassCargoClassIsTooLarge', { cargoClass }));
    const sameShop = Boolean(input.destPudoDid) && input.destPudoDid === input.agentDid;
    const quote = sameShop ? input.sameShopQuote : (input.abroadQuote ?? input.walkInQuote);
    const amount = this.walkUpAsked(input, sameShop, input.abroadQuote ? { quote: input.abroadQuote } : undefined);
    return { amount, currency: quote?.currency ?? this.gate.canTransact(input.agentDid).currency };
  }

  /** 2026-12-27 — the same for a parcel booked in the Send app and brought in, at what it weighs where this counter's scale counts. */
  bookingToPay(parcelId: string, agentDid: string, weighed?: { kg: number; quote?: ShipmentQuote }): { amount: number; currency: string } {
    const parcel = this.require(parcelId);
    this.assertBookingHere(parcel, agentDid);
    if (parcel.paidOnline || parcel.carrierBooked) throw refused('INVALID_STATE', said('refuse.counterPay.nothingToPay', { parcelId }));
    this.bookingTakeable(parcel, agentDid, weighed);
    if (!this.gate.canTransact(agentDid).paidOk) throw refused('WALLET_INSUFFICIENT', said('refuse.parcel.insufficientFundsToRemitThisParcel'));
    return { amount: weighed?.quote ? weighed.quote.locked.gross : (parcel.shipmentCost ?? 0), currency: weighed?.quote?.currency ?? parcelCurrency(parcel) };
  }

  /** 2026-12-27 — …and for what is still to be paid as a parcel is collected here: its way back or its clearance, and the days it waited. */
  collectionToPay(parcelId: string, agentDid: string): { amount: number; currency: string } {
    const parcel = this.require(parcelId);
    this.refuseIfLost(parcel);
    this.refuseIfHeld(parcel);
    if (!isCollectable(parcel.status)) throw refused('INVALID_STATE', said('refuse.parcel.parcelIsStatusExpectedReadyFor', { status: codeSaid('parcel', parcel.status) }));
    if (parcel.destAgentDid !== agentDid) throw refused('WRONG_PUDO', said('refuse.parcel.releaseOnlyAtTheDestinationPudo'));
    const owed = this.owedAtCollection(parcel);
    if (!(owed.total > 0) || owed.mixed) throw refused('INVALID_STATE', said('refuse.counterPay.nothingToPay', { parcelId }));
    return { amount: owed.total, currency: owed.currency };
  }

  /** What is paid as this parcel is collected: what was left to pay for it, the extra days, and both together. */
  private owedAtCollection(parcel: Parcel): { due?: NonNullable<Parcel['payAtCollection']>; holding: number; total: number; currency: string; mixed: boolean } {
    const due = parcel.payAtCollection && !parcel.payAtCollection.paidAt ? parcel.payAtCollection : undefined;
    const holding = this.holdingOwed(parcel);
    const mixed = Boolean(due && holding.amount > 0 && due.currency !== holding.currency);
    return { ...(due ? { due } : {}), holding: holding.amount, total: Math.round(((due?.amount ?? 0) + holding.amount) * 100) / 100, currency: due?.currency ?? holding.currency, mixed };
  }

  /**
   * 2026-12-27 — THE MONEY AS A PARCEL IS COLLECTED, ASKED BEFORE THE CODE IS LOOKED AT, on either way out (pickup, collectConfirm): paid by
   * phone or QR code at this counter, or in cash the shop's balance and its credit must cover. A short balance never costs anybody
   * one of their tries.
   */
  private collectionMoney(parcel: Parcel, agentDid: string, paymentId: string | undefined): { due?: NonNullable<Parcel['payAtCollection']>; holding: number; paid?: PaidAtCounter } {
    const owed = this.owedAtCollection(parcel);
    if (paymentId && owed.total > 0) {
      const paid = this.paidAtThisCounter(paymentId, { agentDid, for: 'collection', ref: parcel.parcelId, due: owed.total });
      return { ...(owed.due ? { due: owed.due } : {}), holding: owed.holding, paid };
    }
    if (owed.total > 0 && !owed.mixed) this.refuseCash(agentDid, owed.currency);
    if (owed.due) {
      const float = this.gate.canTransact(agentDid);
      if (!float.moneyOk || float.balance - owed.due.amount < -float.credit.limit - 1e-9) {
        throw refused('WALLET_INSUFFICIENT', said('refuse.parcel.topUpFirstAmountCurrencyIs', { amount: numberShown(owed.due.amount.toFixed(2), owed.due.amount, 2), currency: owed.due.currency }));
      }
    }
    return { ...(owed.due ? { due: owed.due } : {}), holding: owed.holding };
  }

  /**
   * …and taken, once the code was right: what was left to pay is charged as a take-in is. The extra days are the shop's: in cash they are in
   * its till, and nothing is posted; paid by phone or QR code they stay on its balance. Recorded, so the parcel says they were paid.
   */
  private settleCollection(parcel: Parcel, agentDid: string, money: { due?: NonNullable<Parcel['payAtCollection']>; holding: number; paid?: PaidAtCounter }): void {
    if (money.paid) {
      parcel.collectionPaid = money.paid;
      this.counterPay!.use(money.paid.paymentId, money.paid.amount, parcel.parcelId);
    }
    if (money.due) {
      this.gate.chargeShipping(agentDid, money.due.amount, parcel.parcelId, money.due.tax, money.due.provision);
      parcel.payAtCollection = { ...money.due, paidAt: new Date().toISOString() };
      parcel.paidStatus = 'ParcelPaid';
    }
    if (money.holding > 0) {
      parcel.holdingSettled = (parcel.holdingSettled ?? 0) + money.holding;
      // 2026-12-22 — cash in the till, for the shop's cash-up (shop-cash-up.ts).
      if (!money.paid) parcel.holdingCash = (parcel.holdingCash ?? 0) + money.holding;
    }
  }

  /** The price a parcel keeps, from the quote it was sold at: the locked leg, its tax, its cover, what it was made of. */
  private pricedFrom(quote: ShipmentQuote): Partial<Parcel> {
    const chosen = quote.locked;
    return {
      // 2026-11-23 — on a road route (step 3b): the route it was taken in on.
      ...roadKeptOf(quote),
      routeMode: 'locked',
      routeKm: quote.totalKm,
      lockedPerKm: quote.perKm.min,
      nodeFees: quote.nodeFees,
      stopFees: stopFeesOf(quote),
      ...passOnFeesOf(quote),
      ...zoneStampOf(quote),
      transportCost: chosen.transport,
      platformFee: Math.round((chosen.total - chosen.base) * 100) / 100,
      platformFeePct: quote.platformFeePct,
      rateStack: { costOfRiskPct: quote.rates.costOfRiskPct, profitOnRiskPct: quote.rates.profitOnRiskPct, marginPct: quote.rates.marginPct },
      transportFactor: quote.transportFactor,
      taxPct: quote.tax.ratePct,
      taxLabel: quote.tax.label,
      shipmentTax: chosen.tax,
      shipmentProvision: chosen.provision,
      currency: quote.currency,
      fx: quote.fx,
      sellerEntityId: quote.sellerEntityId,
      shipmentCost: chosen.gross,
    };
  }

  /**
   * 2026-11-05 — SAME-SHOP COLLECTION: ON THE SHELF THE MOMENT IT IS HANDED IN. What arrive() and shelve() do when a parcel
   * comes off the bus, done at the take-in for a parcel that never leaves: ready to collect, its wait begun, the shop's
   * shelving paid, its receiver told. The SLOT is the caller's to take first, before anything is written. Custody stays
   * the one shop leg (handTo would add nothing: the holder does not change).
   */
  private shelveHere(parcel: Parcel, agentDid: string, step: Step, note: string | Said): void {
    parcel.status = 'Ready_For_Pickup';
    this.stampLastLeg(parcel); // 2026-12-20 — never left the shop's hands: no vehicle (last-leg.ts)
    parcel.destAgentDid = agentDid;
    if (!parcel.otp && !parcel.collectionCode) parcel.otp = releaseOtp();
    parcel.otpAttempts = 0;
    parcel.otpLockedAt = undefined;
    parcel.readyAt = step.at;
    this.payShelving(agentDid, parcel);
    this.scan(parcel, 'Ready_For_Pickup', agentDid, note, step);
    void this.events
      .publish(GlosEvent.Pudo.ParcelReadyForPickup, { parcelId: parcel.parcelId, destAgentDid: agentDid, collectionCode: parcel.collectionCode, binSlot: parcel.binSlot, vendorId: parcel.vendorId, externalOrderId: parcel.externalOrderId }, { source: 'pudo' })
      .catch(() => undefined);
  }

  /** Would this shop's shelf take ALL of these as it stands? Asked before a bag is opened — see MdpService.deliverBag. */
  shelfTakes(agentDid: string, parcelIds: string[]): boolean {
    return this.shelf.fits(agentDid, parcelIds.map((id) => this.require(id).size));
  }

  /** Screen 3 — Customer Pickup (release) with the code the CUSTOMER brings. */
  pickup(parcelId: string, agentDid: string, otp: string, deliveredPhotoRef?: string, paymentId?: string): Parcel {
    const parcel = this.require(parcelId);
    this.refuseIfLost(parcel);
    this.refuseIfHeld(parcel);
    this.refuseIfSaleOpen(parcel);
    // Unclaimed releases exactly like Ready_For_Pickup. The window closing changes what is OWED, never
    // whether the person standing at the counter with the right code may have their parcel.
    if (!isCollectable(parcel.status)) throw refused('INVALID_STATE', said('refuse.parcel.parcelIsStatusExpectedReadyFor', { status: codeSaid('parcel', parcel.status) }));
    // BY THE SHOP THAT HOLDS IT, asked before the code is looked at. Any shop that knew a parcel's number could try
    // codes against it — five wrong ones lock it, and the person it belongs to is then turned away at the right
    // counter until staff reissue. (A collected order always asked this: see collect().)
    if (parcel.destAgentDid !== agentDid) throw refused('WRONG_PUDO', said('refuse.parcel.thisParcelIsOnAnotherShop'));
    if (parcel.otpLockedAt) throw refused('OTP_LOCKED', said('refuse.parcel.tooManyWrongCodesAskThe'));
    // 2026-11-05 — SAME-SHOP COLLECTION IS HANDED OVER WITH A PHOTO (the owner: "code + photo of the collector"). In a
    // two-shop parcel the shop that saw the code at take-in never holds the parcel at collection; here it is the same
    // counter, so a collection it records must carry evidence the receiver can dispute. Refused before a code is counted.
    if (this.isSameShop(parcel) && !deliveredPhotoRef) throw refused('PHOTO_REQUIRED', said('refuse.parcel.takenInHereAndCollectedHere'));
    // Round 31 — a hand-over photo, when there is one, is the shop's own: refused before a code is counted.
    if (deliveredPhotoRef) this.media.requireHeld(deliveredPhotoRef, agentDid, { type: 'parcel', id: parcelId }, 'deliveredPhotoRef');
    // A PERSON'S GOODS TURNED ROUND AT A HUB (2026-10-27): the way back is paid here, in cash, as they are collected — charged
    // to the shop's float as a take-in is. The float and its credit must cover it (2026-11-21, the owner: "yes collection on the
    // credit line too", as a walk-up's and a booking's cash) — or, 2026-12-27, it was paid by phone or QR code (collectionMoney).
    const money = this.collectionMoney(parcel, agentDid, paymentId);

    this.proveOtp(parcel, agentDid, otp);

    // What was left to pay for it, and the holding fee where its free window ran out (settleCollection).
    this.settleCollection(parcel, agentDid, money);
    // 2026-12-30 — goods sold in a chat that their buyer did not take, collected here by whoever sold them: back with their sender, delivered to nobody.
    const takenBack = Boolean(parcel.sale?.backAt);
    parcel.status = takenBack ? 'Returned' : 'Delivered';
    if (!takenBack) parcel.deliveredAt = new Date().toISOString();
    parcel.deliveredPhotoRef = deliveredPhotoRef;
    // S26: the delivered proof + any earlier drop-off proof enter the 90-day shipment-proof window now.
    if (deliveredPhotoRef) this.media.adopt(deliveredPhotoRef, agentDid, { type: 'parcel', id: parcelId }, 'pod');
    this.media.anchorParcelTerminal(parcelId);
    this.shelf.release(parcel.destAgentDid ?? agentDid, parcelId); // free the shelf slot
    this.handTo(parcel, takenBack ? 'sender' : 'receiver', parcel.receiverPhoneHash ?? 'receiver', said('custodyNote.collectedInPerson'));
    this.endCustody(parcel);
    this.scan(parcel, parcel.status, agentDid, said(takenBack ? 'scanNote.takenBackBySeller' : 'scanNote.otpVerified'));
    // THE OTHER HALF OF THE SHOP'S PAY (see RELEASE_FEE). It was paid where an order is collected by its QR and not
    // here, so a shop that handed over a parcel sent from a counter was paid for shelving it and nothing for the rest.
    // What of it its own fee has not already paid at shelving (releasePayOf); nothing written where that is nothing.
    this.payRelease(agentDid, parcel);
    if (!takenBack) void this.events.publish(GlosEvent.Pudo.ParcelDelivered, { parcelId, agentDid }, { source: 'pudo' }).catch(() => undefined);
    return parcel;
  }

  /** The four digits, asked at a counter: one count of wrong ones, and one lock, whichever door asks (collecting, and looking at goods sold in a chat). */
  private proveOtp(parcel: Parcel, agentDid: string, otp: string): void {
    if (parcel.otp === (otp || '').trim()) return;
    parcel.otpAttempts = (parcel.otpAttempts ?? 0) + 1;
    if (parcel.otpAttempts >= OTP_MAX_ATTEMPTS) {
      // Burn it. This is the only check standing between a stranger and someone else's parcel.
      parcel.otpLockedAt = new Date().toISOString();
      this.scan(parcel, 'Ready_For_Pickup', agentDid, said('scanNote.otpLocked'));
      this.codeClosed(parcel);
      throw refused('OTP_LOCKED', said('refuse.parcel.tooManyWrongCodesAskThe'));
    }
    this.persist(parcel); // keep the attempt counter durable so a restart can't reset the lockout
    throw refused('OTP_INVALID', said('refuse.parcel.incorrectOtp'));
  }

  /* ------------------------------------------------------- 2026-12-30: sold in a chat (sale.service.ts) -- */

  /**
   * NOT HANDED OVER BEFORE THE SELLER HAS THEIR MONEY. Asked right after refuseIfHeld by every door that hands a parcel out, before a
   * code is counted. Not inside refuseIfHeld: goods the buyer did not take still go back to their seller.
   */
  private refuseIfSaleOpen(parcel: Parcel): void {
    const s = parcel.sale;
    if (!s || s.paidAt || s.backAt) return;
    throw refused('INVALID_STATE', s.unwantedAt ? said('refuse.sale.notTaken') : said('refuse.sale.notPaid', { sum: sumOfMoney(s.total, s.currency) }), { sale: s.orderId });
  }

  /** The buyer at the counter, proved by their digits before they look at the goods. Nothing is handed over. */
  proveSaleBuyer(parcelId: string, agentDid: string, otp: string): Parcel {
    const parcel = this.saleParcel(parcelId);
    this.refuseIfLost(parcel);
    this.refuseIfHeld(parcel);
    if (!isCollectable(parcel.status)) throw refused('INVALID_STATE', said('refuse.parcel.parcelIsStatusExpectedReadyFor', { status: codeSaid('parcel', parcel.status) }));
    if (parcel.destAgentDid !== agentDid) throw refused('WRONG_PUDO', said('refuse.parcel.thisParcelIsOnAnotherShop'));
    if (parcel.sale!.unwantedAt) throw refused('INVALID_STATE', said('refuse.sale.notTaken'));
    if (parcel.otpLockedAt) throw refused('OTP_LOCKED', said('refuse.parcel.tooManyWrongCodesAskThe'));
    this.proveOtp(parcel, agentDid, otp);
    return parcel;
  }

  /** The buyer says they paid: from here until somebody confirms it, the free days on the shelf stand still. */
  saleWaits(parcelId: string, now: number = Date.now()): Parcel {
    const parcel = this.saleParcel(parcelId);
    if (!parcel.sale!.paidAt && !parcel.sale!.waitingSince) {
      parcel.sale = { ...parcel.sale!, waitingSince: new Date(now).toISOString() };
      this.persist(parcel);
    }
    return parcel;
  }

  /** The money is with the seller: from here it may be handed over. */
  salePaid(parcelId: string, now: number = Date.now()): Parcel {
    const parcel = this.saleParcel(parcelId);
    if (parcel.sale!.paidAt) return parcel;
    this.giveWaitBack(parcel, now);
    parcel.sale = { ...parcel.sale!, paidAt: new Date(now).toISOString() };
    this.persist(parcel);
    return parcel;
  }

  /** One of us found that the money had not arrived: nobody's word is waited for, and the free days run again from where they stood. */
  saleWaitEnds(parcelId: string, now: number = Date.now()): Parcel {
    const parcel = this.saleParcel(parcelId);
    this.giveWaitBack(parcel, now);
    this.persist(parcel);
    return parcel;
  }

  /** The time it waited for the seller's word is given back to the free days, as a closed shop's is. */
  private giveWaitBack(parcel: Parcel, now: number): void {
    const { waitingSince, ...sale } = parcel.sale!;
    parcel.sale = sale;
    const field = parcel.status === 'Ready_For_Pickup' ? 'readyAt' : parcel.status === 'Unclaimed' ? 'unclaimedAt' : undefined;
    if (waitingSince && field && parcel[field]) parcel[field] = new Date(Date.parse(parcel[field]!) + Math.max(0, now - Date.parse(waitingSince))).toISOString();
  }

  /** The buyer does not want it: its digits open nothing any more, and whoever sold it chooses what happens with it. */
  saleUnwanted(parcelId: string, now: number = Date.now()): Parcel {
    const parcel = this.saleParcel(parcelId);
    const { waitingSince: _waited, ...sale } = parcel.sale!;
    parcel.sale = { ...sale, unwantedAt: new Date(now).toISOString() };
    this.persist(parcel);
    return parcel;
  }

  /** Whoever sold it collects it where it stands: it is addressed to them from now, under new digits. */
  saleTakenBackHere(parcelId: string, now: number = Date.now()): Parcel {
    const parcel = this.saleParcel(parcelId);
    this.refuseIfHeld(parcel);
    if (!isCollectable(parcel.status)) throw refused('INVALID_STATE', said('refuse.parcel.parcelIsStatusExpectedReadyFor', { status: codeSaid('parcel', parcel.status) }));
    let otp = releaseOtp();
    while (otp === parcel.otp) otp = releaseOtp();
    parcel.otp = otp;
    parcel.otpAttempts = 0;
    delete parcel.otpLockedAt;
    parcel.receiverPhoneHash = parcel.senderPhoneHash;
    parcel.receiverMobile = '';
    const { waitingSince: _waited, ...sale } = parcel.sale!;
    parcel.sale = { ...sale, backAt: new Date(now).toISOString() };
    this.persist(parcel);
    const owner = this.senderAccountOf(parcel);
    this.keep(parcelId, { sender: owner, receiver: owner });
    return parcel;
  }

  private saleParcel(parcelId: string): Parcel {
    const parcel = this.require(parcelId);
    if (!parcel.sale) throw refused('NOT_FOUND', said('refuse.sale.noSuchOrder'));
    return parcel;
  }

  /** Reverse logistics — void within the 5-minute window; refunds the shipping charge. */
  void(parcelId: string, agentDid: string, voidedPhotoRef: string): Parcel {
    const parcel = this.require(parcelId);
    if (parcel.originAgentDid !== agentDid) throw refused('WRONG_PUDO', said('refuse.parcel.onlyTheAcceptingPudoCanVoid'));
    this.refuseIfHeld(parcel);
    // 2026-11-05 — a same-shop parcel goes on its shelf at take-in, so it is undone from there, in the same five minutes.
    const shelvedHere = this.isSameShop(parcel) && parcel.status === 'Ready_For_Pickup';
    if (parcel.status !== 'At_PUDO' && !shelvedHere) throw refused('INVALID_STATE', said('refuse.parcel.onlyAnAtPudoParcelCan'));
    if (Date.now() - new Date(parcel.acceptedAt).getTime() > VOID_WINDOW_MS) throw refused('WINDOW_EXPIRED', said('refuse.parcel.voidWindowHasExpired'));
    if (!voidedPhotoRef) throw refused('PHOTO_REQUIRED', said('refuse.parcel.aPhotoOfTheVoidedLabel'));
    this.media.requireHeld(voidedPhotoRef, agentDid, { type: 'parcel', id: parcel.parcelId }, 'voidedPhotoRef'); // round 31

    parcel.status = 'Voided';
    // S26: the torn-label void proof + the original drop-off proof enter the shipment-proof window now.
    this.media.adopt(voidedPhotoRef, agentDid, { type: 'parcel', id: parcel.parcelId }, 'dropoff');
    this.media.anchorParcelTerminal(parcel.parcelId);
    this.endCustody(parcel); // undone at the counter: the network is not holding it any more
    this.scan(parcel, 'Voided', agentDid, said('scanNote.voidedRefunded'));
    this.reverseIntakeCharge(parcel, agentDid);
    if (shelvedHere) {
      // Off its shelf, and its shelving taken back with the take-in: an undone parcel earned neither.
      this.shelf.release(agentDid, parcel.parcelId);
      if (parcel.shelvingLabour) this.gate.clawbackLabour(agentDid, parcel.shelvingLabour, parcel.parcelId, soldBy(parcel), 'shelving');
    }
    this.refundStore(parcel, 'voided at the counter: given back in full');
    // 2026-11-21 — paid online when booked (5c): given back in full to the account that paid.
    if (parcel.paidOnline) this.onlineCalledOff?.(parcel, 'voided at the counter');
    // 2026-11-20 — paid by phone (4b): given back to the phone it came from, at once (P4-d), from the partner's account.
    if (parcel.paidByPhone) void this.hub?.refund(parcel.paidByPhone.paymentId, `${parcel.parcelId} voided at the counter`).catch(() => undefined);
    // 2026-12-27 — …and paid so to our own company: off the shop's balance again, and back to whoever paid.
    if (parcel.paidAtCounter) this.counterPay?.giveBack(parcel.paidAtCounter.paymentId, 'voided at the counter');
    void this.events.publish(GlosEvent.Pudo.ParcelVoided, { parcelId, agentDid }, { source: 'pudo' }).catch(() => undefined);
    return parcel;
  }

  /**
   * Undo the money an At_PUDO cash intake moved, so a void/cancel nets the agent wallet to zero. TWO cash
   * intakes charge differently and must be reversed differently: a peer-send (senderMobile 'app') was
   * charged its LOCKED shipmentCost AND credited a LABOUR_FEE at intake — reverse BOTH; a legacy walk-up
   * was charged a flat WHOLESALE and paid no labour — refund WHOLESALE. A prepaid vendor inbound moved no
   * agent cash here (its billing is the vendor's), so nothing to reverse.
   */
  private reverseIntakeCharge(parcel: Parcel, agentDid: string): void {
    if (parcel.paymentMode !== 'cash') {
      // Taken in "prepaid" — a store's parcel, or a walk-up nobody paid for at the counter: what the shop was paid for taking
      // it in is taken back, as for a sender's own parcel (the user, 2026-10-26: "Refund and take back"). The store's own
      // money comes back by refundStore.
      if (parcel.intakeLabour) this.gate.clawbackLabour(agentDid, parcel.intakeLabour, parcel.parcelId, soldBy(parcel), 'take_in');
      // 2026-12-26 — sold by a carrier: its cash is no longer the shop's to hand over, and it owes no fee for it.
      if (parcel.carrier) this.desk?.undone(parcel);
      return;
    }
    // A same-shop walk-up (2026-11-05) was charged as a Send parcel is — its route's price, then its take-in paid — and is
    // reversed as one.
    // 2026-11-08 — a walk-up priced from its country's card was charged that price, as a booking is: given back the same way.
    // 2026-12-27 — and so is one priced by its route to another country, by air or by road: it was given back the flat price of a parcel.
    if (parcel.senderMobile === 'app' || parcel.shipmentCost != null) {
      // The locked price the shop remitted, and the tax inside it — reversed together, because a voided
      // sale un-owes its tax as surely as it un-earns its revenue.
      this.gate.refund(agentDid, parcel.shipmentCost ?? 0, parcel.parcelId, parcel.shipmentTax, parcel.shipmentProvision);
      // What was PAID at intake, not what the list says today. A parcel from before that was kept reads the figure
      // every company started from, which is what it was paid.
      this.gate.clawbackLabour(agentDid, parcel.intakeLabour ?? LABOUR_FEE, parcel.parcelId, parcel.sellerEntityId, 'take_in');
    } else {
      // At the rate stamped on the parcel at intake, never today's — a sister that changed its rate inside
      // the void window must not make a refund differ from the charge it reverses. A parcel from before
      // the stamp existed reads zero, which is exactly what it was charged.
      // …and of the PRICE charged then, for the same reason: a parcel cancelled after the price changed gets back
      // what it paid.
      const bill = taxOn(parcel.intakeCharge ?? WHOLESALE, parcel.taxPct ?? 0);
      this.gate.refund(agentDid, bill.gross, parcel.parcelId, bill.tax);
    }
  }

  /**
   * A STORE'S PARCEL CALLED OFF before it has left the shop it was handed in at, or before it was handed in at all: what
   * the store paid for it, given back in full — the mirror of the charge, tax, risk cover and exchange buffer as they were
   * stamped at mint. Nothing where nothing was paid.
   */
  private refundStore(parcel: Parcel, why: string): void {
    if (!parcel.vendorId || parcel.paidStatus !== 'ParcelPaid' || !(parcel.shipmentCost && parcel.shipmentCost > 0)) return;
    this.vendors.rebate(parcel.vendorId, parcel.parcelId, parcel.shipmentCost, why, parcel.shipmentTax ?? 0, parcel.shipmentProvision ?? 0, parcel.fx?.buffer ?? 0);
  }

  /** Reverse logistics: cancel a parcel that has NOT yet been delivered/picked up. Refunds a cash
   * shipping charge if it is still at the accepting PUDO. (A more complete return-to-sender is future.) */
  cancel(parcelId: string, by = 'ops', reason?: string): Parcel {
    const parcel = this.require(parcelId);
    // Ready_For_Pickup is admitted, but ONLY once it has genuinely been abandoned. Without the window
    // this would be a button that cancels a shipment which arrived an hour ago and is about to be
    // collected; with it, it is the only way out of the one state that had none.
    // 'Unclaimed' says this out loud now, so the arithmetic is only a fallback for a parcel the sweep
    // has not reached yet. Both kept: a cancel must not depend on a timer having run.
    const abandoned =
      parcel.status === 'Unclaimed' ||
      (parcel.status === 'Ready_For_Pickup' &&
        Date.now() - new Date(parcel.readyAt ?? parcel.acceptedAt).getTime() > UNCOLLECTED_H * 3_600_000);
    if (!abandoned && !['Created', 'At_PUDO', 'At_MDP'].includes(parcel.status)) {
      throw refused(
        'INVALID_STATE',
        parcel.status === 'Ready_For_Pickup'
          ? said('refuse.parcel.waitingCalledOffAfterDays', { days: Math.round(UNCOLLECTED_H / 24) })
          : said('refuse.parcel.cannotCancelStatus', { status: codeSaid('parcel', parcel.status) }),
      );
    }
    // The shelf is the scarce thing. A cancelled parcel that still counted against a shop's capacity would
    // leave the network exactly as short of slots as the uncollected one it replaced.
    if (isCollectable(parcel.status) && parcel.destAgentDid) this.shelf.release(parcel.destAgentDid, parcel.parcelId);
    // Only an At_PUDO cash parcel moved agent cash at intake; reverse it flow-correctly (peer-send vs walk-up).
    // Only a parcel a SHOP took in has an intake charge to reverse — a dock parcel never had one, because
    // no shop ever handled it.
    if (parcel.status === 'At_PUDO' && parcel.originAgentDid) this.reverseIntakeCharge(parcel, parcel.originAgentDid);
    // A STORE'S PARCEL AT A HUB IS NOT WITHDRAWN (the user, 2026-10-27: "Comes back, store pays"): the store calls it off and
    // it is turned round there, to the shop it was handed in at, at the store's cost (CallOffService). Withdrawn here, the
    // goods would sit at the hub belonging to no journey — and staff do not spend a store's money on bringing it back.
    if (parcel.status === 'At_MDP' && parcel.vendorId) {
      throw refused('INVALID_STATE', said('refuse.parcel.aStoreSParcelAtA'));
    }
    // NOR IS A PERSON'S (the user, 2026-10-27: "Back to its shop, sender pays"): staff withdraw it and it is turned round there,
    // to the shop it was handed in at, its sender paying the way back in cash as they collect it (CallOffService.withdraw).
    // Voided here, the goods would sit at the hub belonging to no journey.
    if (parcel.status === 'At_MDP') {
      throw refused('INVALID_STATE', said('refuse.parcel.aParcelAtAHubIs'));
    }
    // A store's parcel called off before it has left the shop it was handed in at — or before it was handed in at all: the
    // store's money back in full (the user, 2026-10-26: "Refund and take back"). Once a hub or a driver has it, what was
    // carried is not given back.
    // 2026-11-05 — called off before it was handed in: the place held for it at its shop is given back.
    if (parcel.status === 'Created') this.holds?.end(parcelId);
    if (parcel.status === 'Created' || parcel.status === 'At_PUDO') this.refundStore(parcel, parcel.status === 'Created' ? 'called off before it was handed in: given back in full' : 'called off at the counter: given back in full');
    // 2026-11-21 — paid online when booked (the payments plan, 5c): given back in full to the account that paid, from our own
    // Mollie account — before it leaves the shop, as a store's money is.
    if ((parcel.status === 'Created' || parcel.status === 'At_PUDO') && parcel.paidOnline) this.onlineCalledOff?.(parcel, parcel.status === 'Created' ? 'called off before it was handed in' : 'called off at the counter');
    // 2026-11-21 — paid by phone at the counter (4b) and called off there: given back to the phone it came from, as a void does.
    // It used to be given back only on a void.
    if (parcel.status === 'At_PUDO' && parcel.paidByPhone) void this.hub?.refund(parcel.paidByPhone.paymentId, `${parcel.parcelId} called off at the counter`).catch(() => undefined);
    if (parcel.status === 'At_PUDO' && parcel.paidAtCounter) this.counterPay?.giveBack(parcel.paidAtCounter.paymentId, 'called off at the counter');
    parcel.status = 'Voided';
    this.media.anchorParcelTerminal(parcel.parcelId); // S26: shipment-proof retention starts at this terminal state
    this.scan(parcel, 'Voided', by, reason ? said('scanNote.cancelledWhy', { reason }) : said('scanNote.cancelled'));
    void this.events.publish(GlosEvent.Pudo.ParcelVoided, { parcelId, agentDid: by, cancelled: true }, { source: 'pudo' }).catch(() => undefined);
    return parcel;
  }

  // --- inbound (e-commerce pickup-at-PUDO) ---

  /**
   * Vendor mint: create an inbound parcel from a checkout selection. The size tier is DERIVED from the
   * declared dimensions + weight (not chosen — kills "small for the vendor is large for the shipper").
   * Generates the handover collection code AND a public tracking key, persists the label, and books the
   * split/contribution settlement (buyer's capped share + the vendor's share).
   */
  createInbound(input: { vendorId: string; externalOrderId?: string; originAgentDid?: string; originZone?: string; handInMdpId?: string; destAgentDid: string; buyerMobile: string; buyerEmail?: string; buyerLang?: string; receiverName?: string; emailCode?: boolean; size?: ParcelSize; dimensionsCm?: { l: number; w: number; h: number }; weightKg?: number; contentPhotoRef: string; fragile?: boolean; natureCode?: CargoNature; items?: Array<{ name: string; qty: number }>; subtotal?: number; declaredValue?: number; customsCurrency?: string; shippingPolicy: ShippingPolicy; routeMode?: 'flexible' | 'locked'; quote: ShipmentQuote; photoOfParcel?: string; returnOf?: Parcel['returnOf']; noGoodsWithOwnRules?: boolean }): { parcel: Parcel; label: PhygitalLabel | null; paid: boolean } {
    const dest = this.agents.get(input.destAgentDid);
    this.requireSellable(input.quote, [input.originAgentDid, input.destAgentDid]);
    const vendor = this.vendors.get(input.vendorId); // the store IS the birthplace — read it, don't infer it
    this.vendors.assertTakesOrders(input.vendorId);
    // 2026-11-13 — test mode: the buyer on the test list, refused before anything is written; a box going back only marked.
    const testMark = this.testMarkOf(
      [this.agents.countryOf(dest), input.originAgentDid ? this.agents.countryOf(this.agents.get(input.originAgentDid)) : undefined, this.vendors.dockCountryOf(vendor), ...(input.quote.nodes ?? []).map((n) => n.country)],
      [{ phone: input.buyerMobile, who: said('refuse.presence.what.sendingToThisNumber') }],
      !input.returnOf,
    );
    // Round 29 — refused before anything is written where the store's prefix has no code left for it.
    this.codes?.assertCanIssue(vendorCoder(input.vendorId), 1);
    // A parcel handed in at a shop names that shop; one collected from the store's own dock names none,
    // and takes its zone from the dock. It is not origin-LESS — it is born at the store either way — it
    // simply has no first PUDO, which is a different fact and now recorded as one.
    const origin = input.originAgentDid ? this.agents.get(input.originAgentDid) : undefined;
    const originZone = origin?.zone ?? input.originZone;
    if (!originZone) throw refused('FIELD_REQUIRED', said('refuse.parcel.aShipmentNeedsAnOriginA'));
    if (!input.contentPhotoRef) throw refused('PHOTO_REQUIRED', said('refuse.parcel.aPhotoOfTheContentsIs'));
    // Round 30 — THE PHOTO IS WITH US (the user: "A store's content photo, really kept"). A name, or an id we do not hold,
    // is no photo: a damage claim on this parcel would have no "before" to be judged against. It is the store's own and
    // this parcel's alone — refused before anything is written. A return is the same box going back, with its photo.
    // A business's parcel account (2026-10-29): the photo is the business's own, taken in the Business app or sent by its system.
    const photoOwner = vendor.business?.did ?? vendor.did;
    if (!input.photoOfParcel && !this.media.mayAdopt(input.contentPhotoRef, photoOwner)) {
      throw refused('PHOTO_REQUIRED', said('refuse.parcel.weDoNotHoldThatPhoto'), { field: 'contentPhotoRef' });
    }
    // Derive the tier from dimensions+weight when provided; otherwise trust the explicit size.
    const size: ParcelSize = input.dimensionsCm ? classifySize({ ...input.dimensionsCm, kg: input.weightKg ?? SIZE_WEIGHT_KG[input.size ?? 'M'] }) : (input.size ?? 'M');
    const weightKg = input.weightKg ?? SIZE_WEIGHT_KG[size];
    // S30: derive the cargo class from the SAME weight+dims and gate the pipeline. A vendor can genuinely
    // mint an over-limit order (a pallet of tiles), so unlike the counter flow this gate really bites: a
    // P4+ load can never enter the PUDO/tote network and is refused here (dedicated freight, a later slice).
    const natureCode: CargoNature = input.natureCode ?? 'GEN';
    const cargoClass = this.cargo.classify({ kg: weightKg, dimsCm: input.dimensionsCm ? [input.dimensionsCm.l, input.dimensionsCm.w, input.dimensionsCm.h] : undefined });
    if (this.cargo.dedicatedRequired(cargoClass)) {
      throw refused('CARGO_REQUIRES_DEDICATED', said('refuse.parcel.cargoClassCargoClassIsTooLarge', { cargoClass }));
    }
    // 2026-11-05 — PRE-DROP-OFF: a booking holds a place at the shop it is handed in at, so a shop with none left is refused
    // here, before anything is written, naming shops near it with room. A parcel bringing goods back is not a booking.
    if (origin && !input.handInMdpId && !input.returnOf) this.assertRoomToBook(origin.did);
    const now = new Date().toISOString();
    const quote = input.quote;
    // 2026-11-22 — TO ANOTHER EU COUNTRY (BG-2): no declaration, so the store's word that it holds no alcohol, tobacco, medicines
    // or weapons, before anything is written; a pharmaceutical parcel is refused whatever is said. A box going back is the same
    // goods its store sent, under the same word.
    const withinUnion = input.returnOf ? undefined : quote.withinUnion;
    requireNoGoodsWithOwnRules(withinUnion, input.noGoodsWithOwnRules, 'noGoodsWithOwnRules', input.natureCode);
    // THE CROSSING IS A STEP, and this is its precondition — checked before an id, a DID or a ledger anchor
    // is spent, because a shipment that cannot legally travel should leave no trace of having been started.
    // A store selling across a border already types both of these at checkout; one that does not cannot
    // ship there, and is told which part it is missing.
    // ONE VALUE FOR THE GOODS: what the store declares when it gives a figure, else what the buyer paid for them. Customs
    // read the order's subtotal while the cover read the declared value, so one parcel was worth two amounts on paper.
    const goodsValue = input.declaredValue ?? input.subtotal;
    const customs = quote.crossesBorder
      ? declareFor({
          crossings: quote.crossings,
          items: input.items,
          declaredValue: goodsValue,
          // The money the goods were sold in, where the store's commercial invoice says it (round 13); else the shipment's.
          currency: input.customsCurrency ?? quote.currency,
          exporterId: input.vendorId,
          importerRef: hashPhone(input.buyerMobile) || undefined,
          namedPlace: `${dest.shopName}, ${dest.zone}`,
          at: now,
          context: 'This shipment',
        })
      : undefined;

    const parcelId = `PUD-${randomBytes(5).toString('hex').toUpperCase()}`;
    const collectionCode = `COL-${randomBytes(4).toString('hex').toUpperCase()}`;
    const trackingKey = `T-${randomBytes(5).toString('hex').toUpperCase()}`;
    const anchorTxId = this.ledger.anchor({ p: parcelId, v: input.vendorId, o: input.originAgentDid, d: input.destAgentDid, at: now }).txId;

    // Open-data quote: vendor is billed the FULL cost (prepaid). flexible reserves the ceiling (rebated on
    // delivery); locked commits the cheapest route. The buyer-charge is REPORTED only (collected at checkout).
    // 2026-11-08 — a price from the card is the card's whoever carries it: nothing is held back to rebate.
    const routeMode = quote.zone || input.routeMode === 'locked' ? 'locked' : 'flexible';
    const chosen = routeMode === 'locked' ? quote.locked : quote.flexible;
    // GROSS — what actually leaves the store's float. `chosen.total` is the sister's own price and stays
    // the basis of every margin figure; what a customer is billed is that plus the tax on it.
    // THE COVER. A merchant order already says what the goods are worth — the buyer paid that at
    // checkout — so the subtotal IS the declaration and nobody is asked a question they have already
    // answered. `declaredValue` overrides it for a store that insures at a different figure.
    const cover = coverFor({ declaredValue: goodsValue, ...quote.insurance });
    // GROSS — what actually leaves the store's float. `chosen.total` is the sister's own price and stays
    // the basis of every margin figure; what a customer is billed is that, plus the tax on it, plus the
    // premium for cover they chose to buy. The premium is its OWN line and never hides inside the fee.
    const shipmentCost = Math.round((chosen.gross + cover.premium) * 100) / 100;
    const platformFee = Math.round((chosen.total - chosen.base) * 100) / 100;
    // A parcel bringing a store's goods back (called off at a hub) was sold at no checkout: no buyer paid anything for it.
    // Nor a business's own parcel (2026-10-29): it pays the whole of it, and has no buyer at a checkout to share it with.
    const buyerCharge = input.returnOf || vendor.business ? undefined : this.buyerCharge(input.shippingPolicy, shipmentCost, input.subtotal ?? 0);

    const parcel: Parcel = {
      parcelId,
      did: this.mintShipmentDid(parcelId, 'inbound'), // DT — the twin's stable GLOS identity, minted at creation
      direction: 'inbound',
      size,
      dimensionsCm: input.dimensionsCm,
      weightKg,
      cargoClass,
      natureCode,
      fragile: input.fragile ?? false,
      originAgentDid: input.originAgentDid,
      // Committed to a first-mile shop only when there is one. A dock parcel commits to nobody: it waits at
      // the store until a driver takes it, which is the whole point of collecting from the store.
      committedNodeDid: input.originAgentDid,
      // Reading B — handed in at a hub by the store, in bulk: the hub that takes it in.
      ...(input.handInMdpId ? { handInMdpId: input.handInMdpId } : {}),
      // Called off at a hub (2026-10-27): born bringing back the one called off — so the first word of it says so.
      ...(input.returnOf ? { returnOf: input.returnOf } : {}),
      originZone,
      destZone: dest.zone,
      destAgentDid: input.destAgentDid,
      // R1 — a vendor order is paid by the store, so the store's sister collects (and bills its float).
      collectingEntityId: this.vendors.entityIdOf(this.vendors.get(input.vendorId)),
      senderMobile: 'vendor',
      receiverMobile: input.buyerMobile,
      // Vendor is not a person → no sender hash; the buyer (receiver) is, so they see this in their app.
      receiverPhoneHash: hashPhone(input.buyerMobile) || undefined,
      ...testMark,
      buyerEmail: input.buyerEmail,
      ...(input.buyerEmail && wholeLangOf(input.buyerLang) ? { buyerLang: wholeLangOf(input.buyerLang) } : {}),
      ...(input.receiverName?.trim() ? { receiverName: input.receiverName.trim().slice(0, 80) } : {}),
      ...(input.emailCode !== undefined ? { emailCode: input.emailCode } : {}),
      paymentMode: 'prepaid',
      status: 'Created',
      vendorId: input.vendorId,
      externalOrderId: input.externalOrderId,
      collectionCode,
      trackingKey,
      items: input.items,
      contentPhotoRef: input.contentPhotoRef,
      subtotal: input.subtotal,
      routeMode,
      routeKm: quote.totalKm,
      lockedPerKm: quote.perKm.min,
      nodeFees: quote.nodeFees,
      stopFees: stopFeesOf(quote),
      ...passOnFeesOf(quote),
      ...zoneStampOf(quote),
      transportCost: chosen.transport,
      platformFee,
      platformFeePct: quote.platformFeePct, // the rate quoted, locked to this parcel
      // …and what that rate was MADE of, for the same reason: a knob turned tomorrow must not rewrite
      // why a shipment sold today was priced as it was.
      rateStack: { costOfRiskPct: quote.rates.costOfRiskPct, profitOnRiskPct: quote.rates.profitOnRiskPct, marginPct: quote.rates.marginPct },
      // …and the size factor the transport was quoted at, for exactly the same reason. It is a network
      // constant today, but it is one somebody will retune — and the flexible rebate RE-COMPUTES this
      // parcel's real cost at delivery. Unstamped, retuning it would silently re-price every parcel
      // already sold and in the air, which is the one thing this whole block exists to prevent.
      transportFactor: quote.transportFactor,
      // …and the tax, which is stamped for a reason the knobs above do not have: a rate is changed by a
      // government on a date, and every sale before it was correctly taxed at the old one. Recomputing
      // from today's rate would restate history that the authority itself does not restate.
      taxPct: quote.tax.ratePct,
      taxLabel: quote.tax.label,
      shipmentTax: chosen.tax,
      // …and the cover inside the platform fee. Stamped for the same reason and one more: a refund must
      // release exactly what the billing set aside, and a knob turned in between must not change that.
      shipmentProvision: chosen.provision,
      // …and what we promised to cover if we break it, at the policy in force the day it was sold.
      declaredValue: cover.declaredValue || undefined,
      coverLimit: cover.limit,
      shipmentPremium: cover.premium,
      // What the price IS, and — where the route crossed a currency line — the rates it was struck at.
      // Same reason as the margin rate above: a promise is made at a moment, and the rate behind it moves.
      currency: quote.currency,
      fx: quote.fx,
      customs,
      ...(withinUnion ? { withinUnion: { ...withinUnion, saidNoneAt: now } } : {}),
      ...roadKeptOf(quote),
      sellerEntityId: quote.sellerEntityId,
      shipmentCost,
      ceilingCost: quote.flexible.gross, // the money HELD, so gross — the rebate gives back the same kind
      ceilingTax: quote.flexible.tax,
      ceilingProvision: quote.flexible.provision, // …and the tax within it, so the rebate can un-owe exactly what was owed
      buyerCharge,
      paidStatus: 'unpaid',
      acceptedAt: now,
      // Born at the STORE, not at the shop it will be handed in at — the two were always different facts
      // and only one of them was recorded. The store holds its own goods until it parts with them, whether
      // that is over a counter or onto a driver at its own dock.
      birthplace: { kind: 'store', atId: input.vendorId, label: vendor.name, location: vendor.location, at: now },
      custody: [{ holderId: input.vendorId, holderKind: 'sender', from: now, ...noteLine(said('custodyNote.packedAtStore')) }],
      scans: [{ at: now, status: 'CREATED', by: input.vendorId, ...noteLine(said('scanNote.inboundOrder', { order: input.externalOrderId ?? '—' })), anchorTxId }],
    };
    this.parcels.set(parcelId, parcel);
    // The buyer's account, where the number they gave the store is certainly theirs today.
    this.keep(parcelId, { receiver: this.accountAt(parcel.receiverPhoneHash) });
    // S26: attach the vendor's content photo (the baseline a dispute is judged against) to the parcel →
    // shipment-proof bin. Without this link the orphan-reaper would delete it before the parcel is delivered.
    // Round 30 — adopted as the store's own (checked above); a return carries the first leg's photo on with it.
    if (input.photoOfParcel) this.media.link(input.contentPhotoRef, { type: 'parcel', id: parcelId }, 'content');
    else this.media.adopt(input.contentPhotoRef, photoOwner, { type: 'parcel', id: parcelId }, 'content');

    // Prepaid gate: bill the vendor's balance with the country daughter company → 'ParcelPaid' or 'unpaid'.
    const bill = this.vendors.billShipment(input.vendorId, parcelId, shipmentCost, quote.fx?.buffer, chosen.tax, Math.round((chosen.provision + cover.premium) * 100) / 100);
    parcel.paidStatus = bill.paid ? 'ParcelPaid' : 'unpaid';
    // Round 29 — paid, it is given its SSCC under the store's GS1 prefix (a store that holds one), printed on the label now.
    if (bill.paid) this.giveSscc(parcel);
    const label = this.label(parcel, dest.shopName);
    if (bill.paid) {
      parcel.label = label; // label issues only once paid (printing is no longer blocked)
      void this.events.publish(GlosEvent.Pudo.InboundCreated, { parcelId, vendorId: input.vendorId, originAgentDid: input.originAgentDid, destAgentDid: input.destAgentDid }, { source: 'pudo' }).catch(() => undefined);
      void this.events.publish(GlosEvent.Pudo.ParcelPaid, { parcelId, vendorId: input.vendorId, originAgentDid: input.originAgentDid, amount: shipmentCost, externalOrderId: input.externalOrderId }, { source: 'pudo' }).catch(() => undefined);
      // Paid, it may be handed in: its place is held from now (an unpaid order cannot be, and holds nothing).
      if (origin && !input.handInMdpId && !input.returnOf) this.holds?.hold({ parcelId, agentDid: origin.did, bookedBy: { vendorId: input.vendorId } });
    }
    this.persist(parcel); // paidStatus/label were mutated after the initial set()
    return { parcel, label: bill.paid ? label : null, paid: bill.paid };
  }

  // --- consumer pre-mint (PG1) — the Send app's parcel genesis, identical to the vendor console's ---

  /**
   * PG1 — a signed-in PERSON mints their peer send in-app, BEFORE drop-off: the same derived size +
   * cargo gate, the same price lock, the same shipment DID + twin-with-journey + printable label the
   * vendor mint gets. Cash at the counter: nothing is billed here — the price LOCKS now and the shop
   * collects it at the drop-off scan, so the label issues immediately (it is the sender's drop-off
   * credential, not a payment receipt).
   */
  createConsumerSend(input: { sale?: ParcelSale; senderPersonDid: string; senderPhoneHash: string; receiverMobile: string; originAgentDid: string; destAgentDid: string; dimensionsCm: { l: number; w: number; h: number }; weightKg: number; fragile?: boolean; natureCode?: CargoNature; /** Absent where a carrier sells the trip (`carrier`): its price is its own. */ quote?: ShipmentQuote; /** 2026-12-26 — where we only match: the carrier chosen, and the price shown. */ carrier?: { entityId?: string; expectedTotal?: number }; noGoodsWithOwnRules?: boolean; nothingForbidden?: boolean }): { parcel: Parcel; code: PhygitalLabel } {
    const origin = this.agents.get(input.originAgentDid);
    const dest = this.agents.get(input.destAgentDid);
    // 2026-11-05 — drop-off and collection at the one shop is a same-shop parcel (it was refused): priced as one stop by
    // its route, and shelved the moment it is handed in (intakeConsumerSend).
    if (input.quote) this.requireSellable(input.quote, [input.originAgentDid, input.destAgentDid]);
    // 2026-11-13 — test mode: the sender and the receiver on the test list, refused before anything is written.
    const testMark = this.testMarkOf(
      [this.agents.countryOf(origin), this.agents.countryOf(dest), ...(input.quote?.nodes ?? []).map((n) => n.country)],
      [{ phoneHash: input.senderPhoneHash, who: said('refuse.presence.what.sending') }, { phone: input.receiverMobile, who: said('refuse.presence.what.sendingToThisNumber') }],
    );
    // A person sending from a counter declares nothing — the flow asks for a size and a photo, not a
    // contents list and a value — so a crossing cannot be papered. Refusing is the honest answer: the
    // alternative is minting an undeclared international shipment and letting a border post discover it.
    if (input.quote?.crossesBorder) {
      throw refused(
        'CUSTOMS_INCOMPLETE',
        said('refuse.parcel.counterSendAbroadNeedsDeclaration'),
        { crossings: input.quote.crossings.map((c) => `${c.fromCountry}→${c.toCountry}`) },
      );
    }
    // 2026-11-23 — to another EU country: only on a road route that is on, at its price (the quote asked it, step 3b), and with the
    // sender's word that it holds no alcohol, tobacco, medicines or weapons, before anything is written (BG-2).
    requireNoGoodsWithOwnRules(input.quote?.withinUnion, input.noGoodsWithOwnRules, 'noGoodsWithOwnRules', input.natureCode);
    const size = classifySize({ ...input.dimensionsCm, kg: input.weightKg });
    const natureCode: CargoNature = input.natureCode ?? 'GEN';
    const cargoClass = this.cargo.classify({ kg: input.weightKg, dimsCm: [input.dimensionsCm.l, input.dimensionsCm.w, input.dimensionsCm.h] });
    if (this.cargo.dedicatedRequired(cargoClass)) {
      throw refused('CARGO_REQUIRES_DEDICATED', said('refuse.parcel.cargoClassCargoClassIsTooLarge', { cargoClass }));
    }
    // 2026-12-26 — sold by a carrier where we only match: the one chosen, at the price shown. Everywhere else our own quote is needed.
    const booked = input.quote ? undefined : this.carrierToBook(input, size);
    // 2026-11-05 — PRE-DROP-OFF: the shop it is dropped off at holds a place for it; one with none left is refused first.
    this.assertRoomToBook(origin.did);
    const parcelId = `PUD-${randomBytes(5).toString('hex').toUpperCase()}`;
    const trackingKey = `T-${randomBytes(5).toString('hex').toUpperCase()}`;
    const now = new Date().toISOString();
    const anchorTxId = this.ledger.anchor({ p: parcelId, s: input.senderPersonDid, o: input.originAgentDid, d: input.destAgentDid, at: now }).txId;
    const quote = input.quote;
    // Always the LOCKED (cheapest) leg: flexible's ceiling is refunded on delivery via the VENDOR prepaid
    // rail (rebateFlexible), which a cash-at-counter person has no account on — flexible here would just
    // keep the over-hold (peerSendPriceOf, below). ceilingCost stays stamped for artefact parity with the vendor mint.
    const parcel: Parcel = {
      parcelId,
      did: this.mintShipmentDid(parcelId, 'outbound'), // DT — the twin's stable GLOS identity, minted at creation
      ...(input.nothingForbidden ? { forbiddenWord: { at: new Date().toISOString(), by: 'sender' as const } } : {}),
      ...(input.sale ? { sale: input.sale } : {}), // 2026-12-30 — sold in a chat (sale.service.ts)
      direction: 'outbound',
      size,
      dimensionsCm: input.dimensionsCm,
      weightKg: input.weightKg,
      cargoClass,
      natureCode,
      fragile: input.fragile ?? false,
      originAgentDid: input.originAgentDid,
      committedNodeDid: input.originAgentDid,
      originZone: origin.zone,
      destZone: dest.zone,
      destAgentDid: input.destAgentDid,
      // R1 — a peer send is paid in cash at the drop-off counter, so the origin shop's sister collects. A carrier's trip is the carrier's:
      // no company of ours is party to it.
      ...(booked ? { carrierBooked: booked } : { collectingEntityId: this.agents.entityIdOf(origin) }),
      // The sender is an authenticated PERSON: the join key is their verified-phone HASH (S32d — never the
      // number). 'app' marks an in-app mint the way 'vendor' marks a store mint.
      senderMobile: 'app',
      senderPhoneHash: input.senderPhoneHash,
      receiverMobile: input.receiverMobile,
      receiverPhoneHash: hashPhone(input.receiverMobile) || undefined,
      ...testMark,
      paymentMode: booked ? 'prepaid' : 'cash', // collected by the shop at drop-off, against the locked price below — a carrier's price is not our cash
      status: 'Created',
      trackingKey,
      ...(quote ? peerSendPriceOf(quote) : {}),
      // 2026-11-23 — to another EU country on its road route (step 3b): the route, and the sender's word.
      ...(quote ? roadKeptOf(quote) : {}),
      ...(quote?.withinUnion ? { withinUnion: { ...quote.withinUnion, saidNoneAt: now } } : {}),
      paidStatus: 'unpaid',
      acceptedAt: now,
      // Minted with the parcel (see accept()): the sender holds the release code in their own twin from
      // this moment and relays it to the receiver. Nothing about the handover secret waits for arrival.
      otp: releaseOtp(),
      otpAttempts: 0,
      // Born in the sender's own hands. We know WHOSE, not WHERE — a person packs a parcel wherever they
      // are — so the point is honestly absent rather than guessed at from the shop they chose.
      birthplace: { kind: 'hand', atId: input.senderPersonDid, label: 'the sender', at: now },
      custody: [{ holderId: input.senderPersonDid, holderKind: 'sender', from: now, ...noteLine(said('custodyNote.packedBySender')) }],
      scans: [{ at: now, status: 'CREATED', by: input.senderPersonDid, ...noteLine(said('scanNote.peerSendCreated', { shop: origin.shopName })), anchorTxId }],
    };
    // 2026-11-20 — NO LABEL BEFORE IT IS PAID (P4-e, "as recommended"): a booking gets a code to show at the shop; the label
    // is made there, once the sender has paid at the counter (intakeConsumerSend).
    this.parcels.set(parcelId, parcel);
    // Made BY the sender's account, not addressed to a number: theirs whatever number they are on, or go back to.
    this.keep(parcelId, { sender: input.senderPersonDid, receiver: this.accountAt(parcel.receiverPhoneHash) });
    this.holds?.hold({ parcelId, agentDid: origin.did, bookedBy: { personDid: input.senderPersonDid } });
    void this.events.publish(GlosEvent.Pudo.ParcelMinted, { parcelId, originAgentDid: input.originAgentDid, destAgentDid: input.destAgentDid }, { source: 'pudo' }).catch(() => undefined);
    return { parcel, code: this.bookingCode(parcel) };
  }

  /** What the e-commerce checkout charges the buyer (reported only — full price, or up to the cap). */
  private buyerCharge(policy: ShippingPolicy, cost: number, subtotal: number): number {
    if (policy.mode === 'full') return cost;
    if (subtotal >= policy.freeOverSubtotal) return 0;
    return Math.round(Math.min(policy.buyerContributionCap, cost) * 100) / 100;
  }

  /** Retry the prepaid gate after a top-up: bill an unpaid parcel → issue the label + ParcelPaid on success. */
  settleUnpaid(parcelId: string): { parcel: Parcel; label: PhygitalLabel | null; paid: boolean } {
    const parcel = this.require(parcelId);
    if (parcel.direction !== 'inbound' || !parcel.vendorId) throw refused('NOT_INBOUND', said('refuse.parcel.notAVendorShipment'));
    if (parcel.paidStatus === 'ParcelPaid') return { parcel, label: parcel.label ?? null, paid: true };
    const dest = parcel.destAgentDid ? this.agents.get(parcel.destAgentDid) : undefined;
    // Round 29 — its SSCC is given once it is paid: refused BEFORE the bill when the store's prefix has no code left for
    // it (the digit used up since the order was made), never billed and then left unpaid by a code that could not be given.
    this.codes?.assertCanIssue(vendorCoder(parcel.vendorId), 1);
    // 2026-11-05 — paid now, it holds a place where it is handed in: asked before the bill, as at the booking.
    const holdsPlace = Boolean(parcel.originAgentDid && this.agents.find(parcel.originAgentDid) && !parcel.handInMdpId && !parcel.returnOf);
    if (holdsPlace) this.assertRoomToBook(parcel.originAgentDid!);
    // The buffer travels on the parcel, so a shipment billed later — after a top-up — splits exactly as
    // one billed at mint would. The rate it was struck at is not re-derived; it is the one it was quoted at.
    const bill = this.vendors.billShipment(parcel.vendorId, parcelId, parcel.shipmentCost ?? 0, parcel.fx?.buffer, parcel.shipmentTax, parcel.shipmentProvision);
    if (!bill.paid) return { parcel, label: null, paid: false };
    parcel.paidStatus = 'ParcelPaid';
    this.giveSscc(parcel);
    parcel.label = dest ? this.label(parcel, dest.shopName) : parcel.label;
    this.persist(parcel);
    void this.events.publish(GlosEvent.Pudo.ParcelPaid, { parcelId, vendorId: parcel.vendorId, originAgentDid: parcel.originAgentDid, amount: parcel.shipmentCost, externalOrderId: parcel.externalOrderId }, { source: 'pudo' }).catch(() => undefined);
    if (holdsPlace) this.holds?.hold({ parcelId, agentDid: parcel.originAgentDid!, bookedBy: { vendorId: parcel.vendorId } });
    return { parcel, label: parcel.label ?? null, paid: true };
  }

  /** Public track-and-trace by the shareable tracking key — no PII, no handover secret (Risk: code leak). */
  track(trackingKey: string): {
    ref: string;
    status: ParcelStatus;
    size: ParcelSize;
    destination: string;
    destZone: string;
    steps: Array<{ status: string; at: string }>;
    binSlot?: string;
    destinationLandmark?: string;
    destinationLocation?: { lat: number; lng: number };
    runningLate?: RunningLate;
    /** 2026-11-05 — handed in and collected at the one shop: no bus, no hub on its way. */
    sameShop?: boolean;
    /** 2026-12-26 — the carrier that sold the trip, where we only match: who answers for it. */
    carriedBy?: string;
    /** 2026-12-16 — a closed box dealt with under its country's rule: what was done (kept, charity, destroyed, sold), said in place of "Voided". */
    dealtWith?: ParcelScan['dealtWith'];
    /** 2026-12-17 (round 5, E13) — kept aboard its vehicle when the driver's shift ended, and still there: why (a coded reason, never the driver's own words), and since when. */
    leftAboard?: { why: NonNullable<ParcelScan['leftAboard']>; at: string };
  } {
    const parcel = this.parcelByTracking.one(trackingKey) ?? this.parcelByTracking.older(trackingKey, 1).records[0];
    if (!parcel) throw refused('NOT_FOUND', said('refuse.parcel.noParcelForThatTrackingKey'));
    const dest = parcel.destAgentDid ? this.agents.list().find((a) => a.did === parcel.destAgentDid) : undefined;
    return {
      ref: parcel.parcelId,
      status: parcel.status,
      size: parcel.size,
      destination: dest?.shopName ?? parcel.destZone,
      destZone: parcel.destZone,
      binSlot: isCollectable(parcel.status) ? parcel.binSlot : undefined,
      // The collect card (rev 5 "show me the way"): landmark + pin of the destination shop.
      // Both are already public via GET /network/points, so this adds no new exposure —
      // still no PII and no collection code on this surface. Additive for the legacy page.
      destinationLandmark: dest?.landmark,
      destinationLocation: dest?.location,
      // O2 audit (S22): status + time ONLY — the raw operator scan NOTE is deliberately NOT exposed here.
      // It carried the vendor's externalOrderId ("inbound · order …") and other operator text; the public
      // track ladder derives its words from `status`, so dropping the note removes the leak with no UI cost.
      steps: parcel.scans.map((s) => ({ status: s.status, at: s.at })),
      // Running late, by the same rule the notice uses: a page that says "on its way" for a parcel a day behind its
      // promise is the page telling somebody nothing.
      ...(runningLate(parcel) ? { runningLate: runningLate(parcel) } : {}),
      ...(this.isSameShop(parcel) ? { sameShop: true } : {}),
      ...((parcel.carrier ?? parcel.carrierBooked) ? { carriedBy: (parcel.carrier ?? parcel.carrierBooked)!.name } : {}),
      ...(dealtWithOf(parcel) ? { dealtWith: dealtWithOf(parcel) } : {}),
      // The reason line its steps carry, as the signed-in parcel says it: the page a sender or receiver follows reads it too.
      ...(leftAboardOf(parcel) ? { leftAboard: leftAboardOf(parcel) } : {}),
    };
  }

  /**
   * PG2 — origin PUDO scans a PERSON's pre-minted parcel in (Created → At_PUDO): the counter half of the
   * in-app mint. The shop collects the LOCKED price in cash and remits it from its wallet (then earns the
   * same labour fee as any intake — its net is exactly a vendor intake plus holding the cash), the drop-off
   * photo is taken NOW (walk-up parity, fraud defence), and acceptedAt is re-stamped — the void window runs
   * from PHYSICAL drop-off, not from the at-home mint.
   */
  /**
   * `weighed`: 2026-11-13 — the parcel weighed at this counter on a scale that counts, and the price that weight is quoted at (the
   * controller asks the route): that price is the cash taken, and the parcel keeps the weight and what was booked beside it.
   * Nothing is written until every check below has passed.
   */
  intakeConsumerSend(parcelId: string, agentDid: string, dropoffPhotoRef?: string, observedAt?: string, weighed?: { kg: number; quote?: ShipmentQuote }, how: BookingPaid = {}): Parcel {
    const parcel = this.require(parcelId);
    this.assertBookingHere(parcel, agentDid);
    if (!dropoffPhotoRef) throw refused('PHOTO_REQUIRED', said('refuse.parcel.aDropOffPhotoIsMandatory'));
    this.media.requireHeld(dropoffPhotoRef, agentDid, { type: 'parcel', id: parcelId }, 'dropoffPhotoRef'); // round 31 — before the cash is counted
    const { shop, weighedSize, weighedClass } = this.bookingTakeable(parcel, agentDid, weighed);
    // 2026-12-26 — booked with a carrier: sold by it now, at the price booked, in cash for it or paid to it straight. Refused, before
    // anything is written, where it takes no new parcels any more.
    const sale = parcel.carrierBooked ? this.bookedTripSold(parcel, parcel.carrierBooked, weighedSize ?? parcel.size, how, observedAt) : undefined;
    // 2026-11-21 — PAID ONLINE WHEN BOOKED (the payments plan, 5b): no cash, nothing charged to the shop. Weighed heavier than was
    // paid for, it is refused and the sender books again (P5-c, the owner: "the sender books again, not on the credit line"); weighed lighter or the same, the price paid stands.
    const online = parcel.paidOnline;
    if (online && weighed?.quote && weighed.quote.locked.gross > online.amount + 1e-9) {
      throw refused('INVALID_STATE', said('refuse.parcel.weighedAtKgKgItCosts', { kg: weighed.kg, amount: numberShown(online.amount.toFixed(2), online.amount, 2), currency: online.currency, weightKg: parcel.weightKg }));
    }
    const due = online || sale ? 0 : weighed?.quote ? weighed.quote.locked.gross : (parcel.shipmentCost ?? 0);
    // 2026-12-27 — paid by phone or QR code at this counter: put on the shop's balance as the price comes off it, below.
    const paid = how.paymentId && due > 0 ? this.paidAtThisCounter(how.paymentId, { agentDid, for: how.paidAs?.for ?? 'booked', ref: how.paidAs?.ref ?? parcelId, due }) : undefined;
    if (!online && !sale) {
      if (!paid && due > 0 && whenSeen(observedAt).receivedAt == null) this.refuseCash(agentDid, weighed?.quote?.currency ?? parcelCurrency(parcel));
      const gate = this.gate.canTransact(agentDid);
      if (!(paid ? gate.paidOk || gate.moneyOk : gate.moneyOk)) throw refused('WALLET_INSUFFICIENT', said('refuse.parcel.insufficientFundsToRemitThisParcel'));
      // 2026-11-21 — the cash a booking is taken in for runs on the shop's credit line, as a walk-up's does (the owner: "yes"):
      // the float and its credit cover the booking's price, asked before anything is written. It used to be the float alone.
      if (due > (paid?.amount ?? 0)) this.gate.requireCharge(agentDid, due - (paid?.amount ?? 0));
    }
    return this.bookingTakenIn(parcel, agentDid, dropoffPhotoRef, observedAt, weighed, { shop, weighedSize, weighedClass, sale, online, due, paid, asked: how.paymentId });
  }

  /** A booking of a person's, waiting to be handed in at this very shop. */
  private assertBookingHere(parcel: Parcel, agentDid: string): void {
    if (parcel.direction !== 'outbound' || !parcel.senderPhoneHash || parcel.vendorId) throw refused('INVALID_STATE', said('refuse.parcel.notAPreMintedPeerSend'));
    if (parcel.status !== 'Created') throw refused('INVALID_STATE', said('refuse.parcel.parcelIsStatusExpectedCreated', { status: codeSaid('parcel', parcel.status) }));
    if (parcel.originAgentDid !== agentDid) throw refused('WRONG_PUDO', said('refuse.parcel.dropOffOnlyAtTheShop'));
  }

  /** Whether this counter may take that booking in now, at what it weighs: asked by the take-in, and before a payment for it is. */
  private bookingTakeable(parcel: Parcel, agentDid: string, weighed: { kg: number } | undefined): { shop: Agent; weighedSize?: ParcelSize; weighedClass?: Parcel['cargoClass'] } {
    this.assertShopWithinCap(agentDid); // round 38 — a new shop's cap, before the cash is counted
    // 2026-11-13 — heavier than this shop's tools let it take now (they changed since the booking): refused, named (site tools, T3).
    const shop = this.agents.get(agentDid);
    assertSiteTakes({ name: shop.shopName, kind: 'shop' }, this.agents.toolsOf(shop).limits, weighed?.kg ?? parcel.weightKg);
    // Weighed heavier than the parcel network carries at all: refused, as at booking.
    const weighedSize = weighed ? classifySize({ ...(parcel.dimensionsCm ?? { l: 1, w: 1, h: 1 }), kg: weighed.kg }) : undefined;
    const weighedClass = weighed ? this.cargo.classify({ kg: weighed.kg, dimsCm: parcel.dimensionsCm ? [parcel.dimensionsCm.l, parcel.dimensionsCm.w, parcel.dimensionsCm.h] : undefined }) : undefined;
    if (weighedClass && this.cargo.dedicatedRequired(weighedClass)) throw refused('CARGO_REQUIRES_DEDICATED', said('refuse.parcel.weighedAtKgKgItIs', { kg: weighed!.kg, weighedClass }));
    this.assertShopDeclared(agentDid); // round 39 — its security declaration in force
    this.admitBooked(parcel, agentDid);
    this.assertRoomAtDropOff(parcel, agentDid); // 2026-11-05 — its place ran out, and there is no room now
    return { shop, ...(weighedSize ? { weighedSize } : {}), ...(weighedClass ? { weighedClass } : {}) };
  }

  /** Every check passed and its money asked: taken in, written, and paid. */
  private bookingTakenIn(
    parcel: Parcel,
    agentDid: string,
    dropoffPhotoRef: string,
    observedAt: string | undefined,
    weighed: { kg: number; quote?: ShipmentQuote } | undefined,
    { shop, weighedSize, weighedClass, sale, online, due, paid, asked }: { shop: Agent; weighedSize?: ParcelSize; weighedClass?: Parcel['cargoClass']; sale?: ParcelCarrier; online?: Parcel['paidOnline']; due: number; paid?: PaidAtCounter; asked?: string },
  ): Parcel {
    const parcelId = parcel.parcelId;
    // A same-shop parcel takes its shelf slot before anything is written (2026-11-05).
    const here = this.isSameShop(parcel);
    // 2026-11-13 — WEIGHED AT THE COUNTER on a scale that counts (T2): its weight sets the price, the booking kept beside it.
    // Paid online, the weight is kept and the price paid stands (it was refused above when heavier).
    const bookedAt = parcel.carrierBooked?.price ?? parcel.shipmentCost;
    if (weighed && (online || !weighed.quote)) {
      parcel.weighed = { kg: weighed.kg, at: new Date().toISOString(), by: agentDid, siteName: shop.shopName, bookedKg: parcel.weightKg, ...(bookedAt != null ? { bookedCost: bookedAt } : {}) };
      Object.assign(parcel, { weightKg: weighed.kg, size: weighedSize!, cargoClass: weighedClass! });
      parcel.weightSource = 'weighed';
    } else if (weighed?.quote) {
      const bookedKg = parcel.weightKg;
      const bookedCost = parcel.shipmentCost;
      Object.assign(parcel, peerSendPriceOf(weighed.quote), { weightKg: weighed.kg, size: weighedSize!, cargoClass: weighedClass! });
      parcel.weightSource = 'weighed';
      parcel.weighed = { kg: weighed.kg, at: new Date().toISOString(), by: agentDid, siteName: shop.shopName, bookedKg, ...(bookedCost != null ? { bookedCost } : {}) };
    } else {
      parcel.weightSource = parcel.weightSource ?? 'declared';
    }
    if (here) parcel.binSlot = this.shelf.assign(agentDid, parcelId, parcel.size);
    const step = this.stepAt(parcel, observedAt);
    if (!here) this.placeTakenIn(parcel, agentDid);
    this.holds?.use(parcelId);
    parcel.status = 'At_PUDO';
    parcel.acceptedAt = step.at;
    parcel.dropoffPhotoRef = dropoffPhotoRef;
    parcel.paidStatus = 'ParcelPaid'; // the sender paid the shop in cash, against the price locked at mint — or online, when booked
    if (sale) Object.assign(parcel, { carrier: sale, carrierPays: true });
    if (paid) parcel.paidAtCounter = paid;
    // 2026-11-20 — paid: its label is made now, for the counter to print and stick on (P4-e). Paid online, it was made then (5a).
    if (!online || !parcel.label) parcel.label = this.label(parcel, parcel.destAgentDid ? this.agents.find(parcel.destAgentDid)?.shopName : undefined);
    this.handTo(parcel, 'shop', agentDid, said('custodyNote.droppedOffAtCounter'), step);
    this.scan(parcel, 'At_PUDO', agentDid, online ? said('scanNote.dropOffPaidOnline') : sale?.paid === 'direct' ? said('scanNote.dropOffPaidCarrier') : paid ? said('scanNote.dropOffPaidCounter') : said('scanNote.dropOffCash'), step);
    // adopt(), not link(): the photo id came from the CLIENT — only a photo the acting shop owns and that
    // isn't attached elsewhere may bind here (S29/S33a media-laundering guard).
    this.media.adopt(dropoffPhotoRef, agentDid, { type: 'parcel', id: parcelId }, 'dropoff');
    if (paid) this.counterPay!.use(paid.paymentId, paid.amount, parcelId);
    // Its sender paid online after the counter asked for it: what was paid at the counter goes back.
    else if (asked) this.counterPay?.giveBack(asked, 'it was paid already');
    if (due > 0) this.gate.chargeShipping(agentDid, due, parcelId, parcel.shipmentTax, parcel.shipmentProvision); // remit the collected cash, tax and all (a 0-priced route charges nothing)
    // 2026-11-21 — paid online: what was held as the sender's becomes our income now, with its tax (5b).
    if (online) this.onlineTakenIn?.(parcel);
    const pay = this.takeInPayOf(agentDid, parcel);
    if (sale) {
      // The carrier that sold it owes the shop its take-in; its cash, where the shop took it, comes off that — as for a walk-up.
      this.desk?.sold(parcel, this.agents.countryOf(shop));
      if (this.gate.payLabour(agentDid, pay, parcelId, 'parcel', soldBy(parcel), 'take_in')) parcel.intakeLabour = pay;
      this.persist(parcel);
    } else {
      parcel.intakeLabour = pay;
      this.gate.payLabour(agentDid, pay, parcelId, 'parcel', parcel.sellerEntityId, 'take_in');
    }
    void this.events.publish(GlosEvent.Pudo.ParcelAccepted, { parcelId, agentDid, destZone: parcel.destZone, mode: online || sale || paid ? 'prepaid' : 'cash' }, { source: 'pudo' }).catch(() => undefined);
    if (here) this.shelveHere(parcel, agentDid, step, said('scanNote.droppedOffHere', { shelf: parcel.binSlot }));
    return parcel;
  }

  /**
   * 2026-11-21 — A BOOKING CALLED OFF BY ITS SENDER, BEFORE IT IS HANDED IN (the payments plan, 5c). The drop-off reminder always
   * said "you can also cancel it"; now the Send app can. The place held at the shop is given back; paid online, the money goes
   * back to the account that paid (BookingPayService). Once a shop has it, its counter calls it off, as before.
   */
  cancelByItsSender(parcelId: string, reader: Reader | string): Parcel {
    const parcel = this.require(parcelId);
    if (!isFor(this.senderOf(parcel), readerOf(reader))) throw refused('NOT_FOUND', said('refuse.parcel.noSuchParcel'));
    if (parcel.direction !== 'outbound' || !parcel.senderPhoneHash || parcel.vendorId) throw refused('INVALID_STATE', said('refuse.parcel.onlyABookingMadeInThe'));
    if (parcel.status === 'Voided') throw refused('INVALID_STATE', said('refuse.parcel.itIsCancelledAlready'));
    if (parcel.status !== 'Created') throw refused('INVALID_STATE', said('refuse.parcel.itWasHandedInAlreadyStatus', { status: codeSaid('parcel', parcel.status) }));
    return this.cancel(parcelId, 'sender', 'called off by its sender');
  }

  /**
   * 2026-12-13 — A BOOKED PARCEL REFUSED AT THE COUNTER (the counter reviewed by common practice). The shop it is booked to be
   * handed in at says why, from a list, with a photo of what it saw; "other" says it in a few words. Kept on the parcel; its
   * sender told (NotificationDispatcher), a store by its callback. Nothing is called off and no money moves: put right, it is
   * handed in again, or its sender cancels the booking. Every refusal is checked before anything is written.
   */
  refuseAtCounter(parcelId: string, agentDid: string, input: { reason: string; photoRef?: string; note?: string }, now: number = Date.now()): { parcelId: string; refusedAt: string; reason: CounterRefusalReason } {
    const parcel = this.require(parcelId);
    if (parcel.originAgentDid !== agentDid) throw refused('WRONG_PUDO', said('refuse.controller.thisParcelIsBookedForDrop'));
    if (parcel.status !== 'Created') throw refused('INVALID_STATE', said('refuse.parcel.refuseOnlyBeforeTakeIn', { status: codeSaid('parcel', parcel.status) }));
    const reason = COUNTER_REFUSAL_REASONS.find((r) => r === input.reason);
    if (!reason) throw refused('INVALID_INPUT', said('refuse.parcel.refuseReasonUnknown'), { field: 'reason' });
    const note = (input.note ?? '').trim().replace(/\s+/g, ' ').slice(0, 200) || undefined;
    if (reason === 'other' && !note) throw refused('FIELD_REQUIRED', said('refuse.parcel.refuseNoteNeeded'), { field: 'note' });
    if (!input.photoRef) throw refused('PHOTO_REQUIRED', said('refuse.parcel.refusePhotoNeeded'), { field: 'photoRef' });
    this.media.requireHeld(input.photoRef, agentDid, { type: 'parcel', id: parcel.parcelId }, 'photoRef');
    this.media.adopt(input.photoRef, agentDid, { type: 'parcel', id: parcel.parcelId }, 'dropoff');
    const refusedAt = new Date(now).toISOString();
    parcel.counterRefusals = [...(parcel.counterRefusals ?? []), { at: refusedAt, agentDid, reason, ...(note ? { note } : {}), photoRef: input.photoRef }].slice(-20);
    this.persist(parcel);
    void this.events.publish(GlosEvent.Pudo.ParcelRefusedAtCounter, { parcelId: parcel.parcelId, agentDid, reason, ...(note ? { note } : {}) }, { source: 'pudo' }).catch(() => undefined);
    return { parcelId: parcel.parcelId, refusedAt, reason };
  }

  /** 2026-11-21 — what gives a booking paid online back to the account that paid when it is called off (BookingPayService). */
  private onlineCalledOff?: (parcel: Parcel, why: string) => void;
  onCalledOffPaidOnline(fn: (parcel: Parcel, why: string) => void): void {
    this.onlineCalledOff = fn;
  }

  /** 2026-11-21 — what books a booking paid online as income once it is handed in (BookingPayService registers it). */
  private onlineTakenIn?: (parcel: Parcel) => void;
  onTakenInPaidOnline(fn: (parcel: Parcel) => void): void {
    this.onlineTakenIn = fn;
  }

  /**
   * 2026-11-21 — A SEND-APP BOOKING PAID ONLINE (the payments plan, 5a): Mollie confirmed what was asked, in the money asked for
   * (BookingPayService checks before this is called). Its label is made now, to print at home or show at the shop; nothing is
   * owed at the counter. Once only: a booking already paid, handed in, or ended is left as it is.
   */
  markPaidOnline(parcelId: string, paid: PaidOnline): Parcel {
    const parcel = this.require(parcelId);
    if (parcel.direction !== 'outbound' || !parcel.senderPhoneHash || parcel.vendorId) throw refused('INVALID_STATE', said('refuse.parcel.notABookingMadeInThe'));
    if (parcel.paidOnline) return parcel;
    if (parcel.status !== 'Created') throw refused('INVALID_STATE', said('refuse.parcel.parcelIsStatusABookingIs', { status: codeSaid('parcel', parcel.status) }));
    parcel.paidOnline = { ...paid };
    parcel.paidStatus = 'ParcelPaid';
    parcel.paymentMode = 'prepaid';
    parcel.label = this.label(parcel, parcel.destAgentDid ? this.agents.find(parcel.destAgentDid)?.shopName : undefined);
    this.parcels.set(parcel.parcelId, parcel);
    return parcel;
  }

  /** Origin PUDO scans the vendor's parcel in (Created → At_PUDO). Pre-paid: labour fee, no gate. */
  intakeInbound(parcelId: string, agentDid: string, papersInPouch = false, observedAt?: string, proof: { photoRef?: string; weighedKg?: number } = {}): Parcel {
    const parcel = this.require(parcelId);
    if (parcel.direction !== 'inbound') throw refused('NOT_INBOUND', said('refuse.parcel.notAnInboundParcel'));
    if (parcel.status !== 'Created') throw refused('INVALID_STATE', said('refuse.parcel.parcelIsStatusExpectedCreated', { status: codeSaid('parcel', parcel.status) }));
    if (parcel.paidStatus !== 'ParcelPaid') throw refused('SHIPMENT_NOT_PAID', said('refuse.parcel.shipmentIsNotPaidTheVendor'));
    if (parcel.originAgentDid !== agentDid) throw refused('WRONG_PUDO', said('refuse.parcel.intakeOnlyAtTheVendorSelected'));
    this.assertShopWithinCap(agentDid); // round 38 — a new shop's cap, before anything is written
    this.assertShopDeclared(agentDid); // round 39 — its security declaration in force
    // ROUND 13 — A PARCEL CROSSING A BORDER GOES WITH ITS PAPERS: the store prints the commercial invoice with the label, and
    // the shop looks for the copies in the pouch before it takes the parcel in. Without them it is held at the border.
    if (parcel.customs && !papersInPouch) {
      throw refused('FIELD_REQUIRED', said('refuse.parcel.thisParcelCrossesABorderLook'), { field: 'papersInPouch' });
    }
    // 2026-12-13 — the counter's photo of it as it was handed in (the counter reviewed by common practice): the shop's own, checked
    // before anything is written. Optional here, so a take-in kept on a phone with no signal by an older app still lands.
    if (proof.photoRef) this.media.requireHeld(proof.photoRef, agentDid, { type: 'parcel', id: parcel.parcelId }, 'dropoffPhotoRef');
    // …and on a scale that counts, its weight: a difference from what the store said is kept with it and the store told, as a hub
    // does (WeightCheckService). Nothing is re-priced after the fact (the owner, 2026-11-13).
    const counter = this.agents.get(agentDid);
    const weighedKg = proof.weighedKg != null && Number.isFinite(proof.weighedKg) && proof.weighedKg > 0 && proof.weighedKg <= 1000 && scaleCounts(counter.tools, this.agents.countryOf(counter), Date.now()) ? Math.round(proof.weighedKg * 100) / 100 : undefined;
    // 2026-11-05 — a store's order handed in at the shop its buyer collects from: its shelf slot before anything is
    // written, and on the shelf at once below. Such orders were already made (nothing refused them) and sat At_PUDO for
    // ever: no bus goes from a shop to itself.
    this.assertRoomAtDropOff(parcel, agentDid); // 2026-11-05 — its place ran out, and there is no room now
    const here = this.isSameShop(parcel);
    if (here) parcel.binSlot = this.shelf.assign(agentDid, parcelId, parcel.size);
    const step = this.stepAt(parcel, observedAt);
    if (parcel.customs) parcel.papersSeen = { at: step.at, by: agentDid };
    this.admitBooked(parcel, agentDid);
    if (!here) this.placeTakenIn(parcel, agentDid);
    this.holds?.use(parcelId);
    parcel.status = 'At_PUDO';
    parcel.acceptedAt = step.at;
    this.handTo(parcel, 'shop', agentDid, said('custodyNote.handedInAtCounter'), step);
    this.scan(parcel, 'At_PUDO', agentDid, said('scanNote.inboundIntake'), step);
    if (proof.photoRef) this.media.adopt(proof.photoRef, agentDid, { type: 'parcel', id: parcel.parcelId }, 'dropoff');
    if (weighedKg != null) {
      parcel.weighed = { kg: weighedKg, at: step.at, by: agentDid, siteName: counter.shopName };
      if (weightDiffers(parcel.weightKg, weighedKg)) {
        parcel.weightFound = { kg: weighedKg, at: step.at, by: agentDid, siteName: counter.shopName, saidKg: parcel.weightKg };
        this.weightFoundAtCounter?.(parcel.parcelId, parcel.weightFound);
      }
      this.persist(parcel);
    }
    const pay = this.takeInPayOf(agentDid, parcel);
    parcel.intakeLabour = pay;
    this.gate.payLabour(agentDid, pay, parcelId, 'parcel', parcel.sellerEntityId, 'take_in');
    void this.events.publish(GlosEvent.Pudo.ParcelAccepted, { parcelId, agentDid, destZone: parcel.destZone, mode: 'prepaid' }, { source: 'pudo' }).catch(() => undefined);
    if (here) this.shelveHere(parcel, agentDid, step, said('scanNote.handedInHere', { shelf: parcel.binSlot }));
    return parcel;
  }

  /**
   * Close a stranded parcel because it is going home instead.
   *
   * Deliberately NOT 'Delivered': nobody collected it, and writing one down as though somebody had would
   * put a lie in the very history a damage claim is judged against. Deliberately not 'Voided' either —
   * the shipment was performed, it did arrive; what failed afterwards is that nobody came for it.
   * 'Returned' is its own ending and it carries a pointer to the journey home, so the two parcels read as
   * one story rather than as an abandonment and an unexplained new shipment.
   */
  /**
   * The free collection window has run out.
   *
   * A change in TERMS, not in availability. The parcel is still on the shelf and still releases to
   * whoever holds the code — every guard on the release paths asks isCollectable() for exactly this
   * reason. What changes is that the shop starts being paid by the day and somebody owes for that.
   *
   * The transition lives here rather than in the service that decides WHEN, because this is the class
   * that owns a parcel's fields and its scan trail; putting the write anywhere else means a state change
   * that never reaches the timeline two people later have to argue over.
   */
  markUnclaimed(parcelId: string, at: number = Date.now()): Parcel {
    const parcel = this.require(parcelId);
    if (parcel.status !== 'Ready_For_Pickup') throw refused('INVALID_STATE', said('refuse.parcel.parcelIsStatusExpectedReadyFor', { status: codeSaid('parcel', parcel.status) }));
    parcel.status = 'Unclaimed';
    // 2026-12-14 — a meter already running (more time BOUGHT, reopenCollection) runs on: re-stamping it here dropped the
    // days of the bought window from what the shop is paid. Otherwise it starts now.
    const running = Boolean(parcel.unclaimedAt);
    parcel.unclaimedAt = parcel.unclaimedAt ?? new Date(at).toISOString();
    // The daily rate is fixed at the moment it starts to run: what is owed for these days does not move afterwards.
    if (!running || parcel.holdingFeePerDay == null) parcel.holdingFeePerDay = this.holdingRateNow(parcel).perDay;
    this.scan(parcel, 'Unclaimed', parcel.destAgentDid ?? 'network', said('scanNote.windowClosed'));
    return parcel;
  }

  /**
   * …and the way back: a receiver bought more time.
   *
   * Straight back to Ready_For_Pickup with a fresh readyAt, which is not a trick — somebody who has just
   * been granted a new window is inside a free one by definition. It matters that this is the SAME pair
   * of fields the ordinary path uses: the monitor flag, the uncollected reminder and the return sweep
   * all key off (status, readyAt), so all three resume correctly without knowing extensions exist.
   *
   * A chargeable extension keeps its holding clock running by re-stamping unclaimedAt to now, so the
   * meter restarts rather than compounding what was already owed.
   */
  reopenCollection(parcelId: string, at: number, chargeable: boolean, note: string | Said): Parcel {
    const parcel = this.require(parcelId);
    if (!isCollectable(parcel.status)) throw refused('INVALID_STATE', said('refuse.parcel.parcelIsStatusExpectedReadyFor', { status: codeSaid('parcel', parcel.status) }));
    parcel.status = 'Ready_For_Pickup';
    parcel.readyAt = new Date(at).toISOString();
    parcel.unclaimedAt = chargeable ? new Date(at).toISOString() : undefined;
    // More time bought today is bought at today's rate; time given free owes nothing at any rate.
    parcel.holdingFeePerDay = chargeable ? this.holdingRateNow(parcel).perDay : undefined;
    parcel.extensionsUsed = (parcel.extensionsUsed ?? 0) + 1;
    // 2026-12-14 — what the shop was owed up to now is settled before this is called (UnclaimedService.extend), so the
    // meter starts again from nothing: what was settled for the window before is not taken off the next one's days.
    parcel.holdingSettled = undefined;
    parcel.uncollectedRemindedAt = undefined; // a new window earns a new reminder
    // …and a new window is not silence: a later "no answer" is the next window's own, told again before it comes.
    parcel.noAnswerAt = undefined;
    parcel.noAnswerWarnedAt = undefined;
    this.scan(parcel, 'Ready_For_Pickup', 'receiver', note);
    return parcel;
  }

  /**
   * Write a note into a parcel's timeline without moving it.
   *
   * For the facts that are real and change no state: who was named to collect, that the receiver gave up
   * their claim, that somebody says they never ordered this. Persisting is the side effect that matters
   * — collaborating services mutate the live record and this is what flushes it.
   */
  annotate(parcelId: string, by: string, note: string | Said): Parcel {
    const parcel = this.require(parcelId);
    this.scan(parcel, parcel.status, by, note);
    return parcel;
  }

  /**
   * DECLARED LOST, by network staff after a search — never by a clock (pudo.types.ts ParcelLoss; the user, 2026-10-18).
   * Refused before a week without a scan (NOT_SEEN_H, the same window the search case opens on): until then the parcel
   * is late and the search is what is open. Who held it is not changed: the custody chain still says whose hands it was
   * last in, which is what the sender's damage claim report has to show. The report is made here, in the same act.
   */
  declareLost(parcelId: string, reason: string, now: number = Date.now()): Parcel {
    const parcel = this.require(parcelId);
    if (parcel.status === 'Lost') throw refused('INVALID_STATE', said('refuse.parcel.thisParcelIsAlreadyDeclaredLost'));
    if (!LOSABLE_STATUSES.has(parcel.status)) throw refused('INVALID_STATE', said('refuse.parcel.aParcelThatIsStatusIs', { status: codeSaid('parcel', parcel.status) }));
    const words = String(reason ?? '').trim().slice(0, 500);
    if (words.length < 10) throw refused('FIELD_REQUIRED', said('refuse.parcel.sayWhereYouLookedAndWhat'), { field: 'reason' });
    const lastSeenAt = parcel.scans[parcel.scans.length - 1]?.at ?? parcel.acceptedAt;
    const canFrom = new Date(lastSeenAt).getTime() + NOT_SEEN_H * 3_600_000;
    if (now < canFrom) {
      throw refused('INVALID_STATE', said('refuse.parcel.lastScannedLastSeenAParcelIs', { lastSeen: dayShown(lastSeenAt.slice(0, 10), lastSeenAt.slice(0, 10)), days: NOT_SEEN_H / 24 }), { lastSeenAt, from: new Date(canFrom).toISOString() });
    }
    parcel.lost = { declaredAt: new Date(now).toISOString(), reason: words, fromStatus: parcel.status, lastSeenAt };
    parcel.status = 'Lost';
    this.scan(parcel, 'Lost', 'SeeBuyGet', said('scanNote.declaredLost', { words }));
    this.makeReport(parcel);
    void this.events.publish(GlosEvent.Pudo.ParcelLost, { parcelId: parcel.parcelId, reason: words, vendorId: parcel.vendorId, externalOrderId: parcel.externalOrderId }, { source: 'pudo' }).catch(() => undefined);
    return parcel;
  }

  /** Found again, as staff were told: it carries on from the step it was lost at, and the sender is told. */
  foundAgain(parcelId: string, note: string): Parcel {
    const parcel = this.require(parcelId);
    if (parcel.status !== 'Lost' || !parcel.lost) throw refused('INVALID_STATE', said('refuse.parcel.parcelIsStatusNotLost', { status: codeSaid('parcel', parcel.status) }));
    const words = String(note ?? '').trim().slice(0, 300);
    if (words.length < 3) throw refused('FIELD_REQUIRED', said('refuse.parcel.sayWhereItTurnedUpAnd'), { field: 'note' });
    this.markFound(parcel, words);
    return parcel;
  }

  private markFound(parcel: Parcel, note: string | Said): void {
    const words = noteText(note);
    // 2026-12-09 — where the server wrote it (found in a bag), its phrase beside the English: each reader told it in theirs (C2).
    parcel.lost = { ...parcel.lost!, foundAt: new Date().toISOString(), foundNote: words, ...(typeof note === 'string' ? {} : { foundNoteSaid: note }) };
    parcel.status = parcel.lost.fromStatus;
    this.scan(parcel, parcel.status, 'SeeBuyGet', said('scanNote.foundAgain', { note }));
    void this.events.publish(GlosEvent.Pudo.ParcelFound, { parcelId: parcel.parcelId, note: words, vendorId: parcel.vendorId, externalOrderId: parcel.externalOrderId }, { source: 'pudo' }).catch(() => undefined);
  }

  /**
   * Round 35 — HELD UNDER THE TAMPER PROTOCOL (tamper.service.ts): it changes hands with nobody — not bagged, sorted,
   * handed to a driver, received, handed out, voided or sent back — until operations releases it. Said with what was
   * found and where, and what to do meanwhile.
   */
  refuseIfHeld(parcel: Parcel): void {
    // 2026-11-18 — under customs control at its arrival warehouse (parcels across a border, step 2c): nowhere until customs
    // releases it, or until what customs asks is paid.
    if (inCustoms(parcel)) {
      const b = parcel.border!;
      const c = b.clearance;
      const why = c?.outcome === 'held'
        ? said('refuse.parcel.customsWhy.held', { amount: c.amount === undefined ? undefined : numberShown(c.amount.toFixed(2), c.amount, 2), currency: c.currency, reference: c.reference })
        : said('refuse.parcel.customsWhy.undecided');
      throw refused('UNIT_HELD', said('refuse.parcel.parcelParcelIdIsUnderCustomsControl', { parcelId: parcel.parcelId, arrivalName: b.arrival.name, why }), { parcelId: parcel.parcelId, customs: true });
    }
    if (!parcel.held) return;
    throw refused('UNIT_HELD', said('refuse.parcel.parcelParcelIdIsHeldFindingWhere', { parcelId: parcel.parcelId, finding: findingSaid(parcel.held.finding), where: whereSaid(parcel.held.where), since: dayShown(parcel.held.since.slice(0, 10), parcel.held.since.slice(0, 10)) }), { exceptionId: parcel.held.exceptionId, parcelId: parcel.parcelId });
  }

  /**
   * 2026-11-18 — A PARCEL ABROAD AT THE HUB IT LEAVES FROM (step 2c): it goes with the route's carrier, never in a bag for one of
   * our drivers — refused by name wherever it would be bagged or sorted there.
   */
  refuseIfForCarrier(parcel: Parcel, hubId: string): void {
    const b = parcel.border;
    if (!b || b.handed || b.departure.mdpId !== hubId) return;
    throw refused('SET_ASIDE', said('refuse.parcel.parcelIdGoesAbroadFromHereWith', { parcelId: parcel.parcelId, carrierName: b.carrier.name }), { parcelId: parcel.parcelId, abroad: true });
  }

  /**
   * 2026-11-18 — HANDED TO THE ROUTE'S CARRIER at its departure hub (the plan "Parcels across a border", step 2c): the forwarder
   * or haulier takes it on the route's own leg, under its reference — one consignment, so one carrier. Only parcels abroad on
   * this hub's floor, leaving from here, not in a bag, not handed already and not held: every one asked first, then all written.
   */
  handToRouteCarrier(parcelIds: string[], hub: { mdpId: string; name: string }, reference: string, now: number = Date.now()): Parcel[] {
    const ref = String(reference ?? '').trim();
    if (ref.length < 3) throw refused('FIELD_REQUIRED', said('refuse.parcel.theCarrierSReferenceForThem'), { field: 'reference' });
    const parcels = [...new Set(parcelIds.map((id) => String(id).trim().toUpperCase()))].map((id) => this.require(id));
    if (!parcels.length) throw refused('FIELD_REQUIRED', said('refuse.parcel.whichParcelsNoneWasGiven'), { field: 'parcelIds' });
    for (const p of parcels) {
      this.refuseIfLost(p);
      this.refuseIfHeld(p);
      const b = p.border;
      if (!b) throw refused('INVALID_STATE', said('refuse.parcel.parcelIdIsNotBookedAbroadSort', { parcelId: p.parcelId }));
      if (b.departure.mdpId !== hub.mdpId) throw refused('WRONG_PUDO', said('refuse.parcel.parcelIdLeavesFromDepartureNameNotFrom', { parcelId: p.parcelId, departureName: b.departure.name, hubName: hub.name }));
      if (b.handed) throw refused('INVALID_STATE', said('refuse.parcel.parcelIdWasHandedToCarrierNameAlready', { parcelId: p.parcelId, carrierName: b.carrier.name, reference: b.handed.reference }));
      if (p.status !== 'At_MDP' || p.atMdpId !== hub.mdpId) throw refused('INVALID_STATE', said('refuse.parcel.parcelIdIsNotOnHubNameS', { parcelId: p.parcelId, hubName: hub.name, status: codeSaid('parcel', p.status) }));
      if (p.toteId) throw refused('INVALID_STATE', said('refuse.parcel.parcelIdIsInABagTake', { parcelId: p.parcelId }));
    }
    if (new Set(parcels.map((p) => p.border!.carrier.entityId)).size > 1) throw refused('INVALID_INPUT', said('refuse.parcel.theseParcelsGoWithDifferentCarriers'), { field: 'parcelIds' });
    const step: Step = { at: new Date(now).toISOString() };
    for (const p of parcels) {
      const b = p.border!;
      const note = said('scanNote.handedToCarrier', { carrier: b.carrier.name, reference: ref });
      b.handed = { at: step.at, by: hub.name, reference: ref };
      p.status = 'On_Bus';
      // The carrier is no driver of ours: the badge of the last one who carried it is not who has it now.
      p.driverBadgeId = undefined;
      if (!p.handedToBusAt) p.handedToBusAt = step.at;
      this.handTo(p, 'carrier', b.carrier.name, note, step);
      this.scan(p, 'On_Bus', hub.name, note, step);
      this.parcels.set(p.parcelId, p);
    }
    return parcels;
  }

  /**
   * 2026-11-18 — RECEIVED FROM THE ROUTE'S CARRIER at the arrival airport's customs warehouse (step 2c): the warehouse answers for
   * it from here, and it stays under customs control — on no path out — until customs releases it, or it is held and paid.
   */
  receiveFromRouteCarrier(parcelId: string, hub: { mdpId: string; name: string }, now: number = Date.now()): Parcel {
    const p = this.require(String(parcelId).trim().toUpperCase());
    this.refuseIfLost(p);
    const b = p.border;
    if (!b) throw refused('INVALID_STATE', said('refuse.parcel.parcelIdIsNotAParcelFrom', { parcelId: p.parcelId }));
    if (b.arrival.mdpId !== hub.mdpId) throw refused('WRONG_PUDO', said('refuse.parcel.parcelIdArrivesAtArrivalNameNotAt', { parcelId: p.parcelId, arrivalName: b.arrival.name, hubName: hub.name }));
    if (b.arrived) throw refused('INVALID_STATE', said('refuse.parcel.parcelIdWasReceivedHereAlready', { parcelId: p.parcelId }));
    if (!b.handed) throw refused('INVALID_STATE', said('refuse.parcel.parcelIdWasNeverHandedToCarrierName', { parcelId: p.parcelId, carrierName: b.carrier.name }));
    this.refuseIfHeld(p); // a tamper hold found on the way: set apart, not received
    const step: Step = { at: new Date(now).toISOString() };
    const note = said('scanNote.receivedUnderCustoms', { carrier: b.carrier.name });
    b.arrived = { at: step.at, by: hub.name };
    p.status = 'At_MDP';
    p.atMdpId = hub.mdpId;
    p.toteId = undefined;
    this.handTo(p, 'hub', hub.name, note, step);
    this.scan(p, 'At_MDP', hub.name, note, step);
    this.routeKeeper?.arrived(p, hub.mdpId, hub.name);
    this.parcels.set(p.parcelId, p);
    return p;
  }

  /**
   * 2026-11-18 — WHAT CUSTOMS DECIDED, as the warehouse records it (step 2c): released — it goes on as any parcel on the floor —
   * or held, with what customs asks to be paid, in the arrival country's money, and customs' reference; then it leaves only
   * once that is paid (step 3). Recorded once: customs' decision stands.
   */
  recordClearance(
    parcelId: string,
    // 2026-11-19 — the warehouse hub, or the clearing agent of its arrival country (step 4): who says what customs decided.
    hub: { mdpId: string; name: string } | { country: string; name: string; entityId?: string },
    input: { outcome: 'released' | 'held'; amount?: number; reference?: string },
    now: number = Date.now(),
    // 2026-11-19 — step 3: what the receiver owes us, worked out by the controller (the arrival company prices the last leg), and
    // who a held parcel's duty is paid to (D17).
    owed: { due?: NonNullable<ParcelBorder['due']>; payee?: string } = {},
  ): Parcel {
    const p = this.require(String(parcelId).trim().toUpperCase());
    const b = p.border;
    if (!b || !clearsHere(b, hub)) throw refused('WRONG_PUDO', said('refuse.parcel.parcelIdDoesNotClearCustomsAt', { parcelId: p.parcelId, hubName: hub.name }));
    if (!b.arrived) throw refused('INVALID_STATE', said('refuse.parcel.parcelIdHasNotBeenReceivedAt', { parcelId: p.parcelId, arrivalName: b.arrival.name, carrierName: b.carrier.name }));
    if (b.clearance) throw refused('INVALID_STATE', said('refuse.parcel.customsDecisionOnParcelIdWasRecorded', { parcelId: p.parcelId, outcome: said(b.clearance.outcome === 'held' ? 'refuse.parcel.customsOutcome.held' : 'refuse.parcel.customsOutcome.released'), when: momentShown(b.clearance.at.slice(0, 16).replace('T', ' '), b.clearance.at) }));
    const at = new Date(now).toISOString();
    const reference = input.reference?.trim() || undefined;
    let note: Said;
    if (input.outcome === 'held') {
      const amount = Math.round(Number(input.amount) * 100) / 100;
      if (!(amount > 0)) throw refused('FIELD_REQUIRED', said('refuse.parcel.whatCustomsAsksToBePaid'), { field: 'amount' });
      if (!reference || reference.length < 3) throw refused('FIELD_REQUIRED', said('refuse.parcel.customsReferenceForItIsNeeded'), { field: 'reference' });
      const currency = currencyForJurisdiction(b.to);
      const payBy = new Date(now + BORDER_HOLD_DAYS * 86_400_000).toISOString();
      b.clearance = { outcome: 'held', at, by: hub.name, ...agentOf(hub), amount, currency, reference, ...(owed.payee ? { payee: owed.payee } : {}), payBy };
      const toPay = { amount: moneyShown(`${amount.toFixed(2)} ${currency}`, amount, currency), day: dayShown(payBy.slice(0, 10), payBy.slice(0, 10)), reference };
      note = owed.payee ? said('scanNote.heldByCustomsTo', { ...toPay, payee: owed.payee }) : said('scanNote.heldByCustoms', toPay);
    } else {
      b.clearance = { outcome: 'released', at, by: hub.name, ...agentOf(hub), ...(reference ? { reference } : {}) };
      note = reference ? said('scanNote.releasedByCustomsRef', { reference }) : said('scanNote.releasedByCustoms');
    }
    // Paid when it is collected (D12, D18), the one way a parcel is paid at its shop: the float asked before the code, the cash
    // charged to it at the release (pickup).
    if (owed.due) {
      b.due = owed.due;
      p.payAtCollection = { amount: owed.due.total, currency: owed.due.currency, tax: owed.due.tax, provision: owed.due.provision };
    }
    this.scan(p, p.status, hub.name, note, { at });
    this.parcels.set(p.parcelId, p);
    void this.events.publish(GlosEvent.Pudo.ParcelCustomsDecided, { parcelId: p.parcelId, step: input.outcome }, { source: 'pudo' }).catch(() => undefined);
    return p;
  }

  /**
   * 2026-11-19 — A HELD PARCEL'S DUTY PAID, AND CUSTOMS RELEASED IT (step 3; D17: the receiver pays the clearing agent directly,
   * nothing of it through us): the warehouse says so, and it goes on as any parcel on the floor. Once.
   */
  confirmDutyPaid(parcelId: string, hub: { mdpId: string; name: string } | { country: string; name: string }, now: number = Date.now()): Parcel {
    const p = this.require(String(parcelId).trim().toUpperCase());
    const b = p.border;
    if (!b || !clearsHere(b, hub)) throw refused('WRONG_PUDO', said('refuse.parcel.parcelIdDoesNotClearCustomsAt', { parcelId: p.parcelId, hubName: hub.name }));
    if (b.clearance?.outcome !== 'held') throw refused('INVALID_STATE', said('refuse.parcel.parcelIdIsNotHeldByCustoms', { parcelId: p.parcelId }));
    if (b.clearance.paidAt) throw refused('INVALID_STATE', said('refuse.parcel.parcelIdWasSaidPaidAlreadyWhen', { parcelId: p.parcelId, when: momentShown(b.clearance.paidAt.slice(0, 16).replace('T', ' '), b.clearance.paidAt) }));
    const at = new Date(now).toISOString();
    b.clearance.paidAt = at;
    b.clearance.paidBy = hub.name;
    this.scan(p, p.status, hub.name, b.clearance.reference ? said('scanNote.dutyPaidRef', { reference: b.clearance.reference }) : said('scanNote.dutyPaid'), { at });
    this.parcels.set(p.parcelId, p);
    void this.events.publish(GlosEvent.Pudo.ParcelCustomsDecided, { parcelId: p.parcelId, step: 'paid' }, { source: 'pudo' }).catch(() => undefined);
    return p;
  }

  /**
   * 2026-11-19 — WHAT ITS SENDER CHOOSES FOR A HELD PARCEL NOT PAID IN TIME (D19, D20). Someone else in the destination country
   * takes it — once: the receiver is now them, the release code is made again (the old one opens nothing), they have the days to
   * pay customs again, and at their shop they pay, besides our clearance fee and the last leg, the warehouse days and the extra
   * handling (`extra`, worked out by the controller). Or it is given up: the warehouse hands it to customs to dispose of. Only its
   * sender, only after the day has passed, and once each. Asked before anything is written.
   */
  decideLapsed(parcelId: string, reader: Reader | string, input: { choice: 'someone_else'; receiverMobile: string } | { choice: 'give_up' }, extra?: { storage: number; handling: number }, now: number = Date.now()): Parcel {
    const p = this.require(String(parcelId).trim().toUpperCase());
    if (!isFor(this.senderOf(p), readerOf(reader))) throw refused('NOT_FOUND', said('refuse.parcel.noSuchParcel'));
    const c = p.border?.clearance;
    if (!c || c.outcome !== 'held' || c.paidAt || c.disposedAt || !c.lapsedAt) throw refused('INVALID_STATE', said('refuse.parcel.parcelIdIsNotAHeldParcel', { parcelId: p.parcelId }));
    if (c.decision?.choice === 'give_up') throw refused('INVALID_STATE', said('refuse.parcel.parcelIdWasGivenUpAlready', { parcelId: p.parcelId }));
    const at = new Date(now).toISOString();
    if (input.choice === 'give_up') {
      c.decision = { choice: 'give_up', at };
      this.scan(p, p.status, 'sender', said('scanNote.givenUpWarehouse'), { at });
    } else {
      if (c.decision?.choice === 'someone_else') throw refused('INVALID_STATE', said('refuse.parcel.someoneElseWasNamedForParcelId', { parcelId: p.parcelId }));
      const hash = hashPhone(input.receiverMobile);
      if (!hash) throw refused('INVALID_INPUT', said('refuse.parcel.theNewReceiverSPhoneNumber'), { field: 'receiverMobile' });
      if (hash === p.receiverPhoneHash || hash === p.senderPhoneHash) throw refused('INVALID_INPUT', said('refuse.parcel.someoneElseNotTheReceiverIt'), { field: 'receiverMobile' });
      c.decision = { choice: 'someone_else', at };
      delete c.lapsedAt;
      c.payBy = new Date(now + BORDER_HOLD_DAYS * 86_400_000).toISOString();
      p.receiverMobile = input.receiverMobile.trim();
      p.receiverPhoneHash = hash;
      // The account of the new number, where there is one — the side is the new receiver's from now (it only ever adds).
      const kept = this.keptBy.get(p.parcelId) ?? {};
      const account = this.accountAt(hash);
      this.keptBy.set(p.parcelId, { ...(kept.sender ? { sender: kept.sender } : {}), ...(account ? { receiver: account } : {}) });
      this.keptNote(p.parcelId, { receiver: account });
      // A new code: the one the first receiver was given opens nothing.
      let otp = releaseOtp();
      while (otp === p.otp) otp = releaseOtp();
      p.otp = otp;
      p.otpAttempts = 0;
      delete p.otpLockedAt;
      if (p.border!.due) {
        const d = p.border!.due;
        const storage = Math.round((extra?.storage ?? 0) * 100) / 100;
        const handling = Math.round((extra?.handling ?? 0) * 100) / 100;
        d.storage = storage;
        d.handling = handling;
        d.total = Math.round((d.fee + d.lastLeg + storage + handling) * 100) / 100;
        p.payAtCollection = { amount: d.total, currency: d.currency, tax: d.tax, provision: d.provision };
      }
      this.scan(p, p.status, 'sender', said('scanNote.someoneElseNamed', { days: BORDER_HOLD_DAYS }), { at });
    }
    this.parcels.set(p.parcelId, p);
    void this.events.publish(GlosEvent.Pudo.ParcelCustomsDecided, { parcelId: p.parcelId, step: input.choice === 'give_up' ? 'given_up' : 'someone_else' }, { source: 'pudo' }).catch(() => undefined);
    return p;
  }

  /**
   * 2026-11-19 — GIVEN UP, HANDED TO CUSTOMS (D19): the warehouse hands a parcel its sender gave up to customs to dispose of. It is
   * no longer ours: the chain ends with customs, and the parcel with it.
   */
  handToCustomsForDisposal(parcelId: string, hub: { mdpId: string; name: string }, now: number = Date.now()): Parcel {
    const p = this.require(String(parcelId).trim().toUpperCase());
    const b = p.border;
    if (!b || b.arrival.mdpId !== hub.mdpId) throw refused('WRONG_PUDO', said('refuse.parcel.parcelIdDoesNotClearCustomsAt', { parcelId: p.parcelId, hubName: hub.name }));
    if (b.clearance?.decision?.choice !== 'give_up') throw refused('INVALID_STATE', said('refuse.parcel.parcelIdWasNotGivenUpBy', { parcelId: p.parcelId }));
    if (b.clearance.disposedAt) throw refused('INVALID_STATE', said('refuse.parcel.parcelIdWasHandedToCustomsAlready', { parcelId: p.parcelId }));
    if (p.status !== 'At_MDP' || p.atMdpId !== hub.mdpId) throw refused('INVALID_STATE', said('refuse.parcel.parcelIdIsNotOnHubNameS2', { parcelId: p.parcelId, hubName: hub.name }));
    const step: Step = { at: new Date(now).toISOString() };
    const note = said('scanNote.givenUpAirport', { airport: b.arrival.airport });
    b.clearance.disposedAt = step.at;
    this.handTo(p, 'customs', `customs at ${b.arrival.airport}`, note, step);
    this.endCustody(p);
    p.status = 'Voided';
    delete p.payAtCollection;
    this.scan(p, 'Voided', hub.name, note, step);
    this.media.anchorParcelTerminal(p.parcelId);
    this.parcels.set(p.parcelId, p);
    return p;
  }

  /**
   * 2026-11-19 — NOT PAID IN TIME (step 3; D5: "14 days from arrival, then back to the sender at the sender's cost"): a held
   * parcel whose day to pay has passed is marked so, once, and its sender asked what is done with it — the sender decides and
   * pays the way back, as with refused goods. It stays under customs control meanwhile.
   */
  lapseUnpaidHolds(now: number = Date.now()): string[] {
    const lapsed: string[] = [];
    for (const p of this.list()) {
      const c = p.border?.clearance;
      if (c?.outcome !== 'held' || c.paidAt || c.lapsedAt || !c.payBy || Date.parse(c.payBy) > now) continue;
      c.lapsedAt = new Date(now).toISOString();
      this.scan(p, p.status, 'system', said('scanNote.notPaidBy', { day: dayShown(c.payBy.slice(0, 10), c.payBy.slice(0, 10)) }), { at: c.lapsedAt });
      this.parcels.set(p.parcelId, p);
      lapsed.push(p.parcelId);
      void this.events.publish(GlosEvent.Pudo.ParcelCustomsDecided, { parcelId: p.parcelId, step: 'lapsed' }, { source: 'pudo' }).catch(() => undefined);
    }
    return lapsed;
  }

  /** 2026-11-19 — the parcels into these countries a clearing agent has to act on (step 4): coming from abroad, or under customs control. */
  abroadInto(countries: string[]): Parcel[] {
    if (!countries.length) return [];
    return this.list().filter((p) => {
      const b = p.border;
      return Boolean(b && countries.includes(b.to) && b.handed && (!b.arrived || inCustoms(p)));
    });
  }

  /** 2026-12-12 — the parcels whose customs decision this clearing agent's company recorded: what its record counts (part 8). */
  clearedByAgent(entityId: string): Parcel[] {
    return this.list().filter((p) => p.border?.clearance?.byEntityId === entityId);
  }

  /** 2026-11-18 — the parcels abroad a hub has to act on (step 2c): to hand to a carrier, coming from one, under customs control. */
  abroadAt(mdpId: string): Parcel[] {
    return this.list().filter((p) => {
      const b = p.border;
      if (!b) return false;
      if (b.departure.mdpId === mdpId && !b.handed) return p.status === 'At_MDP' && p.atMdpId === mdpId;
      return b.arrival.mdpId === mdpId && Boolean(b.handed) && (!b.arrived || inCustoms(p));
    });
  }

  /** Held where it is, with a line on its record: it was set apart, and operations told. */
  hold(parcelId: string, hold: UnitHold, by: string): Parcel {
    const parcel = this.require(parcelId);
    parcel.held = hold;
    parcel.toteId = undefined;
    this.scan(parcel, parcel.status, by, said('scanNote.heldFinding', { finding: findingSaid(hold.finding) }));
    return parcel;
  }

  /** Released by operations, with the reason on its record: it may change hands again. */
  unhold(parcelId: string, by: string, reason: string): Parcel {
    const parcel = this.require(parcelId);
    delete parcel.held;
    this.scan(parcel, parcel.status, by, said('scanNote.releasedByOps', { reason }));
    return parcel;
  }

  /** A lost parcel scanned at a counter has turned up: said plainly, and kept where it is until staff mark it found. */
  private refuseIfLost(parcel: Parcel): void {
    if (parcel.status !== 'Lost') return;
    throw refused('PARCEL_LOST', said('refuse.parcel.thisParcelWasDeclaredLostOn', { day: parcel.lost ? dayShown(parcel.lost.declaredAt.slice(0, 10), parcel.lost.declaredAt.slice(0, 10)) : said('refuse.parcel.anEarlierDay') }), { declaredAt: parcel.lost?.declaredAt });
  }

  closeAsReturned(parcelId: string, returnParcelId: string): Parcel {
    const parcel = this.require(parcelId);
    this.refuseIfHeld(parcel);
    // Unclaimed is the ordinary input: a store is only asked about a return once the window has closed.
    if (!isCollectable(parcel.status)) throw refused('INVALID_STATE', said('refuse.parcel.parcelIsStatusExpectedReadyFor', { status: codeSaid('parcel', parcel.status) }));
    parcel.status = 'Returned';
    parcel.returnParcelId = returnParcelId;
    this.scan(parcel, 'Returned', parcel.destAgentDid ?? 'network', said('scanNote.uncollectedReturning', { parcel: returnParcelId }));
    this.parcels.set(parcel.parcelId, parcel);
    return parcel;
  }

  /** Destination PUDO shelves an arrived parcel in a chaos-shelf slot → Ready_For_Pickup + buyer notified. */
  shelve(parcelId: string, agentDid: string, binId?: string): { parcelId: string; binSlot: string; status: string } {
    const parcel = this.require(parcelId);
    this.refuseIfLost(parcel);
    this.refuseIfHeld(parcel);
    if (parcel.status !== 'On_Bus') throw refused('INVALID_STATE', said('refuse.parcel.parcelIsStatusExpectedOnBus', { status: codeSaid('parcel', parcel.status) }));
    if (parcel.destAgentDid && parcel.destAgentDid !== agentDid) throw refused('WRONG_PUDO', said('refuse.parcel.shelveOnlyAtTheBuyerSelected'));
    // The slot before anything is written, as in arrive(): a full shelf leaves the record exactly as it was.
    parcel.binSlot = this.shelf.assign(agentDid, parcelId, parcel.size); // chaos-shelf slot from the grid (binId hint ignored; small parcels may bundle)
    parcel.destAgentDid = agentDid;
    void binId;
    parcel.status = 'Ready_For_Pickup';
    // The collection code becomes live at this moment — start its attempt budget clean, exactly as
    // arrive() does for the peer-send OTP (a counter carried over from an earlier leg would burn a
    // parcel that nobody has yet tried to collect).
    parcel.otpAttempts = 0;
    parcel.otpLockedAt = undefined;
    this.stampLastLeg(parcel); // 2026-12-20 — the vehicle of the leg ending here, before the hand-over closes it
    this.handTo(parcel, 'shop', agentDid, said('custodyNote.shelvedAtCollectionPoint'));
    this.routeKeeper?.arrived(parcel, agentDid, agentDid); // 2026-11-06 — never refused: kept, and planned on from here
    parcel.readyAt = new Date().toISOString(); // when the wait began — see Parcel.readyAt
    this.payShelving(agentDid, parcel); // see arrive()
    this.scan(parcel, 'Ready_For_Pickup', agentDid, said('scanNote.shelvedBin', { shelf: parcel.binSlot }));
    void this.events.publish(GlosEvent.Pudo.ParcelReadyForPickup, { parcelId, destAgentDid: agentDid, collectionCode: parcel.collectionCode, binSlot: parcel.binSlot, vendorId: parcel.vendorId, externalOrderId: parcel.externalOrderId }, { source: 'pudo' }).catch(() => undefined);
    return { parcelId, binSlot: parcel.binSlot, status: parcel.status };
  }

  /**
   * Buyer presents the collection QR → resolve the parcel + shelf slot, opening the handover screen.
   * A burned code opens nothing: the counter learns at the lookup that this parcel needs a reissue,
   * rather than being walked to the confirm step only to be refused there.
   */
  collect(collectionCode: string, agentDid: string): { parcel: Parcel; binSlot?: string; holdingOwed?: number; currency?: string; checkName?: string; payAtCollection?: { amount: number; currency: string } } {
    const parcel = [...this.parcels.values()].find(
      (p) => (p.collectionCode === collectionCode || p.collectProxy?.code === collectionCode) && p.destAgentDid === agentDid && isCollectable(p.status),
    );
    if (!parcel) throw refused('NOT_FOUND', said('refuse.parcel.noParcelAwaitingCollectionForThat'));
    // Said at the lookup, before the customer is handed anything.
    this.refuseIfHeld(parcel);
    if (parcel.otpLockedAt) throw refused('CODE_LOCKED', said('refuse.parcel.tooManyWrongCodesAskThe'));
    // What is owed comes back with the LOOKUP, not with the release. A shopkeeper who discovers a charge
    // only after the customer has the box in their hands has to ask for money back, which is the one
    // conversation across a counter that nobody wins.
    // In this shop's own money, said beside the figure: the receiver pays it here, and the shop keeps it (the user,
    // 2026-10-25 — a counter may be handed a parcel another country's company sold).
    const holding = this.holdingOwed(parcel);
    // 2026-11-15 — the code was emailed: the counter is told whose name to check before it hands it over (plan R3).
    const checkName = parcel.codeEmailedAt && parcel.receiverName && parcel.collectionCode === collectionCode ? parcel.receiverName : undefined;
    // 2026-12-14 — and what is paid here as it is collected (its way back, or clearance and the last leg), as the 4-digit
    // release says it: before, a parcel collected by a code was handed over without it being asked.
    const due = parcel.payAtCollection && !parcel.payAtCollection.paidAt ? parcel.payAtCollection : undefined;
    return {
      parcel,
      binSlot: parcel.binSlot,
      ...(holding.amount > 0 ? { holdingOwed: holding.amount, currency: holding.currency } : {}),
      ...(checkName ? { checkName } : {}),
      ...(due ? { payAtCollection: dueShown(parcel)! } : {}),
    };
  }

  /**
   * Buyer confirms the parcel is correct → Delivered, transaction closed. Pays the pickup labour fee.
   *
   * The collection code is the whole custody check on an inbound parcel, so it is counted and burned
   * exactly like the peer-send OTP in pickup() — the two release paths now fail the same way. Before
   * this, a wrong code could be retried forever; the code is no longer printed on the parcel, so
   * getting it wrong repeatedly is someone guessing.
   */
  collectConfirm(parcelId: string, agentDid: string, collectionCode: string, deliveredPhotoRef?: string, nameChecked?: boolean, paymentId?: string): Parcel {
    const parcel = this.require(parcelId);
    this.refuseIfLost(parcel);
    this.refuseIfHeld(parcel);
    this.refuseIfSaleOpen(parcel);
    if (!isCollectable(parcel.status)) throw refused('INVALID_STATE', said('refuse.parcel.parcelIsStatusExpectedReadyFor', { status: codeSaid('parcel', parcel.status) }));
    if (parcel.destAgentDid !== agentDid) throw refused('WRONG_PUDO', said('refuse.parcel.releaseOnlyAtTheDestinationPudo'));
    if (parcel.otpLockedAt) throw refused('CODE_LOCKED', said('refuse.parcel.tooManyWrongCodesAskThe'));
    // 2026-11-05 — SAME-SHOP COLLECTION IS HANDED OVER WITH A PHOTO (the owner: "code + photo of the collector"). In a
    // two-shop parcel the shop that saw the code at take-in never holds the parcel at collection; here it is the same
    // counter, so a collection it records must carry evidence the receiver can dispute. Refused before a code is counted.
    if (this.isSameShop(parcel) && !deliveredPhotoRef) throw refused('PHOTO_REQUIRED', said('refuse.parcel.takenInHereAndCollectedHere'));
    if (deliveredPhotoRef) this.media.requireHeld(deliveredPhotoRef, agentDid, { type: 'parcel', id: parcelId }, 'deliveredPhotoRef');
    // 2026-12-14 — MONEY TAKEN AT COLLECTION, whichever code opens it (found writing the lesson on returns): as pickup() asks it.
    const money = this.collectionMoney(parcel, agentDid, paymentId);
    const supplied = (collectionCode || '').trim();
    // EITHER code opens it: the receiver's own, or the one held by somebody they named. Nominating a
    // neighbour to collect does not stop you collecting it yourself, and the shop still learns neither.
    const byProxy = !!parcel.collectProxy && parcel.collectProxy.code === supplied;
    // 2026-11-15 — the code was emailed (plan R3): whoever holds the email holds the code, so the name on their ID is checked
    // too. Refused before a try is counted; somebody the receiver named collects with their own code, as before.
    if (parcel.codeEmailedAt && parcel.receiverName && supplied === parcel.collectionCode && !byProxy && !nameChecked) {
      throw refused('FIELD_REQUIRED', said('refuse.parcel.theCodeWasEmailedCheckThe', { receiverName: parcel.receiverName }), { field: 'nameChecked' });
    }
    if (parcel.collectionCode !== supplied && !byProxy) {
      parcel.otpAttempts = (parcel.otpAttempts ?? 0) + 1;
      if (parcel.otpAttempts >= OTP_MAX_ATTEMPTS) {
        parcel.otpLockedAt = new Date().toISOString();
        this.scan(parcel, 'Ready_For_Pickup', agentDid, said('scanNote.codeLocked'));
        this.codeClosed(parcel);
        throw refused('CODE_LOCKED', said('refuse.parcel.tooManyWrongCodesAskThe'));
      }
      this.persist(parcel); // keep the attempt counter durable so a restart can't reset the lockout
      throw refused('CODE_MISMATCH', said('refuse.parcel.collectionCodeDoesNotMatch'));
    }
    // Settled BEFORE the status flips, while the clock still has an end to measure to: recorded, so the debt is gone, which is
    // what stops the network paying the shop for it a second time (settleCollection).
    this.settleCollection(parcel, agentDid, money);

    parcel.status = 'Delivered';
    parcel.deliveredAt = new Date().toISOString();
    if (deliveredPhotoRef) {
      parcel.deliveredPhotoRef = deliveredPhotoRef;
      this.media.adopt(deliveredPhotoRef, agentDid, { type: 'parcel', id: parcelId }, 'pod');
    }
    this.media.anchorParcelTerminal(parcelId); // S26: shipment-proof retention starts at collection
    this.shelf.release(agentDid, parcelId); // free the shelf slot
    // WHO took it, recorded. The point of a nomination over a code read down the phone is that afterwards
    // there is an answer to "who did you hand it to" other than "somebody who knew the number".
    this.handTo(
      parcel,
      'receiver',
      byProxy ? `proxy:${parcel.collectProxy!.name}` : parcel.receiverPhoneHash ?? 'receiver',
      byProxy ? said('custodyNote.collectedByProxy', { name: parcel.collectProxy!.name }) : said('custodyNote.collectedInPerson'),
    );
    this.endCustody(parcel);
    this.scan(parcel, 'Delivered', agentDid, byProxy ? said('scanNote.collectedProxy') : said('scanNote.collectedOk'));
    this.payRelease(agentDid, parcel); // see pickup()
    this.rebateFlexible(parcel); // a flexible parcel taken by a cheaper carrier → refund the over-hold
    void this.events.publish(GlosEvent.Pudo.ParcelDelivered, { parcelId, agentDid, vendorId: parcel.vendorId, externalOrderId: parcel.externalOrderId }, { source: 'pudo' }).catch(() => undefined);
    return parcel;
  }

  /**
   * A BUSINESS'S PARCEL HANDED, AT ITS SHOP, TO THE DRIVER TAKING IT TO THE BUSINESS'S OWN DOOR (the user, 2026-10-29: "At the
   * nearest shop"). The shop has checked the driver's pass against the load (DispatchService.handDeliversParcel); no code is
   * asked, because the receiver is not at the counter — the business sent its own driver's load for it. The shop's part ends
   * here exactly as at a collection: its slot is freed, it is paid for the hand-over, a flexible price gives back what was
   * not used. The parcel goes on in the driver's hands, under the load.
   */
  releaseToDoorDriver(parcelId: string, agentDid: string, driverDid: string, load: { freightId: string; code: string }, now: number = Date.now(), holdingPaid = 0): Parcel {
    const parcel = this.require(parcelId);
    this.refuseIfLost(parcel);
    this.refuseIfHeld(parcel);
    this.refuseIfSaleOpen(parcel);
    if (!isCollectable(parcel.status)) throw refused('INVALID_STATE', said('refuse.parcel.parcelIsStatusExpectedReadyFor', { status: codeSaid('parcel', parcel.status) }));
    if (parcel.destAgentDid !== agentDid) throw refused('WRONG_PUDO', said('refuse.parcel.handedOverOnlyAtTheShop'));
    const at = new Date(now).toISOString();
    // What the shop was owed for keeping it past its free days, paid by its business at the hand-over: the debt is gone.
    if (holdingPaid > 0) parcel.holdingSettled = (parcel.holdingSettled ?? 0) + holdingPaid;
    parcel.status = 'Delivered';
    parcel.deliveredAt = at;
    parcel.doorLoad = { freightId: load.freightId, code: load.code };
    this.shelf.release(agentDid, parcelId);
    this.handTo(parcel, 'driver', driverDid, said('custodyNote.handedToDoorDriver', { code: load.code }), { at });
    this.scan(parcel, 'Delivered', agentDid, said('scanNote.handedToLoadDriver', { code: load.code }));
    this.payRelease(agentDid, parcel);
    this.rebateFlexible(parcel);
    this.persist(parcel);
    void this.events.publish(GlosEvent.Pudo.ParcelDelivered, { parcelId, agentDid, vendorId: parcel.vendorId, externalOrderId: parcel.externalOrderId, toDoor: load.code }, { source: 'pudo' }).catch(() => undefined);
    return parcel;
  }

  /** At its door: the driver of its load handed it over, signed for. The chain ends with whoever signed. */
  atItsDoor(parcelId: string, receivedBy: string | undefined, at: string): Parcel {
    const parcel = this.require(parcelId);
    if (!parcel.doorLoad || parcel.status !== 'Delivered') throw refused('INVALID_STATE', said('refuse.parcel.parcelIdIsNotOnItsWay', { parcelId }));
    if (parcel.doorLoad.atDoorAt) return parcel;
    parcel.doorLoad = { ...parcel.doorLoad, atDoorAt: at };
    this.stampLastLeg(parcel); // 2026-12-20 — the vehicle of the door driver's leg, ending at the door
    this.handTo(parcel, 'receiver', parcel.receiverPhoneHash ?? 'receiver', receivedBy ? said('custodyNote.atItsDoorReceivedBy', { name: receivedBy }) : said('custodyNote.atItsDoor'), { at });
    this.endCustody(parcel);
    this.media.anchorParcelTerminal(parcelId);
    this.persist(parcel);
    return parcel;
  }

  /**
   * Stamp parcels as knowingly left behind. Shared by the two ways a load can be short: a driver's
   * manifest at handover, and a shop sealing a bag without everything that was waiting for it. Both
   * record the SAME thing, so the control tower cannot tell which flow left a parcel on the shelf —
   * only that somebody chose to, and why.
   *
   * The scan note stays generic: the reason lives on shortShipReason (control-tower only) and never in
   * the timeline both consumer twins can read.
   */
  markShortShipped(parcelIds: string[], by: string, manifestRef: string, reason: string, observedAt?: string, after: Array<string | undefined> = []): string[] {
    const stamped: string[] = [];
    for (const parcelId of parcelIds) {
      const parcel = this.parcels.get(parcelId);
      if (!parcel || parcel.status !== 'At_PUDO') continue;
      const step = this.stepAt(parcel, observedAt, after);
      parcel.shortShippedAt = step.at;
      parcel.shortShipReason = reason;
      this.scan(parcel, 'At_PUDO', by, said('scanNote.shortShip', { manifest: manifestRef }), step);
      void this.events.publish(GlosEvent.Pudo.ParcelShortShipped, { parcelId, manifestId: manifestRef, reason }, { source: 'pudo' }).catch(() => undefined);
      stamped.push(parcelId);
    }
    return stamped;
  }

  /**
   * Operator recovery for a burned release secret — the other half of the lockout.
   *
   * A lockout with no way out is a bricked parcel: the goods are on the shelf, the customer is at the
   * counter, and nothing can hand it over. So the control tower can reissue, and reissue ROTATES rather
   * than merely unlocks — an attacker who burned the code through five guesses must not have the old
   * code handed back to them, and the legitimate owner needs a code that works. Whichever secret the
   * parcel releases on is replaced:
   *   - peer-send (OTP): a fresh 4-digit code. It lands in the sender's and receiver's twins, and is also
   *     returned HERE — to the control tower, which can phone the sender when neither party has an app.
   *     The tower is a recovery authority, not the party holding the goods; what must never happen is the
   *     code reaching the destination shop, which is why it is not in the arrive() response any more.
   *   - inbound (collection code): a fresh COL- code, NOT returned to the caller — it goes to the buyer's
   *     authenticated twin and to the vendor's ready-for-pickup callback, the same two channels the
   *     original travelled. The operator performing the reissue never needs to see it.
   *
   * 2027-01-02 — WHO IT IS READ OUT TO. Staff reach this through the steps (release-code.service.ts), which say whether the code goes to whoever
   * reads it by themselves or is read out to the one they called; `readOutTo` keeps that in the parcel's history.
   */
  reissueRelease(parcelId: string, byDid: string, readOutTo?: 'receiver' | 'sender'): { parcelId: string; kind: 'otp' | 'collection'; otp?: string } {
    const parcel = this.require(parcelId);
    // Including Unclaimed — a receiver who lost their code while the window lapsed is the likeliest
    // person in the network to need a reissue, and refusing them one strands the goods for good.
    if (!isCollectable(parcel.status)) throw refused('INVALID_STATE', said('refuse.parcel.parcelIsStatusExpectedReadyFor', { status: codeSaid('parcel', parcel.status) }));
    parcel.otpAttempts = 0;
    parcel.otpLockedAt = undefined;

    // Which secret does this parcel release on? An inbound parcel carries a collection code from mint;
    // a peer-send gets its OTP at arrival. Rotate the one that is actually in play.
    /*
     * THE NEW CODE MUST NOT BE THE OLD ONE.
     *
     * Both generators draw at random and neither looked at what it was replacing, so a reissue could hand
     * back the code it had just retired — one in ten thousand for a four-digit OTP. That is not a near
     * miss: the whole promise of a reissue is that the code somebody lost STOPS WORKING, and a receiver
     * who is told their code was replaced would be holding a live one. Draw again until it has changed.
     */
    const kind: 'otp' | 'collection' = parcel.collectionCode ? 'collection' : 'otp';
    if (kind === 'collection') {
      const was = parcel.collectionCode;
      do {
        parcel.collectionCode = `COL-${randomBytes(4).toString('hex').toUpperCase()}`;
      } while (parcel.collectionCode === was);
      this.scan(parcel, 'Ready_For_Pickup', byDid, said('scanNote.codeReissued'));
      void this.events
        .publish(GlosEvent.Pudo.ParcelReleaseCodeReissued, { parcelId, destAgentDid: parcel.destAgentDid, vendorId: parcel.vendorId, externalOrderId: parcel.externalOrderId }, { source: 'pudo' })
        .catch(() => undefined);
      return { parcelId, kind };
    }

    let otp = releaseOtp();
    while (otp === parcel.otp) otp = releaseOtp();
    parcel.otp = otp;
    this.scan(parcel, 'Ready_For_Pickup', byDid, said(readOutTo === 'receiver' ? 'scanNote.codeReadToReceiver' : readOutTo === 'sender' ? 'scanNote.codeReadToSender' : 'scanNote.releaseReissued'));
    void this.events
      .publish(GlosEvent.Pudo.ParcelReleaseCodeReissued, { parcelId, destAgentDid: parcel.destAgentDid }, { source: 'pudo' })
      .catch(() => undefined);
    return { parcelId, kind, otp };
  }

  /* ------------------------------------------------- 2027-01-02: a code closed by too many wrong ones -- */

  /**
   * ITS CODE IS CLOSED, and whoever it is for is told (notification-dispatcher.service.ts): until then nobody was, and the app went on showing a code
   * that opened nothing, so they learned it at the counter and had to call us.
   */
  private codeClosed(parcel: Parcel): void {
    void this.events.publish(GlosEvent.Pudo.ParcelReleaseCodeClosed, { parcelId: parcel.parcelId }, { source: 'pudo' }).catch(() => undefined);
  }

  /**
   * A NEW CODE, TAKEN BY WHOEVER READS IT: the same people the app shows the code to, and only once it is closed. Not while their account was moved
   * without its PIN, when nobody on it is shown a code. Pressed twice, or after staff gave one: the code that stands is the answer.
   */
  renewOwnCode(id: string, reader: Reader | string): void {
    const who = readerOf(reader);
    const p = this.parcels.get(id);
    const relation = !p || !who.phoneHash ? undefined : isFor(this.receiverOf(p), who) ? 'received' : isFor(this.senderOf(p), who) ? 'sent' : undefined;
    if (!p || !relation) throw refused('NOT_FOUND', said('refuse.parcel.noSuchParcel'));
    if (!this.codeShownTo(p, relation) || !isCollectable(p.status) || !p.otpLockedAt) return;
    if (this.codeHeldUntil(p)) throw refused('INVALID_STATE', said('refuse.releaseCode.held'));
    this.renewed(p, relation === 'received' ? 'receiver' : 'sender', who.personDid);
  }

  /** The same for who ordered it in a chat, on the page of their order: SaleService has found that it is theirs. */
  renewSaleCode(id: string): void {
    const p = this.require(id);
    if (!p.sale || p.sale.unwantedAt || p.sale.backAt || !isCollectable(p.status) || !p.otpLockedAt) return;
    if (this.codeHeldUntil(p)) throw refused('INVALID_STATE', said('refuse.releaseCode.held'));
    this.renewed(p, 'receiver');
  }

  /** Turned round as for any new code; whoever took it has it in front of them and is not told of it as well. */
  private renewed(p: Parcel, by: 'receiver' | 'sender', quietFor?: string): void {
    if (p.collectionCode) {
      const was = p.collectionCode;
      do p.collectionCode = `COL-${randomBytes(4).toString('hex').toUpperCase()}`;
      while (p.collectionCode === was);
    } else {
      const was = p.otp;
      do p.otp = releaseOtp();
      while (p.otp === was);
    }
    p.otpAttempts = 0;
    p.otpLockedAt = undefined;
    this.scan(p, p.status, by, said('scanNote.codeRenewed'));
    void this.events
      .publish(GlosEvent.Pudo.ParcelReleaseCodeReissued, { parcelId: p.parcelId, destAgentDid: p.destAgentDid, vendorId: p.vendorId, externalOrderId: p.externalOrderId, ...(quietFor ? { quietFor } : {}) }, { source: 'pudo' })
      .catch(() => undefined);
  }

  /**
   * The size factor this parcel's transport was priced at.
   *
   * Stamped at mint; a record written before the field existed falls back to today's constant, which is
   * the honest answer for it — that parcel WAS quoted at whatever the constant then said, and the constant
   * is the only version of that number we still have.
   */
  static transportFactorOf(parcel: Pick<Parcel, 'size' | 'transportFactor'>): number {
    const stamped = parcel.transportFactor;
    // Not `?? `: a stored 0 or a non-finite value would poison the price, and a zero-cost transport is
    // never a real answer — it is a corrupted record, and the constant is a better guess than free.
    return typeof stamped === 'number' && Number.isFinite(stamped) && stamped > 0 ? stamped : SIZE_TRANSPORT_FACTOR[parcel.size];
  }

  /**
   * Close out a flexible shipment: the vendor reserved the ceiling, but the carrier that actually moved it
   * may have been cheaper. Refund (ceiling − actual) to the vendor's balance — GLOS keeps only the 2%.
   */
  private rebateFlexible(parcel: Parcel): void {
    if (parcel.routeMode !== 'flexible' || !parcel.vendorId || parcel.rebate != null || parcel.zonePrice) return;
    if (parcel.ceilingCost == null || parcel.nodeFees == null || parcel.routeKm == null) return;
    // The carrier's rate where it is known in the parcel's money; else the cheapest it was quoted at — never the
    // cheapest on the whole network, which is a figure in whatever money that vehicle happens to be priced in.
    const perKm = parcel.actualPerKm ?? parcel.lockedPerKm;
    if (perKm == null) return; // a parcel from before either was kept: nothing honest to work a rebate out from
    // The rates the parcel was MINTED at, never today's — the margin knob AND the size factor both. A
    // sister may turn the first while this parcel is in transit and the network may retune the second;
    // settling against either new number would quietly rewrite a price the customer already agreed to.
    // A parcel from before a field existed falls back to the network default.
    const actualNet = withPlatformFee(
      Math.round((parcel.nodeFees + parcel.routeKm * perKm * ParcelService.transportFactorOf(parcel)) * 100) / 100,
      parcel.platformFeePct,
    );
    // …and the TAX rate it was minted at, for the same reason and one of its own: settling a shipment at
    // a rate a government set after it was sold would hand back a different tax than the one collected,
    // and the difference would sit in the payable forever with nothing to explain it.
    const actual = taxOn(actualNet, parcel.taxPct ?? 0);
    parcel.actualCost = actual.gross;
    // The ceiling is gross and so is the actual, so the rebate is gross — and the tax inside it is the
    // difference between the two tax figures. Both are figures we HELD rather than figures we re-derive:
    // reconstructing the ceiling's tax by dividing the gross back out would be inclusive arithmetic, and
    // it can land a cent away from the number actually posted.
    const rebate = Math.round(Math.max(0, parcel.ceilingCost - actual.gross) * 100) / 100;
    const rebateTax = rebate > 0 ? Math.min(Math.max(Math.round(((parcel.ceilingTax ?? 0) - actual.tax) * 100) / 100, 0), rebate) : 0;
    // The cover follows the price down. The cost-of-risk layer is charged on the provider cost, so a
    // cheaper journey than the ceiling held for was over-provisioned by the same proportion — computed
    // from the parcel's OWN stamped rate, never today's, for the reason above.
    const actualProvision = Math.round((actualNet / (1 + (parcel.platformFeePct ?? 0))) * (parcel.rateStack?.costOfRiskPct ?? 0) * 100) / 100;
    const rebateProvision = rebate > 0 ? Math.min(Math.max(Math.round(((parcel.ceilingProvision ?? 0) - actualProvision) * 100) / 100, 0), rebate) : 0;
    parcel.rebate = rebate;
    this.persist(parcel); // actualCost/rebate mutated after collectConfirm's scan
    if (rebate > 0) this.vendors.rebate(parcel.vendorId, parcel.parcelId, rebate, 'flexible-route rebate', rebateTax, rebateProvision);
  }

  /** Buyer reports a discrepancy at collection → Disputed, with mandatory photo proof. */
  dispute(parcelId: string, agentDid: string, reason: string, photoProofRef: string): Parcel {
    const parcel = this.require(parcelId);
    this.refuseIfLost(parcel);
    if (!isCollectable(parcel.status)) throw refused('INVALID_STATE', said('refuse.parcel.parcelIsStatusExpectedReadyFor', { status: codeSaid('parcel', parcel.status) }));
    if (parcel.destAgentDid !== agentDid) throw refused('WRONG_PUDO', said('refuse.parcel.disputeIsRaisedAtTheDestination'));
    if (parcel.dispute) throw refused('INVALID_STATE', said('refuse.parcel.alreadyReported')); // one report to a parcel — see buyerDispute()
    if (!reason?.trim() || !photoProofRef) throw refused('DISPUTE_INCOMPLETE', said('refuse.parcel.aReasonAndAPhotoProof'));
    this.media.requireHeld(photoProofRef, agentDid, { type: 'parcel', id: parcel.parcelId }, 'photoProofRef'); // round 31
    // The CASE opens before the status flips, and it remembers where the parcel was: these goods are
    // still on this shop's shelf, so a rejected claim has to leave them collectable rather than
    // stranding them in an exception state nobody can clear.
    parcel.dispute = { state: 'open', origin: 'counter', fromStatus: parcel.status, reason, raisedBy: agentDid, raisedAt: new Date().toISOString() };
    parcel.status = 'Disputed';
    parcel.disputeReason = reason;
    parcel.disputePhotoRef = photoProofRef;
    // S26: attach the proof to the dispute-evidence bin and start its clock at filing (no resolution flow yet).
    this.media.adopt(photoProofRef, agentDid, { type: 'parcel', id: parcel.parcelId }, 'dispute');
    this.media.holdParcelForDispute(parcel.parcelId);
    this.scan(parcel, 'Disputed', agentDid, said('scanNote.dispute', { reason }));
    void this.events.publish(GlosEvent.Pudo.ParcelDisputed, { parcelId, agentDid, reason, photoProofRef, vendorId: parcel.vendorId, externalOrderId: parcel.externalOrderId }, { source: 'pudo' }).catch(() => undefined);
    this.makeReport(parcel);
    if (!paysItself(parcel)) this.closeWithReport(parcel);
    return parcel;
  }

  private problemReported?: (parcelId: string) => void;

  /**
   * Who makes the damage claim report, the instant a problem is reported. Registered here rather than injected: the
   * report reads this service. Called INSIDE the act of reporting, before anything else can happen to the parcel —
   * a report made a moment later, from the bus, could hold a hand-over that came after the problem it reports.
   */
  registerProblemReported(make: (parcelId: string) => void): void {
    this.problemReported = make;
  }

  /** The report is evidence, not a condition: reporting a problem never fails because the report could not be built. It is then built on first reading. */
  private makeReport(parcel: Parcel): void {
    try {
      this.problemReported?.(parcel.parcelId);
    } catch {
      /* built on first reading */
    }
  }

  /**
   * NOTHING OF OURS TO DECIDE, so the case closes itself — with the report.
   *
   * The user, 2026-10-12: "I wonder whether that is our jurisdiction. We are better off with a disclaimer that we
   * facilitate the efficiency of the logistics chain and that we hand over a report…". Where the company that carried
   * the parcel has stated no cover it pays nothing from its own books, and then a member of staff reading the report
   * has nothing to grant or refuse: what the claimant needs is the record, and the record is made the moment the
   * problem is reported (DamageReportService). So the parcel goes straight back to what it factually is — delivered,
   * or on the shelf and collectable — instead of standing "in dispute" until somebody with no decision to make
   * presses a button. At a counter that matters: the customer is standing there.
   *
   * The case stays on the parcel, closed, saying how it ended. `decidedBy` names nobody, because nobody decided.
   */
  private closeWithReport(parcel: Parcel): void {
    const open = parcel.dispute;
    if (!open || open.state !== 'open') return;
    parcel.dispute = { ...open, state: 'resolved', decision: 'report_only', award: 0, note: REPORT_ONLY_NOTE, decidedBy: 'the record', decidedAt: new Date().toISOString() };
    parcel.status = open.fromStatus;
    this.scan(parcel, open.fromStatus, 'network', said('scanNote.damageReport'));
    void this.events
      .publish(GlosEvent.Pudo.ParcelDisputeDecided, { parcelId: parcel.parcelId, decision: 'report_only', award: 0, note: REPORT_ONLY_NOTE, origin: open.origin, raisedBy: open.raisedBy }, { source: 'pudo' })
      .catch(() => undefined);
  }

  /** Every dispute still waiting on a decision — the operator's queue, oldest first, because the case
   *  somebody has waited longest for is the one that most needs an answer. */
  openDisputes(): Parcel[] {
    return this.list({ status: 'Disputed' }).sort((a, b) => (a.dispute?.raisedAt ?? '').localeCompare(b.dispute?.raisedAt ?? ''));
  }

  /** 2026-12-14 — the photographs a dispute is decided on, as its row in staff's queue shows them. */
  static disputeEvidenceOf(p: Parcel): string[] {
    return [p.contentPhotoRef, p.dropoffPhotoRef, p.buyerPodPhotoRef, p.buyerDisputePhotoRef, p.disputePhotoRef].filter((x): x is string => Boolean(x));
  }

  /**
   * 2026-12-14 — …for the dispute's own door, while it waits for staff: nothing once it is decided, as a joining shop's papers are
   * served only while they wait.
   */
  openDisputeEvidence(parcelId: string): string[] {
    const p = this.get(parcelId);
    return p.status === 'Disputed' ? ParcelService.disputeEvidenceOf(p) : [];
  }

  /**
   * Decide a dispute — the ending `Disputed` never had.
   *
   * Before this, a person reported that their goods arrived broken and the parcel stopped there
   * forever: the status was terminal, adjudication was a comment saying "control-tower/ops", and there
   * was no path in the code by which anybody could ever be told yes or no. That is also why the
   * cost-of-risk pricing layer had to stay pinned at zero — a provision that can never be drawn down
   * is an accumulating fiction.
   *
   * THE AWARD IS THE OPERATOR'S NUMBER, deliberately, and it is bounded only against a fat finger.
   * There is no declared-value cover in this system yet, so the network's liability for a broken thing
   * is not defined anywhere — and inventing a cap here (the shipping price? the subtotal?) would be
   * inventing a policy in a service method. A REJECTION still records its note and still closes the
   * case: somebody whose goods arrived broken is owed an explanation even when they are not owed money.
   */
  resolveDispute(
    parcelId: string,
    input: { decision: DisputeDecision; award?: number; note: string; by?: string },
  ): Parcel {
    const parcel = this.require(parcelId);
    if (parcel.status !== 'Disputed') throw refused('INVALID_STATE', said('refuse.parcel.parcelIsStatusExpectedDisputed', { status: codeSaid('parcel', parcel.status) }));
    if (!input.note?.trim()) throw refused('FIELD_REQUIRED', said('refuse.parcel.aDecisionNeedsAReasonThe'));
    const open = parcel.dispute;
    // A dispute filed before cases existed has no record to close. Rather than refuse to adjudicate it
    // — which would leave exactly the parcels that have waited longest permanently stuck — reconstruct
    // the case from what the parcel does carry. Origin follows the evidence: a buyer's dispute is the
    // one with a receiver behind it.
    const origin: DisputeOrigin = open?.origin ?? (parcel.buyerDisputeReason ? 'buyer' : 'counter');
    const fromStatus: ParcelStatus = open?.fromStatus ?? (origin === 'buyer' ? 'Delivered' : 'Ready_For_Pickup');

    const award = input.decision === 'rejected' ? 0 : Math.round(Math.max(0, Number(input.award) || 0) * 100) / 100;
    if (input.decision !== 'rejected' && award <= 0) {
      throw refused('INVALID_INPUT', said('refuse.parcel.upholdingAClaimMeansAwardingSomething'));
    }
    // WHAT THE COUNTER SAID, KEPT. Goods taken in under the carrier's promise were announced as covered by
    // nothing of ours; awarding here would pay a claim the shopkeeper told the customer we would not, from
    // books that do not exist in that country. A rejection still closes the case, with a reason shown.
    if (award > 0 && parcel.takeInPromise === 'theirs') {
      throw refused('INVALID_STATE', said('refuse.parcel.theseGoodsWereTakenInUnder'));
    }
    // AN AWARD NEEDS A COMPANY THAT PAYS. Where the company that carried this parcel has stated no cover, it pays
    // nothing from its own books (the user, 2026-10-12) — a reported problem on such a parcel closes itself with the
    // damage claim report and never reaches this far. One that is still open from before can be closed here with a
    // reason, and with no money. This used to read "no cover stated" as "not decided yet" and let one member of
    // staff award anything up to a ceiling of a million.
    if (award > 0 && !paysItself(parcel)) {
      throw refused('INVALID_STATE', said('refuse.parcel.theCompanyThatCarriedThisParcel'));
    }
    // THE COVER IS THE CAP: the limit this company states, raised by whatever the shipper declared and paid for.
    const cap = parcel.coverLimit ?? 0;
    if (award > cap) {
      throw refused('INVALID_INPUT', said(parcel.declaredValue ? 'refuse.parcel.coveredToDeclared' : 'refuse.parcel.coveredToFreeLimit', { cap: numberShown(cap.toFixed(2), cap, 2) }));
    }

    let funding: { fromProvision: number; fromExpense: number } | undefined;
    let paidTo: { kind: 'vendor' | 'off_platform'; id: string } | undefined;
    // WHAT MONEY THE AWARD IS IN. The parcel's own, where it was quoted in one; a parcel taken in at a counter
    // names none, and then it is the money of the company whose books carry the award.
    const booksOf = parcel.collectingEntityId ?? parcel.sellerEntityId;
    const currency = award > 0 ? (parcel.currency ?? (booksOf ? this.entities.get(booksOf)?.currency : undefined) ?? NETWORK_CURRENCY) : undefined;
    if (award > 0) {
      const note = `damage claim · ${parcel.parcelId}`;
      if (parcel.vendorId && this.vendors.has(parcel.vendorId)) {
        // The store is the counterparty: it bought the shipment, and the shipment failed.
        funding = this.vendors.payClaim(parcel.vendorId, parcel.parcelId, award, note);
        paidTo = { kind: 'vendor', id: parcel.vendorId };
      } else {
        // A walk-up sender paid cash and has no account. The award becomes a visible payable rather
        // than a balance we invent for somebody who never asked us to hold their money.
        const claimant = parcel.senderPhoneHash || parcel.parcelId;
        const entityId = parcel.collectingEntityId ?? parcel.sellerEntityId;
        if (!entityId) throw refused('INVALID_STATE', said('refuse.parcel.thisParcelNamesNoSisterCompany'));
        funding = this.gate.recordClaimPayable(entityId, parcel.parcelId, award, claimant);
        paidTo = { kind: 'off_platform', id: claimant };
      }
    }

    parcel.dispute = {
      ...(open ?? { state: 'open', origin, fromStatus, reason: parcel.buyerDisputeReason ?? parcel.disputeReason ?? '', raisedBy: 'unknown', raisedAt: parcel.deliveredAt ?? parcel.acceptedAt }),
      state: 'resolved',
      decision: input.decision,
      award,
      note: input.note.trim(),
      decidedBy: input.by ?? 'ops',
      decidedAt: new Date().toISOString(),
      ...(currency ? { currency } : {}),
      funding,
      paidTo,
    };
    // Back to what the parcel factually IS. `Disputed` was never a description of the goods — it was a
    // description of an open question, and the question now has an answer.
    parcel.status = fromStatus;
    const decided = said(`scanNote.disputeDecided.${input.decision}` as NoticeKey);
    this.scan(parcel, fromStatus, input.by ?? 'ops', award > 0 ? said('scanNote.disputeAwarded', { decision: decided, award: numberShown(award.toFixed(2), award, 2) }) : decided);
    this.persist(parcel);
    // THE ANSWER LEAVES THE BUILDING. It was written down and told to nobody: the receiver who reported it, the
    // sender who is owed an award, and the shop still holding the goods each had to guess that it had been decided.
    void this.events
      .publish(GlosEvent.Pudo.ParcelDisputeDecided, { parcelId: parcel.parcelId, decision: input.decision, award, currency, note: input.note.trim(), origin, raisedBy: parcel.dispute.raisedBy }, { source: 'pudo' })
      .catch(() => undefined);
    return parcel;
  }

  /** The same, or nothing: for whoever reads beside a parcel that may be gone. */
  find(parcelId: string): Parcel | undefined {
    return this.parcels.get(parcelId);
  }

  get(parcelId: string): Parcel {
    return this.require(parcelId);
  }

  /**
   * 2026-12-09 — WHICH BAG IT IS IN, WRITTEN IN THE SAME STEP AS THE BAG (the weaknesses of 12-09, B). A parcel put into a bag, or
   * taken out of one, had it said on its record only in memory: the store learnt it from the backstop's next round, so a restart
   * at the wrong moment left the bag listing the parcel and the parcel naming no bag (or the bag it had left). The bag's acts call
   * this straight after the bag is written, both inside one `together` block (persistent-map.ts; weakness B2): on Postgres the
   * bag's row and the parcel's are one transaction — both kept, or neither.
   */
  noteBag(parcelId: string, toteId: string | undefined): Parcel {
    const parcel = this.require(parcelId);
    parcel.toteId = toteId;
    this.persist(parcel);
    return parcel;
  }

  /**
   * MDP transit transition (At_MDP / On_Bus) driven by the tote-bag flow. Records the scan + the
   * current tote, but leaves wallet/shelf untouched — sorting is a hub operation, not a PUDO charge.
   */
  setTransit(parcelId: string, status: Extract<Parcel['status'], 'At_MDP' | 'On_Bus'>, by: string, note: string | Said, toteId?: string, act: { observedAt?: string; after?: Array<string | undefined> } = {}): Parcel {
    const parcel = this.require(parcelId);
    // Round 35 — a held parcel never moves by a bag: the bag's own acts check every parcel in it before writing anything.
    this.refuseIfHeld(parcel);
    // Before markFound writes its own line: the step is dated against the parcel's record as it was when it was done.
    const step = this.stepAt(parcel, act.observedAt, act.after);
    // Not refused: the bag is in somebody's hands with the parcel in it, and refusing would stop the whole bag. Found.
    if (parcel.status === 'Lost' && parcel.lost) this.markFound(parcel, said(status === 'On_Bus' ? 'scanNote.foundInBagOnBus' : 'scanNote.foundInBagAtHub'));
    parcel.status = status;
    parcel.toteId = toteId;
    // On an On_Bus leg `by` is the carrying driver's badge (the bag/tote path — dropBag's At_MDP `by` is the hub
    // name, so only stamp On_Bus). Track the CURRENT carrier per leg, exactly as the direct handover stamps it —
    // otherwise a bag parcel keeps driverBadgeId undefined and REP2's "received a bag from" rating can't verify
    // the interaction (the dest shop could never rate the driver that actually delivered its late bag).
    if (status === 'On_Bus') {
      parcel.driverBadgeId = by;
      if (!parcel.handedToBusAt) parcel.handedToBusAt = step.at;
    }
    // The bag path's hand-offs, which are the same transfers the direct path makes one parcel at a time:
    // onto a vehicle (a driver now answers for it), or into a hub (the hub does). `by` is a badge on the
    // bus leg and the hub's own name on the other — the chain records the party, not the token scanned.
    if (status === 'On_Bus') this.handTo(parcel, 'driver', this.driverIdOf(by), note, step);
    else this.handTo(parcel, 'hub', by, note, step);
    this.scan(parcel, status, by, note, step);
    return parcel;
  }

  /**
   * The phygital label.
   *
   * Until S18 the "QR" here was a black square with the letters QR drawn in it — the whole
   * product is scan-driven and nothing in it was scannable. It is now a real, spec-correct
   * QR (level Q, ~25% recovery, because this gets printed on cheap thermal stock, taped to
   * a box and scanned in a dusty shop). The payload is namespaced `sbg:parcel:<id>` so a
   * scanner can tell a parcel from a bag, a badge or a vehicle.
   *
   * XML-escaped: a shop name is operator-entered text and would otherwise break the SVG
   * (or inject into it) the first time someone typed an ampersand.
   *
   * What the label may NOT carry: the release secret. It used to print the inbound buyer's collection
   * code in bold — the very code collectConfirm() releases the parcel on — which handed the key to
   * everyone who touched the box: the origin agent, the driver, the hub sorter, anyone glancing at the
   * shelf. A parcel must not carry its own key. The code reaches the buyer through the two channels
   * built for it (their authenticated twin since S22, and the vendor's own order notification via the
   * ready-for-pickup callback); the label carries only the PUBLIC tracking key, which is safe to print,
   * safe to read aloud, and is what someone should quote when they ask after a parcel.
   */
  private label(parcel: Parcel, destShop?: string): PhygitalLabel {
    const qrPayload = `sbg:parcel:${parcel.parcelId}`;
    // 2026-11-09 — the collection point's GS1 location number, as it is when the label is made: printed, so kept with it.
    const gln = parcel.destAgentDid ? this.ourGlns?.of('shop', parcel.destAgentDid) : undefined;
    const esc = (s: string) => s.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c] as string);
    // Round 29 — a store's parcel with its SSCC: the label grows by the GS1 part, as a business's package label carries it.
    const h = parcel.sscc ? 290 : 180;
    const svg = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="${h}" viewBox="0 0 320 ${h}">`,
      `<rect width="320" height="${h}" fill="#fff" stroke="#0B1F5C"/>`,
      qrSvgGroup(qrPayload, 12, 12, 96),
      `<text x="120" y="32" font-family="Arial" font-size="15" font-weight="bold" fill="#0B1F5C">SeeBuyGet</text>`,
      `<text x="120" y="52" font-family="monospace" font-size="11">${esc(parcel.parcelId)}</text>`,
      `<text x="120" y="72" font-family="Arial" font-size="10">To: ${esc(destShop ?? parcel.destZone)}</text>`,
      `<text x="120" y="92" font-family="Arial" font-size="9" fill="#4A5261">${esc(parcel.destZone)}</text>`,
      // The age of the parcel, readable in a blink: a box dated a week ago and still on the shelf is a
      // question the shopkeeper can ask without scanning anything.
      `<text x="120" y="110" font-family="Arial" font-size="9" fill="#6E7684">Created ${labelDate(parcel.acceptedAt)}</text>`,
      // A parcel crossing a border carries its papers: said where the counter and the border post both look first (round 13).
      ...(parcel.customs ? [`<text x="120" y="122" font-family="Arial" font-size="9" font-weight="bold" fill="#B42318">Customs papers in the pouch</text>`] : []),
      // 2026-11-20 — where nobody holds money (P4-g): said to every hand that handles it, that the carrier pays them, not SeeBuyGet.
      ...(parcel.carrierPays ? [`<text x="120" y="122" font-family="Arial" font-size="9" font-weight="bold" fill="#4A5261">${esc(carrierLine(parcel))}</text>`] : []),
      // 2026-11-18 — a parcel abroad at a counter (step 2b): its seal, and the airports it leaves from and arrives at.
      ...(parcel.border
        ? [
            `<text x="308" y="142" font-family="Arial" font-size="9" text-anchor="end" fill="#0B1F5C">Seal ${esc(parcel.border.seal)}</text>`,
            `<text x="308" y="156" font-family="Arial" font-size="9" font-weight="bold" text-anchor="end" fill="#0B1F5C">${esc(parcel.border.departure.airport)} → ${esc(parcel.border.arrival.airport)}</text>`,
          ]
        : []),
      `<text x="12" y="130" font-family="Arial" font-size="10" fill="#4A5261">Track this parcel:</text>`,
      `<text x="12" y="152" font-family="monospace" font-size="15" font-weight="bold" fill="#0B1F5C">${esc(parcel.trackingKey ?? '')}</text>`,
      `<text x="12" y="171" font-family="Arial" font-size="8" fill="#6E7684">${parcel.direction === 'inbound' ? 'Pre-paid · ' : ''}${esc(qrPayload)}</text>`,
      ...(gln ? [`<text x="308" y="171" font-family="monospace" font-size="8" fill="#4A5261" text-anchor="end">To GLN ${gln}</text>`] : []),
      ...(parcel.sscc ? this.ssccSvg(parcel.parcelId, parcel.sscc) : []),
      `</svg>`,
    ].join('');
    return { parcelId: parcel.parcelId, qrPayload, svg };
  }

  /**
   * 2026-11-20 — A BOOKING'S CODE (P4-e): what the sender shows at the shop — the parcel's QR, which the counter scans, and its
   * number. Not a label: nothing to stick on a box before it is paid. The words around it are the Send app's, in its language.
   */
  bookingCode(parcel: Parcel): PhygitalLabel {
    const qrPayload = `sbg:parcel:${parcel.parcelId}`;
    const esc = (s: string) => s.replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c] as string);
    const svg = [
      `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="280" viewBox="0 0 240 280">`,
      `<rect width="240" height="280" fill="#fff"/>`,
      qrSvgGroup(qrPayload, 20, 16, 200),
      `<text x="120" y="244" font-family="Arial" font-size="13" font-weight="bold" fill="#0B1F5C" text-anchor="middle">SeeBuyGet</text>`,
      `<text x="120" y="266" font-family="monospace" font-size="14" fill="#0B1F5C" text-anchor="middle">${esc(parcel.parcelId)}</text>`,
      `</svg>`,
    ].join('');
    return { parcelId: parcel.parcelId, qrPayload, svg };
  }

  /**
   * 2026-11-18 — THE CUSTOMS PAPERS OF A PARCEL ABROAD (step 2b), printed at the counter for the pouch: what it holds and what it
   * is worth from its invoice, who sends and who receives it, the seal, the route's airports and carrier. In English, the
   * language of the forms they stand in for; duties and taxes said as the receiver's (DAP).
   */
  private borderPapers(parcel: Parcel): string {
    const b = parcel.border!;
    const c = parcel.customs;
    const esc = (s: string) => s.replace(/[<>&"']/g, (x) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[x] as string);
    const origin = parcel.originAgentDid ? this.agents.get(parcel.originAgentDid) : undefined;
    const dest = parcel.destAgentDid ? this.agents.get(parcel.destAgentDid) : undefined;
    const country = (code: string) => catalogueEntry(code)?.name ?? code;
    const rows: Array<[string, string]> = [
      ['Parcel', `${parcel.parcelId} · ${parcel.trackingKey ?? ''}`],
      ['From', `${b.senderName}, at ${origin?.shopName ?? ''}, ${country(b.from)}`],
      ['To', `${b.receiverName}, at ${dest?.shopName ?? parcel.destZone}, ${country(b.to)}`],
      ['Contents', c ? `${c.contents} (${c.itemCount} item${c.itemCount === 1 ? '' : 's'})` : ''],
      ['Value', c ? `${c.declaredValue.toFixed(2)} ${c.currency}, from the invoice` : ''],
      ['Seal', b.seal],
      ['Route', `${b.departure.airport} → ${b.arrival.airport}, by ${b.carrier.name}`],
      ['Duties', 'Import taxes and duties are the receiver’s (DAP)'],
      ['Declared', labelDate(parcel.acceptedAt)],
    ];
    const h = 64 + rows.length * 20;
    return [
      `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="${h}" viewBox="0 0 320 ${h}">`,
      `<rect width="320" height="${h}" fill="#fff" stroke="#0B1F5C"/>`,
      `<text x="12" y="26" font-family="Arial" font-size="14" font-weight="bold" fill="#0B1F5C">Customs declaration</text>`,
      `<text x="12" y="44" font-family="Arial" font-size="9" fill="#4A5261">SeeBuyGet · goods carried for others · keep in the pouch</text>`,
      ...rows.flatMap(([k, v], i) => [
        `<text x="12" y="${70 + i * 20}" font-family="Arial" font-size="9" fill="#6E7684">${esc(k)}</text>`,
        `<text x="72" y="${70 + i * 20}" font-family="Arial" font-size="10" fill="#0B1F5C">${esc(v.length > 52 ? `${v.slice(0, 51)}…` : v)}</text>`,
      ]),
      `</svg>`,
    ].join('');
  }

  /** Round 29 — GS1's part of a store parcel's label: its SSCC as a person reads it and as a scanner does (package-labels.ts). */
  private ssccSvg(parcelId: string, sscc: string): string[] {
    const digits = `00${sscc}`;
    const module = 1.4;
    const left = (320 - gs1_128Width(digits, module)) / 2;
    return [
      `<line x1="0" y1="180" x2="320" y2="180" stroke="#0B1F5C"/>`,
      `<text x="12" y="196" font-family="Arial" font-size="9" fill="#4A5261">SSCC</text>`,
      `<text x="12" y="212" font-family="monospace" font-size="13" font-weight="bold" fill="#0B1F5C">${ssccSpaced(sscc, this.codes?.codesFor(parcelId)?.companyPrefix.length ?? 7)}</text>`,
      gs1_128SvgGroup(digits, left, 218, module, 50),
      `<text x="160" y="283" font-family="monospace" font-size="10" text-anchor="middle">${ssccHumanReadable(sscc)}</text>`,
    ];
  }

  /** Round 29 — a store's paid parcel, given its SSCC once, where the store holds a GS1 prefix. */
  private giveSscc(parcel: Parcel): void {
    if (parcel.sscc || !parcel.vendorId || !this.codes) return;
    const sscc = this.codes.issueForParcel(parcel.parcelId, parcel.vendorId);
    if (sscc) parcel.sscc = sscc;
  }

  /**
   * 2026-11-20 — NO LABEL BEFORE THE PAYMENT (the payments plan, P4-a; the owner: "anywhere a parcel is minted in the system,
   * the payment comes before the label is created"). A store's order not paid yet, or a Send booking not yet paid at the
   * counter, prints no label at any door — a shop's, a hub's, staff's. Paid at collection is the one way round it, by design:
   * goods turned round at a hub to go back to their sender, until they are paid first too (P4-f).
   */
  private requirePaidLabel(parcel: Parcel): void {
    if (parcel.paidStatus === 'unpaid' && !parcel.payAtCollection) throw refused('SHIPMENT_NOT_PAID', said('refuse.parcel.parcelIdIsNotPaidYetIts', { parcelId: parcel.parcelId }));
  }

  /** DT — the printable label for a parcel (reprint surface): the persisted one, or — for a paid parcel that has none — made
   *  now. Never for a parcel whose payment has not come (requirePaidLabel). */
  labelFor(parcelId: string): PhygitalLabel {
    const parcel = this.require(parcelId);
    this.requirePaidLabel(parcel);
    if (parcel.label) return parcel.label;
    const destShop = parcel.destAgentDid ? this.agents.get(parcel.destAgentDid).shopName : undefined;
    return this.label(parcel, destShop);
  }

  /**
   * ROUND 27 — THE LABEL FOR A THERMAL PRINTER (the user: "Thermal labels (ZPL)"; "Every label we print"): the same label,
   * in the language the counters' and docks' label printers read (parcel-label.ts). Who may print it is the door's to say.
   */
  labelZplFor(parcelId: string): string {
    const parcel = this.require(parcelId);
    this.requirePaidLabel(parcel);
    const destShop = parcel.destAgentDid ? this.agents.get(parcel.destAgentDid).shopName : undefined;
    const gln = parcel.destAgentDid ? this.ourGlns?.of('shop', parcel.destAgentDid) : undefined;
    return parcelLabelZpl(parcel, labelDate(parcel.acceptedAt), destShop, this.codes?.codesFor(parcel.parcelId)?.companyPrefix.length, gln);
  }

  /** A parcel this shop took in at its counter — the only parcels whose label it prints. Another's reads as not there. */
  takenInAt(agentDid: string, parcelId: string): Parcel {
    const p = this.parcels.get(parcelId);
    if (!p || p.originAgentDid !== agentDid) throw refused('NOT_FOUND', said('refuse.parcel.noParcelTakenInAtThis'));
    return p;
  }

  /** A store's own order's label, to print again: once it is paid, when a label is issued, and for that store alone. */
  orderLabel(vendorId: string, parcelId: string): PhygitalLabel {
    const p = this.require(parcelId);
    if (p.vendorId !== vendorId) throw refused('NOT_FOUND', said('refuse.parcel.orderDoesNotBelongToThis'));
    if (!p.label) throw refused('INVALID_STATE', said('refuse.parcel.aLabelIsIssuedOnceThe'));
    return p.label;
  }

  /** Keep the plan made as the parcel entered custody — once: a plan is a promise, and it is not rewritten afterwards. */
  keepPlan(parcelId: string, plan: NonNullable<Parcel['plan']>): boolean {
    const parcel = this.parcels.get(parcelId);
    if (!parcel || parcel.plan) return false;
    parcel.plan = plan;
    this.parcels.set(parcelId, parcel);
    this.planKept(parcel);
    return true;
  }

  /**
   * 2026-12-16 — TOLD OF EACH PLAN KEPT OR CHANGED (ShopHoursService registers it: a parcel on its way whose plan comes to say a date its
   * shop will be closed on has its receiver told, once per closure). After the write; a listener that fails never undoes it.
   */
  private onPlan?: (parcel: Parcel) => void;

  registerOnPlan(fn: (parcel: Parcel) => void): void {
    this.onPlan = fn;
  }

  private planKept(parcel: Parcel): void {
    try {
      this.onPlan?.(parcel);
    } catch (err) {
      this.logger.warn(`after the plan of ${parcel.parcelId} was kept: ${(err as Error).message}`);
    }
  }

  /** 2026-12-16 — its receiver was told of this closure of its shop while it was on its way: once per closure (ShopHoursService). */
  noteClosureTold(parcel: Parcel, closureId: string): void {
    if (parcel.closureToldFor?.includes(closureId)) return;
    parcel.closureToldFor = [...(parcel.closureToldFor ?? []), closureId];
    this.persist(parcel);
  }

  /** 2026-12-20 — the live parcels that ended on these days (UTC dates), by index: the figures' hourly count reads only these. */
  endedOn(days: readonly string[]): Parcel[] {
    return days.flatMap((d) => this.parcelsEndedOn.of(d));
  }

  /** 2026-12-27 — the live parcels handed over on any of these days (UTC dates), each once. */
  workedOn(days: readonly string[]): Parcel[] {
    return [...new Set(days.flatMap((d) => this.parcelsWorkedOn.of(d)))];
  }

  list(filter: { status?: Parcel['status']; agentDid?: string; vendorId?: string } = {}): Parcel[] {
    // The shop's or the store's own parcels by index where one is asked for; the rest of the filter as it was.
    const from = filter.agentDid ? this.parcelsOfAgent.of(filter.agentDid) : filter.vendorId ? this.parcelsOfVendor.of(filter.vendorId) : [...this.parcels.values()];
    return from.filter((p) => (!filter.status || p.status === filter.status) && (!filter.agentDid || p.originAgentDid === filter.agentDid || p.destAgentDid === filter.agentDid) && (!filter.vendorId || p.vendorId === filter.vendorId));
  }

  /**
   * 2026-12-08 — WHAT STANDS AT A HUB (hub plan part 1): its parcels at the hub (At_MDP) and filed under it, by index. Before,
   * a hub's list read every parcel on the network with the status, and kept the hub's.
   */
  atHub(mdpId: string, status?: Parcel['status']): Parcel[] {
    // 2026-12-09 — standing there now: from the floor's own list (hub plan part 9), not every parcel the hub ever passed on.
    const from = status === 'At_MDP' ? this.parcelsOnHubFloor.of(mdpId) : this.parcelsAtHub.of(mdpId);
    return from.filter((p) => p.atMdpId === mdpId && (!status || p.status === status));
  }

  /**
   * 2026-12-09 — THE PARCELS SET ASIDE AT THIS HUB FOR THEIR LOAD (w-stop 4): returned there, pointing at the load that takes them to
   * their door, and not yet handed to its driver — by their own list, in the map's order, never every parcel the hub ever returned.
   * Whether the load is still open is the load's to say (CallOffService.handoversAt).
   */
  waitingForLoad(mdpId: string): Parcel[] {
    return this.parcelsWaitingForLoad.of(mdpId).filter((p) => waitsForLoad(p) && p.atMdpId === mdpId);
  }

  /** 2026-12-08 — a parcel put at a hub, and stored at once: the hub's floor reads it by its index (atHub), which sees what is set. */
  fileAtHub(p: Parcel, mdpId: string): void {
    p.atMdpId = mdpId;
    this.parcels.set(p.parcelId, p);
  }

  /**
   * 2026-11-29 — A SHOP'S OR A STORE'S PARCELS OF ANY AGE: those in memory and those archived. `list` gives what is not
   * archived — everything unfinished, and what finished in the last 60 days — which is what a counter, a sweep and a board
   * work from. This is for what reads history: a register asked for the older ones, an export, a scorecard.
   */
  history(of: { agentDid: string } | { vendorId: string }): Parcel[] {
    return 'agentDid' in of ? this.parcelsOfAgent.all(of.agentDid) : this.parcelsOfVendor.all(of.vendorId);
  }

  /** How many of a shop's or a store's parcels are archived — what a register says it is not showing. */
  archivedCount(of: { agentDid: string } | { vendorId: string }): number {
    return 'agentDid' in of ? this.parcelsOfAgent.archivedFold('count', of.agentDid, (r) => r.length) : this.parcelsOfVendor.archivedFold('count', of.vendorId, (r) => r.length);
  }

  /** A summary of ONE shop's or store's archived parcels, worked out once and kept until more of theirs are archived. */
  archivedSummaryOf<T>(of: { agentDid: string } | { vendorId: string }, what: string, fold: (parcels: Parcel[]) => T): T {
    return 'agentDid' in of ? this.parcelsOfAgent.archivedFold(what, of.agentDid, fold) : this.parcelsOfVendor.archivedFold(what, of.vendorId, fold);
  }

  /** A summary over EVERY archived parcel, kept until the archive changes — for a report (see PersistentMap.archivedFold). */
  archivedSummary<T>(what: string, fold: (parcels: Parcel[]) => T): T {
    return this.parcels.archivedFold(what, fold);
  }

  /** EVERY archived parcel, as copies to read and never change, nothing kept — for a report over a period. */
  archivedParcels(): Parcel[] {
    return this.parcels.archivedCopies();
  }

  /** Whether a driver (by badge) carried a parcel this shop took in or handed out, at any time. */
  servedBy(agentDid: string, badge: string): boolean {
    const carried = (p: Parcel) => p.driverBadgeId === badge;
    return this.parcelsOfAgent.of(agentDid).some(carried) || this.parcelsOfAgent.archivedFold('badges', agentDid, (old) => new Set(old.map((p) => p.driverBadgeId))).has(badge);
  }

  /** Archive now what has been done for the age — the server does it by itself; for a test, and a hand that wants it done. */
  archiveNow(now: number = Date.now(), ageMs?: number): number {
    return this.archiving.archiveNow(now, ageMs);
  }

  // --- vendor shipment register (R0) — server-side search / filter / sort / paginate / export -------------

  /** One page of the vendor shipment register: the projected rows + the full match count. Owner-scoped. */
  vendorOrdersPage(vendorId: string, q: VendorOrdersQuery): Page<VendorOrderRow> {
    // The older ones (archived, 2026-11-29) when they are asked for; else how many there are, so the screen can offer them.
    const filtered = filterVendorParcels(q.older ? this.history({ vendorId }) : this.list({ vendorId }), q);
    const { items, total } = paginate(filtered, q.limit, q.offset);
    const older = q.older ? 0 : this.archivedCount({ vendorId });
    return { items: items.map(vendorOrderRowOf), total, ...(older ? { older } : {}) };
  }

  /** The whole matching set (every page) rendered as CSV — the vendor's export of their shipments. */
  vendorOrdersCsv(vendorId: string, q: VendorOrdersQuery): string {
    return vendorOrdersToCsv(filterVendorParcels(this.history({ vendorId }), q));
  }

  /** Store-wide shipment counts (total / unpaid / active) — the header nudge + spoken summary read these
   *  so they stay honest regardless of the register's active filter or page. */
  vendorOrderStats(vendorId: string): VendorOrderStats {
    // The archived part counted once and kept (2026-11-29); the three counts add up.
    const live = vendorOrderStatsOf(this.list({ vendorId }));
    const old = this.parcelsOfVendor.archivedFold('stats', vendorId, vendorOrderStatsOf);
    return { total: live.total + old.total, unpaid: live.unpaid + old.unpaid, active: live.active + old.active };
  }

  // --- agent parcel-history register (R4): the shop's OWN parcels (origin or dest), owner-scoped by caller ---

  /** What each margin rate did to volume and to earnings, spell by spell, for one sister's shipments. */
  rateImpact(entityId: string): { spells: RateSpell[]; unpriced: number } {
    // Every priced parcel across time: the archived ones kept as the few fields this reads (2026-11-29).
    const old = this.parcels.archivedFold('rate-impact', (parcels) => parcels.map((p) => ({ platformFeePct: p.platformFeePct, shipmentCost: p.shipmentCost, platformFee: p.platformFee, collectingEntityId: p.collectingEntityId, acceptedAt: p.acceptedAt }) as Parcel));
    return rateImpactOf([...old, ...this.list({})], this.agents.homeEntityId(), entityId);
  }

  agentParcelsPage(agentDid: string, q: AgentParcelsQuery): Page<AgentParcelRow> {
    const filtered = filterAgentParcels(q.older ? this.history({ agentDid }) : this.list({ agentDid }), agentDid, q);
    const { items, total } = paginate(filtered, q.limit, q.offset);
    const older = q.older ? 0 : this.archivedCount({ agentDid });
    return { items: items.map((p) => agentParcelRowOf(p, agentDid)), total, ...(older ? { older } : {}) };
  }

  agentParcelsCsv(agentDid: string, q: AgentParcelsQuery): string {
    return agentParcelsToCsv(filterAgentParcels(this.history({ agentDid }), agentDid, q), agentDid);
  }

  /**
   * 2026-12-15 — A RETURN A BUYER ASKED FOR, JUST MADE AT THE COUNTER THEY BROUGHT IT TO (buyer-return.service.ts), before the
   * counter takes it in. The store pays for it, so it was made as the store's own parcel — but it was never at the store: the goods
   * are in the buyer's hands until the shop takes them, so that is where it was born and who held it first. Nothing is charged at a
   * checkout for it (`buyerCharge`: no checkout sold it). Named as the return of the parcel collected, and of the request accepted.
   * A parcel the buyer pays for was booked as theirs (createConsumerSend), born in their hands already: it is only named.
   */
  markBuyerReturn(parcelId: string, input: { personDid: string; returnOf: string; returnId: string }): Parcel {
    const p = this.require(parcelId);
    if (p.status !== 'Created') throw refused('INVALID_STATE', said('refuse.parcel.parcelIsStatusExpectedCreated', { status: codeSaid('parcel', p.status) }));
    if (p.vendorId) {
      const at = p.acceptedAt ?? new Date().toISOString();
      p.birthplace = { kind: 'hand', atId: input.personDid, label: 'the buyer', at };
      p.custody = [{ holderId: input.personDid, holderKind: 'sender', from: at, ...noteLine(said('custodyNote.buyerReturnPacked', { parcel: input.returnOf })) }];
      p.buyerCharge = undefined;
    }
    p.buyerReturnOf = { parcelId: input.returnOf, returnId: input.returnId };
    this.persist(p);
    return p;
  }

  // --- internals ---

  /**
   * A STORE'S PARCEL CALLED OFF AT A HUB (the user, 2026-10-27: "Comes back, store pays"): the goods turn round where they are,
   * to the shop they were handed in at, as a NEW parcel the store pays for — what was carried is not given back. The same box:
   * its new label is printed at the hub and put over the old one, and from there it is sorted like any parcel there. The one
   * called off is closed as Returned, pointing at the one bringing it back, which points back at it. CallOffService decides it
   * may and prices it; this writes it, the new parcel first — refused there, nothing changes.
   */
  turnBackAtHub(
    parcelId: string,
    input: { quote: ShipmentQuote; hub: { mdpId: string; name: string; zone: string }; toAgentDid: string; receiverMobile: string; shippingPolicy: ShippingPolicy; by: string; reason?: string },
    now: number = Date.now(),
  ): { calledOff: Parcel; back: Parcel } {
    const parcel = this.require(parcelId);
    this.refuseIfHeld(parcel);
    if (parcel.status !== 'At_MDP' || parcel.atMdpId !== input.hub.mdpId) throw refused('INVALID_STATE', said('refuse.parcel.parcelIdIsNotAtHubName', { parcelId, hubName: input.hub.name }));
    if (!parcel.vendorId) throw refused('INVALID_STATE', said('refuse.parcel.parcelIdIsNotAStoreS', { parcelId }));
    const at = new Date(now).toISOString();
    const back = this.mintBringingBack(parcel, input, at);
    // The one called off: closed, pointing at the one bringing it back, and out of any bag.
    parcel.status = 'Returned';
    parcel.returnParcelId = back.parcelId;
    parcel.toteId = undefined;
    this.scan(parcel, 'Returned', input.by, input.reason ? said('scanNote.calledOffByStoreWhy', { hub: input.hub.name, parcel: back.parcelId, reason: input.reason }) : said('scanNote.calledOffByStore', { hub: input.hub.name, parcel: back.parcelId }), { at });
    this.media.anchorParcelTerminal(parcel.parcelId);
    this.persist(parcel);
    return { calledOff: parcel, back };
  }

  /**
   * A STORE'S BOX GOING TO ITS DOOR AS A LOAD THAT NO DRIVER TOOK, SENT TO A SHOP INSTEAD (the user, 2026-10-27: "Switch to a
   * shop"): still at the hub, it goes on as a new parcel from there, the store paying for it — as a parcel turned round at a
   * hub does. The one called off points at it now, and no longer at the withdrawn load.
   */
  rerouteGoingHome(
    parcelId: string,
    input: { quote: ShipmentQuote; hub: { mdpId: string; name: string; zone: string }; toAgentDid: string; receiverMobile: string; shippingPolicy: ShippingPolicy; by: string; reason?: string },
    now: number = Date.now(),
  ): { calledOff: Parcel; back: Parcel } {
    const parcel = this.require(parcelId);
    if (parcel.status !== 'Returned' || !parcel.returnLoad || parcel.atMdpId !== input.hub.mdpId) throw refused('INVALID_STATE', said('refuse.parcel.parcelIdIsNotWaitingAtHubName', { parcelId, hubName: input.hub.name }));
    const at = new Date(now).toISOString();
    const withdrawn = parcel.returnLoad.code;
    const back = this.mintBringingBack(parcel, input, at);
    parcel.returnParcelId = back.parcelId;
    parcel.returnLoad = undefined;
    this.scan(parcel, 'Returned', input.by, said('scanNote.storeDoorLoadWithdrawn', { load: withdrawn, parcel: back.parcelId }), { at });
    this.persist(parcel);
    return { calledOff: parcel, back };
  }

  /** The parcel bringing a store's box back from a hub, minted there: the same box, paid by the store, at the hub from its first moment. */
  private mintBringingBack(
    parcel: Parcel,
    input: { quote: ShipmentQuote; hub: { mdpId: string; name: string; zone: string }; toAgentDid: string; receiverMobile: string; shippingPolicy: ShippingPolicy },
    at: string,
  ): Parcel {
    if (!parcel.vendorId) throw refused('INVALID_STATE', said('refuse.parcel.parcelIdIsNotAStoreS', { parcelId: parcel.parcelId }));
    const { parcel: back, paid } = this.createInbound({
      vendorId: parcel.vendorId,
      externalOrderId: parcel.externalOrderId,
      originZone: input.hub.zone,
      handInMdpId: input.hub.mdpId,
      destAgentDid: input.toAgentDid,
      // The store collects its own goods again: its own number, not the buyer's.
      buyerMobile: input.receiverMobile,
      // THE SAME BOX, as a return of an uncollected parcel is: copied, never re-measured, and its photo the first leg's.
      size: parcel.size,
      dimensionsCm: parcel.dimensionsCm,
      weightKg: parcel.weightKg,
      declaredValue: parcel.declaredValue,
      contentPhotoRef: parcel.contentPhotoRef ?? 'return',
      photoOfParcel: parcel.parcelId,
      fragile: parcel.fragile,
      natureCode: parcel.natureCode,
      items: parcel.items,
      shippingPolicy: input.shippingPolicy,
      routeMode: 'locked',
      quote: input.quote,
      returnOf: { parcelId: parcel.parcelId, atMdpId: input.hub.mdpId, at },
    });
    if (!paid) {
      // The balance was checked before this was asked, and moved in between. Nothing is left behind half-made.
      back.status = 'Voided';
      this.scan(back, 'Voided', 'network', said('scanNote.backNotPaid'));
      this.persist(back);
      throw refused('WALLET_INSUFFICIENT', said('refuse.parcel.topUpFirstBringingItBack', { amount: numberShown((back.shipmentCost ?? 0).toFixed(2), back.shipmentCost ?? 0, 2), currency: parcelCurrency(back) }));
    }
    // At the hub from its first moment: the goods never went back to the store, so they were never in its hands.
    back.status = 'At_MDP';
    back.atMdpId = input.hub.mdpId;
    back.custody = [{ holderId: input.hub.name, holderKind: 'hub', from: at, ...noteLine(said('custodyNote.calledOffTurnedRound', { parcel: parcel.parcelId })) }];
    this.scan(back, 'At_MDP', input.hub.name, said('scanNote.calledOffNewLabel', { hub: input.hub.name, parcel: parcel.parcelId }), { at });
    this.persist(back);
    this.startsAtHub(back, input.hub.mdpId);
    return back;
  }

  /**
   * 2026-11-06 — A PARCEL MADE AT A HUB STARTS ITS JOURNEY THERE, and says so as one handed in at a hub does: its plan is
   * kept from this hub (JourneyPlanService), so its sort follows it and plan versus actual reads it. Only a withdrawal said
   * so before; a store's call-off and the two turned to a shop from a withdrawn load had no plan at all (movement unification).
   */
  private startsAtHub(back: Parcel, mdpId: string): void {
    void this.events.publish(GlosEvent.Pudo.ParcelTakenInAtHub, { parcelId: back.parcelId, mdpId }, { source: 'pudo' }).catch(() => undefined);
  }

  /**
   * A PERSON'S PARCEL WITHDRAWN BY STAFF AT A HUB (the user, 2026-10-27: "Back to its shop, sender pays"): turned round there,
   * as a new parcel to the shop it was handed in at, addressed to its sender — whose code it carries, read in the Send app
   * under their number — and paid for in cash at that counter as they collect it. What was carried is not given back. The
   * same box: its new label goes over the old one at the hub.
   */
  turnRoundForSender(
    parcelId: string,
    input: { quote: ShipmentQuote; hub: { mdpId: string; name: string; zone: string }; toAgentDid: string; by: string; reason?: string },
    now: number = Date.now(),
  ): { withdrawn: Parcel; back: Parcel } {
    const parcel = this.require(parcelId);
    this.refuseIfLost(parcel);
    this.refuseIfHeld(parcel);
    if (parcel.vendorId) throw refused('INVALID_STATE', said('refuse.parcel.parcelIdIsAStoreSParcel', { parcelId }));
    if (parcel.status !== 'At_MDP' || parcel.atMdpId !== input.hub.mdpId) throw refused('INVALID_STATE', said('refuse.parcel.parcelIdIsNotAtHubName', { parcelId, hubName: input.hub.name }));
    if (parcel.returnOf) throw refused('INVALID_STATE', said('refuse.parcel.parcelIdIsTakingGoodsBackTo', { parcelId }));
    const at = new Date(now).toISOString();
    const back = this.mintForSender(parcel, input, at);
    // The one withdrawn: closed, pointing at the one taking it back, and out of any bag.
    parcel.status = 'Returned';
    parcel.returnParcelId = back.parcelId;
    parcel.toteId = undefined;
    this.scan(parcel, 'Returned', input.by, input.reason ? said('scanNote.withdrawnAtHubWhy', { hub: input.hub.name, parcel: back.parcelId, reason: input.reason }) : said('scanNote.withdrawnAtHub', { hub: input.hub.name, parcel: back.parcelId }), { at });
    this.media.anchorParcelTerminal(parcel.parcelId);
    this.persist(parcel);
    return { withdrawn: parcel, back };
  }

  /**
   * HELD AT THE HUB FOR ITS SENDER'S PAYMENT (the user, 2026-10-27: "Mobile money first"): a person's goods coming back to
   * them, while they pay for a load to their own door. Not sorted on before `until`; out of any bag it was sorted into.
   */
  holdForDoor(parcelId: string, until: number, by: string, now: number = Date.now()): Parcel {
    const parcel = this.require(parcelId);
    this.refuseIfHeld(parcel);
    if (parcel.vendorId || !parcel.returnOf || parcel.status !== 'At_MDP') throw refused('INVALID_STATE', said('refuse.parcel.parcelIdIsNotAPersonS', { parcelId }));
    parcel.doorHold = { until: new Date(until).toISOString() };
    parcel.toteId = undefined;
    this.scan(parcel, 'At_MDP', by, said('scanNote.setAside', { until: clockShown(`${new Date(until).toISOString().slice(11, 16)} UTC`, new Date(until).toISOString()) }), { at: new Date(now).toISOString() });
    this.persist(parcel);
    return parcel;
  }

  /** The payment did not come, or was given up: it carries on to the shop, as its label says. */
  releaseDoorHold(parcelId: string, why: SayValue, now: number = Date.now()): Parcel {
    const parcel = this.require(parcelId);
    if (!parcel.doorHold) return parcel;
    parcel.doorHold = undefined;
    this.scan(parcel, parcel.status, 'network', said('scanNote.noLongerSetAside', { why }), { at: new Date(now).toISOString() });
    this.persist(parcel);
    return parcel;
  }

  /**
   * A PERSON'S GOODS GOING TO THEIR DOOR AS A LOAD THAT NO DRIVER TOOK, SENT TO THE SHOP INSTEAD (2026-10-27): still at the
   * hub, they go on as a new parcel to the shop, paid for there in cash as they are collected — as goods turned round at a
   * hub are. The one going home points at it now, and no longer at the withdrawn load.
   */
  rerouteForSender(parcelId: string, input: { quote: ShipmentQuote; hub: { mdpId: string; name: string; zone: string }; toAgentDid: string; by: string }, now: number = Date.now()): { calledOff: Parcel; back: Parcel } {
    const parcel = this.require(parcelId);
    if (parcel.vendorId || parcel.status !== 'Returned' || !parcel.returnLoad || parcel.atMdpId !== input.hub.mdpId) throw refused('INVALID_STATE', said('refuse.parcel.parcelIdIsNotWaitingAtHubName2', { parcelId, hubName: input.hub.name }));
    const at = new Date(now).toISOString();
    const withdrawn = parcel.returnLoad.code;
    const back = this.mintForSender(parcel, input, at);
    parcel.returnParcelId = back.parcelId;
    parcel.returnLoad = undefined;
    this.scan(parcel, 'Returned', input.by, said('scanNote.senderDoorLoadWithdrawn', { load: withdrawn, parcel: back.parcelId }), { at });
    this.persist(parcel);
    return { calledOff: parcel, back };
  }

  /** The parcel taking a person's goods back from a hub to the shop they were handed in at: theirs, collected and paid for there. */
  private mintForSender(parcel: Parcel, input: { quote: ShipmentQuote; hub: { mdpId: string; name: string; zone: string }; toAgentDid: string }, at: string): Parcel {
    const dest = this.agents.get(input.toAgentDid);
    const quote = input.quote;
    const chosen = quote.locked;
    const parcelId = `PUD-${randomBytes(5).toString('hex').toUpperCase()}`;
    const anchorTxId = this.ledger.anchor({ p: parcelId, s: parcel.senderPhoneHash ?? 'sender', o: input.hub.mdpId, d: dest.did, at }).txId;
    const back: Parcel = {
      parcelId,
      did: this.mintShipmentDid(parcelId, 'outbound'),
      direction: 'outbound',
      // THE SAME BOX, measured as it was: re-measured, it could change size between two legs of one journey.
      size: parcel.size,
      dimensionsCm: parcel.dimensionsCm,
      weightKg: parcel.weightKg,
      cargoClass: parcel.cargoClass,
      natureCode: parcel.natureCode,
      fragile: parcel.fragile ?? false,
      // From the hub: its journey starts there (JourneyPlanService reads handInMdpId) — never at a shop as this parcel.
      originZone: input.hub.zone,
      handInMdpId: input.hub.mdpId,
      destZone: dest.zone,
      destAgentDid: dest.did,
      // Paid in cash at the counter it comes back to: that shop's company collects it.
      collectingEntityId: this.agents.entityIdOf(dest),
      // Its sender's on both sides: they sent it, and it comes back to them.
      senderMobile: parcel.senderMobile,
      senderPhoneHash: parcel.senderPhoneHash,
      receiverMobile: parcel.senderMobile === 'app' ? '' : parcel.senderMobile,
      receiverPhoneHash: parcel.senderPhoneHash,
      ...(parcel.test ? { test: true as const } : {}),
      paymentMode: 'cash',
      status: 'At_MDP',
      atMdpId: input.hub.mdpId,
      trackingKey: `T-${randomBytes(5).toString('hex').toUpperCase()}`,
      routeMode: 'locked',
      routeKm: quote.totalKm,
      lockedPerKm: quote.perKm.min,
      nodeFees: quote.nodeFees,
      stopFees: stopFeesOf(quote),
      ...passOnFeesOf(quote),
      ...zoneStampOf(quote),
      transportCost: chosen.transport,
      platformFee: Math.round((chosen.total - chosen.base) * 100) / 100,
      platformFeePct: quote.platformFeePct,
      rateStack: { costOfRiskPct: quote.rates.costOfRiskPct, profitOnRiskPct: quote.rates.profitOnRiskPct, marginPct: quote.rates.marginPct },
      transportFactor: quote.transportFactor,
      taxPct: quote.tax.ratePct,
      taxLabel: quote.tax.label,
      shipmentTax: chosen.tax,
      shipmentProvision: chosen.provision,
      currency: quote.currency,
      fx: quote.fx,
      sellerEntityId: quote.sellerEntityId,
      // GROSS: the cash the counter takes as it is collected. Nothing is held for it, so its ceiling is the same figure.
      shipmentCost: chosen.gross,
      ceilingCost: chosen.gross,
      ceilingTax: chosen.tax,
      ceilingProvision: chosen.provision,
      paidStatus: 'unpaid',
      payAtCollection: { amount: chosen.gross, currency: quote.currency, tax: chosen.tax, provision: chosen.provision },
      acceptedAt: at,
      // Its own code, shown to its sender in the Send app under their number: they collect it themselves.
      otp: releaseOtp(),
      otpAttempts: 0,
      // The same box, born where the first one was.
      birthplace: parcel.birthplace,
      returnOf: { parcelId: parcel.parcelId, atMdpId: input.hub.mdpId, at },
      custody: [{ holderId: input.hub.name, holderKind: 'hub', from: at, ...noteLine(said('custodyNote.withdrawnTurnedRound', { parcel: parcel.parcelId })) }],
      scans: [{ at, status: 'At_MDP', by: input.hub.name, ...noteLine(said('scanNote.withdrawnNewLabel', { hub: input.hub.name, parcel: parcel.parcelId })), anchorTxId }],
    };
    back.label = this.label(back, dest.shopName);
    this.persist(back);
    // Kept by the account that sent the first one, on both sides — or by the number, until an account is certain of it.
    const owner = this.senderOf(parcel).owner ?? this.accountAt(parcel.senderPhoneHash);
    this.keep(parcelId, { sender: owner, receiver: owner });
    this.startsAtHub(back, input.hub.mdpId);
    return back;
  }

  /**
   * 2026-12-18 (L20) — A PERSON'S PARCEL NOBODY COLLECTED, GOING BACK TO ITS SENDER (the couriers' practice: goods nobody collects go
   * back to whoever sent them, the sender paying the way back — the rule "who pays for a load": the poster pays). Its sender said yes in
   * the Send app: a new parcel from the shop holding the box to the shop it was handed in at, addressed to its sender, priced as a
   * parcel of that size on that way today and paid in cash at that counter as they collect it (as a parcel turned round at a hub is).
   * The same box, already in the holding shop's hands: it starts there as taken in — its new label goes over the old one. ReturnService
   * decides it may, prices it and closes the first one; this writes the new one.
   */
  mintBackFromShop(
    parcel: Parcel,
    input: { quote: ShipmentQuote; fromAgentDid: string; toAgentDid: string; /** 2026-12-18 — the days it waited, paid with the way back, in the quote's money. */ holding?: { amount: number; days: number } },
    now: number = Date.now(),
  ): Parcel {
    const from = this.agents.get(input.fromAgentDid);
    const dest = this.agents.get(input.toAgentDid);
    const quote = input.quote;
    const chosen = quote.locked;
    // 2026-12-18 — the counter takes both in one sum; the holding half is no shipping price, so it carries no tax of its own.
    const held = input.holding && input.holding.amount > 0 ? input.holding : undefined;
    const due = Math.round((chosen.gross + (held?.amount ?? 0)) * 100) / 100;
    const at = new Date(now).toISOString();
    const parcelId = `PUD-${randomBytes(5).toString('hex').toUpperCase()}`;
    const anchorTxId = this.ledger.anchor({ p: parcelId, s: parcel.senderPhoneHash ?? 'sender', o: from.did, d: dest.did, at }).txId;
    const back: Parcel = {
      parcelId,
      did: this.mintShipmentDid(parcelId, 'outbound'),
      direction: 'outbound',
      size: parcel.size,
      dimensionsCm: parcel.dimensionsCm,
      weightKg: parcel.weightKg,
      cargoClass: parcel.cargoClass,
      natureCode: parcel.natureCode,
      fragile: parcel.fragile ?? false,
      originZone: from.zone,
      originAgentDid: from.did,
      destZone: dest.zone,
      destAgentDid: dest.did,
      collectingEntityId: this.agents.entityIdOf(dest),
      senderMobile: parcel.senderMobile,
      senderPhoneHash: parcel.senderPhoneHash,
      receiverMobile: parcel.senderMobile === 'app' ? '' : parcel.senderMobile,
      receiverPhoneHash: parcel.senderPhoneHash,
      ...(parcel.test ? { test: true as const } : {}),
      paymentMode: 'cash',
      status: 'At_PUDO',
      trackingKey: `T-${randomBytes(5).toString('hex').toUpperCase()}`,
      routeMode: 'locked',
      routeKm: quote.totalKm,
      lockedPerKm: quote.perKm.min,
      nodeFees: quote.nodeFees,
      stopFees: stopFeesOf(quote),
      ...passOnFeesOf(quote),
      ...zoneStampOf(quote),
      transportCost: chosen.transport,
      platformFee: Math.round((chosen.total - chosen.base) * 100) / 100,
      platformFeePct: quote.platformFeePct,
      rateStack: { costOfRiskPct: quote.rates.costOfRiskPct, profitOnRiskPct: quote.rates.profitOnRiskPct, marginPct: quote.rates.marginPct },
      transportFactor: quote.transportFactor,
      taxPct: quote.tax.ratePct,
      taxLabel: quote.tax.label,
      shipmentTax: chosen.tax,
      shipmentProvision: chosen.provision,
      currency: quote.currency,
      fx: quote.fx,
      sellerEntityId: quote.sellerEntityId,
      shipmentCost: chosen.gross,
      ceilingCost: chosen.gross,
      ceilingTax: chosen.tax,
      ceilingProvision: chosen.provision,
      paidStatus: 'unpaid',
      payAtCollection: { amount: due, currency: quote.currency, tax: chosen.tax, provision: chosen.provision, ...(held ? { holding: held.amount, holdingDays: held.days } : {}) },
      acceptedAt: at,
      otp: releaseOtp(),
      otpAttempts: 0,
      birthplace: parcel.birthplace,
      returnOf: { parcelId: parcel.parcelId, atAgentDid: from.did, at },
      custody: [{ holderId: from.did, holderKind: 'shop', from: at, ...noteLine(said('custodyNote.uncollectedGoingBack', { parcel: parcel.parcelId })) }],
      scans: [{ at, status: 'At_PUDO', by: from.did, ...noteLine(said('scanNote.uncollectedBackToSender', { shop: from.shopName, parcel: parcel.parcelId })), anchorTxId }],
    };
    back.label = this.label(back, dest.shopName);
    this.placeTakenIn(back, from.did);
    this.persist(back);
    const owner = this.senderAccountOf(parcel);
    this.keep(parcelId, { sender: owner, receiver: owner });
    void this.events.publish(GlosEvent.Pudo.ParcelAccepted, { parcelId, agentDid: from.did, destZone: back.destZone, mode: 'cash' }, { source: 'pudo' }).catch(() => undefined);
    return back;
  }

  /**
   * A STORE'S PARCEL CALLED OFF AT A HUB, GOING TO THE STORE'S OWN DOOR AS A LOAD (the user, 2026-10-27: "As a load to its
   * door"): closed as Returned, pointing at the load that carries it, and out of any bag. The hub holds the box until it hands
   * it to the load's driver, by their pass (handOnHome).
   */
  closeAsGoingHome(parcelId: string, load: { freightId: string; code: string }, hubName: string, by: string, reason: string | undefined, now: number = Date.now()): Parcel {
    const parcel = this.require(parcelId);
    this.refuseIfHeld(parcel);
    if (parcel.status !== 'At_MDP') throw refused('INVALID_STATE', said('refuse.parcel.parcelIdIsNotAtAHub', { parcelId }));
    parcel.status = 'Returned';
    parcel.returnLoad = { freightId: load.freightId, code: load.code };
    parcel.toteId = undefined;
    // A person's goods going to their own door, paid first (2026-10-27): nothing is due at a counter any more.
    parcel.payAtCollection = undefined;
    parcel.doorHold = undefined;
    const home = { hub: hubName, code: load.code, ...(reason ? { reason } : {}) };
    const who = parcel.vendorId ? (reason ? 'scanNote.goingHomeStoreWhy' : 'scanNote.goingHomeStore') : reason ? 'scanNote.goingHomeSenderWhy' : 'scanNote.goingHomeSender';
    this.scan(parcel, 'Returned', by, said(who, home), { at: new Date(now).toISOString() });
    this.media.anchorParcelTerminal(parcel.parcelId);
    this.persist(parcel);
    return parcel;
  }

  /** A box going to its store's door, handed on: by the hub to the load's driver, then by the driver to the store. Custody only. */
  handOnHome(parcelId: string, to: { kind: CustodyKind; id: string }, note: string | Said, at: string): Parcel {
    const parcel = this.require(parcelId);
    if (parcel.status !== 'Returned' || !parcel.returnLoad) throw refused('INVALID_STATE', said('refuse.parcel.parcelIdIsNotGoingToA', { parcelId }));
    this.handTo(parcel, to.kind, to.id, note, { at });
    this.persist(parcel);
    return parcel;
  }

  /**
   * 2026-12-16 — A BOX STAFF CLOSED, ON ITS WAY TO THE HUB (E8, `shopDoes: 'to_hub'`; closed-box.service.ts): handed on by the shop to
   * a driver, then by the driver to the hub, as any hand-over is — its custody chain and its trail both written, so custody is never
   * broken. Custody only: it stays closed. Only such a box, not yet dealt with; the service refuses everything else in words first.
   */
  moveClosedBox(parcelId: string, to: { kind: CustodyKind; id: string }, by: string, note: Said, now: number = Date.now()): Parcel {
    const parcel = this.require(parcelId);
    if (parcel.status !== 'Voided' || !parcel.disposal?.toHub || parcel.disposal.done) throw refused('INVALID_STATE', said('refuse.closedBox.notGoingToAHub', { parcel: parcelId }));
    const step = this.stepAt(parcel, new Date(now).toISOString());
    this.handTo(parcel, to.kind, to.id, note, step);
    this.scan(parcel, parcel.status, by, note, step);
    return parcel;
  }

  /** 2026-12-16 — the boxes staff closed that go to a hub and are not dealt with yet: all of them, or those for one hub. */
  closedBoxes(mdpId?: string): Parcel[] {
    return this.parcelsClosedBox.of(mdpId ?? '*').filter((p) => closedBoxOpen(p) && (!mdpId || p.disposal!.toHub!.mdpId === mdpId));
  }

  /** 2026-12-16 — …and at the end, what staff did with it under the rule: nobody of the network holds it any more. */
  endClosedBox(parcelId: string, by: string, note: Said, now: number = Date.now()): Parcel {
    const parcel = this.require(parcelId);
    if (parcel.status !== 'Voided' || !parcel.disposal?.toHub || !parcel.disposal.done) throw refused('INVALID_STATE', said('refuse.closedBox.notGoingToAHub', { parcel: parcelId }));
    const step = this.stepAt(parcel, new Date(now).toISOString());
    const open = (parcel.custody ?? []).find((l) => !l.to);
    if (open) open.to = step.at;
    this.scan(parcel, parcel.status, by, note, step);
    // 2026-12-16 — the end has its own words wherever the trail is read: "Dealt with under the country's rule (what was done)", never
    // "Voided" (the status value stays Voided: every list and rule that reads it is left as it was).
    parcel.scans[parcel.scans.length - 1].dealtWith = parcel.disposal.done.after as ParcelScan['dealtWith'];
    this.persist(parcel);
    return parcel;
  }

  /**
   * 2026-12-17 — KEPT ABOARD WHEN THE SHIFT ENDED (E13, left-aboard.service.ts): a step on the trail of each parcel of a bag its driver
   * kept aboard, with why — its status and its custody unchanged (the driver still answers for it). Only a parcel on a vehicle; the
   * others are passed over. `by` names who said it (the driver, SeeBuyGet staff, or SeeBuyGet), never a pass or an account, so the
   * step is no hand-over of its own. Written together. How many were written.
   */
  noteLeftAboard(parcelIds: readonly string[], by: string, note: Said, why: NonNullable<ParcelScan['leftAboard']>, at: string): number {
    let written = 0;
    this.writeTogether(() => {
      for (const id of parcelIds) {
        const parcel = this.parcels.get(id);
        if (!parcel || parcel.status !== 'On_Bus') continue;
        this.scan(parcel, parcel.status, by, note, this.stepAt(parcel, at));
        parcel.scans[parcel.scans.length - 1].leftAboard = why;
        this.persist(parcel);
        written += 1;
      }
    });
    return written;
  }

  /**
   * The label of a parcel turned round at this hub — printed there and put over the old one (2026-10-27). Only that: a hub
   * prints no other parcel's label, and one that has left reads as not there.
   */
  hubLabel(mdpId: string, parcelId: string): PhygitalLabel {
    const p = this.parcels.get(parcelId);
    if (!p || !p.returnOf || p.returnOf.atMdpId !== mdpId || p.status !== 'At_MDP' || p.atMdpId !== mdpId) throw refused('NOT_FOUND', said('refuse.parcel.noParcelTurnedRoundHereIs', { parcelId }));
    if (!p.label) throw refused('INVALID_STATE', said('refuse.parcel.itsLabelIsNotIssuedYet'));
    return p.label;
  }

  /**
   * READING B — A STORE'S PARCEL TAKEN IN AT A HUB, scanned off the pallet or carton it came on: the store parts with it
   * and the hub answers for it from here (custody: the store → the hub, under the hub's name as a bag's parcels are), and
   * it waits at the hub for its sort like a parcel out of a bag. Only the store's own parcel booked for this hub, paid,
   * and in nobody else's hands yet — refused, in words the hub can act on, before anything is written.
   */
  takeInAtHub(parcelId: string, hub: { mdpId: string; name: string }, note: string | Said, now: number = Date.now()): Parcel {
    const parcel = this.require(parcelId);
    this.refuseIfHeld(parcel);
    if (parcel.handInMdpId !== hub.mdpId) throw refused('WRONG_PUDO', said('refuse.parcel.parcelIdIsNotBookedToBe', { parcelId, hubName: hub.name }));
    if (parcel.status === 'Voided') throw refused('INVALID_STATE', said('refuse.parcel.parcelIdWasWithdrawnByTheStore', { parcelId }));
    if (parcel.status !== 'Created') throw refused('INVALID_STATE', said('refuse.parcel.parcelIdWasTakenInAlreadyStatus', { parcelId, status: codeSaid('parcel', parcel.status) }));
    if (parcel.paidStatus !== 'ParcelPaid') throw refused('INVALID_STATE', said('refuse.parcel.parcelIdIsNotPaidForYet', { parcelId }));
    const step: Step = { at: new Date(now).toISOString() };
    parcel.status = 'At_MDP';
    parcel.atMdpId = hub.mdpId;
    this.handTo(parcel, 'hub', hub.name, note, step);
    this.scan(parcel, 'At_MDP', hub.name, note, step);
    this.parcels.set(parcel.parcelId, parcel);
    return parcel;
  }

  /**
   * 2026-11-09 — FROM A HUB'S OWN COUNTER TO ITS FLOOR, BY HAND (the owner: "Sort and hand out"): a parcel taken in at the
   * counter crosses to the hub when the hub sorts it — no bag, no driver, the same building. Only a parcel the counter holds
   * and has not bagged.
   */
  takeAcrossFromCounter(parcelId: string, hub: { mdpId: string; name: string }, counterDid: string, now: number = Date.now()): Parcel {
    const parcel = this.require(parcelId);
    this.refuseTakeAcross(parcel, hub, counterDid);
    const step: Step = { at: new Date(now).toISOString() };
    parcel.status = 'At_MDP';
    parcel.atMdpId = hub.mdpId;
    this.handTo(parcel, 'hub', hub.name, said('scanNote.handedAcross'), step);
    this.scan(parcel, 'At_MDP', hub.name, said('scanNote.handedAcross'), step);
    this.routeKeeper?.arrived(parcel, hub.mdpId, hub.name);
    this.parcels.set(parcel.parcelId, parcel);
    return parcel;
  }

  /**
   * 2026-12-10 — what taking a parcel across from the counter refuses, asked on its own: a sort asks it before anything of the
   * sort is written (MdpService.sortParcel — refuse before you write).
   */
  refuseTakeAcross(parcel: Parcel, hub: { mdpId: string; name: string }, counterDid: string): void {
    this.refuseIfLost(parcel);
    this.refuseIfHeld(parcel);
    if (parcel.status !== 'At_PUDO' || custodianOf(parcel)?.holderId !== counterDid) throw refused('INVALID_STATE', said('refuse.parcel.parcelIdIsNotAtHubNameS', { parcelId: parcel.parcelId, hubName: hub.name }));
    if (parcel.toteId) throw refused('INVALID_STATE', said('refuse.parcel.parcelIdIsInABagAt', { parcelId: parcel.parcelId }));
  }

  /**
   * 2026-11-09 — FROM A HUB'S FLOOR TO ITS OWN COUNTER, BY HAND: sorted for the hub's counter, the parcel is put on the
   * counter's shelf there and then — carried across, then received as any shop receives it (its slot first, its code live).
   */
  acrossToCounter(parcelId: string, hub: { mdpId: string; name: string }, counterDid: string, now: number = Date.now()): { parcelId: string; status: string; binSlot: string } {
    const parcel = this.require(parcelId);
    this.refuseIfLost(parcel);
    this.refuseIfHeld(parcel);
    if (parcel.status !== 'At_MDP' || parcel.atMdpId !== hub.mdpId) throw refused('INVALID_STATE', said('refuse.parcel.parcelIdIsNotOnHubNameS2', { parcelId, hubName: hub.name }));
    if (!this.shelfTakes(counterDid, [parcelId])) throw refused('SHELF_FULL', said('refuse.parcel.theCounterSShelfHasNo', { parcelId }));
    const step: Step = { at: new Date(now).toISOString() };
    parcel.status = 'On_Bus';
    this.handTo(parcel, 'hub', hub.name, said('scanNote.carriedAcross'), step);
    this.scan(parcel, 'On_Bus', hub.name, said('scanNote.carriedAcross'), step);
    this.parcels.set(parcel.parcelId, parcel);
    return parcel.direction === 'inbound' ? this.shelve(parcelId, counterDid) : this.arrive(parcelId, counterDid);
  }

  /**
   * Hand the parcel to somebody: close whoever was holding it, open a leg for whoever now is.
   *
   * One door for every transfer, so the chain cannot grow a gap the day a new path is added — a gap being
   * precisely the thing that makes a damage claim unanswerable. Idempotent about the obvious: handing it to
   * the party already holding it does nothing rather than inventing a hand-off that did not happen.
   */
  private handTo(parcel: Parcel, holderKind: CustodyKind, holderId: string, note?: string | Said, step: Step = stepNow()): void {
    const { at } = step;
    parcel.custody = parcel.custody ?? [];
    const open = parcel.custody.find((l) => !l.to);
    if (open && open.holderKind === holderKind && open.holderId === holderId) return;
    if (open) open.to = at;
    // 2026-12-09 — a note the server wrote is kept as its phrase beside its English (noteSaid), so a reader is told it in their
    // language; words as they are (an older caller's, a person's) stay as written (the owner: "go ahead with the weaknesses", C2).
    const said_ = note === undefined || typeof note === 'string' ? undefined : note;
    parcel.custody.push({ holderId, holderKind, from: at, note: note === undefined ? undefined : noteText(note), ...(said_ ? { noteSaid: said_ } : {}), ...(step.receivedAt ? { receivedAt: step.receivedAt } : {}) });
  }

  /**
   * When this parcel's next step was done (round 23): the phone's time within limits, never before anything already on
   * its record — a step on its timeline or a hand-over in its chain — nor before `after`, a step it follows elsewhere.
   */
  private stepAt(parcel: Parcel, observedAt: string | undefined, after: Array<string | undefined> = []): Step {
    return handedAt(observedAt, Date.now(), [...parcel.scans.map((s) => s.at), ...(parcel.custody ?? []).map((l) => l.from), ...after]);
  }

  /** The same, for a step on this parcel that is written elsewhere (a bag filled). Nothing is written here. */
  stepOf(parcelId: string, observedAt: string | undefined): Step {
    return this.stepAt(this.require(parcelId), observedAt);
  }

  /**
   * 2026-12-20 — THE KIND OF VEHICLE OF THE LEG ENDING NOW, frozen on the parcel once (last-leg.ts): the vehicle the driver holding it is
   * coupled to at this moment, `unknown` where none, `none` where no driver held it. Called before the hand-over that closes the leg.
   */
  private stampLastLeg(parcel: Parcel): void {
    stampLastLeg(parcel, (did) => this.fleet.vehicleForDriver(did)?.vehicleClass);
  }

  /** Close the chain: nobody holds it any more (it was delivered, or it never left). */
  private endCustody(parcel: Parcel): void {
    const open = (parcel.custody ?? []).find((l) => !l.to);
    if (open) open.to = new Date().toISOString();
  }

  /**
   * The driver behind a badge, for the custody chain. A badge is what gets scanned; a DID is who is
   * answerable — and the chain must name the second. An unknown badge falls back to the badge itself
   * rather than dropping the leg: a hand-off we cannot fully identify still happened.
   */
  private driverIdOf(badgeId: string): string {
    try {
      return this.fleet.resolveBadge(badgeId)?.driverDid ?? badgeId;
    } catch {
      return badgeId;
    }
  }

  /* ------------------------------------------------- round 38 — the custody cap -- */

  /** Loads on the road, for the rider cap: DispatchService registers what a rider carries and has delivered (a hook, not a dependency). */
  private riderLoads?: (driverDid: string) => { carrying: number; delivered: number };
  registerRiderLoads(fn: (driverDid: string) => { carrying: number; delivered: number }): void {
    this.riderLoads = fn;
  }

  /**
   * 2026-11-05 — the kilos left on a driver's vehicle, everything aboard counted (DispatchService.remainingCapacity), as the
   * hub's bag is weighed (MdpService.registerRoom). Registered by dispatch, for the same reason. Without it a counter weighs
   * a parcel against an empty vehicle, as it did.
   */
  private roomOf?: (driverDid: string) => number | undefined;
  registerRoom(fn: (driverDid: string) => number | undefined): void {
    this.roomOf = fn;
  }

  /**
   * WHERE A SHOP STANDS: the parcels in its hands — taken in and not yet handed on, or arrived and not yet collected — and
   * those it has handed on: to a driver from its counter, or to the person who collects them. Nothing when its company caps
   * no shop, or its cap is lifted.
   */
  shopStanding(agentDid: string): CustodyStanding | undefined {
    let agent;
    try {
      agent = this.agents.get(agentDid);
    } catch {
      return undefined;
    }
    const entity = this.entities.forJurisdiction(this.agents.countryOf(agent));
    const rule = entity ? this.entities.custodyCapsFor(entity.entityId).shop : undefined;
    if (!rule) return undefined;
    let holds = 0;
    // Handed on or handed out, counted the same way for the archived part — once, and kept (2026-11-29). Nothing archived is held.
    const done = (p: Parcel): number =>
      (p.originAgentDid === agentDid && HANDED_ON_FROM_ORIGIN.includes(p.status) && !this.isSameShop(p) ? 1 : 0) + (p.destAgentDid === agentDid && p.status === 'Delivered' ? 1 : 0);
    let completed = this.parcelsOfAgent.archivedFold('completed', agentDid, (old) => old.reduce((n, p) => n + done(p), 0));
    for (const p of this.parcelsOfAgent.of(agentDid)) {
      if (p.originAgentDid === agentDid && p.status === 'At_PUDO') holds += 1;
      else if (p.destAgentDid === agentDid && isCollectable(p.status)) holds += 1;
      // Handed on from here — not a same-shop parcel (2026-11-05), which is still held when it is ready and is completed once,
      // when it is collected (the line below): it counted as held and handed on at once, and twice when collected.
      if (p.originAgentDid === agentDid && HANDED_ON_FROM_ORIGIN.includes(p.status) && !this.isSameShop(p)) completed += 1;
      if (p.destAgentDid === agentDid && p.status === 'Delivered') completed += 1;
    }
    return standingOf('shop', rule, holds, completed);
  }

  /**
   * 2026-12-17 (round 6, E13) — THE FIRST TIME AFTER `since` A PARCEL WENT ONTO THIS DRIVER (under their account or their pass), OR LEFT
   * THEIR HANDS — the step right after theirs, whoever scanned it. A shift end the phone dated earlier is contradicted by it
   * (LeftAboardService.assertNotWorkedSince). Read through the riders' index; nothing where they did not.
   */
  riderActedSince(ids: readonly string[], since: number): string | undefined {
    const mine = new Set(ids.filter(Boolean));
    let first: number | undefined;
    for (const p of this.parcelsOfRider.ofAny([...mine])) {
      p.scans.forEach((s, i) => {
        if (s.status !== 'On_Bus' || !mine.has(s.by)) return;
        for (const step of [s, p.scans[i + 1]]) {
          const at = step ? Date.parse(step.at) : NaN;
          if (at > since && (first === undefined || at < first)) first = at;
        }
      });
    }
    return first === undefined ? undefined : new Date(first).toISOString();
  }

  /**
   * 2026-12-18 — WHETHER A PARCEL IS IN THIS DRIVER'S HANDS NOW (under their account or their pass): its last step scanned onto them, and on
   * the road still. A shift left running is never ended for the driver while one is (shift-breaks.ts forgottenAt).
   */
  inHandsOf(ids: readonly string[]): boolean {
    const mine = new Set(ids.filter(Boolean));
    for (const p of this.parcelsOfRider.ofAny([...mine])) {
      const last = p.scans[p.scans.length - 1];
      if (p.status === 'On_Bus' && last?.status === 'On_Bus' && mine.has(last.by)) return true;
    }
    return false;
  }

  /**
   * WHERE AN INDEPENDENT RIDER STANDS: the parcels in their hands — scanned onto them and not yet off — and the loads they
   * carry; and those they have handed on. A fleet's driver is not capped here: the fleet was vetted and answers for them.
   */
  riderStanding(driverDid: string): CustodyStanding | undefined {
    let driver;
    try {
      driver = this.drivers?.get(driverDid);
    } catch {
      return undefined;
    }
    if (!driver || driver.managerDid) return undefined;
    const entity = this.entities.forJurisdiction(driver.jurisdiction);
    const rule = entity ? this.entities.custodyCapsFor(entity.entityId).rider : undefined;
    if (!rule) return undefined;
    const ids = new Set([driverDid, ...(driver.badgeId ? [driver.badgeId] : [])]);
    let holds = 0;
    // Theirs by index — a parcel scanned onto them under either name, once — and the archived part counted once and kept
    // (2026-11-29): an archived parcel is delivered or cancelled, so it is in nobody's hands.
    const carried = (old: Parcel[], id: string) => old.filter((p) => !UNFINISHED_CUSTODY.includes(p.status) && !(id !== driverDid && p.scans.some((s) => s.status === 'On_Bus' && s.by === driverDid))).length;
    let completed = [...ids].reduce((n, id) => n + this.parcelsOfRider.archivedFold(`completed/${driverDid}`, id, (old) => carried(old, id)), 0);
    const theirs = new Set<Parcel>([...ids].flatMap((id) => this.parcelsOfRider.of(id)));
    for (const p of theirs) {
      const onThem = p.scans.map((s, i) => [s, i] as const).filter(([s]) => s.status === 'On_Bus' && ids.has(s.by));
      if (!onThem.length) continue;
      const last = onThem[onThem.length - 1][1];
      if (last === p.scans.length - 1 && p.status === 'On_Bus') holds += 1; // still in their hands
      else if (!UNFINISHED_CUSTODY.includes(p.status)) completed += 1; // scanned off them since: handed on
    }
    const loads = this.riderLoads?.(driverDid) ?? { carrying: 0, delivered: 0 };
    // Round 39 — a light courier whose ID nobody has seen stays at the starting number until somebody has.
    if (idUnseen(driver)) return unseenStanding(rule, holds + loads.carrying, completed + loads.delivered);
    return standingOf('rider', rule, holds + loads.carrying, completed + loads.delivered);
  }

  /** Round 39 — a shop takes nothing new in without its security declaration in force. Asked before anything is written. */
  private assertShopDeclared(agentDid: string): void {
    if (!this.declarations) return;
    this.declarations.assertShopMayTakeIn(agentDid, this.agents.get(agentDid).shopName);
  }

  /**
   * 2026-11-05 — PRE-DROP-OFF (the owner: "A place in its space"; full: "offer to shops with room but also notify the shop to
   * consider opening more shelf space in their app"). A booking holds one place on its drop-off shop's shelf, so it is
   * refused — before anything is written — where the shelf has no place left once the places held for other bookings are
   * counted, or where a new shop's parcel limit would be passed by what it holds and what is booked to it. The refusal
   * names the nearest shops with room in the same country, and the shop is told in its bell to make room.
   */
  assertRoomToBook(agentDid: string, now: number = Date.now()): void {
    const full = this.noRoomToBook(agentDid, now);
    if (!full) return;
    const shop = this.agents.get(agentDid);
    const shelfFull = full === 'shelf';
    const near = this.shopsWithRoom(shop, now);
    void this.events.publish(GlosEvent.Pudo.BookingTurnedAway, { agentDid, reason: shelfFull ? 'shelf' : 'cap' }, { source: 'pudo' }).catch(() => undefined);
    throw refused('SHOP_FULL', near.length
      ? said('refuse.parcel.shopFullNear', { shopName: shop.shopName, shops: listOfShown(near.map((n) => said('refuse.parcel.shopFullNearOne', { shopName: n.shopName, km: numberShown(String(n.km), n.km) }))) })
      : said('refuse.parcel.shopFullNone', { shopName: shop.shopName }), { agentDid, alternatives: near });
  }

  /** Why a shop could not hold a place for a new booking now — its shelf, or a new shop's parcel limit — or nothing. Asks only. */
  noRoomToBook(agentDid: string, now: number = Date.now()): 'shelf' | 'cap' | undefined {
    if (!this.holds || !this.agents.find(agentDid)) return undefined;
    if (this.shelf.available(agentDid, now) <= 0) return 'shelf';
    const s = this.shopStanding(agentDid);
    return s && s.holds + this.holds.heldAt(agentDid, now) + 1 > s.cap ? 'cap' : undefined;
  }

  /* ------------------------------------------------------------------------------- moving a booking (2026-11-06) -- */

  /**
   * WHAT A BOOKING WOULD COST HANDED IN AT ANOTHER SHOP — the new quote's price, charged the way its first price was: a
   * store's order at its route mode with its cover, a person's send at the locked price they pay at the counter.
   */
  moveCostOf(parcel: Parcel, quote: ShipmentQuote | ParcelCarrierBooked): number {
    if ('entityId' in quote) return quote.price;
    if (parcel.vendorId) {
      const chosen = parcel.routeMode === 'locked' ? quote.locked : quote.flexible;
      const cover = coverFor({ declaredValue: parcel.declaredValue ?? parcel.subtotal, ...quote.insurance });
      return Math.round((chosen.gross + cover.premium) * 100) / 100;
    }
    return quote.locked.gross;
  }

  /**
   * Why this booking cannot move to that shop now, in words for whoever booked it — or nothing. Asked by the preview, and
   * again by the move itself before anything is written.
   */
  moveRefusal(parcel: Parcel, toAgentDid: string, cost: number, now: number = Date.now()): { code: 'INVALID_STATE' | 'NOT_FOUND' | 'NOT_IN_THIS_COUNTRY' | 'SHOP_FULL' | 'WALLET_INSUFFICIENT'; why: Said | string } | undefined {
    // 2026-12-08 — said as phrases: the preview says why in the language its app asks in, and the move refuses with the same.
    if (parcel.status !== 'Created') return { code: 'INVALID_STATE', why: said('refuse.dropOffMove.handedInAlready') };
    if (!parcel.originAgentDid || parcel.handInMdpId || parcel.returnOf || !this.agents.find(parcel.originAgentDid)) return { code: 'INVALID_STATE', why: said('refuse.dropOffMove.notHandedInAtAShop') };
    if (toAgentDid === parcel.originAgentDid) return { code: 'INVALID_STATE', why: said('refuse.dropOffMove.bookedThereAlready') };
    const to = this.agents.find(toAgentDid);
    if (!to || this.agents.isResting(to.did) || this.agents.notOpenYet(to)) return { code: 'NOT_FOUND', why: said('refuse.dropOffMove.shopTakesNoNewParcels') };
    // The rule a booking is made by (assertNamedAtMint): a shop held or past its licence is not named — the same shops a booking may name.
    try {
      this.agents.assertNamedAtMint(toAgentDid, now);
    } catch (err) {
      return { code: 'NOT_FOUND', why: whyOf(err, said('refuse.dropOffMove.shopTakesNoNewParcels')) };
    }
    if (this.agents.countryOf(to) !== this.agents.countryOf(this.agents.get(parcel.originAgentDid))) return { code: 'NOT_IN_THIS_COUNTRY', why: said('refuse.dropOffMove.sameCountryOnly') };
    const full = this.noRoomToBook(toAgentDid, now);
    if (full) return { code: 'SHOP_FULL', why: said(full === 'shelf' ? 'refuse.dropOffMove.shopHasNoPlace' : 'refuse.dropOffMove.shopAtItsLimit', { shop: to.shopName }) };
    if (parcel.vendorId && parcel.paidStatus === 'ParcelPaid') {
      const short = Math.round((cost - (parcel.shipmentCost ?? 0) - this.vendors.balanceOf(parcel.vendorId)) * 100) / 100;
      if (short > 0) return { code: 'WALLET_INSUFFICIENT', why: said('refuse.dropOffMove.balanceShort', { short: numberShown(short.toFixed(2), short, 2) }) };
    }
    return undefined;
  }

  /**
   * 2026-11-06 — A BOOKING MOVED TO ANOTHER DROP-OFF SHOP BY ITS BOOKER (the owner: "moving needs a re-price, but it's not
   * automated by us so the user is aware of the implication"). Never by us: the store, business or sender asks, having
   * seen the new price (DropOffMoveService refuses if it changed since). Before it is handed in only, in the same country,
   * to a shop with room. A paid store order is given its first price back and billed the new one — two entries, so the books
   * say what happened; a person's send is simply priced anew for the counter. The place at the first shop is given back and
   * one held at the new shop; the label is made again; the new shop is told to expect it.
   */
  moveDropOff(parcelId: string, toAgentDid: string, quote: ShipmentQuote | ParcelCarrierBooked, by: string, now: number = Date.now()): { parcel: Parcel; was: number; now: number } {
    const parcel = this.require(parcelId);
    // 2026-11-21 — paid online when booked: the price paid stands at the new shop, nothing more to pay and nothing back (P5-d, the owner:
    // "as recommended").
    const cost = parcel.paidOnline ? (parcel.shipmentCost ?? 0) : this.moveCostOf(parcel, quote);
    const refusal = this.moveRefusal(parcel, toAgentDid, cost, now);
    if (refusal) throw typeof refusal.why === 'string' ? new GlosError(refusal.code, refusal.why) : refused(refusal.code, refusal.why);
    const from = parcel.originAgentDid!;
    const to = this.agents.get(toAgentDid);
    const was = parcel.carrierBooked?.price ?? parcel.shipmentCost ?? 0;
    const paidStore = Boolean(parcel.vendorId && parcel.paidStatus === 'ParcelPaid');
    // The first price back, the new one charged: checked above, so the bill below is covered.
    if (paidStore) this.vendors.rebate(parcel.vendorId!, parcelId, was, 'drop-off moved: the first price given back', parcel.shipmentTax ?? 0, (parcel.shipmentProvision ?? 0) + (parcel.shipmentPremium ?? 0), parcel.fx?.buffer ?? 0);
    // 2026-12-26 — booked with a carrier: the same carrier, at its price from the new shop.
    if ('entityId' in quote) parcel.carrierBooked = quote;
    else if (!parcel.paidOnline) this.repriceFor(parcel, quote, cost);
    if (paidStore && !('entityId' in quote)) {
      const bill = this.vendors.billShipment(parcel.vendorId!, parcelId, cost, quote.fx?.buffer, parcel.shipmentTax ?? 0, Math.round(((parcel.shipmentProvision ?? 0) + (parcel.shipmentPremium ?? 0)) * 100) / 100, { note: 'drop-off moved' });
      if (!bill.paid) throw refused('WALLET_INSUFFICIENT', said('refuse.parcel.theBalanceNoLongerCoversThe'));
    }
    parcel.originAgentDid = toAgentDid;
    parcel.committedNodeDid = toAgentDid;
    parcel.originZone = to.zone;
    // The counter that takes the cash collects; paid online, the company whose account it was paid into keeps it.
    if (!parcel.vendorId && !parcel.paidOnline && !parcel.carrierBooked) parcel.collectingEntityId = this.agents.entityIdOf(to);
    const dest = parcel.destAgentDid ? this.agents.find(parcel.destAgentDid) : undefined;
    if (dest && parcel.paidStatus === 'ParcelPaid') parcel.label = this.label(parcel, dest.shopName);
    parcel.dropOffMoves = [...(parcel.dropOffMoves ?? []), { at: new Date(now).toISOString(), from, to: toAgentDid, by, was, now: cost, currency: parcel.carrierBooked?.currency ?? parcel.currency }];
    const sender = this.senderOf(parcel).owner;
    this.holds?.move(parcelId, toAgentDid, parcel.vendorId ? { vendorId: parcel.vendorId } : { personDid: sender ?? by }, now);
    this.persist(parcel);
    void this.events.publish(GlosEvent.Pudo.DropOffMoved, { parcelId, fromAgentDid: from, originAgentDid: toAgentDid }, { source: 'pudo' }).catch(() => undefined);
    return { parcel, was, now: cost };
  }

  /** The price fields of a booking set from a new quote, as createInbound / createConsumerSend set them. Kept in step with both. */
  private repriceFor(parcel: Parcel, quote: ShipmentQuote, cost: number): void {
    const round = (n: number) => Math.round(n * 100) / 100;
    const chosen = parcel.vendorId ? (parcel.routeMode === 'locked' ? quote.locked : quote.flexible) : quote.locked;
    Object.assign(parcel, {
      routeKm: quote.totalKm,
      lockedPerKm: quote.perKm.min,
      nodeFees: quote.nodeFees,
      stopFees: stopFeesOf(quote),
      ...passOnFeesOf(quote),
      ...zoneStampOf(quote),
      transportCost: chosen.transport,
      platformFee: round(chosen.total - chosen.base),
      platformFeePct: quote.platformFeePct,
      rateStack: { costOfRiskPct: quote.rates.costOfRiskPct, profitOnRiskPct: quote.rates.profitOnRiskPct, marginPct: quote.rates.marginPct },
      transportFactor: quote.transportFactor,
      taxPct: quote.tax.ratePct,
      taxLabel: quote.tax.label,
      shipmentTax: chosen.tax,
      shipmentProvision: chosen.provision,
      currency: quote.currency,
      fx: quote.fx,
      sellerEntityId: quote.sellerEntityId,
      shipmentCost: cost,
      ceilingCost: quote.flexible.gross,
      ceilingTax: quote.flexible.tax,
      ceilingProvision: quote.flexible.provision,
    });
    if (parcel.vendorId) {
      const cover = coverFor({ declaredValue: parcel.declaredValue ?? parcel.subtotal, ...quote.insurance });
      Object.assign(parcel, { declaredValue: cover.declaredValue || undefined, coverLimit: cover.limit, shipmentPremium: cover.premium });
    }
  }

  /** The nearest shops in the same country that could hold a place for a booking now, nearest first. */
  shopsWithRoom(shop: { did: string; location?: { lat: number; lng: number } }, now: number = Date.now(), max = 3): Array<{ did: string; shopName: string; formerly?: string; zone: string; km: number }> {
    const country = this.agents.countryOf(this.agents.get(shop.did));
    return this.agents
      .list()
      // 2026-12-15 — nor one closed by its own plan in the next day (E6).
      .filter((a) => a.did !== shop.did && this.agents.takesNew(a) && a.openState === 'open' && !this.agents.closedSoon(a, now) && !this.agents.isResting(a.did) && !this.agents.notOpenYet(a) && this.agents.countryOf(a) === country)
      .filter((a) => this.shelf.available(a.did, now) > 0)
      .filter((a) => {
        const s = this.shopStanding(a.did);
        return !s || s.holds + (this.holds?.heldAt(a.did, now) ?? 0) + 1 <= s.cap;
      })
      .map((a) => ({ did: a.did, shopName: a.shopName, ...formerlyOf(a, now), zone: a.zone, km: shop.location && a.location ? Math.round(haversineKm(shop.location, a.location) * 10) / 10 : 0 }))
      .sort((x, y) => x.km - y.km || x.shopName.localeCompare(y.shopName))
      .slice(0, max);
  }

  /**
   * 2026-11-05 — A BOOKING WHOSE PLACE RAN OUT is taken in only where there is room for it now: an open bag for where it
   * goes next, or a free shelf place once the places held for other bookings are counted. Asked before anything is
   * written. A booking still holding its place — or one made before places were held — is never asked. The clock never
   * cancels it (the owner: "when 24H run out, it can still be handed in if there is room. package has to go anyway"), so
   * the counter is told to make room, not to send it away.
   */
  private assertRoomAtDropOff(parcel: Parcel, agentDid: string, now: number = Date.now()): void {
    const hold = this.holds?.of(parcel.parcelId);
    if (!hold || this.holds!.isHeld(hold, now) || hold.state === 'used' || hold.state === 'ended') return;
    if (this.shelf.available(agentDid, now) > 0) return;
    if (!this.isSameShop(parcel) && this.shopBagFor?.(agentDid, parcel)) return;
    const shop = this.agents.get(agentDid);
    throw refused('SHOP_FULL', said('refuse.parcel.thePlaceHeldHereForThis', { shopName: shop.shopName }), { agentDid, heldUntil: hold.until });
  }

  /** 2026-11-06 — the parcel's plan, asked at every hand-over (RoutePlanService registers it: it reads routing, above this). */
  private routeKeeper?: RouteKeeper;

  registerRouteKeeper(k: RouteKeeper): void {
    this.routeKeeper = k;
  }

  /** 2026-11-12 — a hub passed it in a whole bag, unopened (step 5): counted for the console's lanes. */
  notePassedWhole(parcelId: string): void {
    const p = this.get(parcelId);
    p.passedWhole = (p.passedWhole ?? 0) + 1;
    this.notePlan(p);
  }

  /**
   * 2026-12-17 (R) — THE ONE WRITE OF A PARCEL'S PLAN OR ITS SHOP, once it is born: every path that changes either keeps it here (or,
   * the first plan, through keepPlan), so the receiver of a parcel on its way is told when its shop will be closed the day it is due
   * (ShopHoursService.tellPlanned). plan-writes.spec.ts fails on a path that writes either without it.
   */
  notePlan(parcel: Parcel): void {
    this.persist(parcel);
    this.planKept(parcel);
  }

  /**
   * 2026-11-06 — ITS PICKUP SHOP CHANGED, its own being closed (the owner, point 6): the shop its buyers' choosing settled on.
   * The step kept on its plan with why — before it arrives there, so it arrives where it was said to go.
   */
  /**
   * 2026-11-09 — ITS SHOP WAS CLOSED WHILE IT WAITED ON THE SHELF (the owner, Q2: "tell + give time back"): the time it was
   * closed added back — to its free days where it is still in them (readyAt later), to the days before holding is charged
   * where it is past them (unclaimedAt later: the meter does not count days nobody could collect). The same fields every
   * reader keys off, so the reminder, the monitor and the sweeps follow without knowing. Answers the time given, in ms.
   */
  giveClosedTimeBack(parcelId: string, closedSince: number, now: number = Date.now()): number {
    const parcel = this.require(parcelId);
    const field = parcel.status === 'Ready_For_Pickup' ? 'readyAt' : parcel.status === 'Unclaimed' ? 'unclaimedAt' : undefined;
    const from = field ? parcel[field] : undefined;
    if (!field || !from) return 0;
    const start = Math.max(closedSince, Date.parse(from));
    if (now <= start) return 0;
    // 2026-12-16 — ONE SPAN GIVEN BACK ONCE: "Close for now" said during a closure the shop planned (or the other way round) covers
    // some moments twice; only those not given back before are given now (giveDaysBack and onShopOpened both come here).
    const given = uncoveredMs(start, now, parcel.closedGiven ?? []);
    if (given <= 0) return 0;
    parcel.closedGiven = [...(parcel.closedGiven ?? []), { from: new Date(start).toISOString(), to: new Date(now).toISOString() }];
    parcel[field] = new Date(Date.parse(from) + given).toISOString();
    const hours = Math.round(given / 360_000) / 10;
    this.scan(parcel, parcel.status, 'network', said('scanNote.shopClosedAdded', { hours }));
    return given;
  }

  changePickupShop(parcelId: string, toDid: string, by: string): void {
    const parcel = this.get(parcelId);
    const from = parcel.destAgentDid;
    if (!from || from === toDid) return;
    parcel.destAgentDid = toDid;
    this.routeKeeper?.changeDestination(parcel, from, toDid, by, 'shop_closed');
    // 2026-12-17 (R) — kept through notePlan, once, whether or not the keeper had a plan to move: a plan made before plans were kept
    // stop by stop still says when it is due, and the shop it goes to now may be closed then (ShopHoursService.tellPlanned).
    this.notePlan(parcel); // with its new shop
  }

  /** 2026-11-06 — a parcel handed in loose at a shop offered it, its own being closed (ShopChoiceService registers it). */
  private shopChoiceArrive?: (parcelId: string, agentDid: string) => void;

  registerShopChoiceArrive(fn: (parcelId: string, agentDid: string) => void): void {
    this.shopChoiceArrive = fn;
  }

  /** 2026-11-15 — the collection code went to the buyer by email (plan R3): from now the counter checks the name too. */
  markCodeEmailed(parcelId: string, now: number = Date.now()): void {
    const p = this.parcels.get(parcelId);
    if (!p) return;
    p.codeEmailedAt = new Date(now).toISOString();
    this.persist(p);
  }

  /**
   * 2026-11-16 — a store's parcels whose buyer is written to at this address, still on their way or waiting to be
   * collected, and the store not yet told an email to it came back (the owner: "a bounce deserves a notice").
   */
  buyerMailedTo(address: string): Parcel[] {
    const a = address.trim().toLowerCase();
    if (!a) return [];
    const open: ParcelStatus[] = ['Created', 'At_PUDO', 'On_Bus', 'At_MDP', 'Ready_For_Pickup', 'Unclaimed'];
    return [...this.parcels.values()].filter((p) => p.vendorId && !p.buyerMailBouncedAt && p.buyerEmail?.trim().toLowerCase() === a && open.includes(p.status));
  }

  markBuyerMailBounced(parcelId: string, now: number = Date.now()): void {
    const p = this.parcels.get(parcelId);
    if (!p) return;
    p.buyerMailBouncedAt = new Date(now).toISOString();
    this.persist(p);
  }

  /** 2026-11-15 — who holds a parcel now, by name (HolderNamesService registers it: it knows the hubs and the fleets). */
  private holderNames?: (leg: CustodyLeg, p: Parcel) => NowWithView | undefined;

  registerHolderNames(fn: (leg: CustodyLeg, p: Parcel) => NowWithView | undefined): void {
    this.holderNames = fn;
  }

  /** The open hand-over, named — nothing once it is delivered or ended, and nothing for the receiver's own hands. */
  private nowWithOf(p: Parcel): { nowWith?: NowWithView } {
    if (TERMINAL_STATUSES.has(p.status) || p.status === 'Returned' || p.status === 'Lost') return {};
    const leg = custodianOf(p);
    if (!leg || leg.holderKind === 'receiver') return {};
    const nowWith = this.holderNames?.(leg, p);
    return nowWith ? { nowWith } : {};
  }

  /** 2026-12-13 — its way, stop by stop, to the people it is for (JourneyPlanService registers it: it plans, and is above this). */
  private wayView?: (parcel: Parcel) => PublicWay | undefined;

  registerWayView(fn: (parcel: Parcel) => PublicWay | undefined): void {
    this.wayView = fn;
  }

  /** Its way, as its sender and its receiver read it — on the public tracking page and in their own app alike. */
  wayFor(parcel: Parcel): PublicWay | undefined {
    return this.wayView?.(parcel);
  }

  /** 2026-11-06 — a buyer's parcel says the choice of shop open for it (ShopChoiceService registers it: it is above this). */
  private shopChoiceView?: (parcelId: string) => ConsumerParcelView['shopChoice'];

  registerShopChoiceView(fn: (parcelId: string) => ConsumerParcelView['shopChoice']): void {
    this.shopChoiceView = fn;
  }

  /** 2026-12-29 — whether nobody could tell its receiver in the app (NotificationDispatcher registers it: it tells people, and is above this). */
  private untoldView?: (parcel: Parcel) => boolean;

  registerReceiverUntold(fn: (parcel: Parcel) => boolean): void {
    this.untoldView = fn;
  }

  /** Where it waits, as its sender passes it on: the shop's name and its address, or the landmark it is found by. */
  private placeToPassOn(p: Parcel): { shop: string; address?: string } {
    const shop = p.destAgentDid ? this.agents.find(p.destAgentDid) : undefined;
    const address = shop?.physicalAddress ?? shop?.landmark;
    return { shop: shop?.shopName ?? p.destZone, ...(address ? { address } : {}) };
  }

  /** 2026-12-22 — a booking paid online and called off says its money back (BookingPayService registers it: it is above this). */
  private refundView?: (parcelId: string) => ConsumerParcelView['refund'];

  registerRefundView(fn: (parcelId: string) => ConsumerParcelView['refund']): void {
    this.refundView = fn;
  }

  /**
   * 2026-12-22 — WHAT ITS SENDER PAID FOR IT, AND HOW (the money audit: the price was gone once it was handed in). Online when
   * booked; at the counter when handed in, by phone or in cash. Nothing where a store sent it or the carrier pays everyone, and
   * nothing before it was handed in (unless paid online).
   */
  paidOf(p: Parcel): ConsumerPaid | undefined {
    const tax = p.shipmentTax ? { tax: p.shipmentTax, ...(p.taxLabel ? { taxLabel: p.taxLabel } : {}), ...(p.taxPct ? { taxPct: p.taxPct } : {}) } : {};
    if (p.paidOnline) return { amount: p.paidOnline.amount, currency: p.paidOnline.currency, way: 'online', at: p.paidOnline.at, ...tax, ...(p.paidOnline.test ? { test: true } : {}) };
    // 2026-12-26 — sold by a carrier in its own name: what its sender paid it, in cash at the counter or straight to it.
    if (p.carrier) return p.status === 'Voided' ? undefined : { amount: p.carrier.price, currency: p.carrier.currency, way: p.carrier.paid === 'direct' ? 'carrier' : 'counter', at: p.acceptedAt, ...(p.test ? { test: true } : {}) };
    if (p.vendorId || p.carrierPays) return undefined;
    const handedIn = p.scans.find((s) => s.status !== 'Created' && s.status !== 'CREATED' && s.status !== 'Voided');
    if (!handedIn) return undefined;
    if (p.paidByPhone) return { amount: p.paidByPhone.amount, currency: p.paidByPhone.currency, way: 'phone', at: handedIn.at, ...tax, ...(p.paidByPhone.test ? { test: true } : {}) };
    if (p.paidAtCounter) return { amount: p.shipmentCost ?? p.paidAtCounter.amount, currency: p.paidAtCounter.currency, way: 'phone', at: handedIn.at, ...tax, ...(p.paidAtCounter.test ? { test: true } : {}) };
    return { amount: p.shipmentCost ?? p.counterAsked ?? 0, currency: parcelCurrency(p), way: 'counter', at: handedIn.at, ...tax, ...(p.test ? { test: true } : {}) };
  }

  /** 2026-12-22 — every payment this person made for a parcel they sent, newest first: the Send app's Payments and its receipts. */
  paymentsOf(reader: Reader | string, say: SayWhy = inEnglish): ConsumerPaymentRow[] {
    const rows: ConsumerPaymentRow[] = [];
    for (const v of this.partyTo(reader, say).sent) {
      if (!v.paid) continue;
      const p = this.parcels.get(v.parcelId);
      if (!p) continue;
      const origin = p.originAgentDid ? this.agents.find(p.originAgentDid) : undefined;
      const entityId = p.collectingEntityId ?? soldBy(p) ?? (origin ? this.agents.entityIdOrNone(origin) : undefined);
      const entity = this.entities.find(entityId || undefined);
      const from = p.originAgentDid ? this.agents.find(p.originAgentDid)?.shopName : undefined;
      const to = p.destAgentDid ? this.agents.find(p.destAgentDid)?.shopName : undefined;
      rows.push({
        ...v.paid,
        parcelId: v.parcelId,
        ...(v.trackingKey ? { trackingKey: v.trackingKey } : {}),
        status: v.status,
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
        ...(entity ? { seller: { name: entity.name, ...(entity.taxRegistration ? { taxNumber: entity.taxRegistration } : {}), ...(entity.jurisdiction ? { country: entity.jurisdiction } : {}) } } : {}),
        ...(v.refund ? { refund: v.refund } : {}),
      });
    }
    return rows.sort((a, b) => b.at.localeCompare(a.at));
  }

  /** 2026-12-13 — the bag at this shop holding this parcel, filling, sealed or claimed (BagPlanService registers it). */
  private bagHolding?: (agentDid: string, parcelId: string) => string | undefined;

  registerBagHolding(fn: (agentDid: string, parcelId: string) => string | undefined): void {
    this.bagHolding = fn;
  }

  /** 2026-11-05 — the bag at a shop already filling for where this parcel goes next (BagPlanService registers it). */
  private shopBagFor?: (agentDid: string, parcel: Parcel) => { code: string; label: string } | undefined;

  registerShopBag(fn: (agentDid: string, parcel: Parcel) => { code: string; label: string } | undefined): void {
    this.shopBagFor = fn;
  }

  /**
   * 2026-11-05 — WHERE A PARCEL JUST TAKEN IN GOES (the owner: "the open bag for its next stop, or a shelf slot"): the bag
   * already filling for its next stop is named; else it takes a shelf slot until it is bagged or handed on. A full shelf
   * never refuses it — it waits by the counter, as before.
   */
  private placeTakenIn(parcel: Parcel, agentDid: string): void {
    const bag = this.shopBagFor?.(agentDid, parcel);
    if (bag) {
      parcel.goesInBag = bag;
      return;
    }
    try {
      parcel.originSlot = this.shelf.assign(agentDid, parcel.parcelId, parcel.size);
    } catch {
      // No free slot: kept by the counter, never refused for it.
    }
  }

  /** 2026-11-05 — off the shelf at the shop that took it in: bagged, or out of its hands. Its slot is free again. */
  leftShelf(parcelOrId: Parcel | string): void {
    const parcel = typeof parcelOrId === 'string' ? this.parcels.get(parcelOrId) : parcelOrId;
    if (!parcel?.originSlot) return;
    if (parcel.originAgentDid) this.shelf.release(parcel.originAgentDid, parcel.parcelId);
    delete parcel.originSlot;
    delete parcel.goesInBag;
    this.persist(parcel);
  }

  /** Refused when taking `adding` more would put this shop over its cap: asked before anything is written. */
  assertShopWithinCap(agentDid: string, adding = 1): void {
    const s = this.shopStanding(agentDid);
    if (s && s.holds + adding > s.cap) throw refused('CUSTODY_CAP_REACHED', capSaid(s, this.agents.get(agentDid).shopName), { holds: s.holds, cap: s.cap, completed: s.completed, liftedAfter: s.liftedAfter });
  }

  /** Refused when `adding` more would put this rider over their cap: asked before anything is written. */
  assertRiderWithinCap(driverDid: string, adding = 1): void {
    const s = this.riderStanding(driverDid);
    if (s && s.holds + adding > s.cap) throw refused('CUSTODY_CAP_REACHED', capSaid(s, said('refuse.check.thisRider')), { holds: s.holds, cap: s.cap, completed: s.completed, liftedAfter: s.liftedAfter });
  }

  /** 2026-12-09 — `note` as a phrase where it is one: kept beside its English (noteSaid), said to each reader in theirs (weakness C). */
  private scan(parcel: Parcel, status: Parcel['status'], by: string, note: string | Said, step: Step = stepNow()): void {
    // 2026-11-05 — out of the shop's hands (on a bus, voided, lost, returned…): the slot it waited on is free again. Every
    // change of status is recorded here, so no way out of the shop can keep the slot.
    if (parcel.originSlot && status !== 'At_PUDO') this.leftShelf(parcel);
    if (status !== 'At_PUDO' && parcel.goesInBag) delete parcel.goesInBag;
    const { at } = step;
    const received = step.receivedAt ? { receivedAt: step.receivedAt } : {};
    const anchorTxId = this.ledger.anchor({ p: parcel.parcelId, st: status, by, at, ...received }).txId;
    const scan: ParcelScan = { at, status, by, note: noteText(note), ...(typeof note === 'string' ? {} : { noteSaid: note }), anchorTxId, ...received };
    parcel.scans.push(scan);
    this.persist(parcel); // every state transition durably captures the parcel's current state
  }

  /** Re-store the (in-place-mutated) parcel so the snapshot store flushes it to disk. */
  /** 2026-12-13 — what tells a store its order weighed at the counter unlike what it said (WeightCheckService registers it). */
  private weightFoundAtCounter?: (parcelId: string, found: ParcelWeightFound) => void;
  onWeightFoundAtCounter(fn: (parcelId: string, found: ParcelWeightFound) => void): void {
    this.weightFoundAtCounter = fn;
  }

  /** 2026-11-13 — a weight found later at a hub, unlike what was said (weight-check.service.ts): kept with the parcel. */
  recordWeightFound(parcelId: string, found: ParcelWeightFound): Parcel {
    const parcel = this.require(parcelId);
    parcel.weightFound = found;
    this.persist(parcel);
    return parcel;
  }

  /** The sender's side, beside it — once: one answer from the party, shown as written. */
  answerWeightFound(parcelId: string, text: string, now: number = Date.now()): ParcelWeightFound {
    const parcel = this.require(parcelId);
    if (!parcel.weightFound) throw refused('INVALID_STATE', said('refuse.parcel.nothingWasFoundOnThisParcel'));
    if (parcel.weightFound.answer) throw refused('INVALID_STATE', said('refuse.parcel.yourSideIsAlreadySaidBeside'));
    parcel.weightFound = { ...parcel.weightFound, answer: { text, at: new Date(now).toISOString() } };
    this.persist(parcel);
    return parcel.weightFound;
  }

  private persist(parcel: Parcel): void {
    if (this.batch) {
      this.batch.set(parcel.parcelId, parcel);
      return;
    }
    this.parcels.set(parcel.parcelId, parcel);
  }

  /** The parcels a `writeTogether` is collecting, or null outside one. */
  private batch: Map<string, Parcel> | null = null;

  /**
   * MANY PARCELS, ONE WRITE. Kept on files (a laptop, a sandbox), every write rewrites the whole parcel store: a bus
   * handover that left 600 parcels behind rewrote 40 MB 600 times and held the server for many minutes (found
   * 2026-10-18, seeding). Inside `fn` the parcels it changes are collected and written once, together, before this
   * returns — so nothing is answered before it is kept. On Postgres it is one transaction.
   */
  private writeTogether(fn: () => void): void {
    if (this.batch) return fn();
    this.batch = new Map();
    try {
      fn();
    } finally {
      const changed = this.batch;
      this.batch = null;
      if (changed.size) this.parcels.setMany(changed.entries());
    }
  }

  private require(parcelId: string): Parcel {
    const parcel = this.parcels.get(parcelId);
    if (!parcel) throw refused('NOT_FOUND', said('refuse.parcel.parcelNotFoundParcelId', { parcelId }));
    return parcel;
  }
}
