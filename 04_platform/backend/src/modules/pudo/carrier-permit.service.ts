import { Injectable, Optional } from '@nestjs/common';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { CompanyReadinessService, type ReadinessItem } from '../../foundation/entity/company-readiness.service';
import { EntityService } from '../../foundation/entity/entity.service';
import { canTransact, type Entity } from '../../foundation/entity/entity.types';
import { PresenceService } from '../../foundation/presence/presence.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { CARRIER_NEAR_KM, CARRIER_SIZES, PAY_WAY_PAUSE_MS, type CarrierPayWay, type CarrierPayWayView, type CarrierPermit, type CarrierPermitView, type CarrierPrices, type CarrierPricesView, type CarrierSize, type PermitPause, type PermitTerms, type PermitTermsView } from './carrier.types';
import { carrierSalesOf } from './country-checklist';
import { NotificationService } from './notification.service';
import { PartnerMemberService } from './partner-member.service';
import { at as momentSaid, countryName, noticeOf, said } from './notice-words/say';
import { zonesOfCountry } from './fleet-clock';
import { PartnerLedgerService } from './partner-ledger.service';
import { refused } from './notice-words/refuse';
import { readPayCode } from './pay-code';

const SEEBUYGET_STAFF = 'SeeBuyGet staff';
/** A moment by the clock of the country it is about. */
function momentThere(iso: string, country: string): ReturnType<typeof momentSaid> {
  const zone = zonesOfCountry(country)[0];
  const en = new Date(iso).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: zone ?? 'UTC' });
  return zone ? momentSaid(en, iso, zone) : momentSaid(`${en} UTC`, iso);
}
const round2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * 2026-12-26 — WHICH LOCAL COMPANIES MAY SELL A PARCEL'S TRIP WHERE WE ONLY MATCH (carrier.types.ts; the owner: "the partner app should
 * handle this while the permission runs via staff console").
 *
 * The permission is staff's: one of them puts it forward with the terms, a different one confirms, and one alone takes it back at once.
 * It is given only to a company whose record is complete and whose papers were checked, that said yes itself in the Partner app, has
 * somebody working in that app, and has set its prices. Everything the company decides — its prices, what each step pays, where its
 * senders pay — it sets itself, there.
 *
 * WHAT STOPS IT BY ITSELF: hands left unpaid, or "paid" said twice for money that never came (told by the service that counts the weeks),
 * a licence or policy that lapsed, its country no longer only matched or with this turned off, no prices. And one member of staff can put
 * it on hold (partner-hold.service.ts). A stop is for NEW parcels: what is on its way goes on and is paid.
 */
@Injectable()
export class CarrierPermitService {
  private readonly permits = new PersistentMap<string, CarrierPermit>('carrier-permits');
  private readonly priceLists = new PersistentMap<string, CarrierPrices>('carrier-prices');
  private readonly payWays = new PersistentMap<string, CarrierPayWay>('carrier-pay-ways');
  /** Whether its hands are left unpaid too long, or say its payments never came: said by CarrierSettleService, which counts. */
  private money: (entityId: string, now: number) => Array<'denied' | 'unpaid'> = () => [];

  constructor(
    private readonly entities: EntityService,
    private readonly presence: PresenceService,
    @Optional() private readonly readiness?: CompanyReadinessService,
    @Optional() private readonly members?: PartnerMemberService,
    @Optional() private readonly notices?: NotificationService,
    @Optional() ledger?: PartnerLedgerService,
  ) {
    // Who owes a step where no partner stands in for us is asked of these permissions (partner-ledger.service.ts).
    ledger?.readPermits(this);
  }

  registerMoneyStops(fn: (entityId: string, now: number) => Array<'denied' | 'unpaid'>): void {
    this.money = fn;
  }

  /* ---------------------------------------------------------------------------- read -- */

  /** Whether a carrier may sell in this country at all: we only match there, and its staff did not turn it off. */
  possibleIn(country: string | undefined): boolean {
    return Boolean(country) && this.presence.resolve(country).level === 'matched' && carrierSalesOf(country).on;
  }

