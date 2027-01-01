/**
 * Pure agent domain logic — no DOM, no fetch, no Preact. Deterministic and unit-tested,
 * because these lines decide whether a shopkeeper may take a parcel (and someone's money).
 *
 * The gate messaging and the price-vs-market maths are harvested from the legacy agent.js
 * so the PWA and the old page can never disagree about what "locked" or "12% above" means.
 *
 * Prose is threaded through `t` (the translate function from useT()/the plain t) so this module
 * stays pure and testable — English is the base catalog, so a test passing the real `t` sees the
 * English literals. Enumerated presentation (status/size/nature/…) resolves catalog keys via `t`.
 */

import type { FiscalCountry, FiscalForm } from '../../shared/fiscal-codes';
import { SHELF_COLORS, slotAloud } from '../../shared/shelfSlot';
import { EMPTY_WORK, workBlocker, type LoadWorkForm } from '../../shared/loadWork';
import { dangerousGoodsValue, isDangerousNature } from '../../shared/dangerousGoods';
import { emptyLine, linesGap, type PackageKind, type PackageLineForm } from '../../shared/packageLines';
import { distanceLabel, haversineKm, type GeoPoint } from '../../shared/geo';
import { readerLocale, type MessageKey, type Translate } from '../../shared/i18n';
import { countryNameIn } from '../../shared/documents/documents';
import { cash } from '../../shared/money';

/**
 * 2026-12-18 — WHAT THE COUNTER SAYS UNDER THE SUM IT TAKES AS A PARCEL IS COLLECTED: from abroad, our clearance and the last leg; back from
 * another shop where nobody collected it, that — and, where its sender pays them, how much of the sum is the days it waited there; else
 * goods withdrawn at a hub. The figures are the server's (its payAtCollection).
 * `cash` false (2026-12-27): it is paid by phone or QR code, so nothing is taken in cash or comes off the balance for it.
 */
export function dueDetail(due: { amount: number; currency: string; holding?: number; holdingDays?: number; fromShop?: true }, crossedFrom: string | undefined, t: Translate, cash = true): string {
  if (!cash) {
    if (crossedFrom) return t('agent.counterPay.why.abroad');
    if (due.fromShop && due.holding) return t('agent.counterPay.why.uncollectedDays', { amount: money(due.holding, due.currency), days: due.holdingDays ?? 1 });
    return t(due.fromShop ? 'agent.counterPay.why.uncollected' : 'agent.counterPay.why.wayBack');
  }
  if (crossedFrom) return t('agent.release.abroadDetail');
  if (due.fromShop && due.holding) return t('agent.release.uncollectedBackDays', { amount: money(due.holding, due.currency), days: due.holdingDays ?? 1 });
  if (due.fromShop) return t('agent.release.uncollectedBackDetail');
  return t('agent.release.wayBackDetail');
}
import type { AgentStatus, AgentView, Benchmark, CorridorRow, GateView, AbroadRoute, NetworkPoint, ParcelSize, ParcelStatus, ParcelView, PhonePay, TakeInTerms, WaitingTerms } from './types';

/**
 * 2026-12-18 — WHAT THE COUNTER SAYS TO A WALK-UP SENDER BEFORE TAKING THE PARCEL IN (the owner: "make sure it is communicated to senders
 * and receivers that waiting costs money"): the days free at the shop it goes to, a day's fee after them, and, where nobody collects it,
 * what its sender pays when it comes back. Every figure is the quote's; nothing where the server sent none (a day costs nothing there).
 */
export function waitingToSay(w: WaitingTerms | null | undefined, t: Translate): string[] {
  if (!w) return [];
  const rate = money(w.perDay, w.currency);
  const lines = [t('agent.accept.waitingFree', { days: w.freeDays }), t('agent.accept.waitingAfter', { rate, max: w.maxDays })];
  if (w.backToSender) lines.push(t(w.senderPaysDays ? 'agent.accept.waitingBackDays' : 'agent.accept.waitingBackWay'));
  return lines;
}

/* ---------------------------------------------------------- take-in terms -- */

export interface TermsNotice {
  tone: 'info' | 'warn' | 'danger';
  icon: 'wallet' | 'warning';
  title: string;
  detail: string;
}

/** 2026-12-26 — the shop's country by its name, in the reader's language: a sentence for a customer never says "in UG". */
export const termsCountry = (terms: Pick<TakeInTerms, 'jurisdiction'> | null | undefined): string => (terms?.jurisdiction ? countryNameIn(terms.jurisdiction, readerLocale() ?? 'en') : '—');

/**
 * P3 — the words the counter reads out BEFORE the goods are accepted: whose promise, who answers, the cover.
 * Worded from the server's answer, never recomputed here, so the screen and the claim that may follow
 * cannot name two different promises.
 */
export function takeInTermsNotice(terms: TakeInTerms, t: Translate, carrier?: string): TermsNotice {
  const country = termsCountry(terms);
  if (terms.promise === 'none') {
    // 2026-12-26 — on hold: an open country where nothing new is taken in for now, and what is on its way goes on.
    if (terms.onHold) return { tone: 'warn', icon: 'warning', title: t('agent.accept.holdTitle'), detail: t('agent.accept.holdDetail', { country }) };
    return { tone: 'danger', icon: 'warning', title: t('agent.accept.termsNoneTitle'), detail: t('agent.accept.termsNoneDetail', { country }) };
  }
  if (terms.promise === 'theirs') {
    // 2026-11-20 — and where nobody holds money, that the carrier pays the hubs, the drivers and the shop at the far end itself (P4-g).
    // 2026-12-26 — by its name, where the one that sold it is known.
    return { tone: 'warn', icon: 'warning', title: carrier ? t('agent.carrier.answers', { carrier }) : t('agent.accept.termsTheirsTitle'), detail: t('agent.accept.termsTheirsDetail', { country }) + (terms.carrierPays ? ` ${t('agent.accept.termsCarrierPays')}` : '') };
  }
  const sister = terms.answeredBy ?? t('agent.accept.termsOursUs');
  // P4 — said in the same breath: the work is owed, but it cannot be paid out in this country yet.
  const unpaid = terms.paidOut ? '' : ` ${t('agent.accept.termsOwedNotPaid', { country })}`;
  // NOTHING COVERS IT. The company carries the parcel and keeps the record; it pays no claim from its own books
  // (the user, 2026-10-12). That is a risk the CUSTOMER takes, so it is said as a warning and has to be said to them
  // — before the goods are accepted, not on the day something breaks. It used to read "Covered by …, a claim is
  // decided case by case", which promised a decision nobody will make.
  if (terms.coverBasis === 'no-stated-limit') {
    return { tone: 'warn', icon: 'warning', title: t('agent.accept.termsNoCoverTitle', { sister }), detail: t('agent.accept.termsOursNoLimit', { sister }) + unpaid };
  }
  const money = { sister, amount: terms.coverLimit.toFixed(2), currency: terms.currency };
  const detail = terms.coverBasis === 'declared' ? t('agent.accept.termsOursDeclared', money) : t('agent.accept.termsOursLimit', money);
  return { tone: 'info', icon: 'wallet', title: t('agent.accept.termsOursTitle', { sister }), detail: detail + unpaid };
}

/**
 * Whether the customer has to be TOLD the terms before the goods are accepted, and the shopkeeper has to say they
 * were: where the carrier answers and not us, and where a company of ours carries the parcel and covers nothing.
 */
export function termsNeedTelling(terms: TakeInTerms | null): boolean {
  if (!terms) return false;
  return terms.promise === 'theirs' || (terms.promise === 'ours' && terms.coverBasis === 'no-stated-limit');
}

/**
 * Why a take-in may not be confirmed YET on account of its terms — or null. A shopkeeper cannot consent to a
 * risk the screen never named, so terms still loading or failed to load block exactly like a refusal does,
 * and the carrier's promise needs the customer told, not just the screen shown.
 */
export function termsBlock(terms: TakeInTerms | null, loadState: 'idle' | 'loading' | 'ready' | 'error', told: boolean, t: Translate): string | null {
  if (loadState === 'error') return t('agent.accept.termsFailed');
  if (!terms || loadState !== 'ready') return t('agent.accept.termsChecking');
  if (terms.promise === 'none') return t('agent.accept.termsNoneTitle');
  if (terms.promise === 'theirs' && !told) return t('agent.accept.termsTickFirst');
  // Nothing of ours covers it: the customer is told before the goods change hands, as for the carrier's promise.
  if (termsNeedTelling(terms) && !told) return t('agent.accept.termsTickFirst');
  return null;
}

/**
 * 2026-11-20 — PAID BY PHONE FIRST (a partner's country, 4b): what still stands between the counter and the take-in — nothing once
 * the payment for this very parcel is paid; otherwise what to do. Null where the counter takes no payment by phone.
 */
export function phonePayBlock(terms: TakeInTerms | null, pay: PhonePay | null, parcelId: string, online: boolean, t: Translate): string | null {
  if (!terms?.payByPhone) return null;
  const mine = pay && pay.parcelId === parcelId.trim().toUpperCase() ? pay : null;
  if (mine?.state === 'paid') return null;
  if (!online) return t('agent.accept.pay.needsSignal');
  if (mine?.state === 'asked') return mine.byQr ? t('agent.accept.pay.waitingQr') : t('agent.accept.pay.waiting', { ends: mine.phoneEnds });
  return t('agent.accept.pay.first');
}

