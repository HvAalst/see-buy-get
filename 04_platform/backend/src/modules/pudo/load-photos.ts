import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import type { Freight, ReceivingExceptionKind } from './dispatch.types';

/**
 * 2026-12-23 — THE PHOTOGRAPHS OF A LOAD, FOR WHOEVER SENT IT (the owner: "In the consignment note it states the sender picture proof,
 * but in the send app I can't see the actual image").
 *
 * The driver photographs the load secured at pickup and as put down at delivery, and the consignment note names both. The pictures
 * belong to the driver who took them, so the media door gave them to the driver alone: the sender read that a picture existed and could
 * not see it. They are read here through the load itself, by the readers of its note and nobody else — the same two copies:
 *   full       the sender, the carrier and its fleet: every picture the note names;
 *   consignee  the business it was sent to: how it came, and what it found — never how it was loaded.
 */
export const LOAD_PHOTO_OF = ['inspected', 'loaded', 'delivered', 'found'] as const;
export type LoadPhotoOf = (typeof LOAD_PHOTO_OF)[number];

/** The kinds of RECEIVING_EXCEPTIONS, named here: dispatch.types.ts reads this file, so this one takes nothing from it but its types. */
const FOUND: ReceivingExceptionKind[] = ['short', 'over', 'damaged', 'wrong', 'refused'];

export class LoadPhoto {
  @ApiProperty() mediaId!: string;
  /** inspected — the box before pickup; loaded — secured, at pickup; delivered — as put down; found — not as the note says. */
  @ApiProperty({ enum: LOAD_PHOTO_OF }) of!: LoadPhotoOf;
  @ApiProperty() at!: string;
  /** inspected: which of the seven points. */
  @ApiPropertyOptional() point?: string;
  /** found: what the receiver found. */
  @ApiPropertyOptional({ enum: FOUND }) found?: ReceivingExceptionKind;
}

/** The pictures a reader of this copy of the note may open, in the order they were taken. Each once. */
export function loadPhotosOf(f: Pick<Freight, 'inspection' | 'loadSafety' | 'proofOfDelivery'>, copy: 'full' | 'consignee' = 'full'): LoadPhoto[] {
  const out: LoadPhoto[] = [];
  const add = (photo: LoadPhoto) => {
    if (photo.mediaId && !out.some((p) => p.mediaId === photo.mediaId)) out.push(photo);
  };
  if (copy === 'full') {
    for (const p of f.inspection?.points ?? []) add({ mediaId: p.photoRef, of: 'inspected', at: f.inspection!.at, point: p.point });
    if (f.loadSafety?.securementPhotoRef) add({ mediaId: f.loadSafety.securementPhotoRef, of: 'loaded', at: f.loadSafety.at });
  }
  const pod = f.proofOfDelivery;
  if (pod?.photoRef) add({ mediaId: pod.photoRef, of: 'delivered', at: pod.at });
  for (const x of pod?.exceptions ?? []) for (const ref of x.photoRefs ?? []) add({ mediaId: ref, of: 'found', at: pod!.at, found: x.kind });
  return out;
}