  /** The permission as it stands — given, and what stops it now. */
  standing(entityId: string, now: number = Date.now()): { given: boolean; pauses: PermitPause[] } {
    const p = this.permits.get(entityId);
    if (p?.state !== 'given') return { given: false, pauses: [] };
    const pauses: PermitPause[] = this.entities.find(entityId)?.hold ? ['hold'] : [];
    pauses.push(...this.money(entityId, now));
    if (this.entities.lapsesFor(p.country, now).some((l) => l.entityId === entityId)) pauses.push('paper');
    if (!this.possibleIn(p.country)) pauses.push('country');
    if (!this.priceLists.has(entityId)) pauses.push('prices');
    return { given: true, pauses };
  }

  /**
   * The carriers a shop in this country may take a new parcel in for, by name. `at`: a parcel the shop took in with no signal is asked by
   * the moment it was taken — a permission taken back since does not turn away goods already in the shop's hands.
   */
  sellingIn(country: string | undefined, at?: string, now: number = Date.now()): Entity[] {
    const code = country?.trim().toUpperCase();
    if (!code) return [];
    const out: Entity[] = [];
    for (const p of this.permits.values()) {
      if (p.country !== code) continue;
      const s = this.standing(p.entityId, now);
      const now_ = s.given && !s.pauses.length;
      const then = Boolean(at) && this.gaveAt(p, at as string) && this.priceLists.has(p.entityId);
      if (!now_ && !then) continue;
      const e = this.entities.find(p.entityId);
      if (e) out.push(e);
    }
    return out.sort((a, b) => a.name.localeCompare(b.name));
  }

  private gaveAt(p: CarrierPermit, at: string): boolean {
    if (p.state === 'given') return Boolean(p.given && p.given.at <= at);
    return p.state === 'ended' && Boolean(p.given && p.given.at <= at && p.ended && p.ended.at > at);
  }

  /** Every carrier with a permission in this country, stopped or not: whose steps are owed, and whose list the rates are read from. */
  givenIn(country: string | undefined): Entity[] {
    const code = country?.trim().toUpperCase();
    return [...this.permits.values()]
      .filter((p) => p.country === code && p.state === 'given')
      .sort((a, b) => (a.given as { at: string }).at.localeCompare((b.given as { at: string }).at))
      .map((p) => this.entities.find(p.entityId))
      .filter((e): e is Entity => Boolean(e));
  }

  /** The one that does the work on parcels companies of ours send into this country, where we only match. */
  arrivalsIn(country: string | undefined): Entity | undefined {
    if (!country || this.presence.resolve(country).level !== 'matched') return undefined;
    return this.givenIn(country).find((e) => this.permits.get(e.entityId)?.given?.terms.arrivals);
  }

  termsOf(entityId: string): PermitTerms | undefined {
    return this.permits.get(entityId)?.given?.terms;
  }

  /** What waits for our staff: a company that asked, or one put forward and to be confirmed by somebody else (staff-notice.sources.ts). */
  staffWaiting(): Array<{ entityId: string; country: string; at: string; first?: { name: string; key: string } }> {
    return this.known().flatMap((p) => (p.pending ? [{ entityId: p.entityId, country: p.country, at: p.pending.at, first: { name: p.pending.by, key: p.pending.byKey } }] : p.state === 'asked' && p.asked ? [{ entityId: p.entityId, country: p.country, at: p.asked.at }] : []));
  }

  /** Every company that ever asked, or was put forward: the console's list. */
  known(): CarrierPermit[] {
    return [...this.permits.values()];
  }

  viewFor(entityId: string, reader: { staffKey?: string } | 'company', now: number = Date.now()): CarrierPermitView {
    const entity = this.partner(entityId);
    const country = entity.jurisdiction ?? '';
    const p = this.permits.get(entityId);
    const s = this.standing(entityId, now);
    const staff = reader !== 'company';
    const byOf = (h: CarrierPermit['history'][number]) => (staff || h.what === 'asked' ? h.by : SEEBUYGET_STAFF);
    return {
      entityId,
      name: entity.name,
      country,
      state: p?.state ?? 'none',
      sells: s.given && !s.pauses.length,
      pauses: s.pauses,
      possible: this.possibleIn(country),
      missing: this.missing(entity),
      ...(p?.asked ? { askedAt: p.asked.at } : {}),
      ...(p?.agreed ? { agreedAt: p.agreed.at, agreedBy: p.agreed.by } : {}),
      ...(p?.state === 'given' && p.given ? { terms: this.termsView(p.given.terms), givenAt: p.given.at } : {}),
      ...(p?.state === 'ended' && p.ended ? { endedAt: p.ended.at, endedReason: p.ended.reason } : {}),
      ...(entity.hold ? { heldAt: entity.hold.at, heldReason: entity.hold.reason } : {}),
      ...(staff && p?.pending ? { pending: this.termsView(p.pending.terms), pendingAt: p.pending.at, pendingBy: p.pending.by, pendingMine: p.pending.byKey === (reader as { staffKey?: string }).staffKey } : {}),
      ...(staff ? { payWay: this.payWayView(entityId, now) } : {}),
      history: [...(p?.history ?? [])]
        .filter((h) => staff || h.what === 'asked' || h.what === 'given' || h.what === 'changed' || h.what === 'ended')
        .reverse()
        .map((h) => ({ at: h.at, by: byOf(h), what: h.what, ...(h.note && (staff || h.what === 'ended') ? { note: h.note } : {}) })),
    };
  }