/* ------------------------------------------------------------------- gate -- */

export interface GateNotice {
  tone: 'info' | 'warn' | 'danger';
  title: string;
  detail: string;
}

/**
 * What the shopkeeper is told when the wallet gate says no. The legacy page had one
 * sentence for both cases; the S4 error contract gives us the machine code, so a locked
 * account and a thin wallet get their own words (and their own icons upstream).
 */
export function gateNotice(agent: Pick<AgentView, 'status' | 'kycRejection' | 'stoppedByStaff'> | null, gate: GateView | null, t: Translate): GateNotice | null {
  if (!agent || !gate || gate.ok) return null;
  // COMING (2026-10-25): approved before its country opened. Nothing to put right — only the day to wait for, and it is told.
  if (gate.code === 'COUNTRY_NOT_OPEN') return { tone: 'info', title: t('agent.logic.gateNotOpenTitle'), detail: t('agent.logic.gateNotOpenDetail') };
  // Held over its national ID: said as what it is. Topping up would not open the counter, so it must not be asked for.
  if (gate.code === 'ID_HELD') return { tone: 'danger', title: t('agent.logic.gateIdHeldTitle'), detail: t('agent.logic.gateIdHeldDetail') };
  // Round 40 — the trading licence lapsed and the grace is over: the same, and what ends it is the renewed licence.
  if (gate.code === 'LICENCE_LAPSED') return { tone: 'danger', title: t('agent.logic.gateLicenceTitle'), detail: t('agent.logic.gateLicenceDetail') };
  // 2026-12-09 — stopped by SeeBuyGet staff (the owner's S3): why, in staff's own words — never who. A hub's counter whose hub was
  // stopped holds no stop of its own: it is told so, and the hub's own app says why.
  // 2026-12-09 (S12) — a hub's counter stopped with its hub: the hub's name and why, in the very sentence a walk-up here is refused
  // with (the server's `stopSaid`) — one message in both places. Only a server that predates it leaves the pointer to the hub's app.
  // 2027-01-01 — the shop's own stop is said by the card at the top of its home screen, with its answer (shared/StoppedCard.tsx): not twice.
  if (gate.code === 'SHOP_STOPPED') {
    if (agent.stoppedByStaff) return null;
    return { tone: 'danger', title: t('agent.logic.gateStoppedTitle'), detail: gate.stopSaid?.trim() || t('agent.logic.gateHubStoppedDetail') };
  }
  // NOT YET THROUGH THE DOOR IS NOT "LOCKED". A new shop was shown "Account locked — top up your wallet to start
  // accepting parcels AGAIN" under the request for its papers: money asked for before anybody had agreed to anything,
  // in words for a shop that had been open. What it is waiting on is said once, by papersStep.
  if (papersStep(agent)) return null;
  // 2026-12-27 — too low for cash, and open all the same for a parcel paid by phone or QR code: said as that.
  if (canAcceptPaid(gate)) return { tone: 'warn', title: t('agent.logic.gateLowTitle'), detail: t('agent.counterPay.gateLow') };
  if (agent.status === 'LOCKED' || gate.code === 'AGENT_LOCKED') {
    return {
      tone: 'danger',
      title: t('agent.logic.gateLockedTitle'),
      detail: t('agent.logic.gateLockedDetail'),
    };
  }
  return {
    tone: 'warn',
    title: t('agent.logic.gateLowTitle'),
    detail:
      gate.shortfall && gate.shortfall > 0
        ? t('agent.logic.gateLowShortfall', { amount: money(gate.shortfall, gate.currency) })
        : t('agent.logic.gateLowDetail'),
  };
}

/**
 * Round 40 — WHAT THE HOME SCREEN SAYS ABOUT THE SHOP'S TRADING LICENCE, and whether it offers to send the renewed one. Nothing
 * while it is in date and nothing was sent back; from thirty days before it runs out, the day and what follows; once sent, that
 * it is with SeeBuyGet (sending twice is not an action). The day new parcels stop is said whatever was sent: it is a fact.
 */
export interface LicenceNotice {
  tone: 'info' | 'warn' | 'danger';
  title: string;
  detail: string;
  /** Offer to send the renewed licence. */
  send: boolean;
}

export function licenceNotice(agent: Pick<AgentView, 'licenceStanding' | 'licenceRenewal' | 'licenceRenewalRefusal'> | null, t: Translate, day: (iso: string) => string): LicenceNotice | null {
  const l = agent?.licenceStanding;
  if (!l) return null;
  const runs = l.expiresAt ? day(l.expiresAt) : '';
  const stops = l.stopsOn ? day(l.stopsOn) : '';
  const sent = agent?.licenceRenewal;
  const refused = agent?.licenceRenewalRefusal;
  if (l.state === 'stopped') {
    return { tone: 'danger', title: t('agent.licence.stoppedTitle'), detail: sent ? t('agent.licence.stoppedSent', { day: runs }) : t('agent.licence.stoppedBody', { day: runs }), send: !sent };
  }
  if (sent) return { tone: 'info', title: t('agent.licence.sentTitle'), detail: t('agent.licence.sentBody', { day: day(sent.expiresAt) }), send: false };
  if (refused) return { tone: 'danger', title: t('agent.licence.refusedTitle'), detail: t('agent.licence.refusedBody', { reason: refused.reason }), send: true };
  if (l.state === 'grace') return { tone: 'danger', title: t('agent.licence.graceTitle'), detail: t('agent.licence.graceBody', { day: runs, stops, n: l.graceDaysLeft ?? 0 }), send: true };
  if (l.state === 'due') return { tone: 'warn', title: t('agent.licence.dueTitle', { n: l.daysLeft ?? 1 }), detail: t('agent.licence.dueBody', { day: runs }), send: true };
  return null;
}

/** The renewed licence can go: a photo taken, and a whole date typed. */
export function licenceReady(v: { photo: string; expiresAt: string }): boolean {
  return Boolean(v.photo) && /^\d{4}-\d{2}-\d{2}$/.test(v.expiresAt);
}

/** Accepting is possible only when the gate says so — every accept costs wallet money. */
export function canAccept(gate: GateView | null): boolean {
  return Boolean(gate?.ok);
}

/** 2026-12-27 — …or a parcel paid by phone or QR code, which costs the shop's balance nothing (counterPay.ts): the take-in opens for that alone. */
export const canAcceptPaid = (gate: GateView | null): boolean => Boolean(gate && !gate.ok && gate.paidOk);

/**
 * 2027-01-01 — SHUT OVER MONEY, and only then is the wallet what opens it. “Top up your wallet first” stood under “Take in a parcel” for every
 * closed counter: a stop by staff, a held ID and a lapsed licence too, with money enough in the wallet.
 */
export const moneyShuts = (gate: GateView | null): boolean => !gate || !['COUNTRY_NOT_OPEN', 'ID_HELD', 'LICENCE_LAPSED', 'SHOP_STOPPED'].includes(gate.code ?? '');

/**
 * WHERE A SHOP STANDS BEFORE IT CAN TAKE A PARCEL, AND WHOSE MOVE IT IS.
 *
 * A new shop was shown "Your shop is draft. SeeBuyGet must activate it" — the name of a state, and a sentence that
 * put the next step on us. It was the shop's: three photographs nobody had asked it for, on a screen that had no way
 * to send them. So each step here says who acts: `send` (the shop, with the reason when its papers came back),
 * `with_staff` (us — and nothing for the shop to do), `pay_in` (the shop again). Null once it is through.
 */
export type PapersStep = { kind: 'send'; refusedWhy?: string } | { kind: 'with_staff' } | { kind: 'pay_in' };
export function papersStep(agent: { status: AgentStatus; kycRejection?: { reason: string } } | null | undefined): PapersStep | null {
  if (!agent) return null;
  if (agent.status === 'DRAFT') {
    // Quoted inside a sentence on the screen, so without the full stop its writer may have ended it on.
    const why = agent.kycRejection?.reason?.trim().replace(/[.\s]+$/, '');
    return why ? { kind: 'send', refusedWhy: why } : { kind: 'send' };
  }
  if (agent.status === 'KYC_PENDING') return { kind: 'with_staff' };
  if (agent.status === 'APPROVED_UNFUNDED') return { kind: 'pay_in' };
  return null;
}

/**
 * 2026-12-09 (w2-shop) — WHAT THE SHOP HAS STILL TO SET ITSELF, as the server says it (`setUpLeft`, shop-set-up.ts there): its pin
 * (it stands where its address places it until then — shown, never holding anything up), its hours and its shelf (its papers wait
 * for both). The common practice of an onboarding checklist: what is missing is said before anything is refused. A live fact,
 * never dismissed; empty once all are set. Not for one of the shop's people at the counter: the settings are the owner's.
 */
export type SetUpItem = 'pin' | 'hours' | 'shelf';
export function setUpLeft(agent: Pick<AgentView, 'setUpLeft'> | null | undefined): SetUpItem[] {
  const order: SetUpItem[] = ['pin', 'hours', 'shelf'];
  const left = new Set(agent?.setUpLeft ?? []);
  return order.filter((i) => left.has(i));
}

