/**
 * Reading a scanned code — the pure half of camera scanning.
 *
 * Every code this network prints is `sbg:<kind>:<value>` (see qr.ts `qrPayload`), but a
 * worker's camera will also meet a BARE code: a pre-printed QR sticker roll (the compendium
 * ships these to shops) often carries just the id with no scheme. Both must work, and a
 * code of the WRONG kind — a vehicle QR waved at the parcel field — must be caught and
 * rejected loudly rather than typed into the wrong box. That distinction is the whole point
 * of parsing here instead of dumping the raw string into the input.
 */

import { QR_SCHEME } from './qr';
import type { MessageKey } from './i18n';
import { tvCodeOf } from './tv/tvCode';
import { computerCodeOf } from './account/computerCode';

// 2026-11-03 — 'pair': the code a new phone shows, to be linked by a phone the account already uses (account/pairing.ts).
// 2026-12-10 — 'note': the code at the foot of a printed consignment note, which carries the check link — a plain
// address, never `sbg:note:`, so it is wanted here but never read off a scheme (not in KINDS).
// 2026-12-26 — 'computer': the square code a computer shows beside a sign-in, an app's own address (shared/account/computers.ts).
// 2026-12-24 — 'screen': the square code a television shows at seebuyget.com/tv, a plain address too (shared/tv/tvCode.ts).
// 2026-12-26 — 'paycode': a business's own payment code, written by its bank or wallet and never by us (apps/partner/screens/PayWay.tsx).
export type ScanKind = 'parcel' | 'tote' | 'vehicle' | 'badge' | 'collect' | 'track' | 'load' | 'pair' | 'note' | 'screen' | 'computer' | 'paycode';

const KINDS: readonly ScanKind[] = ['parcel', 'tote', 'vehicle', 'badge', 'collect', 'track', 'load', 'pair'];

export interface ScanResult {
  /** The namespaced kind, or null for a bare code with no scheme. */
  kind: ScanKind | null;
  /** The id/code the field wants — never the scheme prefix. */
  value: string;
  /** Exactly what the scanner read, untouched. */
  raw: string;
}

/**
 * Parse a scanned string. `sbg:parcel:PUD-1` → {parcel, PUD-1}; a bare `PUD-1` →
 * {null, PUD-1}. The value keeps everything after the second colon, so an id containing a
 * colon survives; a `sbg:` prefix with an UNKNOWN kind is treated as bare (better to accept
 * an odd-but-real code than to reject it).
 */
export function parseScan(raw: string): ScanResult {
  const text = raw.trim();
  const parts = text.split(':');
  if (parts.length >= 3 && parts[0].toLowerCase() === QR_SCHEME) {
    const kind = parts[1].toLowerCase() as ScanKind;
    if (KINDS.includes(kind)) return { kind, value: parts.slice(2).join(':').trim(), raw };
  }
  return { kind: null, value: text, raw };
}

export interface ScanCheck {
  /** The value to fill the field with, or null when the code is the wrong kind. */
  value: string | null;
  /** True when a namespaced code of a DIFFERENT kind was scanned — a "red beep" mismatch. */
  mismatch: boolean;
  /** The kind that was actually scanned (for the mismatch message). */
  scannedKind: ScanKind | null;
}

/**
 * Check a scanned code against the kind a field expects.
 *  - the right kind, or a bare code → accept its value;
 *  - a namespaced code of another kind → mismatch (reject, do not fill).
 * A bare code is trusted because a pre-printed sticker roll cannot self-describe; the
 * endpoint is the final authority on whether the id is real.
 */
export function checkScan(raw: string, expected: ScanKind): ScanCheck {
  // 2026-11-09 — a bag's GRAI (GS1 AI 8003) off its tag's barcode: the bag, by the number the server keeps for it.
  if (expected === 'tote') {
    const grai = graiOfScan(raw);
    if (grai) return { value: grai, mismatch: false, scannedKind: 'tote' };
  }
  const { kind, value } = parseScan(raw);
  // 2026-12-24 — a screen's code and nothing else: anything else the camera meets near a television is said, never sent.
  if (expected === 'screen') {
    const code = tvCodeOf(raw);
    return code ? { value: code, mismatch: false, scannedKind: 'screen' } : { value: null, mismatch: true, scannedKind: kind };
  }
  // 2026-12-26 — and a computer's, the same way.
  if (expected === 'computer') {
    const code = computerCodeOf(raw);
    return code ? { value: code, mismatch: false, scannedKind: 'computer' } : { value: null, mismatch: true, scannedKind: kind };
  }
  // 2026-12-26 — a payment code is kept as it was read, to the last letter; one of our own codes is none.
  if (expected === 'paycode') {
    const ours = kind !== null || /^https?:\/\/([\w-]+\.)*seebuyget\.com/i.test(raw.trim());
    return ours || !raw.trim() ? { value: null, mismatch: true, scannedKind: kind } : { value: raw.trim(), mismatch: false, scannedKind: 'paycode' };
  }
  if (kind === null || kind === expected) return { value: value || null, mismatch: false, scannedKind: kind };
  return { value: null, mismatch: true, scannedKind: kind };
}

/**
 * The words that name a kind, for the mismatch message a non-reader hears — said in their language where it is shown
 * (2026-12-08: it was English in every language).
 */