  private termsView(t: PermitTerms): PermitTermsView {
    const name = t.feeEntityId ? this.entities.find(t.feeEntityId)?.name : undefined;
    return { feePct: t.feePct, arrivals: t.arrivals, ...(t.feeEntityId ? { feeEntityId: t.feeEntityId } : {}), ...(name ? { feeEntityName: name } : {}) };
  }

  /** What is still missing: the company's record and papers, its own yes, somebody in its app, its prices. */
  private missing(entity: Entity): ReadinessItem[] {
    const p = this.permits.get(entity.entityId);
    const record = this.readiness?.readinessOf(entity.entityId).items.filter((i) => !i.met) ?? [];
    const own: ReadinessItem[] = [];
    if (!this.members || this.members.membersPage(entity.entityId, undefined, false).joined === 0) own.push({ key: 'carrier_people', met: false, label: 'Somebody of the company in the Partner app' });
    if (!this.priceLists.has(entity.entityId)) own.push({ key: 'carrier_prices', met: false, label: 'Its prices, and what each step pays, set by the company in the Partner app' });
    if (!p?.agreed) own.push({ key: 'carrier_agreed', met: false, label: 'The company’s own yes, given in the Partner app: it sells in its own name, answers for the parcels and pays everyone who handles them' });
    return [...record, ...own];
  }

  /* ------------------------------------------------------------------------- the company -- */

  /** The company asks, and says yes to what it takes on. Asked again after it was taken back: a new ask. */
  ask(entityId: string, agreed: boolean, by: string, now: number = Date.now()): CarrierPermitView {
    const entity = this.partner(entityId);
    const p = this.recordOf(entity);
    if (p.state === 'given') throw refused('INVALID_STATE', said('refuse.sells.alreadyGiven', { name: entity.name }));
    this.requirePossible(entity);
    this.requireNotHeld(entity);
    if (!agreed) throw refused('FIELD_REQUIRED', said('refuse.sells.sayYesFirst'), { field: 'agreed' });
    const at = new Date(now).toISOString();
    this.keep({ ...p, state: 'asked', asked: { at, by }, agreed: { at, by }, history: [...p.history, { at, by, what: 'asked' }] });
    return this.viewFor(entityId, 'company', now);
  }

  /* ------------------------------------------------------------------------------ staff -- */

  /** One member of staff puts it forward, with the terms — or a change to the terms of one already given. Another confirms. */
  putForward(entityId: string, terms: PermitTerms, staff: { name: string; key: string }, now: number = Date.now()): CarrierPermitView {
    const entity = this.partner(entityId);
    this.requirePossible(entity);
    this.requireNotHeld(entity);
    const p = this.recordOf(entity);
    const clean = this.checked(terms);
    this.requireReady(entity);
    const at = new Date(now).toISOString();
    this.keep({ ...p, pending: { at, by: staff.name, byKey: staff.key, terms: clean }, history: [...p.history, { at, by: staff.name, what: 'put_forward', note: `${clean.feePct}%${clean.arrivals ? ', arrivals' : ''}` }] });
    return this.viewFor(entityId, { staffKey: staff.key }, now);
  }

