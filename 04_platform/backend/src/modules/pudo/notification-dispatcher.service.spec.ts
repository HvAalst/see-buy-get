import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { NotificationService } from './notification.service';
import { NotificationDispatcher } from './notification-dispatcher.service';
import { OutboxPushSender } from './push-sender';
import type { ParcelService } from './parcel.service';
import type { PersonService } from './person.service';
import { signupGapOf, type AgentService } from './agent.service';
import type { AgentStatus } from './pudo.types';
import type { FleetService } from './fleet.service';
import type { ToteService } from './tote.service';
import type { MdpService } from './mdp.service';
import type { DispatchService } from './dispatch.service';
import type { UnclaimedService } from './unclaimed.service';
import type { VendorService } from './vendor.service';

type Geo = { lat: number; lng: number };

interface HarnessOpts {
  /** Shops mid-onboarding, keyed by did. MUTABLE: the dispatcher stamps its nudge onto these records. */
  signups?: Record<string, { status: AgentStatus; shopName?: string; kyc?: { idCopyRef?: string; tradingLicenceRef?: string; shopPhotoRefs?: string[] }; kycRejection?: { reason: string; at: string }; signupNudgedFor?: string }>;
  /** What the window-closing half of the shelf sweep found, so the final-notice cases can name it. */
  unclaimedSweep?: () => Array<{ parcelId: string }>;
  /** 2026-12-14 — what the silence step found: parcels whose receiver is warned, and those gone to the staff list. */
  endSilence?: () => { warned: Array<{ parcelId: string }>; ended: Array<{ parcelId: string }> };
  /** 2026-12-15 — the offers raised to stores this sweep (E7): a parcel nobody collected, offered back to the store that sent it. */
  offerReturns?: () => Array<{ offerId: string; parcelId: string; vendorId?: string; senderDid?: string; returnCost: number; holdingCost?: number; currency: string; expiresAt: string }>;
  // rule 1 + rule 4 (senderMobile picks the peer-send vs vendor copy)
  parcel?: { receiverPhoneHash?: string; senderPhoneHash?: string; vendorId?: string; binSlot?: string; destAgentDid?: string; destZone?: string; senderMobile?: string } | null;
  personByHash?: Record<string, { personDid: string }>;
  // agents: did → { shopName?, location? } (used by rule 1 shop name, rule 2 pickup geo, rule 3 dest check)
  agents?: Record<string, { shopName?: string; location?: Geo }>;
  // rule 2
  totes?: Record<string, { code: string; locationId: string; destinationLabel?: string; toHubId?: string }>;
  activeDrivers?: Array<{ driverDid: string; location?: Geo; lastLocatedAt?: string }>;
  /** FP8 — drivers past the 13-hour shift limit, who may not be offered anything. */
  overHours?: string[];
  /** 2026-12-07 — drivers kept off the road (an ID hold, a staff stop, a lapsed paper), who take on nothing new. */
  offRoad?: string[];
  mdps?: Record<string, { location: Geo; did?: string; coming?: Array<Record<string, unknown>> }>;
  // rule 5 — which drivers' vehicles can carry the posted freight (default: all)
  canCarry?: (driverDid: string) => boolean;
  // rules 2 + 5 — whose DECLARED WORK (a road, or a radius) covers the pickup (default: all, as no
  // declaration does)
  heading?: (driverDid: string) => boolean;
  // the uncollected sweep — what is sitting on destination shelves right now
  onShelf?: unknown[];
  // what the dispatcher said to stores' systems, as [vendorId, event, payload]
  vendorCalls?: unknown[][];
  /** 2026-11-06 — closed bags standing at their shops, for the sweep that offers long-waiting ones further away. */
  waitingBags?: Array<Record<string, unknown>>;
  /** …and the offer dispatch makes one driver for one of them (null: it cannot be theirs). */
  offerBagTo?: (driverDid: string, code: string) => unknown;
  /** 2026-11-23 — whether a driver may carry a bag across a road route, and its arrival country (default: may, crosses none). */
  roadBag?: (driverDid: string, code: string) => { may: boolean; to?: string };
  // rule 2c — the single best load near a moving driver, and what they are already deciding
  offerNear?: () => unknown | null;
  activeOffers?: () => unknown[];
  /** 2026-11-05 — the store an order came from, and which orders were rated already. */
  merchants?: { storeOf: (p: { vendorId?: string }) => { vendorId: string; name: string } | undefined; forParcel: (id: string) => unknown };
}

/** Build a dispatcher over a real EventBus + NotificationService, with fake domain lookups. */
function harness(opts: HarnessOpts) {
  const events = new EventBus();
  const outbox = new OutboxPushSender();
  const notifications = new NotificationService(outbox);

  const parcels = {
    get: (id: string) => {
      if (!opts.parcel) throw new Error(`no such parcel ${id}`);
      return opts.parcel;
    },
    // The uncollected sweep reads the shelf rather than reacting to an event — there IS no event when
    // nothing happens, which is the whole reason nobody was being told.
    list: () => opts.onShelf ?? [],
    // No account is named for any parcel here: each side is found by the number it was addressed to.
    receiverOf: (p: { receiverPhoneHash?: string }) => ({ hash: p.receiverPhoneHash }),
    senderOf: (p: { senderPhoneHash?: string }) => ({ hash: p.senderPhoneHash }),
    // What a day of holding costs is the parcel service's to say: the rate fixed on the parcel, in its shop's money.
    holdingTermsOf: (p: { holdingFeePerDay?: number }) => ({ perDay: p.holdingFeePerDay ?? 0.1, currency: 'KES' }),
    // …and nobody's account was moved without its PIN: every code is shown to whoever it belongs to.
    codeHeldUntil: () => undefined,
    // 2026-12-18 — what waiting costs at its shop: the parcel says so here (a real one asks ParcelService.waitingOf); none, nothing said.
    waitingOf: (p: { waiting?: unknown }) => p.waiting,
  } as unknown as ParcelService;
  const persons = { findByHash: (hash: string) => opts.personByHash?.[hash] } as unknown as PersonService;
  const agents = {
    get: (did: string) => {
      const a = opts.agents?.[did];
      if (!a) throw new Error('no such agent');
      return a;
    },
    // Onboarding: the dispatcher reads the shop RECORD (and writes its nudge stamp onto it), so the fake
    // hands back the same mutable object the test holds — a copy would hide the stamp that stops a repeat.
    find: (did: string) => opts.signups?.[did],
    unfinished: () =>
      Object.entries(opts.signups ?? {})
        .filter(([, a]) => a.status === 'DRAFT' || a.status === 'APPROVED_UNFUNDED')
        .map(([did, a]) => ({ did, told: Boolean(a.signupNudgedFor) && a.signupNudgedFor === signupGapOf(a) })),
  } as unknown as AgentService;
  const fleet = {
    list: (_filter: { status?: string } = {}) => opts.activeDrivers ?? [],
    // FP8 — nobody is over the shift limit unless a test says so.
    overHours: (driverDid: string) => (opts.overHours ?? []).includes(driverDid),
    // …and everybody may take on new work unless a test keeps them off the road.
    takesNew: (driverDid: string) => !(opts.offRoad ?? []).includes(driverDid),
  } as unknown as FleetService;
  const totes = {
    byCodeMaybe: (code: string) => opts.totes?.[code],
    list: () => opts.waitingBags ?? [],
    markOfferedWide: (code: string, at: string) => {
      const bag = (opts.waitingBags ?? []).find((t) => t.code === code);
      if (bag) bag.offeredWideAt = at;
      return bag;
    },
  } as unknown as ToteService;
  const mdps = {
    require: (id: string) => {
      const m = opts.mdps?.[id];
      if (!m) throw new Error('no such mdp');
      return m;
    },
    find: (id: string) => opts.mdps?.[id],
    comingTo: (id: string) => ({ mdpId: id, items: opts.mdps?.[id]?.coming ?? [] }),
  } as unknown as MdpService;
  const dispatch = {
    freightCarryableByDriver: (_freightId: string, driverDid: string) => (opts.canCarry ? opts.canCarry(driverDid) : true),
    worksNear: (driverDid: string) => (opts.heading ? opts.heading(driverDid) : true),
    // Dispatch owns "what can a load's location BE" (shop, hub, or a vendor's own dock), so the dispatcher
    // asks it rather than resolving twice. The fake answers for the two kinds these rules exercise.
    pickupPlace: (id: string) => {
      const agent = opts.agents?.[id];
      if (agent?.location) return { loc: agent.location, label: agent.shopName ?? id };
      const mdp = opts.mdps?.[id];
      return mdp ? { loc: mdp.location, label: id } : null;
    },
    offerNear: () => (opts.offerNear ? opts.offerNear() : null),
    // A bag offered to a driver near it, as it closes: this one unless a test says otherwise (null: it cannot be theirs).
    offerBagTo: (driverDid: string, code: string) =>
      opts.offerBagTo
        ? opts.offerBagTo(driverDid, code)
        : { offerId: `ofr-${driverDid}`, driverDid, kind: 'tote', ref: code, pickupLabel: 'The shop', destLabel: opts.totes?.[code]?.destinationLabel ?? 'the next stop', weightKg: 4, collectMin: 2, deliverMin: 6, minutesAway: 2, earn: 80 },
    roadBagFor: (driverDid: string, code: string) => (opts.roadBag ? opts.roadBag(driverDid, code) : { may: true }),
    // What scanning a bag aboard pays this driver, and in what money — their own company's.
    driverPayTerms: () => ({ bagLoadPay: 0.5, currency: 'KES' }),
    activeOffersFor: () => (opts.activeOffers ? opts.activeOffers() : []),
    mintDeclineToken: () => 'decline-token',
  } as unknown as DispatchService;

  // The window-closing half of the shelf sweep, stubbed: these cases are about who gets TOLD what, and a
  // real UnclaimedService would drag a shelf, a wallet and a return book into every one of them.
  const unclaimed = {
    sweep: () => (opts.unclaimedSweep ? opts.unclaimedSweep() : []),
    ...(opts.endSilence ? { endSilence: opts.endSilence } : {}),
    ...(opts.offerReturns ? { offerReturns: opts.offerReturns } : {}),
  } as unknown as UnclaimedService;
  const vendors = {
    // 2026-12-15 — a store, as the offer notice reads it: its own sign-in, or its business's.
    get: (vendorId: string) => ({ vendorId, did: `did:vendor:${vendorId}`, ...(vendorId === 'v-biz' ? { business: { did: 'did:business:1' } } : {}) }),
    notify: (...call: unknown[]) => {
      opts.vendorCalls?.push(call);
      return null;
    },
  } as unknown as VendorService;

  const dispatcher = new NotificationDispatcher(events, notifications, parcels, persons, agents, fleet, totes, mdps, dispatch, unclaimed, vendors, undefined, undefined, opts.merchants as never);
  dispatcher.onModuleInit();
  return { events, notifications, outbox, dispatcher };
}

/*
 * 2026-11-05 — A STORE'S ORDER COLLECTED: its receiver is asked, once, on the bell, how it was. The rating had been in
 * the Send app since October, and nobody was asked to give one.
 */
describe('NotificationDispatcher — a store order collected: its receiver is asked how it was', () => {
  const rated = new Set<string>();
  const merchants = {
    storeOf: (p: { vendorId?: string }) => (p.vendorId ? { vendorId: p.vendorId, name: 'Nairobi Threads' } : undefined),
    forParcel: (id: string) => (rated.has(id) ? { id: 'mrt_1' } : undefined),
  };
  const order = (over: Record<string, unknown> = {}) =>
    harness({
      parcel: { parcelId: 'PUD-9', status: 'Delivered', vendorId: 'ven_1', receiverPhoneHash: 'hash-rx', ...over } as never,
      personByHash: { 'hash-rx': { personDid: 'did:person:rx' } },
      merchants,
    });

  it('asks the receiver, naming the store, one tap from the stars', async () => {
    const { events, notifications } = order();
    await events.publish(GlosEvent.Pudo.ParcelDelivered, { parcelId: 'PUD-9' });
    const inbox = notifications.inboxFor('did:person:rx');
    expect(inbox).toHaveLength(1);
    expect(inbox[0]).toMatchObject({ kind: 'store_rate', title: 'How was your order from Nairobi Threads?', link: '/?parcel=PUD-9' });
  });

  it('asks once: the same order delivered twice is one notice', async () => {
    const { events, notifications } = order();
    await events.publish(GlosEvent.Pudo.ParcelDelivered, { parcelId: 'PUD-9' });
    await events.publish(GlosEvent.Pudo.ParcelDelivered, { parcelId: 'PUD-9' });
    expect(notifications.inboxFor('did:person:rx').filter((n) => n.kind === 'store_rate')).toHaveLength(1);
  });

  it('asks nothing of a peer send, an order already rated, one gone to a business door, or a receiver with no account', async () => {
    const peer = order({ vendorId: undefined });
    await peer.events.publish(GlosEvent.Pudo.ParcelDelivered, { parcelId: 'PUD-9' });
    expect(peer.notifications.inboxFor('did:person:rx')).toHaveLength(0);

    rated.add('PUD-9');
    const done = order();
    await done.events.publish(GlosEvent.Pudo.ParcelDelivered, { parcelId: 'PUD-9' });
    expect(done.notifications.inboxFor('did:person:rx')).toHaveLength(0);
    rated.delete('PUD-9');

    const door = order();
    await door.events.publish(GlosEvent.Pudo.ParcelDelivered, { parcelId: 'PUD-9', toDoor: 'BDR-1' });
    expect(door.notifications.inboxFor('did:person:rx')).toHaveLength(0);

    const stranger = order({ receiverPhoneHash: 'hash-nobody' });
    await stranger.events.publish(GlosEvent.Pudo.ParcelDelivered, { parcelId: 'PUD-9' });
    expect(stranger.notifications.inboxFor('did:person:rx')).toHaveLength(0);
  });

  it('asks nothing before the order is delivered', async () => {
    const early = order({ status: 'Ready' });
    await early.events.publish(GlosEvent.Pudo.ParcelDelivered, { parcelId: 'PUD-9' });
    expect(early.notifications.inboxFor('did:person:rx')).toHaveLength(0);
  });
});

describe('NotificationDispatcher — rule 1: buyer "parcel arrived" (N2)', () => {
  it('notifies the receiver with the shop name when the parcel is ready', async () => {
    const { events, notifications } = harness({
      parcel: { receiverPhoneHash: 'hash-rx', destAgentDid: 'did:agent:9', destZone: 'Westlands' },
      personByHash: { 'hash-rx': { personDid: 'did:person:rx' } },
      agents: { 'did:agent:9': { shopName: 'Mama Njeri Shop' } },
    });
    await events.publish(GlosEvent.Pudo.ParcelReadyForPickup, { parcelId: 'P1' });
    const inbox = notifications.inboxFor('did:person:rx');
    expect(inbox).toHaveLength(1);
    expect(inbox[0]).toMatchObject({ kind: 'parcel_ready', title: 'Your parcel has arrived' });
    expect(inbox[0].body).toBe('Ready to collect at Mama Njeri Shop.');
  });

  it('falls back to the destination zone when the shop name is unavailable', async () => {
    const { events, notifications } = harness({
      parcel: { receiverPhoneHash: 'hash-rx', destAgentDid: 'did:agent:unknown', destZone: 'Westlands' },
      personByHash: { 'hash-rx': { personDid: 'did:person:rx' } },
      agents: {},
    });
    await events.publish(GlosEvent.Pudo.ParcelReadyForPickup, { parcelId: 'P1' });
    expect(notifications.inboxFor('did:person:rx')[0].body).toBe('Ready to collect at Westlands.');
  });

  it('does nothing when the parcel has no receiver / the receiver has no account', async () => {
    const noReceiver = harness({ parcel: { destAgentDid: 'did:agent:9', destZone: 'Westlands' }, personByHash: {} });
    await noReceiver.events.publish(GlosEvent.Pudo.ParcelReadyForPickup, { parcelId: 'P1' });
    expect(noReceiver.notifications.inboxFor('did:person:rx')).toHaveLength(0);

    const noAccount = harness({
      parcel: { receiverPhoneHash: 'hash-rx', destAgentDid: 'did:agent:9', destZone: 'Westlands' },
      personByHash: {},
    });
    await noAccount.events.publish(GlosEvent.Pudo.ParcelReadyForPickup, { parcelId: 'P1' });
    expect(noAccount.notifications.inboxFor('did:person:rx')).toHaveLength(0);
  });

  it('swallows a missing-parcel lookup without throwing back into the bus', async () => {
    const { events } = harness({ parcel: null });
    await expect(events.publish(GlosEvent.Pudo.ParcelReadyForPickup, { parcelId: 'gone' })).resolves.toBeDefined();
    expect(events.getDeadLetters()).toHaveLength(0);
  });
});

