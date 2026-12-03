import { randomInt, timingSafeEqual } from 'crypto';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { refused } from './notice-words/refuse';
import type { Said } from './notice-words/say';

/**
 * 2026-12-03 — A QR CODE AND A TYPED CODE THAT MUST MATCH (the owner: "I actually prefer a QR and a code that needs to
 * match because someone on a sofa can just try writing codes to get someone's vehicle or hand over batch"; then "build a
 * to e as with your recommendations").
 *
 * A sticker — a vehicle's dashboard sticker, a bag's tag or the bag's code on the screen of the place that holds it —
 * carries two things its printed number does not:
 *  - in its QR code, a long secret: scanning it shows the paper (or the screen) is in front of the phone;
 *  - under its QR code, a short check code, typed with the number when the camera cannot read the QR code.
 * Neither can be worked out from the number. Five wrong check codes — or QR codes with another secret — close typing for
 * that sticker until its QR code is scanned again (WRONG_TO_CLOSE): a guesser is stopped, and whoever holds the sticker
 * opens it again with one scan, at any hour, without asking anybody.
 *
 * Kept in a store of its own, never in the vehicle's or the bag's record, so no view of either hands them out by being
 * spread into a reply.
 */
export const STICKER_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // no 0 or O, no 1, I or L: read off paper without doubt
export const CHECK_LENGTH = 6;
export const SECRET_LENGTH = 24;
export const WRONG_TO_CLOSE = 5;

export type StickerKind = 'vehicle' | 'tote';

/** How the sticker was shown: its QR code scanned, or its number typed with the check code. */
export type ShownBy = 'scanned' | 'typed';

export interface StickerRecord {
  secret: string;
  check: string;
  issuedAt: string;
  /** Wrong check codes (or QR codes with another secret) since the last right one. */
  wrong: number;
  /** Typing closed, at the fifth wrong one: a scan of the right QR code opens it again. */
  closedAt?: string;
}

/** What the app sends beside the act: the QR code as scanned, or the check code typed under it. */
export interface StickerProofInput {
  qr?: string;
  check?: string;
}

/** What a printed sticker carries beside its number. */
export interface StickerLabel {
  /** The QR code's text: `sbg:<kind>:<number>:<secret>`. */
  qr: string;
  /** The check code printed under the QR code. */
  check: string;
}

/** The refusals, in the words of the thing shown (a bag, a vehicle). */
export interface ProofWords {
  /** Neither a QR code nor a check code was given. */
  needed: Said;
  /** A check code that is not this sticker's. */
  wrongCheck: Said;
  /** Typing is closed: scan the QR code. */
  closed: Said;
  /** A QR code of this number with another secret: an old sticker, or a made-up one. */
  otherQr: Said;
}

const SECRET = new RegExp(`^[${STICKER_ALPHABET}]{${SECRET_LENGTH}}$`);

export function freshStickerCode(length: number): string {
  let s = '';
  for (let i = 0; i < length; i++) s += STICKER_ALPHABET[randomInt(0, STICKER_ALPHABET.length)];
  return s;
}

/**
 * A scanned text → the number and the secret: `sbg:<kind>:<number>:<secret>` as the QR code holds it, `<number>:<secret>`
 * as an app hands it on, or a number alone (typed, or an old code). Only a secret of the right shape is split off, so a
 * GS1 web address (`https://…`) or a number with a colon in it is left whole.
 */
export function stickerParts(scanned: string | undefined): { code: string; secret?: string } {
  let s = (scanned ?? '').trim();
  const prefix = /^sbg:[a-z]+:/i.exec(s);
  if (prefix) s = s.slice(prefix[0].length);
  const cut = s.lastIndexOf(':');
  if (cut > 0) {
    const secret = s.slice(cut + 1).trim().toUpperCase();
    if (SECRET.test(secret)) return { code: s.slice(0, cut).trim(), secret };
  }
  return { code: s };
}

/** A check code as typed: capitals, no spaces or dashes (it is printed in two groups of three). */
export function checkTyped(typed: string | undefined): string {
  return (typed ?? '').toUpperCase().replace(/[\s-]/g, '');
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** One kind of sticker's secrets and check codes, by the id of what it is on. */
export class StickerProofs {
  private readonly kept: PersistentMap<string, StickerRecord>;

  constructor(storeName: string) {
    this.kept = new PersistentMap<string, StickerRecord>(storeName);
  }

  /** Its secret and check code, made the first time they are asked for. */
  of(id: string, now: number = Date.now()): StickerRecord {
    const kept = this.kept.get(id);
    if (kept) return kept;
    return this.renew(id, now);
  }

  /** A new secret and check code: the sticker printed before stops working, and typing is open. */
  renew(id: string, now: number = Date.now()): StickerRecord {
    const fresh: StickerRecord = { secret: freshStickerCode(SECRET_LENGTH), check: freshStickerCode(CHECK_LENGTH), issuedAt: new Date(now).toISOString(), wrong: 0 };
    this.kept.set(id, fresh);
    return fresh;
  }

  /** What the printed sticker carries beside `code`, its number. */
  label(kind: StickerKind, id: string, code: string): StickerLabel {
    const rec = this.of(id);
    return { qr: `sbg:${kind}:${code}:${rec.secret}`, check: rec.check };
  }

  /** Whether typing is closed for it now (the app then asks for the camera only). */
  typingClosed(id: string): boolean {
    return Boolean(this.kept.get(id)?.closedAt);
  }

  /**
   * THE STICKER IS IN FRONT OF THE PHONE: its QR code with the right secret, or its check code while typing is open.
   * Says how it was shown; refuses otherwise — and a wrong one is counted and kept BEFORE the refusal is thrown, so a
   * guesser's tries add up across requests and restarts.
   */
  prove(id: string, given: StickerProofInput | undefined, words: ProofWords, now: number = Date.now()): ShownBy {
    const rec = this.of(id, now);
    const { secret } = stickerParts(given?.qr);
    if (secret !== undefined) {
      if (same(secret, rec.secret)) {
        if (rec.wrong || rec.closedAt) this.kept.set(id, { ...rec, wrong: 0, closedAt: undefined });
        return 'scanned';
      }
      this.countWrong(id, rec, now);
      throw refused('INVALID_INPUT', words.otherQr, { field: 'qr' });
    }
    const check = checkTyped(given?.check);
    if (!check) throw refused('FIELD_REQUIRED', words.needed, { field: 'check' });
    if (rec.closedAt) throw refused('CODE_LOCKED', words.closed, { field: 'check' });
    if (same(check, rec.check)) {
      if (rec.wrong) this.kept.set(id, { ...rec, wrong: 0 });
      return 'typed';
    }
    const closed = this.countWrong(id, rec, now);
    throw refused(closed ? 'CODE_LOCKED' : 'CHECK_CODE_WRONG', closed ? words.closed : words.wrongCheck, { field: 'check' });
  }

  /** One more wrong one, kept; true when it closed typing. */
  private countWrong(id: string, rec: StickerRecord, now: number): boolean {
    const wrong = rec.wrong + 1;
    const closes = wrong >= WRONG_TO_CLOSE && !rec.closedAt;
    this.kept.set(id, { ...rec, wrong, ...(closes ? { closedAt: new Date(now).toISOString() } : {}) });
    return closes || Boolean(rec.closedAt);
  }
}