export function kindWord(kind: ScanKind | null): MessageKey {
  switch (kind) {
    case 'parcel':
      return 'common.scan.kind.parcel';
    case 'tote':
      return 'common.scan.kind.tote';
    case 'vehicle':
      return 'common.scan.kind.vehicle';
    case 'badge':
      return 'common.scan.kind.badge';
    case 'collect':
      return 'common.scan.kind.collect';
    case 'track':
      return 'common.scan.kind.track';
    case 'load':
      return 'common.scan.kind.load';
    case 'pair':
      return 'common.scan.kind.pair';
    case 'note':
      return 'common.scan.kind.note';
    case 'screen':
      return 'common.scan.kind.screen';
    case 'computer':
      return 'common.scan.kind.computer';
    case 'paycode':
      return 'common.scan.kind.paycode';
    default:
      return 'common.scan.kind.other';
  }
}

/* ------------------------------------------------- a load's codes, met in any box (round 19) -- */

/** The GS1 check digit (mod 10, weights 3 and 1 from the right) — the same rule the backend prints SSCCs with. */
function gs1CheckDigit(digits: string): number {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) sum += (digits.charCodeAt(digits.length - 1 - i) - 48) * (i % 2 === 0 ? 3 : 1);
  return (10 - (sum % 10)) % 10;
}

/**
 * 2026-11-09 — a bag's GRAI (GS1 application identifier 8003), as a scanner or a person hands it over: `8003` + the number,
 * `(8003) …`, with a scanner's `]C1` in front, or bare — or null. A 0, 12 digits and their check digit, then the serial.
 */
export function graiOfScan(raw: string | null | undefined): string | null {
  const s = String(raw ?? '')
    .replace(/^\]C1/, '')
    .replace(/[\s\u001d]/g, '')
    .replace(/^\(8003\)/, '');
  const grai = /^80030\d{13}/.test(s) ? s.slice(4) : s;
  return /^0\d{13}[A-Z0-9-]{1,16}$/.test(grai) && gs1CheckDigit(grai.slice(0, 13)) === Number(grai[13]) ? grai : null;
}

/**
 * A package's SSCC, as a scanner hands over the GS1-128 barcode on its label: the bare 18 digits, `00` + 18, `(00) …`,
 * with a scanner's `]C1` in front or the separator character inside — or null. The check digit must hold, so a parcel
 * sticker or any other number is never taken for one.
 */
export function ssccOfScan(raw: string | null | undefined): string | null {
  const s = String(raw ?? '')
    .replace(/^\]C1/, '')
    .replace(/[\s\u001d]/g, '')
    .replace(/^\(00\)/, '');
  const digits = /^00\d{18}$/.test(s) ? s.slice(2) : s;
  return /^\d{18}$/.test(digits) && gs1CheckDigit(digits.slice(0, 17)) === Number(digits[17]) ? digits : null;
}

/**
 * 2026-11-09 — a whole shipment's GSIN (GS1 application identifier 402), as a scanner or a person hands it over: the bare
 * 17 digits, `402` + 17, `(402) …`, with a scanner's `]C1` in front — or null. Its check digit must hold.
 */
export function gsinOfScan(raw: string | null | undefined): string | null {
  const s = String(raw ?? '')
    .replace(/^\]C1/, '')
    .replace(/[\s\u001d-]/g, '')
    .replace(/^\(402\)/, '');
  const digits = /^402\d{17}$/.test(s) ? s.slice(3) : s;
  return /^\d{17}$/.test(digits) && gs1CheckDigit(digits.slice(0, 16)) === Number(digits[16]) ? digits : null;
}

/**
 * A load's own code: the QR on our label (its tracking address), a bare tracking key, or the load's code typed off the
 * label (`FRT-12`). A tracking key is shared in shape with a parcel's, so only a box that looks for LOADS reads one.
 */
export function isLoadLabel(raw: string | null | undefined): boolean {
  const text = String(raw ?? '').trim();
  const fromUrl = /[?&]track=([^&#\s]+)/i.exec(text)?.[1];
  return /^T-[0-9A-F]{6,}$/i.test(fromUrl ?? text) || /^FRT-\d+$/i.test(text);
}

/**
 * Round 32 — the SSCC a parcel's box should look its PARCEL up by first: a store parcel carries its own GS1-128 barcode,
 * so in a box that expects a parcel an SSCC may name the parcel itself rather than a load's package. Elsewhere, none.
 */
export function parcelSsccOf(raw: string, expect: ScanKind): string | null {
  return expect === 'parcel' ? ssccOfScan(raw) : null;
}

/**
 * What a box should look a load up by: an SSCC or a GSIN in any box; a load's label too in a box that looks for loads. 2026-12-27 —
 * `labels`: the square code on our label and no more — a code typed as a person types it ("FRT-012") narrows the list the box is over.
 */
export function loadLookupOf(raw: string, loads: boolean | 'labels'): string | null {
  if (ssccOfScan(raw) || gsinOfScan(raw)) return raw.trim();
  if (loads === 'labels' && /^FRT-\d+$/i.test(raw.trim())) return null;
  return loads && isLoadLabel(raw) ? raw.trim() : null;
}