describe('NotificationDispatcher — rule 2: driver "load near you" (N3)', () => {
  const at = (lat: number, lng: number): Geo => ({ lat, lng });
  const freshTs = () => new Date().toISOString();
  const staleTs = () => new Date(Date.now() - 60 * 60 * 1000).toISOString(); // 1h old — past the 30-min window
  /** A driver with a live (fresh) fix by default; pass lastLocatedAt to override. */
  const D = (driverDid: string, location?: Geo, lastLocatedAt: string | undefined = freshTs()) => ({ driverDid, location, lastLocatedAt });

  it('pings only the ACTIVE drivers within range of the tote pickup, by live position', async () => {
    const { events, notifications } = harness({
      totes: { 'BAG-1': { code: 'BAG-1', locationId: 'did:agent:pickup', destinationLabel: 'Kisumu' } },
      agents: { 'did:agent:pickup': { location: at(0, 0) } },
      activeDrivers: [
        D('d-near', at(0, 0.01)), // ~1.1 km — within 8 km
        D('d-far', at(5, 5)), // ~785 km — out of range
        D('d-nogps', undefined), // no live position — cannot be "near"
      ],
    });
    await events.publish(GlosEvent.Pudo.ToteAvailable, { code: 'BAG-1' });

    const near = notifications.inboxFor('d-near');
    expect(near).toHaveLength(1);
    // 2026-12-31 — the notice is the offer: where to, what they earn, and that one card in one tap.
    expect(near[0]).toMatchObject({ kind: 'load_nearby', title: 'Bag to Kisumu · you earn KES 80.00', link: '/?offer=ofr-d-near' });
    expect(near[0].body).toBe('+2 min to collect · +6 min to drop\n4 kg · waiting at The shop');
    expect(notifications.inboxFor('d-far')).toHaveLength(0);
    expect(notifications.inboxFor('d-nogps')).toHaveLength(0);
  });

  it('a vehicle in Romania silent for 15 minutes: the driver opens their Home; the office is told where it was last heard', async () => {
    // 2026-11-24 — the owner's brief, feature 4: "an immediate dispatcher & driver alert if last_ping_at exceeds 15 minutes".
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.TelematicsSignalLost, { session: { sessionId: 'tel_1', driverDid: 'did:drv', fleetDid: 'did:fleet', plate: 'NL-12-AB' }, minutes: 16, lastPoint: { lat: 46.18661, lng: 21.31227 } });
    expect(notifications.inboxFor('did:drv')[0]).toMatchObject({ kind: 'telematics_signal_lost', title: 'Your position has not reached us for 16 minutes', link: '/?go=home' });
    const office = notifications.inboxFor('did:fleet')[0];
    expect(office).toMatchObject({ kind: 'telematics_signal_lost', title: 'NL-12-AB: no position for 16 minutes in Romania' });
    expect(office.body).toMatch(/Last heard at 46\.18661, 21\.31227/);
  });

  it('a UIT running out within a day: the sender opens the load to give a new one; the driver and the office are told', async () => {
    // 2026-11-24 — the owner's brief, feature 2: "an alert notification to both the Sender and Assigned Carrier/Dispatcher".
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.FiscalCodeExpiring, { freightId: 'frt_9', code: 'FRT-9', key: 'RO:RO123456', country: 'RO', kind: 'UIT', fiscalCode: 'RO123456', expiresAt: '2026-11-27T21:59:59.999Z', expired: false, senderDid: 'did:biz', driverDid: 'did:drv', fleetDid: 'did:fleet' });
    const sender = notifications.inboxFor('did:biz');
    expect(sender).toHaveLength(1);
    expect(sender[0]).toMatchObject({ kind: 'fiscal_code_expiring', title: 'Load FRT-9: its UIT code for Romania runs out within a day', link: '/?load=frt_9' });
    expect(sender[0].body).toMatch(/UIT RO123456 runs out at 27 Nov, 23:59 \(Romania’s time\)\. Give a new one on the load/);
    expect(notifications.inboxFor('did:drv')[0]).toMatchObject({ link: '/?go=loads&load=frt_9' });
    expect(notifications.inboxFor('did:fleet')).toHaveLength(1);
  });

  it('a bag on a road route: told only to the drivers of the route’s fleet, opened where its whole load is', async () => {
    // 2026-11-23 — the Netherlands–Bulgaria plan, step 3c: only the route fleet's drivers carry such a bag; a bell to anybody else
    // would lead to a refusal.
    const { events, notifications } = harness({
      totes: { 'BAG-R': { code: 'BAG-R', locationId: 'did:agent:pickup', destinationLabel: 'Sofia Central Hub' } },
      agents: { 'did:agent:pickup': { location: at(0, 0) } },
      activeDrivers: [D('d-route', at(0, 0.01)), D('d-other', at(0, 0.01))],
      roadBag: (driverDid) => ({ may: driverDid === 'd-route', to: 'BG' }),
    });
    await events.publish(GlosEvent.Pudo.ToteAvailable, { code: 'BAG-R' });

    expect(notifications.inboxFor('d-other')).toHaveLength(0);
    expect(notifications.inboxFor('d-route')).toHaveLength(1);
    expect(notifications.inboxFor('d-route')[0].link).toBe('/?go=home');
  });

  it('does not ping a driver who is past the shift limit and could not take the load anyway', async () => {
    /*
     * FP8, and the half that was missing. `suggestWork` returns nothing to a driver over 13 hours, the
     * board marks the row and the claim refuses it — but this path checked none of that, so the one
     * channel that reaches a driver who is NOT looking at the app was the one still offering them work.
     * A lock-screen nudge toward a load they would be turned away from, sent to the very person the
     * limit exists to protect.
     */
    const { events, notifications } = harness({
      totes: { 'BAG-9': { code: 'BAG-9', locationId: 'did:agent:pickup', destinationLabel: 'Kisumu' } },
      agents: { 'did:agent:pickup': { location: at(0, 0) } },
      activeDrivers: [D('d-rested', at(0, 0.01)), D('d-tired', at(0, 0.01))],
      overHours: ['d-tired'],
    });
    await events.publish(GlosEvent.Pudo.ToteAvailable, { code: 'BAG-9' });

    expect(notifications.inboxFor('d-rested')).toHaveLength(1);
    expect(notifications.inboxFor('d-tired')).toHaveLength(0);
  });

  it('does not ping a driver kept off the road (an ID hold, a staff stop, a lapsed paper) — every door would refuse them', async () => {
    // 2026-12-07 — the same mirror rule as FP8: what refuses a load must not advertise it.
    const { events, notifications } = harness({
      totes: { 'BAG-10': { code: 'BAG-10', locationId: 'did:agent:pickup', destinationLabel: 'Kisumu' } },
      agents: { 'did:agent:pickup': { location: at(0, 0) } },
      activeDrivers: [D('d-free', at(0, 0.01)), D('d-held', at(0, 0.01))],
      offRoad: ['d-held'],
    });
    await events.publish(GlosEvent.Pudo.ToteAvailable, { code: 'BAG-10' });

    expect(notifications.inboxFor('d-free')).toHaveLength(1);
    expect(notifications.inboxFor('d-held')).toHaveLength(0);
  });

  it('excludes a driver whose GPS is STALE or has no timestamp, even if the last point was near', async () => {
    const { events, notifications } = harness({
      totes: { 'BAG-5': { code: 'BAG-5', locationId: 'did:agent:pickup' } },
      agents: { 'did:agent:pickup': { location: at(0, 0) } },
      activeDrivers: [
        D('d-fresh', at(0, 0.01)), // fresh + near → notified
        D('d-stale', at(0, 0.01), staleTs()), // near but a 1h-old fix → not "near you now"
        { driverDid: 'd-nots', location: at(0, 0.01) }, // near but never timestamped → excluded (fail-safe)
      ],
    });
    await events.publish(GlosEvent.Pudo.ToteAvailable, { code: 'BAG-5' });
    expect(notifications.inboxFor('d-fresh')).toHaveLength(1);
    expect(notifications.inboxFor('d-stale')).toHaveLength(0);
    expect(notifications.inboxFor('d-nots')).toHaveLength(0);
  });

  it('resolves the pickup geo from an MDP-origin tote too', async () => {
    const { events, notifications } = harness({
      totes: { 'BAG-2': { code: 'BAG-2', locationId: 'mdp-1' } },
      mdps: { 'mdp-1': { location: at(0, 0) } },
      activeDrivers: [D('d-near', at(0, 0.02))],
    });
    await events.publish(GlosEvent.Pudo.ToteAvailable, { code: 'BAG-2' });
    expect(notifications.inboxFor('d-near')).toHaveLength(1);
    expect(notifications.inboxFor('d-near')[0].link).toBe('/?offer=ofr-d-near');
  });

  it('does not ping whoever could not take it: no room aboard, a pause, below what they asked to be woken for (2026-12-31)', async () => {
    const { events, notifications } = harness({
      totes: { 'BAG-8': { code: 'BAG-8', locationId: 'did:agent:pickup', destinationLabel: 'Kisumu' } },
      agents: { 'did:agent:pickup': { location: at(0, 0) } },
      activeDrivers: [D('d-room', at(0, 0.01)), D('d-full', at(0, 0.01))],
      offerBagTo: (did, code) => (did === 'd-full' ? null : { offerId: 'ofr-1', kind: 'tote', ref: code, pickupLabel: 'The shop', destLabel: 'Kisumu', weightKg: 4, minutesAway: 2, earn: 80 }),
      // The same bag, as the best load near them when they move on: they were asked about it already.
      offerNear: () => ({ offerId: 'ofr-1', kind: 'tote', ref: 'BAG-8', pickupLabel: 'The shop', destLabel: 'Kisumu', weightKg: 4, minutesAway: 2, earn: 80 }),
    });
    await events.publish(GlosEvent.Pudo.ToteAvailable, { code: 'BAG-8' });
    await events.publish(GlosEvent.Pudo.DriverMoved, { driverDid: 'd-room', location: at(0, 0.05) });
    expect(notifications.inboxFor('d-room')).toHaveLength(1);
    expect(notifications.inboxFor('d-full')).toHaveLength(0);
  });

  it('does nothing when the tote is unknown or its origin has no fixed geo', async () => {
    const unknownTote = harness({ totes: {}, activeDrivers: [D('d', at(0, 0))] });
    await unknownTote.events.publish(GlosEvent.Pudo.ToteAvailable, { code: 'ghost' });
    expect(unknownTote.notifications.inboxFor('d')).toHaveLength(0);

    const onBus = harness({
      totes: { 'BAG-3': { code: 'BAG-3', locationId: 'bus:badge-1' } }, // neither agent nor mdp
      activeDrivers: [D('d', at(0, 0))],
    });
    await onBus.events.publish(GlosEvent.Pudo.ToteAvailable, { code: 'BAG-3' });
    expect(onBus.notifications.inboxFor('d')).toHaveLength(0);
  });

  it('leaves out a driver whose DECLARED leg runs the other way', async () => {
    const { events, notifications } = harness({
      totes: { 'BAG-7': { code: 'BAG-7', locationId: 'did:agent:pickup', destinationLabel: 'Addis' } },
      agents: { 'did:agent:pickup': { location: at(0, 0) } },
      activeDrivers: [D('d-northbound', at(0, 0.01)), D('d-southbound', at(0, 0.01))],
      heading: (did) => did === 'd-northbound', // the other one said they are going the other way
    });
    await events.publish(GlosEvent.Pudo.ToteAvailable, { code: 'BAG-7' });
    // Both are equally NEAR. Near was only ever half the question.
    expect(notifications.inboxFor('d-northbound')).toHaveLength(1);
    expect(notifications.inboxFor('d-southbound')).toHaveLength(0);
  });

  it('asks the SHOP to close its own bag, in the words that fit the reason', async () => {
    const shop = () => harness({ agents: { 'did:agent:shop': { shopName: 'Mama Njeri Shop' } } });

    const full = shop();
    await full.events.publish(GlosEvent.Pudo.ToteNeedsSeal, { code: 'BAG-9', agentDid: 'did:agent:shop', reason: 'full', destination: 'Kisumu' });
    const inbox = full.notifications.inboxFor('did:agent:shop');
    expect(inbox).toHaveLength(1);
    expect(inbox[0]).toMatchObject({ kind: 'bag_ready_to_close', title: 'A bag is full' });
    expect(inbox[0].body).toBe('Bag BAG-9 for Kisumu is full. Close it so a driver can take it.');

    // The aged nudge is a warning, not good news — and must not be swallowed by the "it is full" one.
    const aged = shop();
    await aged.events.publish(GlosEvent.Pudo.ToteNeedsSeal, { code: 'BAG-9', agentDid: 'did:agent:shop', reason: 'max_wait' });
    const agedRow = aged.notifications.inboxFor('did:agent:shop')[0];
    expect(agedRow).toMatchObject({ title: 'A bag has been waiting' });
    expect(agedRow.body).toContain('Close it');
  });

  it('interrupts a MOVING driver with one load, all of it decidable from the banner', async () => {
    const offer = { offerId: 'ofr_1', kind: 'tote', ref: 'BAG-9', pickupLabel: 'Mama Njeri Shop', destLabel: 'Addis', weightKg: 12, detourKm: 2, minutesAway: 6, earn: 3.68, collectMin: 4, deliverMin: 11 };
    const { events, notifications } = harness({ offerNear: () => offer });

    await events.publish(GlosEvent.Pudo.DriverMoved, { driverDid: 'd-1', location: at(0, 0) });
    const inbox = notifications.inboxFor('d-1');
    expect(inbox).toHaveLength(1);
    // The three things a driver decides on at the wheel, in that order: what it pays, what it costs them to
    // go and get it, and what carrying it then costs on top. Kilometres are an abstraction here — minutes
    // are what a driver spends and the only unit they can justify to a bus full of passengers.
    expect(inbox[0].title).toBe('Bag to Addis · you earn KES 3.68');
    expect(inbox[0].body).toContain('+4 min to collect · +11 min to drop');
    expect(inbox[0].body).toContain('12 kg · waiting at Mama Njeri Shop');
    expect(inbox[0].link).toBe('/?offer=ofr_1'); // one tap → that one card
    expect(inbox[0].data).toMatchObject({ offerId: 'ofr_1', declineToken: 'decline-token' });
  });

  it('keeps quiet: a parked phone, a second load inside the cooldown, one already being decided, and one already refused', async () => {
    const offer = { offerId: 'ofr_1', kind: 'tote', ref: 'BAG-9', pickupLabel: 'Shop', destLabel: 'Addis', weightKg: 12, detourKm: 2, minutesAway: 6 };

    // A GPS that jitters where it stands is not movement.
    const parked = harness({ offerNear: () => offer });
    await parked.events.publish(GlosEvent.Pudo.DriverMoved, { driverDid: 'd', location: at(0, 0) });
    await parked.events.publish(GlosEvent.Pudo.DriverMoved, { driverDid: 'd', location: at(0, 0.0005) }); // ~55 m
    expect(parked.notifications.inboxFor('d')).toHaveLength(1); // the first fix asked; the jitter did not

    // Driving on, a SECOND load inside the cooldown waits its turn.
    const second = { ...offer, offerId: 'ofr_2', ref: 'BAG-10' };
    let next: unknown = offer;
    const moving = harness({ offerNear: () => next });
    await moving.events.publish(GlosEvent.Pudo.DriverMoved, { driverDid: 'd', location: at(0, 0) });
    next = second;
    await moving.events.publish(GlosEvent.Pudo.DriverMoved, { driverDid: 'd', location: at(0, 0.05) }); // ~5 km on
    expect(moving.notifications.inboxFor('d')).toHaveLength(1);

    // An unanswered offer is an open question — do not ask another.
    const busy = harness({ offerNear: () => offer, activeOffers: () => [offer] });
    await busy.events.publish(GlosEvent.Pudo.DriverMoved, { driverDid: 'd', location: at(0, 0) });
    expect(busy.notifications.inboxFor('d')).toHaveLength(0);

    // Nothing near, nothing said.
    const quiet = harness({ offerNear: () => null });
    await quiet.events.publish(GlosEvent.Pudo.DriverMoved, { driverDid: 'd', location: at(0, 0) });
    expect(quiet.notifications.inboxFor('d')).toHaveLength(0);
    expect(quiet.events.getDeadLetters()).toHaveLength(0);
  });

  it('says nothing when the bag is not sitting at a real PUDO', async () => {
    const hub = harness({ agents: {} });
    await hub.events.publish(GlosEvent.Pudo.ToteNeedsSeal, { code: 'BAG-9', agentDid: 'mdp-1', reason: 'full' });
    expect(hub.notifications.inboxFor('mdp-1')).toHaveLength(0);
    expect(hub.events.getDeadLetters()).toHaveLength(0);
  });

  it('caps the fan-out to the nearest N drivers', async () => {
    const drivers = Array.from({ length: 20 }, (_, i) => D(`d${i}`, at(0, 0.001 * (i + 1))));
    const { events, notifications } = harness({
      totes: { 'BAG-4': { code: 'BAG-4', locationId: 'did:agent:pickup' } },
      agents: { 'did:agent:pickup': { location: at(0, 0) } },
      activeDrivers: drivers,
    });
    await events.publish(GlosEvent.Pudo.ToteAvailable, { code: 'BAG-4' });
    const notified = drivers.filter((d) => notifications.inboxFor(d.driverDid).length > 0);
    expect(notified.length).toBe(12); // NEARBY_DRIVER_CAP
    // the nearest are the ones kept
    expect(notifications.inboxFor('d0')).toHaveLength(1);
    expect(notifications.inboxFor('d19')).toHaveLength(0);
  });
});

describe('NotificationDispatcher — rule 3: PUDO agent "bus inbound" (N3)', () => {
  it('tells the destination PUDO agent when a bag is bound for them', async () => {
    const { events, notifications } = harness({ agents: { 'did:agent:dest': { shopName: 'Dest Shop' } } });
    await events.publish(GlosEvent.Pudo.BagLoaded, { destinationNodeId: 'did:agent:dest', parcels: 3, code: 'BAG-9' });
    const inbox = notifications.inboxFor('did:agent:dest');
    expect(inbox).toHaveLength(1);
    expect(inbox[0]).toMatchObject({ kind: 'bus_inbound', title: 'A bus is inbound' });
    expect(inbox[0].body).toBe('A bus with 3 parcels is on its way to you.');
  });

  it('uses the singular for one parcel', async () => {
    const { events, notifications } = harness({ agents: { 'did:agent:dest': {} } });
    await events.publish(GlosEvent.Pudo.BagLoaded, { destinationNodeId: 'did:agent:dest', parcels: 1 });
    expect(notifications.inboxFor('did:agent:dest')[0].body).toBe('A bus with 1 parcel is on its way to you.');
  });

  it('tells a HUB that a bag is on its way: once for all of them while it is unread, and it is over when they are in (2026-12-31)', async () => {
    const aboard = (code: string, more: Record<string, unknown> = {}) => ({ code, status: 'in_transit', parcels: 2, fromPlace: 'Bij Bakker', driver: 'Daan', ...more });
    const hub = { did: 'did:hub:1', location: { lat: 0, lng: 0 }, coming: [aboard('BAG-1'), aboard('BAG-W', { status: 'available' }), aboard('BAG-N', { leftAboard: { why: 'x', at: 'y' } })] };
    const { events, notifications, outbox } = harness({ agents: {}, mdps: { 'mdp-1': hub }, totes: { 'BAG-1': { code: 'BAG-1', locationId: 'bus:1' } } });
    notifications.subscribe('did:hub:1', 'mdp', { endpoint: 'https://push.example/1', keys: { p256dh: 'p', auth: 'a' } } as never);
    await events.publish(GlosEvent.Pudo.BagLoaded, { destinationNodeId: 'mdp-1', parcels: 2, code: 'BAG-1' });
    expect(notifications.inboxFor('did:hub:1')).toEqual([expect.objectContaining({ kind: 'bus_inbound', title: 'A bag is on its way to you', body: 'Daan is bringing a bag from Bij Bakker, with 2 parcels. Scan it on “Drop a bag” when it is here.', link: '/?go=drop' })]);
    expect(outbox.outboxFor()).toHaveLength(1);
    // A zone's bag has no address of its own: the hub chosen for it is told. The notice counts on, and does not ring again.
    hub.coming.push(aboard('BAG-2', { driver: undefined, parcels: 1 }));
    await events.publish(GlosEvent.Pudo.BagLoaded, { destinationNodeId: 'mdp-1', parcels: 1, code: 'BAG-2' });
    expect(notifications.inboxFor('did:hub:1').map((n) => [n.title, n.body])).toEqual([['2 bags are on their way to you', 'There is 1 parcel in it. Scan the bag on “Drop a bag” when it is here.']]);
    expect(outbox.outboxFor()).toHaveLength(1);
    // One in, one still coming: it stands. Both in: what it said is over, and the next bag rings.
    hub.coming.shift();
    await events.publish(GlosEvent.Pudo.BagArrivedAtMdp, { mdpId: 'mdp-1', code: 'BAG-1', emptied: 2 });
    expect(notifications.unreadCount('did:hub:1')).toBe(1);
    hub.coming.length = 0;
    await events.publish(GlosEvent.Pudo.BagArrivedAtMdp, { mdpId: 'mdp-1', code: 'BAG-2', emptied: 1 });
    expect(notifications.unreadCount('did:hub:1')).toBe(0);
    hub.coming.push(aboard('BAG-3'));
    await events.publish(GlosEvent.Pudo.BagLoaded, { destinationNodeId: 'mdp-1', parcels: 2, code: 'BAG-3' });
    expect(outbox.outboxFor()).toHaveLength(2);
  });

  it('…and the hub chosen for a zone’s bag, which carries no address of its own', async () => {
    const hub = { did: 'did:hub:1', location: { lat: 0, lng: 0 }, coming: [{ code: 'BAG-Z', status: 'in_transit', parcels: 4 }] };
    const { events, notifications } = harness({ agents: {}, mdps: { 'mdp-1': hub }, totes: { 'BAG-Z': { code: 'BAG-Z', locationId: 'bus:1', toHubId: 'mdp-1' } } });
    await events.publish(GlosEvent.Pudo.BagLoaded, { parcels: 4, code: 'BAG-Z' });
    expect(notifications.inboxFor('did:hub:1')[0].body).toBe('There are 4 parcels in it. Scan the bag on “Drop a bag” when it is here.');
  });

  it('tells nobody where a bag has no destination', async () => {
    const noDest = harness({ agents: { 'did:agent:dest': {} } });
    await noDest.events.publish(GlosEvent.Pudo.BagLoaded, { parcels: 2 });
    expect(noDest.notifications.inboxFor('did:agent:dest')).toHaveLength(0);
  });
});

