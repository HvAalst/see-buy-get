/**
 * Pure Send-app logic — no DOM, no fetch, no Preact. Deterministic and unit-tested.
 * The status ladder wording is the consumer-facing half of the parcel state machine;
 * the quote presentation decides what a sender is told a journey costs.
 */

import { distanceLabel, haversineKm, type GeoPoint } from '../../shared/geo';
import type { IconName } from '../../shared/ui/Icon';
import { PIN_LENGTH, pinGuessable } from '../../shared/account/pin';
import { formatDate, formatMoney, readerLocale, type MessageKey } from '../../shared/i18n';
import { closureDaysSaid, closuresAhead } from '../../shared/shopHours';
import { clockTime, weekDayName } from '../../shared/shopWeek';
import { atTownAddress, townSlug } from '../../shared/townSlug';
import type { CarrierOffer, CarrierQuoteView, ConsumerParcelView, LeftAboardWhy, NetworkPoint, ParcelSize, ParcelStatus, PersonRole, QuoteView, RunningLate, TrackView, FreightTrackView } from './types';

/**
 * The translate function, threaded into every prose-producing helper so this module stays pure (no direct
 * catalog import at call time) and testable. Callers pass the `t` from `useT()` (components) or the plain
 * `t` (the hook). English is the base catalog, so a test passing the real `t` sees the English literals.
 */
export type Translate = (key: MessageKey, params?: Record<string, string | number>) => string;

/* ------------------------------------------------------------------ sizes -- */

const SIZE_KEYS: Record<ParcelSize, { labelKey: MessageKey; hintKey: MessageKey }> = {
  S: { labelKey: 'send.size.s.label', hintKey: 'send.size.s.hint' },
  M: { labelKey: 'send.size.m.label', hintKey: 'send.size.m.hint' },
  L: { labelKey: 'send.size.l.label', hintKey: 'send.size.l.hint' },
  HEAVY: { labelKey: 'send.size.heavy.label', hintKey: 'send.size.heavy.hint' },
};

/** The plain-words presentation of a DERIVED tier (PG3: sizes are computed from dims, never tapped). */
export function sizeMeta(size: ParcelSize, t: Translate): { key: ParcelSize; label: string; hint: string } {
  const k = SIZE_KEYS[size];
  return k ? { key: size, label: t(k.labelKey), hint: t(k.hintKey) } : { key: size, label: size, hint: '' };
}

/* ------------------------------------------------------------- dims (PG3) -- */

/** The measure-your-parcel form: free-typed strings until they parse (identical to the vendor mint). */
export interface DimsForm {
  l: string;
  w: string;
  h: string;
  kg: string;
}

export const EMPTY_DIMS: DimsForm = { l: '', w: '', h: '', kg: '' };

/** The smallest measurement we accept, in cm — 1 mm, so a thin item (an envelope / a letter at ~0.5 cm
 *  thick) is shippable. Mirrors the backend's @Min. */
export const MIN_DIM_CM = 0.1;

/** Accept a European decimal comma ("0,5") as well as a dot before parsing. */
function num(s: string): number {
  return Number(String(s).trim().replace(',', '.'));
}

/**
 * Parse the typed dims + weight, or null while anything is missing/invalid. Explicit range checks —
 * never `Number(x) || fallback` (a truthy negative would slip through and 400 the backend's @Min). The
 * floor is 1 mm, not 1 cm, so a letter's thickness is a valid measurement.
 */
export function parseDims(d: DimsForm): { l: number; w: number; h: number; kg: number } | null {
  const l = num(d.l);
  const w = num(d.w);
  const h = num(d.h);
  const kg = num(d.kg);
  const cm = (v: number) => Number.isFinite(v) && v >= MIN_DIM_CM;
  if (!cm(l) || !cm(w) || !cm(h)) return null;
  if (!Number.isFinite(kg) || kg < 0.01) return null;
  return { l, w, h, kg };
}

/** What blocks the parcel step's Continue (empty string when nothing does). */
export function dimsBlocker(d: DimsForm, t: Translate): string {
  return parseDims(d) ? '' : t('send.logic.dimsBlocker');
}

/** The done-screen instructions — what turns the minted label into a moving parcel. */
export function mintChecklist(shopName: string, total: number, currency: string | undefined, t: Translate, /** 2026-12-26 — sold by a carrier: whose money it is, and whether it may be paid straight. */ carrier?: { name: string; straight: boolean }): string[] {
  return [
    t('send.logic.mintTake', { shop: shopName }),
    carrier ? t(carrier.straight ? 'send.carrier.payEither' : 'send.carrier.payCash', { price: money(total, currency), carrier: carrier.name }) : t('send.logic.mintPay', { price: money(total, currency) }),
    t('send.logic.mintReceiverSees'),
  ];
}

/* ------------------------------------------------------------------ money -- */

/**
 * A sum, said with its money: "KES 3.80". Never bare — every company of ours keeps its own money, and "3.80" beside
 * nothing reads as a unit this network does not have (2026-10-25: the price on "See the price" was said bare). The
 * money is a required argument, so every place that says a sum has to say where its money comes from; undefined only
 * where the answer truly has none, which then reads as the bare figure.
 */
export function money(v: number | null | undefined, currency: string | undefined): string {
  return formatMoney(Number(v) || 0, currency);
}

/* ----------------------------------------------------------------- points -- */

/**
 * Shops a sender can choose: open ones first. With a reference point (typed place
 * words), NEAREST FIRST — that is the whole reason the words exist: "the shop closest
 * to where I said" needs no address. Without one, A→Z by name.
 */
