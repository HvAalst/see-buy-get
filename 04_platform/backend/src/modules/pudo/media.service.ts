import { Injectable, Logger, OnApplicationBootstrap, OnModuleDestroy } from '@nestjs/common';
import { createHash, randomBytes } from 'crypto';
import { BlobStore, FsBlobStore } from '../../foundation/media/blob-store';
import { decodeImage } from '../../foundation/media/decode-image';
import { decodeDocument } from '../../foundation/media/decode-document';

/** The small copy of a PDF: a page with the word PDF on it. Ours, fixed, and with nothing in it that runs. */
const PDF_TILE = Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" width="112" height="112" viewBox="0 0 112 112"><rect width="112" height="112" fill="#eef1f6"/><path d="M32 18h34l16 16v60H32z" fill="#fff" stroke="#7a8599" stroke-width="3"/><text x="56" y="74" font-family="Arial,sans-serif" font-size="18" font-weight="700" text-anchor="middle" fill="#c0392b">PDF</text></svg>',
);
import { UPLOAD_LIMITS } from '../../foundation/media/upload-limits';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { areSealedBytes, openBytes, sealBytes, sealing } from '../../foundation/store/record-seal';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import {
  KIND_RETENTION,
  MEDIA_CONTENT_TYPES,
  MEDIA_MAX_BYTES,
  MediaKind,
  MediaLink,
  MediaRef,
  MediaView,
  RETENTION_DAYS,
  RetentionClass,
  PaperUpload,
} from './media.types';

const DAY_MS = 24 * 60 * 60 * 1000;
const SWEEP_MS = Number(process.env.GLOS_MEDIA_SWEEP_MS ?? 60 * 60 * 1000); // hourly
// An upload that never reaches a lifecycle event (abandoned capture) is reaped after this grace so
// orphans cannot accumulate forever — long enough that a slow form is never caught mid-fill.
const ORPHAN_GRACE_MS = Number(process.env.GLOS_MEDIA_ORPHAN_GRACE_MS ?? 48 * 60 * 60 * 1000);

/**
 * MediaService (S26) — real image upload + retention. Bytes go to a BlobStore; the core keeps a MediaRef
 * per image and a retention BIN per kind, so nothing is hoarded. Access is deliberately narrow: the
 * generic media endpoints serve the OWNER (or an operator); a counterparty who is allowed to see an
 * image (e.g. the receiver's own PoD) uploaded it themselves, so the owner check already covers them —
 * this keeps MediaService a leaf with no dependency on ParcelService/VehicleService (no DI cycle), while
 * the free-text/PII discipline from S25 holds (the list projection never leaks owner/sha256).
 *
 * The ONE exception is a posted road-hazard photo, readable by any authenticated peer — see peerViewable,
 * which carries the argument. It is decided on the REF ALONE for the reason above: the moment this gate
 * has to ask another service what a caller may see, MediaService stops being a leaf.
 */