describe('NotificationDispatcher — rule 4: drop-off PUDO "a parcel is coming in" (genesis)', () => {
  it('tells the origin PUDO to expect a paid vendor mint (ParcelPaid, once — at mint or settle)', async () => {
    const { events, notifications } = harness({
      parcel: { senderMobile: 'vendor', destZone: 'Kisumu' },
      agents: { 'did:agent:origin': { shopName: 'Mama Sarah Shop' } },
    });
    await events.publish(GlosEvent.Pudo.ParcelPaid, { parcelId: 'PUD-1', originAgentDid: 'did:agent:origin', amount: 12 });
    const inbox = notifications.inboxFor('did:agent:origin');
    expect(inbox).toHaveLength(1);
    expect(inbox[0]).toMatchObject({ kind: 'intake_expected', title: 'A parcel is coming in' });
    expect(inbox[0].body).toContain('store shipment');
    expect(JSON.stringify(inbox[0])).not.toContain('Kisumu'); // destination zone is not leaked to the drop-off shop payload
  });

  it('tells the origin PUDO to expect a person peer-send (ParcelMinted), with take-in-at-counter copy', async () => {
    const { events, notifications } = harness({
      parcel: { senderMobile: 'app' },
      agents: { 'did:agent:origin': { shopName: 'Mama Sarah Shop' } },
    });
    await events.publish(GlosEvent.Pudo.ParcelMinted, { parcelId: 'PUD-2', originAgentDid: 'did:agent:origin', destAgentDid: 'did:agent:dest' });
    const inbox = notifications.inboxFor('did:agent:origin');
    expect(inbox).toHaveLength(1);
    expect(inbox[0].body).toContain('booked parcel');
  });

  it('skips when the origin is not a real PUDO agent, or is absent', async () => {
    const notAgent = harness({ parcel: { senderMobile: 'app' }, agents: {} });
    await notAgent.events.publish(GlosEvent.Pudo.ParcelMinted, { parcelId: 'PUD-3', originAgentDid: 'mdp-1' });
    expect(notAgent.notifications.inboxFor('mdp-1')).toHaveLength(0);

    const noOrigin = harness({ parcel: { senderMobile: 'app' }, agents: { 'did:agent:origin': {} } });
    await noOrigin.events.publish(GlosEvent.Pudo.ParcelMinted, { parcelId: 'PUD-4' });
    expect(noOrigin.notifications.inboxFor('did:agent:origin')).toHaveLength(0);
  });

  it('is idempotent — a re-published ParcelPaid for the same parcel does NOT stack a second inbox row', async () => {
    const { events, notifications } = harness({
      parcel: { senderMobile: 'vendor' },
      agents: { 'did:agent:origin': { shopName: 'Mama Sarah Shop' } },
    });
    await events.publish(GlosEvent.Pudo.ParcelPaid, { parcelId: 'PUD-5', originAgentDid: 'did:agent:origin', amount: 12 });
    await events.publish(GlosEvent.Pudo.ParcelPaid, { parcelId: 'PUD-5', originAgentDid: 'did:agent:origin', amount: 12 });
    expect(notifications.inboxFor('did:agent:origin')).toHaveLength(1); // the SW-tag can't dedupe the record — onMinted does
  });

  it('does NOT subscribe InboundCreated — so a paid mint (which fires BOTH events) notifies exactly once', async () => {
    // A paid vendor createInbound publishes InboundCreated AND ParcelPaid; Rule 4 listens to ParcelPaid only.
    const { events, notifications } = harness({
      parcel: { senderMobile: 'vendor' },
      agents: { 'did:agent:origin': { shopName: 'Mama Sarah Shop' } },
    });
    await events.publish(GlosEvent.Pudo.InboundCreated, { parcelId: 'PUD-6', originAgentDid: 'did:agent:origin', destAgentDid: 'did:agent:dest' });
    expect(notifications.inboxFor('did:agent:origin')).toHaveLength(0); // InboundCreated alone → nothing
    await events.publish(GlosEvent.Pudo.ParcelPaid, { parcelId: 'PUD-6', originAgentDid: 'did:agent:origin', amount: 12 });
    expect(notifications.inboxFor('did:agent:origin')).toHaveLength(1); // …only ParcelPaid notifies
  });
});

describe('NotificationDispatcher — rule 5: driver "load near you" for a posted freight (genesis)', () => {
  const at = (lat: number, lng: number): Geo => ({ lat, lng });
  const D = (driverDid: string, location?: Geo, lastLocatedAt: string | undefined = new Date().toISOString()) => ({ driverDid, location, lastLocatedAt });

  it('pings active drivers near the freight pickup, reusing the tote matching', async () => {
    const { events, notifications } = harness({
      activeDrivers: [D('d-near', at(0, 0.01)), D('d-far', at(5, 5)), D('d-nogps', undefined)],
    });
    await events.publish(GlosEvent.Pudo.FreightPosted, { freightId: 'frt_1', destLabel: 'Kisumu', pickupLocation: at(0, 0), weightKg: 300 });
    const near = notifications.inboxFor('d-near');
    expect(near).toHaveLength(1);
    expect(near[0]).toMatchObject({ kind: 'load_nearby', title: 'A load is near you' });
    expect(near[0].body).toBe('A freight load to Kisumu is ready to claim nearby.');
    expect(notifications.inboxFor('d-far')).toHaveLength(0);
    expect(notifications.inboxFor('d-nogps')).toHaveLength(0);
  });

  it('does nothing when the freight has no pickup coordinate', async () => {
    const { events, notifications } = harness({ activeDrivers: [D('d', at(0, 0))] });
    await events.publish(GlosEvent.Pudo.FreightPosted, { freightId: 'frt_2', destLabel: 'Kisumu', weightKg: 300 });
    expect(notifications.inboxFor('d')).toHaveLength(0);
  });

  it('pings ONLY nearby drivers whose vehicle can carry the freight — a bike driver near a pallet is skipped', async () => {
    const { events, notifications } = harness({
      activeDrivers: [D('d-truck', at(0, 0.01)), D('d-bike', at(0, 0.011))], // both near
      canCarry: (driverDid) => driverDid === 'd-truck', // only the truck is fit for the pallet
    });
    await events.publish(GlosEvent.Pudo.FreightPosted, { freightId: 'frt_3', destLabel: 'Kisumu', pickupLocation: at(0, 0), weightKg: 300 });
    expect(notifications.inboxFor('d-truck')).toHaveLength(1);
    expect(notifications.inboxFor('d-bike')).toHaveLength(0); // near, but can't carry it
  });

  it('a load whose most was raised is told again as news — its own notice, with the new most (2026-10-27)', async () => {
    const { events, notifications } = harness({ activeDrivers: [D('d-near', at(0, 0.01))] });
    const sent = jest.spyOn(notifications, 'notify');
    await events.publish(GlosEvent.Pudo.FreightPosted, { freightId: 'frt_4', destLabel: 'Kisumu', pickupLocation: at(0, 0), weightKg: 300 });
    await events.publish(GlosEvent.Pudo.FreightPosted, { freightId: 'frt_4', destLabel: 'Kisumu', pickupLocation: at(0, 0), weightKg: 300, raisedTo: 1250, currency: 'KES' });
    const inbox = notifications.inboxFor('d-near');
    expect(inbox).toHaveLength(2);
    const raised = inbox.find((n) => n.title === 'A load near you pays more now')!;
    expect(raised.body).toBe('The load to Kisumu now allows up to KES 1,250. Ready to claim nearby.');
    // A different tag from the first: the phone alerts again instead of quietly replacing it.
    expect(sent.mock.calls.map(([, p]) => p.tag)).toEqual(['freight:frt_4', 'freight:frt_4:raised:1250']);
  });
});

/**
 * The sweep — because nothing happens when a parcel is NOT collected.
 *
 * Every other rule here reacts to an event. This one cannot: the failure being watched for is an absence,
 * and an absence publishes nothing. A receiver used to be told once, on a notification tagged so that
 * republishing collapses onto it — so if they were on a bus or the phone was flat, that was the whole
 * conversation, and the parcel then sat on a shop's shelf holding a slot with nobody aware of it.
 */
/**
 * A PARCEL RUNNING LATE — the same absence as the uncollected shelf, earlier in the journey: nothing happens when a
 * parcel does not arrive by the time it was promised, so a sweep says it.
 */
describe('NotificationDispatcher — a parcel running late', () => {
  const HOUR = 3_600_000;
  const onItsWay = (over: Record<string, unknown> = {}) => ({
    parcelId: 'PUD-LATE',
    status: 'On_Bus',
    receiverPhoneHash: 'hash-r',
    senderPhoneHash: 'hash-s',
    destAgentDid: 'did:glos:shop',
    destZone: 'Kisumu',
    plan: { hops: [], mdpRouted: false, pickupReadyAt: new Date(Date.now() - 5 * HOUR).toISOString(), plannedAt: new Date(Date.now() - 30 * HOUR).toISOString() },
    ...over,
  });
  const people = { 'hash-r': { personDid: 'did:glos:person-r' }, 'hash-s': { personDid: 'did:glos:person-s' } };
  const shop = { 'did:glos:shop': { shopName: "Mama Sarah's" } };
  /** The harness sweeps once as it starts; the parcels are put on the road after that, as they would be. */
  const started = (over: Record<string, unknown> = {}) => {
    const list: unknown[] = [];
    const vendorCalls: unknown[][] = [];
    return { ...harness({ onShelf: list, personByHash: people, agents: shop, vendorCalls, ...over }), list, vendorCalls };
  };

  it('tells the receiver and the person who sent it — once — how late, and where it is', async () => {
    const { dispatcher, notifications, list } = started();
    list.push(onItsWay());
    expect(await dispatcher.sweepParcelsLate()).toBe(1);
    const [r] = notifications.inboxFor('did:glos:person-r');
    expect(r).toMatchObject({ kind: 'parcel_late', title: 'Your parcel is running late', body: "It should have been ready at Mama Sarah's about 5 hours ago. It is on its way. You are told when it is ready to collect.", link: '/?parcel=PUD-LATE' });
    const [s] = notifications.inboxFor('did:glos:person-s');
    expect(s).toMatchObject({ kind: 'parcel_late', title: 'A parcel you sent is running late' });
    expect(s.body).toBe("It should have been ready at Mama Sarah's about 5 hours ago. It is on its way. Its tracking page shows where it is.");
    // Once, however often the sweep runs.
    expect(await dispatcher.sweepParcelsLate()).toBe(0);
    expect(notifications.inboxFor('did:glos:person-r')).toHaveLength(1);
  });

  it('says nothing within the grace, before it was handed in, once it has arrived, or with no promise kept', async () => {
    const { dispatcher, notifications, list } = started();
    list.push(
      onItsWay({ parcelId: 'A', plan: { hops: [], mdpRouted: false, pickupReadyAt: new Date(Date.now() - HOUR).toISOString() } }),
      onItsWay({ parcelId: 'B', status: 'Created' }),
      onItsWay({ parcelId: 'C', status: 'Ready_For_Pickup' }),
      onItsWay({ parcelId: 'D', plan: undefined }),
    );
    expect(await dispatcher.sweepParcelsLate()).toBe(0);
    expect(notifications.inboxFor('did:glos:person-r')).toHaveLength(0);
  });

  it('a store’s order: the buyer is told in the app, the store on its own systems — and nobody else', async () => {
    const { dispatcher, notifications, list, vendorCalls } = started();
    list.push(onItsWay({ status: 'At_MDP', vendorId: 'vnd_1', externalOrderId: 'ORD-9' }));
    expect(await dispatcher.sweepParcelsLate()).toBe(1);
    expect(notifications.inboxFor('did:glos:person-r')[0].body).toContain('It is at a sorting hub.');
    expect(notifications.inboxFor('did:glos:person-s')).toHaveLength(0);
    expect(vendorCalls).toEqual([['vnd_1', 'parcel.late', { parcelId: 'PUD-LATE', externalOrderId: 'ORD-9', status: 'At_MDP', promisedAt: expect.any(String), lateHours: 5 }]]);
  });

  it('says a day late in days, and a parcel still at the shop it was handed in at as that', async () => {
    const { dispatcher, notifications, list } = started();
    list.push(onItsWay({ status: 'At_PUDO', plan: { hops: [], mdpRouted: false, pickupReadyAt: new Date(Date.now() - 50 * HOUR).toISOString() } }));
    await dispatcher.sweepParcelsLate();
    expect(notifications.inboxFor('did:glos:person-r')[0].body).toBe("It should have been ready at Mama Sarah's about 2 days ago. It is still at the shop it was handed in at. You are told when it is ready to collect.");
  });

  it('marks a parcel it could tell nobody about, so somebody who signs up later is not told stale news', async () => {
    const { dispatcher, list } = started({ personByHash: {} });
    const late = onItsWay();
    list.push(late);
    expect(await dispatcher.sweepParcelsLate()).toBe(1);
    expect((late as { lateToldAt?: string }).lateToldAt).toBeDefined();
    expect(await dispatcher.sweepParcelsLate()).toBe(0);
  });

  it('tells them BEFORE its time comes, where its plan made again expects it later — and not twice when that time passes (2026-11-06)', async () => {
    const parcel = onItsWay({ plan: { hops: [], mdpRouted: false, pickupReadyAt: new Date(Date.now() + 2 * HOUR).toISOString(), plannedAt: new Date(Date.now() - 30 * HOUR).toISOString() } });
    const { dispatcher, notifications, events } = harness({ parcel, onShelf: [parcel], personByHash: people, agents: shop });
    const plan = parcel.plan as { pickupReadyAt: string; lateTold?: string };
    plan.lateTold = new Date(Date.parse(plan.pickupReadyAt) + 5 * HOUR).toISOString();
    await events.publish(GlosEvent.Pudo.ParcelExpectedLate, { parcelId: 'PUD-LATE', promisedAt: plan.pickupReadyAt, expectedAt: plan.lateTold });
    const [r] = notifications.inboxFor('did:glos:person-r');
    expect(r).toMatchObject({ kind: 'parcel_late', title: 'Your parcel is running late', body: "It is now expected at Mama Sarah's about 5 hours later than we said. You are told when it is ready to collect.", link: '/?parcel=PUD-LATE' });
    expect(notifications.inboxFor('did:glos:person-s')[0]).toMatchObject({ title: 'A parcel you sent is running late', body: "It is now expected at Mama Sarah's about 5 hours later than we said. Its tracking page shows where it is." });
    // The time it was promised passes: found late, and nobody told a second time — they know it comes later.
    plan.pickupReadyAt = new Date(Date.now() - 5 * HOUR).toISOString();
    expect(await dispatcher.sweepParcelsLate()).toBe(1);
    expect(notifications.inboxFor('did:glos:person-r')).toHaveLength(1);
    expect(notifications.inboxFor('did:glos:person-s')).toHaveLength(1);
  });

  it('tells a store’s own system before the time comes too — parcel.delayed, how much later (2026-11-06)', async () => {
    const parcel = onItsWay({ vendorId: 'vnd_1', externalOrderId: 'ORD-7', plan: { hops: [], mdpRouted: false, pickupReadyAt: new Date(Date.now() + 2 * HOUR).toISOString(), plannedAt: new Date(Date.now() - 30 * HOUR).toISOString() } });
    const vendorCalls: unknown[][] = [];
    const { notifications, events } = harness({ parcel, onShelf: [], personByHash: people, agents: shop, vendorCalls });
    const promisedAt = (parcel.plan as { pickupReadyAt: string }).pickupReadyAt;
    const expectedAt = new Date(Date.parse(promisedAt) + 5 * HOUR).toISOString();
    await events.publish(GlosEvent.Pudo.ParcelExpectedLate, { parcelId: 'PUD-LATE', promisedAt, expectedAt });
    expect(vendorCalls).toEqual([['vnd_1', 'parcel.delayed', { parcelId: 'PUD-LATE', externalOrderId: 'ORD-7', status: 'On_Bus', promisedAt, expectedAt, hoursLater: 5 }]]);
    // Its buyer told in the app; a store's order has no person who sent it.
    expect(notifications.inboxFor('did:glos:person-r')).toHaveLength(1);
    expect(notifications.inboxFor('did:glos:person-s')).toHaveLength(0);
  });

  it('warns nobody of a parcel no longer on its way (2026-11-06)', async () => {
    const parcel = onItsWay({ status: 'Ready_For_Pickup' });
    const { notifications, events } = harness({ parcel, onShelf: [], personByHash: people, agents: shop });
    await events.publish(GlosEvent.Pudo.ParcelExpectedLate, { parcelId: 'PUD-LATE', promisedAt: new Date().toISOString(), expectedAt: new Date(Date.now() + 5 * HOUR).toISOString() });
    expect(notifications.inboxFor('did:glos:person-r')).toHaveLength(0);
  });

  it('tells a person who sent a parcel to themselves once, not twice', async () => {
    const { dispatcher, notifications, list } = started();
    list.push(onItsWay({ senderPhoneHash: 'hash-r' }));
    await dispatcher.sweepParcelsLate();
    expect(notifications.inboxFor('did:glos:person-r')).toHaveLength(1);
  });

  it('a bag no driver took in a day: its people told it is held up, and that they hear when it moves — then that it does (2026-11-06)', async () => {
    const parcel = onItsWay({ status: 'At_PUDO' });
    const { notifications, events } = harness({ parcel, onShelf: [], personByHash: people, agents: shop });
    await events.publish(GlosEvent.Pudo.BagHeldUp, { code: 'BAG-9', parcelIds: ['PUD-LATE'], place: 'Duka Moja' });
    expect(notifications.inboxFor('did:glos:person-r')[0]).toMatchObject({ kind: 'parcel_late', title: 'Your parcel is held up', body: 'It is waiting at Duka Moja for a driver, and none has been able to take it on yet. You are told as soon as it is on the road again.', link: '/?parcel=PUD-LATE' });
    expect(notifications.inboxFor('did:glos:person-s')[0]).toMatchObject({ kind: 'parcel_late', title: 'A parcel you sent is held up' });
    // A driver scans it aboard: on the road again.
    (parcel as { status: string }).status = 'On_Bus';
    await events.publish(GlosEvent.Pudo.BagOnTheRoadAgain, { code: 'BAG-9', parcelIds: ['PUD-LATE'], place: 'Duka Moja' });
    const moving = (did: string) => notifications.inboxFor(did).find((n) => n.kind === 'parcel_moving');
    expect(moving('did:glos:person-r')).toMatchObject({ kind: 'parcel_moving', title: 'Your parcel is on the road again', body: 'A driver has taken it on from Duka Moja. You are told when it is ready to collect.', link: '/?parcel=PUD-LATE' });
    expect(moving('did:glos:person-s')).toMatchObject({ kind: 'parcel_moving', title: 'A parcel you sent is on the road again', body: 'A driver has taken it on from Duka Moja. Its tracking page shows where it is.' });
    expect(notifications.inboxFor('did:glos:person-r')).toHaveLength(2);
  });

  it('a store’s parcel held up: its buyer told, nobody as its sender; a parcel no longer on its way: nobody (2026-11-06)', async () => {
    const parcel = onItsWay({ status: 'At_PUDO', vendorId: 'vnd_1' });
    const { notifications, events } = harness({ parcel, onShelf: [], personByHash: people, agents: shop });
    await events.publish(GlosEvent.Pudo.BagHeldUp, { code: 'BAG-9', parcelIds: ['PUD-LATE'], place: 'Duka Moja' });
    expect(notifications.inboxFor('did:glos:person-r')).toHaveLength(1);
    expect(notifications.inboxFor('did:glos:person-s')).toHaveLength(0);
    (parcel as { status: string }).status = 'Ready_For_Pickup';
    await events.publish(GlosEvent.Pudo.BagOnTheRoadAgain, { code: 'BAG-9', parcelIds: ['PUD-LATE'], place: 'Duka Moja' });
    expect(notifications.inboxFor('did:glos:person-r')).toHaveLength(1);
  });
});