export function selectablePoints(points: NetworkPoint[] | null, excludeDid?: string, near?: GeoPoint | null): NetworkPoint[] {
  return (points ?? [])
    // A shop that takes no new parcels is not somewhere to send one from or to: it is simply not offered.
    .filter((p) => p.did !== excludeDid && p.takesNew !== false)
    .sort((a, b) => {
      if (a.openState !== b.openState) return a.openState === 'open' ? -1 : 1;
      if (near) {
        const da = a.location ? haversineKm(near, a.location) : Number.POSITIVE_INFINITY;
        const db = b.location ? haversineKm(near, b.location) : Number.POSITIVE_INFINITY;
        if (da !== db) return da - db;
      }
      return a.shopName.localeCompare(b.shopName);
    });
}

/**
 * 2026-12-17 — THE TOWNS A PRICE WAS SEEN FOR (the front page's "What does it cost?": `/send/?from=nairobi&to=kisumu`). A quote's
 * context goes on into the booking, so nothing is asked twice: the drop-off and the collection shops open on those towns' shops,
 * and the sender still picks the shop. Only a town's address is read (shared/townSlug.ts: in any script); anything else is no town.
 * The size is not carried: here it is measured, never tapped.
 */
export function carriedTowns(search: string): { from: string | null; to: string | null } {
  const q = new URLSearchParams(search);
  // A town's address in its own script (2026-12-17): only what is its own address passes. URLSearchParams has decoded it.
  const slug = (v: string | null) => (v && v.length <= 120 && townSlug(v) === v ? v : null);
  return { from: slug(q.get('from')), to: slug(q.get('to')) };
}

/** The shops of a carried town (their `zone` is their town), in the order given. None for no town, or a town with none. */
export function shopsInTown<P extends Pick<NetworkPoint, 'zone' | 'country'>>(points: readonly P[], slug: string | null): P[] {
  // 2026-12-17 — a border town's address (`busia-ke`) finds only its country's shops (shared/townSlug.ts atTownAddress).
  return slug ? points.filter((p) => atTownAddress(p, slug)) : [];
}

/** The "400 m away" suffix for a row, when both ends are known. */
export function pointDistance(p: NetworkPoint, near: GeoPoint | null | undefined): string | null {
  if (!near || !p.location) return null;
  return distanceLabel(haversineKm(near, p.location));
}

/**
 * 2026-12-15 (E6) — the next days a shop planned to be closed, as a sender reads them (whole days, never why): to hand a parcel in or
 * collect one, choose another day or another shop. Nothing where none is planned.
 */
export function closedDaysLine(p: Pick<NetworkPoint, 'closures' | 'clock'>, t: Translate, now: number = Date.now()): string | null {
  // 2026-12-17 — its days on its own clock, as the server reads them: a closure that ends today in Nairobi is over at its midnight.
  const next = closuresAhead(p.closures, now, p.clock)[0];
  return next ? t('send.point.closedDays', closureDaysSaid(next, (iso) => formatDate(iso, { day: 'numeric', month: 'short' }), p.clock)) : null;
}

/**
 * 2026-12-17 — A SHOP'S HOURS AS THE PICKER SAYS THEM, beside what it is offered by (its switch and its planned days, never its
 * hours: a sender at 21:00 picks the shop they drop off at tomorrow). "Open now", or "Closed now, opens at 08:00" / "… opens Friday
 * at 08:00" on the shop's own clock. Nothing where its switch says closed (the row says that already) or the reply did not say.
 */
export function hoursNowLine(p: Pick<NetworkPoint, 'openState' | 'openNow' | 'opensAt'>, t: Translate, locale: string | undefined = readerLocale()): string | null {
  if (p.openState !== 'open' || p.openNow === undefined) return null;
  if (p.openNow) return t('send.point.openNow');
  if (!p.opensAt) return t('send.point.closedNow');
  // 2026-12-17 — the time as the reader's locale writes one ("08:00", "8:00 AM"), as the shop's week beside it says its hours.
  const time = clockTime(p.opensAt.at, locale);
  return p.opensAt.today ? t('send.point.opensToday', { time }) : t('send.point.opensOn', { day: weekDayName(p.opensAt.day, locale), time });
}

export function pointLine(p: NetworkPoint, t: Translate): string {
  const bits = [t('send.zone', { zone: p.zone })];
  const closed = closedDaysLine(p, t);
  if (closed) bits.push(closed);
  if (p.landmark) bits.push(p.landmark);
  bits.push(t('send.logic.handling', { price: money(p.pricePerParcel, p.currency) }));
  // REP1 — only a RELIABLE average on the compact row: not an unrated shop, and not a lone review (isNew).
  // The detail sheet carries the honest "New" wording; a crowded row just drops the chip.
  if (p.rating && p.rating.count && !p.rating.isNew) bits.push(t('send.logic.rated', { avg: p.rating.average.toFixed(1) }));
  return bits.join(' · ');
}

/**
 * REP1 — the plain-words reputation line for a shop's PUBLIC PROFILE (the detail sheet). Honest about the
 * cold start: an unrated or barely-rated shop reads "New", never a headline average manufactured from a
 * single review (the same "don't trust a median of one" discipline as the price benchmark).
 */
export function reputationLine(rating: NetworkPoint['rating'], t: Translate): string {
  if (!rating || !rating.count) return t('send.logic.repNone');
  if (rating.isNew) return rating.count === 1 ? t('send.logic.repNewOne') : t('send.logic.repNewMany', { count: rating.count });
  return t('send.logic.repRated', { avg: rating.average.toFixed(1), count: rating.count });
}

