// Decoding and VALIDATING an uploaded image data URL.
//
// Extracted from MediaService when a second uploader appeared (the help illustrations an SBG admin curates).
// It lives here rather than being copied because every line of it is a security check, and two copies of an
// allowlist are two things that drift: the day one of them learns about a new format, the other becomes the
// way in. There is exactly one place that decides what "an image" means.

import { refused } from '../../modules/pudo/notice-words/refuse';
import { said } from '../../modules/pudo/notice-words/say';
import { splitDataUrl } from './data-url';

/** Everything before the comma. The bytes after it are never matched by a pattern (data-url.ts says why). */
const IMAGE_HEAD_RE = /^data:([a-z]+\/[a-z0-9.+-]+);base64$/i;

/** Only real raster image types — no SVG (it can carry script), no arbitrary bytes. */
export const IMAGE_CONTENT_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;
export type ImageContentType = (typeof IMAGE_CONTENT_TYPES)[number];

/**
 * Does the leading signature match the DECLARED type? JPEG FFD8FF · PNG 89504E47 · WebP RIFF….WEBP.
 *
 * The allowlist alone only blocks a caller who honestly declares `image/svg+xml`. This is what stops the
 * dishonest one: SVG or script bytes announced as `image/jpeg`. Trust the bytes, never the label.
 */
export function signatureMatches(contentType: string, b: Buffer): boolean {
  if (b.length < 12) return false;
  if (contentType === 'image/jpeg') return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
  if (contentType === 'image/png') return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
  if (contentType === 'image/webp') return b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP';
  return false;
}

/**
 * Decode a `data:<type>;base64,<…>` URL into validated bytes, or throw.
 *
 * `maxBytes` is required rather than defaulted, because the two callers have genuinely different ceilings
 * (a delivery photo, a thumbnail, a help illustration) and a shared default would quietly become one of
 * them. The caller that knows the ceiling states it.
 */
export function decodeImage(dataUrl: string, maxBytes: number): { contentType: ImageContentType; bytes: Buffer } {
  const m = splitDataUrl(dataUrl, IMAGE_HEAD_RE);
  if (!m) throw refused('INVALID_INPUT', said('refuse.decodeImage.expectedABase64ImageData'));
  const contentType = m.type.toLowerCase();
  if (!IMAGE_CONTENT_TYPES.includes(contentType as ImageContentType)) {
    throw refused('UNSUPPORTED_MEDIA', said('refuse.decodeImage.unsupportedImageTypeUseJpeg', { contentType }), { contentType, accepts: [...IMAGE_CONTENT_TYPES] });
  }
  const bytes = Buffer.from(m.body, 'base64');
  if (bytes.length === 0) throw refused('INVALID_INPUT', said('refuse.decodeImage.theImageIsEmpty'));
  if (bytes.length > maxBytes) {
    // The size and the most, in params (2026-11-02): an app says both in words — "This photo is 2 MB; the most is 500 KB" —
    // rather than a refusal the person cannot act on.
    throw refused('MEDIA_TOO_LARGE', said('refuse.decodeImage.theImageIsTooLarge'), { bytes: bytes.length, maxBytes });
  }
  if (!signatureMatches(contentType, bytes)) {
    throw refused('UNSUPPORTED_MEDIA', said('refuse.decodeImage.thatIsNotAReal'), { contentType, accepts: [...IMAGE_CONTENT_TYPES] });
  }
  return { contentType: contentType as ImageContentType, bytes };
}
