import { createHmac, randomBytes, randomInt, timingSafeEqual } from 'crypto';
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
 *
 * 2026-12-04 — A LIVE CODE ON THE SCREEN OF WHOEVER HOLDS IT (the owner: "I love the idea of point 1 and 2"). A printed
 * tag can be photographed and the photo scanned anywhere. The screen of the shop, hub, store or business holding a bag (and
 * of the driver carrying it) shows instead a code that changes every 30 seconds: the window's number, then a MAC of it made
 * with a key of its own that is never shown or printed — so a photo of the printed tag cannot make one, and a photo of the
 * screen is dead within a minute or so. The printed tag stays the bag's number and the back-up.
 */
export const STICKER_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; // no 0 or O, no 1, I or L: read off paper without doubt
export const CHECK_LENGTH = 6;
export const SECRET_LENGTH = 24;
export const WRONG_TO_CLOSE = 5;
/** A live code changes this often. */
export const LIVE_WINDOW_MS = 30_000;
/** …and is good while its own window runs and this long after: time to scan it and send it over a thin connection. */
export const LIVE_GRACE_MS = 45_000;
/** The live code: the window's number in this many characters, then the MAC in the rest — as long as a printed secret. */
const LIVE_HEAD = 6;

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
  /**
   * 2026-12-05 — the wrong codes counted since the last right one (check codes typed, secrets scanned): the same one again
   * is refused and not counted twice, as a badge's is. The last TRIED_KEPT; cleared with `wrong`.
   */
  tried?: string[];
  /** 2026-12-04 — the key its live code is made with (hex): never shown, never printed. Made new with the sticker. */
  liveKey?: string;
}

/**
 * 2026-12-04 — how a QR code's secret stands against a sticker, counting nothing: the one printed on it; the live code of
 * a screen, while it is good ('live') or after ('late'); or neither ('other': an old tag, a made-up one).
 */
export type QrSeen = 'printed' | 'live' | 'late' | 'other';

