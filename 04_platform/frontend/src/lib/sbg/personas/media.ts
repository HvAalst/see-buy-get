import type { SbgClient } from '../client';

/** The media kinds the upload contract accepts (mirrors the backend UploadMediaDto enum). */
export type MediaKind =
  /** 2026-11-18 — the goods' invoice or receipt, for a parcel abroad (parcels across a border, step 2b). */
  | 'invoice'
  | 'dropoff'
  | 'pod'
  | 'dispute'
  | 'content'
  | 'vehicle'
  | 'trailer'
  | 'registration'
  | 'kyc_id'
  | 'kyc_licence' // a shop's trading licence, a fleet's operator's licence, a site's tool certificate — a company's, never a person's
  // 2026-12-15 — a driver's own driving licence: a personal ID in many countries, so staff open it only through its record's door.
  | 'driving_licence'
  | 'kyc_insurance' // a carrier's goods-in-transit / liability certificate — not a licence, and not filed as one
  | 'shop'
  | 'avatar'
  | 'securement' // S33 — a driver's photo of a secured dedicated-freight load at pickup
  | 'inspection' // round 40 — one point of the 7-point inspection of a container or closed body, before a border
  | 'seal' // round 15 — a seal on a load: the shipper's three, the driver's close-up at pickup, a re-seal, a break
  | 'hazard' // a driver's photo of a road constraint — the bridge, the washout, or the road now clear
  | 'defect' // a defect on a vehicle, found at the daily check or later — the vehicle's record
  | 'job_card' // a workshop's job card for a service or repair — the vehicle's record
  | 'goods' // 2026-12-30 — what a seller sells with an order link: the picture its buyers see
  | 'packing_list' // 2026-12-24 — the packing list a load's sender already had, attached to it
  | 'interchange' // Y3 — a party's photo of a CONTAINER's condition at a gate, beside the driver's own
  | 'tamper' // round 35 — what was found under the tamper protocol: the seal as it is, the cut wrap
  | 'stop_answer' // 2027-01-01 — with the answer of somebody staff stopped (shared/AnswerPhotos.tsx): the goods, the place, a paper
  | 'payment_picture' // 2027-01-02 — with the number on a receipt (shared/ReceiptSheet.tsx): the message or the paper of what they paid
  | 'gs1_licence' // round 18 — the GS1 licence a business, a forwarder's client or (round 29) a store sends in a prefix dispute
  // CL5 — a photograph of an OFFICIAL DOCUMENT, behind two gates: the country's and the person's.
  | 'field_evidence'
  // 2026-11-02 — a photo FILED to a load or a parcel from a chat, as damage, a paper or proof (shared/conversation/filedPhotoLogic.ts).
  | 'filed';

/**
 * Media facade (S26) — the operations any authenticated app shares for real image upload + display.
 * Upload sends a downscaled, EXIF-stripped data URL; fetch pulls the bytes back through the SAME auth
 * middleware (a media endpoint is owner-or-operator gated, so a plain <img src> with no bearer cannot
 * load it — hence a Blob fetch → object URL). Spread into each persona so every app can name it.
 */
export function createMediaApi(sbg: SbgClient) {
  return {
    /** Upload one prepared image (+ optional thumbnail). Returns { mediaId }. */
    uploadMedia: (kind: MediaKind, dataUrl: string, thumbDataUrl?: string) =>
      sbg.request((c) => c.POST('/v1/sbg/media', { body: { kind, dataUrl, ...(thumbDataUrl ? { thumbDataUrl } : {}) } })),

    /** 2026-11-03 — a person's ID or licence as a photo or a PDF, prepared by paperForUpload (shared/media.ts). */
    uploadPaper: (kind: 'kyc_id' | 'kyc_licence' | 'shop', dataUrl: string) => sbg.request((c) => c.POST('/v1/sbg/media/paper', { body: { kind, dataUrl } })),

    /**
     * The bytes for one media as a Blob (authenticated) — feed to URL.createObjectURL for an <img>.
     *
     * `variant: 'thumb'` asks for the stored thumbnail instead of the full image, and it is not a nicety:
     * a driver reading hazard photos is on a connection they pay for by the megabyte, so anything shown
     * in a list asks for the small one and only a deliberate tap pulls the full frame.
     */
    mediaBlob: (mediaId: string, variant?: 'full' | 'thumb') =>
      sbg.request((c) =>
        c.GET('/v1/sbg/media/{id}', { params: { path: { id: mediaId }, query: variant ? { variant } : {} }, parseAs: 'blob' } as never),
      ),

    /** The caller's own media — the media-library source. PII-free views. */
    myMedia: () => sbg.request((c) => c.GET('/v1/sbg/media', {})),

    /** Remove one of your own asset images early (evidence bins stay locked server-side). */
    deleteMedia: (mediaId: string) => sbg.request((c) => c.DELETE('/v1/sbg/media/{id}', { params: { path: { id: mediaId } } })),
  };
}
