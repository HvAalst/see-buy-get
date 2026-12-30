import { Injectable, Optional } from '@nestjs/common';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { HandleService } from '../../foundation/handle/handle.service';
import { FX_BASE, FxService } from '../../foundation/money/fx.service';
import { currencyForJurisdiction } from '../../foundation/money/currency';
import { PresenceService } from '../../foundation/presence/presence.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { hashPhone } from '../../foundation/identity/phone';
import { chatSalesOf } from './country-checklist';
import { zonesOfCountry } from './fleet-clock';
import { MediaService } from './media.service';
import { NotificationService } from './notification.service';
import { refused } from './notice-words/refuse';
import { at as momentSaid, countryName, noticeOf, said } from './notice-words/say';
import { payWayChanged, payWayMeanwhile } from './pay-way';
import { PersonService } from './person.service';
import { SALE_MOST_USD, type SalePayTo, type SellerCheck, type SellerPayWay, type SellerRecord, type SellerToCheck } from './sale.types';
import type { Vendor } from './pudo.types';
import { VendorService } from './vendor.service';

const iso = (ms: number): string => new Date(ms).toISOString();

/**
 * 2026-12-30 — WHO SELLS IN A CHAT (sale.types.ts). A person of ours, who signs in with their own phone and PIN and has no email and
 * password of a store: `signUp` gives them a store's account beside whatever else they are (a driver's sign-up does the same). What
 * is kept here is what a stranger who takes money from strangers has to show first: a photo of their ID that one of us looks at once and
 * that is deleted then, and the number their buyers pay them on, which waits a day when it changes.
 */
@Injectable()
export class SellerService {
  private readonly sellers = new PersistentMap<string, SellerRecord>('pudo-sellers');

  constructor(
    private readonly vendors: VendorService,
    private readonly persons: PersonService,
    private readonly presence: PresenceService,
    private readonly media: MediaService,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly fx?: FxService,
    @Optional() private readonly handles?: HandleService,
  ) {}

  /** Signed in as themselves, with a PIN. Asked twice, it answers the one they have: a tap that was sent again makes no second store. */
  signUp(personDid: string, phone: string, input: { name: string; country: string }, now: number = Date.now()): Vendor {
    const person = this.persons.requireByDid(personDid);
    if (!person.pinHash) throw refused('INVALID_STATE', said('refuse.account.pinFirst'));
    if (!phone?.trim() || hashPhone(phone) !== person.phoneHash) throw refused('FORBIDDEN', said('refuse.account.signUpPhone'), { field: 'phone' });
    const name = input.name.trim().replace(/\s+/g, ' ');
    if (name.length < 2) throw refused('FIELD_REQUIRED', said('refuse.sale.nameFirst'), { field: 'name' });
    const link = person.roles.find((r) => r.role === 'vendor' && r.status === 'active');
    const had = link ? this.vendors.byDid(link.entityDid) : undefined;
    if (had?.seller) return had;
    // A store with an email and a password of its own: this number is its owner's already, and one number opens one store.
    if (had) throw refused('DUPLICATE', said('refuse.sale.hasAStore', { name: had.name }), { field: 'phone' });
    const vendor = this.vendors.registerSeller({ name, country: input.country, ownerPhone: phone.trim(), personDid }, now);
    this.persons.attachRoleTo(personDid, 'vendor', vendor.did);
    this.sellers.set(vendor.vendorId, { vendorId: vendor.vendorId, personDid, since: iso(now) });
    return vendor;
  }

  /** The seller behind this sign-in: a store's own sign-in is somebody else's screens. */
  ofActor(did: string | undefined): { vendor: Vendor; seller: SellerRecord } {
    const vendor = did ? this.vendors.byDid(did) : undefined;
    const seller = vendor?.seller ? this.sellers.get(vendor.vendorId) : undefined;
    if (!vendor || !seller) throw refused('NOT_FOUND', said('refuse.sale.notASeller'));
    return { vendor, seller };
  }

  find(vendorId: string): SellerRecord | undefined {
    return this.sellers.get(vendorId);
  }

  currencyOf(country: string): string {
    return currencyForJurisdiction(country);
  }

  /** Sold in a chat here now: the country takes parcels in, and has not turned it off. */
  onIn(country: string): boolean {
    return chatSalesOf(country).on && this.presence.takeInPromise(country) !== 'none';
  }

  /** The most one order may cost here: the country's own figure, or about SALE_MOST_USD dollars in its money, rounded to two figures. */
  mostIn(country: string): number | undefined {
    const own = chatSalesOf(country).most;
    if (own) return own;
    try {
      const v = this.fx?.convert(SALE_MOST_USD, FX_BASE, this.currencyOf(country));
      if (!v || !Number.isFinite(v)) return undefined;
      const step = 10 ** Math.max(0, Math.floor(Math.log10(v)) - 1);
      return Math.max(1, Math.round(v / step) * step);
    } catch {
      return undefined;
    }
  }

