import { Injectable, Logger, OnModuleDestroy, OnModuleInit, Optional } from '@nestjs/common';
import { createHmac, randomBytes } from 'crypto';
import { EntityService } from '../../foundation/entity/entity.service';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { MailService } from '../../foundation/mail/mail.service';
import { tryDelivery, type HookMessage } from '../../foundation/outbound/hook-delivery';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { BUSINESS_HOOK_EVENTS, BUSINESS_PARCEL_EVENTS, type BusinessHookEvent, type BusinessParcelEvent, type BusinessSystemCounts, type BusinessSystemView } from './business-hook.types';
import { BusinessParcelService } from './business-parcel.service';
import { BusinessService, type ActingMember } from './business.service';
import { CompanyKeyService } from './company-key.service';
import { InboundService } from './inbound.service';
import { DispatchService } from './dispatch.service';
import { PASSAGE_HOOK_EVENTS, type PassageKind } from './load-passage.types';
import { NotificationService } from './notification.service';
import { noticeOf, said } from './notice-words/say';
import { refused } from './notice-words/refuse';

/** How often waiting messages are sent. A system waiting on "picked up" wants seconds, not minutes. */
const DRAIN_MS = Number(process.env.GLOS_CALLBACK_DRAIN_MS ?? 15_000);
/** At most once a day a business is told its system is not taking our messages (round 10: "The company, once a day"). */
const TELL_EVERY_MS = 24 * 3_600_000;

/** Which of our events is which of the business's, and where the load is in it. */
/** A business's own parcels (2026-10-29): which of ours is which of its events. Every one carries the parcel's id. */
const PARCEL_TOPICS: ReadonlyArray<[string, BusinessParcelEvent]> = [
  [GlosEvent.Pudo.ParcelPaid, 'parcel.paid'],
  [GlosEvent.Pudo.ParcelAccepted, 'parcel.handed_in'],
  [GlosEvent.Pudo.ParcelReadyForPickup, 'parcel.ready'],
  [GlosEvent.Pudo.ParcelReleaseCodeReissued, 'parcel.ready'],
  [GlosEvent.Pudo.ParcelDelivered, 'parcel.collected'],
  [GlosEvent.Pudo.ParcelDisputed, 'parcel.disputed'],
  [GlosEvent.Pudo.ParcelVoided, 'parcel.called_off'],
  [GlosEvent.Pudo.ParcelLost, 'parcel.lost'],
  // 2026-11-06 — its plan made again expects it an hour or more after the time it was promised: said before that time comes.
  [GlosEvent.Pudo.ParcelExpectedLate, 'parcel.delayed'],
  // 2026-12-13 — refused at the counter it was booked at, with why: the booking stays open.
  [GlosEvent.Pudo.ParcelRefusedAtCounter, 'parcel.refused'],
];

const TOPICS: ReadonlyArray<[string, BusinessHookEvent, (p: Record<string, unknown>) => string | undefined]> = [
  // A carrier took it: claimed from the board, an accepted price, or an office's own driver.
  [GlosEvent.Pudo.LoadClaimed, 'load.taken', (p) => (p.kind === 'freight' ? String(p.ref ?? '') : undefined)],
  [GlosEvent.Pudo.FreightHandedBack, 'load.handed_back', (p) => String(p.freightId ?? '')],
  [GlosEvent.Pudo.FreightPickedUp, 'load.picked_up', (p) => String(p.freightId ?? '')],
  [GlosEvent.Pudo.FreightDeliveryFailed, 'load.delivery_failed', (p) => String(p.freightId ?? '')],
  // Refused at the door: what the business decided — or the 48 hours did — and the load the goods went back on.
  [GlosEvent.Pudo.FreightRefusalDecided, 'load.refusal_decided', (p) => String(p.freightId ?? '')],
  [GlosEvent.Pudo.FreightDelivered, 'load.delivered', (p) => String(p.freightId ?? '')],
  [GlosEvent.Pudo.FreightCancelled, 'load.cancelled', (p) => String(p.freightId ?? '')],
  [GlosEvent.Pudo.FreightClaimOpened, 'load.claim_opened', (p) => String(p.freightId ?? '')],
  [GlosEvent.Pudo.FreightClaimDecided, 'load.claim_decided', (p) => String(p.freightId ?? '')],
];

