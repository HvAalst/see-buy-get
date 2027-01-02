import type { GeoPoint } from '../../../shared/geo';
import type { LineEndsBody } from '../../../shared/lineZones';
import type { SbgClient } from '../client';
import type { components } from '../schema';

/**
 * Operator persona facade — the network's own staff, and the only role whose token carries the `*` scope.
 *
 * That makes this facade unlike every other one in this folder. The others are a HONEST SCOPE: a fleet
 * manager's token cannot reach a KYC decision, so naming those operations here would only produce a
 * button that 403s. An operator token can reach everything, so this list is not a boundary — it is an
 * inventory of what the console has actually built a screen for.
 *
 * Which is why it stays short and grows one screen at a time. A facade listing every operator route in
 * the contract would say the console does things nobody can do.
 */
/** A bare list asked by page: the rows, and the total the server says in a header beside them. */
type BareList = Promise<{ data?: unknown[]; error?: unknown; response: Response }>;
const paged = (asked: unknown) =>
  (asked as BareList).then((r) => ({ ...r, data: Array.isArray(r.data) ? { items: r.data, total: Number(r.response.headers.get('X-Total-Count') ?? r.data.length) || r.data.length } : undefined }));
const pageQuery = (ask: { q?: string; limit: number; offset: number }) => ({ ...(ask.q?.trim() ? { q: ask.q.trim() } : {}), limit: String(ask.limit), offset: String(ask.offset) });

