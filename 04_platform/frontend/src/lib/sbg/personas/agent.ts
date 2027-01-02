import type { SbgClient } from '../client';
import type { components } from '../schema';
import { createMediaApi } from './media';
import { createFiscalApi } from './fiscal';

/** 2026-12-25 — a thing a shop's screen can be told to say the moment it happens (backend screen-notices.ts). */
type ShopTopic = NonNullable<components['schemas']['ScreenThroughDto']['topics']>[number];

/**
 * 2026-12-15 (E2) — whether this shop may take money out of its balance now, how much, to which number, and its latest take-out.
 * `standing` says why not, in the order a shop would put it right (backend shop-take-out.types.ts).
 */
export type TakeOutStanding = 'off' | 'no_way' | 'no_float' | 'held' | 'no_number' | 'number_new' | 'waiting' | 'asked_today' | 'nothing' | 'below_least' | 'ready';
/** 2026-12-16 (G-3) — why the latest morning run passed a take-out by (backend payout.types.ts PASSED_BY_REASONS). */
export type TakeOutPassedByReason = 'below_minimum' | 'not_paid_out' | 'no_number' | 'number_new' | 'cash_short' | 'other';
export interface ShopTakeOutPassedBy {
  reason: TakeOutPassedByReason;
  at: string;
  until?: string;
  /** How many morning runs have passed it by, and on how many it goes back into the balance by itself. */
  runs: number;
  backAfter: number;
}
export interface ShopTakeOutRow {
  takeOutId: string;
  amount: number;
  currency: string;
  askedAt: string;
  state: 'asked' | 'on_its_way' | 'paid' | 'back';
  to?: string;
  paidAt?: string;
  backAt?: string;
  backWhy?: 'refused' | 'failed' | 'reversed' | 'cancelled' | 'passed_by' | 'put_back';
  /** 2026-12-16 — put back by SeeBuyGet staff: their reason, as they wrote it (said under a label in the shop's own language). */
  putBackWhy?: string;
  /** 2026-12-16 (G-2) — the shop may still cancel it: asked or raised, not yet sent. */
  cancellable?: boolean;
  /** 2026-12-16 (G-3) — the latest morning run passed it by: why. */
  passedBy?: ShopTakeOutPassedBy;
}
export interface ShopTakeOutView {
  standing: TakeOutStanding;
  available: number;
  currency: string;
  /** Whole units only: M-Pesa pays whole shillings. */
  whole: boolean;
  to?: string;
  until?: string;
  latest?: ShopTakeOutRow;
  /** 2026-12-16 (G-4) — the least and the most one take-out may be, where its country pays a shop's own number. */
  least?: number;
  most?: number;
}

/** The agent parcel-history register query (all optional). */
export interface AgentParcelsQuery {
  q?: string;
  status?: string;
  role?: 'origin' | 'dest';
  from?: string;
  to?: string;
  sort?: 'newest' | 'oldest';
  limit?: string;
  offset?: string;
}

/** The agent earnings-ledger register query (all optional). */
export interface AgentLedgerQuery {
  q?: string;
  type?: 'TOP_UP' | 'FEE' | 'LABOR_PAYOUT' | 'REFUND' | 'TAKE_OUT' | 'COUNTER_PAID';
  direction?: 'in' | 'out';
  from?: string;
  to?: string;
  sort?: 'newest' | 'oldest' | 'amount_desc' | 'amount_asc';
  limit?: string;
  offset?: string;
}

/**
 * Agent persona facade — the ONLY operations the PUDO shop app can name. A compile-time
 * mirror of the runtime scope check: the agent PWA literally cannot type a fleet or hub
 * call. Every method returns a Result (data | typed error), never throws.
 *
 * Mirrors the calls the legacy agent.js made, now typed against the generated contract.
 * The shop's three jobs (accept / hand to the bus / release to the customer) plus the
 * click-and-collect counter flows, the bag last-mile, the wallet gate and open-data pricing.
 */
