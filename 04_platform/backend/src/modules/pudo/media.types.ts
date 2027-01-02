import { UPLOAD_LIMITS } from '../../foundation/media/upload-limits';

// Media (S26) — real image UPLOAD + retention. Every "photo" in the system was a filename ref; now the
// bytes live in a BlobStore behind a MediaRef, and every ref lands in a retention BIN so nothing is kept
// forever. The nuance that makes retention correct: the TTL clock starts at a LIFECYCLE event (a parcel
// reaching a terminal state, a dispute resolving, an account/vehicle closing), not at upload time.

/** Every media kind, as a runtime tuple so the upload DTO can validate against it (single source). */
export const MEDIA_KINDS = [
  'dropoff', // agent drop-off proof
  'pod', // proof of delivery (agent delivered photo OR the receiver's own)
  'dispute', // dispute evidence photo
  'content', // vendor's photo of the order contents at mint
  'vehicle', // fleet vehicle body photo
  'trailer', // coupled trailer photo
  'registration', // vehicle registration papers
  'kyc_id', // account KYC — id document
  'kyc_licence', // account KYC — a trading, operator's or tool licence (a company's or a site's, never a person's)
  /**
   * 2026-12-15 — A DRIVER'S (OR A COURIER'S) OWN DRIVING LICENCE. Its own kind, apart from a trading licence, because in many
   * countries a driving licence is a personal identity document: it carries a face, a name, a date of birth and a number. So it
   * is counted with the ID photos (MediaService.isIdDocument): staff never open it through the general media door, only through
   * the door of the record it was sent with, in that record's country, while it waits for their decision.
   */
  'driving_licence',
  /**
   * A carrier's goods-in-transit or liability INSURANCE certificate. Its own kind rather than a licence,
   * because it is not one — and a staff member opening "the licence" to check a policy number is exactly
   * the kind of mislabel a date gets misread under.
   */
  'kyc_insurance',
  /** A COMPANY's own papers, put on record when a fleet is set up: its certificate of registration, and proof of where it is. */
  'kyc_registration',
  'kyc_address',
  'shop', // a shop's or a hub's premises photo
  'avatar', // a person's profile picture (S29)
  'securement', // S33 — a driver's photo of a secured dedicated-freight load at pickup
  'inspection', // round 40 — one of the seven points of a container or closed body, photographed at pickup before a border
  'seal', // round 15 — a seal on a load: the shipper's three when it seals it, the driver's at pickup, a re-seal, a break
  'hazard', // a driver's photo of a road constraint — the bridge, the washout, or the road now clear
  /**
   * Y3 — the condition of a CONTAINER at a gate, photographed by a party to it.
   *
   * The driver's own evidence at the two gates is already taken: a securement photo at pickup and a
   * delivery photo at the depot, both demanded by the freight flow. This kind is for the accounts a PARTY
   * adds beside them — the importer who says the hole was there before, the agent who says it was not.
   */
  'interchange',
  /**
   * CL5 — a photograph of an OFFICIAL DOCUMENT somebody was asked for at a counter.
   *
   * The one kind of image on this network that two gates stand in front of: the country's, and the
   * person's. See FieldObservationService for both, and for why neither substitutes for the other.
   */
  'field_evidence',
  /**
   * A PERSON HOLDING THEIR OWN ID CARD, and the card close up — sent when two people say one national ID is
   * theirs (id-dispute.service.ts). Seen by the two members of staff who decide, and by nobody else.
   */
  'id_check',
  /**
   * A DEFECT ON A VEHICLE, photographed by whoever found it — the driver at the daily check, or later. The vehicle's
   * record, not the driver's: its owner sees it (through the upkeep routes, which ask the defect, not the photo), and
   * nobody deletes it while the vehicle is on the road. See vehicle-care.service.
   */
  'defect',
  /** The workshop's job card for a service or repair: the vehicle's record, like a defect's photo. */
  'job_card',
  /**
   * Round 18 — a business's GS1 LICENCE, photographed or a screenshot, sent when two businesses say one company prefix
   * is theirs (gs1-dispute.service.ts). Seen by the business that sent it and by staff; on the dispute clock.
   */
  'gs1_licence',
  /** Round 35 — what was found under the tamper protocol: the seal as it is, the cut wrap. On the unit's clock. */
  'tamper',
  /**
   * 2026-11-02 — a photo FILED to a load or a parcel from a conversation, as damage, a paper or proof (filed-photo.types.ts;
   * the owner: "Damage claims should be fingerprinted and just sharing blurs this"). Kept with the record's other proof,
   * and onto the dispute clock with them when a claim or a problem is reported.
   */
  'filed',
  /** 2026-11-18 — the goods' invoice or receipt, photographed at the counter for a parcel abroad: what its value is declared from (D11). */
  'invoice',
  /** 2026-12-24 — the packing list a sender already had, attached to its load, a PDF or a photo (own-packing-list.ts). Opened through the load. */
  'packing_list',
  /** 2026-12-30 — what somebody sells in a chat, on their order link (sale.service.ts): seen by whoever holds the link. */
  'goods',
  /** 2027-01-01 — what somebody stopped by staff sends with their answer (stop-desk.service.ts): the goods, the place, a paper. Opened through the stop. */
  'stop_answer',
  /**
   * 2027-01-02 — a picture of a payment that did not reach us, or came without a name: the message, or the paper receipt (own-receipt.types.ts). Sent
   * with the number on it, for whoever of us looks; proof of nothing by itself. Opened through whoever sent it.
   */
  'payment_picture',
] as const;

