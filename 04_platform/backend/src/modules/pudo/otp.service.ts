import { Injectable, Optional } from '@nestjs/common';
import { refused } from './notice-words/refuse';
import { said, type Said } from './notice-words/say';
import { randomInt, timingSafeEqual } from 'crypto';
import { normalizePhone } from '../../foundation/identity/phone';
import { REVIEW_CODE } from '../../foundation/runtime/review-code';
import { SmsService } from '../../foundation/sms/sms.service';
import { testerCodeMatches, type TesterCodeHeld } from '../../foundation/presence/tester-code';
import { PersonService } from './person.service';

/** 429 — a retryable rate-limit rejection (RATE_LIMITED carries status 429 + retryable in the registry). */
const tooManyRequests = (s: Said) => refused('RATE_LIMITED', s);

/** How long a code works, in minutes. The text that carries it says so. */
export const OTP_TTL_MINUTES = 10;
const OTP_TTL_MS = OTP_TTL_MINUTES * 60 * 1000;
/** A verified phone does not stay verified forever — sign-up must follow verification promptly. */
const VERIFIED_TTL_MS = 30 * 60 * 1000;
/** Wrong-code attempts before the code is burned. */
const MAX_ATTEMPTS = 5;
/** Minimum gap between two code requests for the same number. */
const RESEND_COOLDOWN_MS = 60 * 1000;
/** Codes per number per rolling day. */
const MAX_PER_DAY = 10;
/**
 * Sign-ups a verification may have refused because the details belong to an existing account. A typo is
 * human, so it is more than one; after that the verification is spent — otherwise one verified phone could
 * ask the register about every national ID there is, and a refusal that names the field is an answer.
 */
export const MAX_REFUSALS_PER_VERIFICATION = 3;
const DAY_MS = 24 * 60 * 60 * 1000;
interface CodeEntry {
  code: string;
  expires: number;
  attempts: number;
  /** The review code (000000), not one that was texted: it may make an account, never open one. */
  review?: boolean;
  /** 2026-12-20 — a tester's code made in the console: only its fingerprint is held, and it is treated as the review code is. */
  tester?: TesterCodeHeld;
}

interface RateEntry {
  lastRequestAt: number;
  windowStart: number;
  count: number;
  /** How it stood before the newest request — `null` when that request was the number's first. See `notSent`. */
  before?: { lastRequestAt: number; windowStart: number; count: number } | null;
}

/**
 * OtpService — phone-number verification for participant onboarding. A field operator's phone is
 * mandatory: the control tower uses it to reach them on escalation, and it anchors GPS tracking. We
 * issue a short numeric code (returned in the sandbox — texted by the door that asked, `auth/phone/request`,
 * anywhere else), then mark the number verified once the code is confirmed. Account sign-up will not provision an entity for an
 * unverified phone.
 *
 * Hardened in S0: 6-digit codes, attempt lockout, resend cooldown, a daily cap, E.164 normalization
 * (so `0712 345 678`, `+254712345678` and `254712345678` are one number rather than three) and an
 * expiry on the verified set.
 */
@Injectable()
export class OtpService {
  private readonly codes = new Map<string, CodeEntry>();
  private readonly verified = new Map<string, number>(); // phone -> expiry
  private readonly rates = new Map<string, RateEntry>();
  private readonly refusals = new Map<string, number>(); // phone -> sign-ups refused on this verification
  /** Numbers verified with the review code, not a texted one. */
  private readonly byReview = new Set<string>();
  /** 2026-12-23 — numbers whose person typed a tester's code made for an account that was already there. */
  private readonly byTester = new Set<string>();

  // Optional so the specs that build this by hand keep compiling; the review code's last guard reads it.
  constructor(
    @Optional() private readonly persons?: PersonService,
    // 2026-11-16 — a code typed in tells the routes which one got it there (the plan "Sign-in codes beyond Twilio SMS", D4).
    @Optional() private readonly sms?: SmsService,
  ) {}