export function createAgentApi(sbg: SbgClient) {
  return {
    // S26: real image upload/fetch (drop-off proof, delivered proof, dispute evidence).
    ...createMediaApi(sbg),
    // Its tax invoices (KRA eTIMS, Kenya only).
    ...createFiscalApi(sbg),

    /** The shop's own record (status, open state, price, zone, balance, rating). */
    me: (did: string) => sbg.request((c) => c.GET('/v1/sbg/agents/{did}', { params: { path: { did } } })),

    /** Send the shop's papers to be approved: each is the id of a picture this shop uploaded. */
    submitKyc: (did: string, body: { idCopyRef: string; tradingLicenceRef: string; shopPhotoRefs: string[] }) =>
      sbg.request((c) => c.POST('/v1/sbg/agents/{did}/submit-kyc', { params: { path: { did } }, body })),

    /** Round 40 — the renewed trading licence: a photo this shop uploaded as kyc_licence, and the date it runs to. Staff read it. */
    sendLicenceRenewal: (did: string, body: { copyRef: string; expiresAt: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/agents/{did}/licence-renewal', { params: { path: { did } }, body })),

    /** The 'no money, no scan' gate — { ok, code, balance, shortfall } as readable state. */
    /** Round 38 — where this shop stands under its company's custody cap; `capped` false when none applies now. */
    custodyCap: () => sbg.request((c) => c.GET('/v1/sbg/custody-cap', {})),
    canTransact: (did: string) => sbg.request((c) => c.GET('/v1/sbg/agents/{did}/can-transact', { params: { path: { did } } })),

    /**
     * ASK to top up the wallet that funds every accept scan.
     *
     * It does NOT add money. It hands back a reference and how to pay against it; the balance moves when
     * the payment provider confirms the payment. Before 2026-09-22 this route credited the float with
     * whatever number was typed here — see `foundation/funding` for why that changed.
     */
    topUp: (did: string, amount: number, phone?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/agents/{did}/top-up', { params: { path: { did } }, body: { amount, ...(phone ? { phone } : {}) } })),


    /** What this shop is waiting to have confirmed, and what was confirmed lately. */
    funding: (did: string) => sbg.request((c) => c.GET('/v1/sbg/agents/{did}/funding', { params: { path: { did } } })),

    /** 2026-12-15 (E2) — whether the shop may take money out of its balance now, how much, and its latest take-out. */
    takeOut: (did: string) => sbg.request<ShopTakeOutView>((c) => c.GET('/v1/sbg/agents/{did}/take-out' as never, { params: { path: { did } } } as never)),

    /** Take this much out of the balance, to the shop's own payout number: it leaves the balance at once, and is paid after staff approve it. */
    askTakeOut: (did: string, amount: number) =>
      sbg.request<ShopTakeOutView>((c) => c.POST('/v1/sbg/agents/{did}/take-out' as never, { params: { path: { did } }, body: { amount } } as never)),

    /** 2026-12-16 (G-2) — cancel a take-out still asked or raised, not yet sent: back into the balance at once. */
    cancelTakeOut: (did: string, takeOutId: string) =>
      sbg.request<ShopTakeOutView>((c) => c.POST('/v1/sbg/agents/{did}/take-out/{takeOutId}/cancel' as never, { params: { path: { did, takeOutId } } } as never)),

    /** Shop open / temporarily closed (Risk #30) — distinct from the lifecycle status. */
    setAvailability: (did: string, open: boolean) =>
      sbg.request((c) => c.POST('/v1/sbg/agents/{did}/availability', { params: { path: { did } }, body: { open } })),

    /** 2026-12-24 — today's closing time moved later by a step (30, 60 or 120 minutes), or back to the usual one (0). Today only. */
    openLonger: (did: string, minutes: 0 | 30 | 60 | 120) =>
      sbg.request((c) => c.POST('/v1/sbg/agents/{did}/open-longer', { params: { path: { did } }, body: { minutes } })),

    /** Publish this shop's per-parcel handling fee (open data — competition pressure). */
    setPrice: (did: string, price: number) =>
      sbg.request((c) => c.PATCH('/v1/sbg/agents/{did}/pricing', { params: { path: { did } }, body: { price } })),

    /** The shop's pickup-shelf grid + live free-slot count (colour/number slots, occupancy). */
    getShelf: (did: string) => sbg.request((c) => c.GET('/v1/sbg/agents/{did}/shelf', { params: { path: { did } } })),

    /** Reconfigure the shelf grid (rows × colour columns + which slots pool small parcels) — returns the updated agent record. */
    setShelf: (did: string, rows: number, cols: number, consolidationSlots: string[] = []) =>
      sbg.request((c) => c.POST('/v1/sbg/agents/{did}/shelf', { params: { path: { did } }, body: { rows, cols, consolidationSlots } })),

    /** Declare how many outbound BAGS the shop can stage on its floor at once (the shelf's counterpart). */
    setBagBays: (did: string, bays: number, closedRoom?: number) =>
      sbg.request((c) => c.POST('/v1/sbg/agents/{did}/bag-bays', { params: { path: { did } }, body: { bays, ...(closedRoom !== undefined ? { closedRoom } : {}) } })),

    /** 2026-11-13 — the shop's tools (site-tools): what it said, and what that lets it take. */
    getTools: (did: string) => sbg.request((c) => c.GET('/v1/sbg/agents/{did}/tools', { params: { path: { did } } })),
    /** 2026-11-13 — the shop says its tools, the whole set. */
    setTools: (did: string, body: unknown) => sbg.request((c) => c.PUT('/v1/sbg/agents/{did}/tools', { params: { path: { did } }, body: body as never })),

    /** Move the shop's map pin (My-shop location editor). */
    setLocation: (did: string, lat: number, lng: number, city?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/agents/{did}/location', { params: { path: { did } }, body: { lat, lng, ...(city !== undefined ? { city } : {}) } })),

    /** Set the weekly opening schedule (a per-day open/close, or null for a closed day). The contract types the
     *  body's value as an opaque object (the plugin can't express the day→hours|null union), so cast the field. */
    setHours: (did: string, openingHours: Record<string, { open: string; close: string; more?: Array<{ open: string; close: string }> } | null>) =>
      sbg.request((c) => c.POST('/v1/sbg/agents/{did}/hours', { params: { path: { did } }, body: { openingHours: openingHours as never } })),

    /** 2026-12-15 — the shop plans a closure (a holiday; E6): its first and last day (YYYY-MM-DD), and why if it wishes. */
    planClosure: (did: string, body: { from: string; to: string; reason?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/agents/{did}/closures', { params: { path: { did } }, body })),

    /** 2026-12-15 — a closure's last day brought forward. */
    shortenClosure: (did: string, closureId: string, to: string) =>
      sbg.request((c) => c.POST('/v1/sbg/agents/{did}/closures/{closureId}/shorten', { params: { path: { did, closureId } }, body: { to } })),

    /** 2026-12-15 — a closure called off: before its first day it closes nothing; during it, the shop opens again now. */
    callOffClosure: (did: string, closureId: string) =>
      sbg.request((c) => c.POST('/v1/sbg/agents/{did}/closures/{closureId}/call-off', { params: { path: { did, closureId } } })),

    /** 2026-12-09 — the shop takes a new name (P3): its former name still finds it for 90 days, shown "formerly …". */
    renameShop: (did: string, shopName: string) =>
      sbg.request((c) => c.POST('/v1/sbg/agents/{did}/name', { params: { path: { did } }, body: { shopName } })),

    /** 2026-12-09 (w6-hub round 2) — the shop's new address: placed again by the address search, or refused NOT_FOUND. */
    setAddress: (did: string, physicalAddress: string) =>
      sbg.request((c) => c.POST('/v1/sbg/agents/{did}/address', { params: { path: { did } }, body: { physicalAddress } })),

    /** Point the shop-front photo at an uploaded media, or clear it with an empty string. */
    setShopfront: (did: string, mediaId: string) =>
      sbg.request((c) => c.POST('/v1/sbg/agents/{did}/shopfront', { params: { path: { did } }, body: { mediaId } })),

    /** Nearby shops' handling fees — the benchmark this shop prices against. */
    ratesNear: (at?: { lat: number; lng: number }) =>
      sbg.request((c) =>
        c.GET('/v1/sbg/pricing/near', { params: { query: { type: 'pudo', ...(at ? { lat: String(at.lat), lng: String(at.lng) } : {}) } } }),
      ),

    /** Active corridors — the destinations this shop can accept parcels toward. */
    corridors: () => sbg.request((c) => c.GET('/v1/sbg/corridors', {})),

    /** Heartbeat + last-seen. */
    ping: (did: string) => sbg.request((c) => c.POST('/v1/sbg/agents/{did}/ping', { params: { path: { did } } })),

    /** Parcels sitting at this shop, waiting for the bus. */
    /**
     * What is physically standing in this shop: the pile waiting to go on a bus, and the pile a customer
     * is coming to collect.
     *
     * It asked for At_PUDO alone until 2026-09-06, which meant the counter's "N to collect" was computed
     * over a list that could never contain one — the line was dead and the shopkeeper was never told
     * anybody's parcel had arrived. Both statuses, one round trip.
     */
    parcelsAtShop: (did: string) =>
      sbg.request((c) => c.GET('/v1/sbg/parcels', { params: { query: { status: 'At_PUDO,Ready_For_Pickup,Unclaimed', agent: did } } })),

    /** The shop's PARCEL-HISTORY register (R4): parcels it handled (drop-off or collection), server-side
     *  searched / filtered / sorted / paged → { items, total }. Owner-scoped. */
    parcels: (did: string, query?: AgentParcelsQuery) =>
      sbg.request((c) => c.GET('/v1/sbg/agents/{did}/parcels', { params: { path: { did }, query: query ?? {} } })),
    parcelsExport: (did: string, query?: AgentParcelsQuery) =>
      sbg.request((c) => c.GET('/v1/sbg/agents/{did}/parcels/export', { params: { path: { did }, query: query ?? {} }, parseAs: 'text' })),

    /** The shop's EARNINGS register (R4): its own ledger (top-ups / handling pay / fees / refunds). Owner-scoped. */
    ledger: (did: string, query?: AgentLedgerQuery) =>
      sbg.request((c) => c.GET('/v1/sbg/agents/{did}/ledger', { params: { path: { did }, query: query ?? {} } })),
    ledgerSummary: (did: string, query?: AgentLedgerQuery) =>
      sbg.request((c) => c.GET('/v1/sbg/agents/{did}/ledger/summary', { params: { path: { did }, query: query ?? {} } })),
    ledgerExport: (did: string, query?: AgentLedgerQuery) =>
      sbg.request((c) => c.GET('/v1/sbg/agents/{did}/ledger/export', { params: { path: { did }, query: query ?? {} }, parseAs: 'text' })),

    /** One parcel by sticker id (drives the release flow's state machine). */
    /**
     * A parcel of this shop. 2026-12-24 — `fetching`: read to hand it out by its 4-digit code, so its shelf place goes large on the
     * shop's screens (a television at the counter), as it does for one looked up by its collection code.
     */
    parcel: (id: string, fetching = false) => sbg.request((c) => c.GET('/v1/sbg/parcels/{id}', { params: { path: { id }, ...(fetching ? { query: { fetching: '1' } } : {}) } })),
    /** 2026-12-24 — the shop's screens: those connected and those taken off, and how many it may have… */
    screens: () => sbg.request((c) => c.GET('/v1/sbg/shop/screens')),
    /** …the one whose code was scanned or typed (seebuyget.com/tv shows it), connected under the name it is known by… */
    connectScreen: (code: string, name: string) => sbg.request((c) => c.POST('/v1/sbg/shop/screens', { body: { code, name } })),
    /** …and one taken off: its board is gone at its next reading. */
    removeScreen: (screenId: string) => sbg.request((c) => c.POST('/v1/sbg/shop/screens/{screenId}/remove', { params: { path: { screenId } } })),
    /** 2026-12-25 — what one of the shop's screens says the moment it happens: the ticked topics of its bell, and its sound. */
    setScreenThrough: (screenId: string, body: { topics: ShopTopic[]; sound: boolean }) => sbg.request((c) => c.PUT('/v1/sbg/shop/screens/{screenId}/through', { params: { path: { screenId } }, body })),

    /** REP2 — rate a driver this shop just handed to / received from (stars + specific issue flags). Gated
     *  server-side on the real interaction. */
    rateDriver: (driverDid: string, body: { stars: number; issues?: string[] }) =>
      // issues are the checked issue keys — valid DRIVER_ISSUES members; cast to satisfy the enum-array contract.
      sbg.request((c) => c.POST('/v1/sbg/drivers/{did}/rate', { params: { path: { did: driverDid } }, body: { stars: body.stars, issues: body.issues as never } })),

    /** REP2 — a provider's public reputation profile (a driver or an agent): PII-free name + aggregate rating. */
    reputation: (did: string) => sbg.request((c) => c.GET('/v1/sbg/reputation/{did}', { params: { path: { did } } })),

    /** Take in a walk-up drop-off: sticker + MEASURED dims (the tier is derived) + destination PUDO +
     *  phones + proof photo. `size` is kept only as a legacy fallback. */
    accept: (body: {
      agentDid: string;
      parcelId: string;
      size?: 'S' | 'M' | 'L' | 'HEAVY';
      dimensionsCm?: { l: number; w: number; h: number };
      weightKg?: number;
      destZone: string;
      destPudoDid?: string;
      senderMobile: string;
      receiverMobile: string;
      dropoffPhotoRef: string;
      fragile?: boolean;
      // S30 — the commodity's primary cargo nature (default GEN server-side). Union mirrors CARGO_NATURES.
      natureCode?: 'GEN' | 'FOD' | 'FOP' | 'HAZ-CHEM' | 'HAZ-DUST' | 'HAZ-BIO' | 'HAZ-FLAM' | 'FRG' | 'ODR' | 'HUM';
      /** How long it took at the counter, by this app's clock — for the pilot's numbers. */
      takeInSeconds?: number;
      /** 2026-12-13 — how the sticker was read: by the camera, or typed. */
      entry?: 'scanned' | 'typed';
      /** 2026-12-13 — the counter asked the sender: nothing in it is on the list of goods we never carry. */
      nothingForbidden: boolean;
      /** 2026-11-20 — the payment by phone asked for this parcel here, paid (a partner's country, 4b). */
      paymentId?: string;
      /** 2026-11-18 — to a shop in another country, on a route that is on: its declaration (step 2b). */
      abroad?: { contents: string; itemCount: number; declaredValue: number; currency: string; invoicePhotoRef: string; contentsPhotoRef: string; seal: string; senderName: string; receiverName: string };
    }) =>
      // Round 23 — dated now, when the counter takes it in: a take-in kept with no signal is sent later with this body as it is.
      sbg.request((c) => c.POST('/v1/sbg/parcels/accept', { body: { ...body, observedAt: new Date().toISOString() } })),

    /** F2 — book a too-big (dedicated, P4+) walk-up as FREIGHT instead of refusing it. The agent is the
     *  on-platform originator; the customer pays a CASH `budgetCap` (→ the freight's maxSpend ceiling) at the
     *  counter and settles off-platform, so no wallet is billed. Immediate (no date) or planned
     *  (`scheduledPickupAt` + `allowEarlyClaim`, reusing F1). Returns the FRT code + a tracking key to print. */
    bookFreight: (body: {
      agentDid: string;
      dimensionsCm: { l: number; w: number; h: number };
      weightKg: number;
      natureCode?: 'GEN' | 'FOD' | 'FOP' | 'HAZ-CHEM' | 'HAZ-DUST' | 'HAZ-BIO' | 'HAZ-FLAM' | 'FRG' | 'ODR' | 'HUM';
      fragile?: boolean;
      destPudoDid: string;
      customerMobile?: string;
      budgetCap: number;
      /** CL1 — the trade term the customer agreed with their buyer, and the place it names. Optional: most
       *  walk-ups have agreed none, and a load with no term leaves standing where it has always been. */
      incoterm?: 'EXW' | 'FCA' | 'CPT' | 'CIP' | 'DAP' | 'DPU' | 'DDP' | 'FAS' | 'FOB' | 'CFR' | 'CIF';
      namedPlace?: string;
      scheduledPickupAt?: string;
      allowEarlyClaim?: boolean;
      /** FB2b — 'negotiate' posts the load for drivers to name a price the counter then accepts, rather than
       *  the first fit truck taking it at the computed rate. The cash cap binds either way. */
      commitMode?: 'instant' | 'negotiate';
      /** FB2c — the two facts only the counter can supply: whether the load can be split (which decides an
       *  open deck versus a low-loader) and what the shop thinks it needs (advisory, never matched on). */
      indivisible?: boolean;
      bodyHint?: 'flatbed' | 'box' | 'curtain_side' | 'refrigerated' | 'tipper' | 'lowboy' | 'skeletal';
      /** FB5 — how the goods are PACKED, which is what decides the body and whether anything has to lift
       *  them. Absent falls back to the DEPLOYMENT's default (sacks here, loose in a European deployment),
       *  so the counter always sends it: a default is a guess about the region, this is a fact about the
       *  load. `bulk` is derived from it server-side and is never sent. */
      packaging?: 'loose' | 'bagged' | 'palletised' | 'drummed' | 'baled' | 'ibc' | 'piece';
      /** FB2d — bodies the CUSTOMER rules out. Unlike the hint above this one BINDS: a driver on an excluded
       *  body still sees the load on the board, marked with the shipper's refusal, and is refused the claim. */
      excludedBodies?: ('flatbed' | 'box' | 'curtain_side' | 'refrigerated' | 'tipper' | 'lowboy' | 'skeletal')[];
      // CMR boxes 2 and 9 at the counter (2026-10-29).
      consignee?: { name: string; address?: string };
      dangerousGoods?: { unNumber: string; properShippingName: string; hazardClass: string; packingGroup?: 'I' | 'II' | 'III' };
      // FP7 — box 13 at the counter.
      instructions?: string;
      contactName?: string;
      contactPhone?: string;
      receiverEmail?: string;
      receiverName?: string;
      deliveryWindow?: string;
    }) => sbg.request((c) => c.POST('/v1/sbg/parcels/book-freight', { body })),

    /** FB2b — the loads THIS shop posted, each with how many prices are waiting for an answer. Owner-scoped
     *  server-side; the shop is pinned to its own token. */
    /** 2026-11-29 — `older`: with the loads in the archive (done for 60 days), which the answer otherwise only counts. */
    postedFreight: (older?: boolean) => sbg.request((c) => c.GET('/v1/sbg/dispatch/posted', older ? { params: { query: { older: '1' as const } } } : {})),

    /** FB2b — the prices offered on one of my loads, newest first. */
    /** FP2 — the load's consignment note (CMR), as a printable page. */
    /** 2026-11-20 — what a partner company owes this sign-in, named (the payments plan, 3a). */
    partnerOwed: () => sbg.request((c) => c.GET('/v1/sbg/partner-owed/mine')),
    /** 2026-12-22 — the day's cash at the counter (money slice 3): the owner reads everybody's lines, a person at it their own. */
    cashUp: (day?: string) => sbg.request((c) => c.GET('/v1/sbg/shop/cash-up', day ? { params: { query: { day } } } : {})),
    /** 2026-12-27 — a month of the counter for the shop's bookkeeper (the owner's own): as a page, and as a file for their program. */
    cashSheet: (month?: string) => sbg.request((c) => c.GET('/v1/sbg/shop/cash-sheet.html', { params: { query: month ? { month } : {} }, parseAs: 'text' })),
    cashSheetFile: (month?: string) => sbg.request((c) => c.GET('/v1/sbg/shop/cash-sheet.csv', { params: { query: month ? { month } : {} }, parseAs: 'text' })),
    freightNote: (freightId: string) => sbg.request((c) => c.GET('/v1/sbg/dispatch/freight/{id}/consignment-note.html', { params: { path: { id: freightId } }, parseAs: 'text' })),
    /** FP3 — withdraw a posted load before the goods are taken over. The reason goes on the consignment note. */
    /** 2026-11-15 — the receiver lost the code: it arrived. */
    loadArrived: (freightId: string) => sbg.request((c) => c.POST('/v1/sbg/dispatch/freight/{id}/arrived', { params: { path: { id: freightId } }, body: { spokeToReceiver: true } })),
    /** 2026-11-16 — the code email to the receiver came back: send the code to another address. */
    loadReceiverEmail: (freightId: string, email: string) => sbg.request((c) => c.POST('/v1/sbg/dispatch/freight/{id}/receiver-email', { params: { path: { id: freightId } }, body: { email } })),
    cancelFreight: (freightId: string, reason: string) => sbg.request((c) => c.POST('/v1/sbg/dispatch/freight/{id}/cancel', { params: { path: { id: freightId } }, body: { reason } })),
    /** Refused at the door (the user, 2026-10-27): the sender says where the goods go — back, another place, or given up. */
    /** A driver said this load was not paid: the sender answers that it paid, with a reference (2026-10-27). */
    answerNotPaid: (freightId: string, reference: string) =>
      sbg.request((c) => c.POST('/v1/sbg/dispatch/freight/{id}/not-paid-direct/answer', { params: { path: { id: freightId } }, body: { reference } })),
    decideRefusal: (freightId: string, body: { choice: 'back' | 'elsewhere' | 'give_up'; destLabel?: string; destLocation?: { lat: number; lng: number }; contactName?: string; contactPhone?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/dispatch/freight/{id}/refusal', { params: { path: { id: freightId } }, body })),
    /** 2026-11-23 — the sender's new UIT (Romania) or UTN (Bulgaria), or its word that none is needed. */
    setFreightFiscalCodes: (freightId: string, body: { ro?: { code?: string; from?: string; exempt?: string }; bg?: { code?: string; from?: string; exempt?: string }; indemnity?: true }) =>
      sbg.request((c) => c.POST('/v1/sbg/dispatch/freight/{id}/fiscal-codes', { params: { path: { id: freightId } }, body: body as never })),
    /** FP7 — the sender's instructions (CMR box 13): rewritten before pickup, added to on the road. */
    setFreightInstructions: (freightId: string, body: { text?: string; contactName?: string; contactPhone?: string; deliveryWindow?: string }) =>
      sbg.request((c) => c.PATCH('/v1/sbg/dispatch/freight/{id}/instructions', { params: { path: { id: freightId } }, body: body as never })),
    /** FP6 — the shop rates the carrier on a delivered load: stars, and what went wrong if anything. */
    rateFreight: (freightId: string, body: { stars: number; issues?: string[] }) =>
      sbg.request((c) => c.POST('/v1/sbg/dispatch/freight/{id}/rate', { params: { path: { id: freightId } }, body: body as never })),
    /** FP3b — the shop's claim against a delivered load: damaged, short, or not received. */
    openFreightClaim: (freightId: string, body: { kind: 'damaged' | 'short' | 'not_received'; description: string; photoRef?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/dispatch/freight/{id}/claim', { params: { path: { id: freightId } }, body })),
    freightProposals: (freightId: string) =>
      sbg.request((c) => c.GET('/v1/sbg/dispatch/freight/{id}/proposals', { params: { path: { id: freightId } } })),

    /** FB2b — take a price. THIS is what claims the load; it is not a separate confirmation step. */
    acceptProposal: (proposalId: string) =>
      sbg.request((c) => c.POST('/v1/sbg/dispatch/proposals/{id}/accept', { params: { path: { id: proposalId } } })),

    /** FB2b — say no to one price. The load, and every other price on it, stay open. */
    declineProposal: (proposalId: string) =>
      sbg.request((c) => c.POST('/v1/sbg/dispatch/proposals/{id}/decline', { params: { path: { id: proposalId } } })),

    /** 2026-11-13 — answer a driver's price with your own, in the same terms (unusual loads, U4). The driver takes it or names another. */
    counterProposal: (proposalId: string, price: number, note?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/dispatch/proposals/{id}/counter', { params: { path: { id: proposalId } }, body: { price, ...(note ? { note } : {}) } })),

    /** F3 — open a consolidation LOT for a durable dry commodity (owner-scoped; the acting shop is the owner
     *  and its site becomes the freight's pickup). A perishable commodity is refused server-side. */
    openConsignment: (body: {
      natureCode?: 'GEN' | 'FOD' | 'FOP' | 'HAZ-CHEM' | 'HAZ-DUST' | 'HAZ-BIO' | 'HAZ-FLAM' | 'FRG' | 'ODR' | 'HUM';
      /** Where the lot is actually collected (a co-op shed, a farm gate). Omitted → the owning shop's site. */
      pickupLabel?: string;
      pickupLocation?: { lat: number; lng: number };
      destLabel: string;
      destLocation?: { lat: number; lng: number };
      targetKg: number;
      maxSpend?: number;
      /** 2026-11-09 — who receives the lot there (the note's box 2), and their address where it is not the place itself. */
      consigneeName?: string;
      consigneeAddress?: string;
    }) => sbg.request((c) => c.POST('/v1/sbg/consignments', { body })),

    /** 2026-11-09 — the lot sent as a load now, before it is full or has waited its time. */
    sendConsignment: (code: string) => sbg.request((c) => c.POST('/v1/sbg/consignments/{code}/send', { params: { path: { code } } })),

    /** F3 — record a member deposit (kg) into a lot; the lot auto-posts as one bulk freight once it fills. */
    depositConsignment: (code: string, body: { memberRef: string; weightKg: number }) =>
      sbg.request((c) => c.POST('/v1/sbg/consignments/{code}/deposit', { params: { path: { code } }, body })),

    /** F3 — this shop's consolidation lots (owner-scoped). */
    consignments: (owner: string) => sbg.request((c) => c.GET('/v1/sbg/consignments', { params: { query: { owner } } })),

    /** The public shop directory — the destination PUDOs the counter can send toward (Map/Address picker). */
    // 2026-11-13 — TEST MODE: the shop's own view of the map — a tester sees the shops of a country being tested.
    networkPoints: () => sbg.request((c) => c.GET('/v1/sbg/network/points/mine')),

    /** Resolve a typed area/place to a point (the "Address" intake mode → rank the nearest PUDO). */
    geocode: (q: string, countries: string[] = []) => sbg.request((c) => c.GET('/v1/sbg/geocode', { params: { query: { q, ...(countries.length ? { country: countries.join(',') } : {}) } } })),

    /** Derive the size tier + cargo class from measured dims (shown live at the counter before accept). */
    classify: (l: number, w: number, h: number, kg: number) => sbg.request((c) => c.POST('/v1/sbg/size/classify', { body: { l, w, h, kg } })),
    /** 2026-11-08 — what this counter keeps to price a walk-up with no signal (zone pricing, step 3b): its own shop only. */
    counterPrices: (did: string) => sbg.request((c) => c.GET('/v1/sbg/agents/{did}/counter-prices', { params: { path: { did } } })),
    /** 2026-11-18 — where this counter can send a parcel abroad: the countries a route is on to (step 2b). */
    abroadRoutes: (did: string) => sbg.request((c) => c.GET('/v1/sbg/agents/{did}/abroad', { params: { path: { did } } })),
    /** 2026-11-08 — what a walk-up costs, as a person pays it (rounded to the country's cash step): said before it is taken in. */
    walkUpQuote: (origin: string, dest: string, m: { l: number; w: number; h: number; kg: number }, fragile?: boolean) =>
      sbg.request((c) =>
        c.GET('/v1/sbg/quote', { params: { query: { origin, dest, size: 'M', l: String(m.l), w: String(m.w), h: String(m.h), kg: String(m.kg), consumer: 'true', ...(fragile ? { fragile: 'true' } : {}) } } }),
      ),

    /** PG4 — what a scanned sticker IS before confirming: a pre-minted peer send (with the cash due), a
     *  store order, or an already-used sticker. 404 = a fresh sticker → the walk-up form. Server-pinned
     *  to the acting shop (WRONG_PUDO for a parcel booked elsewhere). */
    intakePreview: (id: string, weighedKg?: number) => sbg.request((c) => c.GET('/v1/sbg/parcels/{id}/intake-preview', { params: { path: { id }, ...(weighedKg ? { query: { weighedKg: String(weighedKg) } } : {}) } })),

    /** P3 — whose promise a walk-up taken in here is under, who answers for it, and the cover. Asked when
     *  the take-in screen opens, so it is said before the goods are accepted rather than after a refusal. */
    takeInTerms: (did: string) => sbg.request((c) => c.GET('/v1/sbg/agents/{did}/take-in-terms', { params: { path: { did } } })),

    /** 2026-11-20 — a walk-up paid by phone (a partner's country, 4b): the prompt asked of the payer's phone, and where it stands. */
    askPhonePayment: (agentDid: string, parcelId: string, phone?: string) => sbg.request((c) => c.POST('/v1/sbg/parcels/phone-payment', { body: { agentDid, parcelId, ...(phone ? { phone } : {}) } })),
    /** 2026-12-27 — paid to our own company: for what (counterPay.ts), and what its price is worked out from; the same door as above. */
    askCounterPay: (body: { agentDid: string; parcelId: string; for: 'take_in' | 'booked' | 'collection' | 'buyer_return'; phone?: string; destPudoDid?: string; dimensionsCm?: { l: number; w: number; h: number }; weightKg?: number; fragile?: boolean; weighedKg?: number; expectedTotal?: number }) =>
      sbg.request((c) => c.POST('/v1/sbg/parcels/phone-payment', { body })),
    /** …given back before the parcel was taken in: the sender changed their mind, or the parcel cannot go. */
    giveCounterPayBack: (paymentId: string) => sbg.request((c) => c.POST('/v1/sbg/parcels/phone-payment/{paymentId}/give-back', { params: { path: { paymentId } } })),
    phonePayment: (paymentId: string) => sbg.request((c) => c.GET('/v1/sbg/parcels/phone-payment/{paymentId}', { params: { path: { paymentId } } })),

    /** Round 27 — a parcel this shop took in, its label for the counter's thermal printer (ZPL). */
    labelZpl: (did: string, parcelId: string) =>
      sbg.request((c) => c.GET('/v1/sbg/agents/{did}/parcels/{id}/label.zpl', { params: { path: { did, id: parcelId } }, parseAs: 'text' })),

    /** PG4 — take a PRE-MINTED parcel in: a peer send (collect the locked price in cash + proof photo)
     *  or a store order (prepaid, no photo). One scan surface; the parcel's record decides. */
    intake: (id: string, dropoffPhotoRef?: string, takeInSeconds?: number, papersInPouch?: boolean, weighedKg?: number, entry?: 'scanned' | 'typed', /** 2026-12-26 — booked with a carrier: how the sender paid it. 2026-12-27 — or the payment by phone or QR code asked for it here. */ paid?: { carrierPaid?: 'cash' | 'direct'; carrierReference?: string; paymentId?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/parcels/{id}/intake', { params: { path: { id } }, body: { ...(dropoffPhotoRef ? { dropoffPhotoRef } : {}), ...(takeInSeconds ? { takeInSeconds } : {}), ...(papersInPouch ? { papersInPouch } : {}), ...(weighedKg ? { weighedKg } : {}), ...(entry ? { entry } : {}), ...(paid ?? {}), observedAt: new Date().toISOString() } })),

    /**
     * Hand selected parcels to the scanned driver badge (the bus moment). The server runs the S25
     * completeness gate: a short load is refused (INCOMPLETE_MANIFEST, with the missed ids in params)
     * unless `acknowledgeShortShip` is passed to knowingly leave those parcels behind (with a reason).
     */
    /** The bus's list, read with the driver's pass: what this shop must scan onto this bus. Nothing changes by reading it. */
    busList: (agentDid: string, driverBadgeId: string) => sbg.request((c) => c.POST('/v1/sbg/parcels/handover/manifest', { body: { agentDid, driverBadgeId } })),

    /**
     * 2026-12-04 — who a badge is: the driver's name, the plate of their shift's vehicle and their badge photo, read with their
     * pass as every door reads it (a wrong code counts as one there). Nothing changes by reading it, and nothing is kept.
     */
    readBadge: (driverBadgeId: string) => sbg.request((c) => c.POST('/v1/sbg/fleet/badges/read', { body: { driverBadgeId } })),

    /**
     * 2026-12-06 — the number on a driver's ID card or passport, where no badge photo is shown: whether it is the number on
     * record, and nothing else. `foreignDocument`: a card or passport from another country, not a BSN (idNumbers.ts).
     */
    checkBadgeId: (driverBadgeId: string, idNumber: string, foreignDocument: boolean) =>
      sbg.request((c) => c.POST('/v1/sbg/fleet/badges/check-id', { body: { driverBadgeId, idNumber, ...(foreignDocument ? { foreignDocument: true } : {}) } })),

    /** 2026-12-13 — the shop's hand-over sheets of the last week, with each driver's answer (the counter, round C, item 8). */
    handOvers: (did: string) => sbg.request((c) => c.GET('/v1/sbg/agents/{did}/handovers', { params: { path: { did } } })),
    /** …and its one answer to a sheet its driver said was short. */
    answerHandOver: (did: string, manifestId: string, text: string) =>
      sbg.request((c) => c.POST('/v1/sbg/agents/{did}/handovers/{manifestId}/answer', { params: { path: { did, manifestId } }, body: { text } })),
    /** 2026-12-16 — the boxes staff closed that this shop hands to the next driver for their hub (E8, `to_hub`). */
    closedBoxes: (did: string) => sbg.request((c) => c.GET('/v1/sbg/agents/{did}/closed-boxes', { params: { path: { did } } })),
    /** …scanned out to that driver, by the pass on their phone. */
    handClosedBoxes: (did: string, driverBadgeId: string, parcelIds: string[]) =>
      sbg.request((c) => c.POST('/v1/sbg/agents/{did}/closed-boxes/hand', { params: { path: { did } }, body: { driverBadgeId, parcelIds } })),

    /** 2026-12-13 — the posters and guides staff approved for the shops of this country (the staff library, step 3). */
    materials: (did: string) => sbg.request((c) => c.GET('/v1/sbg/agents/{did}/materials', { params: { path: { did } } })),
    materialFile: (did: string, fileId: string) =>
      sbg.request<Blob>((c) => c.GET('/v1/sbg/agents/{did}/materials/{fileId}/content', { params: { path: { did, fileId } }, parseAs: 'blob' } as never)),

    handover: (
      agentDid: string,
      driverBadgeId: string,
      parcelIds: string[],
      opts?: { acknowledgeShortShip?: boolean; shortShipReason?: string; offPlanReason?: 'no_transport' | 'hub_full' | 'faster' | 'other'; offPlanNote?: string },
    ) =>
      sbg.request((c) =>
        c.POST('/v1/sbg/parcels/handover', {
          body: {
            agentDid,
            driverBadgeId,
            parcelIds,
            ...(opts?.acknowledgeShortShip ? { acknowledgeShortShip: true, shortShipReason: opts.shortShipReason } : {}),
            // 2026-11-06 — why parcels whose plan goes another way are handed onto this bus all the same.
            ...(opts?.offPlanReason ? { offPlanReason: opts.offPlanReason, ...(opts.offPlanNote ? { offPlanNote: opts.offPlanNote } : {}) } : {}),
            observedAt: new Date().toISOString(),
          },
        }),
      ),

    /** Mark a bus parcel arrived at this destination shop → issues the customer OTP. */
    arrive: (parcelId: string, destAgentDid: string) =>
      sbg.request((c) => c.POST('/v1/sbg/parcels/{id}/arrive', { params: { path: { id: parcelId } }, body: { destAgentDid, observedAt: new Date().toISOString() } })),

    /** Verify the customer's 4-digit code and hand the parcel over (photo optional, kept as proof). */
    /** 2026-12-30 — a parcel sold in a chat (apps/agent/sale.ts): where its sale stands, for the counter that holds it… */
    saleAt: (parcelId: string) => sbg.request((c) => c.GET('/v1/sbg/sales/at/{parcelId}', { params: { path: { parcelId } } })),
    /** …its buyer proved by the four digits, before they look… */
    saleCode: (parcelId: string, otp: string) => sbg.request((c) => c.POST('/v1/sbg/sales/at/{parcelId}/code', { params: { path: { parcelId } }, body: { otp } })),
    /** …the buyer has no internet: the counter says for them that they paid, and the seller is asked… */
    salePaid: (parcelId: string) => sbg.request((c) => c.POST('/v1/sbg/sales/at/{parcelId}/paid', { params: { path: { parcelId } } })),
    /** …or they do not want it: its seller chooses what happens with it. */
    saleUnwanted: (parcelId: string, why: 'not_as_shown' | 'damaged' | 'wrong_item' | 'changed_mind') =>
      sbg.request((c) => c.POST('/v1/sbg/sales/at/{parcelId}/unwanted', { params: { path: { parcelId } }, body: { why } })),

    pickup: (parcelId: string, agentDid: string, otp: string, deliveredPhotoRef?: string, /** 2026-12-27 — what was to be paid, paid by phone or QR code. */ paymentId?: string) =>
      sbg.request((c) =>
        c.POST('/v1/sbg/parcels/{id}/pickup', {
          params: { path: { id: parcelId } },
          body: { agentDid, otp, ...(deliveredPhotoRef ? { deliveredPhotoRef } : {}), ...(paymentId ? { paymentId } : {}) },
        }),
      ),

    /** Record the customer's rating of a delivered parcel. */
    rate: (parcelId: string, stars: number, raterMobile: string) =>
      sbg.request((c) => c.POST('/v1/sbg/parcels/{id}/rate', { params: { path: { id: parcelId } }, body: { stars, raterMobile } })),

    /** Resolve a buyer's collection code → the parcel + its shelf slot. */
    collect: (agentDid: string, collectionCode: string) =>
      sbg.request((c) => c.POST('/v1/sbg/parcels/collect', { body: { agentDid, collectionCode } })),

    /** Buyer checked the contents — close the order. */
    collectConfirm: (parcelId: string, agentDid: string, collectionCode: string, deliveredPhotoRef?: string, nameChecked?: boolean, paymentId?: string) =>
      sbg.request((c) =>
        c.POST('/v1/sbg/parcels/{id}/collect-confirm', { params: { path: { id: parcelId } }, body: { agentDid, collectionCode, ...(deliveredPhotoRef ? { deliveredPhotoRef } : {}), ...(nameChecked ? { nameChecked: true } : {}), ...(paymentId ? { paymentId } : {}) } }),
      ),

    /** Buyer refused the parcel — file the dispute with a reason + proof photo. */
    dispute: (parcelId: string, agentDid: string, reason: string, photoProofRef: string) =>
      sbg.request((c) =>
        c.POST('/v1/sbg/parcels/{id}/dispute', { params: { path: { id: parcelId } }, body: { agentDid, reason, photoProofRef } }),
      ),

    /** A bus dropped a bag here — one scan shelves every parcel inside for pickup. */
    /** What to bag: waiting parcels grouped by NEXT HOP, plus the bags already open at this shop. */
    bagPlan: (did: string) => sbg.request((c) => c.GET('/v1/sbg/agents/{did}/bag-plan', { params: { path: { did } } })),

    /** Open a bag at this shop for one destination — the driver will scan it once instead of every parcel. */
    openBag: (did: string, destZone: string) =>
      sbg.request((c) => c.POST('/v1/sbg/agents/{did}/totes', { params: { path: { did } }, body: { destZone } })),

    /** Drop a waiting parcel into the open bag. The shop path, so a parcel going elsewhere is refused. */
    fillBag: (did: string, code: string, parcelId: string, offPlan?: { reason: string; note?: string }) =>
      sbg.request((c) =>
        c.POST('/v1/sbg/agents/{did}/totes/{code}/fill', {
          params: { path: { did, code } },
          // 2026-11-06 — why it goes in this bag when its plan sends it elsewhere.
          body: { parcelId, observedAt: new Date().toISOString(), ...(offPlan ? { offPlanReason: offPlan.reason as never, ...(offPlan.note ? { offPlanNote: offPlan.note } : {}) } : {}) },
        }),
      ),

    /** Seal it. The server refuses if a parcel for that destination is still on the shelf, unless the
     *  shop knowingly leaves it — the same gate the parcel-by-parcel handover has. */
    sealBag: (did: string, code: string, opts?: { acknowledgeShortShip?: boolean; shortShipReason?: string; closure?: { seal?: string; photoRef: string } }) =>
      sbg.request((c) =>
        c.POST('/v1/sbg/agents/{did}/totes/{code}/seal', { params: { path: { did, code } }, body: { ...opts, observedAt: new Date().toISOString() } }),
      ),

    /** Round 36 — received on its seal: the number read off it, a photograph as it arrived, whether it is as it was closed. */
    /** 2026-12-03 — its tag in front of the counter: its QR code as scanned, or its number with the check code. */
    receiveBag: (did: string, code: string, receipt?: { sealNumber?: string; photoRef: string; asClosed: boolean }, proof?: { qr: string } | { check: string } | null) =>
      sbg.request((c) =>
        c.POST('/v1/sbg/agents/{did}/receive-bag', {
          params: { path: { did } },
          body: { code, ...(receipt ? { receipt } : {}), ...(proof && 'qr' in proof ? { bagQr: proof.qr } : {}), ...(proof && 'check' in proof ? { bagCheck: proof.check } : {}) },
        }),
      ),
    /** 2026-12-03 — a bag standing at this shop: its QR code (with its secret) and check code, for the driver to scan off the screen. */
    bagSticker: (code: string) => sbg.request((c) => c.GET('/v1/sbg/totes/{code}/sticker', { params: { path: { code } } })),
    /** 2026-12-04 — the tag of a bag standing at this shop, to print and put on the bag: its QR code and check code, as a picture. */
    bagTag: (code: string) => sbg.request((c) => c.GET('/v1/sbg/totes/{code}/tag', { params: { path: { code } } })),
    /** 2026-12-04 — a new tag for a bag standing at this shop: the old one stops working at once. */
    renewBagTag: (code: string) => sbg.request((c) => c.POST('/v1/sbg/totes/{code}/sticker/renew', { params: { path: { code } } })),

    /** Round 36 — a bag as the counter may read it before receiving it: how it was closed — never its seal's number. */
    bag: (code: string) => sbg.request((c) => c.GET('/v1/sbg/totes/{code}', { params: { path: { code } } })),

    /** Round 36 — a bag not as it was closed (the tamper protocol): held, operations told. */
    reportBagTamper: (code: string, body: { finding: 'seal_not_as_written' | 'seal_broken' | 'wrap_cut'; numberRead?: string; photoRefs: string[]; note?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/totes/{code}/tamper', { params: { path: { code } }, body: { ...body, observedAt: new Date().toISOString() } })),

    /* --------------------------------- F3: taking space on a run that is already going -------- */

    /**
     * SPACE A SHIPPER CAN BUY — open departures that have not left, soonest first.
     *
     * The other direction of this market. Posting a load and waiting for a carrier to bid is the right
     * shape when the load is the scarce thing; when it is not, the cheapest capacity in the network is a
     * truck leaving anyway, and this is the list of them. A full departure is simply absent — it is not an
     * error and nobody needs telling, because a row whose only content is "you cannot have this" is noise.
     */
    departureOffers: (filter?: { from?: string; to?: string }) =>
      sbg.request((c) => c.GET('/v1/sbg/departures' as never, { params: { query: { ...(filter?.from ? { from: filter.from } : {}), ...(filter?.to ? { to: filter.to } : {}) } } } as never)),

    /**
     * What this load would cost on that run, and which axis of it the load fills — BEFORE booking.
     *
     * The same rule the top-up fee is held to: say the price before anybody commits. It refuses for every
     * reason `book` would, so a shipper learns "only 12 m³ of space is left" while they can still do
     * something about it rather than at the moment they press the button.
     */
    quoteDeparture: (departureId: string, load: { description: string; weightKg: number; volumeM3?: number }) =>
      sbg.request((c) => c.POST('/v1/sbg/departures/{departureId}/quote' as never, { params: { path: { departureId } }, body: load } as never)),

    /** Take the space. The shipper is the token's own DID, never one the body names. */
    bookDeparture: (departureId: string, load: { description: string; weightKg: number; volumeM3?: number; freightId?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/departures/{departureId}/book' as never, { params: { path: { departureId } }, body: load } as never)),

    /** Give the space back — the shipper who took it, or the fleet that sold it. */
    /**
     * WHAT I BOOKED — the read this side shipped without.
     *
     * A shop took space, saw a toast, and the booking left their world: no time, no company, no way to
     * give it back, and no way to learn the run had been called off.
     */
    myDepartureBookings: () => sbg.request((c) => c.GET('/v1/sbg/departures/mine' as never, {} as never)),

    /**
     * SOMETHING WENT WRONG — recorded and evidenced, never decided by us.
     *
     * We did not take this payment and we carry no cover on these goods, so an award of ours would be
     * an award of somebody else’s money. What this gives both parties is the record.
     */
    openBookingClaim: (departureId: string, bookingId: string, body: { kind: string; description: string; photoRef?: string; amount?: number }) =>
      sbg.request((c) =>
        c.POST('/v1/sbg/departures/{departureId}/bookings/{bookingId}/claim' as never, { params: { path: { departureId, bookingId } }, body } as never),
      ),

    cancelDepartureBooking: (departureId: string, bookingId: string) =>
      sbg.request((c) =>
        c.POST('/v1/sbg/departures/{departureId}/bookings/{bookingId}/cancel' as never, { params: { path: { departureId, bookingId } } } as never),
      ),

    /** Reverse logistics: undo a drop-off within the 5-minute window with a torn-label photo → refund. */
    /** 2026-12-13 — a booked parcel refused at this counter: why, a photo, and for "other" a few words; its sender is told. */
    refuseAtCounter: (parcelId: string, body: { reason: 'forbidden_goods' | 'poorly_packed' | 'damaged' | 'too_big' | 'no_papers' | 'label_unreadable' | 'other'; photoRef: string; note?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/parcels/{id}/refuse', { params: { path: { id: parcelId } }, body })),

    voidParcel: (parcelId: string, agentDid: string, voidedPhotoRef: string) =>
      sbg.request((c) => c.POST('/v1/sbg/parcels/{id}/void', { params: { path: { id: parcelId } }, body: { agentDid, voidedPhotoRef } })),

    /** Round 35 — a parcel in the shop's hands found cut or opened (the tamper protocol): held here, operations told. */
    reportTamper: (parcelId: string, body: { photoRefs: string[]; note?: string; observedAt?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/parcels/{id}/tamper', { params: { path: { id: parcelId } }, body })),
  };
}

export type AgentApi = ReturnType<typeof createAgentApi>;