interface SystemSettings {
  entityId: string;
  url?: string;
  setAt?: string;
  secret: string;
  secretTurnedAt: string;
}

interface BusinessHookMessage extends HookMessage {
  entityId: string;
  /** When the last of its tries failed: what the once-a-day notice counts. */
  givenUpAt?: string;
}

/**
 * A BUSINESS'S OWN SYSTEM, TOLD OF ITS LOADS (the user, round 10: "Businesses first"; "Only what it sees in its app";
 * "The company, once a day").
 *
 * WHAT IT HEARS: a carrier took its load, gave it back, picked it up, could not hand it over, delivered it; it was
 * cancelled; a claim was opened on it, and decided. Nothing about money: a business's payments are between the parties
 * (rule-quotations-not-payments). Round 14: its driver said it is at a border post, has cleared it, or is at a hub.
 *
 * WHAT A MESSAGE CARRIES: the load exactly as the business's own Loads screen reads it (DispatchService.postedBy), and
 * nothing more — never a fleet's own price, never where a driver is.
 *
 * HOW: signed with the business's own secret (made when an owner first gives an address, shown once, turned by an
 * owner), tried eight times over about two days like a store's (hook-delivery.ts), and read back by the business: whether
 * each arrived, sent again, a test. When some are given up, the business is told in its bell and its owners by email —
 * at most once a day. Network staff see counts and send nothing in a business's name.
 */