/** REP1 — a "Serving since <year>" trust line for the profile, or null when the onboarding date is unknown.
 *  Reads the year in UTC (the stored instant's own calendar), so a late-December onboarding doesn't render a
 *  different year for a viewer east/west of UTC (e.g. EAT, UTC+3). */
export function servingSince(since: string | undefined, t: Translate): string | null {
  if (!since) return null;
  const ms = Date.parse(since);
  return Number.isNaN(ms) ? null : t('send.logic.servingSince', { year: new Date(ms).getUTCFullYear() });
}

/* ------------------------------------------------------------------ quote -- */

/**
 * PG3 — ONE price, the LOCKED (cheapest) leg. That is what a booked send actually costs (the backend
 * prices every person's parcel at the locked leg; flexible's ceiling-then-rebate is a vendor-rail
 * contract), so showing a dearer "fastest" card would advertise a price nobody here can pay.
 */
export function lockedPrice(q: QuoteView, t: Translate): { total: number; tax: number; sub: string } {
  // The GROSS, always — this figure is shown beside "you pay this at the shop", and it is the figure the
  // mint consents against. Showing the net would advertise one price and collect another.
  return { total: q.locked.gross, tax: q.locked.tax, sub: t('send.logic.lockedSub') };
}

/** The tax line under a price — or null, which is the normal case. A line reading zero is noise on a
 *  receipt; it belongs to the operator's console, not to the person at the counter. */
export function taxLine(q: QuoteView, t: Translate): string | null {
  if (!(q.locked.tax > 0)) return null;
  return t('send.logic.taxLine', { label: q.tax?.label || t('send.logic.taxDefault'), amount: money(q.locked.tax, q.currency) });
}

/** The same line from a minted parcel's own price, which carries the tax it was SOLD with. */
export function mintTaxLine(price: { tax?: number; taxLabel?: string; currency?: string }, t: Translate): string | null {
  if (!(price.tax && price.tax > 0)) return null;
  return t('send.logic.taxLine', { label: price.taxLabel || t('send.logic.taxDefault'), amount: money(price.tax, price.currency) });
}

/**
 * Which carriers set the price, in one sentence (2026-10-25: only vehicles that can carry this parcel, in the price's
 * own money; "near me", only those near the shop it starts from). Null for a quote that does not say.
 */
export function carriersLine(q: QuoteView, shop: string, t: Translate): string | null {
  // 2026-11-08 — priced from the country's price card: no carrier's rate set it, and none near changes it.
  if (q.zone) return t('send.logic.priceList', { from: q.zone.fromName, to: q.zone.toName, band: q.zone.bandName });
  const { from, carriers = 0, nearWanted } = q.perKm;
  if (from === 'company') return t('send.logic.carriersStandard');
  if (from === 'near') return carriers === 1 ? t('send.logic.carriersNearOne', { shop }) : t('send.logic.carriersNearMany', { shop, count: carriers });
  if (from !== 'carriers') return null;
  if (nearWanted) return carriers === 1 ? t('send.logic.carriersNoneNearOne', { shop }) : t('send.logic.carriersNoneNearMany', { shop, count: carriers });
  return carriers === 1 ? t('send.logic.carriersAllOne') : t('send.logic.carriersAllMany', { count: carriers });
}

/**
 * Which carriers a quote asks for, and so the booking: fragile goods only by those that take them, and "near me" only
 * those near the shop the parcel starts from — a public place, so no position of the sender's leaves the phone. A
 * shop with no place on record offers no "near me".
 */
export function carriersOf(s: { fragile: boolean; nearMe: boolean; fromDid: string | null; points: NetworkPoint[] }): { fragile?: boolean; near?: { lat: number; lng: number } } {
  const near = s.nearMe ? s.points.find((p) => p.did === s.fromDid)?.location : undefined;
  return { ...(s.fragile ? { fragile: true } : {}), ...(near ? { near: { lat: near.lat, lng: near.lng } } : {}) };
}

/** "Shop A → Central hub → Shop B" — the journey in names, not ids. */
export function journeyLine(q: QuoteView): string {
  return q.hops.map((h) => h.label).join(' → ');
}

export function quoteSummary(q: QuoteView, t: Translate): string {
  return t('send.logic.quoteSummary', { km: Math.round(q.totalKm), stops: q.hops.length, price: money(q.locked.gross, q.currency) });
}

/**
 * 2026-12-26 — THE CARRIER THAT TAKES IT, where we only match: the one chosen, or the only one there is. Among several nobody is chosen
 * for the sender: we bring them together, and the choice is theirs.
 */
export const carrierChosen = (q: CarrierQuoteView | null, chosen: string | null): CarrierOffer | null =>
  q?.carriers.find((c) => c.entityId === chosen) ?? (q?.carriers.length === 1 ? q.carriers[0] : null);

/** What the sender agrees to pay: our price with its tax in it, or the chosen carrier's. Null while there is none yet. */
export function toPay(s: { quote: QuoteView | null; carrierQuote: CarrierQuoteView | null; carrierId: string | null }): { total: number; currency: string | undefined } | null {
  if (s.quote) return { total: s.quote.locked.gross, currency: s.quote.currency };
  const c = carrierChosen(s.carrierQuote, s.carrierId);
  return c ? { total: c.price, currency: c.currency } : null;
}

/* ------------------------------------------------------------------ track -- */

/** Tracking keys are printed T-XXXX; scanners and thumbs add noise. */
export function normalizeKey(input: string): string {
  return input.trim().toUpperCase();
}

