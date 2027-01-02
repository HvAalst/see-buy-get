import type { SbgClient } from '../client';

/**
 * What a receiver may say about a store — the catalogue, mirrored from the backend.
 *
 * Tags rather than free text, and POSITIVES ARE HALF OF IT: a scorecard made only of complaints is a
 * pillory, and "well packed" is real information a shopper wants. Ordered good-first so a screen that
 * renders them in order does not open with an accusation.
 */
export const MERCHANT_TAGS = ['WELL_PACKED', 'AS_DESCRIBED', 'SHIPPED_FAST', 'POOR_PACKAGING', 'WRONG_ITEM', 'MISSING_ITEM'] as const;
export type MerchantTag = (typeof MERCHANT_TAGS)[number];
export const POSITIVE_TAGS: ReadonlySet<string> = new Set(['WELL_PACKED', 'AS_DESCRIBED', 'SHIPPED_FAST']);
import { createMediaApi } from './media';
import { createFiscalApi } from './fiscal';

/** The person-facing roles a consumer may hold and switch into (mirrors backend PersonRole). */
export type PersonRole = 'consumer' | 'driver' | 'agent' | 'mdp' | 'fleet_manager' | 'vendor';

/**
 * Consumer persona facade (S20/S21) — the AUTHENTICATED half of the Send/Buy/Get consumer surface.
 * Every method carries the person's bearer (the seeded consumer session) and returns a Result, never
 * throws. These are the routes gated @Roles('consumer'); the pre-auth enroll/login/OTP calls are made
 * with publicRequest before any token exists (see the Send app's api.ts), not here.
 *
 * Responses are `{type:object}` in the contract, so the caller crosses the boundary with narrow<T>().
 */
