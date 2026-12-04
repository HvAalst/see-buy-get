/**
 * 2026-12-03 — A QR CODE AND A CHECK CODE THAT MUST MATCH (the owner: "I actually prefer a QR and a code that needs to
 * match because someone on a sofa can just try writing codes to get someone's vehicle or hand over batch").
 *
 * A vehicle's dashboard sticker, a bag's tag, the bag shown on a shop's screen and a driver's pass carry, in their QR
 * code, a long secret after the number: `sbg:<kind>:<number>:<secret>`. A scan shows the paper (or the screen) is in
 * front of the phone. Typed, the number goes with the six-character check code printed under the QR code. The server
 * judges both (backend sticker-proof.ts); this only splits what was scanned, the same way, so a screen shows the number
 * and keeps the QR code's text aside to send.
 */

import { graiOfScan } from './scan';

/** No 0 or O, no 1, I or L: read off paper without doubt. The server's alphabet (sticker-proof.ts STICKER_ALPHABET). */
export const STICKER_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export const CHECK_LENGTH = 6;
const SECRET_LENGTH = 24;
const SECRET = new RegExp(`^[${STICKER_ALPHABET}]{${SECRET_LENGTH}}$`);
const CHECK = new RegExp(`^[${STICKER_ALPHABET}]{${CHECK_LENGTH}}$`);

export interface StickerShown {
  /** The number, as printed and as a person reads it. */
  code: string;
  /** What was scanned, the secret in it (`<number>:<secret>`), to send beside the act — absent for a number typed. */
  qr?: string;
}

/**
 * A scan's value (after `sbg:<kind>:`) or a whole QR text → the number, and the text to send when it carried a secret.
 * Only a secret of the right shape is split off, so a GS1 number or anything else with a colon is left whole.
 */
export function stickerScanned(value: string | null | undefined): StickerShown {
  let s = String(value ?? '').trim();
  const prefix = /^sbg:[a-z]+:/i.exec(s);
  if (prefix) s = s.slice(prefix[0].length);
  const cut = s.lastIndexOf(':');
  if (cut > 0) {
    const secret = s.slice(cut + 1).trim().toUpperCase();
    const code = s.slice(0, cut).trim();
    if (SECRET.test(secret)) return { code, qr: `${code}:${secret}` };
  }
  return { code: s };
}

/**
 * 2026-12-04 — WHETHER WHAT WAS SCANNED OR TYPED IS THIS BAG'S TAG (the review of 12-04): its number, or the barcode under
 * the tag's QR code — the bag's GRAI — compared whole with the bag's own (the claim carries it, backend wrapTote), never by
 * its serial alone, which another company's GRAI can share. 'barcode' when its GRAI was read; nothing read is 'none'.
 */
export function bagTagRead(read: string, bag: { code: string; grai?: string | undefined }): 'same' | 'barcode' | 'other' | 'none' {
  const s = read.trim();
  if (!s) return 'none';
  const grai = graiOfScan(s);
  if (grai) return bag.grai && grai === bag.grai ? 'barcode' : 'other';
  return s.toUpperCase() === bag.code.trim().toUpperCase() ? 'same' : 'other';
}

/** A check code as typed: capitals, no spaces or dashes (it is printed in two groups of three). */
export function checkTyped(typed: string | null | undefined): string {
  return String(typed ?? '').toUpperCase().replace(/[\s-]/g, '');
}

/** Whether a typed check code has the printed shape — six of the sticker letters and digits. */
export function checkComplete(typed: string | null | undefined): boolean {
  return CHECK.test(checkTyped(typed));
}

/** A check code as printed: two groups of three, so it is read and typed without losing the place. */
export function checkPrinted(check: string): string {
  return check.length === CHECK_LENGTH ? `${check.slice(0, 3)} ${check.slice(3)}` : check;
}

/**
 * What goes beside the act: the QR code's text when it was scanned, else the check code typed — or nothing, when
 * neither is there yet (the screen asks for one first).
 */
export function stickerProof(shown: StickerShown, check: string): { qr: string } | { check: string } | null {
  if (shown.qr) return { qr: shown.qr };
  return checkComplete(check) ? { check: checkTyped(check) } : null;
}