/** Where each item is set, one tap away: the shelf is its own screen; the pin and the hours are sheets on My shop. */
export function setUpOpens(item: SetUpItem): { screen: 'shelf' } | { sheet: 'location' | 'hours' } {
  return item === 'shelf' ? { screen: 'shelf' } : { sheet: item === 'pin' ? 'location' : 'hours' };
}

/** What the papers wait for, of what is left: the hours and the shelf (submitKyc refuses without them) — never the pin. */
export function papersWaitFor(agent: Pick<AgentView, 'setUpLeft'> | null | undefined): Array<'hours' | 'shelf'> {
  return setUpLeft(agent).filter((i): i is 'hours' | 'shelf' => i !== 'pin');
}

/** Nothing is sent until all three are there: a shop told "something is missing" has to guess which. */
// 2026-11-04 — the papers uploaded and not sent: shared with the Hub app (shared/papers.ts).
export { unsentPapersOf } from '../../shared/papers';

export function papersReady(papers: { idCopy: string; licence: string; shopFront: string }): boolean {
  return Boolean(papers.idCopy && papers.licence && papers.shopFront);
}

/* ------------------------------------------------------------------ money -- */

/**
 * Money is always shown with two decimals — a shopkeeper reconciles against this figure — and in the money the
 * server named for it (the shop's company's, or the books a line was posted to). Without one, the bare number: what
 * a price box holds, and what is shown where nothing says which money it is.
 */
export function money(v: number | null | undefined, currency: string | undefined): string {
  return cash(v, currency);
}

/* ------------------------------------------------------------------- bags -- */

/**
 * 2026-12-04 — a bag closed for the road and still standing at the shop: offered to drivers, or taken on by one who has not
 * loaded it yet. Its tag is shown from the shop's list of closed bags until it leaves (the review of 12-04).
 */
export function bagIsClosed(status: string | undefined): boolean {
  return status === 'available' || status === 'claimed';
}

/* ------------------------------------------------------------------ shelf -- */

/** The colour each column has (shared/shelfSlot.ts, a mirror of the backend's): the client draws the same grid the
 *  server labels. Presentation only; the server stays authoritative on real slots. */
export { SHELF_COLORS };

/**
 * WHERE EACH PARCEL OUT OF A BAG GOES — one line per slot, in the order somebody walks a shelf: column by
 * column (a column is a colour), top row first. Several small parcels given the same slot share a line.
 *
 * A bag is opened with five parcels in it and the app said "5 parcels shelved". Which of them in which slot was
 * known to the server and shown to nobody, and a parcel in the wrong slot is a customer sent to an empty one.
 */
export function putAwayList(shelved: Array<{ parcelId: string; slot: string }>): Array<{ slot: string; parcelIds: string[] }> {
  const place = (slot: string) => {
    const [colour, row] = slot.split('-');
    const column = SHELF_COLORS.indexOf(colour);
    return (column < 0 ? SHELF_COLORS.length : column) * 1000 + (Number(row) || 0);
  };
  const bySlot = new Map<string, string[]>();
  for (const s of shelved) if (s.slot) bySlot.set(s.slot, [...(bySlot.get(s.slot) ?? []), s.parcelId]);
  return [...bySlot.entries()].sort((a, b) => place(a[0]) - place(b[0])).map(([slot, parcelIds]) => ({ slot, parcelIds }));
}

/** The put-away list, read out: "Red 2: parcel …. Amber 1: parcels … and …." */
export function putAwayAloud(list: Array<{ slot: string; parcelIds: string[] }>, t: Translate): string {
  return [t('agent.receivebag.putAwayTitle') + '.', ...list.map((row) => `${slotAloud(row.slot, t)}: ${row.parcelIds.join(', ')}.`)].join(' ');
}

/** A shelf must hold at least this many slots (mirrors the backend MIN_SLOTS). */
export const MIN_SHELF_SLOTS = 6;

/** Floor room for outbound BAGS — what a shop that has never said gets, and the ceiling it can declare
 *  (mirrors the backend DEFAULT_BAG_BAYS / MAX_BAG_BAYS). The server stays authoritative. */
export const DEFAULT_BAG_BAYS = 2;
export const MAX_BAG_BAYS = 20;
/** 2026-11-06 — the corner for CLOSED bags waiting for a driver (mirrors the backend MAX_CLOSED_BAG_ROOM): none until said. */
export const MAX_CLOSED_BAG_ROOM = 50;

/** The current grid's dimensions, read back from its slots (max row/col), or null for an empty grid. */
export function gridDims(slots: ReadonlyArray<{ row: number; col: number }> | undefined): { rows: number; cols: number } | null {
  if (!slots || !slots.length) return null;
  return { rows: Math.max(...slots.map((s) => s.row)), cols: Math.max(...slots.map((s) => s.col)) };
}

/* ------------------------------------------------------------------ zones -- */

/** Destinations this shop can send toward: active corridors leaving the shop's zone. */
export function destinationZones(corridors: CorridorRow[] | null, myZone: string | undefined): string[] {
  if (!corridors || !myZone) return [];
  return [...new Set(corridors.filter((c) => c.originZone === myZone && c.status === 'active').map((c) => c.destZone))];
}

/* ----------------------------------------------------------------- accept -- */

/** Plain-language size tiers for a low-literacy counter, resolved through `t`. */
const SIZE_KEYS: Record<ParcelSize, { labelKey: MessageKey; hintKey: MessageKey }> = {
  S: { labelKey: 'agent.size.s.label', hintKey: 'agent.size.s.hint' },
  M: { labelKey: 'agent.size.m.label', hintKey: 'agent.size.m.hint' },
  L: { labelKey: 'agent.size.l.label', hintKey: 'agent.size.l.hint' },
  HEAVY: { labelKey: 'agent.size.heavy.label', hintKey: 'agent.size.heavy.hint' },
};

/** The commodity's primary cargo nature (S30). Plain-language labels for a low-literacy counter; the code
 *  drives the backend compatibility matrix (e.g. cement powder never rides with fresh food). GEN is default. */
export type CargoNature = 'GEN' | 'FOD' | 'FOP' | 'HAZ-CHEM' | 'HAZ-DUST' | 'HAZ-BIO' | 'HAZ-FLAM' | 'FRG' | 'ODR' | 'HUM';
export const NATURES: Array<{ key: CargoNature; labelKey: MessageKey; detailKey: MessageKey }> = [
  { key: 'GEN', labelKey: 'agent.nature.gen', detailKey: 'agent.nature.genWhy' },
  { key: 'FOD', labelKey: 'agent.nature.fod', detailKey: 'agent.nature.fodWhy' },
  { key: 'FOP', labelKey: 'agent.nature.fop', detailKey: 'agent.nature.fopWhy' },
  { key: 'FRG', labelKey: 'agent.nature.frg', detailKey: 'agent.nature.frgWhy' },
  { key: 'ODR', labelKey: 'agent.nature.odr', detailKey: 'agent.nature.odrWhy' },
  { key: 'HUM', labelKey: 'agent.nature.hum', detailKey: 'agent.nature.humWhy' },
  { key: 'HAZ-CHEM', labelKey: 'agent.nature.hazChem', detailKey: 'agent.nature.hazChemWhy' },
  { key: 'HAZ-DUST', labelKey: 'agent.nature.hazDust', detailKey: 'agent.nature.hazDustWhy' },
  { key: 'HAZ-BIO', labelKey: 'agent.nature.hazBio', detailKey: 'agent.nature.hazBioWhy' },
  { key: 'HAZ-FLAM', labelKey: 'agent.nature.hazFlam', detailKey: 'agent.nature.hazFlamWhy' },
];

/** Plain words for a cargo nature code (falls back to the raw code for an unknown one). */
export function natureLabel(code: string, t: Translate): string {
  const n = NATURES.find((x) => x.key === code);
  return n ? t(n.labelKey) : code;
}

/** F3 — the durable dry commodities a consolidation lot may hold (grain/dry food, general goods, cement/
 *  powder). Perishables are excluded — they book freight directly; the backend enforces the same via tempBand,
 *  this is the curated on-screen subset. */
export const DURABLE_NATURES: CargoNature[] = ['GEN', 'FOD', 'HAZ-DUST'];

/** F3 — a lot's fill progress for the UI: the accumulated vs target weight with a clamped percentage. */
export function consignmentProgress(lot: { weightKg: number; targetKg: number }): { pct: number; label: string } {
  const pct = lot.targetKg > 0 ? Math.min(100, Math.max(0, Math.round((lot.weightKg / lot.targetKg) * 100))) : 0;
  return { pct, label: `${lot.weightKg} / ${lot.targetKg} kg` };
}

/** REP2 — the driver failings an agent can flag alongside the star rating, in plain words (the movement
 *  leg the shop actually witnesses). Keys mirror the backend DRIVER_ISSUES. */
export const DRIVER_ISSUE_LABELS: Array<{ key: string; labelKey: MessageKey }> = [
  { key: 'LATE_PICKUP', labelKey: 'agent.driverIssue.latePickup' },
  { key: 'LATE_ARRIVAL', labelKey: 'agent.driverIssue.lateArrival' },
  { key: 'KEPT_OVERNIGHT', labelKey: 'agent.driverIssue.keptOvernight' },
  { key: 'AFTER_HOURS', labelKey: 'agent.driverIssue.afterHours' },
  { key: 'EQUIPMENT_FAILURE', labelKey: 'agent.driverIssue.equipment' },
  { key: 'ROUGH_HANDLING', labelKey: 'agent.driverIssue.roughHandling' },
];