  /**
   * Normalize to E.164 via the shared normalizer (foundation/identity/phone). Without this, rate limits
   * and the verified set are trivially bypassed by re-typing the same number in a different format — and,
   * since S20, the OTP-verified number must hash to the SAME identity key the Person is stored under, so
   * the two paths share one normalizer rather than each keeping their own.
   */
  private norm(phone: string): string {
    return normalizePhone(phone);
  }

  /** The number a code would go to, as E.164 — or the refusal a number that cannot be one gets. Nothing is counted. */
  phoneFor(phone: string): string {
    const p = this.norm(phone);
    if (p.replace(/\D/g, '').length < 9) throw refused('PHONE_INVALID', said('refuse.otp.phoneInvalid'));
    return p;
  }

  /**
   * Issue a 6-digit code for a phone (returned here; the door that asked texts it). `review`: the review code, 000000,
   * for a number with no account while codes cannot be texted (foundation/runtime/review-code.ts) — the door decides.
   */
  request(phone: string, opts: { review?: boolean; standIn?: string; tester?: TesterCodeHeld } = {}): { sent: boolean; code: string } {
    const p = this.phoneFor(phone);
    this.assertWithinRate(p);

    // THE SAME CODE WHILE THE ONE TEXTED IS STILL GOOD (the owner, 2026-11-01): a phone's browser drops the page while
    // its owner reads the text, and a new code asked for then made the one they were reading wrong. Sent again, with its
    // first expiry, and burned by five wrong tries as before. Not the review code, nor the owner's stand-in.
    const held = this.codes.get(p);
    const now = Date.now();
    if (!opts.standIn && !opts.review && !opts.tester && held && !held.review && held.expires > now && held.attempts < MAX_ATTEMPTS) return { sent: true, code: held.code };

    // The owner's stand-in code (foundation/runtime/standin-code.ts) is the number's own: it is no review code.
    // 2026-12-20 — a tester's code made in the console: the tester already holds it; it makes an account, never opens one.
    if (opts.tester) {
      this.codes.set(p, { code: '', expires: now + OTP_TTL_MS, attempts: 0, review: true, tester: opts.tester });
      return { sent: true, code: '' };
    }
    const code = opts.standIn ?? (opts.review ? REVIEW_CODE : String(randomInt(0, 1_000_000)).padStart(6, '0'));
    this.codes.set(p, { code, expires: now + OTP_TTL_MS, attempts: 0, ...(opts.review ? { review: true } : {}) });
    return { sent: true, code };
  }

  /**
   * THE CODE JUST ISSUED COULD NOT BE TEXTED. The try is given back: the person may ask again at once, and it does
   * not count against the number's day — a provider's bad minute is not theirs to wait out, and ten of them must
   * not lock a number until tomorrow.
   *
   * The code itself STAYS GOOD. "Could not be sent" includes "got no answer in time", and a text that only seemed
   * to fail may still arrive: it should then work. Asking again replaces it, as asking again always does.
   */
  notSent(phone: string): void {
    const p = this.norm(phone);
    const rate = this.rates.get(p);
    if (!rate || rate.before === undefined) return;
    if (rate.before === null) this.rates.delete(p);
    else this.rates.set(p, { ...rate.before });
  }

  /** Confirm the code → marks the phone verified. Burns the code after MAX_ATTEMPTS wrong tries. */
  verify(phone: string, code: string): { verified: boolean } {
    const p = this.norm(phone);
    const entry = this.codes.get(p);
    if (!entry || entry.expires < Date.now()) {
      this.codes.delete(p);
      throw refused('OTP_INVALID', said('refuse.otp.wrongOrExpired'));
    }

    if (!(entry.tester ? testerCodeMatches(entry.tester, code) : OtpService.safeEqual(entry.code, (code || '').trim()))) {
      entry.attempts += 1;
      if (entry.attempts >= MAX_ATTEMPTS) {
        this.codes.delete(p); // burn it — a 6-digit code must not be brute-forceable
        throw refused('OTP_LOCKED', said('refuse.otp.locked'));
      }
      throw refused('OTP_INVALID', said('refuse.otp.wrongOrExpired'));
    }

    this.codes.delete(p);
    if (!entry.review) this.sms?.codeEntered?.(p);
    this.verified.set(p, Date.now() + VERIFIED_TTL_MS);
    this.refusals.delete(p); // a fresh verification, a fresh allowance
    if (entry.review) this.byReview.add(p);
    else this.byReview.delete(p);
    if (entry.tester?.forAccount) this.byTester.add(p);
    else this.byTester.delete(p);
    return { verified: true };
  }