  /** Confirmed by a DIFFERENT member of staff — or not given, with why; whoever put it forward may take it back that way too. */
  decide(entityId: string, give: boolean, note: string | undefined, staff: { name: string; key: string }, now: number = Date.now()): CarrierPermitView {
    const entity = this.partner(entityId);
    const p = this.recordOf(entity);
    const pending = p.pending;
    if (!pending) throw refused('INVALID_STATE', said('refuse.sells.nothingToConfirm', { name: entity.name }));
    const at = new Date(now).toISOString();
    const { pending: _done, ...rest } = p;
    if (!give) {
      if (!note?.trim()) throw refused('FIELD_REQUIRED', said('refuse.sells.sayWhyNot'), { field: 'note' });
      this.keep({ ...rest, history: [...p.history, { at, by: staff.name, what: 'not_given', note: note.trim() }] });
      return this.viewFor(entityId, { staffKey: staff.key }, now);
    }
    if (pending.byKey === staff.key) throw refused('FORBIDDEN', said('refuse.sells.anotherConfirms'));
    this.requirePossible(entity);
    this.requireNotHeld(entity);
    this.requireReady(entity);
    const changed = p.state === 'given';
    // One carrier does the work on our own parcels in a country: the one before hands it on.
    if (pending.terms.arrivals) for (const other of this.permits.values()) if (other.entityId !== entityId && other.country === p.country && other.state === 'given' && other.given?.terms.arrivals) this.keep({ ...other, given: { ...other.given, terms: { ...other.given.terms, arrivals: false } }, history: [...other.history, { at, by: staff.name, what: 'changed', note: entity.name }] });
    this.keep({
      ...rest,
      state: 'given',
      given: { at: changed && p.given ? p.given.at : at, by: pending.by, confirmedBy: staff.name, terms: pending.terms },
      ended: undefined,
      history: [...p.history, { at, by: staff.name, what: changed ? 'changed' : 'given' }],
    });
    // Switched on as a carrier of its country, never as the partner that stands in for us there: its own lapsed paper stops it, not the country.
    this.entities.activate(entityId, { name: staff.name, byStaff: true });
    this.entities.setCarrier(entityId);
    if (!changed) this.tell(entity, 'sells.given', { country: this.countrySaid(p.country) }, `permit:${entityId}:${at}`);
    return this.viewFor(entityId, { staffKey: staff.key }, now);
  }

  /** Taken back, at once, by one member of staff with why. No new parcel; those on their way go on, and their hands are paid. */
  end(entityId: string, reason: string, staff: { name: string; key: string }, now: number = Date.now()): CarrierPermitView {
    const entity = this.partner(entityId);
    const p = this.recordOf(entity);
    if (p.state !== 'given') throw refused('INVALID_STATE', said('refuse.sells.notGiven', { name: entity.name }));
    const at = new Date(now).toISOString();
    const { pending: _dropped, agreed: _again, ...rest } = p;
    this.keep({ ...rest, state: 'ended', ended: { at, by: staff.name, reason: reason.trim() }, history: [...p.history, { at, by: staff.name, what: 'ended', note: reason.trim() }] });
    this.tell(entity, 'sells.ended', { country: this.countrySaid(p.country), reason: reason.trim() }, `permit:${entityId}:${at}`);
    return this.viewFor(entityId, { staffKey: staff.key }, now);
  }

  /* ----------------------------------------------------------------------------- prices -- */

  pricesOf(entityId: string): CarrierPrices | undefined {
    return this.priceLists.get(entityId);
  }

  pricesView(entityId: string, now: number = Date.now()): CarrierPricesView {
    const entity = this.partner(entityId);
    const list = this.entities.amountsFor(entityId);
    const p = this.priceLists.get(entityId);
    return {
      currency: this.currencyOf(entity),
      nearKm: CARRIER_NEAR_KM,
      ...(p ? { near: { ...p.near }, far: { ...p.far }, setAt: p.setAt, setBy: p.setBy } : {}),
      payWay: this.payWayView(entityId, now),
      ...(p?.cashLimit ? { cashLimit: p.cashLimit } : {}),
      pays: { takeIn: list.labourFee, handover: list.handoverFee, shelving: list.shelvingFee, release: list.releaseFee, bagLoad: list.toteLoadFee },
      paysSet: typeof entity.amounts?.labourFee === 'number',
    };
  }