/** A live code as a screen shows it: the QR code's text, the check code under it, and when to ask for the next one. */
export interface LiveLabel extends StickerLabel {
  changesAt: string;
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

/**
 * 2026-12-04 — A SLIP, NOT A GUESS: a code one character off the right one, or with two side by side swapped, is the right
 * code mistyped by somebody reading it off a phone or a sticker. Refused in the same words as any wrong code and counted
 * nowhere: a guesser learns nothing from it, the answer being the same. First for a driver's badge (FleetService.badgeShown);
 * 2026-12-05 for a sticker's and a tag's check code too (the owner: "Improve as recommended").
 */
export function slipOf(right: string, typed: string): boolean {
  if (right.length !== typed.length || right === typed) return false;
  const off: number[] = [];
  for (let i = 0; i < right.length; i += 1) {
    if (right[i] === typed[i]) continue;
    off.push(i);
    if (off.length > 2) return false;
  }
  if (off.length === 1) return true;
  return off[1] === off[0] + 1 && right[off[0]] === typed[off[1]] && right[off[1]] === typed[off[0]];
}

/** How many wrong codes a sticker remembers having counted, so the same one again counts once (StickerRecord.tried). */
export const TRIED_KEPT = 20;

/** A check code as typed: capitals, no spaces or dashes (it is printed in two groups of three). */
export function checkTyped(typed: string | undefined): string {
  return (typed ?? '').toUpperCase().replace(/[\s-]/g, '');
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

const windowOf = (ms: number): number => Math.floor(ms / LIVE_WINDOW_MS);

/** A number written in the sticker alphabet, in `length` characters. */
function inAlphabet(n: number, length: number): string {
  let s = '';
  for (let i = 0; i < length; i++) {
    s = STICKER_ALPHABET[n % STICKER_ALPHABET.length] + s;
    n = Math.floor(n / STICKER_ALPHABET.length);
  }
  return s;
}

function fromAlphabet(s: string): number | undefined {
  let n = 0;
  for (const c of s) {
    const d = STICKER_ALPHABET.indexOf(c);
    if (d < 0) return undefined;
    n = n * STICKER_ALPHABET.length + d;
  }
  return n;
}

/** One kind of sticker's secrets and check codes, by the id of what it is on. */
export class StickerProofs {
  private readonly kept: PersistentMap<string, StickerRecord>;

  constructor(private readonly storeName: string) {
    this.kept = new PersistentMap<string, StickerRecord>(storeName);
  }

  /** The MAC part of a live code: the window, under the sticker's own live key. */
  private liveMac(key: string, id: string, w: number): string {
    const mac = createHmac('sha256', Buffer.from(key, 'hex')).update(`${this.storeName}:${id}:${w}`).digest();
    let s = '';
    for (let i = 0; i < SECRET_LENGTH - LIVE_HEAD; i++) s += STICKER_ALPHABET[mac[i] % STICKER_ALPHABET.length];
    return s;
  }

  /** Its record with a live key: a sticker made before live codes were is given one, once. */
  private withLiveKey(id: string, now: number): StickerRecord & { liveKey: string } {
    const rec = this.of(id, now);
    if (rec.liveKey) return rec as StickerRecord & { liveKey: string };
    const keyed = { ...rec, liveKey: randomBytes(32).toString('hex') };
    this.kept.set(id, keyed);
    return keyed;
  }

  /**
   * 2026-12-04 — the code a screen shows for it now, and when it changes. It is made from a key nobody is shown, so only
   * this server makes it, for whoever holds the thing it is on.
   */
  live(kind: StickerKind, id: string, code: string, now: number = Date.now()): LiveLabel {
    const rec = this.withLiveKey(id, now);
    const w = windowOf(now);
    return { qr: `sbg:${kind}:${code}:${inAlphabet(w, LIVE_HEAD)}${this.liveMac(rec.liveKey, id, w)}`, check: rec.check, changesAt: new Date((w + 1) * LIVE_WINDOW_MS).toISOString() };
  }

  /** 2026-12-04 — how a scanned secret stands against this sticker, counting nothing (QrSeen). */
  seen(id: string, secret: string, now: number = Date.now()): QrSeen {
    const rec = this.kept.get(id);
    if (!rec) return 'other';
    if (same(secret, rec.secret)) return 'printed';
    if (!rec.liveKey || secret.length !== SECRET_LENGTH) return 'other';
    const w = fromAlphabet(secret.slice(0, LIVE_HEAD));
    if (w === undefined || w > windowOf(now)) return 'other';
    if (!same(secret.slice(LIVE_HEAD), this.liveMac(rec.liveKey, id, w))) return 'other';
    return now - w * LIVE_WINDOW_MS <= LIVE_WINDOW_MS + LIVE_GRACE_MS ? 'live' : 'late';
  }

  /** Its secret and check code, made the first time they are asked for. */
  of(id: string, now: number = Date.now()): StickerRecord {
    const kept = this.kept.get(id);
    if (kept) return kept;
    return this.renew(id, now);
  }

  /** A new secret and check code: the sticker printed before stops working, and typing is open — and its live codes with it. */
  renew(id: string, now: number = Date.now()): StickerRecord {
    const fresh: StickerRecord = { secret: freshStickerCode(SECRET_LENGTH), check: freshStickerCode(CHECK_LENGTH), issuedAt: new Date(now).toISOString(), wrong: 0, liveKey: randomBytes(32).toString('hex') };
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
   *
   * 2026-12-04 — a live code off a screen is a right QR code too, even one that reached us late: whether a late one, or a
   * printed one, counts where the phone was is the caller's (MdpService.assertAtBag), asked before this.
   *
   * 2026-12-05 — THE BADGE'S RULES FOR A STICKER'S CHECK CODE (the owner: "Improve as recommended"): a slip of the right
   * check code (slipOf) is refused in the same words and counted nowhere, and a wrong code already counted — typed, or a
   * secret scanned — is refused again without counting twice. Five DIFFERENT wrong ones still close typing.
   */
  prove(id: string, given: StickerProofInput | undefined, words: ProofWords, now: number = Date.now()): ShownBy {
    const rec = this.of(id, now);
    const { secret } = stickerParts(given?.qr);
    if (secret !== undefined) {
      if (this.seen(id, secret, now) !== 'other') {
        if (rec.wrong || rec.closedAt || rec.tried) this.kept.set(id, { ...rec, wrong: 0, closedAt: undefined, tried: undefined });
        return 'scanned';
      }
      if (!rec.tried?.includes(secret)) this.countWrong(id, rec, now, secret);
      throw refused('INVALID_INPUT', words.otherQr, { field: 'qr' });
    }
    const check = checkTyped(given?.check);
    if (!check) throw refused('FIELD_REQUIRED', words.needed, { field: 'check' });
    if (rec.closedAt) throw refused('CODE_LOCKED', words.closed, { field: 'check' });
    if (same(check, rec.check)) {
      if (rec.wrong || rec.tried) this.kept.set(id, { ...rec, wrong: 0, tried: undefined });
      return 'typed';
    }
    if (slipOf(rec.check, check) || rec.tried?.includes(check)) throw refused('CHECK_CODE_WRONG', words.wrongCheck, { field: 'check' });
    const closed = this.countWrong(id, rec, now, check);
    throw refused(closed ? 'CODE_LOCKED' : 'CHECK_CODE_WRONG', closed ? words.closed : words.wrongCheck, { field: 'check' });
  }

  /** One more wrong one, kept with the code that was wrong; true when it closed typing. */
  private countWrong(id: string, rec: StickerRecord, now: number, code: string): boolean {
    const wrong = rec.wrong + 1;
    const closes = wrong >= WRONG_TO_CLOSE && !rec.closedAt;
    const tried = [...(rec.tried ?? []), code].slice(-TRIED_KEPT);
    this.kept.set(id, { ...rec, wrong, tried, ...(closes ? { closedAt: new Date(now).toISOString() } : {}) });
    return closes || Boolean(rec.closedAt);
  }
}