export type MediaKind = (typeof MEDIA_KINDS)[number];

/** What may be sent as a PAPER, a photo or a PDF (`POST sbg/media/paper`): a person's or a company's own, and premises. */
export const PAPER_UPLOADS = ['kyc_id', 'kyc_licence', 'shop', 'kyc_registration', 'kyc_address'] as const satisfies readonly MediaKind[];
export type PaperUpload = (typeof PAPER_UPLOADS)[number];

/** How long a photograph of somebody holding their ID is kept after the decision it was sent for. */
export const IDENTITY_CHECK_DAYS = 30;

export type RetentionClass = 'shipment-proof' | 'dispute-evidence' | 'account-doc' | 'vehicle-asset' | 'vehicle-record' | 'road-report' | 'field-evidence' | 'identity-check';
export type MediaStatus = 'active' | 'expired';

/** What a media item is attached to — drives who may see it and when its retention clock starts. */
export interface MediaLink {
  /** `fleet` — a fleet OPERATOR's own papers (its transport licence, its cover), sent from the fleet app. */
  type: 'parcel' | 'vehicle' | 'agent' | 'driver' | 'person' | 'freight' | 'constraint' | 'box' | 'fleet' | 'id-dispute' | 'gs1-dispute' | 'bag' | 'hub' | 'vendor' | 'stop' | 'payment';
  id: string;
}

export interface MediaRef {
  mediaId: string;
  ownerDid: string; // the actor that uploaded it — the primary (and, with ops, only) viewer
  kind: MediaKind;
  retentionClass: RetentionClass;
  contentType: string; // image/jpeg | image/png | image/webp
  size: number; // bytes of the full image
  sha256: string; // integrity + audit (and a hook for dedup later)
  hasThumb: boolean; // a '<mediaId>.thumb' blob exists for light grid rendering
  link?: MediaLink; // set when a domain object references the media
  createdAt: string;
  /** Undefined until a lifecycle event anchors the clock; once set, the sweeper deletes the bytes after it. */
  expiresAt?: string;
  status: MediaStatus; // 'expired' is a tombstone — the ref (audit line) survives, the bytes do not
}

/** The PII-free projection the media library (S27) and any list surface may see — never the sha256/owner. */
export interface MediaView {
  mediaId: string;
  kind: MediaKind;
  retentionClass: RetentionClass;
  contentType: string;
  hasThumb: boolean;
  link?: MediaLink;
  createdAt: string;
  expiresAt?: string;
  status: MediaStatus;
  /** 2026-11-04 — used by nothing yet: deleted at this moment unless it is sent with something first. */
  unusedUntil?: string;
}