/*
 * 2026-12-29 — NOBODY COULD TELL ITS RECEIVER, SO ITS SENDER IS TOLD (the owner: "Build all three"): a parcel between two people stood at the
 * shop in silence where its receiver has no account, or none of their phones takes our notices. A receiver is still never texted.
 */
describe('NotificationDispatcher — a parcel whose receiver cannot be told', () => {
  const HOUR = 3_600_000;
  const shop = { 'did:glos:shop': { shopName: 'Mama Njeri' } };
  const sender = { 'hash-s': { personDid: 'did:glos:person-s' } };
  const both = { ...sender, 'hash-r': { personDid: 'did:glos:person-r' } };
  const parcelOf = (over: Record<string, unknown> = {}) => ({
    parcelId: 'PUD-TELL',
    status: 'Ready_For_Pickup',
    receiverPhoneHash: 'hash-r',
    senderPhoneHash: 'hash-s',
    destAgentDid: 'did:glos:shop',
    destZone: 'Kisumu',
    readyAt: new Date(Date.now() - 50 * HOUR).toISOString(),
    ...over,
  });
  const arrives = async (h: ReturnType<typeof harness>) => {
    await h.events.publish(GlosEvent.Pudo.ParcelReadyForPickup, { parcelId: 'PUD-TELL' });
    await new Promise((r) => setImmediate(r));
  };

  it('on arrival its sender is told where it is, one tap from the parcel, and what waiting costs after the free days', async () => {
    const waiting = { freeDays: 3, perDay: 10, currency: 'KES', maxDays: 14, backToSender: true, senderPaysDays: true };
    const h = harness({ parcel: parcelOf({ waiting }), personByHash: sender, agents: shop });
    await arrives(h);
    const [note, ...more] = h.notifications.inboxFor('did:glos:person-s');
    expect(more).toEqual([]);
    expect(note).toMatchObject({ kind: 'parcel_ready', title: 'Your parcel is at the shop: tell your receiver', link: '/?parcel=PUD-TELL' });
    expect(note.body).toContain('Mama Njeri');
    expect(note.body).toContain('KES 10.00');
  });

  it('a day before waiting costs anything, once; and when it does', async () => {
    const parcel = parcelOf();
    const h = harness({ parcel, onShelf: [parcel], personByHash: sender, agents: shop, unclaimedSweep: () => [{ parcelId: 'PUD-TELL' }] });
    expect(await h.dispatcher.remindUncollected()).toBe(1);
    expect(await h.dispatcher.remindUncollected()).toBe(0);
    expect(h.notifications.inboxFor('did:glos:person-s').map((n) => n.title)).toEqual(['Your parcel still waits: tell your receiver']);
    await h.dispatcher.sweepShelf();
    expect(h.notifications.inboxFor('did:glos:person-s').map((n) => n.title)).toContain('Nobody has collected your parcel yet');
  });

  it('a receiver with an account and no phone that takes our notices has it in the bell, and the sender is told too', async () => {
    const h = harness({ parcel: parcelOf(), personByHash: both, agents: shop });
    await arrives(h);
    expect(h.notifications.inboxFor('did:glos:person-r')).toHaveLength(1);
    expect(h.notifications.inboxFor('did:glos:person-s')).toHaveLength(1);
  });

  it('nothing to the sender where the receiver hears it, of a store’s order, of goods coming back, or of a parcel to oneself', async () => {
    const heard = harness({ parcel: parcelOf(), personByHash: both, agents: shop });
    heard.notifications.subscribe('did:glos:person-r', 'person', { endpoint: 'https://push.example/1', keys: { p256dh: 'p', auth: 'a' } } as never);
    await arrives(heard);
    expect(heard.notifications.inboxFor('did:glos:person-r')).toHaveLength(1);
    expect(heard.notifications.inboxFor('did:glos:person-s')).toHaveLength(0);
    for (const over of [{ vendorId: 'v1' }, { returnOf: { parcelId: 'PUD-1' } }]) {
      const h = harness({ parcel: parcelOf(over), personByHash: sender, agents: shop });
      await arrives(h);
      expect(h.notifications.inboxFor('did:glos:person-s')).toHaveLength(0);
    }
    const own = harness({ parcel: parcelOf({ receiverPhoneHash: 'hash-s' }), personByHash: sender, agents: shop });
    await arrives(own);
    expect(own.notifications.inboxFor('did:glos:person-s').map((n) => n.title)).toEqual(['Your parcel has arrived']);
  });
});

describe('NotificationDispatcher — the uncollected reminder', () => {
  const HOUR = 3_600_000;
  const shelved = (over: Record<string, unknown> = {}) => ({
    parcelId: 'PUD-WAITING',
    status: 'Ready_For_Pickup',
    receiverPhoneHash: 'hash-r',
    destAgentDid: 'did:glos:shop',
    destZone: 'Kisumu',
    readyAt: new Date(Date.now() - 50 * HOUR).toISOString(), // 2026-12-18 — the reminder comes a day before the free time ends (UNCOLLECTED_REMINDER_H)
    ...over,
  });
  const receiver = { 'hash-r': { personDid: 'did:glos:person-r' } };
  const shop = { 'did:glos:shop': { shopName: "Mama Sarah's" } };

  it('reminds a receiver whose parcel has been waiting', async () => {
    const { dispatcher, notifications } = harness({ onShelf: [shelved()], personByHash: receiver, agents: shop });
    expect(await dispatcher.remindUncollected()).toBe(1);
    const [note] = notifications.inboxFor('did:glos:person-r');
    expect(note.title).toMatch(/still waiting/i);
    expect(note.body).toContain("Mama Sarah's");
  });

  it('arrives ALONGSIDE the arrival notice, not on top of it', async () => {
    // The reminder carries its own tag. Reusing the arrival one would collapse it onto a notification the
    // receiver has already seen and dismissed — which is the bug being fixed, not a way to fix it. Asserted
    // as what the receiver actually ends up holding, which is the thing that matters and the stronger claim.
    const { dispatcher, notifications, events } = harness({
      parcel: shelved(),
      onShelf: [shelved()],
      personByHash: receiver,
      agents: shop,
    });
    await events.publish(GlosEvent.Pudo.ParcelReadyForPickup, { parcelId: 'PUD-WAITING' });
    await new Promise((r) => setImmediate(r));
    await dispatcher.remindUncollected();

    const inbox = notifications.inboxFor('did:glos:person-r');
    expect(inbox).toHaveLength(2);
    expect(inbox.map((n) => n.title)).toEqual(expect.arrayContaining([expect.stringMatching(/arrived/i), expect.stringMatching(/still waiting/i)]));
  });

  it('2026-12-18 — comes a day before the free time ends and, where a day costs anything, says what a day costs after it', async () => {
    const waiting = { freeDays: 3, perDay: 10, currency: 'KES', maxDays: 14, backToSender: true, senderPaysDays: true };
    const { dispatcher, notifications } = harness({ onShelf: [shelved({ waiting })], personByHash: receiver, agents: shop });
    expect(await dispatcher.remindUncollected()).toBe(1);
    const [note] = notifications.inboxFor('did:glos:person-r');
    expect(note.body).toMatch(/free time ends/i);
    expect(note.body).toContain('KES 10.00');
    expect(note.kind).not.toBe('sms');
  });

  it('2026-12-18 — the arrival notice says the days free and a day’s cost after them; nothing of cost where a day costs nothing', async () => {
    const waiting = { freeDays: 3, perDay: 10, currency: 'KES', maxDays: 14, backToSender: true, senderPaysDays: true };
    const priced = harness({ parcel: shelved({ waiting }), personByHash: receiver, agents: shop });
    await priced.events.publish(GlosEvent.Pudo.ParcelReadyForPickup, { parcelId: 'PUD-WAITING' });
    await new Promise((r) => setImmediate(r));
    const [told] = priced.notifications.inboxFor('did:glos:person-r');
    expect(told.body).toMatch(/first 3 days are free/i);
    expect(told.body).toContain('KES 10.00');
    const free = harness({ parcel: shelved(), personByHash: receiver, agents: shop });
    await free.events.publish(GlosEvent.Pudo.ParcelReadyForPickup, { parcelId: 'PUD-WAITING' });
    await new Promise((r) => setImmediate(r));
    const [plain] = free.notifications.inboxFor('did:glos:person-r');
    expect(plain.body).not.toMatch(/free|a day/i);
  });

  it('says nothing while the parcel has only just arrived', async () => {
    const { dispatcher } = harness({ onShelf: [shelved({ readyAt: new Date(Date.now() - HOUR).toISOString() })], personByHash: receiver, agents: shop });
    expect(await dispatcher.remindUncollected()).toBe(0);
  });

  it('2026-12-18 — says nothing a day and a half in: the reminder is for the last free day, not the first', async () => {
    const { dispatcher } = harness({ onShelf: [shelved({ readyAt: new Date(Date.now() - 36 * HOUR).toISOString() })], personByHash: receiver, agents: shop });
    expect(await dispatcher.remindUncollected()).toBe(0);
  });

  it('reminds ONCE, however often the sweep runs', async () => {
    // Hourly sweep, day-scale problem. A parcel that nags somebody daily is an app they turn off, and
    // then they hear nothing about the next parcel either.
    const { dispatcher } = harness({ onShelf: [shelved()], personByHash: receiver, agents: shop });
    expect(await dispatcher.remindUncollected()).toBe(1);
    expect(await dispatcher.remindUncollected()).toBe(0);
  });

  it('marks a parcel it could not tell anybody about, so they are not greeted by stale news', async () => {
    // A receiver with no account has nowhere to push to. Stamping anyway means somebody who signs up next
    // week is not met by a reminder about a parcel that has been sitting a fortnight.
    const waiting = shelved();
    const { dispatcher } = harness({ onShelf: [waiting], personByHash: {}, agents: shop });
    expect(await dispatcher.remindUncollected()).toBe(0);
    expect((waiting as { uncollectedRemindedAt?: string }).uncollectedRemindedAt).toBeDefined();
  });

  it('will not age a parcel it has no honest clock for', async () => {
    // Records written before the arrival was stamped. Guessing from the scan list would reset the clock
    // every time somebody fumbled a collection code.
    const { dispatcher } = harness({ onShelf: [shelved({ readyAt: undefined })], personByHash: receiver, agents: shop });
    expect(await dispatcher.remindUncollected()).toBe(0);
  });

  it('2026-12-14 — passes a parcel at a closed shop by, unstamped: its free days are not running, and the door is shut', async () => {
    const waiting = shelved();
    const { dispatcher, notifications } = harness({ onShelf: [waiting], personByHash: receiver, agents: shop, signups: { 'did:glos:shop': { status: 'ACTIVE', openState: 'closed' } as never } });
    expect(await dispatcher.remindUncollected()).toBe(0);
    expect(notifications.inboxFor('did:glos:person-r')).toHaveLength(0);
    // Not stamped: once the shop is open again, the reminder is still to come (or the notice that it opened is it).
    expect((waiting as { uncollectedRemindedAt?: string }).uncollectedRemindedAt).toBeUndefined();
  });
});

/*
 * 2026-12-14 — A PARCEL NOBODY COLLECTS, TOLD TO THE SHOP HOLDING IT AND TO ITS RECEIVER (the owner: "fix weaknesses as
 * recommended"). On the bell, once each, opening the parcel in one tap; never a text message.
 */
