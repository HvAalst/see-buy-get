import type { SbgClient } from '../client';
import type { components } from '../schema';
import { createMediaApi } from './media';

/** 2026-12-25 — a thing a wall screen can be told to say the moment it happens (backend screen-notices.ts). */
type WallTopic = NonNullable<components['schemas']['ScreenThroughDto']['topics']>[number];

/**
 * MDP persona facade — the ONLY operations the sort-hub app can name. The floor loop from
 * Compendium Ch 17: drop a bag (empty it), sort each parcel (the system answers WHICH bag),
 * load a full bag onward (one scan moves everything inside), register fresh totes — plus
 * the hub's open-data sort fee. Every method returns a Result, never throws.
 */
export function createMdpApi(sbg: SbgClient) {
  return {
    // Round 35 — a photograph of a parcel found cut or opened (the tamper protocol), and nothing else at a hub yet.
    ...createMediaApi(sbg),

    /** Round 35 — a parcel standing at this hub found cut or opened: held here, SeeBuyGet operations told. */
    reportTamper: (mdpId: string, parcelId: string, body: { photoRefs: string[]; note?: string; observedAt?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/parcels/{parcelId}/tamper', { params: { path: { id: mdpId, parcelId } }, body })),

    /** All hubs — the app resolves its own by the signed-in DID. */
    mdps: () => sbg.request((c) => c.GET('/v1/sbg/mdps', {})),

    /**
     * 2026-12-08 — THE HUB'S FLOOR IN ONE READ (hub plan part 1): what waits to be sorted (all its numbers, in the order it
     * came), a page of the parcels standing here, and the bags here. It replaced reading the bags and every parcel at a hub on
     * the network.
     */
    floor: (mdpId: string, page?: { limit?: number; after?: string }) =>
      sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/floor', { params: { path: { id: mdpId }, query: { ...(page?.limit ? { limit: String(page.limit) } : {}), ...(page?.after ? { after: page.after } : {}) } } })),

    /** 2026-10-27 — the new label of a parcel its store called off here: printed, and put over the old one. */
    hubLabel: (mdpId: string, parcelId: string) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/parcels/{parcelId}/label', { params: { path: { id: mdpId, parcelId } } })),
    hubLabelZpl: (mdpId: string, parcelId: string) =>
      sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/parcels/{parcelId}/label.zpl', { params: { path: { id: mdpId, parcelId } }, parseAs: 'text' })),

    /** 2026-10-27 — the boxes called off here going to their store's door as a load, kept aside for that load's driver. */
    handovers: (mdpId: string) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/handovers', { params: { path: { id: mdpId } } })),
    /** …handed to that driver, their pass scanned at the counter. */
    handToDriver: (mdpId: string, parcelId: string, badge: string) =>
      sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/handovers/{parcelId}', { params: { path: { id: mdpId, parcelId } }, body: { badge } })),
    /** 2026-12-16 — closed boxes on their way here with a driver, and those kept here for disposal (E8). */
    closedBoxes: (mdpId: string) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/closed-boxes', { params: { path: { id: mdpId } } })),
    /** …one scanned in from the driver who brought it, and kept. */
    takeInClosedBox: (mdpId: string, code: string) => sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/closed-boxes/take-in', { params: { path: { id: mdpId } }, body: { code } })),

    /** A bus dropped a bag: empty it — its parcels join the sort queue, the tote frees up. */
    /** 2026-12-03 — its tag in front of the hub: its QR code as scanned, or its number with the check code. */
    dropBag: (mdpId: string, code: string, receipt?: { sealNumber?: string; photoRef: string; asClosed: boolean }, transfer?: { driverBadgeId?: string; exceptions?: Array<{ note: string; photoRef?: string }> }, proof?: { qr: string } | { check: string } | null) =>
      sbg.request((c) =>
        c.POST('/v1/sbg/mdps/{id}/drop-bag', {
          params: { path: { id: mdpId } },
          body: {
            code,
            ...(receipt ? { receipt } : {}),
            ...(transfer?.driverBadgeId ? { driverBadgeId: transfer.driverBadgeId } : {}),
            ...(transfer?.exceptions?.length ? { exceptions: transfer.exceptions } : {}),
            ...(proof && 'qr' in proof ? { bagQr: proof.qr } : {}),
            ...(proof && 'check' in proof ? { bagCheck: proof.check } : {}),
          },
        }),
      ),

    /** 2026-11-24 — the bags handed over here from another country: both parties, the seal, what was wrong, what went on. */
    transfers: (mdpId: string) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/transfers', { params: { path: { id: mdpId } } })),

    /** Round 36 — a bag as the hub may read it before receiving it: how it was closed, never its seal's number. */
    bag: (code: string) => sbg.request((c) => c.GET('/v1/sbg/totes/{code}', { params: { path: { code } } })),

    /** Round 36 — a bag closed for the road where it stands: its coded seal's number and a photograph, or a photograph. */
    closeBag: (code: string, body: { seal?: string; photoRef: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/totes/{code}/close', { params: { path: { code } }, body: { ...body, observedAt: new Date().toISOString() } })),

    /** Round 36 — a bag not as it was closed (the tamper protocol): held, operations told. */
    reportBagTamper: (code: string, body: { finding: 'seal_not_as_written' | 'seal_broken' | 'wrap_cut'; numberRead?: string; photoRefs: string[]; note?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/totes/{code}/tamper', { params: { path: { code } }, body: { ...body, observedAt: new Date().toISOString() } })),

    /**
     * Sort one parcel: the system answers the next destination + the bag to place it in. 2026-12-08 — `kept` (hub plan part 2): sorted with no signal from the kept table, into that bag or set
     * aside; the server checks it when it arrives and asks a move where it would put it elsewhere (kept on the phone till then).
     */
    sort: (mdpId: string, parcelId: string, kept?: { bag?: string }, put?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/sort', { params: { path: { id: mdpId } }, body: { parcelId, ...(kept ? { kept } : {}), ...(put ? { put } : {}) } })),
    /** 2026-12-08 — the hub's bags being checked in, and those checked in the last day (hub plan part 4, D4). */
    checkIns: (mdpId: string) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/check-ins', { params: { path: { id: mdpId } } })),
    /** …one parcel scanned out of a bag being checked in: on its list, scanned before, or not on its list. */
    checkInScan: (mdpId: string, code: string, parcelId: string) =>
      sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/check-ins/{code}/scan', { params: { path: { id: mdpId, code } }, body: { parcelId } })),
    /** …closed: what is listed and not found is recorded as not in the bag, and whoever closed the bag is told. */
    checkInClose: (mdpId: string, code: string) => sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/check-ins/{code}/close', { params: { path: { id: mdpId, code } } })),
    /** 2026-12-08 — the bags on their way to the hub, and who carries them (hub plan part 4). */
    coming: (mdpId: string) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/coming', { params: { path: { id: mdpId } } })),
    /** 2026-12-08 — the hub's sort table, kept on the phone to sort and receive with no signal (hub plan part 2). */
    sortTable: (mdpId: string) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/sort-table', { params: { path: { id: mdpId } } })),
    /** 2026-12-08 — the moves owed on the hub's floor, the same on every phone of the hub (hub plan part 2). */
    moves: (mdpId: string) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/moves', { params: { path: { id: mdpId } } })),
    /** …and one made: gone from every phone. Kept on the phone with no signal, and sent when it is back. */
    moveDone: (mdpId: string, moveId: string) => sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/moves/{moveId}/done', { params: { path: { id: mdpId, moveId } } })),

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

    /** Scan a full bag onto the bus — every parcel inside goes On_Bus in one move. */
    loadBag: (code: string, driverBadgeId: string) =>
      sbg.request((c) => c.POST('/v1/sbg/totes/{code}/load', { params: { path: { code } }, body: { driverBadgeId, observedAt: new Date().toISOString() } })),

    /** The hub's papers, from its own sign-in (the ISO 28000 check: "hubs are vetted"): each the id of a photograph it took. */
    sendPapers: (mdpId: string, body: { idCopyRef: string; licenceRef: string; photoRefs: string[] }) =>
      sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/papers', { params: { path: { id: mdpId } }, body })),

    /** Reading B — whether this hub takes stores' parcels in bulk, and when; and what is coming to it. */
    arrivals: (mdpId: string) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/arrivals', { params: { path: { id: mdpId } } })),

    /** The hub's own word that it takes stores' parcels in bulk — its days and hours, its doors — or no longer does. Its owner's. */
    setBulk: (mdpId: string, body: { open: boolean; hours?: Record<string, { open: string; close: string } | null> | null; doors?: number | null; fees?: Record<string, number | null> | null }) =>
      sbg.request((c) => c.PUT('/v1/sbg/mdps/{id}/bulk', { params: { path: { id: mdpId } }, body: body as never })),

    /** At the hub's door: the units that came, counted, and a line of the hub's words. */
    receiveArrival: (mdpId: string, arrivalId: string, body: { units: number; note?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/arrivals/{arrivalId}/receive', { params: { path: { id: mdpId, arrivalId } }, body })),

    /** D11 — the store's empties counted out at the door, to whoever brought them. */
    emptiesBack: (mdpId: string, arrivalId: string, units: number) =>
      sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/arrivals/{arrivalId}/empties', { params: { path: { id: mdpId, arrivalId } }, body: { units } })),

    /** One parcel scanned off the units, by its label: the hub answers for it from here. */
    scanArrival: (mdpId: string, arrivalId: string, code: string) =>
      sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/arrivals/{arrivalId}/scan', { params: { path: { id: mdpId, arrivalId } }, body: { code } })),

    /** Scanning finished: what was booked and not scanned did not come — still the store's, which is told. */
    finishArrival: (mdpId: string, arrivalId: string) =>
      sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/arrivals/{arrivalId}/finish', { params: { path: { id: mdpId, arrivalId } } })),

    /** Its day is over on the hub's clock and nothing came: the hub says so, and the store is told. */
    missedArrival: (mdpId: string, arrivalId: string) =>
      sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/arrivals/{arrivalId}/missed', { params: { path: { id: mdpId, arrivalId } } })),

    /** The hub's opening hours and how to reach it: its own entry, and whether it is open now on its clock. */
    contact: (mdpId: string) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/contact', { params: { path: { id: mdpId } } })),

    /** Its owner writes it — a merge: a field left out stays, an empty one goes, hours sent as null go. */
    setContact: (mdpId: string, body: { openingHours?: Record<string, { open: string; close: string } | null> | null; phone?: string; phoneAlt?: string; askFor?: string; gate?: string; email?: string; publish?: boolean }) =>
      sbg.request((c) => c.PUT('/v1/sbg/mdps/{id}/contact', { params: { path: { id: mdpId } }, body: body as never })),

    /** 2026-12-24 — today's closing time moved later by a step (30, 60 or 120 minutes), or back to the usual one (0): its owner's and a supervisor's. */
    openLonger: (mdpId: string, minutes: 0 | 30 | 60 | 120) =>
      sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/open-longer', { params: { path: { id: mdpId } }, body: { minutes } })),

    /**
     * 2026-11-02 — what its floor holds against its space (the owner: "shouldn't a hub also declare its space?"): bags
     * waiting to be sorted and going out, of its places; parcels sorted today, of its day's. Its people read it too.
     */
    space: (mdpId: string) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/space', { params: { path: { id: mdpId } } })),
    /** 2026-11-13 — a parcel weighed on the hub's floor (site tools, T2): kept against it, its sender told, where it differs. */
    weigh: (mdpId: string, parcelId: string, kg: number) => sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/parcels/{parcelId}/weight', { params: { path: { id: mdpId, parcelId } }, body: { kg } })),
    /** 2026-11-18 — parcels abroad at this hub (parcels across a border, step 2c): to hand to a carrier, coming, under customs control. */
    abroad: (mdpId: string) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/abroad', { params: { path: { id: mdpId } } })),
    handAbroad: (mdpId: string, parcelIds: string[], reference: string) => sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/abroad/hand', { params: { path: { id: mdpId } }, body: { parcelIds, reference } })),
    receiveAbroad: (mdpId: string, parcelId: string) => sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/abroad/{parcelId}/receive', { params: { path: { id: mdpId, parcelId } } })),
    /** 2026-11-19 — a parcel its sender gave up, handed to customs to dispose of (D19). */
    disposeAbroad: (mdpId: string, parcelId: string) => sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/abroad/{parcelId}/dispose', { params: { path: { id: mdpId, parcelId } } })),
    /** 2026-11-19 — a held parcel's duty paid to the clearing agent, and customs released it (step 3). */
    paidAbroad: (mdpId: string, parcelId: string) => sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/abroad/{parcelId}/paid', { params: { path: { id: mdpId, parcelId } } })),
    customsAbroad: (mdpId: string, parcelId: string, body: { outcome: 'released' | 'held'; amount?: number; reference?: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/abroad/{parcelId}/customs', { params: { path: { id: mdpId, parcelId } }, body })),
    /** 2026-11-13 — the hub's tools (site-tools): what it said, and what that lets it take; and its owner says them. */
    tools: (mdpId: string) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/tools', { params: { path: { id: mdpId } } })),
    setTools: (mdpId: string, body: unknown) => sbg.request((c) => c.PUT('/v1/sbg/mdps/{id}/tools', { params: { path: { id: mdpId } }, body: body as never })),

    /** Its owner says how many bags its floor holds at once and how many parcels it sorts in a day. */
    setSpace: (mdpId: string, body: { bagPlaces: number; sortPerDay: number }) =>
      sbg.request((c) => c.PUT('/v1/sbg/mdps/{id}/space', { params: { path: { id: mdpId } }, body })),

    /** 2026-11-12 — its place on the road: a stop and its neighbours, or the stop that carries it (the road map of hubs). */
    road: (mdpId: string) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/road', { params: { path: { id: mdpId } } })),
    /** 2026-11-11 — the hub is down: why, and until when if it knows. Nothing is sent to it from then. */
    hubDown: (mdpId: string, body: { reason: 'power' | 'flood' | 'security' | 'no_staff' | 'authority' | 'other'; note?: string; until: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/down', { params: { path: { id: mdpId } }, body })),
    /** …and open again. */
    hubUp: (mdpId: string) => sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/up', { params: { path: { id: mdpId } }, body: {} })),
    /** 2026-11-11 — the hub's word on its reopening: a new time, or that it opens at the time it gave (or now, that time past). */
    hubReopening: (mdpId: string, body: { until?: string }) => sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/down/reopening', { params: { path: { id: mdpId } }, body })),
    /** …and whether drivers may come for the bags standing in it while it is down. */
    hubCollect: (mdpId: string, collectable: boolean) => sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/down/collect', { params: { path: { id: mdpId } }, body: { collectable } })),

    /** 2026-11-09 — what the hub does: sort only, or sort and hand out at its counter (a shop worked in the Shop app). */
    counter: (mdpId: string) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/counter', { params: { path: { id: mdpId } } })),

    /** Its owner chooses: sort only, or sort and hand out — the first time with the counter's shelf and fee. */
    setCounter: (mdpId: string, body: { mode: 'sort' | 'sort_and_hand_out'; rows?: number; cols?: number; pricePerParcel?: number }) =>
      sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/counter', { params: { path: { id: mdpId } }, body })),

    /** 2026-11-09 — the zones it serves (a net of hubs): the one it stands in, those it added, and zones near it to add. */
    zonesServed: (mdpId: string) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/zones-served', { params: { path: { id: mdpId } } })),

    /** Its owner adds a zone near it, or stops serving one. */
    serveZone: (mdpId: string, code: string, serve: boolean) =>
      sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/zones-served/{code}', { params: { path: { id: mdpId, code } }, body: { serve } })),

    /** What the hub moves bags on between hubs (D11): its kinds, each with what it holds, worked out by the server. */
    carriers: (mdpId: string) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/carriers', { params: { path: { id: mdpId } } })),
    /** 2026-12-08 — its next stops, each with the bay its bags stand in (hub plan part 1). */
    bays: (mdpId: string) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/bays', { params: { path: { id: mdpId } } })),
    /** …and its owner names one: an empty name takes it away. */
    setBay: (mdpId: string, nextStopId: string, name: string) => sbg.request((c) => c.PUT('/v1/sbg/mdps/{id}/bays', { params: { path: { id: mdpId } }, body: { nextStopId, name } })),
    /** 2026-12-08 — its cut-off times by next stop and weekday, on its own clock (hub plan part 5, D9). */
    cutOffs: (mdpId: string) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/cut-offs', { params: { path: { id: mdpId } } })),
    /** …and its owner says one stop's week, whole: a day left empty has none. */
    setCutOffs: (mdpId: string, nextStopId: string, days: components['schemas']['CutOffDaysDto']) =>
      sbg.request((c) => c.PUT('/v1/sbg/mdps/{id}/cut-offs', { params: { path: { id: mdpId } }, body: { nextStopId, days } })),
    /** 2026-12-10 — the clock it keeps, chosen by its owner from its country's (where that country keeps several): answered with its cut-offs. */
    setHubClock: (mdpId: string, timeZone: string) => sbg.request((c) => c.PUT('/v1/sbg/mdps/{id}/clock', { params: { path: { id: mdpId } }, body: { timeZone } })),
    /** 2026-12-08 — its load-out lists of the last day (hub plan part 5). */
    loadOuts: (mdpId: string) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/load-outs', { params: { path: { id: mdpId } } })),
    /** …and a load finished: the bags just loaded onto one vehicle, kept as its list and sent to its driver to confirm. */
    finishLoadOut: (mdpId: string, codes: string[]) => sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/load-outs', { params: { path: { id: mdpId } }, body: { codes } })),
    /** 2026-12-08 — what needs attention at it, each row with the act that clears it (hub plan part 6). */
    attention: (mdpId: string) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/attention', { params: { path: { id: mdpId } } })),
    /** …and a short or extra parcel of a checked-in bag said seen to by one of its people: the list as it is then. */
    attentionSeen: (mdpId: string, checkInId: string, parcelId: string) => sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/attention/seen', { params: { path: { id: mdpId } }, body: { checkInId, parcelId } })),
    /** 2026-12-08 — who did how much on its floor on a day, per person (hub plan part 7, D8): everybody's, or the reader's own. */
    peopleCounts: (mdpId: string, day?: string) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/people-counts', { params: { path: { id: mdpId }, ...(day ? { query: { day } } : {}) } })),
    /** 2026-12-14 — what the hub was paid, this week and last, per kind of work: read from its company's books (its owner's). */
    earnings: (mdpId: string) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/earnings', { params: { path: { id: mdpId } } })),
    /** …and the list behind one line of it, a page at a time, newest first. */
    earningsLines: (mdpId: string, week: 'this' | 'last', kind: 'sort' | 'pass_on' | 'receiving', offset = 0) =>
      sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/earnings/lines', { params: { path: { id: mdpId }, query: { week, kind, offset: String(offset), limit: '20' } } })),
    /** 2026-12-22 — every payment to the hub, newest first, a page at a time (money slice 2; shared/PaymentsToYou). */
    payouts: (mdpId: string, offset = 0) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/payouts', { params: { path: { id: mdpId }, query: { offset: String(offset), limit: '20' } } })),
    /** 2026-12-09 — who is signed in on this phone as it stands now: the hub's owner, or one of its people in their role (weakness A). */
    me: () => sbg.request((c) => c.GET('/v1/sbg/hub/me')),
    /** 2026-12-08 — its level (hub plan part 3): thin, standard or sort centre, worked out from what it says and its people. */
    level: (mdpId: string) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/level', { params: { path: { id: mdpId } } })),
    /** …and its owner says its doors and how big its bags are, within what its country allows. */
    /** 2026-12-08 — …and switches on, below a sort centre, checking each bag in and confirming each sort (hub plan part 4). */
    setLevel: (mdpId: string, doors: number, bagUnits: number, checks?: { checkIn?: boolean; putToBag?: boolean }) =>
      sbg.request((c) => c.PUT('/v1/sbg/mdps/{id}/level', { params: { path: { id: mdpId } }, body: { doors, bagUnits, ...(checks ?? {}) } })),

    /** Its owner writes the list, whole: a kind with its id is that kind changed, one without is new, one left out is off. */
    setCarriers: (mdpId: string, carriers: components['schemas']['HubCarrierInput'][]) =>
      sbg.request((c) => c.PUT('/v1/sbg/mdps/{id}/carriers', { params: { path: { id: mdpId } }, body: { carriers } })),

    /** D11 — its carriers on the move: its own, away; other hubs', come to it. */
    carrierMoves: (mdpId: string) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/carrier-moves', { params: { path: { id: mdpId } } })),

    /** Carriers go with a driver (the pass scanned) to another hub, and how they come back. */
    sendCarriers: (mdpId: string, body: components['schemas']['SendCarriersDto']) => sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/carrier-moves', { params: { path: { id: mdpId } }, body })),

    /** The other hub did what was said: counted out to the driver (how many), taken in as left, or kept aside. */
    carriersDone: (mdpId: string, moveId: string, count?: number) =>
      sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/carrier-moves/{moveId}/done', { params: { path: { id: mdpId, moveId } }, body: count != null ? { count } : {} })),

    /** The owner posts the return job for its carriers kept aside at another hub: what they weigh together. */
    carrierReturnJob: (mdpId: string, moveId: string, weightKg: number) =>
      sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/carrier-moves/{moveId}/return-job', { params: { path: { id: mdpId, moveId } }, body: { weightKg } })),

    /** Register a fresh laminated tote into this hub's pool. */
    newTote: (mdpId: string) => sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/totes', { params: { path: { id: mdpId } } })),

    /** 2026-11-09 — a bag's tag to print: our QR, its code, and its GRAI once SeeBuyGet's GS1 prefix is set. */
    bagTag: (code: string) => sbg.request((c) => c.GET('/v1/sbg/totes/{code}/tag', { params: { path: { code } } })),
    /** 2026-12-09 — the tags of bags standing at this hub, in one read (weakness A2): those not standing here are named in `notHere`. */
    bagTags: (mdpId: string, codes: string[]) => sbg.request((c) => c.GET('/v1/sbg/mdps/{id}/bag-tags', { params: { path: { id: mdpId }, query: { codes: codes.join(',') } } })),
    /** 2026-12-09 — its wall screens (weakness A2): those paired now and those taken off, with who did it. Its owner or a supervisor. */
    wallScreens: () => sbg.request((c) => c.GET('/v1/sbg/hub/wall-screens')),
    /** …the one whose code was scanned or typed (seebuyget.com/tv shows it, 2026-12-24), connected under the name it is known by… */
    connectWallScreen: (code: string, name: string) => sbg.request((c) => c.POST('/v1/sbg/hub/wall-screens', { body: { code, name } })),
    /** …and one taken off: its board and live view end at once. */
    removeWallScreen: (screenId: string) => sbg.request((c) => c.POST('/v1/sbg/hub/wall-screens/{screenId}/remove', { params: { path: { screenId } } })),
    /** 2026-12-25 — what one wall screen says the moment it happens: the ticked topics of the hub's bell, and its sound. */
    setWallThrough: (screenId: string, body: { topics: WallTopic[]; sound: boolean }) => sbg.request((c) => c.PUT('/v1/sbg/hub/wall-screens/{screenId}/through', { params: { path: { screenId } }, body })),
    /** 2026-12-10 — the hour of its clock its wall screens take a new version, set by its owner; null: the quiet hour, found by itself. */
    setWallReloadHour: (hour: number | null) => sbg.request((c) => c.PUT('/v1/sbg/hub/wall-screens/reload-hour', { body: hour === null ? {} : { hour } })),
    /** 2026-12-03 — a new tag for a bag at this hub: the one printed before stops working. */
    renewBagTag: (code: string) => sbg.request((c) => c.POST('/v1/sbg/totes/{code}/sticker/renew', { params: { path: { code } } })),
    /** 2026-12-03 — a bag at this hub: its QR code and check code, and whether five wrong check codes closed typing it. */
    bagSticker: (code: string) => sbg.request((c) => c.GET('/v1/sbg/totes/{code}/sticker', { params: { path: { code } } })),

    /** Publish this hub's per-parcel sort fee (open data). */
    setPrice: (mdpId: string, price: number, passOnFee?: number) =>
      sbg.request((c) => c.PATCH('/v1/sbg/mdps/{id}/pricing', { params: { path: { id: mdpId } }, body: { price, ...(passOnFee !== undefined ? { passOnFee } : {}) } })),

    /** 2026-12-09 — the hub takes a new name (hubs as shops): once every 30 days; the old one finds it for 90; its counter follows. */
    renameHub: (mdpId: string, name: string) => sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/name', { params: { path: { id: mdpId } }, body: { name } })),

    /** 2026-12-09 (w6-hub round 2) — the hub drops its own pin: where it is from now on; approval waits for it after an address sign-up. */
    setLocation: (mdpId: string, lat: number, lng: number) => sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/location', { params: { path: { id: mdpId } }, body: { lat, lng } })),

    /** 2026-12-10 (w6-hub round 3) — the hub's new address: placed again by the address search, or refused NOT_FOUND; its counter follows. */
    /** 2026-12-13 — with the town it stands in, when changed (said with its name on a parcel's way); kept as it was when not sent. */
    setAddress: (mdpId: string, physicalAddress: string, town?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/mdps/{id}/address', { params: { path: { id: mdpId } }, body: { physicalAddress, ...(town !== undefined ? { town } : {}) } })),

    /** Nearby hubs' sort fees — the benchmark this hub prices against. */
    ratesNear: (at?: { lat: number; lng: number }) =>
      sbg.request((c) =>
        c.GET('/v1/sbg/pricing/near', { params: { query: { type: 'mdp', ...(at ? { lat: String(at.lat), lng: String(at.lng) } : {}) } } }),
      ),
  };
}

export type MdpApi = ReturnType<typeof createMdpApi>;