  /** Set by the company's own people, for the parcels taken in from now: a parcel keeps the price it was sold at. */
  setPrices(entityId: string, input: { near: Record<CarrierSize, number>; far: Record<CarrierSize, number>; pays: { takeIn: number; handover: number; shelving: number; release: number; bagLoad: number }; cashLimit?: number }, by: string, now: number = Date.now()): CarrierPricesView {
    this.partner(entityId);
    const clean = (row: Record<CarrierSize, number>, field: string): Record<CarrierSize, number> => {
      const out = {} as Record<CarrierSize, number>;
      for (const s of CARRIER_SIZES) {
        const n = Number(row?.[s]);
        if (!Number.isFinite(n) || !(n > 0)) throw refused('VALIDATION_FAILED', said('refuse.sells.everyPrice'), { field: `${field}.${s}` });
        out[s] = round2(n);
      }
      return out;
    };
    const near = clean(input.near, 'near');
    const far = clean(input.far, 'far');
    // A parcel that is taken in, handed over, shelved and collected must not cost the carrier more than its cheapest sender pays.
    const p = input.pays;
    const least = Math.min(...CARRIER_SIZES.map((s) => Math.min(near[s], far[s])));
    const shops = round2(p.takeIn + p.handover + p.shelving + p.release);
    if (shops >= least) throw refused('VALIDATION_FAILED', said('refuse.sells.paysMoreThanItTakes', { shops, least }), { field: 'pays.takeIn' });
    this.entities.setAmounts(entityId, { wholesale: least, labourFee: p.takeIn, handoverFee: p.handover, shelvingFee: p.shelving, releaseFee: p.release, toteLoadFee: p.bagLoad, holdingFeePerDay: this.entities.find(entityId)?.amounts?.holdingFeePerDay ?? 0 }, { name: by, byStaff: false });
    const before = this.priceLists.get(entityId);
    this.priceLists.set(entityId, { entityId, near, far, ...(before ? { was: { near: before.near, far: before.far } } : {}), ...(input.cashLimit ? { cashLimit: round2(input.cashLimit) } : {}), setAt: new Date(now).toISOString(), setBy: by });
    return this.pricesView(entityId);
  }

  /* -------------------------------------------------------- where a sender pays it itself -- */

  /** What a counter shows now: its number, its code, the name the payer's app will say — or, just changed, from when. */
  straightOf(entityId: string, now: number = Date.now()): { payTo?: string; payCode?: string; payee?: string; payPausedUntil?: string } {
    const w = this.payWays.get(entityId);
    if (!w || (!w.payTo && !w.code)) return {};
    if (w.pausedUntil && now < Date.parse(w.pausedUntil)) return { payPausedUntil: w.pausedUntil };
    return { ...(w.payTo ? { payTo: w.payTo } : {}), ...(w.code ? { payCode: w.code } : {}), ...(w.code && w.payee ? { payee: w.payee } : {}) };
  }

  private payWayView(entityId: string, now: number): CarrierPayWayView {
    const w = this.payWays.get(entityId);
    if (!w || (!w.payTo && !w.code)) return {};
    return { ...(w.payTo ? { payTo: w.payTo } : {}), ...(w.code ? { code: w.code } : {}), ...(w.payee ? { payee: w.payee } : {}), setAt: w.setAt, setBy: w.setBy, ...(w.pausedUntil && now < Date.parse(w.pausedUntil) ? { pausedUntil: w.pausedUntil } : {}) };
  }

  /** Set by the company's own people. A code is read first: one for another country, another money or a single payment is refused in words. */
  setPayWay(entityId: string, input: { payTo?: string; code?: string }, by: string, now: number = Date.now()): CarrierPricesView {
    const entity = this.partner(entityId);
    const was = this.payWays.get(entityId);
    const country = entity.jurisdiction ?? '';
    const payTo = input.payTo === undefined ? was?.payTo : input.payTo.trim() || undefined;
    let code = was?.code;
    let payee = was?.payee;
    if (input.code !== undefined) {
      code = payee = undefined;
      if (input.code.trim()) {
        const read = readPayCode(input.code, { country, currency: this.currencyOf(entity), countrySaid: this.countrySaid(country) });
        if ('refusal' in read) throw refused('VALIDATION_FAILED', read.refusal, { field: 'code' });
        ({ code, payee } = read);
      }
    }
    const print = (w: { payTo?: string; code?: string }): string | undefined => (w.payTo || w.code ? JSON.stringify([w.payTo ?? '', w.code ?? '']) : undefined);
    const next = print({ payTo, code });
    if (next === (was ? print(was) : undefined)) return this.pricesView(entityId, now);
    // What the shops showed last: the one before this change — or, where that one still waited, the one before it.
    const shown = was ? (was.pausedUntil && now < Date.parse(was.pausedUntil) ? was.before : (print(was) ?? was.before)) : undefined;
    const waits = Boolean(next && shown && next !== shown);
    const pausedUntil = waits ? new Date(now + PAY_WAY_PAUSE_MS).toISOString() : undefined;
    this.payWays.set(entityId, { entityId, ...(payTo ? { payTo } : {}), ...(code ? { code } : {}), ...(payee ? { payee } : {}), setAt: new Date(now).toISOString(), setBy: by, ...(pausedUntil ? { pausedUntil } : {}), ...(shown ? { before: shown } : {}) });
    if (pausedUntil) {
      void this.notices
        ?.notify(entity.did, { kind: 'partner_money', ...noticeOf(said('sells.payWay.title', { name: by }), said('sells.payWay.body', { when: momentThere(pausedUntil, country) })), link: '/?go=prices', tag: `payway:${entityId}:${now}` })
        .catch(() => undefined);
    }
    return this.pricesView(entityId, now);
  }