describe('NotificationDispatcher — a parcel nobody collects: the shop and the receiver are told', () => {
  const rx = { 'hash-rx': { personDid: 'did:person:rx' } };
  const shop = { 'did:agent:9': { shopName: "Mama Sarah's" } };
  const onShelf = { parcelId: 'PUD-1', receiverPhoneHash: 'hash-rx', destAgentDid: 'did:agent:9', destZone: 'Westlands' };

  it('tells the shop when a parcel on its shelf passes its free days, opening the parcel', async () => {
    const { notifications, dispatcher } = harness({ parcel: onShelf, personByHash: rx, agents: shop, unclaimedSweep: () => [{ parcelId: 'PUD-1' }] });
    await dispatcher.sweepShelf();
    const told = notifications.inboxFor('did:agent:9');
    expect(told).toEqual([expect.objectContaining({ kind: 'shelf_uncollected', title: 'Parcel PUD-1 is past its free days', link: '/?parcel=PUD-1', data: { parcelId: 'PUD-1', why: 'past_free' } })]);
    expect(told[0].body).toContain('for up to 14 days');
  });

  it('tells the shop when its receiver gives the parcel up, and when staff close it — with what it was paid, or the fact alone', async () => {
    const { events, notifications } = harness({ parcel: onShelf, personByHash: rx, agents: shop });
    await events.publish(GlosEvent.Pudo.ParcelGivenUp, { parcelId: 'PUD-1', agentDid: 'did:agent:9' });
    await events.publish(GlosEvent.Pudo.ParcelWrittenOff, { parcelId: 'PUD-1', agentDid: 'did:agent:9', paidToShop: 1.4, currency: 'KES' });
    await events.publish(GlosEvent.Pudo.ParcelWrittenOff, { parcelId: 'PUD-1', agentDid: 'did:agent:9', paidToShop: 0, currency: 'KES' });
    const told = notifications.inboxFor('did:agent:9');
    expect(told.map((n) => n.title)).toEqual(expect.arrayContaining(['The receiver gave up parcel PUD-1', 'SeeBuyGet staff closed parcel PUD-1']));
    expect(told.every((n) => n.kind === 'shelf_uncollected' && n.link === '/?parcel=PUD-1')).toBe(true);
    expect(told.find((n) => n.title.startsWith('The receiver'))!.body).toMatch(/^Keep it in its slot\. SeeBuyGet staff decide/);
    const closed = told.filter((n) => n.title.startsWith('SeeBuyGet staff')).map((n) => n.body);
    expect(closed).toEqual(expect.arrayContaining(['Nobody collected it. Your shop was paid KES 1.40 for the days it held it, and the app no longer keeps a slot for it.', 'Nobody collected it. The app no longer keeps a slot for it.']));
    // The receiver hears none of the shop's notices.
    expect(notifications.inboxFor('did:person:rx')).toHaveLength(0);
  });

  it('says what the shop does with the box: kept in its slot with no rule of its country in force, else what the rule says (E8)', async () => {
    const kept = harness({ parcel: onShelf, personByHash: rx, agents: shop });
    await kept.events.publish(GlosEvent.Pudo.ParcelWrittenOff, { parcelId: 'PUD-1', agentDid: 'did:agent:9', paidToShop: 1.4, currency: 'KES', kept: true, country: 'KE' });
    expect(kept.notifications.inboxFor('did:agent:9').map((n) => n.body)).toEqual([
      'Nobody collected it. Your shop was paid KES 1.40 for the days it held it. Keep the box in its slot: your country has no rule in SeeBuyGet yet for goods nobody collects, so nothing is done with it, and its owner’s code still opens it.',
    ]);
    const ruled = harness({ parcel: onShelf, personByHash: rx, agents: shop });
    const rule = { keptDays: 30, notice: 'app', after: 'charity', shopDoes: 'to_hub' };
    await ruled.events.publish(GlosEvent.Pudo.ParcelWrittenOff, { parcelId: 'PUD-1', agentDid: 'did:agent:9', paidToShop: 0, currency: 'KES', kept: false, rule, country: 'KE', toHub: 'Thika Hub' });
    const [told] = ruled.notifications.inboxFor('did:agent:9');
    // 2026-12-16 — the hub by name, and the notice opens where the shop scans the box out to the driver: one tap.
    expect(told).toMatchObject({ kind: 'shelf_uncollected', title: 'SeeBuyGet staff closed parcel PUD-1', link: '/?go=handover&box=PUD-1' }); // 2026-12-17 — and names the box, marked there
    expect(told.body).toBe('Nobody collected it. Give the box, with its label on, to the next driver who takes a bag to Thika Hub, and scan it out to them: this notice opens where you do. Under the law of Kenya it is then given to charity.');
    // Under the same rule with no hub serving the shop's area, the shop keeps it aside, and the notice opens the parcel.
    const noHub = harness({ parcel: onShelf, personByHash: rx, agents: shop });
    await noHub.events.publish(GlosEvent.Pudo.ParcelWrittenOff, { parcelId: 'PUD-1', agentDid: 'did:agent:9', paidToShop: 0, currency: 'KES', kept: false, rule, country: 'KE' });
    const [aside] = noHub.notifications.inboxFor('did:agent:9');
    expect(aside).toMatchObject({ link: '/?parcel=PUD-1' });
    expect(aside.body).toBe('Nobody collected it. Keep the box aside, off your shelf, until SeeBuyGet staff collect it. Under the law of Kenya it is then given to charity.');
  });

  it('tells a store, on its bell, of a parcel nobody collected that it may have brought home: what it costs and by when (E7)', async () => {
    const offer = { offerId: 'off-1', parcelId: 'PUD-1', vendorId: 'v-biz', returnCost: 300, holdingCost: 20, currency: 'KES', expiresAt: '2026-12-20T10:00:00.000Z' };
    const { notifications, dispatcher } = harness({ parcel: onShelf, personByHash: rx, agents: shop, offerReturns: () => [offer] });
    await dispatcher.sweepShelf();
    // A business's own store is told on the business's bell; the receiver hears nothing of it.
    const [told] = notifications.inboxFor('did:business:1');
    expect(told).toMatchObject({ kind: 'return_offered', title: 'Parcel PUD-1 was not collected: bring it home?', link: '/', data: { parcelId: 'PUD-1', offerId: 'off-1' } });
    expect(told.body).toContain('KES 320.00');
    expect(notifications.inboxFor('did:person:rx')).toHaveLength(0);
  });

  it('2026-12-18 (L20) — tells the person who sent it, on their bell, opening the parcel in one tap: what the way back costs and by when', async () => {
    const offer = { offerId: 'off-2', parcelId: 'PUD-1', senderDid: 'did:person:tx', returnCost: 250, currency: 'KES', expiresAt: '2026-12-20T10:00:00.000Z' };
    const { notifications, dispatcher } = harness({ parcel: onShelf, personByHash: rx, agents: shop, offerReturns: () => [offer] });
    await dispatcher.sweepShelf();
    const [told] = notifications.inboxFor('did:person:tx');
    expect(told).toMatchObject({ kind: 'return_offered', title: 'Parcel PUD-1 was not collected: have it back?', link: '/?parcel=PUD-1', data: { parcelId: 'PUD-1', offerId: 'off-2' } });
    expect(told.body).toContain('KES 250.00');
    expect(notifications.inboxFor('did:business:1')).toHaveLength(0);
  });

  it('silence has an end: the receiver warned before, told at the moment, and the shop told it is on the staff list', async () => {
    const warned = harness({ parcel: onShelf, personByHash: rx, agents: shop, endSilence: () => ({ warned: [{ parcelId: 'PUD-1' }], ended: [] }) });
    await warned.dispatcher.sweepShelf();
    expect(warned.notifications.inboxFor('did:person:rx')).toEqual([expect.objectContaining({ kind: 'parcel_ready', title: 'Your parcel has waited a long time', link: '/?parcel=PUD-1' })]);
    expect(warned.notifications.inboxFor('did:person:rx')[0].body).toContain("still at Mama Sarah's and still yours. If we hear nothing from you within 3 days");
    expect(warned.notifications.inboxFor('did:agent:9')).toHaveLength(0);

    const ended = harness({ parcel: onShelf, personByHash: rx, agents: shop, endSilence: () => ({ warned: [], ended: [{ parcelId: 'PUD-1' }] }) });
    await ended.dispatcher.sweepShelf();
    expect(ended.notifications.inboxFor('did:person:rx')).toEqual([expect.objectContaining({ title: 'SeeBuyGet staff now decide about your parcel', link: '/?parcel=PUD-1' })]);
    expect(ended.notifications.inboxFor('did:person:rx')[0].body).toContain('still yours: collect it with your code');
    expect(ended.notifications.inboxFor('did:agent:9')).toEqual([expect.objectContaining({ kind: 'shelf_uncollected', title: 'Nobody answered about parcel PUD-1', link: '/?parcel=PUD-1' })]);
  });
});

/**
 * Where a notification actually LANDS when somebody taps it.
 *
 * Found by walking the built site rather than by a failing test, because nothing here could fail: a
 * notification link is a string, and a string is always a valid string. The final notice shipped with
 * link: '/parcel/PUD-1', which the push service worker resolves against the app's scope to
 * /send/parcel/PUD-1 — a path that does not exist in a build where each app is one index.html. The one
 * notification in this network that asks a person to make a decision opened a 404.
 *
 * THE RULE: a deep link is a QUERY on the app root, never a path segment. '/' means this app's home and
 * '/?x=y' means home with something selected; anything else is a page the build does not contain. The
 * driver's offer link had always been the right shape — the new one simply did not copy it.
 */
describe('NotificationDispatcher — a dispute is decided, and the people it concerns are told', () => {
  const people = { 'hash-rx': { personDid: 'did:person:rx' }, 'hash-tx': { personDid: 'did:person:tx' } };
  const walkUp = { receiverPhoneHash: 'hash-rx', senderPhoneHash: 'hash-tx', binSlot: 'Amber-2' };
  const decided = (over: Record<string, unknown>) => ({ parcelId: 'P1', decision: 'upheld', award: 40, currency: 'KES', note: 'It broke in our hands.', origin: 'buyer', raisedBy: 'did:person:rx', ...over });

  it('tells the receiver how their report ended, with the reason as it was written', async () => {
    const { events, notifications } = harness({ parcel: walkUp, personByHash: people });
    await events.publish(GlosEvent.Pudo.ParcelDisputeDecided, decided({}));
    const told = notifications.inboxFor('did:person:rx');
    expect(told).toHaveLength(1);
    expect(told[0]).toMatchObject({ kind: 'claim_decided', title: 'Your report on parcel P1 was upheld', body: 'It broke in our hands.', data: { parcelId: 'P1' } });
  });

  it('tells a walk-up sender what is owed to them, in a named money', async () => {
    const { events, notifications } = harness({ parcel: walkUp, personByHash: people });
    await events.publish(GlosEvent.Pudo.ParcelDisputeDecided, decided({ decision: 'partly_upheld', award: 12.5 }));
    const told = notifications.inboxFor('did:person:tx');
    expect(told).toHaveLength(1);
    expect(told[0]).toMatchObject({ kind: 'claim_decided', title: 'The report on parcel P1 was upheld in part', body: 'It broke in our hands. 12.50 KES is owed to you for it.' });
    expect(notifications.inboxFor('did:person:rx')[0].title).toBe('Your report on parcel P1 was upheld in part');
  });

  it('promises the sender nothing when the store was paid, when nothing was awarded, or when the money has no name', async () => {
    const body = async (parcel: Record<string, unknown>, over: Record<string, unknown>) => {
      const { events, notifications } = harness({ parcel, personByHash: people });
      await events.publish(GlosEvent.Pudo.ParcelDisputeDecided, decided(over));
      return notifications.inboxFor('did:person:tx')[0];
    };
    // A store sold the shipment: the award went to the store's float, not to whoever the store names as sender.
    expect((await body({ ...walkUp, vendorId: 'ven_1' }, {})).body).toBe('It broke in our hands.');
    expect(await body(walkUp, { decision: 'rejected', award: 0, currency: undefined, note: 'No damage is visible.' })).toMatchObject({ title: 'The report on parcel P1 was not upheld', body: 'No damage is visible.' });
    // An amount without a currency is not a sentence anybody should be sent ("40.00  is owed to you").
    expect((await body(walkUp, { currency: undefined })).body).toBe('It broke in our hands.');
  });

  it('tells the shop that raised it at its counter, with the slot the parcel is still standing in', async () => {
    const { events, notifications } = harness({ parcel: walkUp, personByHash: people });
    await events.publish(GlosEvent.Pudo.ParcelDisputeDecided, decided({ decision: 'rejected', award: 0, currency: undefined, note: 'The wrap is torn, the contents are whole.', origin: 'counter', raisedBy: 'did:agent:9' }));
    const told = notifications.inboxFor('did:agent:9');
    expect(told).toHaveLength(1);
    expect(told[0]).toMatchObject({ kind: 'claim_decided', title: 'The dispute on parcel P1 was decided', body: 'It was not upheld. The wrap is torn, the contents are whole. It is on your shelf at Amber-2 · C2, to be handed over as any parcel.' });
    // The two people on the parcel hear of it as well — and the receiver is not told it was THEIR report: the shop
    // raised it, perhaps before they had ever come for the parcel.
    expect(notifications.inboxFor('did:person:rx').map((n) => n.title)).toEqual(['The report on parcel P1 was not upheld']);
    expect(notifications.inboxFor('did:person:tx').map((n) => n.title)).toEqual(['The report on parcel P1 was not upheld']);
  });

  it('does not tell a shop about a report a person filed from their own app, and tells one person once when they sent it to themselves', async () => {
    const { events, notifications } = harness({ parcel: { receiverPhoneHash: 'hash-rx', senderPhoneHash: 'hash-rx' }, personByHash: people });
    await events.publish(GlosEvent.Pudo.ParcelDisputeDecided, decided({}));
    const told = notifications.inboxFor('did:person:rx');
    expect(told.map((n) => n.title)).toEqual(['Your report on parcel P1 was upheld']);
  });

  it('tells the SENDER when the receiver adds a note to the report after handover — the receiver who wrote it, nobody; the same person on both ends, nobody', async () => {
    const both = harness({ parcel: walkUp, personByHash: people });
    await both.events.publish(GlosEvent.Pudo.DamageReportNoted, { parcelId: 'P1', number: 'DCR-P1', at: '2026-10-16T09:30:00.000Z' });
    expect(both.notifications.inboxFor('did:person:tx')).toEqual([expect.objectContaining({ kind: 'claim_decided', title: 'The receiver added a note to the report on parcel P1', data: { parcelId: 'P1' } })]);
    expect(both.notifications.inboxFor('did:person:tx')[0].body).not.toMatch(/upheld|decided/);
    expect(both.notifications.inboxFor('did:person:rx')).toEqual([]);
    const self = harness({ parcel: { receiverPhoneHash: 'hash-rx', senderPhoneHash: 'hash-rx' }, personByHash: people });
    await self.events.publish(GlosEvent.Pudo.DamageReportNoted, { parcelId: 'P1', number: 'DCR-P1', at: '2026-10-16T09:30:00.000Z' });
    expect(self.notifications.inboxFor('did:person:rx')).toEqual([]);
  });

  it('where nobody of ours decides it: the receiver is told where the report is, the sender who holds it, the shop that its parcel can go', async () => {
    const made = (over: Record<string, unknown>) => decided({ decision: 'report_only', award: 0, currency: undefined, note: 'No company of the network decides a claim on this parcel or pays one.', ...over });
    // Reported by the receiver, from their own app.
    const mine = harness({ parcel: walkUp, personByHash: people });
    await mine.events.publish(GlosEvent.Pudo.ParcelDisputeDecided, made({}));
    expect(mine.notifications.inboxFor('did:person:rx')).toEqual([expect.objectContaining({ kind: 'claim_decided', title: 'A damage claim report was made for parcel P1', body: 'It holds the record of who held your parcel, and the photographs. Open the parcel to read it, or to pass it to an insurer.', data: { parcelId: 'P1' } })]);
    expect(mine.notifications.inboxFor('did:person:tx')).toEqual([expect.objectContaining({ title: 'A problem was reported on parcel P1', body: 'A damage claim report was made. A copy is yours: open the parcel in your app to read it, keep the file, or pass it to an insurer.' })]);
    // Nothing in either says "upheld" or "not upheld": nobody judged anything.
    const words = [...mine.notifications.inboxFor('did:person:rx'), ...mine.notifications.inboxFor('did:person:tx')].map((n) => `${n.title} ${n.body}`).join(' ');
    expect(words).not.toMatch(/upheld|decided|owed/);

    // Reported by the shop, at its counter: the receiver may not have been there, and the parcel can still be collected.
    const counter = harness({ parcel: walkUp, personByHash: people });
    await counter.events.publish(GlosEvent.Pudo.ParcelDisputeDecided, made({ origin: 'counter', raisedBy: 'did:agent:9' }));
    expect(counter.notifications.inboxFor('did:person:rx')).toEqual([expect.objectContaining({ title: 'The shop reported a problem with parcel P1', body: 'A damage claim report was made, and it is on the parcel in your app. The parcel can still be collected.' })]);
    expect(counter.notifications.inboxFor('did:agent:9')).toEqual([expect.objectContaining({ kind: 'claim_decided', title: 'The damage claim report for parcel P1 is made', body: 'The receiver has it in their app. It is on your shelf at Amber-2 · C2, and can be handed over as any parcel.' })]);
    // A report somebody filed from their app is not answered to a shop, and one person on both ends is told once.
    const self = harness({ parcel: { receiverPhoneHash: 'hash-rx', senderPhoneHash: 'hash-rx' }, personByHash: people });
    await self.events.publish(GlosEvent.Pudo.ParcelDisputeDecided, made({}));
    expect(self.notifications.inboxFor('did:person:rx').map((n) => n.title)).toEqual(['A damage claim report was made for parcel P1']);
  });

  it('is silent, without throwing into the bus, when nobody on the parcel has an account or the parcel is gone', async () => {
    const none = harness({ parcel: walkUp, personByHash: {} });
    await expect(none.events.publish(GlosEvent.Pudo.ParcelDisputeDecided, decided({}))).resolves.not.toThrow();
    expect([...none.notifications.inboxFor('did:person:rx'), ...none.notifications.inboxFor('did:person:tx')]).toEqual([]);
    const gone = harness({ parcel: null });
    await expect(gone.events.publish(GlosEvent.Pudo.ParcelDisputeDecided, decided({}))).resolves.not.toThrow();
  });
});

describe('NotificationDispatcher — a freight claim that nobody of ours decides', () => {
  it('tells the claimant where the report is, and nothing about an outcome', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.FreightClaimDecided, { freightId: 'f1', code: 'FRT-9', decision: 'report_only', award: 0, note: 'No company of the network decides a claim on this load or pays one.', posterDid: 'did:shop:p', claimantDid: 'did:shop:p' });
    const told = notifications.inboxFor('did:shop:p');
    expect(told).toEqual([expect.objectContaining({ kind: 'claim_decided', title: 'A damage claim report was made for FRT-9', body: 'Nobody of the network decides it or pays. The consignment note, frozen with your claim on it, is the report: open the load to read it, and to pass it on by a link to the carrier or an insurer.' })]);
    expect(`${told[0].title} ${told[0].body}`).not.toMatch(/upheld|rejected|credited/);
    // A decision a company that stated cover made is still told as one.
    await events.publish(GlosEvent.Pudo.FreightClaimDecided, { freightId: 'f2', code: 'FRT-10', decision: 'partly_upheld', award: 120, note: 'Two boxes short of the manifest', posterDid: 'did:shop:p', claimantDid: 'did:shop:p' });
    expect(notifications.inboxFor('did:shop:p').map((n) => n.title)).toEqual(['Your claim on FRT-10 was upheld in part', 'A damage claim report was made for FRT-9']);
  });
});

describe('notification deep links resolve to a page that exists', () => {
  const rx = { 'hash-rx': { personDid: 'did:person:rx' } };
  const store = { 'did:agent:9': { shopName: "Mama Sarah's" } };
  const shelfParcel = {
    parcelId: 'PUD-1',
    receiverPhoneHash: 'hash-rx',
    destAgentDid: 'did:agent:9',
    destZone: 'Westlands',
  };

  it('sends the final notice somewhere the send app can actually open', async () => {
    const { notifications, dispatcher } = harness({
      parcel: shelfParcel,
      personByHash: rx,
      agents: store,
      unclaimedSweep: () => [{ parcelId: 'PUD-1' }],
    });
    await dispatcher.sweepShelf();

    // By its payload rather than its tag: the durable inbox record deliberately drops `tag`, which is a
    // push-collapsing hint for the service worker and not a fact about the notification.
    const notice = notifications.inboxFor('did:person:rx').find((n) => n.data?.parcelId === 'PUD-1');
    expect(notice).toBeDefined();
    // What holding costs is said as money: an amount AND what it is an amount of.
    expect(notice!.body).toContain('Holding now costs KES 0.10 a day');
    // A path segment is the bug. Home, or home with a selection — nothing else is served.
    expect(notice!.link).toBe('/?parcel=PUD-1');
    expect(notice!.link === '/' || notice!.link!.startsWith('/?')).toBe(true);
  });
});