/** The consumer ladder. Disputed/Voided fall off it and render as a note instead. */
export const LADDER: ParcelStatus[] = ['Created', 'At_PUDO', 'On_Bus', 'At_MDP', 'Ready_For_Pickup', 'Delivered'];

/**
 * 2026-11-05 — a parcel handed in and collected at the one shop never rides a bus or passes a hub: its ladder has no rungs
 * for them, rather than drawing them ticked, with no time, for a journey it never made.
 */
export const SAME_SHOP_LADDER: ParcelStatus[] = ['Created', 'Ready_For_Pickup', 'Delivered'];

/** The ladder a parcel climbs: the whole journey, or the one stop of a same-shop parcel. */
export const ladderFor = (sameShop?: boolean): ParcelStatus[] => (sameShop ? SAME_SHOP_LADDER : LADDER);

export function ladderIndex(status: ParcelStatus, ladder: ParcelStatus[] = LADDER): number {
  // Unclaimed sits ON the ready rung: the parcel arrived and is still there. Giving it a rung of its own
  // would draw a journey with an extra leg nobody travelled, and leaving it off would file it with the
  // cancelled and the disputed — where a parcel a person can still walk in and collect does not belong.
  if (status === 'Unclaimed') return ladder.indexOf('Ready_For_Pickup');
  // On a same-shop ladder, taken in at the counter is the first rung (it is on the shelf the same moment).
  if (status === 'At_PUDO' && !ladder.includes('At_PUDO')) return ladder.indexOf('Created');
  return ladder.indexOf(status);
}

export interface StatusPresentation {
  word: string;
  icon: IconName;
  tone: 'ok' | 'info' | 'danger';
}

/** 2026-12-17 — why its bag stayed aboard when the driver's shift ended (E13), in words. */
const LEFT_ABOARD_WHY: Record<LeftAboardWhy, MessageKey> = {
  several_days: 'send.leftAboard.why.several_days',
  breakdown: 'send.leftAboard.why.breakdown',
  closed: 'send.leftAboard.why.closed',
  other: 'send.leftAboard.why.other',
  staff: 'send.leftAboard.why.staff',
  system: 'send.leftAboard.why.system',
};

/** 2026-12-17 — a parcel kept aboard its vehicle at a shift's end, in a line: when, and why (E13). An unknown why reads as another reason. */
export function leftAboardLine(left: { why: string; at: string }, t: Translate): string {
  const key = Object.prototype.hasOwnProperty.call(LEFT_ABOARD_WHY, left.why) ? LEFT_ABOARD_WHY[left.why as LeftAboardWhy] : LEFT_ABOARD_WHY.other;
  return t('send.leftAboard.line', { when: formatDate(left.at, { dateStyle: 'medium', timeStyle: 'short' }), reason: t(key) });
}

/** 2026-12-16 — what was done with a closed box at its end, in words. */
const DEALT_AFTER: Record<string, MessageKey> = {
  kept: 'send.status.after.kept',
  charity: 'send.status.after.charity',
  destroyed: 'send.status.after.destroyed',
  sold: 'send.status.after.sold',
};

/**
 * Plain words for every state — grade-3 reading level, no logistics jargon. 2026-12-16 — `dealtWith`: a closed box dealt with under its
 * country's rule says so, with what was done, never "Cancelled" (its status stays Voided on the server).
 */
export function statusPresentation(status: ParcelStatus, t: Translate, dealtWith?: string): StatusPresentation {
  const after = status === 'Voided' && dealtWith ? DEALT_AFTER[dealtWith] : undefined;
  if (after) return { word: t('send.status.dealtWith', { after: t(after) }), icon: 'check', tone: 'info' };
  switch (status) {
    case 'Created':
      return { word: t('send.status.created'), icon: 'edit', tone: 'info' };
    case 'At_PUDO':
      return { word: t('send.status.atPudo'), icon: 'home', tone: 'info' };
    case 'On_Bus':
      return { word: t('send.status.onBus'), icon: 'truck', tone: 'info' };
    case 'At_MDP':
      return { word: t('send.status.atMdp'), icon: 'grid', tone: 'info' };
    case 'Ready_For_Pickup':
      return { word: t('send.status.ready'), icon: 'box', tone: 'ok' };
    // 'danger' rather than 'ok', and the word says waiting rather than ready: something has changed and
    // the reader has to do something about it. Not the same as a problem with the parcel, which is why
    // the icon is a clock and not a warning triangle — nothing has gone wrong, time has passed.
    case 'Unclaimed':
      return { word: t('send.status.unclaimed'), icon: 'clock', tone: 'danger' };
    case 'Delivered':
      return { word: t('send.status.delivered'), icon: 'check', tone: 'ok' };
    case 'Disputed':
      return { word: t('send.status.disputed'), icon: 'warning', tone: 'danger' };
    case 'Voided':
      return { word: t('send.status.voided'), icon: 'block', tone: 'danger' };
    case 'Returned':
      return { word: t('send.status.returned'), icon: 'repeat', tone: 'info' };
    case 'Lost':
      return { word: t('send.status.lost'), icon: 'warning', tone: 'danger' };
  }
}

/* ------------------------------------------------------------ FP6: a load on the tracking page -- */

/** The rungs a load climbs. 'scheduled' stands on the first rung: booked, waiting for its day and a carrier. */
export const FREIGHT_LADDER: Array<FreightTrackView['status']> = ['available', 'claimed', 'in_transit', 'delivered'];

