import { Inject, Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { generateKeyPairSync, randomBytes } from 'crypto';
import { EntityService } from '../entity/entity.service';
import { EventBus } from '../events/event-bus.service';
import { GlosEvent } from '../events/glos-events';
import { refused } from '../../modules/pudo/notice-words/refuse';
import { said } from '../../modules/pudo/notice-words/say';
import { hashPhone } from '../identity/phone';
import { currencyForJurisdiction } from '../money/currency';
import { PersistentMap } from '../store/persistent-map';
import { FieldEncryption } from '../data-firewall/field-encryption.service';
import { RevolutProvider } from './revolut.provider';
import { StandInProvider } from './stand-in.provider';
import { MollieHubProvider } from './mollie.provider';
import { normaliseRegistration, sameCompany, type SameCompany } from './same-company';
import { MollieConnectService } from '../mollie/mollie-connect.service';
import { qrSvgGroup } from '../label/qr';
import { escapeHtml } from '../mail/mail.blocks';
import { HUB_PROVIDERS, HUB_WHY, PROVIDER_ASKS_BY, PROVIDER_PAYS_TO, collectProviderFor, payeeKindIn, payoutProviderFor, type KeptKey, type PartnerPayoutKeyView, type HubAccountRecord, type HubPayment, type HubPaymentView, type HubProvider, type HubProviderId, type HubWhy, type OpenedAccount, type PayeeAccount, type PaymentAccountView, type ProviderAnswer } from './hub.types';

/** Further providers, each an adapter (a test's own, or a real one once it is built for a chosen partner). */
export const PAYMENT_HUB_PROVIDERS = 'PAYMENT_HUB_PROVIDERS';
/** A prompt still waiting after this is asked of its provider no more: it lapsed. A real provider's own lapse is shorter. */
export const PROMPT_LAPSES_AFTER_MS = 15 * 60_000;
/** How often the prompts still waiting are asked of their provider. */
const LOOK_EVERY_MS = 5_000;
/** A refund that did not go (the account short, the provider unreachable) is asked again this often. */
export const REFUND_AGAIN_AFTER_MS = 60 * 60_000;

const round2 = (n: number): number => Math.round(n * 100) / 100;

/**
 * 2026-11-25 — HOW OFTEN A PAYMENT STILL ON ITS WAY IS ASKED OF ITS PROVIDER by the sweep: a payment prompt at every sweep (a payer
 * is looking at the phone); money sent out or given back every half minute for its first ten minutes, then every quarter hour —
 * a bank transfer may take a working day, and a provider asked every few seconds about one transfer is asked thousands of times.
 */
export const OUT_ASKED_EVERY_MS = 30_000;
export const OUT_ASKED_LATER_EVERY_MS = 15 * 60_000;
/** 2026-11-26 — a page paid from a QR code: Mollie tells us when it changes (its notice); asked by the sweep only every half minute. */
export const QR_ASKED_EVERY_MS = 30_000;
/** …and by a counter reading it, at most this often: in between, what was last heard is said. */
export const QR_SETTLE_AGAIN_MS = 15_000;

export function askEveryMs(p: Pick<HubPayment, 'kind' | 'askedAt' | 'byQr' | 'providerRef'>, now: number): number {
  if (p.kind === 'in') return p.byQr && p.providerRef ? QR_ASKED_EVERY_MS : 0;
  return now - Date.parse(p.askedAt) < 10 * 60_000 ? OUT_ASKED_EVERY_MS : OUT_ASKED_LATER_EVERY_MS;
}

/**
 * THE PAYMENT HUB (the payments plan, step 4; the owner: "a software that combines PSP's and becomes actually a payment hub").
 * A partner's money goes through its own account at its own provider, and every provider is reached through here: a payment
 * prompt asked of a payer's phone, kept as asked until the provider says paid or failed — a callback where one comes, and
 * asked again every few seconds where none does — and every payment kept, in and out, as the provider answered it.
 *
 * Payments in run on the stand-in: test money, so the whole loop is tried before a partner exists. A real provider is added as
 * an adapter when a chosen partner uses it; its keys are entered by our staff and kept sealed, and two of them switch it live.
 *
 * 2026-11-25 (route plan part 4) — THE FIRST REAL ONE PAYS OUT: a partner in the European Union pays its hands from its own
 * Revolut Business account, chosen by its country (payoutProviderFor), to each hand's bank account. Its key is entered by our
 * staff (setKey) and kept sealed; a test key pays test money at once, a live key only once a second person switches it on
 * (switchLive). Until then — and everywhere else — the stand-in pays, on test money.
 */
@Injectable()
export class PaymentHubService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger('PaymentHub');
  private readonly providers = new Map<HubProviderId, HubProvider>();
  private readonly payments = new PersistentMap<string, HubPayment>('payment-hub-payments');
  /** Each company's settings in the hub: our fee on its payments (P4-c). */
  private readonly accounts = new PersistentMap<string, HubAccountRecord>('payment-hub-accounts');
  /** The prompts still waiting: what the sweep asks about. Built from the kept payments when it first runs. */
  private waiting?: Set<string>;
  private timer?: ReturnType<typeof setInterval>;
  private running = false;
  private refundsLookedAt = 0;
  /** When the sweep last asked about each payment still on its way (askEveryMs). */
  private readonly lastAsked = new Map<string, number>();
  /** 2026-11-26 — when a page paid from a QR code was last asked of its provider, by anyone. */
  private readonly lastHeard = new Map<string, number>();

  constructor(
    private readonly entities: EntityService,
    @Optional() private readonly events?: EventBus,
    @Optional() @Inject(PAYMENT_HUB_PROVIDERS) extra?: HubProvider[],
    @Optional() private readonly crypt?: FieldEncryption,
    // 2026-11-26 — the partner's own Mollie account, for the money its counters take (the European Union).
    @Optional() private readonly mollie?: MollieConnectService,
  ) {
    for (const p of [new StandInProvider(), new RevolutProvider(), ...(mollie ? [new MollieHubProvider(mollie)] : []), ...(extra ?? [])]) this.providers.set(p.id, p);
  }

  onApplicationBootstrap(): void {
    this.timer = setInterval(() => void this.sweep().catch((err) => this.logger.warn(`payment hub: ${(err as Error).message}`)), LOOK_EVERY_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /** The providers whose adapter is ready: the stand-in, until a real provider's is built for a chosen partner. */
  ready(): HubProviderId[] {
    return HUB_PROVIDERS.filter((id) => this.providers.has(id));
  }

  /**
   * The account a company's money goes through, in its own currency. Money in: the stand-in, test money. Money out (`'out'`): the
   * provider its country pays through, once its key is kept — a test key at once, a live one once switched on — else the stand-in.
   */
  account(ownerEntityId: string, use: 'in' | 'out' = 'in'): OpenedAccount & { provider: HubProviderId } {
    const entity = this.entities.get(ownerEntityId);
    const currency = this.entities.amountsFor(ownerEntityId).currency ?? entity.currency ?? currencyForJurisdiction(entity.jurisdiction);
    const standIn = { accountId: ownerEntityId, currency, keys: {}, live: false, provider: 'stand-in' as HubProviderId };
    if (use !== 'out') {
      // 2026-11-26 — money in: the partner's own Mollie account, where its country takes it so, once the partner connected it, Mollie
      // can take payments on it, and the access was not taken back. Its token is the adapter's to fetch: no key is opened here.
      const c = collectProviderFor(entity.jurisdiction) === 'mollie' && this.providers.has('mollie') ? this.mollie?.connection(ownerEntityId) : undefined;
      if (!c || c.lostAt || c.canReceivePayments === false) return standIn;
      // 2026-11-26 — never another company's account: its registration is not the partner's (same-company.ts).
      if (sameCompany(entity.record?.registrationNumber, c.organization) === 'no') return standIn;
      // …and real money only once the partner's own registration number is on its record: until then, test money (the owner: "go ahead").
      if (!c.testmode && !normaliseRegistration(entity.record?.registrationNumber)) return standIn;
      return { accountId: ownerEntityId, currency, keys: {}, live: !c.testmode, provider: 'mollie' };
    }
    const chosen = payoutProviderFor(entity.jurisdiction);
    const rec = this.accounts.get(ownerEntityId);
    if (!chosen || rec?.provider !== chosen || !rec.keySealed || !this.providers.has(chosen)) return standIn;
    if (!rec.keyTest && !rec.liveBy) return standIn;
    return { accountId: ownerEntityId, currency, keys: this.keysOf(rec, rec), live: !rec.keyTest, provider: chosen };
  }

  /** The account a payment was made through, opened again to ask about it or give it back: its own provider, test or not. */
  private openedFor(p: HubPayment): OpenedAccount {
    const a = this.account(p.ownerEntityId);
    if (p.provider === 'stand-in') return a;
    const rec = this.accounts.get(p.ownerEntityId);
    const keys: Record<string, string> = rec?.provider === p.provider && rec.keySealed ? this.keysOf(rec, rec) : {};
    return { accountId: p.ownerEntityId, currency: p.currency, keys, live: !p.test };
  }

  /**
   * ROUTE PLAN PART 4 — THE PARTNER'S KEY AT ITS PAYOUT PROVIDER, entered by our staff by name. Refused where the partner's country
   * pays through no provider yet, and where the key does not open an account in the partner's money (asked of the provider first,
   * so a wrong key is said now, not at the day's payouts). Kept sealed. A new key is never live until switched on again.
   *
   * 2026-12-31 — put in by the partner's own people too, so no key travels by email or chat (`by.from`). While a live key is in use, another
   * live one waits beside it and the old one pays on; a test key is refused then, as it would only stop the payments. A key kept for another
   * partner already is refused: its shops and drivers would be paid from that partner's account. Which account it opens is asked and kept.
   */
  async setKey(ownerEntityId: string, input: { key: string; test: boolean }, by: { name: string; key: string; from?: 'partner' | 'staff' }, now: number = Date.now()): Promise<HubAccountRecord> {
    const entity = this.entities.get(ownerEntityId);
    const provider = payoutProviderFor(entity.jurisdiction);
    if (!provider || !this.providers.has(provider)) throw refused('INVALID_STATE', said('refuse.paymentHub.noProvider', { jurisdiction: entity.jurisdiction }));
    if (!by?.name?.trim()) throw refused('FIELD_REQUIRED', said('refuse.paymentHub.whoEntersKey'));
    const key = (input.key ?? '').trim();
    if (!/^\S{16,400}$/.test(key)) throw refused('VALIDATION_FAILED', said('refuse.paymentHub.pasteWholeKey'), { field: 'key' });
    const before = this.accounts.get(ownerEntityId) ?? { ownerEntityId };
    if (input.test && before.liveBy) throw refused('INVALID_STATE', said('refuse.paymentHub.testOverLive'), { field: 'key' });
    const theirs = this.keptBy(key, ownerEntityId);
    if (theirs) throw refused('CONFLICT', by.from === 'partner' ? said('refuse.paymentHub.keyOfAnotherCompany') : said('refuse.paymentHub.keyOfAnother', { name: this.nameOf(theirs) }), { field: 'key' });
    const currency = this.account(ownerEntityId).currency;
    const asked = this.providers.get(provider)!;
    let opened: OpenedAccount = { accountId: ownerEntityId, currency, keys: { apiKey: key }, live: !input.test };
    let held = await asked.balance(opened, now).catch(() => undefined);
    // 2027-01-01 — a key that was made with our public key answers only to requests signed with its other half: asked once more, signed.
    let signed = false;
    if (!held && asked.signs && before.signSealed) {
      const again: OpenedAccount = { ...opened, keys: { apiKey: key, signWith: this.open(before.signSealed) } };
      held = await asked.balance(again, now).catch(() => undefined);
      if (held) [opened, signed] = [again, true];
    }
    if (!held) throw refused('VALIDATION_FAILED', said(input.test ? 'refuse.paymentHub.keyNotOpenTest' : 'refuse.paymentHub.keyNotOpenLive', { currency }), { field: 'key' });
    const opens = await asked.opens?.(opened).catch(() => undefined);
    const kept: KeptKey = {
      keySealed: this.seal(key),
      keyEnds: key.slice(-4),
      keyTest: Boolean(input.test),
      keyBy: by.name.trim(),
      keyByKey: by.key,
      keyFrom: by.from ?? 'staff',
      keyAt: new Date(now).toISOString(),
      ...(signed ? { keySigned: true } : {}),
      ...(opens?.holder ? { opensHolder: opens.holder } : {}),
      ...(opens?.numbers.length ? { opensSealed: this.seal(JSON.stringify(opens.numbers)) } : {}),
    };
    // Read again: the record may have changed while the provider was asked.
    const at = this.accounts.get(ownerEntityId) ?? before;
    const rec: HubAccountRecord = at.liveBy && at.keySealed ? { ...at, next: kept } : { ...withoutKey(at), provider, ...kept };
    this.accounts.set(ownerEntityId, rec);
    this.logger.log(`a ${kept.keyTest ? 'test' : 'live'} payout key was kept for ${ownerEntityId} by ${kept.keyBy}${rec.next ? ', beside the one in use' : ''}`);
    return rec;
  }

  /**
   * 2026-12-31 — THE KEY TAKEN AWAY, by the partner itself or by one of our staff alone, at once: the safe direction, for a key somebody may
   * have seen. Whatever waits to be paid then waits, and nothing is lost. `onlyNext`: the one that waits, the one in use pays on.
   */
  removeKey(ownerEntityId: string, by: string, onlyNext = false): HubAccountRecord {
    this.entities.get(ownerEntityId);
    const rec = this.accounts.get(ownerEntityId);
    if (!rec?.keySealed || (onlyNext && !rec.next)) throw refused('INVALID_STATE', said('refuse.paymentHub.noKeyKept'));
    const { next: _waits, ...inUse } = rec;
    const left: HubAccountRecord = onlyNext ? inUse : withoutKey(rec);
    this.accounts.set(ownerEntityId, left);
    this.logger.log(`the ${onlyNext ? 'waiting ' : ''}payout key of ${ownerEntityId} was taken away by ${by}`);
    return left;
  }

  /** The live key switched on — by a second member of staff, never the one who entered it: from now on the hands' payouts are real money. */
  switchLive(ownerEntityId: string, by: { name: string; key: string }, now: number = Date.now()): HubAccountRecord {
    this.entities.get(ownerEntityId);
    const rec = this.accounts.get(ownerEntityId);
    if (!rec?.keySealed) throw refused('INVALID_STATE', said('refuse.paymentHub.noKeyKept'));
    if (rec.keyTest) throw refused('INVALID_STATE', said('refuse.paymentHub.keyIsTest'));
    // 2026-12-31 — another key waits beside the one in use: that one is switched on, and takes its place.
    const waits: Partial<KeptKey> = rec.next ?? rec;
    if (rec.liveBy && !rec.next) throw refused('INVALID_STATE', said('refuse.paymentHub.switchedAlready', { by: rec.liveBy }));
    const who = by?.name?.trim() ?? '';
    if (!who) throw refused('FIELD_REQUIRED', said('refuse.paymentHub.whoSwitchesOn'));
    if (by.key === waits.keyByKey || who.toLowerCase() === (waits.keyBy ?? '').toLowerCase()) throw refused('FORBIDDEN', said('refuse.paymentHub.secondPersonSwitches'));
    const next: HubAccountRecord = { ...(rec.next ? { ...withoutKey(rec), provider: rec.provider, ...rec.next } : rec), liveBy: who, liveAt: new Date(now).toISOString() };
    this.accounts.set(ownerEntityId, next);
    this.logger.log(`the payout key for ${ownerEntityId} was switched live by ${who}`);
    return next;
  }

  /** 2026-12-31 — the live keys that wait for somebody to switch them on: told to whoever keeps the money of that country (staff-notice.sources.ts). */
  staffWaiting(): Array<{ entityId: string; country: string; at: string; first: { name: string; key?: string } }> {
    return [...this.accounts.values()].flatMap((rec) => {
      const waits: Partial<KeptKey> | undefined = rec.next ?? (rec.keySealed && !rec.keyTest && !rec.liveBy ? rec : undefined);
      if (!waits?.keyAt) return [];
      let country: string | undefined;
      try {
        country = this.entities.get(rec.ownerEntityId).jurisdiction;
      } catch {
        return [];
      }
      return [{ entityId: rec.ownerEntityId, country: country ?? '', at: waits.keyAt, first: { name: waits.keyBy ?? '', ...(waits.keyByKey ? { key: waits.keyByKey } : {}) } }];
    });
  }

  /** 2026-12-31 — the key as the partner's own people see it: never the key, and never a name of our staff. */
  keyViewFor(ownerEntityId: string): PartnerPayoutKeyView {
    const provider = payoutProviderFor(this.entities.get(ownerEntityId).jurisdiction);
    if (!provider || !this.providers.has(provider)) return { asked: false };
    const publicKey = this.publicKeyOf(ownerEntityId, provider);
    const rec = this.accounts.get(ownerEntityId);
    if (!rec?.keySealed || rec.provider !== provider) return { asked: true, provider, state: 'none', ...(publicKey ? { publicKey } : {}) };
    const opensEnds = this.numbersOf(rec)[0]?.slice(-4);
    return {
      asked: true,
      provider,
      state: rec.keyTest ? 'test' : rec.liveBy ? 'live' : 'waits',
      ends: rec.keyEnds,
      at: rec.keyAt,
      ...(rec.keyFrom === 'partner' ? { by: rec.keyBy } : { byStaff: true }),
      ...(opensEnds ? { opensEnds } : {}),
      ...(rec.next ? { nextEnds: rec.next.keyEnds } : {}),
      ...(publicKey ? { publicKey } : {}),
    };
  }

  /**
   * 2027-01-01 — the public half of the pair a partner's requests are signed with, made the first time it is asked for. One pair a partner,
   * kept when a key is taken away: a key that somebody saw says nothing about it, and the next key can be made with the same one.
   */
  private publicKeyOf(ownerEntityId: string, provider: HubProviderId): string | undefined {
    if (!this.providers.get(provider)?.signs) return undefined;
    const rec = this.accounts.get(ownerEntityId) ?? { ownerEntityId };
    if (rec.signPublic && rec.signSealed) return rec.signPublic;
    const pair = generateKeyPairSync('ed25519', { publicKeyEncoding: { type: 'spki', format: 'pem' }, privateKeyEncoding: { type: 'pkcs8', format: 'pem' } });
    this.accounts.set(ownerEntityId, { ...rec, signPublic: pair.publicKey.trim(), signSealed: this.seal(pair.privateKey) });
    return pair.publicKey.trim();
  }

  /** A key opened for one call, with our half of the pair where its provider takes only signed requests with it. */
  private keysOf(rec: HubAccountRecord, k: Partial<KeptKey>): Record<string, string> {
    return { apiKey: this.open(k.keySealed!), ...(k.keySigned && rec.signSealed ? { signWith: this.open(rec.signSealed) } : {}) };
  }

  /** Whether real money moves for this company: in (its counters' payments) or out (its shops and drivers). */
  real(ownerEntityId: string, use: 'in' | 'out'): boolean {
    return this.account(ownerEntityId, use).live;
  }

  /**
   * The account as staff read it: its provider, test money or not, its money, and what it holds where the provider says. `seen`: who reads,
   * and the number of the account two of our staff confirmed, to say whether the key opens that one.
   */
  async accountView(ownerEntityId: string, now: number = Date.now(), seen: { reader?: string; confirmed?: string } = {}): Promise<PaymentAccountView> {
    const a = this.account(ownerEntityId);
    const held = await this.provider(a.provider).balance(a, now).catch(() => undefined);
    const rec = this.accounts.get(ownerEntityId);
    const country = this.entities.get(ownerEntityId).jurisdiction;
    const out = this.account(ownerEntityId, 'out');
    const outHeld = out.provider === a.provider ? held : await this.provider(out.provider).balance(out, now).catch(() => undefined);
    const payoutProvider = payoutProviderFor(country);
    const key = rec?.keySealed && rec.provider === payoutProvider ? rec : undefined;
    // 2027-01-01 — a key that waits is asked about by itself. Until it is switched on the company's payouts are the stand-in's, or the older
    // key's, and whoever switches it on was told what those hold.
    const waits = key ? (key.next ?? (!key.keyTest && !key.liveBy ? key : undefined)) : undefined;
    const waitingHeld = waits?.keySealed && payoutProvider && this.providers.has(payoutProvider) ? await this.provider(payoutProvider).balance({ accountId: ownerEntityId, currency: a.currency, keys: this.keysOf(key!, waits), live: true }, now).catch(() => undefined) : undefined;
    return {
      ...(payoutProvider ? { payoutProvider } : {}),
      ...(waitingHeld ? { waitingHolds: waitingHeld.amount } : {}),
      paysTo: payeeKindIn(country),
      payoutTest: !out.live,
      ...(outHeld ? { payoutBalance: outHeld.amount } : {}),
      ...(key ? { keyEnds: key.keyEnds, keyTest: Boolean(key.keyTest), keyBy: key.keyBy, keyAt: key.keyAt, ...(key.liveBy ? { liveBy: key.liveBy, liveAt: key.liveAt } : {}), ...(key.keyFrom ? { keyFrom: key.keyFrom } : {}), ...(seen.reader && key.keyByKey === seen.reader ? { keyMine: true } : {}), ...this.opensOf(key, seen.confirmed) } : {}),
      ...(key?.next
        ? { next: { ends: key.next.keyEnds, by: key.next.keyBy, at: key.next.keyAt, ...(key.next.keyFrom ? { from: key.next.keyFrom } : {}), ...(seen.reader && key.next.keyByKey === seen.reader ? { mine: true } : {}), ...this.opensOf(key.next, seen.confirmed) } }
        : {}),
      ...this.collectOf(ownerEntityId, country),
      provider: a.provider,
      test: !a.live,
      currency: a.currency,
      ready: this.ready(),
      ...(held ? { balance: held.amount } : {}),
      ...(rec?.feePct != null ? { feePct: rec.feePct, ...(rec.feeSetBy ? { feeSetBy: rec.feeSetBy } : {}), ...(rec.feeSetAt ? { feeSetAt: rec.feeSetAt } : {}) } : {}),
      feeOwed: this.feeOwed(ownerEntityId),
    };
  }

  /**
   * MONEY ASKED OF A PAYER'S PHONE, into the company's account: a payment prompt on the phone, kept as asked until the provider
   * says paid or failed. Kept BEFORE the provider is asked, so no prompt is ever out that we hold no record of. A reference
   * already paid is refused; one whose prompt is still waiting gives that same prompt for the same phone and amount — a second
   * press at a counter asks nobody twice — and is refused for another, so one thing is never paid twice from two phones.
   */
  async collect(ownerEntityId: string, req: { reference: string; amount: number; payerPhone?: string; description: string; askedBy?: string; siteId?: string }, now: number = Date.now()): Promise<HubPayment> {
    const amount = round2(req.amount);
    if (!(amount > 0)) throw refused('VALIDATION_FAILED', said('refuse.paymentHub.paymentMoreThanNothing'));
    const a = this.account(ownerEntityId);
    // 2026-11-26 — a provider that asks by a page (a QR code) asks no phone at all; one that rings a phone needs the whole number.
    const byQr = PROVIDER_ASKS_BY[a.provider] === 'qr';
    const digits = byQr ? '' : (req.payerPhone ?? '').replace(/\D/g, '');
    if (!byQr && digits.length < 9) throw refused('VALIDATION_FAILED', said('refuse.paymentHub.wholePhonePayment'));
    const phoneHash = byQr ? undefined : hashPhone(req.payerPhone as string);
    const earlier = this.latest(ownerEntityId, req.reference, 'in');
    if (earlier?.state === 'paid') throw refused('INVALID_STATE', said('refuse.paymentHub.paidAlready', { reference: req.reference }));
    if (earlier?.state === 'asked') {
      // The same page again for the same amount: a second press at a counter shows the code it already shows.
      if (earlier.byQr && byQr && earlier.amount === amount) return earlier;
      if (!earlier.byQr && earlier.phoneHash === phoneHash && earlier.amount === amount) return earlier;
      throw refused('INVALID_STATE', earlier.byQr ? said('refuse.paymentHub.stillOpenOnPage', { reference: req.reference }) : said('refuse.paymentHub.stillWaitingOnPhone', { reference: req.reference, ends: earlier.phoneEnds }));
    }
    const payment: HubPayment = {
      paymentId: `hp_${randomBytes(9).toString('base64url')}`,
      kind: 'in',
      ownerEntityId,
      provider: a.provider,
      reference: req.reference,
      amount,
      currency: a.currency,
      phoneEnds: digits.slice(-3),
      ...(phoneHash ? { phoneHash } : {}),
      ...(byQr ? { byQr: true } : {}),
      state: 'asked',
      test: !a.live,
      askedAt: new Date(now).toISOString(),
      ...(req.askedBy ? { askedBy: req.askedBy } : {}),
      ...(req.siteId ? { siteId: req.siteId } : {}),
    };
    this.payments.set(payment.paymentId, payment);
    this.waitingSet().add(payment.paymentId);
    this.told(payment);
    let answer: ProviderAnswer | undefined;
    try {
      answer = await this.provider(a.provider).collect(a, { ourRef: payment.paymentId, amount, currency: a.currency, ...(byQr ? {} : { payerPhone: req.payerPhone }), description: req.description }, now);
    } catch (err) {
      // Its answer was lost on the way, not necessarily its prompt: kept as asked, and asked again by our own reference.
      this.logger.warn(`a payment prompt went unanswered by ${a.provider}: ${(err as Error).message}`);
    }
    return answer ? this.apply(payment.paymentId, answer, now) : payment;
  }

  /** A try of the account by our staff: a payment prompt to a phone, on test money — the loop seen working end to end. */
  async tryPayment(ownerEntityId: string, input: { phone?: string; amount: number }, by: string, now: number = Date.now()): Promise<HubPaymentView> {
    const a = this.account(ownerEntityId);
    if (a.live) throw refused('FORBIDDEN', said('refuse.paymentHub.tryIsTestMoney'));
    const p = await this.collect(ownerEntityId, { reference: `try_${randomBytes(6).toString('base64url')}`, amount: input.amount, payerPhone: input.phone, description: 'A try of the payment account', askedBy: by }, now);
    return viewOf(p);
  }

  /** Where a waiting prompt stands, asked of its provider; one waiting too long has lapsed. Settled once, never changed after. */
  async settle(paymentId: string, now: number = Date.now(), opts: { heard?: boolean } = {}): Promise<HubPayment> {
    const p = this.payments.get(paymentId);
    if (!p) throw refused('NOT_FOUND', said('refuse.paymentHub.noPayment', { paymentId }));
    if (p.state !== 'asked') return p;
    // 2026-11-26 — a page Mollie tells us about (its notice: `heard`) is not asked again and again by every counter reading it.
    if (p.byQr && p.providerRef && !opts.heard && now - (this.lastHeard.get(paymentId) ?? -Infinity) < QR_SETTLE_AGAIN_MS) return p;
    if (p.byQr) this.lastHeard.set(paymentId, now);
    // A prompt nobody answers lapses; money sent out, or given back, never does by itself — taken for failed, it would be
    // sent again while it may have gone. Its provider is asked until it answers.
    // 2026-11-26 — a page the payer opens (a QR code) lapses by its provider's word, never by our clock: it may be paid until the
    // provider says it expired. Only one that never reached the provider at all (no handle) lapses by the clock.
    const byClock = !p.byQr || !p.providerRef;
    if (p.kind === 'in' && byClock && now - Date.parse(p.askedAt) > PROMPT_LAPSES_AFTER_MS) return this.apply(paymentId, { state: 'failed', why: 'expired' }, now);
    const provider = this.providers.get(p.provider);
    if (!provider) return p;
    const paidRef = p.kind === 'refund' && p.refundOf ? this.payments.get(p.refundOf)?.providerRef : undefined;
    const answer = await provider.status(this.openedFor(p), { ...(p.providerRef ? { providerRef: p.providerRef } : {}), ourRef: p.paymentId, ...(paidRef ? { paidRef } : {}) }, now).catch(() => undefined);
    return answer ? this.apply(paymentId, answer, now) : p;
  }

  /** Every few seconds: each prompt still waiting, asked of its provider. */
  async sweep(now: number = Date.now()): Promise<void> {
    if (this.running) return;
    this.running = true;
    try {
      for (const id of [...this.waitingSet()]) {
        const p = this.payments.get(id);
        if (p && now - (this.lastAsked.get(id) ?? -Infinity) < askEveryMs(p, now)) continue;
        this.lastAsked.set(id, now);
        await this.settle(id, now);
      }
      if (now - this.refundsLookedAt >= REFUND_AGAIN_AFTER_MS) {
        this.refundsLookedAt = now;
        await this.refundsAgain(now);
      }
    } finally {
      this.running = false;
    }
  }

  /**
   * OUR FEE ON A PARTNER'S PAYMENTS (P4-c; the owner: "needs to be set as a percentage on the total turnover so it can be
   * ingested per transaction"): set by our staff, by name. It counts on every payment paid from then on — each payment keeps
   * the percentage it was counted at — and never on one already paid.
   */
  setFee(ownerEntityId: string, pct: number, by: string, now: number = Date.now()): HubAccountRecord {
    this.entities.get(ownerEntityId);
    if (!Number.isFinite(pct) || pct < 0 || pct > 50) throw refused('VALIDATION_FAILED', said('refuse.paymentHub.feeRange'));
    if (!by?.trim()) throw refused('FIELD_REQUIRED', said('refuse.paymentHub.whoSetsFee'));
    const rec: HubAccountRecord = { ...(this.accounts.get(ownerEntityId) ?? { ownerEntityId }), feePct: round2(pct), feeSetBy: by.trim(), feeSetAt: new Date(now).toISOString() };
    this.accounts.set(ownerEntityId, rec);
    return rec;
  }

  /** Our fee counted on a company's payments, less any given back: what the partner owes us, a loan until we can invoice it. */
  feeOwed(ownerEntityId: string): number {
    const back = this.refunded();
    let sum = 0;
    for (const p of this.payments.values()) if (p.ownerEntityId === ownerEntityId && p.kind === 'in' && p.state === 'paid' && p.fee && !back.has(p.paymentId)) sum += p.fee.amount;
    return round2(sum);
  }

  /**
   * ONE PAYMENT, ONE PARCEL: a paid prompt taken as the payment for the parcel it was asked for, once. Asked by the take-in
   * before anything is written, and kept with the parcel as it is kept.
   */
  use(paymentId: string, parcelId: string): HubPayment {
    const p = this.payments.get(paymentId);
    if (!p) throw refused('NOT_FOUND', said('refuse.paymentHub.noPayment', { paymentId }));
    if (p.usedFor && p.usedFor !== parcelId) throw refused('INVALID_STATE', said('refuse.paymentHub.usedForAlready', { usedFor: p.usedFor }));
    const next = { ...p, usedFor: parcelId };
    this.payments.set(paymentId, next);
    return next;
  }

  /**
   * A PAYMENT GIVEN BACK (P4-d: a parcel voided after it was paid is refunded to the sender's phone, at once). The refund is
   * kept before the provider is asked, as a prompt is, and asked again until it answers; once given back, never twice.
   */
  async refund(paymentId: string, description: string, now: number = Date.now()): Promise<HubPayment> {
    const paid = this.payments.get(paymentId);
    if (!paid || paid.kind !== 'in' || paid.state !== 'paid') throw refused('INVALID_STATE', said('refuse.paymentHub.onlyPaidGivenBack'));
    const earlier = [...this.payments.values()].find((x) => x.kind === 'refund' && x.refundOf === paymentId && x.state !== 'failed');
    if (earlier) return earlier;
    const a = this.openedFor(paid);
    const back: HubPayment = {
      paymentId: `hp_${randomBytes(9).toString('base64url')}`,
      kind: 'refund',
      ownerEntityId: paid.ownerEntityId,
      provider: paid.provider,
      reference: paid.reference,
      amount: paid.amount,
      currency: paid.currency,
      phoneEnds: paid.phoneEnds,
      ...(paid.phoneHash ? { phoneHash: paid.phoneHash } : {}),
      state: 'asked',
      test: paid.test,
      askedAt: new Date(now).toISOString(),
      refundOf: paymentId,
    };
    this.payments.set(back.paymentId, back);
    this.waitingSet().add(back.paymentId);
    this.told(back);
    let answer: ProviderAnswer | undefined;
    try {
      answer = await this.provider(paid.provider).refund(a, { ourRef: back.paymentId, amount: paid.amount, currency: paid.currency, description, paidRef: paid.providerRef ?? '' }, now);
    } catch (err) {
      this.logger.warn(`a refund went unanswered by ${paid.provider}: ${(err as Error).message}`);
    }
    return answer ? this.apply(back.paymentId, answer, now) : back;
  }

  /**
   * 2026-11-20 — MONEY OUT, from the company's account to a payee's phone (the payments plan, 4c: what the partner owes a hand,
   * paid once a day). Kept before the provider is asked, as every payment is; a payout the account cannot cover fails with
   * "insufficient", and the caller decides when to ask again — never this, so one sum is never sent twice.
   *
   * 2026-11-25 (route plan part 4) — or to a payee's bank account (`payeeAccount`), through the provider the company's country
   * pays by: one of the two, and the one that provider pays to (the stand-in takes either).
   */
  async payout(ownerEntityId: string, req: { reference: string; amount: number; payeePhone?: string; payeeAccount?: PayeeAccount; description: string }, now: number = Date.now()): Promise<HubPayment> {
    const amount = round2(req.amount);
    if (!(amount > 0)) throw refused('VALIDATION_FAILED', said('refuse.paymentHub.payoutMoreThanNothing'));
    const a = this.account(ownerEntityId, 'out');
    const toBank = Boolean(req.payeeAccount);
    if (toBank === Boolean(req.payeePhone)) throw refused('VALIDATION_FAILED', said('refuse.paymentHub.payoutPhoneOrBank'));
    if (a.provider !== 'stand-in' && PROVIDER_PAYS_TO[a.provider] !== (toBank ? 'bank' : 'phone')) throw refused('VALIDATION_FAILED', said(PROVIDER_PAYS_TO[a.provider] === 'bank' ? 'refuse.paymentHub.paysToBank' : 'refuse.paymentHub.paysToPhone'));
    const digits = toBank ? (req.payeeAccount?.account ?? '').replace(/[^0-9A-Za-z]/g, '') : (req.payeePhone ?? '').replace(/\D/g, '');
    if (!toBank && digits.length < 9) throw refused('VALIDATION_FAILED', said('refuse.paymentHub.wholePhonePayout'));
    if (toBank && (digits.length < 15 || !req.payeeAccount?.holder?.trim())) throw refused('VALIDATION_FAILED', said('refuse.paymentHub.wholeBankAccount'));
    const out: HubPayment = {
      paymentId: `hp_${randomBytes(9).toString('base64url')}`,
      kind: 'out',
      ownerEntityId,
      provider: a.provider,
      reference: req.reference,
      amount,
      currency: a.currency,
      phoneEnds: digits.slice(-3),
      ...(toBank ? { toBank: true } : { phoneHash: hashPhone(req.payeePhone as string) }),
      state: 'asked',
      test: !a.live,
      askedAt: new Date(now).toISOString(),
    };
    this.payments.set(out.paymentId, out);
    this.waitingSet().add(out.paymentId);
    this.told(out);
    let answer: ProviderAnswer | undefined;
    try {
      answer = await this.provider(a.provider).payout(a, { ourRef: out.paymentId, amount, currency: a.currency, ...(toBank ? { payeeAccount: req.payeeAccount } : { payeePhone: req.payeePhone }), description: req.description }, now);
    } catch (err) {
      this.logger.warn(`a payout went unanswered by ${a.provider}: ${(err as Error).message}`);
    }
    return answer ? this.apply(out.paymentId, answer, now) : out;
  }

  /**
   * A refund that did not go — the account short, or the provider unreachable — is asked again, once an hour, until it goes
   * (P4-d: the sender gets the money back; 4c: when the balance allows).
   */
  async refundsAgain(now: number = Date.now()): Promise<HubPayment[]> {
    const all = [...this.payments.values()];
    const given = new Set(all.filter((x) => x.kind === 'refund' && x.state !== 'failed' && x.refundOf).map((x) => x.refundOf as string));
    const lastFailed = new Map<string, HubPayment>();
    for (const x of all) {
      if (x.kind !== 'refund' || x.state !== 'failed' || !x.refundOf || given.has(x.refundOf)) continue;
      const seen = lastFailed.get(x.refundOf);
      if (!seen || x.askedAt > seen.askedAt) lastFailed.set(x.refundOf, x);
    }
    const out: HubPayment[] = [];
    for (const [paidId, failed] of lastFailed) {
      if (now - Date.parse(failed.settledAt ?? failed.askedAt) < REFUND_AGAIN_AFTER_MS) continue;
      out.push(await this.refund(paidId, `${failed.reference}: given back, asked again`, now));
    }
    return out;
  }

  /** A company's payments, newest first. */
  paymentsOf(ownerEntityId: string, limit = 50): HubPaymentView[] {
    return [...this.payments.values()]
      .filter((p) => p.ownerEntityId === ownerEntityId)
      .sort((a, b) => b.askedAt.localeCompare(a.askedAt))
      .slice(0, limit)
      .map(viewOf);
  }

  /** 4e — a company's payments as they are kept, oldest first: what the money checks read. */
  kept(ownerEntityId: string): HubPayment[] {
    return [...this.payments.values()].filter((p) => p.ownerEntityId === ownerEntityId).sort((a, b) => a.askedAt.localeCompare(b.askedAt));
  }

  /** The companies the hub keeps payments for. */
  owners(): string[] {
    return [...new Set([...this.payments.values()].map((p) => p.ownerEntityId))];
  }

  /**
   * 4e — WHAT CAME IN, WENT BACK AND WENT OUT of a company's account, as the provider answered: senders' payments (never a try by
   * our staff), refunds, payouts. Paid only — a prompt still waiting, or one that failed, moved no money.
   */
  totalsOf(ownerEntityId: string): { paidIn: number; givenBack: number; paidOut: number } {
    let paidIn = 0;
    let givenBack = 0;
    let paidOut = 0;
    for (const p of this.payments.values()) {
      if (p.ownerEntityId !== ownerEntityId || p.state !== 'paid') continue;
      if (p.kind === 'in' && !p.askedBy) paidIn += p.amount;
      else if (p.kind === 'refund') givenBack += p.amount;
      else if (p.kind === 'out') paidOut += p.amount;
    }
    return { paidIn: round2(paidIn), givenBack: round2(givenBack), paidOut: round2(paidOut) };
  }

  get(paymentId: string): HubPayment | undefined {
    return this.payments.get(paymentId);
  }

  private apply(paymentId: string, answer: ProviderAnswer, now: number): HubPayment {
    const p = this.payments.get(paymentId) as HubPayment;
    if (p.state !== 'asked') return p;
    const next: HubPayment = {
      ...p,
      ...(answer.providerRef ? { providerRef: answer.providerRef } : {}),
      ...(answer.state === 'asked' && answer.link ? { link: answer.link } : {}),
      state: answer.state,
      ...(answer.state === 'failed' ? { why: answer.why ?? 'failed' } : {}),
      ...(answer.state !== 'asked' ? { settledAt: new Date(now).toISOString() } : {}),
      ...(answer.state === 'paid' ? this.feeOn(p) : {}),
    };
    if (next.state !== 'asked') delete next.link;
    this.payments.set(paymentId, next);
    if (next.state !== 'asked') {
      this.waitingSet().delete(paymentId);
      this.lastAsked.delete(paymentId);
      this.told(next);
    }
    return next;
  }

  /**
   * 2026-11-26 — THE PAGE THE PAYER COMES BACK TO after paying on Mollie's page (opened from the counter's QR code): how the payment
   * went, asked of Mollie first, in the partner country's language and in English. Nothing else: no name, no amount, no phone.
   */
  async paidPage(paymentId: string, now: number = Date.now()): Promise<string> {
    const kept = this.payments.get(paymentId);
    const p = kept?.kind === 'in' && kept.byQr ? await this.settle(paymentId, now).catch(() => kept) : undefined;
    let country: string | undefined;
    try {
      country = p ? this.entities.get(p.ownerEntityId).jurisdiction : undefined;
    } catch {
      country = undefined;
    }
    return paidPageHtml(!p ? 'unknown' : p.state === 'asked' ? 'waiting' : p.state, country, p?.reference);
  }

  /**
   * 2026-11-26 — MOLLIE'S NOTICE about a payment it made for a counter: only its id, never its status and never signed — so Mollie is
   * asked, on the partner's own token, and that answer is what counts. An id that is not one of ours is ignored. True when it was ours.
   */
  async onMollieNotice(providerRef: string, now: number = Date.now()): Promise<boolean> {
    const p = [...this.payments.values()].find((x) => x.provider === 'mollie' && x.kind === 'in' && x.providerRef === providerRef);
    if (!p) return false;
    await this.settle(p.paymentId, now, { heard: true }).catch(() => p);
    return true;
  }

  /**
   * 2026-11-26 — the partner's counters' Mollie account as our staff check it: which company, its registration, by whom and when, and
   * whether it is the partner's own. Nothing where none is connected.
   */
  collectCheck(ownerEntityId: string): { organizationName?: string; registrationNumber?: string; connectedBy: string; connectedAt: string; same: SameCompany } | undefined {
    const c = this.mollie?.connection(ownerEntityId);
    if (!c) return undefined;
    const expected = this.entities.get(ownerEntityId).record?.registrationNumber;
    return {
      ...(c.organization?.name ? { organizationName: c.organization.name } : {}),
      ...(c.organization?.registrationNumber ? { registrationNumber: c.organization.registrationNumber } : {}),
      connectedBy: c.connectedBy,
      connectedAt: c.connectedAt,
      same: sameCompany(expected, c.organization),
    };
  }

  /** 2026-11-26 — how the money a partner's counters take is asked: by a phone, or by a QR code (a page the payer opens). */
  collectsBy(ownerEntityId: string): 'phone' | 'qr' {
    return PROVIDER_ASKS_BY[this.account(ownerEntityId).provider];
  }

  /** 2026-11-26 — the provider its country's counters take money through, and whether the partner has connected its account there. */
  private collectOf(ownerEntityId: string, country: string | undefined): Pick<PaymentAccountView, 'collectProvider' | 'collect'> {
    const provider = collectProviderFor(country);
    if (!provider || !this.providers.has(provider)) return {};
    const c = this.mollie?.connection(ownerEntityId);
    if (!c) return { collectProvider: provider, collect: { connected: false, ...(this.mollie?.partnerView(ownerEntityId, country).available ? {} : { off: true }) } };
    const expected = this.entities.get(ownerEntityId).record?.registrationNumber;
    return {
      collectProvider: provider,
      collect: {
        connected: true,
        ...(c.organization?.name ? { organizationName: c.organization.name } : {}),
        testmode: c.testmode,
        ...(c.canReceivePayments !== undefined ? { canReceivePayments: c.canReceivePayments } : {}),
        ...(c.lostAt ? { lostAt: c.lostAt } : {}),
        connectedBy: c.connectedBy,
        connectedAt: c.connectedAt,
        ...(c.organization?.registrationNumber ? { registrationNumber: c.organization.registrationNumber } : {}),
        sameCompany: sameCompany(expected, c.organization),
        ...(expected ? { expectedRegistration: expected } : {}),
        ...(!c.testmode && !normaliseRegistration(expected) ? { needsRegistration: true } : {}),
      },
    };
  }

  /** Our fee on a payment as it is paid: a parcel's payment into an account whose fee is set — never a try by our staff. */
  private feeOn(p: HubPayment): Partial<HubPayment> {
    const pct = this.accounts.get(p.ownerEntityId)?.feePct;
    if (p.kind !== 'in' || p.askedBy || !pct) return {};
    return { fee: { pct, amount: round2((p.amount * pct) / 100) } };
  }

  /** The payments given back, by the payment each gives back. */
  private refunded(): Set<string> {
    const out = new Set<string>();
    for (const p of this.payments.values()) if (p.kind === 'refund' && p.state === 'paid' && p.refundOf) out.add(p.refundOf);
    return out;
  }

  /** Every payment asked, paid or failed is said on the bus: the console's live view hears it, and whatever waits on it. */
  private told(p: HubPayment): void {
    void this.events?.publish(GlosEvent.Pudo.HubPayment, { paymentId: p.paymentId, ownerEntityId: p.ownerEntityId, kind: p.kind, reference: p.reference, state: p.state }, { source: 'payment-hub' }).catch(() => undefined);
  }

  private latest(ownerEntityId: string, reference: string, kind: HubPayment['kind']): HubPayment | undefined {
    let found: HubPayment | undefined;
    for (const p of this.payments.values()) if (p.ownerEntityId === ownerEntityId && p.reference === reference && p.kind === kind && (!found || p.askedAt >= found.askedAt)) found = p;
    return found;
  }

  private waitingSet(): Set<string> {
    if (!this.waiting) this.waiting = new Set([...this.payments.values()].filter((p) => p.state === 'asked').map((p) => p.paymentId));
    return this.waiting;
  }

  /** Which account a key opens, beside the one our staff confirmed. */
  private opensOf(key: Partial<KeptKey>, confirmed?: string): { opensHolder?: string; opensEnds?: string; opensSame: 'yes' | 'no' | 'unknown' } {
    const numbers = this.numbersOf(key);
    const same = !numbers.length || !confirmed ? 'unknown' : numbers.includes(confirmed.replace(/\s/g, '').toUpperCase()) ? 'yes' : 'no';
    return { ...(key.opensHolder ? { opensHolder: key.opensHolder } : {}), ...(numbers.length ? { opensEnds: numbers[0].slice(-4) } : {}), opensSame: same };
  }

  private numbersOf(key: Partial<KeptKey>): string[] {
    if (!key.opensSealed) return [];
    try {
      return JSON.parse(this.open(key.opensSealed)) as string[];
    } catch {
      return [];
    }
  }

  /** The other company that has this very key, if any. */
  private keptBy(key: string, ownerEntityId: string): string | undefined {
    const ends = key.slice(-4);
    for (const rec of this.accounts.values()) {
      if (rec.ownerEntityId === ownerEntityId) continue;
      if ([rec, rec.next].some((k) => k?.keySealed && k.keyEnds === ends && this.open(k.keySealed) === key)) return rec.ownerEntityId;
    }
    return undefined;
  }

  private nameOf(entityId: string): string {
    try {
      return this.entities.get(entityId).name;
    } catch {
      return entityId;
    }
  }

  /** A key kept sealed: encrypted with the vault's key where the server has one (every server but a bare test). */
  private seal(secret: string): string {
    return this.crypt ? `enc:${this.crypt.encrypt(secret)}` : secret;
  }

  private open(sealed: string): string {
    return sealed.startsWith('enc:') && this.crypt ? this.crypt.decrypt(sealed.slice(4)) : sealed;
  }

  private provider(id: HubProviderId): HubProvider {
    const p = this.providers.get(id);
    if (!p) throw refused('INVALID_STATE', said('refuse.paymentHub.notReady', { id }));
    return p;
  }
}

/** A company's settings without any key: our fee stays, and the pair its next key is made with. */
function withoutKey(rec: HubAccountRecord): HubAccountRecord {
  return { ownerEntityId: rec.ownerEntityId, ...(rec.feePct != null ? { feePct: rec.feePct } : {}), ...(rec.feeSetBy ? { feeSetBy: rec.feeSetBy } : {}), ...(rec.feeSetAt ? { feeSetAt: rec.feeSetAt } : {}), ...(rec.signPublic ? { signPublic: rec.signPublic, signSealed: rec.signSealed } : {}) };
}

export function viewOf(p: HubPayment): HubPaymentView {
  const why = (HUB_WHY as readonly string[]).includes(p.why ?? '') ? (p.why as HubWhy) : undefined;
  return {
    paymentId: p.paymentId,
    kind: p.kind,
    reference: p.reference,
    amount: p.amount,
    currency: p.currency,
    phoneEnds: p.phoneEnds,
    ...(p.toBank ? { toBank: true } : {}),
    state: p.state,
    ...(why ? { why } : {}),
    test: p.test,
    askedAt: p.askedAt,
    ...(p.settledAt ? { settledAt: p.settledAt } : {}),
    ...(p.askedBy ? { askedBy: p.askedBy } : {}),
    ...(p.usedFor ? { usedFor: p.usedFor } : {}),
    ...(p.fee ? { fee: p.fee.amount } : {}),
    ...(p.refundOf ? { refundOf: p.refundOf } : {}),
    ...(p.byQr ? { byQr: true } : {}),
    ...(p.byQr && p.state === 'asked' && p.link ? { link: p.link, qrSvg: qrSvgOf(p.link) } : {}),
  };
}

/** 2026-11-26 — what the page after Mollie's checkout says, in the partner country's language and in English. */
const PAID_PAGE: Record<'paid' | 'waiting' | 'failed' | 'unknown', { en: string; bg: string; nl: string }> = {
  paid: { en: 'Paid. The counter sees it in a moment.', bg: 'Платено. Гишето ще го види след малко.', nl: 'Betaald. De balie ziet het zo.' },
  waiting: { en: 'Not confirmed yet. If you paid, the counter sees it within a minute.', bg: 'Още не е потвърдено. Ако сте платили, гишето ще го види до минута.', nl: 'Nog niet bevestigd. Heb je betaald, dan ziet de balie het binnen een minuut.' },
  failed: { en: 'Not paid. Ask at the counter for a new code.', bg: 'Не е платено. Поискайте нов код на гишето.', nl: 'Niet betaald. Vraag aan de balie om een nieuwe code.' },
  unknown: { en: 'This link is not known.', bg: 'Тази връзка не е позната.', nl: 'Deze link is onbekend.' },
};

/** 2026-12-27 — that page, for a payment made at a counter of a partner's or of our own company's (counter-pay.service.ts): nothing but how it went. */
export function paidPageHtml(state: 'paid' | 'waiting' | 'failed' | 'unknown', country: string | undefined, reference: string | undefined): string {
  const said = PAID_PAGE[state];
  const lang: 'bg' | 'nl' | undefined = country === 'BG' ? 'bg' : country === 'NL' ? 'nl' : undefined;
  const ref = reference ? `<p class="ref">${escapeHtml(reference)}</p>` : '';
  const own = lang ? `<p lang="${lang}">${escapeHtml(said[lang])}</p>` : '';
  return `<!doctype html><html lang="${lang ?? 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>SeeBuyGet</title><style>body{font-family:system-ui,sans-serif;margin:0;padding:48px 20px;background:#f7f7f8;color:#1a1a1a;text-align:center}main{max-width:420px;margin:0 auto;background:#fff;border-radius:12px;padding:28px 20px}p{font-size:18px;line-height:1.45;margin:0 0 12px}.en{color:#555;font-size:16px}.ref{color:#777;font-size:14px}</style></head><body><main>${ref}${own}<p class="${lang ? 'en' : ''}" lang="en">${escapeHtml(said.en)}</p></main></body></html>`;
}

/** A payment page as a QR code, for the counter's screen. */
export function qrSvgOf(url: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240" width="240" height="240" role="img">${qrSvgGroup(url, 0, 0, 240, 'M')}</svg>`;
}