/** How long each bin keeps bytes AFTER its clock starts. Nothing is kept forever. */
export const RETENTION_DAYS: Record<RetentionClass, number> = {
  'shipment-proof': 90, // after the parcel reaches a terminal state (Delivered / collected / Voided)
  'dispute-evidence': 180, // after the dispute is resolved
  'account-doc': 30, // grace after the account/entity is closed
  'vehicle-asset': 30, // grace after the vehicle is retired; user-managed while the vehicle is active
  // A vehicle's own history — a defect photographed — is evidence in an insurance claim or a damage dispute: kept for
  // as long as the vehicle is on the road, and half a year after it is retired. Not the uploader's to delete.
  'vehicle-record': 180,
  // A road hazard's photo is kept for as long as the hazard is on the map, and its clock starts only when
  // an operator CLEARS it — the one moment the evidence stops being live and starts being a record of a
  // decision somebody may have to review. Nothing here expires on a timer, because time passing is not
  // evidence that a bridge came down.
  'road-report': 180,
  /**
   * CL5 — AND THIS ONE'S CLOCK STARTS AT UPLOAD, which no other bin's does.
   *
   * Every other class waits for a lifecycle event because time passing is not evidence: a bridge does not
   * come back up because 180 days elapsed. A field observation has no such event. It is dated knowledge
   * that stays useful for years, and if its photograph waited for something to finish it would be kept
   * for ever — an accumulating archive of other people's customs paperwork, which is the precise thing
   * this slice exists to prevent.
   *
   * So the PHOTOGRAPH is corroboration with a short life and the OBSERVATION outlives it. Ninety days is
   * long enough for somebody reviewing a surprise at a border to look at what was actually handed over,
   * and short enough that we are not a document archive. When the bytes go the words remain, which is
   * the same shape as an operator stripping a photograph off by hand.
   */
  'field-evidence': 90,
  /**
   * A FACE AND A GOVERNMENT ID IN ONE PICTURE — the most sensitive thing this store holds, sent for one decision.
   * Its clock starts when that decision is made (and again if the decision is looked at in person), and it is
   * short: what stays afterwards is who decided, when and what they checked, never the pictures.
   */
  'identity-check': IDENTITY_CHECK_DAYS,
};

/** The bin a kind lands in. */
export const KIND_RETENTION: Record<MediaKind, RetentionClass> = {
  dropoff: 'shipment-proof',
  pod: 'shipment-proof',
  content: 'shipment-proof',
  dispute: 'dispute-evidence',
  vehicle: 'vehicle-asset',
  trailer: 'vehicle-asset',
  goods: 'vehicle-asset', // 2026-12-30 — the seller's own picture: goes with its link (MediaService.dropGoods), never proof of anything
  registration: 'vehicle-asset',
  kyc_id: 'account-doc',
  kyc_licence: 'account-doc',
  driving_licence: 'account-doc',
  kyc_insurance: 'account-doc',
  kyc_registration: 'account-doc',
  kyc_address: 'account-doc',
  shop: 'account-doc',
  avatar: 'account-doc', // kept while the account is active (linked to the person → never orphan-reaped)
  hazard: 'road-report',
  securement: 'shipment-proof', // S33 — proof of a secured load, kept 90d after the freight is delivered
  inspection: 'shipment-proof', // round 40 — kept with the load's other proof; onto the dispute clock with them if a claim is made
  seal: 'shipment-proof', // round 15 — kept with the load's other proof; onto the dispute clock with them if a claim is made
  // An argument about who put the hole in somebody else's container is a dispute about money, and its
  // evidence is kept on the dispute clock rather than the shipment one.
  interchange: 'dispute-evidence',
  field_evidence: 'field-evidence',
  id_check: 'identity-check',
  defect: 'vehicle-record',
  job_card: 'vehicle-record',
  gs1_licence: 'dispute-evidence',
  stop_answer: 'dispute-evidence', // 2027-01-01 — one side of a decision about somebody's work: kept while the stop runs, its clock from the day it is over
  payment_picture: 'dispute-evidence', // 2027-01-02 — its own clock from the day it is sent: as long as the number is looked for, or as the decision is kept (MediaService.keepPaymentPicture)
  tamper: 'shipment-proof', // round 35 — what was found under the tamper protocol, kept with the unit's other proof
  invoice: 'shipment-proof', // 2026-11-18 — the invoice a parcel abroad is declared from: kept with its other proof
  packing_list: 'shipment-proof', // 2026-12-24 — a paper that travelled with the load: kept with its photographs
  filed: 'shipment-proof', // 2026-11-02 — filed from a conversation: on the record's clock, moved to the dispute clock with the rest
};

/** Only real raster image types — no SVG (it can carry script), no arbitrary bytes. */
export const MEDIA_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

/** Server backstop — the client downscales to <200 KB; anything over this is rejected, not stored. */
export const MEDIA_MAX_BYTES = UPLOAD_LIMITS.photo;