export function createConsumerApi(sbg: SbgClient) {
  return {
    // S26: real image upload/fetch (the receiver's own PoD + dispute evidence).
    ...createMediaApi(sbg),
    // The tax invoice for a parcel they sent themselves (KRA eTIMS, Kenya only).
    ...createFiscalApi(sbg),

    /** The signed-in person + every role they hold (drives the role switcher). */
    me: () => sbg.request((c) => c.GET('/v1/sbg/identity/me')),
    /** 2026-11-13 — TEST MODE: the map as this account sees it — the public one, and a country being tested that lists it. */
    networkPointsMine: () => sbg.request((c) => c.GET('/v1/sbg/network/points/mine')),

    /** Set or change the 4-digit PIN. */
    setPin: (pin: string) => sbg.request((c) => c.POST('/v1/sbg/identity/pin', { body: { pin } })),

    /** Set the person's own display name and/or avatar mediaId (S29). Returns the updated self-view. */
    setProfile: (body: { displayName?: string; avatarMediaId?: string }) =>
      sbg.request((c) => c.PATCH('/v1/sbg/identity/profile', { body })),

    /** "Act as" a held role → a NEW actor token for that role (do not seed it into THIS session). */
    switchRole: (role: PersonRole) => sbg.request((c) => c.POST('/v1/sbg/identity/switch', { body: { role } })),

    /** The receiver/sender home: every parcel this person is a party to, sent + received (by phoneHash). */
    myParcels: () => sbg.request((c) => c.GET('/v1/sbg/identity/parcels')),

    /** PG3 — mint a peer send in-app (the identical genesis the vendor console gets): receiver + the two
     *  shops + REAL dims/weight (the size tier is derived server-side). Cash at the counter: the response
     *  carries the locked price + the label the sender shows at drop-off. */
    createParcel: (body: { receiverMobile: string; originPudoDid: string; destPudoDid: string; dimensionsCm: { l: number; w: number; h: number }; weightKg: number; fragile?: boolean; expectedTotal?: number; nothingForbidden: boolean }) =>
      sbg.request((c) => c.POST('/v1/sbg/identity/parcels', { body })),

    /** One parcel the person is a party to — the authenticated twin + status timeline (404 to a non-party). */
    parcel: (id: string) => sbg.request((c) => c.GET('/v1/sbg/identity/parcels/{id}', { params: { path: { id } } })),

    /** 2026-11-21 — a booking paid online when booked (the payments plan, 5a): whether it can be, the latest payment; and pay it now. */
    bookingPay: (id: string) => sbg.request((c) => c.GET('/v1/sbg/identity/parcels/{id}/pay', { params: { path: { id } } })),
    payBooking: (id: string) => sbg.request((c) => c.POST('/v1/sbg/identity/parcels/{id}/pay', { params: { path: { id } } })),
    /** 2026-12-22 — everything the person paid, newest first: the list and its receipts (the money audit). */
    myPayments: () => sbg.request((c) => c.GET('/v1/sbg/identity/payments')),
    /** 2026-11-21 — call off a booking before it is handed in (5c): paid online, the money goes back to the account that paid. */
    cancelBooking: (id: string) => sbg.request((c) => c.POST('/v1/sbg/identity/parcels/{id}/cancel', { params: { path: { id } } })),
    /** 2027-01-02 — its code was closed by too many wrong ones: a new one, for whoever reads it in the app. */
    newCode: (id: string) => sbg.request((c) => c.POST('/v1/sbg/identity/parcels/{id}/new-code', { params: { path: { id } } })),
    /** 2026-12-18 (L20) — nobody collected it: its sender says yes (brought back, paid as they collect it) or no to the offer. */
    answerReturnOffer: (id: string, accept: boolean) => sbg.request((c) => c.POST('/v1/sbg/identity/parcels/{id}/return-offer', { params: { path: { id } }, body: { accept } })),

    /** Attach the receiver's own delivered-state photo (proof of what they received). */
    pod: (id: string, photoRef: string) => sbg.request((c) => c.POST('/v1/sbg/identity/parcels/{id}/pod', { params: { path: { id } }, body: { photoRef } })),

    /** File a delivery dispute from the app (reason + delivered-state photo) → routed by origin. */
    dispute: (id: string, reason: string, photoRef: string) =>
      sbg.request((c) => c.POST('/v1/sbg/identity/parcels/{id}/dispute', { params: { path: { id } }, body: { reason, photoRef } })),

    /**
     * Answer the final notice — the four things a person can do about a closed collection window.
     *
     * Not a survey. Each choice does something, which is why it is a fixed list: "I am coming" buys more
     * time, "someone else will" opens a nomination, "I do not want it" gives up the claim, and "I never
     * ordered this" raises it with whoever sent it — which is emphatically NOT giving it up.
     */
    /** 2026-11-06 — its pickup shop closed: the receiver chooses one of the shops the driver with it picked. */
    /** 2026-11-13 — the sender's side, beside a weight a hub found (site tools, T2). */
    /** 2026-11-19 — a held parcel not paid in time: its sender names someone else there, or gives it up (D19). */
    abroadChoice: (id: string, body: { choice: 'someone_else'; receiverMobile: string } | { choice: 'give_up' }) =>
      sbg.request((c) => c.POST('/v1/sbg/identity/parcels/{id}/abroad-choice', { params: { path: { id } }, body })),
    weightAnswer: (id: string, text: string) => sbg.request((c) => c.POST('/v1/sbg/identity/parcels/{id}/weight-answer', { params: { path: { id } }, body: { text } })),
    choosePickupShop: (id: string, shopDid: string) => sbg.request((c) => c.POST('/v1/sbg/identity/parcels/{id}/pickup-shop', { params: { path: { id } }, body: { shopDid } })),

    respondToNotice: (id: string, choice: 'coming' | 'proxy' | 'relinquish' | 'not-mine', note?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/identity/parcels/{id}/collection-response', { params: { path: { id } }, body: { choice, note } })),

    /**
     * 2026-10-27 — their goods coming back from a hub, to their own door, paid first by mobile money: what it would be (with
     * a place, the most to allow suggested), asking M-Pesa for it, and giving it up.
     */
    doorPreview: (id: string, to?: { lat: number; lng: number }) =>
      sbg.request((c) => c.GET('/v1/sbg/identity/parcels/{id}/door', { params: { path: { id }, query: to ? { lat: String(to.lat), lng: String(to.lng) } : {} } })),
    door: (id: string, body: { lat: number; lng: number; label: string; maxSpend: number; phone: string }) =>
      sbg.request((c) => c.POST('/v1/sbg/identity/parcels/{id}/door', { params: { path: { id } }, body })),
    doorCancel: (id: string) => sbg.request((c) => c.POST('/v1/sbg/identity/parcels/{id}/door/cancel', { params: { path: { id } } })),
    /** Raise the most while no driver has taken it: M-Pesa asks for the difference (2026-10-27). */
    doorRaise: (id: string, maxSpend: number) => sbg.request((c) => c.POST('/v1/sbg/identity/parcels/{id}/door/raise', { params: { path: { id } }, body: { maxSpend } })),

    /** 2026-11-06 — what dropping a booked parcel off at another shop would do, and doing it at the price shown. */
    movePreview: (id: string, to: string) => sbg.request((c) => c.GET('/v1/sbg/identity/parcels/{id}/move', { params: { path: { id }, query: { to } } })),
    moveParcel: (id: string, to: string, expectedTotal: number) => sbg.request((c) => c.POST('/v1/sbg/identity/parcels/{id}/move', { params: { path: { id } }, body: { to, expectedTotal } })),

    /** Name somebody to collect instead. The code comes back HERE, because passing it on is the point. */
    nominateCollector: (id: string, name: string, phone?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/identity/parcels/{id}/nominate-collector', { params: { path: { id } }, body: { name, phone } })),

    /**
     * Rate the STORE this parcel came from — stars plus tags, never prose.
     *
     * Only the receiver, only once, only after delivery. That is what a public review site structurally
     * cannot do and we can, because we carried the thing being reviewed.
     */
    rateStore: (id: string, stars: number, tags: MerchantTag[]) =>
      sbg.request((c) => c.POST('/v1/sbg/identity/parcels/{id}/rate-store', { params: { path: { id } }, body: { stars, tags } })),

    /** Create (or return) the person's reusable invite link — the app turns the token into a share link (S24). */
    createInvite: (channels?: string[]) => sbg.request((c) => c.POST('/v1/sbg/identity/invites', { body: { channels } })),

    /** The person's sent invites + how many joined (the growth credit). */
    myInvites: () => sbg.request((c) => c.GET('/v1/sbg/identity/invites')),
  };
}

export type ConsumerApi = ReturnType<typeof createConsumerApi>;