  /* ------------------------------------------------------------------------------------------- their ID, seen once -- */

  checkOf(s: SellerRecord): SellerCheck {
    if (s.idOk) return { state: 'ok', at: s.idOk.at };
    if (s.idPhoto) return { state: 'waiting', at: s.idPhoto.sentAt };
    if (s.idRefused) return { state: 'refused', at: s.idRefused.at, reason: s.idRefused.reason };
    return { state: 'none' };
  }

  /**
   * THEIR PAGE NAME, `@hana-fashion`: made from the name their buyers know them by, once one of us looked at their ID and at that name, and never
   * taken back (HandleService). Nobody asks for one: the same call gives it the first time and finds it afterwards.
   */
  handleOf(vendorId: string): string | undefined {
    const seller = this.sellers.get(vendorId);
    if (!seller?.idOk || !this.vendors.has(vendorId)) return undefined;
    const { did, name, country } = this.vendors.get(vendorId);
    return this.handles?.issue({ kind: 'seller', id: did, name, country }).handle;
  }

  /** The seller a page name stands for, for as long as they sell here. */
  ofDid(did: string): { vendor: Vendor; seller: SellerRecord } | undefined {
    const vendor = this.vendors.byDid(did);
    const seller = vendor?.seller ? this.sellers.get(vendor.vendorId) : undefined;
    return vendor && seller ? { vendor, seller } : undefined;
  }

  /**
   * A photo of their ID, and with it the name they sell under, which one of us looks at too: with a yes it becomes the name of their page, for
   * good. Until then it is theirs to change, so whoever is refused because it is somebody else's shop or brand can send another.
   */
  sendIdPhoto(did: string, photoRef: string, saidName?: string, now: number = Date.now()): SellerRecord {
    const { vendor, seller } = this.ofActor(did);
    if (seller.idOk) throw refused('INVALID_STATE', said('refuse.sale.idSeenAlready'));
    const name = saidName === undefined ? vendor.name : saidName.trim().replace(/\s+/g, ' ');
    if (name.length < 2) throw refused('FIELD_REQUIRED', said('refuse.sale.nameFirst'), { field: 'name' });
    if (!photoRef || !this.media.adopt(photoRef, did, { type: 'vendor', id: vendor.vendorId }, 'kyc_id')) throw refused('PHOTO_REQUIRED', said('refuse.driver.thePhotoNotAttached'), { field: 'photoRef' });
    // Sent again before we looked: the first one goes at once.
    if (seller.idPhoto && seller.idPhoto.ref !== photoRef) this.media.dropCheckedPaper(seller.idPhoto.ref);
    this.vendors.keepSellerName(vendor.vendorId, name);
    const { idRefused: _was, ...rest } = seller;
    const next: SellerRecord = { ...rest, idPhoto: { ref: photoRef, sentAt: iso(now) } };
    this.sellers.set(vendor.vendorId, next);
    return next;
  }

  /** The sellers whose ID waits for one of us, oldest first. */
  toCheck(): SellerToCheck[] {
    return [...this.sellers.values()]
      .filter((s) => s.idPhoto && this.vendors.has(s.vendorId))
      .map((s) => {
        const v = this.vendors.get(s.vendorId);
        return { vendorId: s.vendorId, name: v.name, country: v.country, since: s.since, sentAt: s.idPhoto!.sentAt, photoRef: s.idPhoto!.ref };
      })
      .sort((a, b) => a.sentAt.localeCompare(b.sentAt));
  }

  /** It is their ID, or it is not and why. Either way the photograph goes, and the seller is told. */
  decideId(vendorId: string, photoRef: string, ok: boolean, by: string, reason?: string, now: number = Date.now()): SellerRecord {
    const seller = this.sellers.get(vendorId);
    if (!seller?.idPhoto) throw refused('INVALID_STATE', said('refuse.sale.noIdWaiting'));
    // Sent again while it was being looked at: what was seen is not what would be decided on.
    if (seller.idPhoto.ref !== photoRef) throw refused('INVALID_STATE', said('refuse.sale.idSentAgain'), { field: 'photoRef' });
    const why = reason?.trim();
    if (!ok && !why) throw refused('REASON_REQUIRED', said('refuse.driver.sayWhyNotTheirId'), { field: 'reason' });
    this.media.dropCheckedPaper(seller.idPhoto.ref);
    const { idPhoto: _gone, ...rest } = seller;
    const next: SellerRecord = ok ? { ...rest, idOk: { at: iso(now), by } } : { ...rest, idRefused: { at: iso(now), by, reason: why! } };
    this.sellers.set(vendorId, next);
    this.handleOf(vendorId);
    const vendor = this.vendors.get(vendorId);
    void this.notifications
      ?.notify(vendor.did, {
        kind: 'papers_checked',
        ...noticeOf(said(ok ? 'sale.id.ok.title' : 'sale.id.no.title'), ok ? said('sale.id.ok.body') : said('sale.id.no.body', { reason: why! })),
        link: ok ? '/?go=orders' : '/?go=store',
        tag: `seller-id:${vendorId}`,
      })
      .catch(() => undefined);
    return next;
  }