/** Space on a scheduled run never waited for a carrier: it was booked on one, so its ladder starts there. */
export const RUN_LADDER: Array<FreightTrackView['status']> = ['claimed', 'in_transit', 'delivered'];

/** P1 — an order under a contract starts WITH its carrier: it never waited on a board for one. */
export const ORDER_LADDER: Array<FreightTrackView['status']> = ['ordered', 'claimed', 'in_transit', 'delivered'];

export function freightLadder(view: Pick<FreightTrackView, 'on' | 'steps'>): Array<FreightTrackView['status']> {
  if (view.on === 'run') return RUN_LADDER;
  return view.steps?.[0]?.status === 'ordered' ? ORDER_LADDER : FREIGHT_LADDER;
}

export function freightLadderIndex(status: FreightTrackView['status'], ladder: Array<FreightTrackView['status']> = FREIGHT_LADDER): number {
  if (status === 'scheduled') return 0;
  return ladder.indexOf(status);
}

/** Plain words for every state of a load — the same grade-3 register as a parcel's. */
export function freightStatusPresentation(status: FreightTrackView['status'], t: Translate, on?: FreightTrackView['on']): StatusPresentation {
  if (on === 'run' && status === 'claimed') return { word: t('send.freight.runBooked'), icon: 'badge', tone: 'info' };
  switch (status) {
    case 'scheduled':
    case 'available':
      return { word: t('send.freight.waiting'), icon: 'edit', tone: 'info' };
    case 'ordered':
      return { word: t('send.freight.ordered'), icon: 'badge', tone: 'info' };
    case 'claimed':
      return { word: t('send.freight.booked'), icon: 'badge', tone: 'info' };
    case 'in_transit':
      return { word: t('send.freight.onRoad'), icon: 'truck', tone: 'info' };
    case 'delivered':
      return { word: t('send.freight.delivered'), icon: 'check', tone: 'ok' };
    case 'refused':
      return { word: t('send.freight.refused'), icon: 'block', tone: 'danger' };
    case 'cancelled':
      return { word: t('send.freight.withdrawn'), icon: 'block', tone: 'danger' };
  }
}

/** The carrier as the receiver will meet them: the company, the driver, the vehicle — whatever is known. */
export function carrierLine(c: FreightTrackView['carrier'], t: Translate): string | null {
  if (!c) return null;
  const who = c.driverName && c.driverName !== c.name ? `${c.name} · ${c.driverName}` : c.name;
  const what = [c.vehicleClass, c.plate].filter(Boolean).join(' ');
  return what ? t('send.freight.carrierWith', { who, what }) : who;
}

export function freightTrackSummary(view: FreightTrackView, t: Translate, locale: string | undefined = readerLocale()): string {
  const status = freightStatusPresentation(view.status, t, view.on).word.toLowerCase();
  const said = t(view.on === 'run' ? 'send.logic.runTrack' : 'send.logic.freightTrack', { ref: view.ref, status, dest: view.destLabel });
  // Read aloud, it says when as the page does: whoever is listening is waiting at the same door.
  const expected = expectedLine(view, t, locale);
  return expected ? `${said} ${expected}` : said;
}

export function trackSummary(view: TrackView, t: Translate): string {
  const status = statusPresentation(view.status, t, view.dealtWith).word.toLowerCase();
  const atDest = view.status === 'Ready_For_Pickup' || view.status === 'Unclaimed' || view.status === 'Delivered';
  const said = atDest ? t('send.logic.trackAt', { ref: view.ref, status, dest: view.destination }) : t('send.logic.trackPlain', { ref: view.ref, status });
  // Read aloud as it is shown: a parcel running late says so, in the same words as the note on the page; and (2026-12-17, round 5) a
  // parcel kept aboard at a shift's end, why.
  const late = view.runningLate ? `${said} ${t('send.late.title')}. ${lateLine(view.runningLate, t)}` : said;
  // 2026-12-26 — where we only match, who sold the trip and answers for the parcel.
  const sold = view.carriedBy ? `${late} ${t('send.carried.title', { carrier: view.carriedBy })}. ${t('send.carried.detail')}` : late;
  return view.leftAboard ? `${sold} ${t('send.leftAboard.title')}. ${leftAboardLine(view.leftAboard, t)}` : sold;
}

/**
 * A PARCEL RUNNING LATE, in words: how long past the time it should have been ready, and where it is. The server says
 * whether it is late; this only says it.
 */
export function lateLine(late: Pick<RunningLate, 'lateHours' | 'where'>, t: Translate): string {
  const ago = late.lateHours < 24 ? t('send.late.hours', { n: Math.max(1, Math.round(late.lateHours)) }) : t('send.late.days', { n: Math.round(late.lateHours / 24) });
  return t('send.late.line', { ago, where: t(LATE_WHERE[late.where]) });
}

const LATE_WHERE: Record<RunningLate['where'], MessageKey> = { shop: 'send.late.whereShop', road: 'send.late.whereRoad', hub: 'send.late.whereHub' };

/** Who withdrew a load, in words — never why: that is between the parties. */
export function freightWithdrawnLine(c: NonNullable<FreightTrackView['cancelled']>, t: Translate): string {
  const key = c.by === 'network' ? 'send.freight.withdrawnByNetwork' : c.by === 'carrier' ? 'send.freight.withdrawnByCarrier' : 'send.freight.withdrawnBySender';
  return t(key, { when: stepTime(c.at) });
}