@Injectable()
export class MediaService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(MediaService.name);
  private readonly refs = new PersistentMap<string, MediaRef>('media');
  // The byte-storage seam: FS under the sandbox (in-memory under Jest / GLOS_PERSIST=off). A prod S3/GCS/R2
  // impl of BlobStore slots in here without touching a caller. Not a DI dependency (interface = no token).
  private readonly blobs: BlobStore = new FsBlobStore();
  private sweeper?: NodeJS.Timeout;

  onApplicationBootstrap(): void {
    this.sweep(); // clear anything already past its window on boot
    for (const ref of this.refs.values()) this.lockIdPhoto(ref); // one that stood on the disk readable from before
    this.sweeper = setInterval(() => this.sweep(), SWEEP_MS);
    this.sweeper.unref?.(); // never hold the process open for the sweep
  }

  onModuleDestroy(): void {
    if (this.sweeper) clearInterval(this.sweeper);
  }

  /** Store an uploaded image (a `data:<type>;base64,<...>` URL) + an optional thumbnail. Returns the id. */
  /** 2026-11-03 — a person's ID or licence, a photo or a PDF, up to a company paper's size (the owner: "photo or pdf for both docs"). */
  uploadPaper(input: { ownerDid: string; kind: PaperUpload; dataUrl: string }): { mediaId: string } {
    return this.upload({ ownerDid: input.ownerDid, kind: input.kind, dataUrl: input.dataUrl, document: true });
  }

  upload(input: { ownerDid: string; kind: MediaKind; dataUrl: string; thumbDataUrl?: string; document?: boolean }): { mediaId: string } {
    if (!input.ownerDid) throw refused('INVALID_INPUT', said('refuse.media.anOwnerIsRequiredTo'));
    // Decode + validate BOTH parts BEFORE writing any bytes: a bad thumb must not leave the full image
    // orphaned on disk with no MediaRef (invisible to the retention sweep — an unreclaimable leak).
    const { contentType, bytes } = input.document ? decodeDocument(input.dataUrl, UPLOAD_LIMITS.document) : this.decode(input.dataUrl);
    const thumb = input.thumbDataUrl ? this.decode(input.thumbDataUrl, { maxBytes: UPLOAD_LIMITS.photoThumb }) : undefined;

    const mediaId = `med_${randomBytes(12).toString('hex')}`;
    const locked = sealing() && MediaService.isIdDocument(input);
    const keep = (key: string, plain: Buffer): void => this.blobs.put(key, locked ? sealBytes(key, plain) : plain);
    keep(mediaId, bytes);
    if (thumb) keep(`${mediaId}.thumb`, thumb.bytes);

    const ref: MediaRef = {
      mediaId,
      ownerDid: input.ownerDid,
      kind: input.kind,
      retentionClass: KIND_RETENTION[input.kind],
      contentType,
      size: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'),
      hasThumb: Boolean(thumb),
      createdAt: new Date().toISOString(),
      status: 'active',
    };
    /*
     * CL5 — THE ONE BIN WHOSE CLOCK STARTS HERE.
     *
     * Every other class is anchored by a lifecycle event, because time passing is not evidence that
     * anything changed. A field observation has no such event — it is dated knowledge that stays useful
     * for years — so a photograph waiting for one would be kept for ever, and an archive of other
     * people's customs paperwork is the precise thing this slice exists to prevent.
     */
    if (ref.retentionClass === 'field-evidence') {
      ref.expiresAt = new Date(Date.parse(ref.createdAt) + RETENTION_DAYS['field-evidence'] * DAY_MS).toISOString();
    }
    this.refs.set(mediaId, ref);
    return { mediaId };
  }

  /** Round 30 — until when an upload nobody has used yet is kept: the orphan sweep reclaims it after that. */
  unusedUntil(mediaId: string): string | undefined {
    const ref = this.refs.get(mediaId);
    return ref ? new Date(Date.parse(ref.createdAt) + ORPHAN_GRACE_MS).toISOString() : undefined;
  }

  /** The raw record (or undefined). Internal — never returned to a client as-is (use toView). */
  get(mediaId: string): MediaRef | undefined {
    return this.refs.get(mediaId);
  }

  /**
   * A PHOTOGRAPH OF A ROAD, which every driver about to run it may see. The one widening of the gate.
   *
   * The rest of this store is owner-or-operator because every counterparty allowed to see an image
   * uploaded it themselves. A crowd-sourced hazard map is the case that breaks the rule: the whole point
   * of the photograph is that the NEXT driver sees the bridge before they meet it, and a warning that
   * says "2 photos" and then refuses them is a warning nobody can check. Peer reporting that cannot be
   * read back is not peer sharing.
   *
   * TWO CONDITIONS, and both matter.
   *
   * `kind === 'hazard'` — never a KYC id, never a delivery photo, never a load. This is a list of one,
   * and it stays a list of one until somebody argues a second kind through on its own merits.
   *
   * `link.type === 'constraint'` — the ref must actually be ATTACHED to a report. An upload sitting in a
   * driver's camera roll on the way to a form is nobody else's yet, and the abandoned-capture case (a
   * driver who photographed the wrong thing and backed out) must not become readable because the bytes
   * happened to be tagged 'hazard' at upload. Posting it is the act that makes it public, and the link is
   * what records that act.
   *
   * WHAT THIS BUYS AN ATTACKER, stated plainly: an authenticated participant who knows a media id can now
   * read it if it is a posted hazard photo. Ids are 24 random hex, so knowing one means being told one,
   * and what they learn is a picture of a public road that is already described to them in words on the
   * same screen. In exchange, the route-constraint service now ADOPTS client-supplied photo refs instead
   * of blind-linking them — a caller can no longer relabel someone else's media as a hazard, which under
   * the old owner-only gate leaked nothing and under this one would have leaked everything.
   *
   * NOT status-gated on purpose. An expired ref falls through to `blob()`, which answers MEDIA_EXPIRED —
   * "this was kept for 180 days and then deleted" is a true answer, and 403 in its place would be a lie.
   */
  static peerViewable(ref: MediaRef): boolean {
    return ref.kind === 'hazard' && ref.link?.type === 'constraint';
  }

  /** May this caller fetch these bytes? Owner-or-operator, plus a posted hazard photo for any peer. */
  viewableBy(ref: MediaRef, callerDid: string, isOperator: boolean, callerPersonDid?: string): boolean {
    // 2026-11-12 — a person's own profile photo, from any of the apps they act in.
    const ownFace = Boolean(callerPersonDid) && ref.kind === 'avatar' && ref.ownerDid === callerPersonDid;
    return isOperator || ref.ownerDid === callerDid || ownFace || MediaService.peerViewable(ref);
  }

  /** The bytes for a media (or its thumbnail). Throws GONE once the retention sweep has removed them. */
  blob(mediaId: string, variant: 'full' | 'thumb' = 'full'): { bytes: Buffer; contentType: string } {
    const ref = this.refs.get(mediaId);
    if (!ref) throw refused('NOT_FOUND', said('refuse.media.noSuchMedia'));
    if (ref.status === 'expired') throw refused('MEDIA_EXPIRED', said('refuse.media.thisMediaHasPassedIts'));
    // A PDF has no small copy: the strip that shows papers is given a tile that says PDF, and the tap opens the PDF itself.
    if (variant === 'thumb' && !ref.hasThumb && ref.contentType === 'application/pdf') return { bytes: PDF_TILE, contentType: 'image/svg+xml' };
    const key = variant === 'thumb' && ref.hasThumb ? `${mediaId}.thumb` : mediaId;
    const bytes = this.blobs.get(key);
    if (!bytes) throw refused('NOT_FOUND', said('refuse.media.mediaBytesAreUnavailable'));
    return { bytes: openBytes(key, bytes), contentType: ref.contentType };
  }

  /**
   * 2026-12-31 — A PHOTO OF AN ID IS NOT READABLE ON THE DISK while it waits for our staff: a face, a name and a number in one picture.
   * Locked as it is uploaded; one that only turns out to be an ID when it is sent (a licence filed as a driver's own) is locked then.
   */
  private lockIdPhoto(ref: MediaRef): void {
    if (!sealing() || ref.status !== 'active' || !MediaService.isIdDocument(ref)) return;
    for (const key of [ref.mediaId, ...(ref.hasThumb ? [`${ref.mediaId}.thumb`] : [])]) {
      const bytes = this.blobs.get(key);
      if (bytes && !areSealedBytes(bytes)) this.blobs.put(key, sealBytes(key, bytes));
    }
  }

  /** The active media a given actor owns — the media-library (S27) source. PII-free projection. */
  listForOwner(ownerDid: string): MediaView[] {
    return [...this.refs.values()]
      .filter((r) => r.ownerDid === ownerDid && r.status === 'active')
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .map(MediaService.toView);
  }

  static toView(r: MediaRef): MediaView {
    return {
      mediaId: r.mediaId,
      kind: r.kind,
      retentionClass: r.retentionClass,
      contentType: r.contentType,
      hasThumb: r.hasThumb,
      link: r.link,
      createdAt: r.createdAt,
      expiresAt: r.expiresAt,
      status: r.status,
      // 2026-11-04 — an upload nobody has used yet, and until when it is kept before the sweep deletes it: so its owner's
      // app can say where a paper uploaded at sign-up went, and that it goes if it is never sent.
      ...(!r.link && r.status === 'active' ? { unusedUntil: new Date(Date.parse(r.createdAt) + ORPHAN_GRACE_MS).toISOString() } : {}),
    };
  }

  /**
   * Attach a media to the domain object that references it (best-effort: a no-op if the ref is a legacy
   * filename or an unknown id, so old flows and demo data never break). Re-derives the retention bin from
   * the kind so a mis-uploaded kind still lands in the right place.
   */
  /**
   * 2026-11-12 — A PROFILE PHOTO BECOMES THE PERSON'S: uploaded under the account they act as (a driver's, a shop's), it is
   * owned by the person once on their profile, so any of their apps sees it and a later replace purges it.
   */
  adoptAvatar(mediaId: string, personDid: string): void {
    const ref = this.refs.get(mediaId);
    if (!ref || ref.kind !== 'avatar') return;
    ref.ownerDid = personDid;
    this.refs.set(mediaId, ref);
  }

  link(mediaId: string | undefined, link: MediaLink, kind?: MediaKind): void {
    if (!mediaId) return;
    const ref = this.refs.get(mediaId);
    if (!ref) return;
    ref.link = link;
    if (kind) {
      ref.kind = kind;
      ref.retentionClass = KIND_RETENTION[kind];
      this.lockIdPhoto(ref);
    }
    this.refs.set(mediaId, ref);
  }

  /**
   * S33 — adopt a CLIENT-SUPPLIED photo as a domain object's proof: link it + set its kind, but ONLY when the
   * caller OWNS it and it is not already attached elsewhere. `link()` above is ownership/kind-blind for TRUSTED
   * internal refs; a mediaId a client hands us (a driver's securement id at pickup) must not be able to launder
   * another actor's media out of its retention bin, nor detach media already anchored to something else (S29).
   * Silently no-ops (never throws) when it cannot safely adopt — an unknown/legacy id, a ref that isn't the
   * caller's, or one linked elsewhere — so a fresh own upload links and anything dubious is simply left alone.
   */
  adopt(mediaId: string | undefined, ownerDid: string, link: MediaLink, kind: MediaKind): boolean {
    if (!mediaId || !this.mayAdopt(mediaId, ownerDid, link)) return false;
    const ref = this.refs.get(mediaId)!;
    ref.link = link;
    ref.kind = kind;
    ref.retentionClass = KIND_RETENTION[kind];
    this.lockIdPhoto(ref);
    this.refs.set(mediaId, ref);
    // TRUE means this media is now ours to serve. A caller that RECORDS a photo reference — a hazard
    // account, say — needs to know, or it writes down a citation to a photograph nobody can produce,
    // which is the same defect as a screen that says "2 photos" and shows none.
    return true;
  }

  /**
   * Round 30 — whether `adopt` would take this photo, asked BEFORE anything is written: one we hold, still kept, the
   * caller's own, and not already another object's evidence. With no `link` named, attached to anything is attached
   * elsewhere — what a new object, which has no id yet, must ask.
   */
  mayAdopt(mediaId: string | undefined, ownerDid: string, link?: MediaLink): boolean {
    if (!mediaId || !ownerDid) return false;
    const ref = this.refs.get(mediaId);
    if (!ref || ref.status !== 'active') return false;
    if (ref.ownerDid !== ownerDid) return false; // not the caller's — never launder another actor's media
    if (ref.link && (!link || ref.link.type !== link.type || ref.link.id !== link.id)) return false; // attached elsewhere
    return true;
  }

  /**
   * Round 31 — EVERY PHOTO IS ONE WE HOLD (the user: "Every photo is one we hold"; "Every party's evidence"). What a
   * claim or a dispute is read against is refused, by name and before anything is written, when it is a name, an id we
   * do not hold, somebody else's, or already another thing's evidence — so the person takes it again while they still
   * can, rather than the record citing a photograph nobody can produce. `adopt` then keeps it with that thing.
   */
  requireHeld(mediaId: string | undefined, ownerDid: string | undefined, link: MediaLink, field = 'photoRef'): void {
    if (!this.mayAdopt(mediaId, ownerDid ?? '', link)) {
      throw refused('PHOTO_REQUIRED', said('refuse.media.weDoNotHoldThat'), { field });
    }
  }

  /** Parcel reached a terminal state → start the 90-day clock on its shipment-proof media. Idempotent. */
  anchorParcelTerminal(parcelId: string, at: Date = new Date()): void {
    this.anchorLink('parcel', parcelId, 'shipment-proof', at);
  }

  /** Vehicle retired → start the grace clock on its asset media (so retired-fleet photos don't linger). */
  anchorVehicleRetired(vehicleId: string, at: Date = new Date()): void {
    this.anchorLink('vehicle', vehicleId, 'vehicle-asset', at);
    this.anchorLink('vehicle', vehicleId, 'vehicle-record', at);
  }

  /** Freight delivered (terminal) → start the 90-day clock on its securement proof. Idempotent (S33). */
  anchorFreightTerminal(freightId: string, at: Date = new Date()): void {
    this.anchorLink('freight', freightId, 'shipment-proof', at);
  }

  /** Round 36 — a bag received and opened: the photographs of its closing and receipt start the shipment-proof clock. */
  anchorBagTerminal(closureId: string, at: Date = new Date()): void {
    this.anchorLink('bag', closureId, 'shipment-proof', at);
  }

  /** Round 18 — a dispute over a GS1 prefix was decided or withdrawn: its licences start the dispute clock. Idempotent. */
  anchorGs1Dispute(disputeId: string, at: Date = new Date()): void {
    this.anchorLink('gs1-dispute', disputeId, 'dispute-evidence', at);
  }

  /** 2027-01-01 — a stop is over (stop-desk.service.ts): the pictures sent with an answer to it start the dispute clock. Idempotent. */
  anchorStopOver(stopId: string, at: Date = new Date()): void {
    this.anchorLink('stop', stopId, 'dispute-evidence', at);
  }

  /**
   * A dispute was filed against a terminal parcel: put ALL its evidence — the delivery proof AND the
   * dispute photo — on ONE dispute-evidence clock, OVERRIDING any shorter shipment-proof window so the
   * proof needed to adjudicate is not swept out from under an open case, and starting the clock on the
   * dispute photo (which otherwise never anchors). No resolution event exists yet, so the clock is
   * anchored at filing — a bounded, honest approximation of "180 days after resolution".
   */
  /**
   * An operator cleared a road hazard: its photographs stop being live evidence and start their clock.
   *
   * Until this moment they have NO expiry at all, which is the point — a bridge does not come down
   * because a retention window elapsed, and a photo reaped while the hazard is still on the map would
   * leave the warning standing with nothing behind it. The link is what keeps them out of the
   * orphan sweep meanwhile (an unlinked upload is reclaimed as an abandoned capture).
   */
  anchorConstraintCleared(constraintId: string, at: Date = new Date()): void {
    const until = new Date(at.getTime() + RETENTION_DAYS['road-report'] * DAY_MS).toISOString();
    for (const ref of this.refs.values()) {
      if (ref.link?.type !== 'constraint' || ref.link.id !== constraintId) continue;
      if (ref.status !== 'active' || ref.expiresAt) continue;
      ref.expiresAt = until;
      this.refs.set(ref.mediaId, ref);
    }
  }

  /** FP3b — a claim was opened against a delivered freight: its securement + delivery proof and the claim photo go onto one dispute-evidence clock. */
  holdFreightForDispute(freightId: string, at: Date = new Date()): void {
    const until = new Date(at.getTime() + RETENTION_DAYS['dispute-evidence'] * DAY_MS).toISOString();
    for (const ref of this.refs.values()) {
      if (ref.status !== 'active') continue;
      if (ref.link?.type !== 'freight' || ref.link.id !== freightId) continue;
      ref.expiresAt = until;
      if (ref.retentionClass === 'shipment-proof') ref.retentionClass = 'dispute-evidence';
      this.refs.set(ref.mediaId, ref);
    }
  }

  holdParcelForDispute(parcelId: string, at: Date = new Date()): void {
    const until = new Date(at.getTime() + RETENTION_DAYS['dispute-evidence'] * DAY_MS).toISOString();
    for (const ref of this.refs.values()) {
      if (ref.status !== 'active') continue;
      if (ref.link?.type !== 'parcel' || ref.link.id !== parcelId) continue;
      ref.expiresAt = until; // override any existing (shorter) shipment-proof window
      if (ref.retentionClass === 'shipment-proof') ref.retentionClass = 'dispute-evidence'; // onto the case clock
      this.refs.set(ref.mediaId, ref);
    }
  }

  /**
   * 2026-11-02 — the photos of one kind attached to one record, oldest first: what a load's claim reads among its
   * evidence of the photos FILED to the load from a conversation (filed-photo.types.ts). Ids only; the gate is unchanged.
   */
  linkedTo(link: MediaLink, kind: MediaKind): string[] {
    return [...this.refs.values()]
      .filter((r) => r.kind === kind && r.link?.type === link.type && r.link.id === link.id)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
      .map((r) => r.mediaId);
  }

  /** Set expiresAt for every active, not-yet-anchored media attached to `link` in a given bin. Idempotent. */
  private anchorLink(linkType: MediaLink['type'], linkId: string, retentionClass: RetentionClass, at: Date): void {
    for (const ref of this.refs.values()) {
      if (ref.status !== 'active' || ref.expiresAt) continue;
      if (ref.link?.type !== linkType || ref.link.id !== linkId) continue;
      if (ref.retentionClass !== retentionClass) continue;
      ref.expiresAt = new Date(at.getTime() + RETENTION_DAYS[retentionClass] * DAY_MS).toISOString();
      this.refs.set(ref.mediaId, ref);
    }
  }

  /**
   * Owner-initiated removal — only for user-managed asset media (vehicle/trailer/registration). Evidence
   * bins (shipment proof, dispute) are LOCKED until their retention expiry: a party must not be able to
   * delete proof mid-case.
   */
  removeByOwner(mediaId: string, ownerDid: string): void {
    const ref = this.refs.get(mediaId);
    if (!ref) throw refused('NOT_FOUND', said('refuse.media.noSuchMedia'));
    if (ref.ownerDid !== ownerDid) throw refused('FORBIDDEN', said('refuse.media.youCanOnlyRemoveYour'));
    if (ref.retentionClass !== 'vehicle-asset') {
      throw refused('MEDIA_LOCKED', said('refuse.media.thisImageIsKeptAs'));
    }
    this.purge(ref);
  }

  /**
   * Owner-scoped hard delete for an INTERNAL caller superseding its own media — e.g. a new avatar replaces
   * the old one. Requires ownership and is best-effort (an unknown id or a ref that is not yours is a silent
   * no-op). Defence in depth: it REFUSES the evidence bins (shipment-proof, dispute-evidence) — a party must
   * never destroy proof mid-case, and no internal supersede path has a legitimate reason to purge evidence.
   */
  purgeByOwner(mediaId: string | undefined, ownerDid: string): void {
    if (!mediaId) return;
    const ref = this.refs.get(mediaId);
    if (!ref || ref.ownerDid !== ownerDid) return;
    if (ref.retentionClass === 'shipment-proof' || ref.retentionClass === 'dispute-evidence') return;
    this.purge(ref);
  }

  /**
   * 2026-12-24 — a load's own packing list, changed or taken off by its sender before the goods were taken over: it travelled with
   * nothing yet, so it is proof of nothing and its bytes go at once. Never another kind, nor another load's.
   */
  dropPackingList(mediaId: string, freightId: string): void {
    const ref = this.refs.get(mediaId);
    if (!ref || ref.kind !== 'packing_list' || ref.link?.type !== 'freight' || ref.link.id !== freightId) return;
    this.purge(ref);
  }

  /** 2027-01-01 — whoever was stopped closed their account: what they sent with their answers goes with what was written. This kind only. */
  dropStopAnswers(stopId: string): void {
    for (const mediaId of this.linkedTo({ type: 'stop', id: stopId }, 'stop_answer')) {
      const ref = this.refs.get(mediaId);
      if (ref) this.purge(ref);
    }
  }

  /**
   * 2027-01-02 — a picture of a payment (own-receipt.service.ts): kept until a day that is known when it is sent, and a later one where one of us
   * decided with it. The sweep takes it then, whatever else ran or did not. This kind only.
   */
  keepPaymentPicture(mediaId: string, until: Date, link?: MediaLink): void {
    const ref = this.refs.get(mediaId);
    if (!ref || ref.status !== 'active' || ref.kind !== 'payment_picture') return;
    this.refs.set(mediaId, { ...ref, ...(link ? { link } : {}), expiresAt: until.toISOString() });
  }

  /** …and deleted before that where nobody needs it any more, while it still belongs to what is said here. This kind only. */
  dropPaymentPicture(mediaId: string, belongsTo: string): void {
    const ref = this.refs.get(mediaId);
    if (ref && ref.kind === 'payment_picture' && ref.link?.type === 'payment' && ref.link.id === belongsTo) this.purge(ref);
  }

  /** 2026-12-30 — the picture of goods sold in a chat, once its link and every order on it are long over (sale.service.ts). This kind only. */
  dropGoods(mediaId: string | undefined): void {
    const ref = mediaId ? this.refs.get(mediaId) : undefined;
    if (ref && ref.kind === 'goods') this.purge(ref);
  }

  /**
   * 2026-12-14 — A PHOTOGRAPH OF SOMEBODY'S IDENTITY DOCUMENT: an ID card or passport sent as a paper (`kyc_id`), or a face
   * held beside one (`id_check`). Staff never open these through the general media door; each is read only through the door
   * of the record it was sent with (a shop's, a hub's, a driver's, a fleet's papers; an ID dispute's photos), by staff who
   * check papers in that record's country, while it waits for their decision.
   */
  static isIdDocument(ref: Pick<MediaRef, 'kind'>): boolean {
    // 2026-12-15 — and a driver's own driving licence (`driving_licence`), which in many countries is a personal ID.
    return ref.kind === 'kyc_id' || ref.kind === 'id_check' || ref.kind === 'driving_licence';
  }

  /**
   * 2026-12-15 — A LICENCE PHOTO SENT AS A DRIVER'S OWN DRIVING LICENCE, filed as one: where the papers are put on record without
   * being adopted (a fleet's office or the driver sending the heavy-registry papers), a photo uploaded as a licence is re-filed as
   * a driving licence, so it is counted with the ID photos (isIdDocument). It only ever narrows who may open it — the same bin,
   * one more door shut — and only a licence photo not attached to anybody else changes, so nothing else can be relabelled here.
   */
  fileAsDrivingLicence(mediaId: string | undefined, driverDid: string): void {
    if (!mediaId) return;
    const ref = this.refs.get(mediaId);
    if (!ref || ref.kind !== 'kyc_licence') return;
    if (ref.link && !(ref.link.type === 'driver' && ref.link.id === driverDid)) return;
    ref.kind = 'driving_licence';
    ref.retentionClass = KIND_RETENTION.driving_licence;
    this.lockIdPhoto(ref);
    this.refs.set(mediaId, ref);
  }

  /**
   * 2026-12-14 — A PAPER SENT WITH AN APPLICATION STAFF REFUSED, DELETED AT THE REFUSAL (data minimisation): the licence, the
   * photos of the premises, a company's registration or proof of address, as the ID photo already was. Nothing was decided on
   * them and the applicant sends a fresh set; what stays is the reason and who refused. Account papers only — never a
   * profile photo, never anything held as evidence — so this cannot become a way to delete anything else.
   */
  dropRefusedPaper(mediaId: string | undefined): void {
    if (!mediaId) return;
    const ref = this.refs.get(mediaId);
    if (!ref || ref.retentionClass !== 'account-doc' || ref.kind === 'avatar') return;
    this.purge(ref);
  }

  /**
   * A PHOTOGRAPH OF A DRIVER'S ID OR LICENCE, DELETED THE MOMENT STAFF HAVE DECIDED ON IT — approved or refused (the
   * owner, 2026-10-30: "delete the image after it has been checked and confirmed or a refusal"). What was checked stays
   * on the driver's record — the licence number, its classes and expiry, who checked it and when; the picture does not.
   * Whoever uploaded it (the driver, or their fleet's office): it is the driver's paper either way. Only those two kinds,
   * and never one held as evidence, so this cannot become a way to delete anything else.
   */
  dropCheckedPaper(mediaId: string | undefined): void {
    if (!mediaId) return;
    const ref = this.refs.get(mediaId);
    if (!ref || (ref.kind !== 'kyc_id' && ref.kind !== 'kyc_licence' && ref.kind !== 'driving_licence')) return;
    if (ref.retentionClass === 'shipment-proof' || ref.retentionClass === 'dispute-evidence') return;
    this.purge(ref);
  }

  /**
   * An account document has been REPLACED — a licence renewed from a newer photograph — so the old one
   * starts its clock instead of waiting for the account to close.
   *
   * Account documents are kept for the life of the account because they are what it was vetted on. A
   * superseded licence is not that any more; kept until the courier leaves, a long-serving one would
   * leave a drawer of every card they ever held. It is not purged on the spot either: for the bin's
   * grace period it still answers "what was on record before this date was typed". Account documents
   * only, so this cannot become a way to start the clock on somebody's evidence.
   */
  retireAccountDoc(mediaId: string | undefined, at: Date = new Date()): void {
    if (!mediaId) return;
    const ref = this.refs.get(mediaId);
    if (!ref || ref.status !== 'active' || ref.expiresAt) return;
    if (ref.retentionClass !== 'account-doc') return;
    ref.expiresAt = new Date(at.getTime() + RETENTION_DAYS['account-doc'] * DAY_MS).toISOString();
    this.refs.set(mediaId, ref);
  }

  /**
   * A PHOTOGRAPH SENT FOR AN IDENTITY CHECK starts its clock at the decision — and starts it again when that
   * decision is to be looked at once more in person, which is the one reason to keep it longer. This bin only.
   */
  anchorIdentityCheck(mediaId: string | undefined, at: Date = new Date()): void {
    if (!mediaId) return;
    const ref = this.refs.get(mediaId);
    if (!ref || ref.status !== 'active' || ref.retentionClass !== 'identity-check') return;
    ref.expiresAt = new Date(at.getTime() + RETENTION_DAYS['identity-check'] * DAY_MS).toISOString();
    this.refs.set(mediaId, ref);
  }

  /** A photograph for an identity check was taken again: the one it replaces is deleted now. This bin only. */
  dropIdentityCheck(mediaId: string | undefined): void {
    if (!mediaId) return;
    const ref = this.refs.get(mediaId);
    if (ref && ref.retentionClass === 'identity-check') this.purge(ref);
  }

  /**
   * CL5 — STOP HOLDING A PHOTOGRAPH OF AN OFFICIAL DOCUMENT, NOW, and keep the fact that we did.
   *
   * Taking a photograph back off an observation used to unlink it and leave the bytes on disk for the rest
   * of their ninety days — still served, still ours. Both reasons anybody takes one back mean the opposite:
   * a number was visible that should have been covered, or a country withdrew its permission. In either
   * case holding it for another eighty-nine days is the thing the user said we cannot do.
   *
   * ONE BIN ONLY, BY CONSTRUCTION. Every other public door into this store refuses the evidence bins, and
   * rightly: a party must never destroy proof mid-case. This one refuses everything EXCEPT field evidence,
   * so it cannot become a way to purge a dispute photo because somebody found the method.
   *
   * A TOMBSTONE, NOT A HARD DELETE. The bytes go; the record that a photograph existed and was withdrawn
   * stays, because a withdrawal nobody can see happened is indistinguishable from one that never did.
   */
  withdrawFieldEvidence(mediaId: string | undefined): void {
    if (!mediaId) return;
    const ref = this.refs.get(mediaId);
    if (!ref || ref.status !== 'active') return;
    if (ref.retentionClass !== 'field-evidence') {
      throw refused('MEDIA_LOCKED', said('refuse.media.onlyAPhotographOfAn'));
    }
    this.purge(ref, /* tombstone */ true);
  }

  /**
   * The retention sweep, two passes: (1) media whose retention window has closed → delete the bytes,
   * leave the ref as a tombstone (audit line). (2) never-linked uploads older than the upload grace →
   * hard delete (an abandoned capture that never reached any lifecycle event carries no evidence value,
   * so no tombstone). LINKED media with no clock yet (a drop-off on an in-transit parcel, an active
   * vehicle's photos) are left alone — their clock starts at their own lifecycle event.
   */
  sweep(now: Date = new Date()): number {
    let removed = 0;
    const orphanCutoff = now.getTime() - ORPHAN_GRACE_MS;
    for (const ref of this.refs.values()) {
      if (ref.status !== 'active') continue;
      if (ref.expiresAt) {
        if (new Date(ref.expiresAt).getTime() > now.getTime()) continue;
        this.purge(ref, /* tombstone */ true);
        removed += 1;
      } else if (!ref.link && new Date(ref.createdAt).getTime() < orphanCutoff) {
        this.purge(ref, /* tombstone */ false); // abandoned, never-attached upload — reclaim, no audit line
        removed += 1;
      }
    }
    if (removed) this.logger.log(`Retention sweep removed ${removed} media`);
    return removed;
  }

  /** Delete the bytes (+ thumb). tombstone=true keeps the ref record as an 'expired' audit line. */
  private purge(ref: MediaRef, tombstone = false): void {
    this.blobs.delete(ref.mediaId);
    if (ref.hasThumb) this.blobs.delete(`${ref.mediaId}.thumb`);
    if (tombstone) {
      ref.status = 'expired';
      this.refs.set(ref.mediaId, ref);
    } else {
      this.refs.delete(ref.mediaId);
    }
  }

  /** Decode + validate one uploaded image. The rules themselves live in foundation/media/decode-image, so
   *  this service and the help-illustration registry cannot disagree about what an image is. */
  private decode(dataUrl: string, opts: { maxBytes?: number } = {}): { contentType: string; bytes: Buffer } {
    return decodeImage(dataUrl, opts.maxBytes ?? MEDIA_MAX_BYTES);
  }
}