/** The measure-your-parcel fields (free-typed strings until they parse). */
export interface DimsForm {
  l: string;
  w: string;
  h: string;
  kg: string;
}

/**
 * 2026-11-18 — A PARCEL ABROAD (parcels across a border, step 2b): what the counter checks with the sender and writes for
 * customs — what is inside and how many, the value and its money from the invoice, the two photos, the seal, both names.
 */
export interface AbroadForm {
  contents: string;
  items: string;
  value: string;
  currency: string;
  invoicePhotoRef: string;
  contentsPhotoRef: string;
  seal: string;
  senderName: string;
  receiverName: string;
}

export const EMPTY_ABROAD: AbroadForm = { contents: '', items: '', value: '', currency: '', invoicePhotoRef: '', contentsPhotoRef: '', seal: '', senderName: '', receiverName: '' };

/** The route a picked shop is reached by, where it stands in another country a route is on to; else nothing. */
export function abroadRouteFor(points: NetworkPoint[] | null, destDid: string, ownCountry: string | undefined, routes: AbroadRoute[] = []): AbroadRoute | null {
  const dest = (points ?? []).find((p) => p.did === destDid);
  if (!dest?.country || !ownCountry || dest.country === ownCountry) return null;
  return routes.find((r) => r.to === dest.country) ?? null;
}

/** What the declaration still needs, in the order the counter does it; nothing once it is complete. */
export function abroadMissing(a: AbroadForm, t: Translate): string | null {
  if (a.contents.trim().length < 3) return t('agent.logic.acceptAbroadContents');
  if (!(Number.parseInt(a.items, 10) >= 1)) return t('agent.logic.acceptAbroadItems');
  if (!(num(a.value) > 0) || !/^[A-Za-z]{3}$/.test(a.currency.trim())) return t('agent.logic.acceptAbroadValue');
  if (!a.invoicePhotoRef) return t('agent.logic.acceptAbroadInvoice');
  if (!a.contentsPhotoRef) return t('agent.logic.acceptAbroadInside');
  if (a.seal.trim().length < 3) return t('agent.logic.acceptAbroadSeal');
  if (a.senderName.trim().length < 2 || a.receiverName.trim().length < 2) return t('agent.logic.acceptAbroadNames');
  return null;
}

/** The declaration as the server takes it. */
export function abroadBody(a: AbroadForm): { contents: string; itemCount: number; declaredValue: number; currency: string; invoicePhotoRef: string; contentsPhotoRef: string; seal: string; senderName: string; receiverName: string } {
  return {
    contents: a.contents.trim(),
    itemCount: Number.parseInt(a.items, 10),
    declaredValue: Math.round(num(a.value) * 100) / 100,
    currency: a.currency.trim().toUpperCase(),
    invoicePhotoRef: a.invoicePhotoRef,
    contentsPhotoRef: a.contentsPhotoRef,
    seal: a.seal.trim(),
    senderName: a.senderName.trim(),
    receiverName: a.receiverName.trim(),
  };
}

/** The redesigned walk-up intake: MEASURE the parcel (tier derived), pick a destination PUDO by Map or
 *  Address, plus nature, phones and a photo. No manual S/M/L/HEAVY, no typed zone. */
export interface AcceptForm {
  parcelId: string;
  dims: DimsForm;
  fragile: boolean;
  natureCode: CargoNature;
  /** 2026-11-22 — a load to a shop in another EU country (BG-2): the two countries, once the server asked the sender's word on
   *  what it holds; and that word. */
  goodsWord: { fromCountry: string; toCountry: string } | null;
  /** 2026-11-23 — to or from a shop in Romania or Bulgaria: the countries the server asked a code of, and the answers. */
  fiscalAsk: FiscalCountry[] | null;
  fiscal: FiscalForm;
  noGoodsWithOwnRules: boolean;
  /** 2026-12-13 — the counter asked the sender: nothing in it is on the list of goods we never carry (shared/ui/ForbiddenGoods). */
  nothingForbidden: boolean;
  /** How the counter is picking the destination: on a map, or by typing an area. */
  destMode: 'map' | 'address';
  destPudoDid: string;
  destZone: string; // the picked shop's zone (carried to accept())
  destShopName: string; // for display
  addressText: string; // the Address-mode query
  senderMobile: string;
  receiverMobile: string;
  photoRef: string;
  /** 2026-12-26 — where a carrier sells the trip (carrier.ts): which one ('' = not chosen yet), how the sender pays it, and that payment's reference. */
  carrierEntityId: string;
  /** 2026-12-27 — empty until chosen: then straight to the carrier where it can be, cash the second choice (carrier.ts). */
  carrierPaid: '' | 'cash' | 'direct';
  carrierReference: string;
  /** 2026-11-18 — to a shop in another country: its declaration (step 2b). */
  abroad: AbroadForm;
  // F2 — the counter-freight fields (only used when the DERIVED class is dedicated/P4+; a bus-sized load
  // ignores them). A too-big walk-up is booked as freight instead of refused: a cash budget cap, immediate or
  // planned pickup, and an optional customer phone.
  budgetCap: string; // the cash cap the customer prepays → the freight's maxSpend ceiling
  freightWhen: 'now' | 'planned';
  freightDate: string; // a datetime-local value (local time), when planned
  allowEarlyClaim: boolean; // planned: may a driver reserve it before its date (default true)
  customerMobile: string; // optional — the walk-in customer's phone (joins it to their "my shipments")
  // FB2b — post the load for drivers to NAME A PRICE the counter then accepts, rather than the first fit
  // truck taking it at the computed rate. The cash cap still binds: a price above what the customer agreed
  // cannot be accepted, whoever named it.
  negotiate: boolean;
  // FB2c — the two facts only a person standing at the load can supply, and that no measurement implies.
  // `indivisible` is the one that flips a heavy load from an open deck to a low-loader; `bodyHint` is what
  // the shop thinks it needs, recorded and shown but never matched on (a clerk cannot reliably tell a
  // skeletal from a flatbed, and a binding wrong pick would exclude the operator who could have carried it).
  indivisible: boolean;
  bodyHint: BodyHint; // '' = no opinion
  /** 2026-11-13 — what it takes to move it (unusual loads, U1–U3). Nothing chosen: booked as before. */
  work: LoadWorkForm;
  // FB5 — how it is PACKED. Asked outright and required, because it is the one thing here the clerk can see
  // rather than judge, and the one whose default silently decides both the body and what has to lift it.
  packaging: PackagingChoice; // '' = not yet answered, which blocks the booking
  /** 2026-12-24 — more packages than the one measured, booked as one load: a line for each kind. Null: one package, as it was measured. */
  packageLines: PackageLineForm[] | null;
  // FB2d — the bodies the CUSTOMER rules out. The opposite direction of travel from `bodyHint`, and a
  // different kind of fact: the hint is the shop's guess at what would work and binds nothing, while this is
  // the shipper's own refusal and binds a claim. At a counter the walk-in customer IS the shipper, so it is
  // theirs to say and the clerk's only to record. Empty = they ruled out nothing, which is the normal case.
  excludedBodies: ExcludedBody[];
  // FP7 — CMR box 13 at the counter: what the driver needs at the door, a contact to dial, a delivery window.
  instructions: string;
  contactName: string;
  contactPhone: string;
  deliveryWindow: string;
  // CMR boxes 2 and 9 at the counter (the gaps check, 2026-10-29): who receives it, and dangerous goods by their UN number.
  consigneeName: string;
  /** 2026-11-15 — the receiver's email: their delivery code is emailed once a driver has it (the owner: "yes"). */
  receiverEmail: string;
  /** 2026-11-27 — the language they read; empty: the clerk's own. */
  receiverLanguage?: string;
  dgUn: string;
  dgName: string;
  dgClass: string;
  dgGroup: '' | 'I' | 'II' | 'III';
  // CL1 — the trade term the customer agreed with their buyer, and the place it names.
  incoterm: IncotermChoice;
  namedPlace: string;
}

/**
 * FB5 — how the goods are PRESENTED for handling, which is the fact that decides the body and the kit.
 *
 * Unlike the body hint below, this is an OBSERVATION, not a guess: the clerk is looking at the load, and
 * "sacks or pallets?" is answerable by anyone who can see it. That is why it is asked here at all — the same
 * commodity is handled completely differently from place to place (sugar is poured into a food-grade tanker
 * in Holland and stacked in sacks on a flatbed in Kenya), so no rule keyed on WHAT it is can get both right.
 *
 * All seven the API accepts, because each one lifts and secures differently and the clerk can tell them
 * apart by sight — this is not the body picker's problem, where twenty-five options invite a confident
 * wrong answer.
 */
export const PACKAGING_OPTIONS = [
  { value: '', labelKey: 'agent.accept.packagingChoose', detailKey: 'agent.accept.packagingChoose' },
  { value: 'bagged', labelKey: 'agent.accept.packBagged', detailKey: 'agent.accept.packBaggedWhy' },
  { value: 'palletised', labelKey: 'agent.accept.packPalletised', detailKey: 'agent.accept.packPalletisedWhy' },
  { value: 'loose', labelKey: 'agent.accept.packLoose', detailKey: 'agent.accept.packLooseWhy' },
  { value: 'drummed', labelKey: 'agent.accept.packDrummed', detailKey: 'agent.accept.packDrummedWhy' },
  { value: 'baled', labelKey: 'agent.accept.packBaled', detailKey: 'agent.accept.packBaledWhy' },
  { value: 'ibc', labelKey: 'agent.accept.packIbc', detailKey: 'agent.accept.packIbcWhy' },
  { value: 'piece', labelKey: 'agent.accept.packPiece', detailKey: 'agent.accept.packPieceWhy' },
] as const;