/** When a step happened, in the reader's locale — falls back to the raw string. */
/** A day (YYYY-MM-DD) as somebody says it — "Thursday 22 October" — in the reader's own language. The day as written, where it is not one. */
export function dayWords(day: string, locale: string | undefined = readerLocale()): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day ?? '');
  if (!m) return day ?? '';
  // Noon, so that no time zone can turn the day into the one before or after it.
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), 12);
  try {
    return new Intl.DateTimeFormat(locale, { weekday: 'long', day: 'numeric', month: 'long' }).format(d);
  } catch {
    return day;
  }
}

/**
 * WHEN A LOAD IS EXPECTED, for whoever is waiting at the door. The day, from the moment it is ordered; and once it is
 * on the road, about when its carrier's plan has it there — said as the plan's word and an estimate, never as a
 * promise: the page cannot know the road. Nothing for a load that was not ordered for a day.
 *
 * And when that has passed, it says so. A page that goes on saying "expected on Tuesday" on Thursday is worse than a
 * page that says nothing: the day gone first, then an hour that has passed while it is on the road.
 */
export function expectedLine(view: Pick<FreightTrackView, 'expectedOn' | 'expectedAbout' | 'late'>, t: Translate, locale: string | undefined = readerLocale()): string | null {
  if (!view.expectedOn) return null;
  const day = dayWords(view.expectedOn, locale);
  if (view.late === 'day') return t('send.freight.overdue', { day });
  if (view.late === 'hour' && view.expectedAbout) return t('send.freight.expectedLate', { day, at: view.expectedAbout });
  return view.expectedAbout ? t('send.freight.expectedAbout', { day, at: view.expectedAbout }) : t('send.freight.expectedOn', { day });
}

