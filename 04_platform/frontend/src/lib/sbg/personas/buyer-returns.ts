import type { SbgClient } from '../client';
import type { components } from '../schema';

/**
 * 2026-12-15 — A RETURN A BUYER ASKS FOR (backend buyer-return.controller.ts), at each of its doors: the buyer's in the Send app,
 * the store's in the Store app, the counter's in the Shop app, support's in the console. Each door answers its own caller only.
 */
export type BuyerReturnTerms = components['schemas']['BuyerReturnTerms'];
export type BuyerReturnView = components['schemas']['BuyerReturnView'];
export type StoreReturnRow = components['schemas']['StoreReturnRow'];
export type CounterReturnView = components['schemas']['CounterReturnView'];
export type CounterReturnDone = components['schemas']['CounterReturnDone'];
/** Support's row (its list answers `{ items }`, untyped in the contract): what backend buyer-return.types.ts StaffReturnRow says. */
export interface StaffReturnRow {
  returnId: string;
  parcelId: string;
  country: string;
  storeName: string;
  state: BuyerReturnView['state'];
  paidBy: BuyerReturnView['paidBy'];
  askedAt: string;
  reason: string;
  photoCount: number;
  /** 2026-12-16 — the buyer's photos still kept, each opened through support's own door to this return (operator `buyerReturnPhotoBlob`). */
  photoRefs?: string[];
  decidedAt?: string;
  declineReason?: string;
  codeUntil?: string;
  returnParcelId?: string;
  handedInAt?: string;
}

export function createBuyerReturnsApi(sbg: SbgClient) {
  return {
    /** The buyer: whether this collected parcel may be sent back, on what terms, and the return asked of it. */
    terms: (parcelId: string) => sbg.request((c) => c.GET('/v1/sbg/identity/parcels/{id}/return', { params: { path: { id: parcelId } } })),
    /** The buyer asks, with why and up to three of their own photos. */
    ask: (parcelId: string, body: { reason: string; photoRefs?: string[] }) => sbg.request((c) => c.POST('/v1/sbg/identity/parcels/{id}/return', { params: { path: { id: parcelId } }, body })),

    /** The store: the returns asked of it, those waiting for its answer first. */
    forStore: (vendorId: string) => sbg.request<{ items: StoreReturnRow[] }>((c) => c.GET('/v1/sbg/vendors/{id}/return-requests', { params: { path: { id: vendorId } } }) as never),
    accept: (vendorId: string, returnId: string, backTo?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/vendors/{id}/return-requests/{returnId}/accept', { params: { path: { id: vendorId, returnId } }, body: backTo ? { backTo } : {} })),
    decline: (vendorId: string, returnId: string, reason: string) =>
      sbg.request((c) => c.POST('/v1/sbg/vendors/{id}/return-requests/{returnId}/decline', { params: { path: { id: vendorId, returnId } }, body: { reason } })),
    /** One of the buyer's photos of a return asked of this store, as bytes. */
    photo: (vendorId: string, returnId: string, mediaId: string) =>
      sbg.request<Blob>((c) => c.GET('/v1/sbg/vendors/{id}/return-requests/{returnId}/photos/{mediaId}', { params: { path: { id: vendorId, returnId, mediaId } }, parseAs: 'blob' } as never)),

    /** The counter: what a code is, before anything is taken in. */
    atCounter: (did: string, code: string) => sbg.request((c) => c.GET('/v1/sbg/agents/{did}/buyer-returns/{code}', { params: { path: { did, code } } })),
    /** The counter takes it in, with its photo: made, billed and on the shelf. */
    takeIn: (did: string, code: string, photoRef: string, /** 2026-12-27 — paid by phone or QR code at this counter. */ paymentId?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/agents/{did}/buyer-returns/{code}/take-in', { params: { path: { did, code } }, body: { photoRef, ...(paymentId ? { paymentId } : {}) } })),

    /**
     * Support: every return and where it stands, each in its parcel's country. 2026-12-16 — a page at a time, searched on the server as
     * every list is; `state` for those in one state (the console counts those waiting for their store with it).
     */
    forStaff: (ask: { q?: string; limit: number; offset: number; state?: StaffReturnRow['state'] }) =>
      sbg.request<{ items: StaffReturnRow[]; total?: number }>(
        (c) => c.GET('/v1/sbg/buyer-returns', { params: { query: { ...(ask.q?.trim() ? { q: ask.q.trim() } : {}), limit: String(ask.limit), offset: String(ask.offset), ...(ask.state ? { state: ask.state } : {}) } } } as never) as never,
      ),
  };
}

export type BuyerReturnsApi = ReturnType<typeof createBuyerReturnsApi>;