describe('NotificationDispatcher — FP3: the driver whose claimed load was withdrawn', () => {
  it('tells the claiming driver why, with the destination and the reason', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.FreightCancelled, { freightId: 'frt_9', code: 'FRT-009', driverDid: 'd-amos', reason: 'Customer changed their mind', by: 'shipper', destLabel: 'Riverside Corner' });
    const inbox = notifications.inboxFor('d-amos');
    expect(inbox).toHaveLength(1);
    expect(inbox[0]).toMatchObject({ kind: 'load_cancelled', title: 'Load FRT-009 was cancelled' });
    expect(inbox[0].body).toBe('The sender withdrew FRT-009 to Riverside Corner before pickup: Customer changed their mind. Nothing to collect; your capacity is free again.');
  });

  it('says nothing when nobody had claimed the load', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.FreightCancelled, { freightId: 'frt_8', code: 'FRT-008', reason: 'No longer needed', by: 'shipper' });
    expect(notifications.inboxFor('d-amos')).toHaveLength(0);
  });
});

describe('NotificationDispatcher — FP3b: the sender whose load could not be delivered, and the claimant whose claim was decided', () => {
  it('tells the sender what happened at the door, and that the driver still has the goods', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.FreightDeliveryFailed, { freightId: 'frt_7', code: 'FRT-007', posterDid: 'did:shop:p', outcome: 'absent', note: 'Gate locked', destLabel: 'Riverside Corner', attempts: 1 });
    const inbox = notifications.inboxFor('did:shop:p');
    expect(inbox).toHaveLength(1);
    expect(inbox[0]).toMatchObject({ kind: 'freight_problem', title: 'Load FRT-007 could not be delivered' });
    expect(inbox[0].body).toContain('nobody was there to receive it — "Gate locked". The driver still has the goods.');
    // The place keeps no receiving hours: nothing is said of them.
    expect(inbox[0].body).not.toContain('receiving hours');
  });

  it('2026-12-25 — says whether the driver was there inside or outside the receiving hours the place keeps, where it keeps them', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.FreightDeliveryFailed, { freightId: 'frt_9', code: 'FRT-009', posterDid: 'did:shop:p', outcome: 'absent', destLabel: 'Riverside Corner', attempts: 1, door: 'outside' });
    await events.publish(GlosEvent.Pudo.FreightDeliveryFailed, { freightId: 'frt_10', code: 'FRT-010', posterDid: 'did:shop:q', outcome: 'refused', destLabel: 'Riverside Corner', attempts: 1, door: 'inside', decideBy: '2026-10-29T08:00:00.000Z', pickupLabel: 'Depot' });
    expect(notifications.inboxFor('did:shop:p')[0].body).toContain('Riverside Corner (outside the receiving hours the place keeps)');
    expect(notifications.inboxFor('did:shop:q')[0].body).toContain('The driver was at Riverside Corner (inside the receiving hours the place keeps) and the receiver refused it');
  });

  it('2026-12-25 — tells the shipper at once that the place its load goes to takes no goods on the load’s day; the notice opens the load', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.OrderDoorClosed, { freightId: 'frt_12', code: 'FRT-012', shipperDid: 'did:shop:p', day: '2027-01-01', name: 'Duka Wholesale', place: 'Duka goods-in' });
    const inbox = notifications.inboxFor('did:shop:p');
    expect(inbox).toHaveLength(1);
    expect(inbox[0]).toMatchObject({ kind: 'order_left_out', data: { freightId: 'frt_12' } });
    expect(inbox[0].link).toBe('/?load=frt_12');
    expect(inbox[0].title).toBe('Load FRT-012: Duka goods-in receives no goods on 2027-01-01');
    expect(inbox[0].body).toBe('Duka Wholesale now keeps Duka goods-in closed for goods on 2027-01-01, the day load FRT-012 must arrive. Agree another day with them and with your carrier: a driver who comes that day finds the door closed.');
    // Once for a day is the dispatch service's own word (tellDoorClosed): what it publishes is said, each time.
  });

  it('tells the sender of goods refused at the door that it decides where they go, and by when — with no answer, back at its cost', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.FreightDeliveryFailed, { freightId: 'frt_8', code: 'FRT-008', posterDid: 'did:shop:p', outcome: 'refused', note: 'Wrong colour', destLabel: 'Riverside Corner', attempts: 1, decideBy: '2026-10-29T08:00:00.000Z', pickupLabel: 'Depot' });
    const [n] = notifications.inboxFor('did:shop:p');
    expect(n).toMatchObject({ kind: 'freight_problem', title: 'Load FRT-008 was refused at the door' });
    expect(n.body).toBe('The driver was at Riverside Corner and the receiver refused it — "Wrong colour". The driver keeps the goods until you say where they go: back to Depot, to another place, or given up — you pay the way. With no answer by 29 Oct at 08:00 UTC, they go back to Depot, at your cost.');
  });

  it('reminds the sender before the 48 hours end; tells the driver what to do with the goods, and the sender where the deadline sent them', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.FreightRefusalReminder, { freightId: 'frt_8', code: 'FRT-008', decideBy: '2026-10-29T08:00:00.000Z', pickupLabel: 'Depot', destLabel: 'Riverside Corner', posterDid: 'did:shop:p' });
    expect(notifications.inboxFor('did:shop:p')[0]).toMatchObject({ title: 'Load FRT-008: the refused goods go back by 29 Oct at 08:00 UTC', body: 'The goods refused at Riverside Corner go back to Depot by 29 Oct at 08:00 UTC, at your cost — unless you say they go to another place, or that you give them up.' });
    await events.publish(GlosEvent.Pudo.FreightRefusalDecided, { freightId: 'frt_8', code: 'FRT-008', choice: 'back', byDeadline: true, driverDid: 'did:driver:d', posterDid: 'did:shop:p', destLabel: 'Depot', returnFreightId: 'frt_9', returnCode: 'FRT-009' });
    expect(notifications.inboxFor('did:driver:d')[0]).toMatchObject({ kind: 'load_instructions', title: 'Load FRT-008: take the goods to Depot', body: 'No answer in 48 hours: they go back to where they were picked up. Carry the refused goods to Depot as load FRT-009 — it is in your loads, at your vehicle’s price. Deliver it as any other.' });
    expect(notifications.inboxFor('did:shop:p')[0]).toMatchObject({ title: 'Load FRT-008: the refused goods are going back', body: 'With no answer in 48 hours, the goods refused at the door go back to Depot as load FRT-009, at your cost.' });
    // 2026-12-27 — the notice opens the load they carry on, on its own sheet.
    expect(notifications.inboxFor('did:driver:d')[0].link).toBe('/?go=loads&load=frt_9');
    // Given up by the sender itself: the driver told what that means; the sender, who decided, is not told again.
    await events.publish(GlosEvent.Pudo.FreightRefusalDecided, { freightId: 'frt_7', code: 'FRT-007', choice: 'give_up', byDeadline: false, driverDid: 'did:driver:e', posterDid: 'did:shop:q' });
    expect(notifications.inboxFor('did:driver:e')[0].body).toBe('The sender gave the refused goods up. The receiver may keep them if it will; otherwise your company disposes of them, and any cost of that is the sender’s.');
    expect(notifications.inboxFor('did:driver:e')[0].link).toBe('/?go=loads');
  });

  it('tells the sender of a part refused at the handover, with the delivery: where those packages go is theirs to say, and by when (2026-10-27)', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.FreightDelivered, { freightId: 'frt_10', code: 'FRT-010', posterDid: 'did:shop:r', destLabel: 'Riverside Corner', receivedBy: 'Wanjiru', exceptions: [{ kind: 'short', count: 1 }, { kind: 'refused', count: 2 }], refusedPart: { packages: 2, of: 10, decideBy: '2026-10-29T08:00:00.000Z', pickupLabel: 'Depot' } });
    const n = notifications.inboxFor('did:shop:r')[0];
    expect(n).toMatchObject({ kind: 'freight_problem', title: 'FRT-010 was delivered — 2 of 10 packages refused' });
    expect(n.body).toBe('Handed over to Wanjiru at Riverside Corner. The receiver found 1 package short: it is on the consignment note. 2 of the 10 packages were refused: the driver keeps them until you say where they go — back to Depot, to another place, or given up — you pay the way. With no answer by 29 Oct at 08:00 UTC, they go back to Depot, at your cost.');
    expect(notifications.inboxFor('did:shop:q')).toHaveLength(0);
  });

  it('tells the claimant the decision, the money when there is any, and the reason', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.FreightClaimDecided, { freightId: 'frt_7', code: 'FRT-007', decision: 'partly_upheld', award: 120, note: 'Two boxes short of the manifest', posterDid: 'did:shop:p', claimantDid: 'ven_1' });
    expect(notifications.inboxFor('ven_1')[0]).toMatchObject({ kind: 'claim_decided', title: 'Your claim on FRT-007 was upheld in part', body: '120.00 is credited to your balance. Two boxes short of the manifest' });
    expect(notifications.inboxFor('did:shop:p')).toHaveLength(0);
  });
});

/**
 * ONBOARDING — the loose end: a shop that registered and heard nothing.
 *
 * The console could see these shops and could even name the missing papers. The applicant, who is the
 * only party able to finish the job, was told nothing at all — so an application that stopped looked
 * from the inside exactly like one that had been submitted and was being reviewed.
 */
describe('NotificationDispatcher — onboarding: the applicant is told what is missing', () => {
  it('names the missing documents the moment they finish registering', async () => {
    const shop: { status: AgentStatus; shopName: string } = { status: 'DRAFT', shopName: 'Yukel Shop' };
    const { events, notifications } = harness({ signups: { 'did:agent:new': shop } });
    await events.publish(GlosEvent.Pudo.AgentRegistered, { did: 'did:agent:new', shopName: 'Yukel Shop' });
    const inbox = notifications.inboxFor('did:agent:new');
    expect(inbox).toHaveLength(1);
    expect(inbox[0]).toMatchObject({ kind: 'signup_incomplete', title: 'Your shop application is not finished' });
    // Named, not counted: "3 missing" is a number somebody has to ring us to decode.
    expect(inbox[0].body).toBe('We still need a copy of your ID, your trading licence and photos of the shop. Nobody is reviewing it until then.');
    // …and it says nobody is reviewing it, which is the thing they had assumed was happening.
  });

  it('says it ONCE per gap, and says it again when the gap changes', async () => {
    const shop: { status: AgentStatus; kyc?: { idCopyRef?: string }; signupNudgedFor?: string } = { status: 'DRAFT' };
    const { events, notifications, dispatcher } = harness({ signups: { 'did:agent:s': shop } });
    await events.publish(GlosEvent.Pudo.AgentRegistered, { did: 'did:agent:s' });
    expect(notifications.inboxFor('did:agent:s')).toHaveLength(1);

    // A sweep over an unchanged gap adds nothing: a notification repeated on a timer is how an inbox
    // becomes a thing people stop reading.
    expect(await dispatcher.sweepSignups()).toBe(0);
    expect(notifications.inboxFor('did:agent:s')).toHaveLength(1);

    // They send the ID. That is progress, so what is LEFT is news again.
    shop.kyc = { idCopyRef: 'med_id' };
    expect(await dispatcher.sweepSignups()).toBe(1);
    const inbox = notifications.inboxFor('did:agent:s');
    expect(inbox).toHaveLength(2);
    expect(inbox[0].body).toBe('We still need your trading licence and photos of the shop. Nobody is reviewing it until then.');
  });

  it('tells a shop that was REJECTED what was wrong with it', async () => {
    const shop: { status: AgentStatus; kycRejection: { reason: string; at: string } } = { status: 'DRAFT', kycRejection: { reason: 'The trading licence had expired.', at: '2026-09-17T10:00:00.000Z' } };
    const { events, notifications } = harness({ signups: { 'did:agent:r': shop } });
    await events.publish(GlosEvent.Pudo.AgentKycRejected, { did: 'did:agent:r', reason: 'The trading licence had expired.' });
    const inbox = notifications.inboxFor('did:agent:r');
    expect(inbox[0]).toMatchObject({ kind: 'signup_rejected', title: 'Your application needs another look' });
    // The REASON travels with the refusal. A rejection they cannot act on leaves them where silence did.
    expect(inbox[0].body).toContain('The trading licence had expired.');
    expect(inbox[0].body).toContain('Send the documents again');
  });

  it('sweeps up everyone who was already stuck before any of this existed', async () => {
    // Nothing happens when a person goes quiet, so no event will ever fire for these two. The sweep is
    // the only shape that fits the absence of an event — the uncollected shelf's reasoning exactly.
    const { notifications, dispatcher } = harness({
      signups: {
        'did:agent:old': { status: 'DRAFT' },
        'did:agent:unfunded': { status: 'APPROVED_UNFUNDED' },
        'did:agent:live': { status: 'ACTIVE' }, // nothing to say to a shop that is simply open
      },
    });
    expect(await dispatcher.sweepSignups()).toBe(2);
    expect(notifications.inboxFor('did:agent:old')).toHaveLength(1);
    expect(notifications.inboxFor('did:agent:unfunded')[0]).toMatchObject({ title: 'One step left to open' });
    expect(notifications.inboxFor('did:agent:live')).toHaveLength(0);
  });

  it('stamps the shop even when the notification cannot be delivered, so no backlog builds up', async () => {
    // The uncollected-reminder rule: a shop that enables notifications next week must not be greeted by
    // a pile of nudges about one gap it has been sitting in all along.
    const shop: { status: AgentStatus; signupNudgedFor?: string } = { status: 'DRAFT' };
    const { dispatcher } = harness({ signups: { 'did:agent:q': shop } });
    await dispatcher.sweepSignups();
    expect(shop.signupNudgedFor).toBe('missing:id,licence,photos');
  });
});

/*
 * 2026-11-02 — A NOTICE THAT ASKS FOR AN ANSWER SAYS WHERE IT IS ANSWERED (the owner: "on the notifications on the start
 * screen I need a 'mark as read' or 'respond' button, is that possible?"). The link is what a tapped notification opens
 * and what Open under it in the bell follows (frontend shared/launch.ts): a screen of the app that reads it
 * (`/?go=<screen>`), or the Send app's parcel (`/?parcel=<id>`) — a query on the app root, never a path.
 */