@Injectable()
export class BusinessHookService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(BusinessHookService.name);
  private readonly settings = new PersistentMap<string, SystemSettings>('business-hook-settings');
  private readonly outbox = new PersistentMap<string, BusinessHookMessage>('business-hook-outbox');
  /** When each business was last told its system is down. */
  private readonly told = new PersistentMap<string, { at: string }>('business-hook-told');
  private timer?: ReturnType<typeof setInterval>;
  private draining = false;

  constructor(
    private readonly events: EventBus,
    private readonly dispatch: DispatchService,
    private readonly entities: EntityService,
    private readonly businesses: BusinessService,
    @Optional() private readonly notifications?: NotificationService,
    @Optional() private readonly mail?: MailService,
    @Optional() private readonly keyring?: CompanyKeyService,
    // Inbound, reading A: the business a load is coming in to hears each step of it too, as its Coming in reads it.
    @Optional() private readonly inbound?: InboundService,
    // A business's parcels (2026-10-29): what its system hears of them, as its Parcels screen reads them.
    @Optional() private readonly parcelRows?: BusinessParcelService,
  ) {}

  onModuleInit(): void {
    for (const [topic, event, freightOf] of TOPICS) {
      this.events.subscribe<Record<string, unknown>>(topic, (e) => {
        const freightId = freightOf(e.payload ?? {});
        if (freightId) this.relay(event, freightId);
      });
    }
    // Round 14 — at a border post, cleared it, at a hub: one of ours, three of its events, by what was said.
    this.events.subscribe<{ freightId?: string; passage?: { kind?: PassageKind } }>(GlosEvent.Pudo.FreightPassed, (e) => {
      const kind = e.payload?.passage?.kind;
      if (kind && PASSAGE_HOOK_EVENTS[kind] && e.payload?.freightId) this.relay(PASSAGE_HOOK_EVENTS[kind], String(e.payload.freightId), { passage: e.payload.passage });
    });
    // Round 15 — a seal on its load found broken on the road: told at once, with the seal.
    // Held by an authority on the road, as its driver said — and let go: who and where, since when.
    this.events.subscribe<{ freightId?: string; held?: unknown }>(GlosEvent.Pudo.FreightHeld, (e) => {
      if (e.payload?.freightId) this.relay('load.held', String(e.payload.freightId), { held: e.payload.held });
    });
    this.events.subscribe<{ freightId?: string; held?: unknown }>(GlosEvent.Pudo.FreightLetGo, (e) => {
      if (e.payload?.freightId) this.relay('load.let_go', String(e.payload.freightId), { held: e.payload.held });
    });
    this.events.subscribe<{ freightId?: string; seal?: unknown }>(GlosEvent.Pudo.FreightSealBroken, (e) => {
      if (e.payload?.freightId) this.relay('load.seal_broken', String(e.payload.freightId), { seal: e.payload.seal });
    });
    // Round 25 — its cold chain broken on the road: told at once, with the reading that broke it and when it was read.
    this.events.subscribe<{ freightId?: string; reading?: unknown }>(GlosEvent.Pudo.FreightTempBreach, (e) => {
      if (e.payload?.freightId) this.relay('load.cold_chain_broken', String(e.payload.freightId), { reading: e.payload.reading });
    });
    // Inbound, reading A: a load addressed to one of its receiving points — the first its system hears of it.
    this.events.subscribe<{ freightId?: string }>(GlosEvent.Pudo.InboundAddressed, (e) => {
      if (e.payload?.freightId) this.relayInbound('inbound.addressed', String(e.payload.freightId));
    });
    // D9 — what was still expected of a delivered load, closed by one of its people: its own system hears it too.
    this.events.subscribe<{ freightId?: string }>(GlosEvent.Pudo.InboundClosed, (e) => {
      if (e.payload?.freightId) this.relayInbound('inbound.closed', String(e.payload.freightId));
    });
    for (const [topic, event] of PARCEL_TOPICS) {
      this.events.subscribe<{ parcelId?: string; toDoor?: string }>(topic, (e) => {
        // Handed at its shop to the driver of its last leg (2026-10-29): on its way to its door, not collected.
        if (e.payload?.parcelId) this.relayParcel(event === 'parcel.collected' && e.payload.toDoor ? 'parcel.to_your_door' : event, String(e.payload.parcelId));
      });
    }
    this.events.subscribe<{ parcelId?: string }>(GlosEvent.Pudo.ParcelAtDoor, (e) => {
      if (e.payload?.parcelId) this.relayParcel('parcel.at_your_door', String(e.payload.parcelId));
    });
    this.timer = setInterval(() => void this.drain(), DRAIN_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /* ---------------------------------------------------------- what is sent -- */

  /** One event on one load, to each business whose load it is and that gave its system's address. */
  relay(event: BusinessHookEvent, freightId: string, also: Record<string, unknown> = {}): void {
    let f;
    try {
      f = this.dispatch.requireFreightPublic(freightId);
    } catch {
      return;
    }
    for (const did of new Set([f.postedByDid, f.shipperDid].filter((d): d is string => Boolean(d)))) {
      const entity = this.entities.byDid(did);
      if (!entity?.business) continue;
      // Exactly what its own Loads screen reads about this load.
      const load = this.dispatch.postedOne(did, freightId);
      if (load) this.enqueue(entity.entityId, event, { load, ...also });
    }
    this.relayInbound(`inbound.${event.slice('load.'.length)}`, freightId, also);
  }

  /** One step of a business's own parcel, to its system: exactly what its Parcels screen reads. A store's parcel: nothing. */
  relayParcel(event: BusinessParcelEvent, parcelId: string): void {
    const found = this.parcelRows?.rowFor(parcelId);
    if (found) this.enqueue(found.entityId, event, { parcel: found.row });
  }

  /**
   * INBOUND, READING A — one step of a load coming in, to the system of the business it is addressed to: exactly what its
   * Coming in reads (InboundService.rowOf), never the load's price. Not to a business that also sent it: its Loads hear it.
   */
  relayInbound(event: string, freightId: string, also: Record<string, unknown> = {}): void {
    if (!this.inbound) return;
    let f;
    try {
      f = this.dispatch.requireFreightPublic(freightId);
    } catch {
      return;
    }
    const receiver = f.receiver ? this.entities.find(f.receiver.entityId) : undefined;
    if (!receiver?.business || receiver.did === f.postedByDid || receiver.did === f.shipperDid) return;
    this.enqueue(receiver.entityId, event, { inbound: this.inbound.rowOf(f), ...also });
  }

  private enqueue(entityId: string, event: string, data: Record<string, unknown>, now: number = Date.now()): BusinessHookMessage | undefined {
    const s = this.settings.get(entityId);
    if (!s?.url) return undefined;
    const at = new Date(now).toISOString();
    const body = JSON.stringify({ event, data, at });
    const message: BusinessHookMessage = {
      id: `bh_${randomBytes(6).toString('hex')}`,
      entityId,
      url: s.url,
      event,
      signature: createHmac('sha256', s.secret).update(body).digest('hex'),
      body,
      at,
      state: 'pending',
      attempts: 0,
      nextTryAt: at,
    };
    this.outbox.set(message.id, message);
    return message;
  }

  /** Send what is due, then tell a business whose system has stopped taking them. Serial, and never throws. */
  async drain(now: number = Date.now()): Promise<{ sent: number; failed: number }> {
    if (this.draining) return { sent: 0, failed: 0 };
    this.draining = true;
    let sent = 0;
    let failed = 0;
    try {
      const due = [...this.outbox.values()].filter((m) => m.state === 'pending' && Date.parse(m.nextTryAt) <= now);
      for (const message of due) {
        const after = await tryDelivery(message, now);
        if (after.state === 'delivered') sent += 1;
        if (after.state === 'failed') {
          after.givenUpAt = new Date(now).toISOString();
          failed += 1;
        }
        this.outbox.set(after.id, after);
      }
      await this.tellWhenDown(now);
    } catch (err) {
      this.logger.warn(`business messages: ${(err as Error).message}`);
    } finally {
      this.draining = false;
    }
    return { sent, failed };
  }

  /**
   * ONCE A DAY AT MOST: a business with messages given up since it was last told hears it in its bell, and its owners
   * by email, with where to send them again (round 10: "The company, once a day").
   */
  async tellWhenDown(now: number = Date.now()): Promise<number> {
    const byBusiness = new Map<string, BusinessHookMessage[]>();
    for (const m of this.outbox.values()) {
      if (m.state !== 'failed' || !m.givenUpAt) continue;
      const last = this.told.get(m.entityId)?.at;
      if (last && m.givenUpAt <= last) continue;
      byBusiness.set(m.entityId, [...(byBusiness.get(m.entityId) ?? []), m]);
    }
    let told = 0;
    for (const [entityId, given] of byBusiness) {
      const last = this.told.get(entityId)?.at;
      if (last && now - Date.parse(last) < TELL_EVERY_MS) continue;
      const entity = this.entities.find(entityId);
      if (!entity?.business) continue;
      this.told.set(entityId, { at: new Date(now).toISOString() });
      told += 1;
      const since = given.map((m) => m.at).sort()[0];
      const count = given.length;
      try {
        await this.notifications?.notify(entity.did, {
          kind: 'system_down',
          ...noticeOf(said('businessHooks.down.title'), count === 1 ? said('businessHooks.down.one') : said('businessHooks.down.many', { count })),
          link: '/',
          data: { count, since },
        });
      } catch (err) {
        this.logger.warn(`system_down notice failed for ${entityId}: ${(err as Error).message}`);
      }
      for (const owner of this.businesses.ownerAddresses(entityId)) {
        void this.mail?.send('business-system-down', { address: owner.address, name: owner.name }, { business: entity.name, count, since });
      }
    }
    return told;
  }

  /* ----------------------------------------------------- what the business does -- */

  /** What its system is told, and what became of each message — any member reads it. */
  view(entityId: string, extra: { secret?: string } = {}): BusinessSystemView {
    const s = this.settings.get(entityId);
    return {
      ...(s?.url ? { url: s.url, setAt: s.setAt } : {}),
      hasSecret: Boolean(s?.secret),
      ...(s?.secretTurnedAt ? { secretTurnedAt: s.secretTurnedAt } : {}),
      ...extra,
      events: [...BUSINESS_HOOK_EVENTS, ...BUSINESS_PARCEL_EVENTS],
      messages: [...this.outbox.values()]
        .filter((m) => m.entityId === entityId)
        .sort((a, b) => b.at.localeCompare(a.at))
        .slice(0, 100)
        .map(({ id, event, at, state, attempts, nextTryAt, deliveredAt, lastError, resent, body }) => ({ id, event, at, state, attempts, nextTryAt, body, ...(deliveredAt ? { deliveredAt } : {}), ...(lastError ? { lastError } : {}), ...(resent ? { resent } : {}) })),
    };
  }

  /**
   * Where its system is told — an owner's act. The first address makes the business's signing secret, shown in this
   * answer and never again. Empty stops the messages; the secret stays, so giving an address again needs no new one.
   */
  setAddress(acting: ActingMember, raw: string, now: number = Date.now()): BusinessSystemView {
    this.businesses.requireOwner(acting);
    const entityId = acting.entity.entityId;
    const url = String(raw ?? '').trim();
    if (url && !/^https?:\/\/[^\s/]+/i.test(url)) throw refused('INVALID_INPUT', said('refuse.businessHooks.giveTheFullAddressOf'), { field: 'url' });
    const at = new Date(now).toISOString();
    const before = this.settings.get(entityId);
    const secret = before?.secret ?? newSecret();
    this.settings.set(entityId, { entityId, secret, secretTurnedAt: before?.secretTurnedAt ?? at, ...(url ? { url, setAt: at } : {}) });
    return this.view(entityId, before ? {} : { secret });
  }

  /** A new signing secret, shown in this answer and never again — an owner's act. Every message from now on is signed with it. */
  turnSecret(acting: ActingMember, now: number = Date.now()): BusinessSystemView {
    this.businesses.requireOwner(acting);
    const entityId = acting.entity.entityId;
    const before = this.settings.get(entityId);
    const secret = newSecret();
    this.settings.set(entityId, { ...(before ?? { entityId }), entityId, secret, secretTurnedAt: new Date(now).toISOString() });
    return this.view(entityId, { secret });
  }

  /** A message that says only that it is a test. A member who may act. */
  async test(acting: ActingMember): Promise<BusinessSystemView['messages'][number]> {
    this.requireMayAct(acting);
    const sent = this.enqueue(acting.entity.entityId, 'test', { message: 'A test message from SeeBuyGet. Verify its signature with your secret; then your system can read ours.' });
    if (!sent) throw refused('INVALID_STATE', said('refuse.businessHooks.giveYourSystemSAddress'));
    await this.drain();
    return this.messageView(acting.entity.entityId, sent.id);
  }

  /**
   * One sent again: the SAME message (its id, its body) to the address and with the secret the business has now, with
   * a fresh round of tries. A member who may act.
   */
  async resend(acting: ActingMember, messageId: string, now: number = Date.now()): Promise<BusinessSystemView['messages'][number]> {
    this.requireMayAct(acting);
    const entityId = acting.entity.entityId;
    const message = this.outbox.get(messageId);
    if (!message || message.entityId !== entityId) throw refused('NOT_FOUND', said('refuse.businessHooks.noSuchMessage'));
    const s = this.settings.get(entityId);
    if (!s?.url) throw refused('INVALID_STATE', said('refuse.businessHooks.giveYourSystemSAddress'));
    const again: BusinessHookMessage = {
      ...message,
      url: s.url,
      signature: createHmac('sha256', s.secret).update(message.body).digest('hex'),
      state: 'pending',
      attempts: 0,
      nextTryAt: new Date(now).toISOString(),
      resent: (message.resent ?? 0) + 1,
    };
    delete again.lastError;
    delete again.givenUpAt;
    this.outbox.set(again.id, again);
    await this.drain();
    return this.messageView(entityId, messageId);
  }

  /** For network staff: how its messages stand, counted. */
  counts(entityId: string): BusinessSystemCounts {
    const mine = [...this.outbox.values()].filter((m) => m.entityId === entityId);
    return {
      hasAddress: Boolean(this.settings.get(entityId)?.url),
      delivered: mine.filter((m) => m.state === 'delivered').length,
      waiting: mine.filter((m) => m.state === 'pending').length,
      givenUp: mine.filter((m) => m.state === 'failed').length,
      ...(this.keyring ? { keys: this.keyring.counts({ kind: 'business', id: entityId }) } : {}),
    };
  }

  private messageView(entityId: string, id: string): BusinessSystemView['messages'][number] {
    const found = this.view(entityId).messages.find((m) => m.id === id);
    if (!found) throw refused('NOT_FOUND', said('refuse.businessHooks.noSuchMessage'));
    return found;
  }

  private requireMayAct(acting: ActingMember): void {
    if (!this.businesses.mayAct(acting)) throw refused('FORBIDDEN', said('refuse.businessHooks.aViewerReadsAskSomebody'));
  }
}

function newSecret(): string {
  return `whsec_${randomBytes(24).toString('base64url')}`;
}