/** The real packagings, in picker order — what the help sheet illustrates. "Choose…" is not a packaging. */
export const PACKAGING_HELP = PACKAGING_OPTIONS.filter(
  (p): p is (typeof PACKAGING_OPTIONS)[number] & { value: Packaging } => p.value !== '',
);

/** The picker's values as literals — so a packaging this form offers can never drift from one the API takes. */
export type PackagingChoice = (typeof PACKAGING_OPTIONS)[number]['value'];

/** A real packaging — every option except the "choose…" that heads the list. */
export type Packaging = Exclude<PackagingChoice, ''>;

/**
 * REQUIRED, unlike the body hint: an unanswered hint is honest ("I don't know what body it needs"), but an
 * unanswered packaging silently falls back to the deployment default and STAMPS a body on the load. Getting
 * it wrong is not cosmetic — it is what told eighteen tonnes of sacks it needed no handling equipment.
 */
export function packagingValue(p: PackagingChoice): Packaging | undefined {
  return p === '' ? undefined : p;
}

/**
 * The truck bodies a counter can sensibly name, with words a shop clerk would use.
 *
 * A deliberate SHORT list, not the full 25-body catalogue: this is an advisory hint from someone who has a
 * crate in front of them, and a picker with twenty-five options invites a confident wrong answer where "no
 * opinion" was the honest one. Anything not here is left blank and derived from the load's own facts.
 */
export const BODY_HINTS = [
  { value: '', labelKey: 'agent.accept.bodyAny', detailKey: 'agent.accept.bodyAnyWhy' },
  { value: 'flatbed', labelKey: 'agent.accept.bodyFlatbed', detailKey: 'agent.accept.bodyFlatbedWhy' },
  { value: 'box', labelKey: 'agent.accept.bodyBox', detailKey: 'agent.accept.bodyBoxWhy' },
  { value: 'curtain_side', labelKey: 'agent.accept.bodyCurtain', detailKey: 'agent.accept.bodyCurtainWhy' },
  { value: 'refrigerated', labelKey: 'agent.accept.bodyReefer', detailKey: 'agent.accept.bodyReeferWhy' },
  { value: 'tipper', labelKey: 'agent.accept.bodyTipper', detailKey: 'agent.accept.bodyTipperWhy' },
  { value: 'lowboy', labelKey: 'agent.accept.bodyLowboy', detailKey: 'agent.accept.bodyLowboyWhy' },
  { value: 'skeletal', labelKey: 'agent.accept.bodyContainer', detailKey: 'agent.accept.bodyContainerWhy' },
] as const;

/** The picker's values as literals — so a body this form offers can never drift from one the API accepts. */
export type BodyHint = (typeof BODY_HINTS)[number]['value'];

/** A real body — every BODY_HINTS value except the "I don't know" that heads the list. */
export type ExcludedBody = Exclude<BodyHint, ''>;

/** The same short list as the hint picker, minus "I don't know" — you cannot rule out not knowing. */
export const EXCLUDABLE_BODIES = BODY_HINTS.filter((b): b is (typeof BODY_HINTS)[number] & { value: ExcludedBody } => b.value !== '');

/** "No opinion" is an ABSENT hint, not an empty one: sending '' would record a body nobody named. */
export function bodyHintValue(hint: BodyHint): ExcludedBody | undefined {
  return hint === '' ? undefined : hint;
}

/**
 * CL1 — the eleven trade terms, plus the empty choice that means the customer agreed none.
 *
 * The union rather than a string, for the same reason packaging is a union: the server takes exactly these
 * eleven and a typo would be refused at the counter with nothing useful to say about it.
 */
export type Incoterm = 'EXW' | 'FCA' | 'CPT' | 'CIP' | 'DAP' | 'DPU' | 'DDP' | 'FAS' | 'FOB' | 'CFR' | 'CIF';
export type IncotermChoice = Incoterm | '';