describe('NotificationDispatcher — a notice that asks for an answer points at where it is answered', () => {
  const linkOf = (notifications: NotificationService, did: string, kind: string) => notifications.inboxFor(did).find((n) => n.kind === kind)?.link;

  it('sends the fleet office to Runs for a claim and for space sold, to Orders for an order handed on, to Drivers for a licence card', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.DepartureClaimOpened, { departureId: 'dep_1', bookingId: 'bk_1', managerDid: 'did:fleet:1', shipperDid: 'did:biz:1', company: 'Kilima', lineName: 'Nairobi–Mombasa', load: 'BK-1', kind: 'damaged', description: 'Two cartons crushed', currency: 'KES' });
    await events.publish(GlosEvent.Pudo.DepartureBooked, { departureId: 'dep_1', bookingId: 'bk_2', managerDid: 'did:fleet:1', lineName: 'Nairobi–Mombasa', shipperDid: 'did:biz:1', description: 'Bricks', weightKg: 400, price: 9000, currency: 'KES' });
    await events.publish(GlosEvent.Pudo.OrderHandedOn, { what: 'offered', fromFleetDid: 'did:fleet:2', fromFleetName: 'Pwani', toFleetDids: ['did:fleet:1'], count: 1, code: 'ORD-1', weightKg: 800, days: ['2026-11-03'] });
    await events.publish(GlosEvent.Pudo.DriverLicenceSent, { did: 'did:drv:1', displayName: 'Amos K.', expiresAt: '2027-11-01', managerDid: 'did:fleet:1' });
    expect(linkOf(notifications, 'did:fleet:1', 'claim_opened')).toBe('/?go=runs');
    expect(linkOf(notifications, 'did:fleet:1', 'space_sold')).toBe('/?go=runs');
    expect(linkOf(notifications, 'did:fleet:1', 'order_handed_on')).toBe('/?go=orders');
    expect(linkOf(notifications, 'did:fleet:1', 'papers_sent')).toBe('/?go=drivers');
  });

  it('asks the driver and the office "were you paid?" under Earnings, where it is answered', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.FreightPaidDirectAsked, { freightId: 'frt_1', code: 'FRT-1', amount: 5000, currency: 'KES', driverDid: 'did:drv:1', officeDid: 'did:fleet:1' });
    expect(linkOf(notifications, 'did:drv:1', 'freight_paid_direct')).toBe('/?go=earnings');
    expect(linkOf(notifications, 'did:fleet:1', 'freight_paid_direct')).toBe('/?go=earnings');
  });

  it('opens the parcel, with its code, for a person told it arrived — and for a report on it', async () => {
    const people = { 'hash-rx': { personDid: 'did:person:rx' }, 'hash-tx': { personDid: 'did:person:tx' } };
    const ready = harness({ parcel: { receiverPhoneHash: 'hash-rx', destAgentDid: 'did:agent:9', destZone: 'Westlands' }, personByHash: people, agents: { 'did:agent:9': { shopName: "Mama Sarah's" } } });
    await ready.events.publish(GlosEvent.Pudo.ParcelReadyForPickup, { parcelId: 'PUD-7' });
    expect(linkOf(ready.notifications, 'did:person:rx', 'parcel_ready')).toBe('/?parcel=PUD-7');

    const report = harness({ parcel: { receiverPhoneHash: 'hash-rx', senderPhoneHash: 'hash-tx', binSlot: 'Amber-2' }, personByHash: people });
    await report.events.publish(GlosEvent.Pudo.ParcelDisputeDecided, { parcelId: 'PUD-8', decision: 'report_only', award: 0, note: 'Crushed corner.', origin: 'counter', raisedBy: 'did:agent:9' });
    expect(linkOf(report.notifications, 'did:person:rx', 'claim_decided')).toBe('/?parcel=PUD-8');
    expect(linkOf(report.notifications, 'did:person:tx', 'claim_decided')).toBe('/?parcel=PUD-8');
    // The shop that raised it reads it at its counter: home, as before — a parcel's link means nothing in the Shop app.
    expect(linkOf(report.notifications, 'did:agent:9', 'claim_decided')).toBe('/');
  });

  // 2026-12-09 — loads the office moved, not confirmed at the meeting two hours on (w4-console 1): the office, by both drivers' names,
  // the broken-down vehicle's upkeep sheet one tap away — and never who in the office moved them.
  it('tells the office of a hand-over not confirmed at the meeting, opening the vehicle it moved them from', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.HandoverUnconfirmed, { fleetDid: 'did:fleet:1', breakdownId: 'brk_1', vehicleId: 'veh_9', plate: 'KDA 001A', giverName: 'Amos K.', takerName: 'Baraka O.', when: '9 Dec 2026 at 10:00', at: '2026-12-09T07:00:00.000Z', zone: 'Africa/Nairobi' });
    const [n] = notifications.inboxFor('did:fleet:1');
    expect(n).toMatchObject({ kind: 'vehicle_breakdown', title: 'Amos K. has not yet confirmed handing the loads to Baraka O.', link: '/?go=vehicles&vehicle=veh_9', data: { breakdownId: 'brk_1', vehicleId: 'veh_9' } });
    expect(n.body).toMatch(/^The loads of KDA 001A were moved to Baraka O\., .+, and nobody has read Baraka O\.’s badge at the meeting since\. Call Amos K\. or Baraka O\. to check the loads changed hands\.$/);
    // A notice with no office to tell says nothing.
    await events.publish(GlosEvent.Pudo.HandoverUnconfirmed, { breakdownId: 'brk_2', vehicleId: 'veh_9', plate: 'KDA 001A', takerName: 'Baraka O.', when: 'x', at: '2026-12-09T07:00:00.000Z' });
    expect(notifications.inboxFor('did:fleet:1')).toHaveLength(1);
  });

  // 2026-12-09 (w4-console gap 4) — the driver the loads were with is reminded at the same moment, in their own bell: read the badge
  // of the driver named before handing anything over, "Hand my loads over" one tap away — and never who in the office moved them.
  it('reminds the driver handing over, opening the hand-over where the badge is read', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.HandoverUnconfirmed, { fleetDid: 'did:fleet:1', breakdownId: 'brk_1', giverDid: 'did:drv:amos', vehicleId: 'veh_9', plate: 'KDA 001A', giverName: 'Amos K.', takerName: 'Baraka O.', when: '9 Dec 2026 at 10:00', at: '2026-12-09T07:00:00.000Z', zone: 'Africa/Nairobi' });
    const [r] = notifications.inboxFor('did:drv:amos');
    expect(r).toMatchObject({ kind: 'vehicle_breakdown', title: 'Read the badge of Baraka O. before you hand over the loads', link: '/?go=hand-over', data: { breakdownId: 'brk_1' } });
    expect(r.body).toMatch(/^Your office moved the loads of KDA 001A to Baraka O\., .+\. When you meet, tap this notice, scan the badge on their phone and confirm it is them before you hand anything over\.$/);
    expect(notifications.inboxFor('did:fleet:1')).toHaveLength(1);
  });

  // 2026-12-09 (w4-console round 4; common practice: news that asks nothing of them is kept in the bell, not rung) — the office
  // confirmed the hand-over by phone: the driver the loads were with is told quietly, naming who they went to; Home one tap away.
  it('tells the driver handing over, quietly, that the office confirmed the hand-over by phone', async () => {
    const { events, notifications } = harness({});
    const notify = jest.spyOn(notifications, 'notify');
    await events.publish(GlosEvent.Pudo.HandoverConfirmedByPhone, { giverDid: 'did:drv:amos', breakdownId: 'brk_1', vehicleId: 'veh_9', plate: 'KDA 001A', takerName: 'Baraka O.', at: '2026-12-09T07:00:00.000Z' });
    const [n] = notifications.inboxFor('did:drv:amos');
    expect(n).toMatchObject({ kind: 'vehicle_breakdown', title: 'The office confirmed your hand-over to Baraka O. by phone', body: 'No badge waits to be read for the loads of KDA 001A now.', link: '/?go=home', data: { breakdownId: 'brk_1', vehicleId: 'veh_9' } });
    // Quiet, and (round 6) in place of the unread reminder to read the badge.
    expect(notify).toHaveBeenCalledWith('did:drv:amos', expect.anything(), { push: false, replaces: true });
    // No driver to tell: nothing said.
    await events.publish(GlosEvent.Pudo.HandoverConfirmedByPhone, { breakdownId: 'brk_2', vehicleId: 'veh_9', plate: 'KDA 001A', takerName: 'Baraka O.', at: 'x' });
    expect(notify).toHaveBeenCalledTimes(1);
  });

  // 2026-12-10 (w4-console round 5) — a hand-over closed unconfirmed: the driver handing over (Home one tap away) and the office (the
  // vehicle one tap away), quietly, the office told why; one closed as it was told reminds the driver of no badge to read.
  it('tells the driver handing over and the office, quietly, that a hand-over closed unconfirmed, and why', async () => {
    const { events, notifications } = harness({});
    const notify = jest.spyOn(notifications, 'notify');
    const base = { fleetDid: 'did:fleet:1', giverDid: 'did:drv:amos', breakdownId: 'brk_1', vehicleId: 'veh_9', plate: 'KDA 001A', takerName: 'Baraka O.', days: 30, at: '2026-12-09T07:00:00.000Z' };
    await events.publish(GlosEvent.Pudo.HandoverClosedUnconfirmed, { ...base, why: 'unconfirmed_too_long' });
    const [d] = notifications.inboxFor('did:drv:amos');
    expect(d).toMatchObject({ kind: 'vehicle_breakdown', title: 'Your hand-over to Baraka O. was closed without a badge read', body: 'Nothing waits for you to read for the loads of KDA 001A now.', link: '/?go=home' });
    const [o] = notifications.inboxFor('did:fleet:1');
    expect(o).toMatchObject({ kind: 'vehicle_breakdown', title: 'Hand-over of KDA 001A to Baraka O. closed, never confirmed', link: '/?go=vehicles&vehicle=veh_9' });
    expect(o.body).toBe('Closed 30 days after the loads were moved. Nobody read Baraka O.’s badge at the meeting, and nobody confirmed it by phone.');
    expect(notify.mock.calls.map((c) => [c[0], c[2]])).toEqual([
      ['did:drv:amos', { push: false, replaces: true }],
      ['did:fleet:1', { push: false, replaces: true }],
    ]);
    await events.publish(GlosEvent.Pudo.HandoverClosedUnconfirmed, { ...base, breakdownId: 'brk_2', why: 'breakdown_ended' });
    expect(notifications.inboxFor('did:fleet:1').map((n) => n.body)).toContain('Closed because the breakdown ended. Nobody read Baraka O.’s badge at the meeting, and nobody confirmed it by phone.');
    // Closed as the office was told (round 6): ONE notice to the office, saying it was not confirmed and is closed now; the driver is
    // not reminded to read a badge, and is told it closed.
    const office = () => notifications.inboxFor('did:fleet:1').filter((n) => (n.data as { breakdownId?: string })?.breakdownId === 'brk_3');
    await events.publish(GlosEvent.Pudo.HandoverUnconfirmed, { fleetDid: 'did:fleet:1', breakdownId: 'brk_3', giverDid: 'did:drv:kim', vehicleId: 'veh_9', plate: 'KDA 001A', giverName: 'Kim', takerName: 'Baraka O.', when: 'x', at: '2026-12-09T07:00:00.000Z', closedNow: true });
    await events.publish(GlosEvent.Pudo.HandoverClosedUnconfirmed, { ...base, breakdownId: 'brk_3', giverDid: 'did:drv:kim', why: 'breakdown_ended', officeToldAlready: true });
    expect(office()).toHaveLength(1);
    expect(office()[0].body).toMatch(/Call Kim or Baraka O\. to check the loads changed hands\. It is closed now, as the breakdown has ended\.$/);
    expect(notifications.inboxFor('did:drv:kim').map((n) => n.title)).toEqual(['Your hand-over to Baraka O. was closed without a badge read']);
  });

  // 2026-12-10 (w4-console round 6) — the driver's reminder to read the badge gives way, while unread, to the notice that it was
  // confirmed by phone or closed unconfirmed: the bell says what holds now. One already read stays, as what happened; another
  // hand-over's reminder is not touched.
  it('replaces the unread reminder to read the badge with the notice that the hand-over was confirmed by phone, or closed', async () => {
    const { events, notifications } = harness({});
    const remind = (breakdownId: string, at: string) =>
      events.publish(GlosEvent.Pudo.HandoverUnconfirmed, { fleetDid: 'did:fleet:1', breakdownId, giverDid: 'did:drv:amos', vehicleId: 'veh_9', plate: 'KDA 001A', giverName: 'Amos K.', takerName: 'Baraka O.', when: 'x', at });
    const A = '2026-12-09T07:00:00.000Z';
    const B = '2026-12-09T08:00:00.000Z';
    await remind('brk_1', A);
    await remind('brk_1', B);
    const titles = () => notifications.inboxFor('did:drv:amos').map((n) => n.title).sort();
    const REMIND = 'Read the badge of Baraka O. before you hand over the loads';
    expect(titles()).toEqual([REMIND, REMIND]);
    await events.publish(GlosEvent.Pudo.HandoverConfirmedByPhone, { giverDid: 'did:drv:amos', breakdownId: 'brk_1', vehicleId: 'veh_9', plate: 'KDA 001A', takerName: 'Baraka O.', at: A });
    expect(titles()).toEqual([REMIND, 'The office confirmed your hand-over to Baraka O. by phone'].sort());
    await events.publish(GlosEvent.Pudo.HandoverClosedUnconfirmed, { giverDid: 'did:drv:amos', breakdownId: 'brk_1', vehicleId: 'veh_9', plate: 'KDA 001A', takerName: 'Baraka O.', why: 'unconfirmed_too_long', days: 30, at: B });
    expect(titles()).toEqual(['The office confirmed your hand-over to Baraka O. by phone', 'Your hand-over to Baraka O. was closed without a badge read'].sort());
    // A reminder already read stays, as what happened.
    await remind('brk_2', A);
    const read = notifications.inboxFor('did:drv:amos').find((n) => (n.data as { breakdownId?: string })?.breakdownId === 'brk_2')!;
    notifications.markRead('did:drv:amos', read.id);
    await events.publish(GlosEvent.Pudo.HandoverConfirmedByPhone, { giverDid: 'did:drv:amos', breakdownId: 'brk_2', vehicleId: 'veh_9', plate: 'KDA 001A', takerName: 'Baraka O.', at: A });
    expect(notifications.inboxFor('did:drv:amos').filter((n) => (n.data as { breakdownId?: string })?.breakdownId === 'brk_2')).toHaveLength(2);
  });

  // 2026-12-10 (w4-console round 7) — the office's own "not yet confirmed" notice gives way, while unread, to a quiet line that the
  // hand-over was confirmed by phone, or to the line that it closed: every manager's bell says what holds now. The office's own word
  // adds nothing where no such notice waits unread; another hand-over's notice is not touched; one already read stays.
  it('replaces the office’s unread "not yet confirmed" notice with the word that it was confirmed by phone, or closed', async () => {
    const { events, notifications } = harness({});
    const notify = jest.spyOn(notifications, 'notify');
    const OFFICE = 'did:fleet:1';
    const A = '2026-12-09T07:00:00.000Z';
    const B = '2026-12-09T08:00:00.000Z';
    const tell = (breakdownId: string, at: string) =>
      events.publish(GlosEvent.Pudo.HandoverUnconfirmed, { fleetDid: OFFICE, breakdownId, vehicleId: 'veh_9', plate: 'KDA 001A', giverName: 'Amos K.', takerName: 'Baraka O.', when: 'x', at });
    const phoned = (breakdownId: string, at: string) =>
      events.publish(GlosEvent.Pudo.HandoverConfirmedByPhone, { fleetDid: OFFICE, breakdownId, vehicleId: 'veh_9', plate: 'KDA 001A', takerName: 'Baraka O.', at });
    const titles = () => notifications.inboxFor(OFFICE).map((n) => n.title).sort();
    const ASKS = 'Amos K. has not yet confirmed handing the loads to Baraka O.';
    const PHONED = 'Hand-over of KDA 001A to Baraka O. confirmed by phone';
    const CLOSED = 'Hand-over of KDA 001A to Baraka O. closed, never confirmed';
    await tell('brk_1', A);
    await tell('brk_1', B);
    expect(titles()).toEqual([ASKS, ASKS]);
    // The not-yet-confirmed notice still rings, and is kept under its tag.
    expect(notify).toHaveBeenNthCalledWith(1, OFFICE, expect.anything(), { replaces: true });
    await phoned('brk_1', A);
    expect(titles()).toEqual([ASKS, PHONED].sort());
    const line = notifications.inboxFor(OFFICE).find((n) => n.title === PHONED)!;
    expect(line).toMatchObject({ kind: 'vehicle_breakdown', body: 'Your office confirmed it by phone, in place of a badge read at the meeting. Nothing waits on it now.', link: '/?go=vehicles&vehicle=veh_9', data: { breakdownId: 'brk_1', vehicleId: 'veh_9' } });
    expect(notify).toHaveBeenLastCalledWith(OFFICE, expect.anything(), { push: false, replaces: true });
    await events.publish(GlosEvent.Pudo.HandoverClosedUnconfirmed, { fleetDid: OFFICE, breakdownId: 'brk_1', vehicleId: 'veh_9', plate: 'KDA 001A', takerName: 'Baraka O.', why: 'unconfirmed_too_long', days: 30, at: B });
    expect(titles()).toEqual([PHONED, CLOSED].sort());
    // Confirmed by phone with nothing waiting unread: the office's own word is not sent back to it.
    const before = notify.mock.calls.length;
    await phoned('brk_9', A);
    expect(notify.mock.calls.length).toBe(before);
    expect(titles()).toEqual([PHONED, CLOSED].sort());
    // A notice already read stays, as what happened, and nothing is added beside it.
    await tell('brk_2', A);
    const read = notifications.inboxFor(OFFICE).find((n) => (n.data as { breakdownId?: string })?.breakdownId === 'brk_2')!;
    notifications.markRead(OFFICE, read.id);
    await phoned('brk_2', A);
    expect(notifications.inboxFor(OFFICE).filter((n) => (n.data as { breakdownId?: string })?.breakdownId === 'brk_2').map((n) => n.title)).toEqual([ASKS]);
  });

  // 2026-12-09 (w4-console gap 1) — the office's other breakdown notices open the vehicle too: one broken down, where how it ended is
  // said and its loads moved; loads its drivers handed on with the code, on the vehicle they came from.
  it('opens the vehicle from the office’s notice of a breakdown, and of loads handed on with the code', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.VehicleBrokeDown, { fleetDid: 'did:fleet:1', plate: 'KDA 001A', carrier: 'Kilima', when: 'today at 10:00', breakdown: { breakdownId: 'brk_1', vehicleId: 'veh_9', cause: 'engine', note: 'Head gasket', aboard: [], held: [] }, tell: [] });
    await events.publish(GlosEvent.Pudo.VehicleLoadsHandedOver, {
      fleetDid: 'did:fleet:1',
      reloadedFreightIds: [],
      reloadedDepartureIds: [],
      carrier: 'Kilima',
      breakdownId: 'brk_1',
      fromVehicleId: 'veh_9',
      fromPlate: 'KDA 001A',
      fromDriverDid: 'did:drv:amos',
      fromDriverName: 'Amos K.',
      toDriverDid: 'did:drv:baraka',
      toVehicleId: 'veh_10',
      handover: { at: '2026-12-09T08:00:00.000Z', toDriverName: 'Baraka O.', toPlate: 'KDA 002A', loads: ['FRT-1'], proof: 'pass', by: 'Baraka O.' },
      tell: [],
    });
    const fleetLinks = notifications.inboxFor('did:fleet:1').map((n) => n.link);
    expect(fleetLinks).toEqual(['/?go=vehicles&vehicle=veh_9', '/?go=vehicles&vehicle=veh_9']);
  });

  it('every link is home, or home with a selection — never a path the build does not contain', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.DepartureClaimOpened, { departureId: 'dep_1', bookingId: 'bk_1', managerDid: 'did:fleet:1', shipperDid: 'did:biz:1', company: 'Kilima', lineName: 'L', load: 'BK-1', kind: 'short', description: 'x', currency: 'KES' });
    for (const n of notifications.inboxFor('did:fleet:1')) expect(n.link === '/' || /^\/\?[a-z]+=[^/]+$/.test(n.link ?? '')).toBe(true);
  });
});

/*
 * 2026-11-02 — A NOTICE TO WHOEVER POSTED A LOAD NAMES THE LOAD (the owner: "wire it in"). The poster may be a shop, a
 * store or a business, so the link is one for all three — `/?load=<freightId>` — and each app opens that load where it
 * reads its loads (frontend shared/launch.ts, kind `load`). `about` is the part of the load the notice concerns, where
 * plain: its road, its seals, a claim; with none it opens where the poster's answer waits.
 */