export function createOperatorApi(sbg: SbgClient) {
  return {
    /**
     * The disputed-hazard queue: live constraints a driver says are not there any more.
     *
     * Longest-waiting first, measured from the DISPUTE rather than the report. Nothing else resolves
     * these — a refutation never clears a hazard, so anything in this list stays on every driver's map,
     * at full weight, until somebody here looks at it.
     */
    disputedConstraints: () => sbg.request((c) => c.GET('/v1/sbg/route-constraints/disputed', {})),

    /** The automatic flags as cases: the live ones (or the closed ones), the most pressing first. */
    flagCases: (which: 'live' | 'taken' | 'closed' = 'live', kind?: string) =>
      sbg.request((c) => c.GET('/v1/sbg/flag-cases' as never, { params: { query: { which, ...(kind ? { kind } : {}) } } } as never) as never),
    /** Take a case, let it go, note it, close it with a reason; or what is done from it (case-reach.service.ts). */
    caseAct: (caseId: string, act: 'take' | 'let-go' | 'note' | 'done' | 'no-answer' | 'ask-driver' | 'driver-said', body: Record<string, unknown> = {}) =>
      sbg.request((c) => c.POST(`/v1/sbg/flag-cases/${encodeURIComponent(caseId)}/${act}` as never, { body } as never) as never),
    /** 2026-12-28 — who to call about a case, without their numbers; one number when it is asked for; and the load's consignment note as a page. */
    caseReach: (caseId: string) => sbg.request((c) => c.GET('/v1/sbg/flag-cases/{caseId}/reach', { params: { path: { caseId } } })),
    caseNumber: (caseId: string, party: string, of?: string) => sbg.request((c) => c.GET('/v1/sbg/flag-cases/{caseId}/reach/{party}', { params: { path: { caseId, party }, ...(of ? { query: { of } } : {}) } })),
    /** 2026-12-30 — an order made in a chat, by its parcel: what the buyer and the seller said; and what one of us found, which both read. */
    saleForStaff: (parcelId: string) => sbg.request((c) => c.GET('/v1/sbg/sales/{parcelId}', { params: { path: { parcelId } } })),
    /** One seller in a chat: how it goes with them; and stopped with why, or let go on. */
    sellerForStaff: (vendorId: string) => sbg.request((c) => c.GET('/v1/sbg/sellers/{vendorId}', { params: { path: { vendorId } } })),
    stopSeller: (vendorId: string, body: { stop: boolean; reason?: string }) => sbg.request((c) => c.POST('/v1/sbg/sellers/{vendorId}/stop', { params: { path: { vendorId } }, body })),
    /** 2026-12-31 — one thing of theirs taken down with why, or put back; its photo, also of one that was; and a buyer who did not come, let to order again. */
    takeThingDown: (vendorId: string, linkId: string, body: { down: boolean; reason?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/sellers/{vendorId}/things/{linkId}/down', { params: { path: { vendorId, linkId } }, body })),
    thingPhotoBlob: (vendorId: string, linkId: string) =>
      sbg.request((c) => c.GET('/v1/sbg/sellers/{vendorId}/things/{linkId}/photo', { params: { path: { vendorId, linkId } }, parseAs: 'blob' } as never)),
    letBuyerOrder: (parcelId: string) => sbg.request((c) => c.POST('/v1/sbg/sales/{parcelId}/buyer-orders-again', { params: { path: { parcelId } } })),
    decideSale: (parcelId: string, body: { paid: boolean; reason: string }) => sbg.request((c) => c.POST('/v1/sbg/sales/{parcelId}/decision', { params: { path: { parcelId } }, body })),
    loadNotePage: (freightId: string) => sbg.request((c) => c.GET('/v1/sbg/dispatch/freight/{id}/consignment-note.html', { params: { path: { id: freightId } }, parseAs: 'text' })),
    /** Evidence that lasts: the fingerprints kept and whether their chain is whole; which server writes the store. */
    evidence: () => sbg.request((c) => c.GET('/v1/sbg/evidence' as never, {} as never) as never),
    /** 2026-11-11 — a hub down, said by staff when it cannot be reached; and open again. */
    hubDown: (mdpId: string, body: { reason: 'power' | 'flood' | 'security' | 'no_staff' | 'authority' | 'other'; note?: string; until: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/down', { params: { path: { id: mdpId } }, body })),
    hubUp: (mdpId: string) => sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/up', { params: { path: { id: mdpId } }, body: {} })),
    /** 2026-11-11 — the hub's word on its reopening: a new time, or that it opens at the time it gave (or now, that time past). */
    hubReopening: (mdpId: string, body: { until?: string }) => sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/down/reopening', { params: { path: { id: mdpId } }, body })),
    /** …and whether drivers may come for the bags standing in it while it is down. */
    hubCollect: (mdpId: string, collectable: boolean) => sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/down/collect', { params: { path: { id: mdpId } }, body: { collectable } })),
    /** The pilot, week by week: the week so far, every frozen week, and the compendium's targets. */
    pilot: () => sbg.request((c) => c.GET('/v1/sbg/pilot' as never, {} as never) as never),
    /** A company's tax invoices (KRA eTIMS, Kenya only): the newest first, in one state or all, and where they go. */
    fiscalInvoices: (entityId: string, state?: string) =>
      sbg.request((c) => c.GET('/v1/sbg/fiscal-invoices' as never, { params: { query: { entityId, limit: 50, ...(state ? { state } : {}) } } } as never) as never),
    /** One as a page to print: KRA's block and QR, marked COPY — staff never hold the buyer's original. */
    fiscalInvoicePage: (invoiceId: string) => sbg.request((c) => c.GET(`/v1/sbg/fiscal-invoices/${encodeURIComponent(invoiceId)}/invoice.html` as never, { parseAs: 'text' } as never) as never),
    /** Send one again: refused by KRA (once what it refused is fixed), or one KRA said it already held. */
    retryFiscalInvoice: (invoiceId: string) => sbg.request((c) => c.POST(`/v1/sbg/fiscal-invoices/${encodeURIComponent(invoiceId)}/retry` as never, {} as never) as never),
    /** Parcels declared lost, and those found again in the last thirty days. */
    lostParcels: () => sbg.request((c) => c.GET('/v1/sbg/lost-parcels' as never, {} as never) as never),
    /** Declare one lost after a search — refused before a week without a scan — or mark it found. */
    declareLost: (parcelId: string, body: { reason: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/parcels/{id}/lost' as never, { params: { path: { id: parcelId } }, body } as never) as never),
    /** The trail: a load's or a bag's anchored steps, each checked now against the chain. */
    trail: (ref: string) => sbg.request((c) => c.GET('/v1/sbg/ops/trail/{ref}', { params: { path: { ref } } })),
    /** 2026-11-21 — plates nobody answered about (a vehicle said to be sold), and staff's decision on one, with a reason. */
    lapsedPlateClaims: () => sbg.request((c) => c.GET('/v1/sbg/plate-claims/lapsed', {})),
    decidePlateClaim: (vehicleId: string, body: { claimId: string; release: boolean; reason: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/vehicles/{id}/plate-claim-decision', { params: { path: { id: vehicleId } }, body })),
    /** 2026-11-06 — a Bags_Waiting case's bags; the drivers an offer of one would reach; and the offer to the one chosen. */
    caseBags: (caseId: string) => sbg.request((c) => c.GET('/v1/sbg/flag-cases/{caseId}/bags', { params: { path: { caseId } } })),
    bagDrivers: (code: string) => sbg.request((c) => c.GET('/v1/sbg/totes/{code}/drivers', { params: { path: { code } } })),
    offerBag: (code: string, driverDid: string, by?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/totes/{code}/offer', { params: { path: { code } }, body: { driverDid, ...(by ? { by } : {}) } })),
    /** What staff opened: each record a member of staff read by its name or number, who, when, how many times. */
    staffReads: (query: { by?: string; record?: string }) => sbg.request((c) => c.GET('/v1/sbg/staff-reads', { params: { query } })),
    /**
     * 2026-10-25 — the terms of use, the data notice and the cookie statement every sign-up agrees to: every version,
     * written by one member of staff and published by a different one, or declined with a reason.
     */
    documents: () => sbg.request((c) => c.GET('/v1/sbg/documents', {})),
    /** 2026-11-03 — a country's review of a language (version 2), phrase by phrase, with its history: the Languages screen. */
    wordReviews: (locale: string, country: string) => sbg.request((c) => c.GET('/v1/sbg/words/{locale}/{country}/reviews', { params: { path: { locale, country } } })),
    /** 2026-11-27 — the notice phrases (said by the server): English and version 1 in a language, each under its review key. */
    noticeWords: (locale: string) => sbg.request((c) => c.GET('/v1/sbg/words/{locale}/notices', { params: { path: { locale } } })),
    reviewWord: (locale: string, country: string, key: string, body: { text?: string; keep?: boolean }) =>
      sbg.request((c) => c.PUT('/v1/sbg/words/{locale}/{country}/{key}', { params: { path: { locale, country, key } }, body })),
    /** 2026-11-29 — a page read: every phrase named that the country has not reviewed, kept as written in one go. */
    keepWords: (locale: string, country: string, keys: string[]) =>
      sbg.request((c) => c.POST('/v1/sbg/words/{locale}/{country}/kept', { params: { path: { locale, country } }, body: { keys } })),
    proposeDocument: (kind: string, body: { title: string; body: string; changeNote: string; askAgain: boolean; from?: string; link?: string; noticeDays?: 15 | 30; country?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/documents/{kind}/versions', { params: { path: { kind } }, body })),
    /** 2026-12-28 — the system's own text put forward as it is, with the note it carries: `reads` says which text the page showed. */
    proposeSystemText: (kind: string, reads: string, by?: string, noticeDays?: 15 | 30) =>
      sbg.request((c) => c.POST('/v1/sbg/documents/{kind}/system', { params: { path: { kind } }, body: { reads, ...(noticeDays ? { noticeDays } : {}), ...(by ? { by } : {}) } })),
    /** 2026-10-25 — a first text for a country's terms, naming its company of ours from the company's record ({} where none). */
    termsDraft: (country: string) => sbg.request((c) => c.GET('/v1/sbg/documents/terms/draft', { params: { query: { country } } })),
    publishDocument: (versionId: string, by?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/documents/versions/{versionId}/publish', { params: { path: { versionId } }, body: { ...(by ? { by } : {}) } })),
    declineDocument: (versionId: string, reason: string, by?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/documents/versions/{versionId}/decline', { params: { path: { versionId } }, body: { reason, ...(by ? { by } : {}) } })),
    /** Round 40 — the trail anchored outside our database: the auditor, a change waiting, the days kept; and an auditor's copy checked. */
    trailAnchors: () => sbg.request((c) => c.GET('/v1/sbg/ops/anchors', {})),
    /** What people wrote from the help's "Write to us": open (sorted), answered or closed; an answer by email; closing one. */
    supportInbox: (status: 'open' | 'answered' | 'closed') => sbg.request((c) => c.GET('/v1/sbg/ops/support', { params: { query: { status } } })),
    answerSupport: (reference: string, text: string) => sbg.request((c) => c.POST('/v1/sbg/ops/support/{reference}/answer', { params: { path: { reference } }, body: { text } })),
    closeSupport: (reference: string) => sbg.request((c) => c.POST('/v1/sbg/ops/support/{reference}/close', { params: { path: { reference } } })),
    /** 2026-12-24 — what people asked in the help that our pages did not answer; one put away or opened again; and a question of our own staff, answered from the staff's help. */
    helpQuestions: (status: 'open' | 'done') => sbg.request((c) => c.GET('/v1/sbg/ops/questions', { params: { query: { status } } })),
    settleQuestion: (id: string, body: { state: 'open' | 'done'; settled?: 'covered' | 'not_ours'; note?: string; by?: string }) => sbg.request((c) => c.POST('/v1/sbg/ops/questions/{id}', { params: { path: { id } }, body })),
    askHelp: (question: string) => sbg.request((c) => c.POST('/v1/sbg/ops/ask', { body: { question } })),
    helpHelped: (askId: string, helped: boolean) => sbg.request((c) => c.POST('/v1/sbg/ask/helped', { body: { askId, helped } })),
    proposeAuditor: (body: { address: string }) => sbg.request((c) => c.POST('/v1/sbg/ops/anchors/auditor', { body })),
    decideAuditor: (body: { approve: boolean; reason?: string }) => sbg.request((c) => c.POST('/v1/sbg/ops/anchors/auditor/decide', { body })),
    checkAnchorCopy: (body: { height: number; txId: string }) => sbg.request((c) => c.POST('/v1/sbg/ops/anchors/check', { body })),
    /** Round 35 — a unit held under the tamper protocol, by its code or number: every exception, who found it, the photographs. */
    tamperUnit: (ref: string) => sbg.request((c) => c.GET('/v1/sbg/ops/tamper/{ref}' as never, { params: { path: { ref } } } as never) as never),
    /** Release it, with what was found and done: the case closes under the same words. */
    releaseHold: (ref: string, body: { reason: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/ops/tamper/{ref}/release' as never, { params: { path: { ref } }, body } as never) as never),
    foundAgain: (parcelId: string, body: { note: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/parcels/{id}/found' as never, { params: { path: { id: parcelId } }, body } as never) as never),

    /**
     * Clear one — the ONLY way a reported hazard stops warning.
     *
     * `reason` is required by the server and kept forever: "either forgive or regret and we don't want
     * both". `by` names the human who made the call; the token only proves that somebody with the
     * operator credential did.
     */
    clearConstraint: (constraintId: string, reason: string, by?: string) =>
      sbg.request((c) =>
        c.POST('/v1/sbg/route-constraints/{id}/clear', {
          params: { path: { id: constraintId } },
          body: { reason, ...(by ? { by } : {}) },
        }),
      ),

    /** The group and its sisters — the shape of the business, not a public directory. */
    entities: () => sbg.request((c) => c.GET('/v1/sbg/entities', {})),

    /**
     * Everything one sister charges, on every lane, with the provenance of each number and the bounds the
     * next edit will be held to. One read, because the screen's job is comparing lanes with each other.
     */
    pricing: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/pricing', { params: { path: { entityId } } })),

    /**
     * Turn the three rate layers, for one lane or for everything.
     *
     * `null` clears a layer back to its fallback and `undefined` leaves it alone — two different
     * intentions, and the reason every field here is optional AND nullable rather than merely optional.
     * Rates are FRACTIONS on the wire; the screen owns the percent conversion and does it in one place.
     */
    setRates: (entityId: string, body: { lane?: string; costOfRiskPct?: number | null; profitOnRiskPct?: number | null; marginPct?: number | null }) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/rates', { params: { path: { entityId } }, body: body as never })),

    /** Set the tax a sister collects. A rate above zero is refused without a registration — by the server,
     *  and the screen says so before anybody presses save. */
    setTax: (entityId: string, body: { lane?: string; ratePct?: number | null; label?: string | null; registration?: string | null }) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/tax', { params: { path: { entityId } }, body: body as never })),
    /** 2026-12-22 — how a country's company sends its invoices: its name and VAT number on them, and what a real one waits for. */
    invoicing: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/invoicing', { params: { path: { entityId } } })),

    /** Set what a sister charges a shop or a store to put money in — flat below a threshold, free above.
     *  An EMPTY body removes the rule, which is how "we charge nothing to top up here" is said; a fee of
     *  zero is refused, because a charge of nothing still puts a fee on a shopkeeper's screen. */
    setTopUpFee: (entityId: string, body: { amount?: number; freeAbove?: number }) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/top-up-fee', { params: { path: { entityId } }, body: body as never })),

    /** Set figures on a company's list of amounts — what a parcel costs and what each step pays, in its own money.
     *  A key left out is left alone; `null` puts one back to what every company starts from. */
    setAmounts: (entityId: string, body: Record<string, number | null>) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/amounts', { params: { path: { entityId } }, body: body as never })),

    /** Set what a sister covers for free, and what it charges to cover more. */
    setInsurance: (entityId: string, body: { lane?: string; premiumPct?: number | null; freeLimit?: number | null }) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/insurance', { params: { path: { entityId } }, body: body as never })),

    /**
     * Say which of a CARRIER's own papers this sister will not trade without. The whole list every time —
     * an empty one is how "enforce nothing" is said, and it is the default.
     */
    /** Round 38 — the custody cap for new shops and new independent riders here. A kind left out is not capped. */
    setCustodyCaps: (entityId: string, body: { shop?: { start: number; liftedAfter: number }; rider?: { start: number; liftedAfter: number } }) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/custody-caps', { params: { path: { entityId } }, body })),
    /** Round 38 — where this company requires a seal on loads taken over in its country. */
    /** 2026-11-09 (D6) — how runs and extra legs are paid in a country: by bag or by km. */
    setRunPay: (entityId: string, mode: 'bag' | 'km') => sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/run-pay', { params: { path: { entityId } }, body: { mode } })),
    /** 2026-11-12 — the owner's D3: how many times the list figure a hub may set its fees to before staff approve. */
    setHubFeeCeiling: (entityId: string, multiple: number) => sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/hub-fee-ceiling', { params: { path: { entityId } }, body: { multiple } })),
    /** 2026-12-08 — the most units a hub's bag may hold in this country (hub plan part 3); a standard bag holds 10. */
    setHubBagUnitsMax: (entityId: string, units: number) => sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/hub-bag-units-max', { params: { path: { entityId } }, body: { units } })),
    /** Hubs that asked for fees above the ceiling, waiting for staff. */
    hubFeesAsked: () => sbg.request((c) => c.GET('/v1/sbg/hub-fees', {})),
    /** Approve them, or refuse them with why. */
    decideHubFees: (mdpId: string, approve: boolean, reason?: string) => sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/fee-decision', { params: { path: { id: mdpId } }, body: { approve, ...(reason ? { reason } : {}) } })),
    setSealRules: (entityId: string, body: { crossBorder: boolean; containers: boolean }) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/seal-rules', { params: { path: { entityId } }, body })),
    /* 2026-11-08 — a country's zones (zone pricing, step 1). */
    zones: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/zones', { params: { path: { entityId } } })),
    zoneShapes: (entityId: string, version?: number) =>
      sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/zones/shapes', { params: { path: { entityId }, query: version ? { version: String(version) } : {} } })),
    importZoneAreas: (entityId: string, body: { geojson: string; source: string; licence: string; attribution: string; level?: string; nameField?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/zones/areas', { params: { path: { entityId } }, body })),
    startZoneProposal: (entityId: string) => sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/zones/proposal', { params: { path: { entityId } } })),
    setZoneGroups: (entityId: string, groups: Array<{ key?: string; name: string }>) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/zones/groups', { params: { path: { entityId } }, body: { groups } })),
    startZoneDraft: (entityId: string) => sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/zones/draft', { params: { path: { entityId } } })),
    discardZoneDraft: (entityId: string) => sbg.request((c) => c.DELETE('/v1/sbg/entities/{entityId}/zones/draft', { params: { path: { entityId } } })),
    /** 2026-11-09 — which hub serves each zone of the map in force (the catchments-and-runs plan, Part A). */
    catchments: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/catchments', { params: { path: { entityId } } })),
    /** 2026-11-12 — a country's road map of hubs (the plan "Hubs on the Road", step 2). */
    roadMap: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/road-map', { params: { path: { entityId } } })),
    proposeRoadMap: (entityId: string) => sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/road-map/propose', { params: { path: { entityId } } })),
    setRoadMapRole: (entityId: string, mdpId: string, role: 'stop' | 'local') =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/road-map/hubs/{mdpId}', { params: { path: { entityId, mdpId } }, body: { role } })),
    setRoadMapLink: (entityId: string, a: string, b: string, on: boolean) => sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/road-map/links', { params: { path: { entityId } }, body: { a, b, on } })),
    setRoadMapMinKm: (entityId: string, km: number) => sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/road-map/min-km', { params: { path: { entityId } }, body: { km } })),
    confirmRoadMap: (entityId: string) => sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/road-map/confirm', { params: { path: { entityId } } })),
    /** 2026-11-12 — where hubs are needed (the plan "Hubs on the Road", step 3). */
    hubDensity: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/hub-density', { params: { path: { entityId } } })),
    /** 2026-11-12 — the country's hub list (the owner's D2 and D7). */
    hubList: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/hub-list', { params: { path: { entityId } } })),
    addHubRow: (entityId: string, body: { name: string; address?: string; lat?: number; lng?: number; phone?: string; email?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/hub-list', { params: { path: { entityId } }, body })),
    updateHubRow: (entityId: string, rowId: string, body: { name?: string; address?: string; lat?: number; lng?: number; phone?: string; email?: string; status?: 'open' | 'negotiating' | 'rejected'; reason?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/hub-list/{rowId}', { params: { path: { entityId, rowId } }, body })),
    inviteHubRow: (entityId: string, rowId: string) => sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/hub-list/{rowId}/invite', { params: { path: { entityId, rowId } } })),
    setDensityReach: (entityId: string, body: { urban: number; rural: number; remote: number }) => sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/hub-density/reach', { params: { path: { entityId } }, body })),
    proposeCatchments: (entityId: string) => sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/catchments/propose', { params: { path: { entityId } } })),
    /** 2026-11-09 — a net of hubs: a hub added to a zone (serve) or taken away from it. */
    assignCatchment: (entityId: string, code: string, mdpId: string, serve: boolean) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/catchments/{code}', { params: { path: { entityId, code } }, body: { mdpId, serve } })),
    changeZone: (entityId: string, code: string, body: { name?: string; group?: string; flags?: string[] }) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/zones/draft/zones/{code}', { params: { path: { entityId, code } }, body })),
    mergeZones: (entityId: string, codes: string[], name?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/zones/draft/merge', { params: { path: { entityId } }, body: { codes, ...(name ? { name } : {}) } })),
    moveZoneAreas: (entityId: string, areas: string[], to?: string, name?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/zones/draft/move', { params: { path: { entityId } }, body: { areas, ...(to ? { to } : {}), ...(name ? { name } : {}) } })),
    publishZones: (entityId: string, from?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/zones/draft/publish', { params: { path: { entityId } }, body: from ? { from } : {} })),
    /* 2026-11-08 — a country's price card (zone pricing, step 2). */
    priceCards: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/price-cards', { params: { path: { entityId } } })),
    /** 2026-11-08 — price against planned cost per pair of zones, the week a day falls in (zone pricing, step 4). */
    priceReport: (entityId: string, week?: string) =>
      sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/price-cards/report', { params: { path: { entityId }, query: week ? { week } : {} } })),
    setPriceCardSettings: (entityId: string, body: { filingRequired?: boolean; noticeDays?: number }) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/price-cards/settings', { params: { path: { entityId } }, body })),
    startPriceCard: (entityId: string, zoneMapVersion?: number, kind?: 'zones' | 'fixed') =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/price-cards/draft', { params: { path: { entityId } }, body: { ...(zoneMapVersion ? { zoneMapVersion } : {}), ...(kind ? { kind } : {}) } })),
    /** 2026-11-12 — the owner's D3: a large sender's own rate — its contract card or its discount; a second person approves. */
    businessRates: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/business-rates', { params: { path: { entityId } } })),
    proposeBusinessRate: (entityId: string, body: { vendorId: string; kind: 'card' | 'discount'; prices?: number[]; perExtraKg?: number; discountPct?: number; note?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/business-rates', { params: { path: { entityId } }, body })),
    approveBusinessRate: (entityId: string, vendorId: string) => sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/business-rates/{vendorId}/approve', { params: { path: { entityId, vendorId } } })),
    endBusinessRate: (entityId: string, vendorId: string) => sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/business-rates/{vendorId}/end', { params: { path: { entityId, vendorId } } })),
    /** 2026-11-12 — the owner's D3: how parcels are priced in a country — a fixed card, or by factors (the zones card). */
    setPricingMode: (entityId: string, mode: 'fixed' | 'factors') => sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/pricing-mode', { params: { path: { entityId } }, body: { mode } })),
    savePriceCard: (entityId: string, terms: unknown) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/price-cards/draft/terms', { params: { path: { entityId } }, body: terms as never })),
    discardPriceCard: (entityId: string) => sbg.request((c) => c.DELETE('/v1/sbg/entities/{entityId}/price-cards/draft', { params: { path: { entityId } } })),
    readyPriceCard: (entityId: string) => sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/price-cards/draft/ready', { params: { path: { entityId } } })),
    filePriceCard: (entityId: string, version: number, reference: string) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/price-cards/{version}/filed', { params: { path: { entityId, version: String(version) } }, body: { reference } })),
    clearPriceCard: (entityId: string, version: number, reference: string) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/price-cards/{version}/cleared', { params: { path: { entityId, version: String(version) } }, body: { reference } })),
    /** 2026-12-31 — `takesOver`: a card of the other kind brings its way of pricing with it on the day it starts. */
    approvePriceCard: (entityId: string, version: number, from?: string, takesOver?: boolean) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/price-cards/{version}/approve', { params: { path: { entityId, version: String(version) } }, body: { ...(from ? { from } : {}), ...(takesOver ? { takesOver } : {}) } })),
    /** 2026-12-31 — a ready card given back to be changed, its prices kept, with what to change. */
    giveBackPriceCard: (entityId: string, version: number, why: string) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/price-cards/{version}/back', { params: { path: { entityId, version: String(version) } }, body: { why } })),
    withdrawPriceCard: (entityId: string, version: number) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/price-cards/{version}/withdraw', { params: { path: { entityId, version: String(version) } } })),
    tryZonePrice: (entityId: string, q: { from: string; to: string; version?: number; kg?: string; l?: string; w?: string; h?: string; door?: boolean; fragile?: boolean }) =>
      sbg.request((c) =>
        c.GET('/v1/sbg/entities/{entityId}/price-cards/price', {
          params: { path: { entityId }, query: { from: q.from, to: q.to, ...(q.version ? { version: String(q.version) } : {}), ...(q.kg ? { kg: q.kg } : {}), ...(q.l ? { l: q.l } : {}), ...(q.w ? { w: q.w } : {}), ...(q.h ? { h: q.h } : {}), ...(q.door ? { door: 'true' } : {}), ...(q.fragile ? { fragile: 'true' } : {}) } },
        }),
      ),
    setCarrierPapers: (entityId: string, enforce: Array<'operator_licence' | 'carrier_insurance'>) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/carrier-papers', { params: { path: { entityId } }, body: { enforce } })),

    /**
     * Record the dates on a fleet operator's own papers. `null` clears one; leaving it out leaves it alone.
     * There is no field for the document a date was read from: that is whatever the fleet SENT for the paper,
     * carried across by the server — a copy reference is never typed by anybody.
     */
    recordCarrierPapers: (
      did: string,
      body: { licenceExpiresAt?: string | null; licenceNumber?: string | null; insurancePolicy?: string | null; insuranceExpiresAt?: string | null },
    ) => sbg.request((c) => c.POST('/v1/sbg/fleet/managers/{did}/papers', { params: { path: { did } }, body: body as never })),

    /** Turn down a document a fleet sent, with the reason the fleet is shown. */
    refuseCarrierPaper: (did: string, kind: 'operator_licence' | 'carrier_insurance', reason: string) =>
      sbg.request((c) => c.POST('/v1/sbg/fleet/managers/{did}/papers/refuse', { params: { path: { did } }, body: { kind, reason } })),

    /* ---- support: the screen that answers a phone call ---- */

    /** One parcel, whole — status, journey and the proofs attached to it. */
    parcel: (parcelId: string) => sbg.request((c) => c.GET('/v1/sbg/parcels/{id}', { params: { path: { id: parcelId } } })),

    /**
     * 2027-01-02 — A NEW CODE TO COLLECT A PARCEL, step by step (screens/CodeSteps.tsx). Who reads it by themselves; the number on the parcel, which
     * is noted in the name of whoever opens it; what came of the call; and the new code, which comes back here only where it is read out on the phone.
     */
    releaseCode: (parcelId: string, by?: string) => sbg.request((c) => c.GET('/v1/sbg/parcels/{id}/release-code', { params: { path: { id: parcelId }, query: { ...(by ? { by } : {}) } } })),
    reachForCode: (parcelId: string, side: 'receiver' | 'sender', by?: string) =>
      sbg.request((c) => c.GET('/v1/sbg/parcels/{id}/release-code/reach', { params: { path: { id: parcelId }, query: { side, ...(by ? { by } : {}) } } })),
    codeCalled: (parcelId: string, body: components['schemas']['CodeCalledDto']) => sbg.request((c) => c.POST('/v1/sbg/parcels/{id}/release-code/called', { params: { path: { id: parcelId } }, body })),
    giveCode: (parcelId: string, body: components['schemas']['NewCodeDto']) => sbg.request((c) => c.POST('/v1/sbg/parcels/{id}/release-code/new', { params: { path: { id: parcelId } }, body })),
    /** 2026-10-27 — what withdrawing a person's parcel would do now, and doing it with why: voided where it has not left its
     *  first shop, turned round at a hub to the shop it was handed in at, its sender paying the way back there. */
    withdrawPreview: (parcelId: string) => sbg.request((c) => c.GET('/v1/sbg/parcels/{id}/withdraw', { params: { path: { id: parcelId } } })),
    withdraw: (parcelId: string, body: { reason: string; by?: string }) => sbg.request((c) => c.POST('/v1/sbg/parcels/{id}/withdraw', { params: { path: { id: parcelId } }, body })),

    /* ---- the illustration library ---- */

    /** Every option of one vocabulary, with whatever picture it has and whose picture that is. */
    help: (topic: string) => sbg.request((c) => c.GET('/v1/sbg/help/{topic}', { params: { path: { topic } } })),

    /** Put this deployment's own drawing on an option. Overrides the network's; never deletes it. */
    setHelpImage: (topic: string, key: string, dataUrl: string) =>
      sbg.request((c) => c.PUT('/v1/sbg/help/{topic}/{key}/image', { params: { path: { topic, key } }, body: { dataUrl } as never })),

    /** Take this deployment's drawing back — which REVEALS the network's again rather than blanking it. */
    clearHelpImage: (topic: string, key: string) =>
      sbg.request((c) => c.DELETE('/v1/sbg/help/{topic}/{key}/image', { params: { path: { topic, key } } })),

    /* ---- money: what a company holds, owes, and pays out ---- */

    /** The network's own ledger — float per currency, today's fees, the last entries. Operator-only. */
    finance: () => sbg.request((c) => c.GET('/v1/sbg/finance', {})),

    /** What this company has raised for the people it owes. */
    payouts: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/payouts', { params: { path: { entityId } } })),

    /**
     * Raise today's payouts for everybody this company owes.
     *
     * It RAISES, it does not pay: the rail carries them and only the rail's answer moves the books. The
     * response says who was SKIPPED and why, which is the half that matters — a run that quietly pays
     * four of six people is how somebody finds out on Friday.
     */
    runPayouts: (entityId: string, by?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/payouts/run', { params: { path: { entityId } }, body: (by ? { by } : {}) as never })),

    /** Move one payout along its rail: submit, settle, fail, reverse. One step, and only the honest one. */
    movePayout: (payoutId: string, action: string, extra: { reason?: string; providerRef?: string; by?: string } = {}) =>
      sbg.request((c) =>
        c.POST(`/v1/sbg/payouts/{payoutId}/${action}` as '/v1/sbg/payouts/{payoutId}/submit', {
          params: { path: { payoutId } },
          body: Object.fromEntries(Object.entries(extra).filter(([, v]) => v)) as never,
        }),
      ),

    /* ---- money coming IN: what shops and stores have asked to pay, and what has been confirmed ---- */

    /** Every funding request, plus the payments that arrived with nobody's name on them. */
    funding: (entityId?: string) => sbg.request((c) => c.GET('/v1/rails/funding', { params: { query: entityId ? { entityId } : {} } })),

    /**
     * 2027-01-01 — MONEY CREDITED ON OUR WORD (backend hand-credit.types.ts): payments without a name, what waits for a second person and what
     * was named; one of them; who it could be, their number, and whether the number on their receipt is the same; and the ends of it. Above
     * what a country sets a second person is asked, also for a payment typed from a statement or one M-Pesa did not confirm.
     */
    handCredits: () => sbg.request((c) => c.GET('/v1/sbg/hand-credits', {})),
    handCredit: (id: string) => sbg.request((c) => c.GET('/v1/sbg/hand-credits/{id}', { params: { path: { id } } })),
    findWhoPaid: (id: string, q: string) => sbg.request((c) => c.GET('/v1/sbg/hand-credits/{id}/find', { params: { path: { id }, query: { q } } })),
    reachWhoPaid: (id: string, shop: string) => sbg.request((c) => c.GET('/v1/sbg/hand-credits/{id}/reach', { params: { path: { id }, query: { shop } } })),
    sameReceipt: (id: string, receipt: string) => sbg.request((c) => c.POST('/v1/sbg/hand-credits/{id}/receipt', { params: { path: { id } }, body: { receipt } })),
    nameIt: (id: string, body: components['schemas']['HandCreditDto']) => sbg.request((c) => c.POST('/v1/sbg/hand-credits/{id}/credit', { params: { path: { id } }, body })),
    paymentWentBack: (id: string, body: components['schemas']['HandReturnDto']) => sbg.request((c) => c.POST('/v1/sbg/hand-credits/{id}/return', { params: { path: { id } }, body })),
    /** Read on a statement by one of us, with the number that stands there: never the shop's own word. */
    creditFromStatement: (fundingId: string, body: components['schemas']['HandStatementDto']) => sbg.request((c) => c.POST('/v1/sbg/hand-credits/{id}/statement', { params: { path: { id: fundingId } }, body })),
    /** 2026-11-01 — a held paybill payment that is on M-Pesa's statement. */
    creditHeld: (heldId: string, body: components['schemas']['HandHeldDto']) => sbg.request((c) => c.POST('/v1/sbg/hand-credits/{id}/held', { params: { path: { id: heldId } }, body })),
    /** 2027-01-02 — the picture somebody sent with the number on their receipt, for who works with money in that one's country, every look noted. */
    typedPictureBlob: (who: string, mediaId: string, variant?: 'full' | 'thumb') =>
      sbg.request((c) => c.GET('/v1/sbg/typed-receipts/{who}/pictures/{mediaId}', { params: { path: { who, mediaId }, query: variant ? { variant } : {} }, parseAs: 'blob' } as never)),
    /** One of us looked for it on the statement, and it is not there: whoever typed it hears so. */
    notOnStatement: (who: string, body: components['schemas']['NotFoundDto']) => sbg.request((c) => c.POST('/v1/sbg/typed-receipts/{who}/not-found', { params: { path: { who } }, body })),
    /** 2027-01-02 — what became of a payment we made, step by step: its sheet, what one of us says, the second person, and a no. */
    payoutWaits: () => sbg.request((c) => c.GET('/v1/sbg/payout-answers')),
    payoutAnswer: (payoutId: string) => sbg.request((c) => c.GET('/v1/sbg/payouts/{payoutId}/answer', { params: { path: { payoutId } } })),
    sayPayout: (payoutId: string, body: components['schemas']['PayoutAnswerDto']) => sbg.request((c) => c.POST('/v1/sbg/payouts/{payoutId}/answer', { params: { path: { payoutId } }, body })),
    payoutSecond: (payoutId: string, body: components['schemas']['PayoutSecondDto']) => sbg.request((c) => c.POST('/v1/sbg/payouts/{payoutId}/answer/second', { params: { path: { payoutId } }, body })),
    payoutNot: (payoutId: string, body: components['schemas']['PayoutNotDto']) => sbg.request((c) => c.POST('/v1/sbg/payouts/{payoutId}/answer/not', { params: { path: { payoutId } }, body })),
    nameSecond: (id: string, body: components['schemas']['HandSecondDto']) => sbg.request((c) => c.POST('/v1/sbg/hand-credits/{id}/second', { params: { path: { id } }, body })),
    nameNot: (id: string, body: components['schemas']['HandNotDto']) => sbg.request((c) => c.POST('/v1/sbg/hand-credits/{id}/not', { params: { path: { id } }, body })),
    takeNameBack: (id: string, body: components['schemas']['HandBackDto']) => sbg.request((c) => c.POST('/v1/sbg/hand-credits/{id}/back', { params: { path: { id } }, body })),

    /** SANDBOX: stand in for the payment provider — the callback is signed and verified as a real one is. Another `reference`, or none, is one they typed wrongly. */
    simulateFunding: (fundingId: string, providerRef: string, amount: number, reference?: string) =>
      sbg.request((c) => c.POST('/v1/rails/funding/{fundingId}/simulate', { params: { path: { fundingId } }, body: { providerRef, amount, ...(reference === undefined ? {} : { reference }) } })),

    /** …or it is not on the statement: refused, with why. */
    refuseHeld: (heldId: string, reason: string, by?: string) =>
      sbg.request((c) => c.POST('/v1/rails/funding/held/{id}/refuse', { params: { path: { id: heldId } }, body: { reason, ...(by ? { by } : {}) } })),

    /** Close a request nobody paid, or take back one that bounced. */
    moveFunding: (fundingId: string, action: 'fail' | 'expire' | 'reverse', reason: string) =>
      sbg.request((c) =>
        c.POST(`/v1/rails/funding/{fundingId}/${action}` as '/v1/rails/funding/{fundingId}/fail', {
          params: { path: { fundingId } },
          body: { reason },
        }),
      ),

    /* ---- the network at a glance: monitoring, not deciding ---- */

    /** The five numbers, where every parcel is, and every standing alert — in one read. */
    dashboard: () => sbg.request((c) => c.GET('/v1/sbg/dashboard', {})),
    /** Each lane against the plans kept when its parcels were taken in: on time, how late, which way they went. */
    planVsActual: (days?: number) => sbg.request((c) => c.GET('/v1/sbg/network/plan-vs-actual', { params: { query: days ? { days: String(days) } : {} } })),
    /** 2026-12-27 — what our apps were refused, counted: per country, app and act, over the last 7, 30 or 90 days. */
    useActs: (days?: number) => sbg.request((c) => c.GET('/v1/sbg/ops/use/acts', { params: { query: days ? { days: days as 7 | 30 | 90 } : {} } })),
    /** 2026-12-27 — how far people get in the longer paths of our apps, step by step, over the same days. */
    usePaths: (days?: number) => sbg.request((c) => c.GET('/v1/sbg/ops/use/paths', { params: { query: days ? { days: days as 7 | 30 | 90 } : {} } })),
    /** 2026-12-28 — the visits to our public site: how many came how far, up to a sign-up, and what they tapped first, over the same days. */
    useVisits: (days?: number) => sbg.request((c) => c.GET('/v1/sbg/ops/use/visits', { params: { query: days ? { days: days as 7 | 30 | 90 } : {} } })),
    /** 2026-12-27 — how our apps do: each release beside the one before it, the errors in our own code, and what goes less well than it did. */
    useHealth: (days?: number) => sbg.request((c) => c.GET('/v1/sbg/ops/use/health', { params: { query: days ? { days: days as 7 | 30 | 90 } : {} } })),
    /** 2026-12-25 — each step of the front page's sign-up, counted over the last days: reached, gone on from, stopped at. Counts only. */
    joinSteps: (days?: number) => sbg.request((c) => c.GET('/v1/sbg/ops/join-steps', { params: { query: days ? { days: String(days) } : {} } })),

    /** Every shop on the network, light: its name, its place, its state and when it last checked in — for the map, the count and a pick by name. */
    agents: () => sbg.request((c) => c.GET('/v1/sbg/agents', { params: { query: { view: 'light' } } } as never)),
    /** A page of the shops with their float, shelf, rating and tools, searched by the server (2026-11-30): the total comes in a header beside the bare list. */
    /** `state`: only the shops whose row says that state — worked out by the server, which is where the list is searched. */
    agentsPage: (ask: { q?: string; limit: number; offset: number; state?: string }) =>
      sbg.request((c) => paged(c.GET('/v1/sbg/agents', { params: { query: { ...pageQuery(ask), ...(ask.state ? { state: ask.state } : {}) } } } as never))),

    /** Every store, as a row made for staff: who it is, which company settles it, its float, how it signs in. */
    stores: () => sbg.request((c) => c.GET('/v1/sbg/vendors', {})),

    /**
     * One store, opened by staff: what somebody answering its call needs. Assembled for the purpose on the
     * server — no signing secret, no buyer, no whole phone number — and NOT the store's own routes, which
     * staff's sign-in also opens and which carry all three.
     */
    storeDesk: (vendorId: string) => sbg.request((c) => c.GET('/v1/sbg/vendors/{id}/desk', { params: { path: { id: vendorId } } })),

    /** The sort hubs, light: each one's name, country and zones — for a pick of zones. */
    hubs: () => sbg.request((c) => c.GET('/v1/sbg/mdps', { params: { query: { view: 'light' } } } as never)),
    /** A page of the hubs with their floor, fees, tools and the bags standing there, searched by the server (2026-11-30). */
    /** 2026-12-09 — `mdpId`: that one hub exactly, never another whose id begins the same (a notice opening one hub's card; w2-hub 3). */
    hubsPage: (ask: { q?: string; limit: number; offset: number; state?: string; mdpId?: string }) =>
      sbg.request((c) => paged(c.GET('/v1/sbg/mdps', { params: { query: { ...pageQuery(ask), ...(ask.state ? { state: ask.state } : {}), ...(ask.mdpId ? { mdpId: ask.mdpId } : {}) } } } as never))),
    /** How many bags are on the road now: a count, read off a page of one. */
    bagsOnRoad: () => sbg.request((c) => paged(c.GET('/v1/sbg/totes', { params: { query: { location: '', status: 'in_transit', limit: '1' } } } as never))),

    /** The bag pool — which hub each is at, what is in it, and which are on the road. */
    // The two filters are typed REQUIRED by the generated client and are optional at runtime — the S5a
    // contract quirk the library documents. Empty strings mean no filter; the backend reads a falsy
    // value as "all", which is what the whole pool is.
    totes: () => sbg.request((c) => c.GET('/v1/sbg/totes', { params: { query: { location: '', status: '' } } })),

    /** Where the shops ARE, and how many of them are actually open. */
    heatmap: () => sbg.request((c) => c.GET('/v1/sbg/heatmap', {})),

    /* ---- the decision queues: work that stops until a person decides ---- */

    /** Open damage claims, oldest first — the case somebody has waited longest for needs answering most. */
    disputes: () => sbg.request((c) => c.GET('/v1/sbg/disputes', {})),
    /** Every problem reported, newest first: the damage claim reports made. Staff read them and decide nothing. */
    damageReports: () => sbg.request((c) => c.GET('/v1/sbg/damage-reports', {})),
    damageReportFile: (parcelId: string) => sbg.request<Blob>((c) => c.GET('/v1/sbg/parcels/{id}/damage-report/file' as never, { params: { path: { id: parcelId } }, parseAs: 'blob' } as never)),

    /**
     * Decide one: upheld, partly upheld or rejected — and every one of them carries a note, because the
     * claimant is shown it and a person whose goods arrived broken is owed an explanation even when they
     * are not owed money.
     */
    resolveDispute: (parcelId: string, body: { decision: string; award?: number; note: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/disputes/{parcelId}/resolve', { params: { path: { parcelId } }, body: body as never })),

    /** FP3b — open freight claims, oldest first: damaged, short or not received, against a delivered load. */
    freightClaims: () => sbg.request((c) => c.GET('/v1/sbg/freight-claims', {})),
    /** FP3b — decide one. An award only where a sister billed the load; every ending carries the note the claimant is shown. */
    resolveFreightClaim: (freightId: string, body: { decision: string; award?: number; note: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/freight-claims/{id}/resolve', { params: { path: { id: freightId } }, body: body as never })),

    /** Parcels nobody claimed and nobody is paying to recover — a queue, because the RULE is local law. */
    disposalQueue: () => sbg.request((c) => c.GET('/v1/sbg/ops/disposal-queue', {})),

    /** Close one out, and settle what the shop is owed for having held it. */
    writeOff: (parcelId: string, body: { by?: string; reason?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/parcels/{id}/write-off', { params: { path: { id: parcelId } }, body: body as never })),
    /** 2026-12-16 — a closed box kept at its hub: what was done with it under its country's rule, recorded (E8). */
    closedBoxDisposed: (parcelId: string, note?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/parcels/{id}/disposed', { params: { path: { id: parcelId } }, body: note ? { note } : {} })),

    /**
     * HOW ESTABLISHED THE NETWORK IS, COUNTRY BY COUNTRY.
     *
     * A privilege level per jurisdiction: what may be promised, charged, held and taken in where.
     * Read by anything that has to know what it may offer; only an operator may move one.
     */
    presence: () => sbg.request((c) => c.GET('/v1/sbg/presence', {})),

    /** Answers `{ applied }` for a change that gives the country nothing, `{ proposal }` for one a second person must approve. */
    setPresence: (jurisdiction: string, body: { level: string; overrides?: Record<string, boolean>; note?: string; by?: string; testersOnly?: boolean }) =>
      sbg.request((c) => c.POST('/v1/sbg/presence/{jurisdiction}', { params: { path: { jurisdiction } }, body: body as never })),

    /** 2026-11-13 — TEST MODE: a country's test list, and what was changed on it. */
    presenceTesters: (jurisdiction: string) => sbg.request((c) => c.GET('/v1/sbg/presence/{jurisdiction}/testers', { params: { path: { jurisdiction } } })),
    /** Put somebody on the list — one person is enough; the change is kept with their name. */
    addPresenceTester: (jurisdiction: string, body: { phone: string; name: string; role: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/presence/{jurisdiction}/testers', { params: { path: { jurisdiction } }, body: body as never })),
    /** 2026-12-20 — a sign-in code for a tester, shown once, for staff to send them by WhatsApp. */
    presenceTesterCode: (jurisdiction: string, phoneHash: string) =>
      sbg.request((c) => c.POST('/v1/sbg/presence/{jurisdiction}/testers/{phoneHash}/code', { params: { path: { jurisdiction, phoneHash } } })),
    /** Take somebody off the list, by the fingerprint the list shows. */
    removePresenceTester: (jurisdiction: string, phoneHash: string) =>
      sbg.request((c) => c.DELETE('/v1/sbg/presence/{jurisdiction}/testers/{phoneHash}', { params: { path: { jurisdiction, phoneHash } } })),

    /** CA3/CA7 — create a company of ours or a partner, as a draft. */
    createCompany: (body: { kind: 'sister' | 'partner'; jurisdiction: string; name: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/entities', { body: body as never })),

    /** CA3 — one company's record, readiness, papers, lapses and changes. */
    companyRecord: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/record', { params: { path: { entityId } } })),
    /** 2026-12-11 — a clearing agent's desk, read only (the clearing-agent plan, part 1). */
    clearingDesk: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/clearing/desk/{entityId}', { params: { path: { entityId } } })),
    /** 2026-12-11 — the authorisations a company gave or holds as clearing agent, read only (the clearing-agent plan, part 2). */
    clearingMandates: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/clearing/mandates/{entityId}', { params: { path: { entityId } } })),
    /** 2026-12-11 — clearing licences, checked against the authority's list by two of staff (the clearing-agent plan, part 3). */
    clearingLicences: () => sbg.request((c) => c.GET('/v1/sbg/clearing/licences')),
    // 2026-12-11 — payments asked without a receipt, reported privately (the clearing-agent plan, part 6): staff read and note.
    clearingReports: () => sbg.request((c) => c.GET('/v1/sbg/clearing/reports')),
    /** 2026-12-28 — clearing work traders put out for agents to offer on, read only. */
    clearingJobs: () => sbg.request((c) => c.GET('/v1/sbg/clearing/jobs')),
    noteClearingReport: (reportId: string, body: { words: string; by?: string }) => sbg.request((c) => c.POST('/v1/sbg/clearing/reports/{reportId}/note', { params: { path: { reportId } }, body })),
    /** 2026-12-12 (W3) — the file a report carries, for staff of the country. */
    clearingReportFile: (reportId: string) =>
      sbg.request((c) => c.GET(`/v1/sbg/clearing/reports/${encodeURIComponent(reportId)}/file` as never, { parseAs: 'blob' } as never) as never),
    clearingLicencesOf: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/clearing/licences/{entityId}', { params: { path: { entityId } } })),
    checkClearingLicence: (entityId: string, country: string, body: { outcome: 'matches' | 'not_found'; source: string; note?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/clearing/licences/{entityId}/{country}/check', { params: { path: { entityId, country } }, body })),
    suspendClearingLicence: (entityId: string, country: string, body: { source: string; reason: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/clearing/licences/{entityId}/{country}/suspend', { params: { path: { entityId, country } }, body })),
    liftClearingLicence: (entityId: string, country: string, body: { source: string; reason: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/clearing/licences/{entityId}/{country}/lift', { params: { path: { entityId, country } }, body })),
    /** 2026-11-20 — a partner company's record: what it owes each hand, step by step (the payments plan, 3a). */
    partnerOwed: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/partner-owed', { params: { path: { entityId } } })),
    /** 2026-12-26 — carriers that sell trips where we only match: the list, one's permission (two of us give it, one takes it back), its weeks, our fee. */
    carriers: () => sbg.request((c) => c.GET('/v1/sbg/carriers')),
    carrierPermit: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/carrier-permit', { params: { path: { entityId } } })),
    carrierPermitForward: (entityId: string, body: { feePct: number; arrivals: boolean; feeEntityId?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/carrier-permit', { params: { path: { entityId } }, body })),
    carrierPermitDecide: (entityId: string, body: { give: boolean; note?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/carrier-permit/decision', { params: { path: { entityId } }, body })),
    /** 2026-12-26 — a partner on hold at once, and let go on; the proof of a payment its hand says never came; the companies that applied at seebuyget.com/partner. */
    holdPartner: (entityId: string, body: { reason: string; by?: string }) => sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/hold', { params: { path: { entityId } }, body })),
    liftPartnerHold: (entityId: string, body: { note?: string; by?: string }) => sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/hold/lift', { params: { path: { entityId } }, body })),
    carrierPaymentProven: (entityId: string, settlementId: string, body: { reason: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/carrier-payments/{settlementId}/proven', { params: { path: { entityId, settlementId } }, body })),
    partnerApplications: () => sbg.request((c) => c.GET('/v1/sbg/partner-applications')),
    decidePartnerApplication: (reference: string, body: { takeOn: boolean; note?: string; by?: string; leadId?: string; otherIds?: string[] }) =>
      sbg.request((c) => c.POST('/v1/sbg/partner-applications/{reference}/decision', { params: { path: { reference } }, body })),
    /** 2026-12-29 — a member of our staff for each partner: who, chosen by an administrator; where every partner stands; and a code that opens the Partner app as one of them sees it, to read. */
    partnerContact: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/partner-contact', { params: { path: { entityId } } })),
    setPartnerContact: (entityId: string, body: { leadId: string; otherIds?: string[]; by?: string }) =>
      sbg.request((c) => c.PUT('/v1/sbg/entities/{entityId}/partner-contact', { params: { path: { entityId } }, body })),
    partnersStanding: () => sbg.request((c) => c.GET('/v1/sbg/partners/standing')),
    /** 2026-12-29 — a partner's own account for SeeBuyGet money: every partner's, one with its lines, right or not, a question about a line, and its bank's letter. */
    partnerAccounts: () => sbg.request((c) => c.GET('/v1/sbg/partner-accounts')),
    partnerBank: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/partner-bank', { params: { path: { entityId } } })),
    decidePartnerAccount: (entityId: string, body: { accountId: string; right: boolean; reason?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/partner-bank/decision', { params: { path: { entityId } }, body })),
    askPartnerLine: (entityId: string, lineId: string, body: { question: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/partner-bank/lines/{lineId}/question', { params: { path: { entityId, lineId } }, body })),
    partnerBankLetter: (entityId: string, accountId: string) =>
      sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/partner-bank/{accountId}/letter', { params: { path: { entityId, accountId } }, parseAs: 'blob' })),
    partnerLook: (entityId: string) => sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/partner-look', { params: { path: { entityId } } })),
    carrierPermitEnd: (entityId: string, body: { reason: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/carrier-permit/end', { params: { path: { entityId } }, body })),
    carrierAccounts: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/carrier-accounts', { params: { path: { entityId } } })),
    carrierFees: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/carrier-fees', { params: { path: { entityId } } })),
    carrierFeePaid: (entityId: string, invoiceId: string, body: { reference: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/carrier-fees/{invoiceId}/paid', { params: { path: { entityId, invoiceId } }, body })),
    carrierFeePage: (entityId: string, invoiceId: string) =>
      sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/carrier-fees/{invoiceId}/page', { params: { path: { entityId, invoiceId } }, parseAs: 'text' }) as never),
    /** 2026-11-24 — what companies of ours owe a partner, week by week, and a week paid by bank transfer (route plan part 4). */
    partnerStatements: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/partner-statements', { params: { path: { entityId } } })),
    partnerStatementPaid: (entityId: string, statementId: string, reference: string) => sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/partner-statements/{statementId}/paid', { params: { path: { entityId, statementId } }, body: { reference } })),
    /** 2026-11-20 — the checks on a partner's figures: what to look at, what was looked at, the last AI review (3b). */
    partnerChecks: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/partner-checks', { params: { path: { entityId } } })),
    partnerCheckLooked: (entityId: string, flagId: string, note?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/partner-checks/{flagId}/looked', { params: { path: { entityId, flagId } }, body: { ...(note?.trim() ? { note: note.trim() } : {}) } })),
    partnerReview: (entityId: string) => sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/partner-checks/review', { params: { path: { entityId } } })),
    /** 2026-11-20 — a partner's own people in the Partner app: who is in it, added by number and name, taken out by name (3c). */
    // 2026-12-09 — searched and a page at a time (gap 3), as staff and as the partner's own administrators read it.
    partnerMembers: (entityId: string, ask: { q?: string; limit: number; offset: number }) =>
      sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/partner-members', { params: { path: { entityId }, query: pageQuery(ask) } })),
    invitePartnerMember: (entityId: string, phone: string, name: string) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/partner-members', { params: { path: { entityId } }, body: { phone, name } })),
    removePartnerMember: (entityId: string, memberId: string) =>
      sbg.request((c) => c.DELETE('/v1/sbg/entities/{entityId}/partner-members/{memberId}', { params: { path: { entityId, memberId } } })),
    /** 2026-11-20 — a partner's payment account in the payment hub: its provider, what it holds, its payments (step 4a). */
    partnerPaymentAccount: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/payment-account', { params: { path: { entityId } } })),
    /** A try of it: a payment prompt to a phone, on test money. */
    tryPartnerPayment: (entityId: string, phone: string, amount: number) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/payment-account/try', { params: { path: { entityId } }, body: { ...(phone ? { phone } : {}), amount } })),
    /** 4b — our fee on the partner's payments, a percentage (P4-c). */
    /** 4c — a partner's payouts to its hands; and paying them now, by name. */
    partnerPayouts: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/partner-payouts', { params: { path: { entityId } } })),
    payPartnerNow: (entityId: string) => sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/partner-payouts/run', { params: { path: { entityId } } })),
    setPartnerFee: (entityId: string, pct: number) => sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/payment-account/fee', { params: { path: { entityId } }, body: { pct } })),
    /** 2026-11-25 (route plan part 4) — the partner's key at its payout provider, by name; and its live key switched on by a second person. */
    setPartnerPayoutKey: (entityId: string, key: string, test: boolean) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/payment-account/key', { params: { path: { entityId } }, body: { key, test } })),
    /** 2026-12-31 — the key taken away, by one of us alone; `next`: only the newer one that waits, the one in use pays on. */
    takePartnerPayoutKey: (entityId: string, next?: boolean) =>
      sbg.request((c) => c.DELETE('/v1/sbg/entities/{entityId}/payment-account/key', { params: { path: { entityId }, query: next ? { next: '1' } : {} } } as never)),
    switchPartnerPayoutLive: (entityId: string) => sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/payment-account/live', { params: { path: { entityId } } })),

    saveCompanyRecord: (entityId: string, body: Record<string, unknown>) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/record', { params: { path: { entityId } }, body: body as never })),

    /** A company's own change to a licence, a policy, a bank account or who may sign — with its paper, in one act. */
    declareCompanyChange: (entityId: string, body: Record<string, unknown>) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/record/declare', { params: { path: { entityId } }, body: body as never })),

    /**
     * A PAPER REPORTED AS NOT RIGHT. Anybody signed in and connected to the company reports, with what shows it; the
     * company answers; one member of staff dismisses, two strike. The paper keeps counting until it is struck.
     */
    reportCompanyPaper: (entityId: string, documentId: string, body: { category: string; note: string; evidenceDataUrl: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/documents/{documentId}/report', { params: { path: { entityId, documentId } }, body: body as never })),
    answerPaperReport: (caseId: string, body: { note: string; evidenceDataUrl?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/paper-reports/{caseId}/answer', { params: { path: { caseId } }, body: body as never })),
    paperReports: () => sbg.request((c) => c.GET('/v1/sbg/paper-reports', {})),
    paperReport: (caseId: string) => sbg.request((c) => c.GET('/v1/sbg/paper-reports/{caseId}', { params: { path: { caseId } } })),
    paperReportEvidence: (caseId: string, evidenceId: string) =>
      sbg.request((c) => c.GET('/v1/sbg/paper-reports/{caseId}/evidence/{evidenceId}', { params: { path: { caseId, evidenceId } }, parseAs: 'blob' })),
    /** `reason` is read by the company. */
    dismissPaperReport: (caseId: string, reason: string, by?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/paper-reports/{caseId}/dismiss', { params: { path: { caseId } }, body: { reason, ...(by ? { by } : {}) } })),
    /** The first member of staff: the reason the second approves on the strength of. It strikes nothing. */
    proposePaperStrike: (caseId: string, reason: string, by?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/paper-reports/{caseId}/strike/propose', { params: { path: { caseId } }, body: { reason, ...(by ? { by } : {}) } })),
    approvePaperStrike: (caseId: string, by?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/paper-reports/{caseId}/strike/approve', { params: { path: { caseId } }, body: { ...(by ? { by } : {}) } })),

    /** CA4 — papers: fingerprinted on arrival, verified by a second person. */
    uploadCompanyDocument: (entityId: string, body: { kind: string; title: string; dataUrl: string; relatesTo?: string; expiresAt?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/documents', { params: { path: { entityId } }, body: body as never })),

    companyDocumentFile: (entityId: string, documentId: string) =>
      sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/documents/{documentId}/file', { params: { path: { entityId, documentId } }, parseAs: 'blob' })),

    /*
     * 2026-12-15 — NO GENERAL MEDIA LOADER HERE. The general media door (`GET /v1/sbg/media/{id}`) opens no picture to staff any
     * more, whatever its kind: every picture the console shows comes through the door of its own record, below, for the role that
     * decides on it, in that record's country. Its bytes still come with `Cache-Control: private, no-store`, which is why a bare
     * `<img src>` cannot load them: the browser sends no bearer, so `AuthImage` is handed one of these loaders.
     */

    /**
     * 2026-12-14 — one paper a joining shop sent (its licence, its owner's ID, its front), for its row in "Joining the network".
     * Through the shop's own door: staff who check papers, in the shop's country, and only while the papers wait for a decision.
     */
    shopPaperBlob: (did: string, mediaId: string, variant?: 'full' | 'thumb') =>
      sbg.request((c) => c.GET('/v1/sbg/agents/{did}/papers/{mediaId}', { params: { path: { did, mediaId }, query: variant ? { variant } : {} }, parseAs: 'blob' } as never)),

    /*
     * 2026-12-14 — EACH OTHER PICTURE STAFF DECIDE ON, THROUGH ITS OWN RECORD'S DOOR, as a shop's papers: an ID photo never opens for
     * staff through the general media door. Papers (a hub's, a driver's or rider's, a fleet's) and an ID dispute's photos: staff who
     * check papers, in the record's country. A claim's evidence: staff who work the claims, in the parcel's or the load's country.
     * Each only while it waits for a decision.
     */
    hubPaperBlob: (mdpId: string, mediaId: string, variant?: 'full' | 'thumb') =>
      sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/papers/{mediaId}', { params: { path: { id: mdpId, mediaId }, query: variant ? { variant } : {} }, parseAs: 'blob' } as never)),
    driverPaperBlob: (did: string, mediaId: string, variant?: 'full' | 'thumb') =>
      sbg.request((c) => c.GET('/v1/sbg/fleet/drivers/{did}/papers/{mediaId}', { params: { path: { did, mediaId }, query: variant ? { variant } : {} }, parseAs: 'blob' } as never)),
    fleetPaperBlob: (did: string, mediaId: string, variant?: 'full' | 'thumb') =>
      sbg.request((c) => c.GET('/v1/sbg/fleet/managers/{did}/papers/{mediaId}', { params: { path: { did, mediaId }, query: variant ? { variant } : {} }, parseAs: 'blob' } as never)),
    idDisputePhotoBlob: (disputeId: string, mediaId: string, variant?: 'full' | 'thumb') =>
      sbg.request((c) => c.GET('/v1/sbg/id-disputes/{disputeId}/photos/{mediaId}', { params: { path: { disputeId, mediaId }, query: variant ? { variant } : {} }, parseAs: 'blob' } as never)),
    disputeEvidenceBlob: (parcelId: string, mediaId: string, variant?: 'full' | 'thumb') =>
      sbg.request((c) => c.GET('/v1/sbg/disputes/{parcelId}/evidence/{mediaId}', { params: { path: { parcelId, mediaId }, query: variant ? { variant } : {} }, parseAs: 'blob' } as never)),
    freightClaimEvidenceBlob: (freightId: string, mediaId: string, variant?: 'full' | 'thumb') =>
      sbg.request((c) => c.GET('/v1/sbg/freight-claims/{id}/evidence/{mediaId}', { params: { path: { id: freightId, mediaId }, query: variant ? { variant } : {} }, parseAs: 'blob' } as never)),

    /*
     * 2026-12-15 — THE CONSOLE'S OTHER PICTURES, EACH THROUGH ITS OWN RECORD'S DOOR (staff-pictures.controller.ts), never the general
     * media door. For staff who check papers: a courier's renewed driving licence and policy while they wait, a driver's badge photo
     * shown now, a shop's licence, a fleet's own papers, a GS1 dispute's licences while it waits. For support: a held payment's photos
     * and a disputed hazard's, while they wait. For admin: an observation's evidence, while it keeps it. Each in the record's country.
     */
    licenceRenewalBlob: (did: string, mediaId: string, variant?: 'full' | 'thumb') =>
      sbg.request((c) => c.GET('/v1/sbg/fleet/drivers/{did}/licence-renewal/{mediaId}', { params: { path: { did, mediaId }, query: variant ? { variant } : {} }, parseAs: 'blob' } as never)),
    courierCoverBlob: (did: string, mediaId: string, variant?: 'full' | 'thumb') =>
      sbg.request((c) => c.GET('/v1/sbg/fleet/drivers/{did}/cover/{mediaId}', { params: { path: { did, mediaId }, query: variant ? { variant } : {} }, parseAs: 'blob' } as never)),
    portraitBlob: (did: string, mediaId: string, variant?: 'full' | 'thumb') =>
      sbg.request((c) => c.GET('/v1/sbg/fleet/drivers/{did}/portrait/{mediaId}', { params: { path: { did, mediaId }, query: variant ? { variant } : {} }, parseAs: 'blob' } as never)),
    shopLicenceBlob: (did: string, mediaId: string, variant?: 'full' | 'thumb') =>
      sbg.request((c) => c.GET('/v1/sbg/agents/{did}/licence/{mediaId}', { params: { path: { did, mediaId }, query: variant ? { variant } : {} }, parseAs: 'blob' } as never)),
    carrierPaperBlob: (did: string, mediaId: string, variant?: 'full' | 'thumb') =>
      sbg.request((c) => c.GET('/v1/sbg/fleet/managers/{did}/carrier-papers/{mediaId}', { params: { path: { did, mediaId }, query: variant ? { variant } : {} }, parseAs: 'blob' } as never)),
    heldPayPhotoBlob: (freightId: string, mediaId: string, variant?: 'full' | 'thumb') =>
      sbg.request((c) => c.GET('/v1/sbg/holds/{freightId}/photos/{mediaId}', { params: { path: { freightId, mediaId }, query: variant ? { variant } : {} }, parseAs: 'blob' } as never)),
    hazardPhotoBlob: (constraintId: string, mediaId: string, variant?: 'full' | 'thumb') =>
      sbg.request((c) => c.GET('/v1/sbg/route-constraints/{id}/photos/{mediaId}', { params: { path: { id: constraintId, mediaId }, query: variant ? { variant } : {} }, parseAs: 'blob' } as never)),
    gs1LicenceBlob: (disputeId: string, mediaId: string, variant?: 'full' | 'thumb') =>
      sbg.request((c) => c.GET('/v1/sbg/gs1-disputes/{disputeId}/licences/{mediaId}', { params: { path: { disputeId, mediaId }, query: variant ? { variant } : {} }, parseAs: 'blob' } as never)),
    fieldEvidenceBlob: (observationId: string, mediaId: string, variant?: 'full' | 'thumb') =>
      sbg.request((c) => c.GET('/v1/sbg/field-observations/{observationId}/evidence/{mediaId}', { params: { path: { observationId, mediaId }, query: variant ? { variant } : {} }, parseAs: 'blob' } as never)),
    /** 2026-12-15 — the photographs of goods held for tampering, by the unit's name (a parcel's number, a bag's or a load's code): support, in its country. */
    tamperPhotoBlob: (ref: string, mediaId: string, variant?: 'full' | 'thumb') =>
      sbg.request((c) => c.GET('/v1/sbg/ops/tamper/{ref}/photos/{mediaId}', { params: { path: { ref, mediaId }, query: variant ? { variant } : {} }, parseAs: 'blob' } as never)),
    /** 2026-12-16 — the photos a buyer added to a return they asked for, by the return: support, in its parcel's country. */
    buyerReturnPhotoBlob: (returnId: string, mediaId: string, variant?: 'full' | 'thumb') =>
      sbg.request((c) => c.GET('/v1/sbg/buyer-returns/{returnId}/photos/{mediaId}', { params: { path: { returnId, mediaId }, query: variant ? { variant } : {} }, parseAs: 'blob' } as never)),

    verifyCompanyDocument: (entityId: string, documentId: string, by?: string) =>
      sbg.request((c) =>
        c.POST('/v1/sbg/entities/{entityId}/documents/{documentId}/verify', { params: { path: { entityId, documentId } }, body: { ...(by ? { by } : {}) } }),
      ),

    rejectCompanyDocument: (entityId: string, documentId: string, reason: string, by?: string) =>
      sbg.request((c) =>
        c.POST('/v1/sbg/entities/{entityId}/documents/{documentId}/reject', { params: { path: { entityId, documentId } }, body: { reason, ...(by ? { by } : {}) } }),
      ),

    /** CA5 — licences and policies lapsing soon (or already), across every company. */
    expiringCompanyPapers: (withinDays = 60) => sbg.request((c) => c.GET('/v1/sbg/companies/expiring', { params: { query: { withinDays: String(withinDays) } } })),

    /* ---- CL2a: a container, its papers, and the agent appointed to clear it ----
     *
     * `entityId` says which company is acting, and it is only ever sent by NETWORK STAFF — a company
     * administrator's token already carries their company, and the server refuses a token that names a
     * different one. So every call here takes it optionally and the company screens simply omit it.
     */

    /** The importer records a container that is on its way. It exists before it arrives — that is the point. */
    registerImport: (body: {
      importerEntityId?: string;
      /** How it comes: sea, air, road or rail (2026-10-29). */
      mode?: 'sea' | 'air' | 'road' | 'rail';
      goodsDescription: string;
      originCountry: string;
      destCountry: string;
      /** Where it CLEARS. A screen sends `clearanceSiteId` and this follows from it. */
      destPort: string;
      clearanceSiteId?: string;
      /** Where the vessel put it down, when that is somewhere else. */
      dischargePort?: string;
      dischargeSiteId?: string;
      containerNo?: string;
      carrierRef?: string;
      etaAt?: string;
      by?: string;
    }) =>
      sbg.request((c) => c.POST('/v1/sbg/imports', { body: body as never })),

    /** The consignments this company is a party to. Staff naming no company see the network's. */
    imports: (entityId?: string) => sbg.request((c) => c.GET('/v1/sbg/imports', { params: { query: entityId ? { entityId } : {} } as never })),

    importDetail: (importId: string, entityId?: string) =>
      sbg.request((c) => c.GET('/v1/sbg/imports/{importId}', { params: { path: { importId }, query: entityId ? { entityId } : {} } as never })),

    /**
     * What agents have actually been asked for at a port — the foreknowledge that separated the user's two
     * imports. Counts and dates, never a requirement: we say who asked and when, and nothing about duty.
     */
    knownImportPapers: (country: string, port?: string) =>
      sbg.request((c) => c.GET('/v1/sbg/imports/known-papers', { params: { query: { country, ...(port ? { port } : {}) } } as never })),

    /** Appoint a clearing agent — the act that grants them the papers. The importer's decision alone. */
    appointClearingAgent: (importId: string, body: { agentEntityId: string; entityId?: string; by?: string; authorise?: Record<string, unknown> }) =>
      sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/appoint', { params: { path: { importId } }, body: body as never })),

    /** End it. Immediate, and visible to both sides — the grant is marked revoked, never deleted. */
    revokeClearingAgent: (importId: string, body: { reason?: string; entityId?: string; by?: string } = {}) =>
      sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/revoke', { params: { path: { importId } }, body: body as never })),

    /** The agent publishes what they will need. We never assert this list. */
    publishRequiredPapers: (importId: string, body: { items: Array<{ key?: string; label: string; copies?: number; note?: string }>; entityId?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/required', { params: { path: { importId } }, body: body as never })),

    /** The importer attaches one of their OWN papers. There is deliberately no upload on this route. */
    supplyRequiredPaper: (importId: string, body: { key: string; documentId: string; entityId?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/supply', { params: { path: { importId } }, body: body as never })),

    /** The railway's note, where the box came inland by rail — the importer's or its agent's to keep; staff are refused. */
    holdImportRail: (importId: string, body: Record<string, unknown>) => sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/rail', { params: { path: { importId } }, body: body as never })),
    /** A draft rail note checked against the law of its lane. Nothing is written. */
    railCheck: (body: Record<string, unknown>) => sbg.request((c) => c.POST('/v1/sbg/rail/check', { body: body as never })),
    railways: () => sbg.request((c) => c.GET('/v1/sbg/rail/railways')),
    /** The forwarder's FIATA bill on an import (2026-10-29): held by the importer or its agent; staff are refused. */
    holdImportFbl: (importId: string, body: Record<string, unknown>) => sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/fbl', { params: { path: { importId } }, body: body as never })),
    importFblVerified: (importId: string, body: { registered: boolean; fiataId?: string; issuerShown?: string; proofDocumentId: string }) => sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/fbl/verified', { params: { path: { importId } }, body: body as never })),
    /** Inland by rail (2026-10-29): the rail terminal, the railway's arrival notice, and the importer's word to go anyway. */
    importByRail: (importId: string, body: { terminalSiteId: string; expectedAt?: string; freeDays?: number }) => sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/by-rail', { params: { path: { importId } }, body: body as never })),
    importRailArrived: (importId: string, body: { at: string; reference?: string }) => sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/by-rail/arrived', { params: { path: { importId } }, body: body as never })),
    importRailLeftPort: (importId: string, body: { at: string }) => sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/by-rail/left-port', { params: { path: { importId } }, body: body as never })),
    importRailCollectAnyway: (importId: string, body: { reason: string }) => sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/by-rail/collect-anyway', { params: { path: { importId } }, body: body as never })),
    /** By air (2026-10-29): the waybill and the agencies, each step of the release, the importer's word to go anyway. */
    importAirAgencies: (country: string) => sbg.request((c) => c.GET('/v1/sbg/imports/air/agencies', { params: { query: { country } } })),
    importAir: (importId: string, body: Record<string, unknown>) => sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/air', { params: { path: { importId } }, body: body as never })),
    importAirRelease: (importId: string, body: { step: string; reference?: string; at?: string }) => sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/air/release', { params: { path: { importId } }, body: body as never })),
    importAirCollectAnyway: (importId: string, body: { reason: string; waitingIsMine: boolean }) => sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/air/collect-anyway', { params: { path: { importId } }, body: body as never })),
    /** 2026-11-01 — the truck's slot at the shed, as the shed gave it; told to the driver. */
    importAirSlot: (importId: string, body: { from: string; to: string; reference?: string; clear?: boolean }) => sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/air/slot', { params: { path: { importId } }, body: body as never })),

    /**
     * BL1 — the appointed agent records that customs released the container.
     *
     * Theirs because they are the party at the counter. It is what lets a split chain mint its delivery
     * leg: before it, the box is still the state's business and a truck sent for it is a truck waiting.
     */
    recordImportRelease: (importId: string, body: { entityId?: string; by?: string } = {}) =>
      sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/released', { params: { path: { importId } }, body: body as never })),

    /** 2026-12-11 — part 4: the appointed agent records a step of the clearance (declared with its entry number, …). */
    recordImportStep: (importId: string, body: { key: string; at?: string; reference?: string; note?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/steps', { params: { path: { importId } }, body: body as never })),

    /** 2026-12-11 — part 4: a step taken back, with why; it stays on the file, marked. */
    withdrawImportStep: (importId: string, key: string, body: { reason: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/steps/{key}/withdraw', { params: { path: { importId, key } }, body: body as never })),

    /** CL5 — what people were asked for at a counter, every country, newest first by when it happened. */
    fieldObservations: (country?: string) =>
      sbg.request((c) => c.GET('/v1/sbg/field-observations', { params: { query: country ? { country } : {} } as never })),

    /**
     * CL5 — take a photograph back off an observation, keeping the words. Staff only, always with a reason,
     * which is kept on the observation: the day a country's answer changes, or somebody photographs a
     * number they meant to cover.
     */
    removeObservationEvidence: (observationId: string, body: { reason: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/field-observations/{observationId}/remove-evidence', { params: { path: { observationId } }, body: body as never })),

    /** BL1 — a carrier's permission to move uncleared goods, and the register of them. */
    transitAuthorities: (carrierDid: string) => sbg.request((c) => c.GET('/v1/sbg/carriers/{carrierDid}/transit-authorities', { params: { path: { carrierDid } } })),

    declareTransitAuthority: (carrierDid: string, body: { country: string; reference: string; expiresAt: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/carriers/{carrierDid}/transit-authorities', { params: { path: { carrierDid } }, body: { carrierDid, ...body } as never })),

    withdrawTransitAuthority: (carrierDid: string, authorityId: string, body: { reason: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/carriers/{carrierDid}/transit-authorities/{authorityId}/withdraw', { params: { path: { carrierDid, authorityId } }, body: body as never })),

    /** The agent ticks one off. An expired paper is refused here, not at the counter. */
    acceptRequiredPaper: (importId: string, key: string, body: { entityId?: string; by?: string } = {}) =>
      sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/required/{key}/accept', { params: { path: { importId, key } }, body: body as never })),

    /** Send one back, always with a reason. */
    rejectRequiredPaper: (importId: string, key: string, body: { reason: string; entityId?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/required/{key}/reject', { params: { path: { importId, key } }, body: body as never })),

    /**
     * THE CONSIGNMENT NOTE for a leg — the one document the load carries, as JSON.
     *
     * Fetched by the importer as well as the carrier because the importer is the SENDER on it (box 1),
     * and somebody who is named on a legal document is entitled to read it before it travels.
     */
    freightNote: (freightId: string) => sbg.request((c) => c.GET('/v1/sbg/dispatch/freight/{id}/consignment-note', { params: { path: { id: freightId } } })),

    /**
     * THE AGENT DIRECTORY — public, alphabetical, and what this console should have been reading all
     * along instead of asking an importer to type a company id.
     *
     * Every row carries the pair the finder exists to put side by side: what the agent CLAIMS to clear,
     * and what we have actually seen them clear. Never a score, never an ordering — this network is the
     * party an importer appoints through.
     */
    /**
     * THE DIRECTORY INSIDE THE APPS (2026-10-30): the firms that do `kind` — `clearing_agent`, `haulier`, or several
     * with commas — every country, alphabetical, each with the id an appointment or an ask names. A business is never
     * offered itself, and sees which hauliers it asked for a contract.
     */
    chooseFromDirectory: (kind: string) => sbg.request((c) => c.GET('/v1/sbg/directory/choose', { params: { query: { kind } } })),

    findAgents: (q: { specialism?: string; place?: string; country?: string } = {}) =>
      sbg.request((c) =>
        c.GET('/v1/sbg/agents/find', {
          params: { query: { ...(q.specialism ? { specialism: q.specialism } : {}), ...(q.place ? { place: q.place } : {}), ...(q.country ? { country: q.country } : {}) } },
        } as never),
      ),

    /* ---- the places a company keeps: the ports it collects from, the addresses it delivers to ---- */

    /** This company-s own saved places. Nobody else-s list is reachable through this. */
    sites: (entityId: string, kind?: string) =>
      sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/sites', { params: { path: { entityId }, query: kind ? { kind } : {} } } as never)),

    /** When goods are loaded at one of the company's own places, and how many trucks at once. Null clears either. */
    setSiteLoading: (entityId: string, siteId: string, body: { hours?: Record<string, { open: string; close: string } | null> | null; bays?: number | null }) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/sites/{siteId}/loading', { params: { path: { entityId, siteId } }, body: body as never } as never)),

    /** 2026-11-09 — a place's GLN, from GS1; null clears it. The company's own: staff are refused. */
    setSiteGln: (entityId: string, siteId: string, gln: string | null) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/sites/{siteId}/gln', { params: { path: { entityId, siteId } }, body: { gln } as never } as never)),

    /** Save one. A dropped pin or an address to resolve — never both, because the toggle is the answer. */
    declareSite: (entityId: string, body: Record<string, unknown>) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/sites', { params: { path: { entityId } }, body: body as never })),

    /** Read a shared paper. The grant decides; a paper you may not read answers NOT FOUND, never FORBIDDEN. */
    importDocumentFile: (importId: string, documentId: string, entityId?: string) =>
      sbg.request((c) =>
        c.GET('/v1/sbg/imports/{importId}/documents/{documentId}/file', { params: { path: { importId, documentId }, query: entityId ? { entityId } : {} }, parseAs: 'blob' } as never),
      ),

    /* ---- CL2b: the agent's fee, and the road leg minted from the port ---- */

    /**
     * The agent names their price — a QUOTATION (2026-10-04: we do not manage the agent's fee). Nothing moves through
     * our books; the proforma is attached with `attachProforma`, and a party confirms it paid with `setClearanceFeeStatus`.
     */
    quoteClearanceFee: (importId: string, body: { amount?: number; lines?: Array<{ lineId?: string; kind: string; label?: string; amount: number }>; currency?: string; reference?: string; note?: string; entityId?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/fee' as never, { params: { path: { importId } }, body: body as never } as never) as never),

    /** The importer agrees the figure. */
    acceptClearanceFee: (importId: string, body: { entityId?: string; by?: string } = {}) =>
      sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/fee/accept' as never, { params: { path: { importId } }, body: body as never } as never) as never),

    /** The importer or the agent says the fee is paid, or back to open — by name, with their own reference. */
    setClearanceFeeStatus: (importId: string, body: { status: 'open' | 'paid'; reference?: string; entityId?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/fee/status' as never, { params: { path: { importId } }, body: body as never } as never) as never),

    /** QUOTATIONS FOR ANYONE: attach the proforma, read it back, agree, confirm paid or open. The two parties alone. */
    attachProforma: (quoteId: string, body: { dataUrl: string; fileName?: string }) =>
      sbg.request((c) => c.POST(`/v1/sbg/quotes/${encodeURIComponent(quoteId)}/proforma` as never, { body } as never) as never),
    proformaFile: (quoteId: string) => sbg.request((c) => c.GET(`/v1/sbg/quotes/${encodeURIComponent(quoteId)}/proforma` as never, { parseAs: 'blob' } as never) as never),
    /** 2026-12-11 — the official receipt for one line of an itemised quotation (part 5): its number, its file, or both. */
    attachReceipt: (quoteId: string, lineId: string, body: { reference?: string; dataUrl?: string; fileName?: string; amount?: number }) =>
      sbg.request((c) => c.POST(`/v1/sbg/quotes/${encodeURIComponent(quoteId)}/lines/${encodeURIComponent(lineId)}/receipt` as never, { body } as never) as never),
    receiptFile: (quoteId: string, lineId: string) =>
      sbg.request((c) => c.GET(`/v1/sbg/quotes/${encodeURIComponent(quoteId)}/lines/${encodeURIComponent(lineId)}/receipt` as never, { parseAs: 'blob' } as never) as never),
    setQuoteStatus: (quoteId: string, body: { status: 'open' | 'paid'; reference?: string }) =>
      sbg.request((c) => c.POST(`/v1/sbg/quotes/${encodeURIComponent(quoteId)}/status` as never, { body } as never) as never),

    /** Mint the road leg from the port of destination, on the freight machinery that already exists. */
    mintImportRoadLeg: (
      importId: string,
      body: {
        /** A saved place, which carries its own name and point. What a screen sends. */
        pickupSiteId?: string;
        destSiteId?: string;
        /** The raw form, for staff acting through the API on a company with nothing saved yet. */
        pickupLocation?: { lat: number; lng: number };
        pickupLabel?: string;
        destLabel?: string;
        destLocation?: { lat: number; lng: number };
        weightKg: number;
        entityId?: string;
        by?: string;
      },
    ) =>
      sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/road-leg', { params: { path: { importId } }, body: body as never })),

    /**
     * CL7 — SAY WHAT KIND OF BOX IT IS, AND WHAT IS IN IT.
     *
     * The box is SELECTED from the container catalogue, so its height, roof, bodies and lifting gear are
     * derived rather than typed. The goods are DECLARED, because no code distinguishes a tank of edible
     * oil from a tank of gas oil and deciding it from a description would be us classifying goods.
     */
    declareImportCargo: (
      importId: string,
      body: {
        /** Usually typed later than the booking: the number arrives with the bill of lading. */
        containerNo?: string;
        /** The CSC safety-approval plate date. Carried, and nothing stated about it. */
        cscPlateDate?: string;
        containerType?: string;
        natureCode?: string;
        cargoHeightM?: number;
        tank?: { lastCargoes: string[]; cleanedAt?: string; certificateDocumentId?: string };
        dangerous?: { unNumber: string; imdgClass: string; properShippingName?: string };
        entityId?: string;
        by?: string;
      },
    ) => sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/cargo', { params: { path: { importId } }, body: body as never })),

    /** The boxes this network books, with their real measurements. A catalogue, sent rather than mirrored. */
    containerTypes: () => sbg.request((c) => c.GET('/v1/sbg/container-types', {})),


    /* ---- Y0 + Y1: the box is somebody else's, and a clock runs on it ---- */

    /**
     * WHEN THE BOX LANDED — the demurrage clock's start, and the one date a person has to state.
     *
     * Detention is derived from the road leg's pickup, so nobody types that one. An arrival is somebody
     * else's event and nothing here watches a vessel berth, so it is recorded with a name against it
     * rather than guessed from an ETA.
     */
    recordBoxArrival: (importId: string, body: { at: string; entityId?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/box/arrived', { params: { path: { importId } }, body: body as never })),

    /**
     * HOW MANY FREE DAYS THE IMPORTER SAYS THEY WERE GIVEN — their claim, from their contract.
     *
     * Two kinds because there are two clocks: demurrage inside the terminal, detention outside it. No
     * rate and no amount anywhere: what being late costs is between the importer and the line.
     */
    claimBoxFreeDays: (importId: string, body: { kind: 'demurrage' | 'detention'; days: number; entityId?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/box/free-days', { params: { path: { importId } }, body: body as never })),

    /**
     * HOW THE SPELL ENDED: returned, or BOUGHT.
     *
     * Containers are traded goods, sold and often never returned, so "returned" is one ending of three and
     * a box that was bought is never overdue. Either party may record it, and usually the agent will.
     */
    endBox: (importId: string, body: { kind: 'returned' | 'bought'; at?: string; where?: string; note?: string; entityId?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/box/ending', { params: { path: { importId } }, body: body as never })),

    /**
     * Y2 — POST THE LEG HOME, laden or empty, to the same board as any other load.
     *
     * A laden leg inland implies a leg back, and nothing modelled it — so no driver was ever offered it.
     * It is usually NOT empty: a box is a dry lockable body and freight goes portward inside it. The
     * weight is what the truck will carry, which for an empty box is its own tare, painted on the door.
     */
    mintReturnLeg: (
      importId: string,
      body: { depotLabel: string; depotLocation?: { lat: number; lng: number }; fromLabel?: string; fromLocation?: { lat: number; lng: number }; weightKg: number; cargo?: string; entityId?: string; by?: string },
    ) => sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/box/return-leg', { params: { path: { importId } }, body: body as never })),


    /**
     * Y3 — SAY WHAT THE BOX LOOKED LIKE AT A GATE, beside whatever is already recorded there.
     *
     * The driver's half is derived from their own photographs at pickup and delivery. This is the other
     * half: the importer who says the hole was there before, the agent who says it was not. Added beside,
     * never over, with nothing adjudicating the two.
     */
    recordInterchange: (importId: string, body: { side: 'out' | 'in'; stance: 'sound' | 'damaged'; note?: string; photoIds?: string[]; entityId?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/box/interchange', { params: { path: { importId } }, body: body as never })),

    /**
     * One gate photograph of THIS box, as bytes.
     *
     * Not the media route: the driver owns those bytes and that route serves them to their owner and an
     * operator, which is useless when the point is for the other party to look. This one is gated by the
     * record that cites it — this box, this spell, these two parties.
     */
    boxPhoto: (importId: string, mediaId: string, variant?: 'full' | 'thumb', entityId?: string) =>
      sbg.request((c) =>
        c.GET('/v1/sbg/imports/{importId}/box/photos/{mediaId}', {
          params: { path: { importId, mediaId }, query: { ...(variant ? { variant } : {}), ...(entityId ? { entityId } : {}) } },
          parseAs: 'blob',
        } as never),
      ),

    /** Upload one prepared image (+ optional thumbnail). Returns { mediaId }. */
    uploadMedia: (kind: string, dataUrl: string, thumbDataUrl?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/media', { body: { kind, dataUrl, ...(thumbDataUrl ? { thumbDataUrl } : {}) } as never })),


    /**
     * A COMPANY'S OWN ENTRY — how to reach them, written by them.
     *
     * One card per company, read by the yard finder, the agent directory and the public page. A merge:
     * what is absent stays, an empty string clears. Shapes are checked and choices never are.
     */
    setContactCard: (
      entityId: string,
      body: { contactName?: string; phone?: string; phoneAlt?: string; email?: string; website?: string; address?: string; hours?: string; visitDays?: string[]; visitFrom?: string; visitTo?: string; closedDates?: Array<{ date: string; note?: string }>; visitorsPerHour?: number; by?: string },
    ) => sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/contact', { params: { path: { entityId } }, body: body as never })),

    contactCard: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/contact', { params: { path: { entityId } } })),

    /* ---- Y4: a yard that says it holds empties, and what is on its way to it ---- */

    /**
     * A yard opts in. A CLAIM, like an agent's advertisement — attributed, dated, never checked.
     *
     * No slot, row or tier anywhere in this shape: yard planning needs the yard's geometry and the rules
     * that bind a slot to a box, which is a model of a site we have never seen. What we bring instead is
     * what is arriving.
     */
    declareDepot: (body: { placeLabel: string; country: string; location?: { lat: number; lng: number }; note?: string; entityId?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/depots', { body: body as never })),

    closeDepot: (entityId: string, by?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/depots/{entityId}/close', { params: { path: { entityId } }, body: { ...(by ? { by } : {}) } as never })),

    /** Which yards exist, alphabetical and never ranked. Counts travel; the numbers do not. */
    findDepots: (country?: string, q?: string, type?: string, line?: string, service?: string) =>
      sbg.request((c) =>
        c.GET('/v1/sbg/depots', { params: { query: { ...(country ? { country } : {}), ...(q ? { q } : {}), ...(type ? { type } : {}), ...(line ? { line } : {}), ...(service ? { service } : {}) } } } as never),
      ),

    /** 2026-12-02 — what the yard offers: the whole profile each time. */
    depotProfile: (entityId: string, body: { lines: string[]; services: string[]; lifting: string[]; trade: string[]; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/depots/{entityId}/profile', { params: { path: { entityId } }, body: body as never })),

    /** One yard's own register: what it says, what we derived, and what is on its way. */
    depotRegister: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/depots/{entityId}/register', { params: { path: { entityId } } })),

    /** The yard says a box is standing there — with the position in THEIR words, if they keep one. */
    depotBoxHere: (entityId: string, body: { containerNo: string; position?: string; note?: string; typeCode?: string; line?: string; condition?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/depots/{entityId}/boxes', { params: { path: { entityId } }, body: body as never })),

    /** 2026-12-02 — a box through the yard's gate, in or out: its state there, the truck, the driver, who it came from or went to. */
    depotGate: (entityId: string, dir: 'in' | 'out', body: Record<string, unknown>) =>
      sbg.request((c) => c.POST(dir === 'in' ? '/v1/sbg/depots/{entityId}/gate/in' : '/v1/sbg/depots/{entityId}/gate/out', { params: { path: { entityId } }, body: body as never })),

    /** One month of the yard's gate book, newest first; this month where none is named. */
    depotGateBook: (entityId: string, month?: string) =>
      sbg.request((c) => c.GET('/v1/sbg/depots/{entityId}/gate', { params: { path: { entityId }, query: { ...(month ? { month } : {}) } } } as never)),

    /** One photograph the gate book cites. */
    depotGatePhoto: (entityId: string, mediaId: string, variant?: 'full' | 'thumb') =>
      sbg.request((c) => c.GET('/v1/sbg/depots/{entityId}/gate/photos/{mediaId}', { params: { path: { entityId, mediaId }, query: { ...(variant ? { variant } : {}) } }, parseAs: 'blob' } as never)),

    /** 2026-12-02 — what somebody who drove to a yard found: shown beside the yard's own words, under their company's name. */
    depotVisit: (entityId: string, body: { found: 'nothing' | 'closed' | 'empties'; note?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/depots/{entityId}/visits', { params: { path: { entityId } }, body: body as never })),

    /** …and the yard's last word: it holds empties, said again. */
    /** 2026-12-02 — a visit announced to a yard: who is coming, what for, with which truck and when. */
    announceArrival: (entityId: string, body: Record<string, unknown>) =>
      sbg.request((c) => c.POST('/v1/sbg/depots/{entityId}/arrivals', { params: { path: { entityId } }, body: body as never })),
    /** The visits announced to this yard: the yard's own list. */
    yardArrivals: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/depots/{entityId}/arrivals', { params: { path: { entityId } } })),
    answerArrival: (entityId: string, arrivalId: string, body: { accept: boolean; reason?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/depots/{entityId}/arrivals/{arrivalId}/answer', { params: { path: { entityId, arrivalId } }, body: body as never })),
    arrivalDone: (entityId: string, arrivalId: string) =>
      sbg.request((c) => c.POST('/v1/sbg/depots/{entityId}/arrivals/{arrivalId}/done', { params: { path: { entityId, arrivalId } } })),
    /** What the caller's own company announced, at any yard. */
    myArrivals: () => sbg.request((c) => c.GET('/v1/sbg/depot-arrivals/mine', {} as never)),
    cancelArrival: (arrivalId: string) => sbg.request((c) => c.POST('/v1/sbg/depot-arrivals/{arrivalId}/cancel', { params: { path: { arrivalId } }, body: {} as never })),

    depotConfirm: (entityId: string, by?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/depots/{entityId}/confirm', { params: { path: { entityId } }, body: { ...(by ? { by } : {}) } as never })),

    /** It left. Removed from what the yard SAYS — never from what we derived, which is a movement record. */
    depotBoxGone: (entityId: string, containerNo: string) =>
      sbg.request((c) => c.DELETE('/v1/sbg/depots/{entityId}/boxes/{containerNo}', { params: { path: { entityId, containerNo } } })),

    /** Every box out, with its clock. Operator-only: it spans companies by construction. */
    boxesOut: () => sbg.request((c) => c.GET('/v1/sbg/boxes', {})),

    /* ---- CL4 item 1: what the state did to a container, and the agent's own record ---- */

    /**
     * Record that the state did something: selected it, examined it, queried the papers, or a queue.
     *
     * NO PHOTOGRAPH, and the omission is deliberate: a hold notice is a photograph of an official
     * document, and whether we may hold those is the open legal question blocking CL5.
     */
    recordCustomsHold: (importId: string, body: { kind: string; at?: string; note?: string; entityId?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/customs-holds', { params: { path: { importId } }, body: body as never })),

    /** The other party's account of the same hold. Added beside, never instead — nothing is erased. */
    answerCustomsHold: (importId: string, holdId: string, body: { stance: 'happened' | 'disputed'; note?: string; entityId?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/customs-holds/{holdId}/answer', { params: { path: { importId, holdId } }, body: body as never })),

    releaseCustomsHold: (importId: string, holdId: string, body: { at?: string; entityId?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/imports/{importId}/customs-holds/{holdId}/release', { params: { path: { importId, holdId } }, body: body as never })),

    /**
     * ONE CLEARING AGENT'S RECORD — the same object the public page carries.
     *
     * An agent reads their own copy here and a shipper reads it at `/@handle`; if the two could differ,
     * the public one would stop being worth anything. A record handed down is a verdict; one both parties
     * hold is an account.
     */
    clearanceRecord: (entityId: string) =>
      sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/clearance-record', { params: { path: { entityId } } as never })),

    /**
     * CL6 — WHAT AN AGENT SAYS THEY CLEAR. Theirs to write, and the one asserted thing in this design.
     *
     * Identity and record stay derived, which is what stops squatting and stops a record that can only
     * flatter. What somebody OFFERS cannot be derived at all: nobody but the agent knows they clear
     * livestock at Mombasa, and waiting to observe it would leave them undiscoverable until after they
     * had already been hired for it.
     */
    setClearanceOffer: (entityId: string, body: { specialisms: string[]; places?: string[]; words?: string; by?: string; conduct?: { versions: Record<string, number> } }) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/clearance-offer', { params: { path: { entityId } }, body: body as never })),
    /* ---- CL3: scarcity, derived. The same public series both the console and a fleet office read. ---- */

    /**
     * The market series: what was asked for against what moved, day by day, plus how long loads are waiting,
     * what negotiated prices cleared at, and which lanes went quiet.
     *
     * Every figure is derived from timestamps the loads already carry, so it keeps working in a market where
     * nobody reports anything — which is the only kind of market this has to work in.
     */
    /**
     * WHO CARRIED ON ONE LANE. Signed-in only, unlike the series it sits beside.
     *
     * The series is public because it identifies nobody; this names fleets, so it cannot ride on that
     * justification. It names FLEETS AND NEVER DRIVERS, and a load taken by an owner-driver is counted
     * with nobody named.
     */
    laneCarriers: (query: { from: string; to: string; since?: string; until?: string }) =>
      sbg.request((c) =>
        c.GET('/v1/sbg/market/lane-carriers', {
          params: { query: { from: query.from, to: query.to, ...(query.since ? { since: query.since } : {}), ...(query.until ? { until: query.until } : {}) } },
        } as never),
      ),

    marketSeries: (query: { lat?: number; lng?: number; radiusKm?: number; since?: string; until?: string } = {}) =>
      sbg.request((c) =>
        c.GET('/v1/sbg/market/series', {
          params: {
            query: {
              ...(query.lat != null && query.lng != null ? { lat: query.lat, lng: query.lng } : {}),
              ...(query.radiusKm != null ? { radiusKm: query.radiusKm } : {}),
              ...(query.since ? { since: query.since } : {}),
              ...(query.until ? { until: query.until } : {}),
            },
          },
        } as never),
      ),

    /** The fleets on the network — with their sign-in codes, which only network staff and the fleet itself see. */
    fleets: () => sbg.request((c) => c.GET('/v1/sbg/fleet/managers', {})),

    /** Issue a fleet a new code — for the fleet that has lost or leaked its own. */
    /** 2026-12-09 — staff replace a fleet's code with why (w2-fleet 2): answered when, never the code — the fleet reads it in its own app. */
    rotateFleetCode: (did: string, body: { reason: string; by?: string }) => sbg.request((c) => c.POST('/v1/sbg/fleet/managers/{did}/code/rotate', { params: { path: { did } }, body })),

    /** CA9 — what lowering or closing a country would leave behind, read before anybody presses it. */
    presenceImpact: (jurisdiction: string, level: string) =>
      sbg.request((c) => c.GET('/v1/sbg/presence/{jurisdiction}/impact', { params: { path: { jurisdiction }, query: { level } } as never })),

    /** CA6 — the rules of crossing a border, one direction at a time. */
    borderRules: () => sbg.request((c) => c.GET('/v1/sbg/border-rules', {})),
    /** Round 14 — every post's measured wait over the last ninety days, from the loads its drivers said cleared it. */
    borderWaits: () => sbg.request((c) => c.GET('/v1/sbg/border-waits', {})),

    setBorderRule: (body: Record<string, unknown>) => sbg.request((c) => c.POST('/v1/sbg/border-rules', { body: body as never })),

    /** CA1 — every country that exists, and whether the rate book can price in its money. */
    countryCatalogue: () => sbg.request((c) => c.GET('/v1/sbg/country-catalogue', {})),

    /** CA2 — changes waiting for a second person, and the ones already decided. */
    presenceProposals: () => sbg.request((c) => c.GET('/v1/sbg/presence/proposals', {})),

    /** Who is waiting for a country we do not reach, grouped by country — the evidence a switch-on needs. */
    interest: () => sbg.request((c) => c.GET('/v1/sbg/interest', {})),

    approvePresence: (proposalId: string, by?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/presence/proposals/{proposalId}/approve', { params: { path: { proposalId } }, body: { ...(by ? { by } : {}) } })),

    declinePresence: (proposalId: string, reason: string, by?: string) =>
      sbg.request((c) =>
        c.POST('/v1/sbg/presence/proposals/{proposalId}/decline', { params: { path: { proposalId } }, body: { reason, ...(by ? { by } : {}) } }),
      ),

    /**
     * THE CORRIDORS — the routes the network runs, and only the network may draw them.
     *
     * A corridor is the promise that a bus runs between two zones, and a shop may only take in a
     * cross-zone parcel that one serves. A fleet manager chooses among them and cannot add one, so if
     * nobody here draws them, the fleet app's corridor picker is an empty list forever.
     */
    corridors: () => sbg.request((c) => c.GET('/v1/sbg/corridors', {})),

    addCorridor: (body: { name: string; originZone: string; destZone: string; originPin?: GeoPoint; destPin?: GeoPoint; vehicleType?: 'bus' | 'truck'; schedule?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/corridors', { body: body as never })),

    /** 2026-12-30 — our shops and hubs with their zones, the zone of a tap on the map, and an end put right where it reaches nobody. */
    lineZones: () => sbg.request((c) => c.GET('/v1/sbg/line-zones', {})),
    lineZoneAt: (point: GeoPoint) => sbg.request((c) => c.GET('/v1/sbg/line-zones/at', { params: { query: { lat: String(point.lat), lng: String(point.lng) } } })),
    changeCorridorEnds: (corridorId: string, body: LineEndsBody) =>
      sbg.request((c) => c.POST('/v1/sbg/corridors/{id}/zones', { params: { path: { id: corridorId } }, body: body as never })),

    /** Close a corridor, or reopen it. Closing stops every cross-zone take-in it was serving. */
    setCorridorStatus: (corridorId: string, status: 'active' | 'blocked') =>
      sbg.request((c) => c.POST('/v1/sbg/corridors/{id}/status', { params: { path: { id: corridorId } }, body: { status } as never })),

    /** 2026-12-13 — the bus drivers on the routes' lists, with their cards (staff print them), and one added to a route. */
    busDrivers: () => sbg.request((c) => c.GET('/v1/sbg/drivers', {})),
    addBusDriver: (body: { name: string; corridorId: string }) => sbg.request((c) => c.POST('/v1/sbg/drivers', { body: body as never })),
    /** 2026-12-13 — a bus driver's card given again (lost, or its code seen): the old one stops at once. */
    busDriverNewCard: (badgeId: string, reason: string) =>
      sbg.request((c) => c.POST('/v1/sbg/drivers/{badgeId}/new-card', { params: { path: { badgeId } }, body: { reason } as never })),

    /** F2 — publish a fleet's proposed line. Nothing routes on it until this is pressed. */
    publishCorridor: (corridorId: string) => sbg.request((c) => c.POST('/v1/sbg/corridors/{id}/publish', { params: { path: { id: corridorId } } })),

    /** Every driver↔vehicle coupling running right now — which is to say, every shift. */
    couplings: () => sbg.request((c) => c.GET('/v1/sbg/fleet/assignments', { params: { query: { status: 'active' } } })),

    /** CV1 — messages a party reported in a conversation, newest first, each with a copy of what was said. */
    conversationReports: () => sbg.request((c) => c.GET('/v1/sbg/conversations/reports', {})),

    /** CV3 — reports of chosen messages a party shared about a dispute: fixed copies with a fingerprint. */
    disputeReports: () => sbg.request((c) => c.GET('/v1/sbg/conversations/dispute-reports', {})),

    /** CV4 — play a voice message a party put in a shared report. That one, and no other. */
    disputeVoice: (reportId: string, voiceId: string) =>
      sbg.request((c) => c.GET('/v1/sbg/conversations/dispute-reports/{reportId}/voice/{voiceId}', { params: { path: { reportId, voiceId } }, parseAs: 'blob' })),

    /** Shops waiting to be let onto the network. */
    kycQueue: () => sbg.request((c) => c.GET('/v1/sbg/agents/kyc-queue', {})),

    /**
     * B1 — customers' businesses: every one, those waiting on a check first. Checked by TWO members of staff from the
     * registration certificate and the representative's ID; the second approval verifies, never the first one twice.
     */
    businesses: () => sbg.request((c) => c.GET('/v1/sbg/businesses', {})),
    /**
     * ACCOUNT MOVES — somebody with no number, no PIN and no inbox they can read asked for their account to be moved,
     * and it takes two members of staff: one checks who is asking, a second approves. The list never carries whose
     * account it is; `accountMove` reads one request with what there is to check the asker against.
     *
     * 2027-01-02 — the check goes step by step, and the server keeps what was found: the old number called, their card, what only they know.
     * `reachForMove` opens one of the two numbers to call it, and `moveFile` what we hold of the account, to hold their card and their answers against:
     * both are noted in the name of whoever opens them.
     */
    accountMoves: () => sbg.request((c) => c.GET('/v1/sbg/account-moves', {})),
    accountMove: (moveId: string) => sbg.request((c) => c.GET('/v1/sbg/account-moves/{moveId}', { params: { path: { moveId } } })),
    reachForMove: (moveId: string, which: 'old' | 'new', by?: string) => sbg.request((c) => c.GET('/v1/sbg/account-moves/{moveId}/reach', { params: { path: { moveId }, query: { which, ...(by ? { by } : {}) } } })),
    moveFile: (moveId: string, by?: string) => sbg.request((c) => c.GET('/v1/sbg/account-moves/{moveId}/file', { params: { path: { moveId }, query: { ...(by ? { by } : {}) } } })),
    moveCalled: (moveId: string, body: components['schemas']['MoveCalledDto']) => sbg.request((c) => c.POST('/v1/sbg/account-moves/{moveId}/called', { params: { path: { moveId } }, body })),
    moveCard: (moveId: string, body: components['schemas']['MoveCardDto']) => sbg.request((c) => c.POST('/v1/sbg/account-moves/{moveId}/card', { params: { path: { moveId } }, body })),
    moveAnswer: (moveId: string, body: components['schemas']['MoveAnswerDto']) => sbg.request((c) => c.POST('/v1/sbg/account-moves/{moveId}/answer', { params: { path: { moveId } }, body })),
    /** On to a second member of staff. `what`: why it goes on, where something is not as it should be. */
    checkAccountMove: (moveId: string, what?: string, by?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/account-moves/{moveId}/check', { params: { path: { moveId } }, body: { ...(what ? { what } : {}), ...(by ? { by } : {}) } })),
    approveAccountMove: (moveId: string, by?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/account-moves/{moveId}/approve', { params: { path: { moveId } }, body: { ...(by ? { by } : {}) } })),
    /** `reason` is read by whoever asked, with their reference. */
    refuseAccountMove: (moveId: string, reason: string, by?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/account-moves/{moveId}/refuse', { params: { path: { moveId } }, body: { reason, ...(by ? { by } : {}) } })),
    /**
     * ID DISPUTES — two people say one national ID is theirs, and two members of staff say whose: one proposes, a
     * second approves. The list never carries the photographs; `idDispute` reads one dispute with both sets.
     */
    idDisputes: () => sbg.request((c) => c.GET('/v1/sbg/id-disputes', {})),
    idDispute: (disputeId: string) => sbg.request((c) => c.GET('/v1/sbg/id-disputes/{disputeId}', { params: { path: { disputeId } } })),
    /** The number as read off a card. Only whether it is the disputed one comes back. */
    readIdCard: (disputeId: string, side: 'claimant' | 'holder', number: string, by?: string, foreignDocument?: boolean) =>
      sbg.request((c) => c.POST('/v1/sbg/id-disputes/{disputeId}/card', { params: { path: { disputeId } }, body: { side, number, ...(by ? { by } : {}), ...(foreignDocument ? { foreignDocument: true } : {}) } })),
    /** `reason` is read by the person who has to take them again. */
    retakeIdPhotos: (disputeId: string, side: 'claimant' | 'holder', reason: string, by?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/id-disputes/{disputeId}/retake', { params: { path: { disputeId } }, body: { side, reason, ...(by ? { by } : {}) } })),
    /** Whose it is, what was checked, and the reason the other one reads. After an appointment: who came. */
    checkIdDispute: (disputeId: string, input: { to: 'claimant' | 'holder'; what: string; reason: string; claimantCame?: boolean; holderCame?: boolean }, by?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/id-disputes/{disputeId}/check', { params: { path: { disputeId } }, body: { ...input, ...(by ? { by } : {}) } })),
    approveIdDispute: (disputeId: string, by?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/id-disputes/{disputeId}/approve', { params: { path: { disputeId } }, body: { ...(by ? { by } : {}) } })),
    sendBackIdDispute: (disputeId: string, why: string, by?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/id-disputes/{disputeId}/send-back', { params: { path: { disputeId } }, body: { why, ...(by ? { by } : {}) } })),
    /**
     * LOW RATINGS (2026-12-27) — a driver rated below the limit, looked at by a person: the loads stay open, or no new ones for one, two or
     * four weeks; and, when the driver objects, somebody else keeps the pause or ends it. `reviewId` is the one on the page: a decision
     * about another is refused. The driver reads `reason` word for word.
     */
    lowRatings: () => sbg.request((c) => c.GET('/v1/sbg/rating-reviews', {})),
    keepLoadsOpen: (did: string, reviewId: string, reason: string, by?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/rating-reviews/{did}/keep', { params: { path: { did } }, body: { reviewId, reason, ...(by ? { by } : {}) } })),
    pauseLoads: (did: string, reviewId: string, reason: string, days: 7 | 14 | 28, by?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/rating-reviews/{did}/pause', { params: { path: { did } }, body: { reviewId, reason, days, ...(by ? { by } : {}) } })),
    keepPause: (did: string, reviewId: string, reason: string, by?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/rating-reviews/{did}/uphold', { params: { path: { did } }, body: { reviewId, reason, ...(by ? { by } : {}) } })),
    endPause: (did: string, reviewId: string, reason: string, by?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/rating-reviews/{did}/lift', { params: { path: { did } }, body: { reviewId, reason, ...(by ? { by } : {}) } })),
    /**
     * 2027-01-01 — LETTING SOMEBODY IN (backend join-desk.types.ts): who waits for a second person or came in through one, what there is to hold
     * their photos against, whether the last signs of a number are the same, and the three ends of it. `who` is `kind~id`.
     */
    joining: () => sbg.request((c) => c.GET('/v1/sbg/joining', {})),
    whoJoins: (who: string) => sbg.request((c) => c.GET('/v1/sbg/joining/{who}', { params: { path: { who } } })),
    sameNumberAs: (who: string, end: string) => sbg.request((c) => c.POST('/v1/sbg/joining/{who}/number', { params: { path: { who } }, body: { end } })),
    letIn: (who: string, body: components['schemas']['JoinLetInDto']) => sbg.request((c) => c.POST('/v1/sbg/joining/{who}/let-in', { params: { path: { who } }, body })),
    letInSecond: (who: string, body: components['schemas']['JoinSecondDto']) => sbg.request((c) => c.POST('/v1/sbg/joining/{who}/second', { params: { path: { who } }, body })),
    sendPapersBack: (who: string, body: components['schemas']['JoinBackDto']) => sbg.request((c) => c.POST('/v1/sbg/joining/{who}/back', { params: { path: { who } }, body })),
    /**
     * 2027-01-01 — THE STOP DESK (backend stop-desk.types.ts): who can be stopped, what stands there now, the number to call, the stop, and what
     * is decided on it afterwards. `who` is `kind~id`. What they read is `reason`, word for word; the rest staff alone read.
     */
    stopped: () => sbg.request((c) => c.GET('/v1/sbg/stopped', {})),
    findToStop: (q: string) => sbg.request((c) => c.GET('/v1/sbg/stopped/find', { params: { query: { q } } })),
    whoToStop: (who: string) => sbg.request((c) => c.GET('/v1/sbg/stopped/{who}', { params: { path: { who } } })),
    reachToStop: (who: string) => sbg.request((c) => c.GET('/v1/sbg/stopped/{who}/reach', { params: { path: { who } } })),
    /** A photo somebody sent with their answer, through the stop it is about: for who checks people, in that one's country, every look noted. */
    stopPhotoBlob: (who: string, mediaId: string, variant?: 'full' | 'thumb') =>
      sbg.request((c) => c.GET('/v1/sbg/stopped/{who}/photos/{mediaId}', { params: { path: { who, mediaId }, query: variant ? { variant } : {} }, parseAs: 'blob' } as never)),
    stopThem: (who: string, body: components['schemas']['StopThemDto']) => sbg.request((c) => c.POST('/v1/sbg/stopped/{who}/stop', { params: { path: { who } }, body })),
    keepStopped: (who: string, body: components['schemas']['StopKeepDto']) => sbg.request((c) => c.POST('/v1/sbg/stopped/{who}/keep', { params: { path: { who } }, body })),
    letThemWork: (who: string, body: components['schemas']['StopLiftDto']) => sbg.request((c) => c.POST('/v1/sbg/stopped/{who}/lift', { params: { path: { who } }, body })),
    letThemBring: (who: string, body: components['schemas']['StopBringDto']) => sbg.request((c) => c.POST('/v1/sbg/stopped/{who}/bring', { params: { path: { who } }, body })),
    /** Round 18 — two businesses say one GS1 company prefix is theirs: one member of staff proposes whose, another approves. */
    gs1Disputes: () => sbg.request((c) => c.GET('/v1/sbg/gs1-disputes', {})),
    /** Round 19 — the load a package's SSCC, our label's QR or a load's code names. */
    findLoad: (scanned: string) => sbg.request((c) => c.GET('/v1/sbg/dispatch/find-load', { params: { query: { scanned } } })),
    /** Round 32 — the store parcel a GS1 barcode (SSCC) belongs to. */
    findParcelBySscc: (scanned: string) => sbg.request((c) => c.GET('/v1/sbg/scan/parcel', { params: { query: { scanned } } })),
    /** 2026-11-15 — held pays with a problem reported: the queue, the protocol applied, going against it (two people). */
    holds: () => sbg.request((c) => c.GET('/v1/sbg/holds', {})),
    applyHold: (freightId: string, by?: string) => sbg.request((c) => c.POST('/v1/sbg/holds/{freightId}/apply', { params: { path: { freightId } }, body: { ...(by ? { by } : {}) } })),
    overrideHold: (freightId: string, input: { outcome: 'release' | 'refund'; reason: string }, by?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/holds/{freightId}/override', { params: { path: { freightId } }, body: { ...input, ...(by ? { by } : {}) } })),
    approveHoldOverride: (freightId: string, by?: string) => sbg.request((c) => c.POST('/v1/sbg/holds/{freightId}/override/approve', { params: { path: { freightId } }, body: { ...(by ? { by } : {}) } })),
    proposeGs1: (disputeId: string, input: { to: 'claimant' | 'holders'; what: string; reason: string }, by?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/gs1-disputes/{disputeId}/propose', { params: { path: { disputeId } }, body: { ...input, ...(by ? { by } : {}) } })),
    approveGs1: (disputeId: string, by?: string) => sbg.request((c) => c.POST('/v1/sbg/gs1-disputes/{disputeId}/approve', { params: { path: { disputeId } }, body: { ...(by ? { by } : {}) } })),
    sendBackGs1: (disputeId: string, why: string, by?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/gs1-disputes/{disputeId}/send-back', { params: { path: { disputeId } }, body: { why, ...(by ? { by } : {}) } })),
    /**
     * What this server is connected to for the fleets' planning — the routing server and the adviser: set up or not,
     * and what the last ask met. Staff only. `checkRouter` asks the routing server one question now.
     */
    connections: () => sbg.request((c) => c.GET('/v1/sbg/connections', {})),
    /** 2026-12-29 — the email addresses of each country: how they stand, the test, and the switch. An administrator's. */
    countryMail: () => sbg.request((c) => c.GET('/v1/sbg/connections/country-mail', {})),
    testCountryMail: (country: string) => sbg.request((c) => c.POST('/v1/sbg/connections/country-mail/{country}/test', { params: { path: { country } } })),
    switchCountryMail: (country: string, on: boolean) => sbg.request((c) => c.POST('/v1/sbg/connections/country-mail/{country}', { params: { path: { country } }, body: { on } })),
    /** 2026-11-16 — sign-in codes: every route a code goes by, and per country the order staff set (the plan's D1). */
    /** 2026-11-30 — each country's own regulations: the state each is in, who set it aside and until when, its numbers, its changes. */
    nationalRules: () => sbg.request((c) => c.GET('/v1/sbg/national-rules', {})),
    holdNationalRule: (country: string, rule: string, body: { state: 'warn' | 'hold'; reason: string; source: string; reviewOn: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/national-rules/{country}/{rule}/hold', { params: { path: { country, rule } }, body })),
    confirmNationalRule: (country: string, rule: string, body: { by?: string }) => sbg.request((c) => c.POST('/v1/sbg/national-rules/{country}/{rule}/confirm', { params: { path: { country, rule } }, body })),
    enforceNationalRule: (country: string, rule: string, body: { reason: string; by?: string }) => sbg.request((c) => c.POST('/v1/sbg/national-rules/{country}/{rule}/enforce', { params: { path: { country, rule } }, body })),
    setNationalRuleNumber: (country: string, rule: string, body: { key: string; value: number; reason: string; source: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/national-rules/{country}/{rule}/number', { params: { path: { country, rule } }, body })),
    /**
     * 2026-12-15 — a country's tick list before it is switched on (E8): what its law says of goods nobody collects, and whose
     * criminal record it asks. An administrator of the country ticks with where the law is written; a second person confirms.
     */
    countryChecklists: () => sbg.request((c) => c.GET('/v1/sbg/country-checklists', {})),
    countryChecklist: (country: string) => sbg.request((c) => c.GET('/v1/sbg/country-checklists/{country}', { params: { path: { country } } })),
    tickChecklist: (country: string, item: string, body: { value: Record<string, unknown>; source: string; note?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/country-checklists/{country}/{item}/tick', { params: { path: { country, item } }, body: body as never })),
    confirmChecklist: (country: string, item: string, body: { by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/country-checklists/{country}/{item}/confirm', { params: { path: { country, item } }, body })),
    declineChecklist: (country: string, item: string, body: { reason: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/country-checklists/{country}/{item}/decline', { params: { path: { country, item } }, body })),
    /**
     * 2026-12-20 — the console's figures (backend figures.controller.ts): the named figures, one answered for a period over the reader's
     * countries, and a figure proposed, approved, declined or withdrawn — one asks, a different member of staff approves.
     */
    /** 2026-12-21 — the console’s one search: records by code or number, names from three letters, a person by their full number (noted). */
    consoleSearch: (q: string) => sbg.request((c) => c.GET('/v1/sbg/console/search', { params: { query: { q } } })),
    figures: () => sbg.request((c) => c.GET('/v1/sbg/figures', {})),
    /** 2026-12-27 — a question in the reader's own words: which figure answers it, and for which days (backend figure-ask.ts). */
    askFigures: (body: { question: string; by?: string }) => sbg.request((c) => c.POST('/v1/sbg/figures/ask', { body })),
    /** …and the largest changes of the last whole week. */
    figureChanges: () => sbg.request((c) => c.GET('/v1/sbg/figures/changes', {})),
    figureAnswer: (figureId: string, ask: { period?: string; at?: string; from?: string; to?: string }) =>
      sbg.request((c) => c.GET('/v1/sbg/figures/{figureId}/answer', { params: { path: { figureId }, query: ask } } as never)),
    proposeFigure: (body: { name: string; measure: string; filters?: Record<string, string[]>; share?: Record<string, string[]>; split?: string[]; period?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/figures', { body: body as never })),
    approveFigure: (figureId: string, body: { by?: string }) => sbg.request((c) => c.POST('/v1/sbg/figures/{figureId}/approve', { params: { path: { figureId } }, body })),
    declineFigure: (figureId: string, body: { reason: string; by?: string }) => sbg.request((c) => c.POST('/v1/sbg/figures/{figureId}/decline', { params: { path: { figureId } }, body })),
    withdrawFigure: (figureId: string, body: { reason: string; by?: string }) => sbg.request((c) => c.POST('/v1/sbg/figures/{figureId}/withdraw', { params: { path: { figureId } }, body })),
    /**
     * 2026-12-24 — the exchange rates (backend exchange-rates.controller.ts): each currency of the reader's countries with its rate, where it
     * comes from and what waits; one asked for by hand, approved by a different member of staff or declined, and back to the daily one.
     */
    exchangeRates: () => sbg.request((c) => c.GET('/v1/sbg/fx', {})),
    /** 2027-01-01 — the figure as its source writes it, where that stands, and the last day it is used (left out: until staff go back). */
    askExchangeRate: (currency: string, body: { quoted: { one: string; is: number; in: string }; source?: string; link?: string; until?: string; reason: string; by?: string }) => sbg.request((c) => c.POST('/v1/sbg/fx/{currency}/hand', { params: { path: { currency } }, body })),
    /** `askedAt`: when the one that was looked at was asked for, so that no other is approved in its place. */
    approveExchangeRate: (currency: string, body: { askedAt?: string; by?: string }) => sbg.request((c) => c.POST('/v1/sbg/fx/{currency}/hand/approve', { params: { path: { currency } }, body })),
    declineExchangeRate: (currency: string, body: { reason: string; by?: string }) => sbg.request((c) => c.POST('/v1/sbg/fx/{currency}/hand/decline', { params: { path: { currency } }, body })),
    dailyExchangeRate: (currency: string, body: { by?: string }) => sbg.request((c) => c.POST('/v1/sbg/fx/{currency}/daily', { params: { path: { currency } }, body })),
    /**
     * 2026-12-26 — how a parcel is paid for in each country (backend country-payment.controller.ts): the ways, what each costs, and which was
     * chosen. A figure corrected or a way added, one taken off again, the limit and the lawyer's answer, and a choice. Each answers with the card.
     */
    countryPayments: () => sbg.request((c) => c.GET('/v1/sbg/country-payments', {})),
    setCountryPayment: (country: string, body: { ceilingPct?: number; licence?: 'not_asked' | 'asked' | 'clear' | 'needed'; licenceNote?: string; by?: string }) =>
      sbg.request((c) => c.PUT('/v1/sbg/country-payments/{country}', { params: { path: { country } }, body })),
    setCountryPayWay: (country: string, wayId: string, body: components['schemas']['PayWayDto']) =>
      sbg.request((c) => c.PUT('/v1/sbg/country-payments/{country}/ways/{wayId}', { params: { path: { country, wayId } }, body })),
    removeCountryPayWay: (country: string, wayId: string) => sbg.request((c) => c.DELETE('/v1/sbg/country-payments/{country}/ways/{wayId}', { params: { path: { country, wayId } } })),
    chooseCountryPayWay: (country: string, wayId: string, body: { on: boolean; reason?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/country-payments/{country}/ways/{wayId}/choice', { params: { path: { country, wayId } }, body })),
    /** 2026-12-17 (round 5, V3) — what these waiting figures would raise at once in the country, per figure. Read only. */
    waitingLimitsImpact: (country: string, figures: Record<string, number>) =>
      sbg.request<{ country: string; current: Record<string, number>; next: Record<string, number>; raised: Record<string, number>; told?: Record<string, Record<string, number>> }>(
        (c) =>
          c.GET('/v1/sbg/country-checklists/{country}/waiting-limits/impact' as never, {
            params: { path: { country }, query: Object.fromEntries(Object.entries(figures).map(([k, v]) => [k, String(v)])) },
          } as never) as never,
      ),
    /** 2026-12-18 — a driver's shifts as a spreadsheet file, for staff (the driver's own export, in the reader's language). */
    driverShiftsExport: (did: string) => sbg.request((c) => c.GET('/v1/sbg/fleet/drivers/{did}/shifts/export', { params: { path: { did } }, parseAs: 'text' })),
    /** 2026-12-18 — what these driving hours would do at once in the country: drivers past a lower shift limit, drivers who would rest longer. */
    driverHoursImpact: (country: string, figures: Record<string, number>) =>
      sbg.request<{ country: string; current: Record<string, number>; next: Record<string, number>; overShift: number; restLonger: number }>(
        (c) =>
          c.GET('/v1/sbg/country-checklists/{country}/driver-hours/impact' as never, {
            params: { path: { country }, query: Object.fromEntries(Object.entries(figures).map(([k, v]) => [k, String(v)])) },
          } as never) as never,
      ),
    /**
     * 2026-12-13 — the staff library: files per country, in folders (the owner: "a folder structure in the console for staff
     * per country"). A shelf is a country, or every country (`*`). A file goes outside only once a second member of staff
     * approved it.
     */
    // 2026-12-14 — training: who passed, per country (staff by name; the people in the apps counted, never named), and every
    // lesson read whole before it is released to anybody. A member of staff's own lessons are the shared calls (personas/training.ts).
    trainingBoard: (country: string, ask: { q?: string; offset?: number; limit?: number } = {}) =>
      sbg.request((c) => c.GET('/v1/sbg/training/board', { params: { query: { country, ...ask } } } as never)),
    trainingCheck: () => sbg.request((c) => c.GET('/v1/sbg/training/check', {})),
    trainingCheckOne: (moduleId: string, lang: string) => sbg.request((c) => c.GET('/v1/sbg/training/check/{moduleId}', { params: { path: { moduleId }, query: { lang } } } as never)),
    trainingRelease: (moduleId: string, body: { by?: string }) => sbg.request((c) => c.POST('/v1/sbg/training/check/{moduleId}/release', { params: { path: { moduleId } }, body })),
    trainingWithdraw: (moduleId: string, body: { why: string; by?: string }) => sbg.request((c) => c.POST('/v1/sbg/training/check/{moduleId}/withdraw', { params: { path: { moduleId } }, body })),
    // 2026-12-14 (slice 2) — more time for one member of staff and one lesson asked of them, with why (never to oneself).
    trainingGiveTime: (operatorId: string, body: { moduleId: string; days: number; why: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/training/staff/{operatorId}/time', { params: { path: { operatorId } }, body })),
    /**
     * THE LEGAL QUESTIONS (2026-12-30) — what we need a lawyer for, the advisers outside who were given a link to some of them, and the
     * answers we go by. Every working role reads those of its countries; administration writes. Each write gives the question, or the
     * adviser, as it stands after it.
     */
    legalBoard: () => sbg.request((c) => c.GET('/v1/sbg/legal', {})),
    legalQuestion: (questionId: string) => sbg.request((c) => c.GET('/v1/sbg/legal/questions/{questionId}', { params: { path: { questionId } } })),
    addLegalQuestion: (body: components['schemas']['LegalQuestionDto']) => sbg.request((c) => c.POST('/v1/sbg/legal/questions', { body })),
    changeLegalQuestion: (questionId: string, body: components['schemas']['LegalQuestionDto']) => sbg.request((c) => c.PUT('/v1/sbg/legal/questions/{questionId}', { params: { path: { questionId } }, body })),
    /** To one adviser, who reads it; without one, a note for our own staff. */
    sayLegal: (questionId: string, body: components['schemas']['LegalSayDto']) => sbg.request((c) => c.POST('/v1/sbg/legal/questions/{questionId}/words', { params: { path: { questionId } }, body })),
    readLegal: (questionId: string, adviserId: string, body: components['schemas']['LegalReadDto']) =>
      sbg.request((c) => c.POST('/v1/sbg/legal/questions/{questionId}/read/{adviserId}', { params: { path: { questionId, adviserId } }, body })),
    answerLegal: (questionId: string, body: components['schemas']['LegalAnswerDto']) => sbg.request((c) => c.POST('/v1/sbg/legal/questions/{questionId}/answers', { params: { path: { questionId } }, body })),
    takeBackLegalAnswer: (questionId: string, answerId: string, body: components['schemas']['LegalWhyDto']) =>
      sbg.request((c) => c.POST('/v1/sbg/legal/questions/{questionId}/answers/{answerId}/take-back', { params: { path: { questionId, answerId } }, body })),
    declineLegalProposal: (questionId: string, proposalId: string, body: components['schemas']['LegalWhyDto']) =>
      sbg.request((c) => c.POST('/v1/sbg/legal/questions/{questionId}/proposals/{proposalId}/decline', { params: { path: { questionId, proposalId } }, body })),
    legalFile: (entryId: string) => sbg.request<Blob>((c) => c.GET('/v1/sbg/legal/files/{entryId}', { params: { path: { entryId } }, parseAs: 'blob' } as never)),
    shareLegal: (body: components['schemas']['LegalShareDto']) => sbg.request((c) => c.POST('/v1/sbg/legal/advisers', { body })),
    changeLegalShare: (adviserId: string, body: components['schemas']['LegalShareChangeDto']) => sbg.request((c) => c.PUT('/v1/sbg/legal/advisers/{adviserId}', { params: { path: { adviserId } }, body })),
    withdrawLegalShare: (adviserId: string, body: components['schemas']['LegalReadDto']) => sbg.request((c) => c.POST('/v1/sbg/legal/advisers/{adviserId}/withdraw', { params: { path: { adviserId } }, body })),
    mailLegalShare: (adviserId: string, body: components['schemas']['LegalReadDto']) => sbg.request((c) => c.POST('/v1/sbg/legal/advisers/{adviserId}/mail', { params: { path: { adviserId } }, body })),
    fileShelves: () => sbg.request((c) => c.GET('/v1/sbg/staff-files/shelves', {})),
    staffFiles: (ask: { country: string; folder?: string; subfolderId?: string; q?: string; language?: string; kind?: string; show?: string; offset?: number; limit?: number }) =>
      sbg.request((c) => c.GET('/v1/sbg/staff-files', { params: { query: ask } } as never)),
    staffFile: (country: string, fileId: string) => sbg.request((c) => c.GET('/v1/sbg/staff-files/{country}/files/{fileId}', { params: { path: { country, fileId } } })),
    staffFileContent: (country: string, fileId: string, version?: number) =>
      sbg.request<Blob>((c) => c.GET('/v1/sbg/staff-files/{country}/files/{fileId}/content', { params: { path: { country, fileId }, query: version ? { version: String(version) } : {} }, parseAs: 'blob' } as never)),
    addStaffFile: (country: string, body: { folder: string; subfolderId?: string; title: string; language: string; kind: string; note?: string; dataUrl: string; originalName?: string; noPersonalData: boolean; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/staff-files/{country}/files', { params: { path: { country } }, body: body as never })),
    replaceStaffFile: (country: string, fileId: string, body: { dataUrl: string; originalName?: string; why: string; noPersonalData: boolean; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/staff-files/{country}/files/{fileId}/versions', { params: { path: { country, fileId } }, body: body as never })),
    editStaffFile: (country: string, fileId: string, body: { title?: string; language?: string; kind?: string; note?: string; folder?: string; subfolderId?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/staff-files/{country}/files/{fileId}', { params: { path: { country, fileId } }, body: body as never })),
    /** `remove` puts it in the bin, `restore` takes it out; `delete-now` (administration, with why) cannot be undone. */
    staffFileAct: (country: string, fileId: string, act: 'remove' | 'restore' | 'delete-now' | 'outside/ask' | 'outside/approve' | 'outside/decline' | 'outside/stop', body: { why?: string; shops?: boolean; by?: string }) =>
      sbg.request((c) => c.POST(`/v1/sbg/staff-files/${encodeURIComponent(country)}/files/${encodeURIComponent(fileId)}/${act}` as never, { body } as never) as never),
    /** A link to the version shared outside. Its address is said once, here, and never again. */
    makeStaffFileLink: (country: string, fileId: string, body: { by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/staff-files/{country}/files/{fileId}/links', { params: { path: { country, fileId } }, body })),
    stopStaffFileLink: (country: string, fileId: string, linkId: string, body: { by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/staff-files/{country}/files/{fileId}/links/{linkId}/stop', { params: { path: { country, fileId, linkId } }, body })),
    makeFileFolder: (country: string, body: { folder: string; parentId?: string; name: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/staff-files/{country}/subfolders', { params: { path: { country } }, body: body as never })),
    renameFileFolder: (country: string, subfolderId: string, body: { name: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/staff-files/{country}/subfolders/{subfolderId}', { params: { path: { country, subfolderId } }, body })),
    removeFileFolder: (country: string, subfolderId: string, by?: string) =>
      sbg.request((c) => c.DELETE('/v1/sbg/staff-files/{country}/subfolders/{subfolderId}', { params: { path: { country, subfolderId }, query: by ? { by } : {} } } as never)),
    staffFileChanges: (country: string, ask: { q?: string; offset?: number; limit?: number }) =>
      sbg.request((c) => c.GET('/v1/sbg/staff-files/{country}/changes', { params: { path: { country }, query: ask } } as never)),
    codeRoutes: () => sbg.request((c) => c.GET('/v1/sbg/code-routes', {})),
    setCodeRouteOrder: (country: string, body: { order: Array<'africastalking' | 'twilio'>; by?: string }) => sbg.request((c) => c.POST('/v1/sbg/code-routes/{country}/order', { params: { path: { country } }, body })),
    setCodeRoute: (country: string, route: string, body: { on: boolean; by?: string }) => sbg.request((c) => c.POST('/v1/sbg/code-routes/{country}/routes/{route}', { params: { path: { country, route } }, body })),
    /** 2026-11-16 — an app (WhatsApp, Telegram) offered in a country as the person's choice for their code, or not (D2, D3). */
    setCodeRouteApp: (country: string, route: string, body: { on: boolean; by?: string }) => sbg.request((c) => c.POST('/v1/sbg/code-routes/{country}/apps/{route}', { params: { path: { country, route } }, body })),
    /**
     * 2026-11-18 — parcels across a border (the plan's step 1): every route and what it still needs, and each arrival
     * country's airports, customs warehouses, clearer and fee. Two people switch a route on; one switches it off.
     */
    borderRoutes: () => sbg.request((c) => c.GET('/v1/sbg/border-routes', {})),
    borderRoute: (from: string, to: string, act: 'propose' | 'approve' | 'decline' | 'off', body: { by?: string }) =>
      act === 'propose'
        ? sbg.request((c) => c.POST('/v1/sbg/border-routes/{from}/{to}/propose', { params: { path: { from, to } }, body }))
        : act === 'approve'
          ? sbg.request((c) => c.POST('/v1/sbg/border-routes/{from}/{to}/approve', { params: { path: { from, to } }, body }))
          : act === 'decline'
            ? sbg.request((c) => c.POST('/v1/sbg/border-routes/{from}/{to}/decline', { params: { path: { from, to } }, body }))
            : sbg.request((c) => c.POST('/v1/sbg/border-routes/{from}/{to}/off', { params: { path: { from, to } }, body })),
    /** 2026-11-18 — step 2a: a route set up before it is proposed; where it leaves, who carries it, what it costs. */
    prepareBorderRoute: (from: string, to: string) => sbg.request((c) => c.POST('/v1/sbg/border-routes/{from}/{to}', { params: { path: { from, to } } })),
    setBorderDeparture: (from: string, to: string, body: { airport: string; mdpId: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/border-routes/{from}/{to}/departure', { params: { path: { from, to } }, body })),
    /** 2026-11-19 — D20: what a new receiver pays on top in an arrival country. */
    setBorderReaddress: (country: string, body: { storagePerDay: number; handlingFee: number; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/border-arrivals/{country}/readdress', { params: { path: { country } }, body })),
    setBorderArrival: (from: string, to: string, body: { airport: string; by?: string }) => sbg.request((c) => c.POST('/v1/sbg/border-routes/{from}/{to}/arrival', { params: { path: { from, to } }, body })),
    setBorderCarrier: (from: string, to: string, body: { entityId: string; by?: string }) => sbg.request((c) => c.POST('/v1/sbg/border-routes/{from}/{to}/carrier', { params: { path: { from, to } }, body })),
    // 2026-11-23 — a road route's fleet and central hub (the plan, part 3, P3-1).
    setBorderFleet: (from: string, to: string, body: { managerDid: string; by?: string }) => sbg.request((c) => c.POST('/v1/sbg/border-routes/{from}/{to}/fleet', { params: { path: { from, to } }, body })),
    setBorderHub: (from: string, to: string, body: { mdpId: string; by?: string }) => sbg.request((c) => c.POST('/v1/sbg/border-routes/{from}/{to}/hub', { params: { path: { from, to } }, body })),
    setBorderPrices: (from: string, to: string, body: { S: number; M: number; L: number; by?: string }) => sbg.request((c) => c.POST('/v1/sbg/border-routes/{from}/{to}/prices', { params: { path: { from, to } }, body })),
    /** 2026-11-24 — a road route's charges at its ends, by each country's price groups (route plan part 9). */
    setBorderEnds: (from: string, to: string, body: { from: Record<string, number>; to: Record<string, number>; by?: string }) => sbg.request((c) => c.POST('/v1/sbg/border-routes/{from}/{to}/ends', { params: { path: { from, to } }, body })),
    setBorderAirport: (country: string, airport: string, body: { open: boolean; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/border-arrivals/{country}/airports/{airport}', { params: { path: { country, airport } }, body })),
    setBorderWarehouse: (country: string, airport: string, body: { mdpId: string; tstLicence: string; validUntil?: string; agreement: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/border-arrivals/{country}/airports/{airport}/warehouse', { params: { path: { country, airport } }, body })),
    setBorderClearer: (country: string, body: { kind: 'agent' | 'company'; entityId?: string; registration?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/border-arrivals/{country}/clearer', { params: { path: { country } }, body })),
    setBorderFee: (country: string, body: { amount: number; by?: string }) => sbg.request((c) => c.POST('/v1/sbg/border-arrivals/{country}/fee', { params: { path: { country } }, body })),
    checkRouter: () => sbg.request((c) => c.POST('/v1/sbg/connections/router/check', {})),
    /** 2026-12-29 — a copy of every record and file now, put back as a test: it begins, and the screen reads on. */
    copyRecordsNow: () => sbg.request((c) => c.POST('/v1/sbg/connections/copy/now', {})),
    approveBusiness: (entityId: string, by?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/businesses/{entityId}/approve', { params: { path: { entityId } }, body: { ...(by ? { by } : {}) } })),
    /** `reason` is what the business reads, in the app and by email: it is how they know what to put right. */
    refuseBusiness: (entityId: string, reason: string, by?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/businesses/{entityId}/refuse', { params: { path: { entityId } }, body: { reason, ...(by ? { by } : {}) } })),

    /**
     * Heavy-registry drivers waiting to be vetted, and the decision.
     *
     * Both routes have been live since the driver registry shipped and NOTHING read the queue: a driver
     * who uploaded an ID and a licence copy waited in KYC_PENDING with no screen able to look at either.
     * The refusal carries a reason, because the driver is shown it.
     */
    driverKycQueue: () => sbg.request((c) => c.GET('/v1/sbg/fleet/drivers/kyc-queue', {})),

    /**
     * A FLEET IS SET UP BY STAFF: it does not sign itself up. Every fleet and where it stands; register one; put its
     * four papers on record (ids of pictures this member of staff uploaded); approve or send back — by somebody
     * OTHER than whoever put them on record; record its bond, which makes it active and gives it its code.
     */
    fleetsSettingUp: () => sbg.request((c) => c.GET('/v1/sbg/fleet/managers/setting-up', {})),
    registerFleet: (body: { companyName: string; jurisdiction: string; contactPhone: string; ownerFullName: string; ownerNationalId: string; ownerForeignDocument?: boolean; depotAddress: string; requirements: { businessRegistrationNo: string; transportOperatorLicence: string; taxId: string } }) =>
      sbg.request((c) => c.POST('/v1/sbg/fleet/managers', { body: body as never })),
    submitFleetPapers: (did: string, body: { businessRegCertRef: string; operatorLicenceRef: string; ownerIdRef: string; proofOfAddressRef: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/fleet/managers/{did}/submit-kyc', { params: { path: { did } }, body })),
    decideFleetKyc: (did: string, body: { approve: boolean; by?: string; reason?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/fleet/managers/{did}/kyc-decision', { params: { path: { did } }, body: body as never })),
    recordFleetBond: (did: string) => sbg.request((c) => c.POST('/v1/sbg/fleet/managers/{did}/bond', { params: { path: { did } } })),
    fleetStaffHistory: (did: string) => sbg.request((c) => c.GET('/v1/sbg/fleet/managers/{did}/staff-history', { params: { path: { did } } })),
    shopStaffHistory: (did: string) => sbg.request((c) => c.GET('/v1/sbg/agents/{did}/staff-history', { params: { path: { did } } })),
    hubStaffHistory: (id: string) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/staff-history', { params: { path: { id } } })),
    /** 2026-12-09 — a shop's or a hub's name refused (moderation), with why: back to its previous name; told why, never who. Vetting. */
    refuseShopName: (did: string, body: { reason: string; by?: string }) => sbg.request((c) => c.POST('/v1/sbg/agents/{did}/name/refuse', { params: { path: { did } }, body })),
    refuseHubName: (id: string, body: { reason: string; by?: string }) => sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/name/refuse', { params: { path: { id } }, body })),
    /** 2026-12-09 — the hubs staff stopped, each with how many bags wait because of it (w-stop 1): staff who vet places. */
    hubStops: () => sbg.request((c) => c.GET('/v1/sbg/hub-stops', {})),
    /**
     * 2026-12-09 — THE CLOSED FLEETS STILL OWED, and each one's final settlement by hand (w4-fleet): proposed with why by one member of
     * staff who keeps the money, approved by another, or declined with why. Searched and a page at a time; staff of the fleet's country.
     */
    closedFleetsHeld: (ask: { q?: string; limit: number; offset: number }) => sbg.request((c) => c.GET('/v1/sbg/closed-fleets/held', { params: { query: pageQuery(ask) } } as never)),
    proposeFinalSettlement: (did: string, body: { reason: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/closed-fleets/{did}/final-settlement', { params: { path: { did } }, body })),
    approveFinalSettlement: (did: string, body: { settlementId: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/closed-fleets/{did}/final-settlement/approve', { params: { path: { did } }, body })),
    declineFinalSettlement: (did: string, body: { settlementId: string; reason: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/closed-fleets/{did}/final-settlement/decline', { params: { path: { did } }, body })),
    /**
     * 2026-12-09 — ONE VEHICLE OUT OF SERVICE BY STAFF'S ORDER (w2-fleet 1), and back: why, from staff's own sign-in; the fleet and
     * the driver are shown why and since when, never who. A fleet's vehicles as staff read them, searched and a page at a time.
     */
    vehicleOutOfService: (vehicleId: string, body: { reason: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/vehicles/{id}/out-of-service', { params: { path: { id: vehicleId } }, body })),
    vehicleBackInService: (vehicleId: string, body: { reason: string; by?: string; since?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/vehicles/{id}/back-in-service', { params: { path: { id: vehicleId } }, body })),
    vehicleStaffHistory: (vehicleId: string) => sbg.request((c) => c.GET('/v1/sbg/vehicles/{id}/staff-history', { params: { path: { id: vehicleId } } })),
    fleetVehicles: (did: string, ask: { q?: string; limit: number; offset: number }) =>
      sbg.request((c) => c.GET('/v1/sbg/fleet/managers/{did}/vehicles', { params: { path: { did }, query: pageQuery(ask) } })),

    /**
     * HUBS THAT SIGNED THEMSELVES UP, waiting for somebody to look at their papers (the ISO 28000 check: "hubs are not
     * vetted"). Until approved a hub works for nobody. A refusal says why: the hub is shown it.
     */
    hubPapersQueue: () => sbg.request((c) => c.GET('/v1/sbg/hub-papers', {})),
    /** 2026-12-10 (w6-hub round 3) — approved shops and hubs that changed their address, until one of us has looked; each keeps working. */
    addressChanges: () => sbg.request((c) => c.GET('/v1/sbg/address-changes', {})),
    /** 2026-12-15 (E6) — shops whose hours are below a shop's least, and every closure a shop planned that is still to come or going on. */
    shopHoursWatch: () => sbg.request((c) => c.GET('/v1/sbg/shop-hours-watch', {})),
    /** 2026-12-10 (w6-hub round 3) — a shop's changed address, looked at: by this person's own sign-in (on a laptop, the typed name). */
    shopAddressSeen: (did: string, by?: string) => sbg.request((c) => c.POST('/v1/sbg/agents/{did}/address-seen', { params: { path: { did } }, body: { ...(by ? { by } : {}) } })),
    /** 2026-12-10 (w6-hub round 3) — a hub's changed address, looked at. */
    hubAddressSeen: (mdpId: string, by?: string) => sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/address-seen', { params: { path: { id: mdpId } }, body: { ...(by ? { by } : {}) } })),
    /** 2026-12-10 (w6-hub round 4) — a shop whose address changed, asked to drop its own pin: the one-tap pin notice, in its language. */
    askShopPin: (did: string, by?: string) => sbg.request((c) => c.POST('/v1/sbg/agents/{did}/ask-pin', { params: { path: { did } }, body: { ...(by ? { by } : {}) } })),
    /** 2026-12-10 (w6-hub round 4) — a hub whose address changed, asked to drop its own pin. */
    askHubPin: (mdpId: string, by?: string) => sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/ask-pin', { params: { path: { id: mdpId } }, body: { ...(by ? { by } : {}) } })),
    /** Round 39 — the risk register: every corridor and hub rated per threat, and what incidents proposed; a rating; a decision. */
    riskRegister: () => sbg.request((c) => c.GET('/v1/sbg/risk-register', {})),
    rateRisk: (body: { subject: 'corridor' | 'hub'; id: string; threat: 'pilferage' | 'hijacking' | 'unrest' | 'extortion'; level: 'low' | 'medium' | 'high'; why?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/risk-register/rate', { body })),
    decideRisk: (proposalId: string, body: { accept: boolean; reason?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/risk-register/proposals/{proposalId}/decide', { params: { path: { proposalId } }, body })),
    /** Round 39 — every partner's yearly security declaration, and where it stands. */
    declarations: () => sbg.request((c) => c.GET('/v1/sbg/declarations', {})),
    /** Round 39 — light couriers whose ID photo waits to be seen; and the decision: seen, or not, with the reason. */
    idPhotoQueue: () => sbg.request((c) => c.GET('/v1/sbg/fleet/drivers/id-photos', {})),
    decideIdPhoto: (did: string, body: { seen: boolean; reason?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/fleet/drivers/{did}/id-photo-decision', { params: { path: { did } }, body })),
    /**
     * 2026-12-30 — sellers in a chat whose ID waits to be looked at; the photo, through its own door (it is deleted with the decision,
     * so there is no smaller one of it); and the decision: it is their ID, or not and why.
     */
    sellersToCheck: () => sbg.request((c) => c.GET('/v1/sbg/sellers/to-check', {})),
    /** 2026-12-31 — what a new seller wants on our own page, and whatever somebody told us of; and what one of us says of it. */
    thingsToLook: () => sbg.request((c) => c.GET('/v1/sbg/sellers/things', {})),
    lookAtThing: (vendorId: string, linkId: string, body: { say: 'ok' | 'off' | 'down'; reason?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/sellers/{vendorId}/things/{linkId}/look', { params: { path: { vendorId, linkId } }, body })),
    sellerIdPhotoBlob: (vendorId: string) => sbg.request((c) => c.GET('/v1/sbg/sellers/{vendorId}/id-photo', { params: { path: { vendorId } }, parseAs: 'blob' } as never)),
    decideSellerId: (vendorId: string, body: { photoRef: string; ok: boolean; reason?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/sellers/{vendorId}/id-photo-decision', { params: { path: { vendorId } }, body })),
    /** 2026-12-31 — paid on the account of a seller we stopped: they may go on with it, or they are stopped too, with why. */
    decideSellerAccount: (vendorId: string, body: { ok: boolean; reason?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/sellers/{vendorId}/account-decision', { params: { path: { vendorId } }, body })),
    /**
     * 2026-12-05 — badge photos sent after the papers, waiting to be compared with the driver's ID; and the decision:
     * accepted with the number read on the ID (the one the driver signed up with), or sent back with the reason.
     */
    badgePhotoQueue: () => sbg.request((c) => c.GET('/v1/sbg/fleet/drivers/badge-photos', {})),
    decideBadgePhoto: (did: string, body: { accepted: boolean; idNumber?: string; foreignDocument?: boolean; reason?: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/fleet/drivers/{did}/badge-photo-decision', { params: { path: { did } }, body })),
    /**
     * 2026-12-05 — a badge photo taken off every counter, with the reason the driver and their office are shown; one a driver
     * said is not them put back; a driver found by their badge number; and a renewed card's number read off the photo of the
     * ID by one member of staff, then by a second, different one, before it is on record.
     */
    takeOffBadgePhoto: (did: string, body: { reason: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/fleet/drivers/{did}/badge-photo/take-off', { params: { path: { did } }, body })),
    putBackBadgePhoto: (did: string, body: { reason: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/fleet/drivers/{did}/badge-photo/put-back', { params: { path: { did } }, body })),
    /**
     * 2026-12-06 — the number behind the call button on a badge photo a driver said is not them: a courier's own, revealed
     * with a receipt against this member of staff, or their fleet's office. Asked when the button is pressed; never printed.
     */
    badgePhotoReach: (did: string) => sbg.request((c) => c.GET('/v1/sbg/fleet/drivers/{did}/badge-photo/reach', { params: { path: { did } } })),
    /** 2026-12-06 — a driver's badge photo history: what was done to it, when, by whom and why, newest first; staff's alone. */
    badgePhotoHistory: (did: string) => sbg.request((c) => c.GET('/v1/sbg/fleet/drivers/{did}/badge-photo/history', { params: { path: { did } } })),
    /**
     * 2026-12-06 — a driver's ID numbers typed at counters that were not theirs, looked into by one of us: what was found or
     * done, kept in the driver's badge photo history; off the list, and counting starts again.
     */
    badgeIdMissesSeen: (did: string, body: { reason: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/fleet/drivers/{did}/badge-id-misses/seen', { params: { path: { did } }, body })),
    /**
     * 2026-12-06 — a shop or hub where the ID numbers typed were not the driver's for five or more drivers in a day, looked
     * into by one of us (the owner: "fix as recommended", the fifth): what was found or done, kept with the shop or hub, which
     * only staff see; off the list, and its counting starts again.
     */
    badgeIdMissCounterSeen: (did: string, body: { reason: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/fleet/counters/{did}/badge-id-misses/seen', { params: { path: { did } }, body })),
    /**
     * 2026-12-06 — the number behind "Call the shop" or "Call the hub" on that list, while it waits (the owner: "fix all as
     * recommended", the second): a hub's contact number, or a shop's mobile looked up with a receipt against this member of
     * staff. Asked when the button is pressed; never printed.
     */
    counterReach: (did: string) => sbg.request((c) => c.GET('/v1/sbg/fleet/counters/{did}/reach', { params: { path: { did } } })),
    /**
     * 2026-12-06 — a shop's or hub's history on that list (the owner: "fix all as recommended", the fourth): every step kept
     * with it, newest first — staff told and of how many, who looked into it and what they found, who looked its number up.
     */
    counterHistory: (did: string) => sbg.request((c) => c.GET('/v1/sbg/fleet/counters/{did}/badge-id-misses/history', { params: { path: { did } } })),
    /**
     * 2026-12-06 — a driver's badge given a new code by one of us, while numbers that were not theirs wait: the code and QR
     * code on their phone stop at once; why is kept in their badge photo history; they and their office are told.
     */
    badgeNewCode: (did: string, body: { reason: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/fleet/drivers/{did}/badge-pass/new-code', { params: { path: { did } }, body })),
    findBadgePhoto: (badge: string) => sbg.request((c) => c.GET('/v1/sbg/fleet/drivers/badge-photos/find', { params: { query: { badge } } })),
    /**
     * 2026-12-07 — shops and hubs found by part of their name (the owner: "Still many weaknesses, fix them as well", W1), to read
     * a history after the shop or hub left the list: a page of them, in the reader's countries, with how many steps are kept.
     * `limit` and `offset` are the list interceptor's, not in the contract (as agentsPage).
     */
    findCounters: (ask: { q: string; limit: number; offset: number }) =>
      sbg.request((c) => c.GET('/v1/sbg/fleet/counters/find', { params: { query: pageQuery(ask) } } as never)),
    readRenewedId: (did: string, body: { idNumber: string; foreignDocument?: boolean; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/fleet/drivers/{did}/renewed-id', { params: { path: { did } }, body })),
    confirmRenewedId: (did: string, body: { idNumber: string; foreignDocument?: boolean; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/fleet/drivers/{did}/renewed-id/confirm', { params: { path: { did } }, body })),
    /**
     * Shops that started joining and STOPPED — a chase list, not a queue.
     *
     * Nothing in it is waiting on a decision by us: a draft shop is waiting on the shopkeeper to send
     * their documents, and an approved one on their first top-up. That is exactly why it is a separate
     * read from the KYC queue rather than more rows in it — a count that means "somebody must act" must
     * not be padded with people who are waiting on themselves.
     */
    unfinishedSignups: () => sbg.request((c) => c.GET('/v1/sbg/agents/unfinished', {})),

    /** Round 40 — the date a shop's trading licence runs to, read off it (the renewed one it sent, or the one on record). */
    recordShopLicence: (did: string, body: { expiresAt: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/agents/{did}/licence', { params: { path: { did } }, body })),
    /** Round 40 — the renewed licence a shop sent is not accepted: the reason is the shop's to read. */
    refuseShopLicence: (did: string, body: { reason: string; by?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/agents/{did}/licence-renewal/refuse', { params: { path: { did } }, body })),

    /** A company's books: the trial balance, whether it balances, and what it holds against what it owes. */
    books: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/books', { params: { path: { entityId } } })),

    /** What was changed here, by whom, and what it was before. */
    changes: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/changes', { params: { path: { entityId } } })),

    /** Who administers this company. */
    admins: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/admins', { params: { path: { entityId } } })),
    /** 2026-12-09 — the logins taken away, searched and a page at a time, newest first (w2-fleet 4): staff alone. */
    /**
     * 2026-12-15 (E2) — whether this company's shops may take out what they earned: the setting, a proposal waiting for a second
     * administrator, and who did what. Switching on is proposed by one and approved by another; switching off takes one, at once.
     */
    shopTakeOut: (entityId: string) => sbg.request<unknown>((c) => c.GET('/v1/sbg/entities/{entityId}/shop-take-out' as never, { params: { path: { entityId } } } as never)),
    setShopTakeOut: (entityId: string, on: boolean) =>
      sbg.request<unknown>((c) => c.POST('/v1/sbg/entities/{entityId}/shop-take-out' as never, { params: { path: { entityId } }, body: { on } } as never)),
    approveShopTakeOut: (entityId: string) =>
      sbg.request<unknown>((c) => c.POST('/v1/sbg/entities/{entityId}/shop-take-out/approve' as never, { params: { path: { entityId } } } as never)),
    /** 2026-12-16 (G-4) — the least and the most per take-out: proposed by one, approved or declined by another. */
    proposeShopTakeOutLimits: (entityId: string, least: number, most: number) =>
      sbg.request<unknown>((c) => c.POST('/v1/sbg/entities/{entityId}/shop-take-out/limits' as never, { params: { path: { entityId } }, body: { least, most } } as never)),
    approveShopTakeOutLimits: (entityId: string) =>
      sbg.request<unknown>((c) => c.POST('/v1/sbg/entities/{entityId}/shop-take-out/limits/approve' as never, { params: { path: { entityId } } } as never)),
    declineShopTakeOutLimits: (entityId: string) =>
      sbg.request<unknown>((c) => c.POST('/v1/sbg/entities/{entityId}/shop-take-out/limits/decline' as never, { params: { path: { entityId } } } as never)),
    /** 2026-12-16 (G-3) — this company's shops' take-outs still waiting to be paid, and why a run passed each by: staff who keep the money. */
    shopTakeOutsWaiting: (entityId: string) =>
      sbg.request<unknown>((c) => c.GET('/v1/sbg/entities/{entityId}/shop-take-outs' as never, { params: { path: { entityId } } } as never)),
    /** …and one put back into the shop's balance, with why: one person. */
    putBackShopTakeOut: (entityId: string, takeOutId: string, reason: string) =>
      sbg.request<unknown>((c) => c.POST('/v1/sbg/entities/{entityId}/shop-take-outs/{takeOutId}/put-back' as never, { params: { path: { entityId, takeOutId } }, body: { reason } } as never)),
    /** 2026-12-17 (y6) — the nights that brought shops' take-outs in line with their payouts, in the last week: in the reader's countries. */
    shopTakeOutsInLine: () => sbg.request<unknown>((c) => c.GET('/v1/sbg/shop-take-outs/brought-in-line' as never, {} as never)),
    /** 2026-12-23 — who we pay whose invoice lacks an address, or a word on its VAT number: in the reader's countries. */
    invoiceDetailsMissing: () => sbg.request<unknown>((c) => c.GET('/v1/sbg/invoice-details/missing' as never, {} as never)),
    takenAwayAdmins: (entityId: string, ask: { q?: string; limit: number; offset: number }) =>
      sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/admins/taken-away', { params: { path: { entityId }, query: pageQuery(ask) } })),

    /**
     * Give somebody a login for this company. The password comes back ONCE — the screen shows it in a
     * panel closed by hand, never a toast, because a toast takes the only copy away on a timer.
     */
    createAdmin: (entityId: string, body: { email: string; name: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/admins', { params: { path: { entityId } }, body })),

    /** Take a login away. The record is kept, so past changes still have a name on them. */
    revokeAdmin: (entityId: string, adminId: string) =>
      sbg.request((c) => c.DELETE('/v1/sbg/entities/{entityId}/admins/{adminId}', { params: { path: { entityId, adminId } } })),
    /** 2026-12-25 — a new link to somebody who has not chosen a password yet, to their own address. The one before stops working. */
    sendAdminLink: (entityId: string, adminId: string) =>
      sbg.request((c) => c.POST('/v1/sbg/entities/{entityId}/admins/{adminId}/password-link', { params: { path: { entityId, adminId } } })),
    /** Network staff, one account each. */
    staff: () => sbg.request((c) => c.GET('/v1/sbg/operators')),
    /** The setup key's way: made at once. Refused to anybody with an account of their own — they ask. */
    createStaff: (body: { email: string; name: string }) => sbg.request((c) => c.POST('/v1/sbg/operators', { body })),
    /** A member of staff asks for an account, with the roles it holds; a second approves it or declines it. */
    askStaff: (body: { email: string; name: string; /** 2027-01-01 — who they are and how we know them: the second person reads it. */ from?: string; roles: Array<'support' | 'vetting' | 'money' | 'admin' | 'languages'>; countries?: string[] }) => sbg.request((c) => c.POST('/v1/sbg/operators/proposals', { body })),
    /** 2026-11-01 — ask that a member of staff work in other countries; a second approves it, and they are signed out. */
    proposeStaffCountries: (operatorId: string, countries: string[]) =>
      sbg.request((c) => c.POST('/v1/sbg/operators/{operatorId}/countries', { params: { path: { operatorId } }, body: { countries } })),
    /** Round 38 — ask that a member of staff hold other roles; a second approves it, and they are signed out. */
    proposeStaffRoles: (operatorId: string, roles: Array<'support' | 'vetting' | 'money' | 'admin' | 'languages'>) =>
      sbg.request((c) => c.POST('/v1/sbg/operators/{operatorId}/roles', { params: { path: { operatorId } }, body: { roles } })),
    approveStaff: (proposalId: string) => sbg.request((c) => c.POST('/v1/sbg/operators/proposals/{proposalId}/approve', { params: { path: { proposalId } } })),
    declineStaff: (proposalId: string, reason?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/operators/proposals/{proposalId}/decline', { params: { path: { proposalId } }, body: reason ? { reason } : {} })),
    revokeStaff: (operatorId: string) => sbg.request((c) => c.DELETE('/v1/sbg/operators/{operatorId}', { params: { path: { operatorId } } })),

    /**
     * FP4 — the papers only network staff can put right: couriers without a fleet, vehicles without an
     * owner, what the fleets are handling themselves, and when the six-hourly check last ran.
     */
    /** CL4 — every fleet's record, with the reasons and driver names the public page does not carry. */
    movers: () => sbg.request((c) => c.GET('/v1/sbg/fleet/movers', {})),

    papersReport: () => sbg.request((c) => c.GET('/v1/sbg/fleet/papers', {})),
    /** Run the papers check now rather than waiting for the clock. */
    papersSweep: () => sbg.request((c) => c.POST('/v1/sbg/fleet/papers/sweep', {})),
    /** Record a courier's renewed licence — the new date is the whole of the renewal. */
    renewLicence: (did: string, body: { number?: string; expiresAt: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/fleet/drivers/{did}/licence', { params: { path: { did } }, body: body as never })),
    /** A courier's own insurance cover, read off the policy they sent (2026-10-28); or the policy refused, with the reason. */
    recordCourierCover: (did: string, body: { expiresAt: string; policy?: string; covers?: 'goods_in_transit' | 'carrier_liability' | 'both'; limit?: number; currency?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/fleet/drivers/{did}/cover/record', { params: { path: { did } }, body: body as never })),
    refuseCourierCover: (did: string, body: { reason: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/fleet/drivers/{did}/cover/refuse', { params: { path: { did } }, body: body as never })),
    /** The renewed card a courier sent is not accepted — with the reason they are shown. */
    refuseLicenceRenewal: (did: string, body: { reason: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/fleet/drivers/{did}/licence-renewal/refuse', { params: { path: { did } }, body: body as never })),
    /** How to reach ONE courier without a fleet — a receipted reveal from the identity vault, per look. */
    courierContact: (did: string) => sbg.request((c) => c.GET('/v1/sbg/fleet/papers/couriers/{did}/contact', { params: { path: { did } } })),
    /** Record a fleetless vehicle's papers (YYYY-MM-DD dates). */
    setVehicleDocuments: (vehicleId: string, documents: { insuranceRef?: string; insuranceExpiresAt?: string; inspectionRef?: string; inspectionExpiresAt?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/vehicles/{id}/documents', { params: { path: { id: vehicleId } }, body: documents as never })),

    /**
     * What a rate change actually DID — the shipments either side of it, as a timeline of spells.
     *
     * The half of "how are we doing" that is not arithmetic. What a rate earned per shipment anybody can
     * work out; what it did to the NUMBER of shipments can only be observed.
     */
    rateImpact: (entityId: string) => sbg.request((c) => c.GET('/v1/sbg/entities/{entityId}/rate-impact', { params: { path: { entityId } } })),
  };
}

export type OperatorApi = ReturnType<typeof createOperatorApi>;