export const INCOTERM_CHOICES: readonly Incoterm[] = ['EXW', 'FCA', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP', 'FAS', 'FOB', 'CFR', 'CIF'];

/** No term agreed is an ABSENT field, not an empty string — absent is what leaves standing where it was. */
export function incotermValue(choice: IncotermChoice): Incoterm | undefined {
  return choice === '' ? undefined : choice;
}

/** Likewise: ruling nothing out is an ABSENT list, not an empty one. An empty array would post a shipper
 *  preference that the shipper never expressed. */
export function excludedBodiesValue(bodies: ExcludedBody[]): ExcludedBody[] | undefined {
  return bodies.length ? bodies : undefined;
}

/**
 * Add or remove one body from the customer's exclusions — and keep the two body questions from contradicting.
 *
 * A load cannot both be the kind that needs a flatbed and be one the customer refuses to put on a flatbed.
 * When the two collide the NEWEST answer wins in either direction, because the person is standing there
 * revising what they said; a form that silently discarded their latest word would be arguing with them.
 *
 * Order follows EXCLUDABLE_BODIES, not the order they were tapped, so the same three refusals always read and
 * post the same way.
 */
export function toggleExcludedBody(form: AcceptForm, body: ExcludedBody): Pick<AcceptForm, 'excludedBodies' | 'bodyHint'> {
  const on = form.excludedBodies.includes(body);
  const next = EXCLUDABLE_BODIES.map((b) => b.value).filter((v) => (v === body ? !on : form.excludedBodies.includes(v)));
  return { excludedBodies: next, bodyHint: !on && form.bodyHint === body ? '' : form.bodyHint };
}

/** Naming the body it needs withdraws any refusal of that same body — the other half of the rule above. */
export function chooseBodyHint(form: AcceptForm, hint: BodyHint): Pick<AcceptForm, 'excludedBodies' | 'bodyHint'> {
  return { bodyHint: hint, excludedBodies: form.excludedBodies.filter((b) => b !== hint) };
}

export const EMPTY_ACCEPT: AcceptForm = {
  parcelId: '',
  dims: { l: '', w: '', h: '', kg: '' },
  fragile: false,
  natureCode: 'GEN',
  goodsWord: null,
  fiscalAsk: null,
  fiscal: {},
  noGoodsWithOwnRules: false,
  nothingForbidden: false,
  destMode: 'map',
  destPudoDid: '',
  destZone: '',
  destShopName: '',
  addressText: '',
  senderMobile: '',
  receiverMobile: '',
  photoRef: '',
  carrierEntityId: '',
  carrierPaid: '',
  carrierReference: '',
  abroad: EMPTY_ABROAD,
  budgetCap: '',
  freightWhen: 'now',
  freightDate: '',
  allowEarlyClaim: true,
  customerMobile: '',
  negotiate: false,
  indivisible: false,
  bodyHint: '',
  work: EMPTY_WORK,
  packaging: '', // asked, never assumed — a fresh booking has no answer yet
  packageLines: null,
  excludedBodies: [],
  instructions: '',
  contactName: '',
  contactPhone: '',
  deliveryWindow: '',
  consigneeName: '',
  receiverEmail: '',
  dgUn: '',
  dgName: '',
  dgClass: '',
  dgGroup: '',
  incoterm: '',
  namedPlace: '',
};

/** The smallest measurement we accept, in cm — 1 mm, so a thin item (a letter ~0.5 cm) is shippable.
 *  Mirrors the backend @Min. */
export const MIN_DIM_CM = 0.1;

/** Accept a European decimal comma ("0,5") as well as a dot before parsing. */
function num(s: string): number {
  return Number(String(s).trim().replace(',', '.'));
}

/** Parse the measured dims, or null while anything is missing/invalid (explicit range checks — never a
 *  `Number(x) || fallback` that lets a truthy negative slip through). */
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

/** The plain-words presentation of a DERIVED tier. */
export function sizeMeta(size: ParcelSize, t: Translate): { label: string; hint: string } {
  const k = SIZE_KEYS[size];
  return k ? { label: t(k.labelKey), hint: t(k.hintKey) } : { label: size, hint: '' };
}

/**
 * Destination PUDOs the counter can pick: open ones first; with a reference point (a geocoded address),
 * NEAREST first; otherwise A→Z. Mirrors the Send app's picker so a shop and a sender rank shops the same.
 */
export function selectablePoints(points: NetworkPoint[] | null, excludeDid?: string, near?: GeoPoint | null, country?: string, abroadTo: string[] = []): NetworkPoint[] {
  return (points ?? [])
    .filter((p) => p.did !== excludeDid) // never offer the accepting shop as its own destination (origin ≠ dest)
    // A walk-up crosses a border only where a route is on to that country (2026-11-18, step 2b), declared at the counter;
    // elsewhere the server refuses it. Found in the browser: a Nairobi counter was offered shops in Dar es Salaam.
    // Unknown on either side is kept rather than hidden; the server still says no where it must.
    .filter((p) => !country || !p.country || p.country === country || abroadTo.includes(p.country))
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

/** The "400 m away" suffix for a destination row, when both ends are known. */
export function pointDistance(p: NetworkPoint, near: GeoPoint | null | undefined): string | null {
  if (!near || !p.location) return null;
  return distanceLabel(haversineKm(near, p.location));
}

/**
 * What still blocks the accept. Ordered by the physical flow at the counter, so the first
 * missing thing is the next thing to do — the CTA subtitle reads it out.
 */
export function acceptMissing(f: AcceptForm, t: Translate, abroad = false): string | null {
  if (!f.parcelId.trim()) return t('agent.logic.acceptScanFirst');
  if (!parseDims(f.dims)) return t('agent.logic.acceptMeasure');
  if (!f.destPudoDid) return t('agent.logic.acceptPickDest');
  if (!f.photoRef) return t('agent.logic.acceptPhoto');
  // 2026-12-13 — asked of the sender after the photo: nothing in it is on the list of goods we never carry.
  if (!f.nothingForbidden) return t('agent.logic.acceptForbidden');
  // 2026-11-18 — a parcel abroad: its declaration, after the parcel's own photo (step 2b).
  return abroad ? abroadMissing(f.abroad, t) : null;
}

/**
 * 2026-11-23 — A TAKE-IN TO ANOTHER COUNTRY (step 3b): what it still needs before it is taken in — an air route's declaration, or,
 * on a road route to another EU country, the sender's word on what it holds — and what it sends besides the parcel.
 */
export function abroadBlock(route: AbroadRoute | null, f: AcceptForm, t: Translate): string | null {
  if (!route) return null;
  return route.by === 'road' ? (f.noGoodsWithOwnRules ? null : t('agent.accept.roadWord')) : abroadMissing(f.abroad, t);
}

export function abroadExtras(route: AbroadRoute | null, f: AcceptForm): { abroad?: ReturnType<typeof abroadBody>; noGoodsWithOwnRules?: boolean } {
  if (!route) return {};
  return route.by === 'road' ? { noGoodsWithOwnRules: f.noGoodsWithOwnRules } : { abroad: abroadBody(f.abroad) };
}

/* ----------------------------------------------------------- book freight (F2) -- */

/** Parse the cash budget cap (accepts a decimal comma), or null while it's missing / not a positive amount. */
export function parseBudget(s: string): number | null {
  const v = num(s);
  return Number.isFinite(v) && v > 0 ? roundMoney(v) : null;
}

/**
 * Convert the planned-pickup datetime-local value → a canonical ISO instant WITH a timezone offset (what the
 * API's @Matches guard requires), or undefined for an immediate booking / an empty or unparseable date. A
 * datetime-local string carries no offset, so it is read as LOCAL time and normalised to a UTC instant here.
 */
export function plannedPickupIso(f: Pick<AcceptForm, 'freightWhen' | 'freightDate'>): string | undefined {
  if (f.freightWhen !== 'planned' || !f.freightDate) return undefined;
  const t = Date.parse(f.freightDate);
  return Number.isNaN(t) ? undefined : new Date(t).toISOString();
}

/**
 * What still blocks a counter FREIGHT booking (the dedicated/P4+ branch), ordered by the counter flow so the
 * first missing thing is the next thing to do. No sticker and no proof photo — freight isn't scanned onto a
 * shelf; the tracking code IS the artefact. `now` is injected so this stays pure and testable.
 */
/** The natures that are dangerous goods, and the goods as the clerk took them down: one copy for every app (2026-11-03). */
export { DANGEROUS_NATURES, isDangerousNature, dangerousGoodsValue } from '../../shared/dangerousGoods';

/** The kind of package a way of packing most often is: what the first line starts as, for the clerk to put right. */
const KIND_OF: Partial<Record<PackagingChoice, PackageKind>> = { palletised: 'pallet', bagged: 'bag', drummed: 'drum', baled: 'bale', ibc: 'ibc' };

/** 2026-12-24 — the first line of a load of several packages: the one that was measured, its size in whole centimetres and its weight. */
export function measuredLine(f: Pick<AcceptForm, 'dims' | 'packaging'>): PackageLineForm {
  const dims = parseDims(f.dims);
  const line = emptyLine(KIND_OF[f.packaging] ?? 'piece');
  if (!dims) return line;
  const cm = (v: number) => String(Math.max(1, Math.round(v)));
  return { ...line, weightKg: String(dims.kg), lengthCm: cm(dims.l), widthCm: cm(dims.w), heightCm: cm(dims.h) };
}

/** The packages as they are booked: none for one package, and none for a loose load, which has no packages to count. */
export const packagesBooked = (f: Pick<AcceptForm, 'packageLines' | 'packaging'>): PackageLineForm[] | null => (f.packaging === 'loose' ? null : f.packageLines);

/** What its packages still need, in words. */
function packagesMissing(f: AcceptForm, t: Translate): string | null {
  const lines = packagesBooked(f);
  const gap = lines ? linesGap(lines) : null;
  return gap ? t(gap) : null;
}

export function bookFreightMissing(f: AcceptForm, now: number, t: Translate): string | null {
  if (!parseDims(f.dims)) return t('agent.logic.freightMeasure');
  if (!f.destPudoDid) return t('agent.logic.acceptPickDest');
  if (parseBudget(f.budgetCap) == null) return t('agent.logic.freightBudget');
  // FB5 — the one freight fact this form REFUSES to guess. Left unanswered the server falls back to the
  // deployment default and stamps a body from it, so an unasked question becomes a recorded claim about a
  // load nobody looked at. The clerk is looking at it.
  if (!packagingValue(f.packaging)) return t('agent.logic.freightPackaging');
  const packages = packagesMissing(f, t);
  if (packages) return packages;
  // Dangerous goods come with their UN number, name and class — the server refuses them without (2026-10-29).
  if (isDangerousNature(f.natureCode) && !dangerousGoodsValue(f)) return t('agent.logic.freightDangerous');
  // 2026-11-13 — who helps at each end, once the clerk said what it takes to move it (unusual loads).
  const work = workBlocker(f.work);
  if (work) return t(work);
  if (f.freightWhen === 'planned') {
    const at = Date.parse(f.freightDate);
    if (!f.freightDate || Number.isNaN(at)) return t('agent.logic.freightPlannedDate');
    if (at <= now) return t('agent.logic.freightFutureDate');
  }
  return null;
}

/**
 * 2026-11-03 — BOOKING IT AS FREIGHT, ONE PART PER SCREEN (the owner, of the Business app's long form: "chunk it up
 * similar to the sign up process"; the counter's freight card was as long). The steps after the take-in's own measuring
 * and destination, in the card's own order: the cash budget and when; the load — how it is packed, dangerous goods
 * beside it, the truck; who to call; what the driver is told; then the check.
 */
export type FreightStep = 'price' | 'load' | 'people' | 'day' | 'check';
export const FREIGHT_STEPS: readonly FreightStep[] = ['price', 'load', 'people', 'day', 'check'];

/**
 * What stops a step: bookFreightMissing's own rules and words, each on the step that asks for it — `goods` being the
 * take-in's part before the steps (measured, and a shop to go to), and `check` all of them, in bookFreightMissing's
 * order. A step never stops on another step's answer.
 */
export function freightStepMissing(step: FreightStep | 'goods', f: AcceptForm, now: number, t: Translate): string | null {
  if (step === 'check') return bookFreightMissing(f, now, t);
  if (step === 'goods') {
    if (!parseDims(f.dims)) return t('agent.logic.freightMeasure');
    if (!f.destPudoDid) return t('agent.logic.acceptPickDest');
    return null;
  }
  if (step === 'price') {
    if (parseBudget(f.budgetCap) == null) return t('agent.logic.freightBudget');
    if (f.freightWhen === 'planned') {
      const at = Date.parse(f.freightDate);
      if (!f.freightDate || Number.isNaN(at)) return t('agent.logic.freightPlannedDate');
      if (at <= now) return t('agent.logic.freightFutureDate');
    }
    return null;
  }
  if (step === 'load') {
    if (!packagingValue(f.packaging)) return t('agent.logic.freightPackaging');
    const packages = packagesMissing(f, t);
    if (packages) return packages;
    if (isDangerousNature(f.natureCode) && !dangerousGoodsValue(f)) return t('agent.logic.freightDangerous');
    const work = workBlocker(f.work);
    if (work) return t(work);
  }
  return null;
}

/* ---------------------------------------------------------------- release -- */

export type ReleaseStage = 'arrive' | 'otp' | 'rate' | 'blocked';

/**
 * Which release step a found parcel is on. The legacy page buried this in render branches;
 * making it a value keeps the screen a dumb switch and makes the state machine testable.
 */
export function releaseStage(status: ParcelStatus): ReleaseStage {
  if (status === 'On_Bus') return 'arrive';
  // Unclaimed releases exactly like ready. If this ever returns 'blocked' the counter has become a way
  // of refusing somebody their own parcel for being late, which is the opposite of what the status is for.
  if (status === 'Ready_For_Pickup' || status === 'Unclaimed') return 'otp';
  if (status === 'Delivered') return 'rate';
  return 'blocked';
}

/**
 * Which hand-over a customer's code is asking for.
 *
 * WHY THIS EXISTS. The counter used to have two screens for one situation — "Collect an order" and
 * "Hand to a customer" — and a shopkeeper had to decide which kind of customer they were facing before
 * they could serve them. A person walking in holding a code looks identical either way, so the first
 * question the app asked was one only the SHOPKEEPER could answer, about a parcel they had not found yet.
 * Now the code is the first question, because it is the one thing the customer definitely has.
 *
 * The two release secrets are shaped differently, and the difference is not cosmetic:
 *
 *  - an ORDER code is COL- plus 8 hex, unique across the whole network, so it RESOLVES a parcel by itself
 *  - a PEER-SEND code is FOUR DIGITS. There are nine thousand of them and a shop may hold nine parcels,
 *    so it cannot identify anything. It is a second factor, checked against a parcel already in hand —
 *    which is exactly why that path still has to ask for the label or sticker afterwards.
 *
 * Anything else is 'unknown', deliberately: a typo'd order code that fell through to a lookup would come
 * back "no parcel for that code", which reads like the parcel is missing rather than the code is wrong.
 */
export type HandoverRoute = 'order' | 'peer' | 'unknown';

export function handoverRoute(code: string): HandoverRoute {
  const c = (code ?? '').trim().toUpperCase();
  if (c.startsWith('COL-')) return 'order';
  if (/^\d{4}$/.test(c)) return 'peer';
  return 'unknown';
}

export function releaseBlockedDetail(status: ParcelStatus, t: Translate): string {
  // The status in the reader's words (2026-12-08): it was the raw code, "at mdp", in every language.
  return t('agent.logic.releaseBlocked', { status: parcelStatusWord(status, t).toLowerCase() });
}

/** The pickup code: exactly four digits, as the backend issues them. */
export function otpValid(otp: string): boolean {
  return /^\d{4}$/.test(otp.trim());
}

/* ------------------------------------------------------------------ rates -- */

export interface PriceBand {
  pct: number;
  headline: string;
  detail: string;
  showMatch: boolean;
  matchPrice: number;
  matchLabel: string;
}

/** Prices per parcel carry two decimals end-to-end (display AND the PATCH body). */
export function roundMoney(v: number): number {
  return Math.round(v * 100) / 100;
}

/**
 * The shop's handling fee against nearby shops. Same shape and dead zone as the driver's
 * per-km band, but 2-decimal money and "shops" wording. Null without a usable benchmark —
 * a median of one shop would talk an agent into repricing against themselves — and null without
 * the money the benchmark is in: a comparison that cannot say its money is not shown at all.
 */
export function priceBand(pricePerParcel: number | null | undefined, benchmark: Benchmark | null | undefined, t: Translate, currency?: string): PriceBand | null {
  if (!benchmark || !benchmark.count || !currency) return null;

  const mine = Number(pricePerParcel ?? 0);
  const pct = benchmark.median > 0 ? Math.round(((mine - benchmark.median) / benchmark.median) * 100) : 0;

  const headline =
    pct > 1
      ? t('agent.logic.priceMore', { pct })
      : pct < -1
        ? t('agent.logic.priceLess', { pct: -pct })
        : t('agent.logic.priceSame');

  const detail = t('agent.logic.priceDetail', {
    mine: money(mine, currency),
    median: money(benchmark.median, currency),
    min: money(benchmark.min, currency),
    max: money(benchmark.max, currency),
    count: benchmark.count,
  });

  return {
    pct,
    headline,
    detail,
    showMatch: Math.abs(pct) > 1,
    matchPrice: roundMoney(benchmark.median),
    matchLabel: t('agent.logic.priceMatch', { price: money(benchmark.median, currency) }),
  };
}

/* --------------------------------------------------------------- speaking -- */

export function homeSummary(agent: AgentView | null, gate: GateView | null, t: Translate): string {
  if (!agent) return t('agent.logic.homeConnecting');
  const canScan = Boolean(gate?.ok || gate?.paidOk);
  // 2026-11-04 — where no money is held for the shop, no wallet figure in the bar either.
  const bits = [agent.balance === null ? t('agent.home.noFloat') + '.' : t('agent.logic.homeWallet', { balance: money(agent.balance, agent.currency) })];
  bits.push(canScan ? t('agent.logic.homeCanAccept') : gate?.code === 'COUNTRY_NOT_OPEN' ? t('agent.logic.gateNotOpenTitle') : t('agent.logic.homeTopUp'));
  if (agent.openState === 'closed') bits.push(t('agent.logic.homeClosed'));
  return bits.join(' ');
}

/* ----------------------------------------------------------- the bus's list -- */

/** One parcel on the bus's list, as the server sends it (backend pudo.types.ts HandoverManifest). */
export interface BusListParcel {
  parcelId: string;
  size: string;
  destZone: string;
  binSlot?: string;
  fragile?: boolean;
  leftBehindBefore?: string;
}

export interface BusList {
  destZone: string;
  driverDid?: string;
  parcels: BusListParcel[];
}

/** What a scan at the handover means: on the bus's list, scanned already, waiting here for another bus, or not here at all. */
export type BusScan = { kind: 'added' } | { kind: 'again' } | { kind: 'otherBus'; zone: string } | { kind: 'notHere' };

/**
 * A parcel scanned at the bus (the user, 2026-10-18: "scan at the bus handover"): onto it only when it is on this bus's
 * list. One waiting here for somewhere else is refused at the moment it is in the shopkeeper's hand — the misload the
 * handover exists to stop — and one the shop does not hold is said as that.
 */
export function busScan(list: BusList, scanned: string[], waitingHere: Array<{ parcelId: string; destZone: string }>, id: string): BusScan {
  if (list.parcels.some((p) => p.parcelId === id)) return scanned.includes(id) ? { kind: 'again' } : { kind: 'added' };
  const here = waitingHere.find((p) => p.parcelId === id);
  return here ? { kind: 'otherBus', zone: here.destZone } : { kind: 'notHere' };
}

export function handoverSummary(count: number, selected: number, missed: number, t: Translate): string {
  if (count === 0) return t('agent.logic.handoverNone');
  const base = t('agent.logic.handoverBase', { count, selected });
  // (count is the bus's list once the driver's pass has been shown: what this bus takes from here.)
  // S25: after the gate refuses a short load, speak the number still owed to this bus.
  if (missed > 0) return `${base} ${t('agent.logic.handoverMissed', { missed })}`;
  return `${base} ${t('agent.logic.handoverScan')}`;
}

/* -------------------------------------------------------------------- void -- */

/**
 * Reverse-logistics window — must match backend VOID_WINDOW_MS (pudo.config.ts). The client
 * computes the countdown so the list drops a parcel the moment its window closes; the server
 * is still the authority and rejects a late void with WINDOW_EXPIRED.
 */
export const VOID_WINDOW_MS = 5 * 60 * 1000;

/** Milliseconds left to undo this drop-off, clamped to zero (never negative). */
export function voidRemainingMs(acceptedAt: string | undefined, now: number): number {
  if (!acceptedAt) return 0;
  const t = Date.parse(acceptedAt);
  if (Number.isNaN(t)) return 0;
  return Math.max(0, VOID_WINDOW_MS - (now - t));
}

/** Only an At_PUDO parcel still inside its window can be voided — mirrors the server's guard. */
export function isVoidable(p: Pick<ParcelView, 'status' | 'acceptedAt'>, now: number): boolean {
  return p.status === 'At_PUDO' && voidRemainingMs(p.acceptedAt, now) > 0;
}

/** The recent drop-offs a shop may still undo, soonest-to-expire first. */
export function voidableParcels(parcels: ParcelView[] | null, now: number): ParcelView[] {
  return (parcels ?? [])
    .filter((p) => isVoidable(p, now))
    .sort((a, b) => voidRemainingMs(a.acceptedAt, now) - voidRemainingMs(b.acceptedAt, now));
}

/** "3 min left to undo" / "45 sec left to undo" — never a bare number. */
export function voidCountdownLabel(ms: number, t: Translate): string {
  if (ms <= 0) return t('agent.logic.voidWindowClosed');
  const seconds = Math.ceil(ms / 1000);
  if (seconds < 60) return t('agent.logic.voidSecLeft', { seconds });
  return t('agent.logic.voidMinLeft', { minutes: Math.ceil(seconds / 60) });
}

/* --------------------------------------------------------------- registers (R4) -- */

/** 2026-12-17 — why a parcel's bag stayed aboard when the driver's shift ended (E13), in words. */
const LEFT_ABOARD_WHY: Record<string, MessageKey> = {
  several_days: 'agent.leftAboard.why.several_days',
  breakdown: 'agent.leftAboard.why.breakdown',
  closed: 'agent.leftAboard.why.closed',
  other: 'agent.leftAboard.why.other',
  staff: 'agent.leftAboard.why.staff',
  system: 'agent.leftAboard.why.system',
};

/** 2026-12-17 — a parcel kept aboard its vehicle at a shift's end, said on its row in the shop's register (E13). An unknown why reads as another reason. */
export function leftAboardWords(left: { why: string }, t: Translate): string {
  const key = Object.prototype.hasOwnProperty.call(LEFT_ABOARD_WHY, left.why) ? LEFT_ABOARD_WHY[left.why] : LEFT_ABOARD_WHY.other;
  return t('agent.leftAboard.line', { reason: t(key) });
}

/** 2026-12-16 — what was done with a closed box at its end, in words. */
const DEALT_AFTER: Record<string, MessageKey> = {
  kept: 'agent.status.after.kept',
  charity: 'agent.status.after.charity',
  destroyed: 'agent.status.after.destroyed',
  sold: 'agent.status.after.sold',
};

/**
 * The word the SHOP reads for a parcel's status in its history register. 2026-12-16 — `dealtWith`: a closed box dealt with under its
 * country's rule says so, with what was done, never "Cancelled" (its status stays Voided on the server).
 */
export function parcelStatusWord(status: ParcelStatus, t: Translate, dealtWith?: string): string {
  const after = status === 'Voided' && dealtWith ? DEALT_AFTER[dealtWith] : undefined;
  if (after) return t('agent.status.dealtWith', { after: t(after) });
  switch (status) {
    case 'Created':
      return t('agent.status.created');
    case 'At_PUDO':
      return t('agent.status.atPudo');
    case 'On_Bus':
      return t('agent.status.onBus');
    case 'At_MDP':
      return t('agent.status.atMdp');
    case 'Ready_For_Pickup':
      return t('agent.status.ready');
    case 'Unclaimed':
      return t('agent.status.unclaimed');
    case 'Delivered':
      return t('agent.status.delivered');
    case 'Disputed':
      return t('agent.status.disputed');
    case 'Voided':
      return t('agent.status.voided');
    case 'Returned':
      return t('agent.status.returned');
    case 'Lost':
      return t('agent.status.lost');
  }
}

/** The shop's role in a parcel's journey — it took the parcel IN, or handed it OUT. */
export function parcelRoleWord(role: 'origin' | 'dest', t: Translate): string {
  return role === 'origin' ? t('agent.logic.roleOrigin') : t('agent.logic.roleDest');
}

/** The shop's word for an earnings-ledger entry type. */
export function agentLedgerTypeWord(type: string, t: Translate): string {
  switch (type) {
    case 'TOP_UP':
      return t('agent.logic.ledgerTopUp');
    case 'TOP_UP_FEE':
      return t('agent.logic.ledgerTopUpFee');
    case 'FEE':
      return t('agent.logic.ledgerFee');
    case 'LABOR_PAYOUT':
      return t('agent.logic.ledgerPayout');
    case 'REFUND':
      return t('agent.logic.ledgerRefund');
    // 2026-12-27 — paid by phone or QR code at the counter: on the balance for the parcel's price (plus), or given back (minus).
    case 'COUNTER_PAID':
      return t('agent.logic.ledgerCounterPaid');
    // 2026-12-15 (E2) — money the shop took out of its balance (minus), or a take-out that came back (plus).
    case 'TAKE_OUT':
      return t('agent.logic.ledgerTakeOut');
    default:
      // Historical 'OVERDRAFT' rows land here and render as their raw type — the concept was removed
      // with the trade-credit line, so nothing new can carry it.
      return type;
  }
}

/**
 * THE LIVE LINE in the top bar — what is on this counter right now.
 *
 * It replaced the shop's own name, which was fixed for the whole session and so spent the bar's one
 * moving slot on the one thing that never moved. The name is still a hover away (TopBar's
 * `subtitleHint`), where a name belongs: you look it up, you do not watch it.
 *
 * Reads the shop's ALREADY-LOADED parcels — no extra fetch for a header — and reports the two piles
 * a shopkeeper actually has to clear: what is waiting to go on a bus, and what a customer is coming
 * to collect. Closed comes first and alone, because a closed shop taking parcels is the problem.
 */
/**
 * 2026-12-17 — ITS SWITCH AND ITS HOURS DISAGREE (the coordinator): customers see a shop open only when both say open, so the shop
 * is told in one line beside its switch — a live fact on its own screen, never a notice. Nothing where they agree or its hours
 * cannot say (no clock for it, no hours kept).
 */
export function openHoursLine(agent: { openState?: string; hoursSayOpen?: boolean } | null | undefined, t: Translate): string | undefined {
  if (!agent || agent.hoursSayOpen === undefined) return undefined;
  const open = agent.openState !== 'closed';
  if (open && !agent.hoursSayOpen) return t('agent.home.openOutsideHours');
  if (!open && agent.hoursSayOpen) return t('agent.home.closedInHours');
  return undefined;
}

export function agentWorkLine(
  agent: { openState?: string } | null,
  parcels: Array<{ status: string; overdue?: boolean }>,
  t: Translate,
): string | undefined {
  if (!agent) return undefined;
  if (agent.openState === 'closed') return t('agent.bar.closed');
  const handOver = parcels.filter((p) => p.status === 'At_PUDO').length;
  const waiting = parcels.filter((p) => p.status === 'Ready_For_Pickup' || p.status === 'Unclaimed');
  const collect = waiting.length;
  // The pile that is not moving. A shelf slot is what decides whether this shop can take anything new, so
  // an overdue parcel is not somebody else's problem being reported for information — it is this counter's
  // capacity, sitting there. Called out separately rather than folded into the count, because "3 to
  // collect" and "3 to collect, 2 of them overdue" ask the shopkeeper to do different things.
  const overdue = waiting.filter((p) => p.overdue).length;
  const bits = [
    handOver > 0 ? t('agent.bar.handOver', { count: handOver }) : null,
    collect > 0 ? t('agent.bar.collect', { count: collect }) : null,
    overdue > 0 ? t('agent.bar.overdue', { count: overdue }) : null,
  ].filter(Boolean);
  // An empty counter says so rather than showing an empty bar: "nothing waiting" is a real and
  // welcome answer, and a blank line would read as "not loaded yet".
  return bits.length ? bits.join(' · ') : t('agent.bar.clear');
}

/**
 * 2026-11-13 — WHAT A WEIGHED TAKE-IN SENDS (site tools, T2): nothing where the counter's scale does not count, the parcel is not a
 * person's send, or no weight was typed — the booking's price stands; the weight where the preview shows the cash at it; and
 * null — wait — while the preview has not caught up with the weight typed, so the cash taken is never other than the cash shown.
 */
export function weighedFor(pm: { kind: string; weighs?: boolean; weighedKg?: number }, typed: string): number | undefined | null {
  if (pm.kind !== 'peer_send' || !pm.weighs) return undefined;
  const kg = Math.round(Number(String(typed ?? '').replace(',', '.')) * 100) / 100;
  if (!(kg > 0)) return pm.weighedKg == null ? undefined : null;
  return pm.weighedKg === kg ? kg : null;
}

/**
 * 2026-12-01 — WHAT THE SHOP IS TOLD THE MOMENT ITS CLAIM IS SENT. Where the company that billed the load stated no cover, the
 * claim closes itself at once as the damage claim report and nobody decides it; only where cover is stated does a member of
 * staff. The toast said "An operator decides it" either way — the opposite of the line the screen then showed.
 */
export function claimSentWords(claim: { decision?: string } | undefined): 'agent.freight.claimToastReport' | 'agent.freight.claimToastDetail' {
  return claim?.decision === 'report_only' ? 'agent.freight.claimToastReport' : 'agent.freight.claimToastDetail';
}

/**
 * 2026-12-13 — BOOKED TO BE HANDED IN HERE, AND NO SIGNAL TO READ THE BOOKING (the counter reviewed by common practice: a parcel
 * that cannot be checked is set aside until it can). The booking could not be read for want of signal, and the code is one of
 * those booked to be handed in at this shop (its list, kept on the phone): it is never taken in as a walk-up — that take-in would
 * be refused once the signal is back, as a parcel that exists already, and a booking's cash due is not known without its booking.
 */
export function bookedWithNoSignal(
  preview: { state: 'idle' | 'loading' | 'ready' | 'error'; error: { status: number } | null },
  expected: ReadonlyArray<{ parcelId: string }> | undefined,
  parcelId: string,
): boolean {
  if (preview.state !== 'error' || preview.error?.status !== 0) return false;
  const id = parcelId.trim().toUpperCase();
  return Boolean(id) && Boolean(expected?.some((e) => e.parcelId.trim().toUpperCase() === id));
}

/**
 * 2026-12-13 — the walk-up form shows for a fresh sticker (idle) or when the look-up blipped (error), so a plain walk-up is never
 * blocked by a network hiccup; but never for a parcel set aside as booked with no signal (bookedWithNoSignal), which waits for it.
 */
export function walkUpOffered(preMintState: 'idle' | 'loading' | 'ready' | 'error', setAside: boolean): boolean {
  return (preMintState === 'idle' || preMintState === 'error') && !setAside;
}

/**
 * 2026-12-13 — the link a sender's receipt opens: the Send app's public tracking for that code, on this site. A phone camera
 * reads it with no app; nothing in it but the tracking code, which is on the label too.
 */
export function receiptUrl(trackingKey: string, origin: string = typeof location !== 'undefined' ? location.origin : ''): string {
  return `${origin}/send/?track=${encodeURIComponent(trackingKey.trim())}`;
}

/**
 * 2026-12-13 — a store's order weighed at a counter whose scale counts: the weight sent with the take-in, where a difference from
 * what the store said is kept and the store told. Its price does not change (the owner, 2026-11-13), so nothing waits on a price.
 */
export function storeWeighed(pm: { kind: string; weighs?: boolean }, typed: string): number | undefined {
  if (pm.kind !== 'vendor_order' || !pm.weighs) return undefined;
  const kg = Math.round(Number(String(typed ?? '').replace(',', '.')) * 100) / 100;
  return kg > 0 && kg <= 1000 ? kg : undefined;
}