  /* ---------------------------------------------------------------------------------------- stopped by one of our staff -- */

  /**
   * A SELLER WHO CHEATS IS STOPPED BY A PERSON, WITH WHY. Buyers pay somebody they may not know, and until this nobody of ours could do more
   * than decide one order at a time. From then on no link of theirs takes orders; what is ordered already goes on, as buyers wait for it.
   * They read the reason, and can answer through Help. Let go on again by any of us.
   */
  stop(vendorId: string, stop: boolean, by: string, reason?: string, now: number = Date.now()): SellerRecord {
    const seller = this.sellers.get(vendorId);
    if (!seller) throw refused('NOT_FOUND', said('refuse.sale.noSuchSeller'));
    if (stop === Boolean(seller.stopped)) return seller;
    const why = reason?.trim() ?? '';
    if (stop && why.length < 3) throw refused('REASON_REQUIRED', said('refuse.sale.stopReason'), { field: 'reason' });
    const { stopped: _was, ...rest } = seller;
    const next: SellerRecord = stop ? { ...rest, stopped: { at: iso(now), by, reason: why } } : rest;
    this.sellers.set(vendorId, next);
    void this.notifications
      ?.notify(this.vendors.get(vendorId).did, {
        kind: 'papers_checked',
        ...noticeOf(said(stop ? 'sale.stopped.title' : 'sale.goOn.title'), stop ? said('sale.stopped.body', { reason: why }) : said('sale.goOn.body')),
        link: '/?go=store',
        tag: `seller-stop:${vendorId}`,
      })
      .catch(() => undefined);
    return next;
  }

  /* -------------------------------------------------------------------------------------- where their buyers pay them -- */

  payWayOf(s: SellerRecord, now: number = Date.now()): SellerPayWay {
    const w = s.payWay;
    if (!w || (!w.payTo && !w.code)) return {};
    return { ...(w.payTo ? { payTo: w.payTo } : {}), ...(w.code ? { code: w.code } : {}), ...(w.payee ? { payee: w.payee } : {}), setAt: w.setAt, ...(w.pausedUntil && now < Date.parse(w.pausedUntil) ? { pausedUntil: w.pausedUntil } : {}) };
  }

  /** What a buyer pays on now: while a change waits, the one shown before it. */
  payToNow(s: SellerRecord, now: number): SalePayTo | undefined {
    const { payTo, payCode, payee } = payWayMeanwhile(s.payWay, now);
    return payTo || payCode ? { ...(payTo ? { payTo } : {}), ...(payCode ? { code: payCode } : {}), ...(payee ? { payee } : {}) } : undefined;
  }

  setPayWay(did: string, input: { payTo?: string; code?: string }, now: number = Date.now()): SellerRecord {
    const { vendor, seller } = this.ofActor(did);
    const country = vendor.country;
    const changed = payWayChanged(seller.payWay, input, { country, currency: this.currencyOf(country), countrySaid: countryName(catalogueEntry(country)?.name ?? country, country) }, now);
    if (!changed) return seller;
    const next: SellerRecord = { ...seller, payWay: { ...changed, setAt: iso(now) } };
    this.sellers.set(vendor.vendorId, next);
    if (changed.pausedUntil) {
      const zone = zonesOfCountry(country)[0];
      const en = new Date(changed.pausedUntil).toLocaleString('en-GB', { dateStyle: 'medium', timeStyle: 'short', timeZone: zone ?? 'UTC' });
      void this.notifications
        ?.notify(vendor.did, { kind: 'security', ...noticeOf(said('sale.payWay.title'), said('sale.payWay.body', { when: zone ? momentSaid(en, changed.pausedUntil, zone) : momentSaid(`${en} UTC`, changed.pausedUntil) })), link: '/?go=store', tag: `seller-pay:${vendor.vendorId}` })
        .catch(() => undefined);
    }
    return next;
  }

  /** Their account was closed (account-closing.service.ts): the photo of their ID, where their buyers paid them, and that they sold here. */
  forget(vendorId: string): void {
    const s = this.sellers.get(vendorId);
    if (!s) return;
    this.media.dropCheckedPaper(s.idPhoto?.ref);
    this.sellers.delete(vendorId);
  }

  /** The shop they hand in at, offered first the next time. */
  noteDropOff(vendorId: string, did: string): void {
    const s = this.sellers.get(vendorId);
    if (s && s.dropOffDid !== did) this.sellers.set(vendorId, { ...s, dropOffDid: did });
  }
}
