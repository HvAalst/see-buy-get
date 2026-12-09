import { UPLOAD_LIMITS } from '../../foundation/media/upload-limits';
import type { DriverService } from './driver.service';
import type { MediaService } from './media.service';

/**
 * 2026-12-04 — A DRIVER'S BADGE PICTURE, small, as a data URL, for whoever has just proved that driver's pass: a counter
 * (pudo.controller readBadge) and, 2026-12-09, the driver handing loads over at a broken-down vehicle (F7). None where their
 * fleet added none, or it is gone. Read after the pass, so the photo store stays owner-or-staff for every other caller
 * (MediaService.viewableBy is not widened).
 */
export function badgePicture(drivers: Pick<DriverService, 'get'>, media: Pick<MediaService, 'get' | 'blob'>, driverDid: string): string | undefined {
  const ref = drivers.get(driverDid).portrait?.photoRef;
  const kept = ref ? media.get(ref) : undefined;
  if (!ref || !kept || kept.status !== 'active' || !kept.contentType.startsWith('image/')) return undefined;
  const variant = kept.hasThumb ? 'thumb' : kept.size <= UPLOAD_LIMITS.photoThumb ? 'full' : undefined;
  if (!variant) return undefined;
  try {
    const { bytes, contentType } = media.blob(ref, variant);
    return `data:${contentType};base64,${bytes.toString('base64')}`;
  } catch {
    return undefined;
  }
}