  /**
   * 2026-11-04 — A NUMBER PROVEN ANOTHER WAY THAN BY A CODE TYPED: the number a signed-in app's codes already go to, carried
   * to a sign-up on the same phone (AccountService.takeCarry). It counts as a code typed, for as long.
   */
  vouch(phone: string): void {
    const p = this.norm(phone);
    this.verified.set(p, Date.now() + VERIFIED_TTL_MS);
    this.refusals.delete(p);
    this.byReview.delete(p);
    this.byTester.delete(p);
  }

  /**
   * 2026-12-23 — A TESTER'S CODE, TYPED FOR AN ACCOUNT THAT WAS THERE (foundation/presence/tester-code.ts). `isVerified` stays no:
   * a code staff can make opens no account. The two doors that ask this one too give it no more than it is worth: a phone or
   * browser confirmed, where the PIN is still asked (identity/device), and a new PIN behind the code to the account's own
   * email (identity/enroll).
   */
  testerConfirms(phone: string): boolean {
    const p = this.norm(phone);
    return this.byTester.has(p) && (this.verified.get(p) ?? 0) >= Date.now();
  }

  isVerified(phone: string): boolean {
    const p = this.norm(phone);
    const expires = this.verified.get(p);
    if (!expires) return false;
    if (expires < Date.now()) {
      this.verified.delete(p);
      return false;
    }
    /*
     * THE REVIEW CODE NEVER OPENS AN ACCOUNT. It is given only to a number nobody holds; if somebody signed up with that
     * number in the half hour since, this verification would now open THEIR account (a code to a number is how a person
     * signs in): it proves nothing, so it counts for nothing. Read at every door, here, rather than at each of them.
     */
    if (this.byReview.has(p) && (!this.persons || this.persons.findByPhone(p))) return false;
    return true;
  }

  /** Used by sign-up to consume the verification (a phone verifies one account). */
  consume(phone: string): void {
    const p = this.norm(phone);
    this.verified.delete(p);
    this.refusals.delete(p);
    this.byReview.delete(p);
    this.byTester.delete(p);
  }

  /**
   * A sign-up on this verification was refused because its details are already registered. Counted, and
   * the verification spent once the allowance is used — the next attempt is asked to verify again.
   */
  noteRefusal(phone: string): void {
    const p = this.norm(phone);
    const count = (this.refusals.get(p) ?? 0) + 1;
    if (count >= MAX_REFUSALS_PER_VERIFICATION) {
      this.consume(p);
      return;
    }
    this.refusals.set(p, count);
  }

  // --- internals ---

  private assertWithinRate(p: string): void {
    const now = Date.now();
    const rate = this.rates.get(p);
    if (!rate) {
      this.rates.set(p, { lastRequestAt: now, windowStart: now, count: 1, before: null });
      return;
    }
    // Taken before anything moves, a new day's reset included: what is given back is exactly how it stood.
    const before = { lastRequestAt: rate.lastRequestAt, windowStart: rate.windowStart, count: rate.count };
    if (now - rate.windowStart > DAY_MS) {
      rate.windowStart = now;
      rate.count = 0;
    }
    if (now - rate.lastRequestAt < RESEND_COOLDOWN_MS) {
      const wait = Math.ceil((RESEND_COOLDOWN_MS - (now - rate.lastRequestAt)) / 1000);
      throw tooManyRequests(said('refuse.otp.wait', { wait }));
    }
    if (rate.count >= MAX_PER_DAY) {
      throw tooManyRequests(said('refuse.otp.tooManyToday'));
    }
    rate.lastRequestAt = now;
    rate.count += 1;
    rate.before = before;
  }

  private static safeEqual(a: string, b: string): boolean {
    const bufA = Buffer.from(a);
    const bufB = Buffer.from(b);
    return bufA.length === bufB.length && timingSafeEqual(bufA, bufB);
  }
}