describe('NotificationDispatcher — a notice to a load’s poster names the load', () => {
  const P = 'did:biz:poster';
  const linkOf = (notifications: NotificationService, did: string, title: RegExp) => notifications.inboxFor(did).find((n) => title.test(n.title))?.link;

  it('refused at the door: the load, where the sender answers; nobody there: the load’s door, on its road', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.FreightDeliveryFailed, { freightId: 'frt_1', code: 'FRT-1', posterDid: P, outcome: 'refused', destLabel: 'Gate 3', attempts: 1, decideBy: '2026-11-04T10:00:00.000Z', pickupLabel: 'Depot' });
    await events.publish(GlosEvent.Pudo.FreightDeliveryFailed, { freightId: 'frt_2', code: 'FRT-2', posterDid: P, outcome: 'absent', destLabel: 'Gate 3', attempts: 1 });
    expect(linkOf(notifications, P, /FRT-1 was refused/)).toBe('/?load=frt_1');
    expect(linkOf(notifications, P, /FRT-2 could not be delivered/)).toBe('/?load=frt_2&about=road');
  });

  it('the driver says paid, or not paid — the load, where the answer is given', async () => {
    const { events, notifications } = harness({});
    const paid = { freightId: 'frt_3', code: 'FRT-3', amount: 5000, currency: 'KES', by: 'driver', driverName: 'Amos K.', posterDid: P };
    await events.publish(GlosEvent.Pudo.FreightPaidDirect, paid);
    await events.publish(GlosEvent.Pudo.FreightNotPaidDirect, { ...paid, freightId: 'frt_4', code: 'FRT-4' });
    expect(linkOf(notifications, P, /FRT-3: the driver says they were paid/)).toBe('/?load=frt_3');
    expect(linkOf(notifications, P, /FRT-4: the driver says they were not paid/)).toBe('/?load=frt_4');
  });

  it('refused goods: the reminder and what the deadline decided name the load they were refused on', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.FreightRefusalReminder, { freightId: 'frt_5', code: 'FRT-5', decideBy: '2026-11-04T10:00:00.000Z', pickupLabel: 'Depot', posterDid: P });
    await events.publish(GlosEvent.Pudo.FreightRefusalDecided, { freightId: 'frt_5', code: 'FRT-5', choice: 'back', byDeadline: true, posterDid: P, destLabel: 'Depot', returnFreightId: 'frt_5r', returnCode: 'FRT-5R' });
    expect(linkOf(notifications, P, /refused goods go back/)).toBe('/?load=frt_5');
    expect(linkOf(notifications, P, /refused goods are going back/)).toBe('/?load=frt_5');
  });

  it('on the road: held by an authority, a seal broken, the cold chain broken — each to its part of the load', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.FreightHeld, { freightId: 'frt_6', code: 'FRT-6', posterDid: P, carrierDid: 'did:fleet:1', held: { by: 'customs', since: '2026-11-02T08:00:00.000Z' } });
    await events.publish(GlosEvent.Pudo.FreightSealBroken, { freightId: 'frt_7', code: 'FRT-7', posterDid: P, seal: { number: 'S-1', broken: { cause: 'customs' } } });
    await events.publish(GlosEvent.Pudo.FreightTempBreach, { freightId: 'frt_8', code: 'FRT-8', posterDid: P, reading: { celsius: 12, at: '2026-11-02T08:00:00.000Z', band: { minC: 2, maxC: 8 } } });
    await events.publish(GlosEvent.Pudo.UnitHeld, { unitType: 'load', unitId: 'frt_9', ref: 'FRT-9', finding: 'seal_broken', where: 'at the hub', posterDid: P });
    expect(linkOf(notifications, P, /FRT-6 is held/)).toBe('/?load=frt_6&about=road');
    expect(linkOf(notifications, P, /seal on load FRT-7/)).toBe('/?load=frt_7&about=seals');
    expect(linkOf(notifications, P, /cold chain on load FRT-8/)).toBe('/?load=frt_8&about=road');
    expect(linkOf(notifications, P, /FRT-9 is held/)).toBe('/?load=frt_9&about=road');
    // The fleet that carries it reads it at home: a load's link means nothing in the Fleet app.
    expect(linkOf(notifications, 'did:fleet:1', /FRT-6 is held/)).toBe('/');
  });

  it('its claim decided: the load, on its claim — a receiver who claimed is told at home', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.FreightClaimDecided, { freightId: 'frt_10', code: 'FRT-10', decision: 'upheld', award: 0, note: 'Two cartons.', posterDid: P, claimantDid: P });
    await events.publish(GlosEvent.Pudo.FreightClaimDecided, { freightId: 'frt_11', code: 'FRT-11', decision: 'rejected', award: 0, note: 'Whole.', posterDid: P, claimantDid: 'did:biz:receiver' });
    expect(linkOf(notifications, P, /FRT-10/)).toBe('/?load=frt_10&about=claim');
    expect(linkOf(notifications, 'did:biz:receiver', /FRT-11/)).toBe('/');
  });

  it('delivered, handed back, a breakdown: the load — and the office that put a driver on it is told at home', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.FreightDelivered, { freightId: 'frt_12', code: 'FRT-12', posterDid: P, receivedBy: 'Wanjiru' });
    await events.publish(GlosEvent.Pudo.FreightHandedBack, { freightId: 'frt_13', code: 'FRT-13', reason: 'Puncture', posterDid: P, managerDid: 'did:fleet:1' });
    await events.publish(GlosEvent.Pudo.VehicleBrokeDown, {
      plate: 'KDA 001A',
      carrier: 'Kilima',
      when: 'today at 10:00',
      breakdown: { breakdownId: 'bd_1' },
      tell: [
        { shipperDid: P, kind: 'freight', state: 'aboard', label: 'FRT-14', freightId: 'frt_14' },
        { shipperDid: 'did:biz:booked', kind: 'booking', state: 'aboard', label: 'BK-1', lineName: 'Nairobi–Mombasa', departureId: 'dep_1' },
      ],
    });
    expect(linkOf(notifications, P, /FRT-12 was delivered/)).toBe('/?load=frt_12');
    expect(linkOf(notifications, P, /FRT-13 was handed back/)).toBe('/?load=frt_13');
    expect(linkOf(notifications, 'did:fleet:1', /FRT-13 was handed back/)).toBe('/');
    expect(linkOf(notifications, P, /FRT-14: the vehicle carrying it broke down/)).toBe('/?load=frt_14&about=road');
    // Space on a run is a booking, not a load: its run (2026-11-02, below).
    expect(linkOf(notifications, 'did:biz:booked', /broke down/)).toBe('/?run=dep_1');
  });

  it('every load link is a query on the app root, and names the load', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.FreightDeliveryFailed, { freightId: 'frt_1', code: 'FRT-1', posterDid: P, outcome: 'unreachable', attempts: 2 });
    for (const n of notifications.inboxFor(P)) expect(n.link).toMatch(/^\/\?load=frt_1(&about=(road|seals|claim))?$/);
  });
});

/*
 * 2026-11-02 — ONE TAP, AND IT OPENS (the owner: "yes, just to keep drivers' safety in mind, we must reduce the tapping,
 * so that's why it should open"). Space booked on a run names its run and booking (`/?run=…&booking=…`), opened where
 * a shop or a business reads its bookings; a driver's notice names the screen where the driver acts on it.
 */
describe('NotificationDispatcher — space booked on a run names the run, and the booking', () => {
  const S = 'did:biz:shipper';
  const linkOf = (notifications: NotificationService, did: string, title: RegExp) => notifications.inboxFor(did).find((n) => title.test(n.title))?.link;
  const run = { departureId: 'dep_1', company: 'Kilima', lineName: 'Nairobi–Mombasa' };

  it('called off, given back, a claim answered, another vehicle, delivered — each to its run, and its booking where named', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.DepartureCancelled, { ...run, originZone: 'Nairobi', destZone: 'Mombasa', leavesAt: '2026-11-03T06:00:00.000Z', shippers: [S], reason: 'The truck broke down' });
    await events.publish(GlosEvent.Pudo.DepartureBookingCancelled, { ...run, bookingId: 'bk_1', managerDid: 'did:fleet:1', shipperDid: S, kind: 'sold', by: 'did:fleet:1', description: 'Bricks', reason: 'goods_not_as_booked' });
    await events.publish(GlosEvent.Pudo.DepartureClaimAnswered, { ...run, bookingId: 'bk_1', shipperDid: S, managerDid: 'did:fleet:1', load: 'Bricks', answer: 'accepted' });
    await events.publish(GlosEvent.Pudo.DepartureVehicleChanged, { ...run, managerDid: 'did:fleet:1', fromPlate: 'KDA 1', toPlate: 'KDA 2', fromClass: 'truck', toClass: 'van', shippers: [S] });
    await events.publish(GlosEvent.Pudo.DepartureDelivered, { ...run, shipperDid: S, kind: 'sold', description: 'Bricks', destZone: 'Mombasa' });
    expect(linkOf(notifications, S, /called off/)).toBe('/?run=dep_1');
    expect(linkOf(notifications, S, /cancelled your booking/)).toBe('/?run=dep_1&booking=bk_1');
    expect(linkOf(notifications, S, /your claim/)).toBe('/?run=dep_1&booking=bk_1');
    expect(linkOf(notifications, S, /A different vehicle/)).toBe('/?run=dep_1');
    expect(linkOf(notifications, S, /Delivered in Mombasa/)).toBe('/?run=dep_1');
  });

  it('the fleet hears its space given back under Runs; a breakdown of booked space names the run', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.DepartureBookingCancelled, { ...run, bookingId: 'bk_2', managerDid: 'did:fleet:1', shipperDid: S, kind: 'sold', by: S, description: 'Bricks' });
    await events.publish(GlosEvent.Pudo.VehicleBrokeDown, { plate: 'KDA 1', carrier: 'Kilima', when: 'today', breakdown: { breakdownId: 'bd_9' }, tell: [{ shipperDid: S, kind: 'booking', state: 'aboard', label: 'Bricks', lineName: 'Nairobi–Mombasa', departureId: 'dep_1' }] });
    expect(linkOf(notifications, 'did:fleet:1', /Space given back/)).toBe('/?go=runs');
    expect(linkOf(notifications, S, /broke down/)).toBe('/?run=dep_1');
  });
});

describe('NotificationDispatcher — a driver’s notice opens where the driver acts on it', () => {
  const D = 'did:drv:amos';
  const linkOf = (notifications: NotificationService, title: RegExp) => notifications.inboxFor(D).find((n) => title.test(n.title))?.link;

  it('a load put on them, its instructions changed: that load under My loads; a load withdrawn: the board, where the next one is', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.FreightAssigned, { freightId: 'frt_1', code: 'FRT-1', driverDid: D, pickupLabel: 'Depot', destLabel: 'Gate 3', weightKg: 400 });
    await events.publish(GlosEvent.Pudo.FreightInstructed, { freightId: 'frt_1', code: 'FRT-1', driverDid: D, amended: true, text: 'Ring at the gate' });
    await events.publish(GlosEvent.Pudo.FreightCancelled, { freightId: 'frt_2', code: 'FRT-2', driverDid: D, reason: 'No longer needed' });
    expect(linkOf(notifications, /FRT-1 was put on you/)).toBe('/?go=loads&load=frt_1');
    expect(linkOf(notifications, /New instruction for FRT-1/)).toBe('/?go=loads&load=frt_1');
    expect(linkOf(notifications, /FRT-2 was cancelled/)).toBe('/?go=board');
  });

  it('their vehicle for today and their papers checked: the home screen, where a shift starts', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.DriverVehicleSuggested, { driverDid: D, plate: 'KDA 7', vehicleClass: 'van' });
    await events.publish(GlosEvent.Pudo.DriverActivated, { did: D });
    await events.publish(GlosEvent.Pudo.DriverLicenceChecked, { did: D, accepted: true, expiresAt: '2027-11-01' });
    expect(linkOf(notifications, /Your vehicle today/)).toBe('/?go=home');
    expect(linkOf(notifications, /you can drive/)).toBe('/?go=home');
    expect(linkOf(notifications, /Your licence is recorded/)).toBe('/?go=home');
  });

  it('a fleet’s offer, a day on the roster: no link — the Driver app opens its fleet sheet itself; a tapped push lands home', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.FleetOfferMade, { offerId: 'fo_1', driverDid: D, fleetDid: 'did:fleet:1', companyName: 'Kilima', expiresAt: '2026-11-09T00:00:00.000Z' });
    expect(linkOf(notifications, /offers you a place/)).toBe('/');
  });

  it('riding alone: yes opens the home screen; no is named for the fleet sheet, where it is asked again', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.DriverRideAloneDecided, { did: D, approved: false, reason: 'The licence photo is blurred.' });
    const no = notifications.inboxFor(D).find((n) => /not approved/.test(n.title));
    expect(no).toMatchObject({ link: '/', data: { about: 'ride_alone', approved: false } });
    await events.publish(GlosEvent.Pudo.DriverRideAloneDecided, { did: D, approved: true });
    expect(linkOf(notifications, /You ride for yourself now/)).toBe('/?go=home');
  });

  it('a shift’s hours: the driver’s home screen, where the shift is; the office hears a driver over the limit under its shifts', async () => {
    const { notifications, dispatcher } = harness({});
    // What is due comes from the fleet service: one driver over the limit, as it would hand it over.
    // 2026-12-18 — with the limit and rest of the driver's country (here 10 and 11 hours), which the words say.
    (dispatcher as unknown as { fleet: { takeHoursNotices: () => unknown[] } }).fleet.takeHoursNotices = () => [{ kind: 'over', driverDid: D, managerDid: 'did:fleet:1', driverName: 'Amos K.', onDuty: 10, limit: 10, rest: 11 }];
    expect(await dispatcher.sweepHours()).toBe(1);
    expect(linkOf(notifications, /reached the shift limit/)).toBe('/?go=home');
    expect(notifications.inboxFor(D).find((n) => n.kind === 'shift_hours')?.body).toMatch(/the limit is 10\b.*11 hours after/);
    const office = notifications.inboxFor('did:fleet:1').find((n) => n.kind === 'shift_hours');
    expect(office?.link).toBe('/?go=sessions');
    expect(office?.body).toMatch(/the limit is 10\b.*rest 11 hours/);
  });
});

/* 2026-11-05 — PRE-DROP-OFF: a shop with no place left is asked to make room (the owner: "notify the shop to consider opening
   more shelf space in their app") — once in twelve hours however many bookings were turned away, opened on its shelf. */
describe('NotificationDispatcher — a shop with no place left is asked to make room', () => {
  it('tells the shop once, on its shelf, however many bookings went elsewhere', async () => {
    const { events, notifications } = harness({ signups: { 'did:agent:full': { shopName: 'Full Kiosk' } } as never });
    await events.publish(GlosEvent.Pudo.BookingTurnedAway, { agentDid: 'did:agent:full', reason: 'shelf' });
    await events.publish(GlosEvent.Pudo.BookingTurnedAway, { agentDid: 'did:agent:full', reason: 'shelf' });
    const inbox = notifications.inboxFor('did:agent:full');
    expect(inbox).toHaveLength(1);
    expect(inbox[0]).toMatchObject({ kind: 'shelf_full', link: '/?go=shelf', title: 'Bookings are going to other shops: your shelf is full' });
    expect(inbox[0].body).toMatch(/Set up shelves/);
  });

  it('a new shop at its parcel limit is told that instead — more shelf would not help it', async () => {
    const { events, notifications } = harness({ signups: { 'did:agent:new': { shopName: 'New Kiosk' } } as never });
    await events.publish(GlosEvent.Pudo.BookingTurnedAway, { agentDid: 'did:agent:new', reason: 'cap' });
    expect(notifications.inboxFor('did:agent:new')[0].title).toBe('Bookings are going to other shops: you are at your parcel limit');
  });

  it('says nothing to a place that is not a shop', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.BookingTurnedAway, { agentDid: 'mdp-1', reason: 'shelf' });
    expect(notifications.inboxFor('mdp-1')).toHaveLength(0);
  });
});

/**
 * 2026-11-06 — A CLOSED BAG NOBODY NEAR HAS TAKEN, OFFERED FURTHER AWAY (the owner: "go ahead"): after six hours, once, to
 * working drivers within 25 km — not those near and heading its way, told as it closed — each opening their own offer.
 */
describe('NotificationDispatcher — a bag waiting long, offered further away', () => {
  const HOUR = 3_600_000;
  const shopAt = { lat: -1.28, lng: 36.82 };
  const near = (dLat: number) => ({ lat: shopAt.lat + dLat, lng: shopAt.lng });
  const driver = (did: string, dLat: number) => ({ driverDid: did, location: near(dLat), lastLocatedAt: new Date().toISOString() });
  const bag = (over: Record<string, unknown> = {}): Record<string, unknown> => ({ code: 'BAG-W1', status: 'available', locationId: 'did:glos:shop', destinationLabel: 'Kisumu', sealedAt: new Date(Date.now() - 7 * HOUR).toISOString(), ...over });
  const run = (bags: Array<Record<string, unknown>>, heading: (did: string) => boolean = () => true) => {
    const asked: string[] = [];
    const h = harness({
      agents: { 'did:glos:shop': { shopName: 'Kilima Shop', location: shopAt } },
      // About 1 km (near, heading its way), about 16 km, and about 44 km away.
      activeDrivers: [driver('d-near', 0.01), driver('d-far', 0.15), driver('d-too-far', 0.4)],
      heading,
      waitingBags: bags,
      offerBagTo: (did: string, code: string) => {
        asked.push(did);
        return { offerId: `ofr_${did}`, ref: code };
      },
    });
    return { ...h, asked };
  };

  it('offers it once to the drivers further away, each a notice that opens their own offer', async () => {
    const waiting = bag();
    const { dispatcher, notifications, asked } = run([waiting]);
    expect(await dispatcher.sweepBagsWaiting()).toBe(1);
    expect(asked).toEqual(['d-far']);
    const [told] = notifications.inboxFor('d-far');
    expect(told).toMatchObject({ kind: 'load_nearby', title: 'A bag is waiting for a driver', link: '/?offer=ofr_d-far' });
    expect(told.body).toBe('A bag at Kilima Shop, heading to Kisumu, has waited 7 hours for a driver. It is 17 km from you: open it to see what it pays.');
    expect(notifications.inboxFor('d-near')).toHaveLength(0); // told as it closed
    expect(notifications.inboxFor('d-too-far')).toHaveLength(0);
    // Once: the next sweep leaves it be.
    expect(waiting.offeredWideAt).toBeDefined();
    expect(await dispatcher.sweepBagsWaiting()).toBe(0);
  });

  it('reaches a driver near who is not heading its way — they were not told as it closed', async () => {
    const { dispatcher, asked } = run([bag()], (did) => did !== 'd-near');
    await dispatcher.sweepBagsWaiting();
    expect(asked.sort()).toEqual(['d-far', 'd-near']);
  });

  it('leaves a bag closed only lately, one held for room at a hub, and one a driver has claimed', async () => {
    const { dispatcher, asked } = run([
      bag({ code: 'BAG-NEW', sealedAt: new Date(Date.now() - 2 * HOUR).toISOString() }),
      bag({ code: 'BAG-ROOM', waitsForRoom: { hubId: 'mdp_1', hubName: 'North Sort', since: new Date().toISOString() } }),
      bag({ code: 'BAG-CLAIMED', status: 'claimed' }),
    ]);
    expect(await dispatcher.sweepBagsWaiting()).toBe(0);
    expect(asked).toEqual([]);
  });
});

/*
 * 2026-12-10 — A HUB'S CHOSEN CLOCK NO LONGER ITS COUNTRY'S (gap 3; the coordinator): its owner is told on the bell, in their
 * language, with "choose the hub's clock" one tap away (`?go=clock`), the clock named by its place; one notice per hub (its tag).
 */
describe('NotificationDispatcher — a hub’s chosen clock no longer its country’s', () => {
  it('tells the hub’s owner, with the way to choose again one tap away', async () => {
    const { events, notifications } = harness({});
    await events.publish(GlosEvent.Pudo.HubClockLost, { did: 'did:glos:kis', mdpId: 'mdp_kis', zone: 'Africa/Lubumbashi' });
    const inbox = notifications.inboxFor('did:glos:kis');
    expect(inbox).toHaveLength(1);
    expect(inbox[0]).toMatchObject({ kind: 'hub_clock', title: 'Choose your hub’s clock again', link: '/?go=clock', data: { mdpId: 'mdp_kis' } });
    expect(inbox[0].body).toBe('The clock you chose for your hub, Lubumbashi, is no longer one its country keeps. Until you choose again, its clock is read from its pin, where the pin says one. Tap here to choose the hub’s clock.');
    expect(notifications.inboxFor('did:glos:other')).toHaveLength(0);
  });
});