  /** What a parcel costs its sender with this carrier: its size, near or far — by the list of the moment it was taken in. */
  priceFor(entityId: string, size: CarrierSize, near: boolean, at?: string): number | undefined {
    const p = this.priceLists.get(entityId);
    const list = p?.was && at && at < p.setAt ? p.was : p;
    return list ? (near ? list.near : list.far)[size] : undefined;
  }

  currencyOf(entity: Entity): string {
    return entity.currency ?? catalogueEntry(entity.jurisdiction ?? '')?.currency ?? 'USD';
  }

  /* ---------------------------------------------------------------------------- helpers -- */

  private partner(entityId: string): Entity {
    const e = this.entities.find(entityId);
    if (e?.kind !== 'partner') throw refused('NOT_FOUND', said('refuse.sells.noSuchCarrier'));
    return e;
  }

  private recordOf(entity: Entity): CarrierPermit {
    return this.permits.get(entity.entityId) ?? { entityId: entity.entityId, country: (entity.jurisdiction ?? '').toUpperCase(), state: 'none', history: [] };
  }

  private keep(p: CarrierPermit): void {
    this.permits.set(p.entityId, p);
  }

  private requirePossible(entity: Entity): void {
    if (this.possibleIn(entity.jurisdiction)) return;
    throw refused('INVALID_STATE', said('refuse.sells.notInThisCountry', { country: this.countrySaid(entity.jurisdiction ?? '') }));
  }

  /** A permission is not asked for, put forward or given while a hold stands: that is lifted first. */
  private requireNotHeld(entity: Entity): void {
    if (entity.hold) throw refused('INVALID_STATE', said('refuse.hold.liftFirst', { name: entity.name }));
  }

  private requireReady(entity: Entity): void {
    const missing = this.missing(entity);
    if (missing.length) throw refused('INVALID_STATE', said('refuse.sells.stillMissing', { name: entity.name, n: missing.length }), { missing: missing.map((m) => m.key) });
  }

  private checked(terms: PermitTerms): PermitTerms {
    if (!Number.isFinite(terms.feePct) || terms.feePct < 0 || terms.feePct > 50) throw refused('VALIDATION_FAILED', said('refuse.sells.feeRange'), { field: 'feePct' });
    const invoicer = terms.feeEntityId ? this.entities.find(terms.feeEntityId) : undefined;
    if (terms.feeEntityId && !(invoicer && canTransact(invoicer))) throw refused('VALIDATION_FAILED', said('refuse.sells.feeCompany'), { field: 'feeEntityId' });
    return { feePct: round2(terms.feePct), arrivals: terms.arrivals === true, ...(terms.feeEntityId ? { feeEntityId: terms.feeEntityId } : {}) };
  }

  private countrySaid(code: string) {
    return countryName(catalogueEntry(code)?.name ?? code, code);
  }

  private tell(entity: Entity, words: 'sells.given' | 'sells.ended', vars: Record<string, never> | Record<string, unknown>, tag: string): void {
    void this.notices?.notify(entity.did, { kind: 'partner_money', ...noticeOf(said(`${words}.title` as never, vars as never), said(`${words}.body` as never, vars as never)), link: '/?go=home', tag }).catch(() => undefined);
  }
}