export function stepTime(iso: string): string {
  try {
    return new Intl.DateTimeFormat(readerLocale(), { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
  } catch {
    return iso;
  }
}

/**
 * "Show me the way" — a maps link for the destination pin, or null without one. A plain
 * geo query URL: it opens whatever maps app the phone has, and degrades to the browser.
 */
export function mapsHref(t: Pick<TrackView, 'destinationLocation' | 'destination'>): string | null {
  const loc = t.destinationLocation;
  if (!loc) return null;
  return `https://www.google.com/maps?q=${encodeURIComponent(`${loc.lat},${loc.lng}`)}`;
}

/** The public tracking page of a parcel or a load, by its tracking code: the same address its label and its consignment note carry. */
export function trackingLink(code: string, origin: string = typeof location !== 'undefined' ? location.origin : ''): string {
  return `${origin}/send/?track=${encodeURIComponent(code.trim())}`;
}

/** The collect card renders once the parcel is somewhere a receiver can act on. */
export function showCollectCard(status: ParcelStatus): boolean {
  // Unclaimed included, and this is the one that matters. Hiding the code at exactly the moment the app
  // is telling somebody to come and collect would be a notice with the door locked behind it.
  return status === 'Ready_For_Pickup' || status === 'Unclaimed' || status === 'Delivered';
}

/* -------------------------------------------------- identity (S20/S21) -- */

/** Keep only digits and a single leading + as the user types a phone (the backend does the real E.164). */
export function cleanPhone(raw: string): string {
  const trimmed = (raw ?? '').trim();
  const plus = trimmed.startsWith('+') ? '+' : '';
  return plus + trimmed.replace(/\D/g, '');
}

/** A phone is ready to submit once it has enough digits to be a real number. */
/** 2026-11-23 — to another EU country on its road route (step 3b): the sender's word is still missing, or what is sent for it. */
export function goodsWordMissing(quote: { withinUnion?: unknown } | null | undefined, said: boolean): boolean {
  return Boolean(quote?.withinUnion) && !said;
}

export function goodsWordBody(quote: { withinUnion?: unknown } | null | undefined, said: boolean): { noGoodsWithOwnRules?: boolean } {
  return quote?.withinUnion ? { noGoodsWithOwnRules: said } : {};
}

export function phoneReady(phone: string): boolean {
  return cleanPhone(phone).replace(/\D/g, '').length >= 9;
}

/**
 * 2026-12-13 — what "Book it" still waits for: the receiver's number, the word that nothing in it is on the list of goods we
 * never carry, and to another EU country the word on goods with rules of their own (said beside its own tick). The hint names
 * only what is said nowhere else on the screen.
 */
export function bookWaitsFor(s: { receiverMobile: string; quote: { withinUnion?: unknown } | null | undefined; noGoodsWithOwnRules: boolean; nothingForbidden: boolean }): { ready: boolean; hint: MessageKey | null } {
  if (!phoneReady(cleanPhone(s.receiverMobile))) return { ready: false, hint: 'send.book.enterNumber' };
  if (!s.nothingForbidden) return { ready: false, hint: 'send.book.sayNothingForbidden' };
  return { ready: !goodsWordMissing(s.quote, s.noGoodsWithOwnRules), hint: null };
}

/** The PIN/OTP is ready once exactly `length` digits are present. */
export function codeReady(code: string, length = 4): boolean {
  return new RegExp(`^\\d{${length}}$`).test(code ?? '');
}

/** What blocks the primary CTA on each auth step (empty string when nothing does). */
export function phoneBlocker(phone: string, t: Translate): string {
  return phoneReady(phone) ? '' : t('send.logic.phoneBlocker');
}
export function pinBlocker(pin: string, t: Translate): string {
  if (!codeReady(pin, PIN_LENGTH)) return t('send.logic.pinBlocker');
  // Said before anything is sent: the server refuses the same PINs (2026-10-25).
  return pinGuessable(pin) ? t('account.pin.guessable') : '';
}

export interface RoleMeta {
  label: string;
  icon: IconName;
  blurb: string;
}

/** Plain, non-jargon presentation for each role in the switcher (icon + the label/blurb catalog keys). */
const ROLE_KEYS: Record<PersonRole, { icon: IconName; labelKey: MessageKey; blurbKey: MessageKey }> = {
  consumer: { icon: 'person', labelKey: 'send.role.consumer.label', blurbKey: 'send.role.consumer.blurb' },
  driver: { icon: 'truck', labelKey: 'send.role.driver.label', blurbKey: 'send.role.driver.blurb' },
  agent: { icon: 'home', labelKey: 'send.role.agent.label', blurbKey: 'send.role.agent.blurb' },
  mdp: { icon: 'grid', labelKey: 'send.role.mdp.label', blurbKey: 'send.role.mdp.blurb' },
  fleet_manager: { icon: 'route', labelKey: 'send.role.fleet.label', blurbKey: 'send.role.fleet.blurb' },
  vendor: { icon: 'bag', labelKey: 'send.role.vendor.label', blurbKey: 'send.role.vendor.blurb' },
};

export function roleMeta(role: PersonRole, t: Translate): RoleMeta {
  const k = ROLE_KEYS[role];
  return k ? { label: t(k.labelKey), icon: k.icon, blurb: t(k.blurbKey) } : { label: role, icon: 'person', blurb: '' };
}

/* -------------------------------------------------- my parcels (S21) -- */

/** "You are sending" / "Coming to you" — the person's side of a parcel, in plain words. */
export function relationWord(relation: 'sent' | 'received', t: Translate): string {
  return relation === 'received' ? t('send.relation.received') : t('send.relation.sent');
}

/** The one-line subtitle under a parcel row: where it is headed + the kind of send. */
export function parcelRowLine(p: ConsumerParcelView, t: Translate): string {
  const bits = [p.relation === 'received' ? t('send.logic.rowFrom', { zone: p.originZone }) : t('send.logic.rowTo', { zone: p.destZone })];
  bits.push(p.vendorOrder ? t('send.logic.storeOrder') : t('send.logic.personalSend'));
  if (p.runningLate) bits.push(t('send.late.short'));
  if (p.tellReceiver) bits.push(t('send.tell.short'));
  return bits.join(' · ');
}

/** Newest movement first isn't enough for a person — surface the parcels that still need them on top:
 *  anything ready to collect, then in-flight, then finished. Pure + stable for testing. */
export function sortForPerson(list: ConsumerParcelView[]): ConsumerParcelView[] {
  const rank = (s: ParcelStatus): number => {
    if (s === 'Unclaimed') return -1; // act now, and it is costing something
    if (s === 'Ready_For_Pickup') return 0; // act now
    if (s === 'Delivered' || s === 'Voided' || s === 'Disputed') return 2; // done
    return 1; // in flight
  };
  return [...list].sort((a, b) => {
    const r = rank(a.status) - rank(b.status);
    if (r !== 0) return r;
    return a.updatedAt < b.updatedAt ? 1 : -1; // newest first within a band
  });
}

/** How long a finished parcel stays in the list itself: as long as somebody may still send it back, rate it or say what is wrong. */
const DONE_IN_SIGHT_DAYS = 30;

/**
 * 2026-12-27 — a parcel that is over: delivered, cancelled, or reported and decided, a month ago or more, with no money on its way
 * back. It goes behind a link under the others (PastLink.tsx), never away.
 */
export function parcelOver(p: Pick<ConsumerParcelView, 'status' | 'updatedAt' | 'refund' | 'disputeOutcome'>, now = Date.now()): boolean {
  const done = p.status === 'Delivered' || p.status === 'Voided' || (p.status === 'Disputed' && Boolean(p.disputeOutcome));
  return done && !p.refund && now - Date.parse(p.updatedAt) > DONE_IN_SIGHT_DAYS * 86_400_000;
}

/** A parcel that is off the normal ladder (cancelled / disputed) renders as a note, not a rung. */
export function isOffLadder(status: ParcelStatus): boolean {
  return ladderIndex(status) === -1;
}

/**
 * THE LIVE LINE in the top bar — the parcel this person actually has in play.
 *
 * It replaced "See the price. Pay at the shop." — a tagline, and a tagline is the one thing that can
 * never go here: it says the same words to somebody with nothing in play and to somebody whose parcel
 * has been sitting at a shop for two days.
 *
 * Ready to collect comes first and alone, because it is the only line in this product that asks the
 * reader to get up and go somewhere. Signed out, or with nothing moving, the bar says nothing at all
 * — an empty line beats a sentence nobody needs.
 */
export function sendWorkLine(parcels: { sent: Array<{ status: string }>; received: Array<{ status: string }> } | null, t: Translate): string | undefined {
  if (!parcels) return undefined;
  const all = [...parcels.sent, ...parcels.received];
  // The overdue ones get their own line and come first. "1 to collect" and "1 waiting past its date"
  // ask a person to do the same thing with very different urgency, and folding them together loses that.
  const late = all.filter((p) => p.status === 'Unclaimed').length;
  if (late > 0) return late === 1 ? t('send.bar.unclaimedOne') : t('send.bar.unclaimedMany', { count: late });
  const ready = all.filter((p) => p.status === 'Ready_For_Pickup').length;
  if (ready > 0) return ready === 1 ? t('send.bar.readyOne') : t('send.bar.readyMany', { count: ready });
  const moving = all.filter((p) => p.status === 'At_PUDO' || p.status === 'On_Bus' || p.status === 'At_MDP').length;
  if (moving > 0) return moving === 1 ? t('send.bar.movingOne') : t('send.bar.movingMany', { count: moving });
  return undefined;
}

/**
 * What this shipment is covered for, in one sentence — or null when nothing is.
 *
 * A sender is entitled to know this BEFORE they hand a box over, and it is the only line on the price
 * card that is about what happens when things go wrong. It is deliberately not a sales pitch: where a
 * sister covers nothing, this says so plainly rather than going quiet, because "we did not mention it"
 * is not a thing anybody should discover after their parcel is broken.
 */
export function coverLine(q: QuoteView, t: Translate): string | null {
  const free = q.insurance?.freeLimit ?? 0;
  if (free > 0) return t('send.logic.coverFree', { amount: money(free, q.currency) });
  return t('send.logic.coverNone');
}

/**
 * `/send/?follow=1` — where a store's checkout widget sends a buyer who wants to follow their parcel.
 *
 * The buyer has just been shown what delivery costs, on a shop's page, and nothing has been sent yet. What they need
 * is an account on the number they are about to give that shop: a parcel a store sends to a number shows in the
 * account on it, whether the account came first or the parcel did.
 *
 * So the link lands on My parcels, and what stands in front of it depends on the device: a session → the list itself;
 * a number this device remembers → its PIN; nobody → signing up. `following` is what puts the one sentence about the
 * shop's number above the form. Null when the address carries no such link.
 */
export function followLanding(search: string, device: { session: boolean; knownPhone: boolean }): { following: boolean; authMode?: 'enroll' | 'login' } | null {
  if (!new URLSearchParams(search).has('follow')) return null;
  if (device.session) return { following: false };
  return { following: true, authMode: device.knownPhone ? 'login' : 'enroll' };
}

/* ---------------------------------------------------- how a reported problem ended -- */

/** Whose report it was, by how it went: the receiver's own, the receiver's as the sender reads it, or the shop's. */
const OUTCOME_TITLES = {
  mine: { upheld: 'send.outcome.upheldMine', partly_upheld: 'send.outcome.partlyMine', rejected: 'send.outcome.rejectedMine', report_only: 'send.outcome.reportMine' },
  theirs: { upheld: 'send.outcome.upheldTheirs', partly_upheld: 'send.outcome.partlyTheirs', rejected: 'send.outcome.rejectedTheirs', report_only: 'send.outcome.reportTheirs' },
  shop: { upheld: 'send.outcome.upheldShop', partly_upheld: 'send.outcome.partlyShop', rejected: 'send.outcome.rejectedShop', report_only: 'send.outcome.reportShop' },
} as const;

/**
 * HOW A REPORTED PROBLEM ENDED, in words — for whoever is reading: the receiver who reported it, or the
 * sender who paid for the shipment. Almost always it ended in a damage claim report and no decision at all;
 * the three decisions are for a parcel whose company has stated cover and so pays from its own books.
 *
 * It used to end in silence. The decision and its reason were written down and the parcel went back to
 * "delivered"; the person who had reported broken goods opened the app and found nothing had been said.
 *
 * THE TITLE says whose report it was and how it went: the receiver's own, the receiver's as the sender reads
 * it, or the SHOP's — a problem the shop raised at its counter is nobody's "your report", and a receiver told
 * theirs was "not upheld" about a parcel they had not yet come for would not know what was meant. A shop's
 * report that is not upheld is no bad news to either of them: the parcel is as it should be.
 *
 * THE LINES under it are: the network's reason, as it was written; and, when something was awarded, WHERE
 * THE MONEY WENT — because that is the surprising part. An award is paid to whoever bought the shipment from
 * the network: the store, for something bought in a store; the sender, for a parcel handed in at a counter.
 * Never to the receiver directly, and saying so here is what stops somebody waiting for money that was never
 * coming to them.
 */
export function disputeOutcomeWords(
  outcome: { origin?: 'buyer' | 'counter'; decision: 'upheld' | 'partly_upheld' | 'rejected' | 'report_only'; note: string; award?: number; currency?: string; paidTo?: 'store' | 'sender' },
  relation: 'sent' | 'received',
  cash: (amount: number, currency?: string) => string,
  t: Translate,
): { tone: 'ok' | 'warn' | 'info'; title: string; lines: string[] } {
  const mine = relation === 'received';
  const whose = outcome.origin === 'counter' ? 'shop' : mine ? 'mine' : 'theirs';
  const title = t(OUTCOME_TITLES[whose][outcome.decision]);
  // NOBODY OF OURS DECIDED ANYTHING (the user, 2026-10-12: "I wonder whether that is our jurisdiction"). So there is
  // no reasoning to show and nothing to call good or bad news: what is said is that the problem is on record, and
  // where the report is: on this parcel, for the receiver and — a copy of it — for the sender (the user, 2026-10-15).
  if (outcome.decision === 'report_only') {
    return { tone: 'info', title, lines: [t(mine ? 'send.outcome.reportOnParcel' : 'send.outcome.reportCopyForSender')] };
  }
  const lines = [outcome.note.trim()].filter(Boolean);
  if (outcome.award && outcome.award > 0) {
    const amount = cash(outcome.award, outcome.currency);
    if (outcome.paidTo === 'store') lines.push(t(mine ? 'send.outcome.toStoreMine' : 'send.outcome.toStoreTheirs', { amount }));
    else lines.push(t(mine ? 'send.outcome.toSenderMine' : 'send.outcome.toSenderTheirs', { amount }));
  }
  return { tone: outcome.decision === 'rejected' && whose !== 'shop' ? 'warn' : 'ok', title, lines };
}
