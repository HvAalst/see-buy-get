import { Injectable } from '@nestjs/common';
import { createHash, randomBytes, randomInt } from 'crypto';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import type { TvAskedView } from './tv.types';

/** A screen that shows a code and waits to be connected: only its secret's fingerprint is held. */
export interface TvAsk {
  code: string;
  keyHash: string;
  until: number;
}

/** How long a code on a screen works. */
export const TV_CODE_MS = 10 * 60_000;
/** Screens waiting at once: past it the one waiting longest is let go, and shows a new code by itself. */
export const TV_MOST_WAITING = 5_000;
/** Eight of these: nothing that reads as another (no 0/O, 1/I/L). */
const CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';

/** A code nobody is shown now: a television's, or (2026-12-26) a computer's beside a sign-in. */
export function screenCode(taken: (code: string) => boolean): string {
  let code = '';
  do {
    code = '';
    for (let i = 0; i < 8; i++) code += CODE_ALPHABET[randomInt(0, CODE_ALPHABET.length)];
  } while (taken(code));
  return code;
}

/** As typed or scanned: any case, with or without a dash or spaces. */
export const tvCodeOf = (typed: string): string => String(typed ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
export const keyFingerprint = (secret: string): string => createHash('sha256').update(secret).digest('hex');
/** The name a screen is given: one line, forty characters at most. */
export const screenNameOf = (typed: string): string => (typed ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);

/**
 * 2026-12-24 — THE CODES ON SCREENS WAITING TO BE CONNECTED (tv.types.ts). A screen asks for a code with nobody signed in; whoever
 * may connect a screen scans it on their own signed-in phone, and the screen's secret becomes its key. The secret is given to the
 * screen once, at the start, and only its fingerprint is held here — so what opens a board is never shown on a screen, never on a
 * phone, and never kept by us.
 *
 * Held in memory and nowhere else: a code lives ten minutes, and there is one writer (store-postgres). A server started again
 * forgets the codes; a screen that asks after one is told it is gone, and shows another by itself.
 */
@Injectable()
export class TvService {
  private readonly byCode = new Map<string, TvAsk>();
  private readonly byKey = new Map<string, TvAsk>();

  /** A code for a screen to show, and its secret. */
  ask(now: number = Date.now()): TvAskedView {
    this.sweep(now);
    while (this.byCode.size >= TV_MOST_WAITING) this.drop([...this.byCode.values()][0]);
    const code = screenCode((c) => this.byCode.has(c));
    const secret = randomBytes(32).toString('base64url');
    const ask: TvAsk = { code, keyHash: keyFingerprint(secret), until: now + TV_CODE_MS };
    this.byCode.set(code, ask);
    this.byKey.set(ask.keyHash, ask);
    return { code, secret, seconds: TV_CODE_MS / 1000 };
  }

  /** The screen that shows this code now — or refused, in words. Reads only: the code is spent by `taken`, once nothing can refuse it. */
  showing(typed: string, now: number = Date.now()): TvAsk {
    const ask = this.byCode.get(tvCodeOf(typed));
    if (!ask || ask.until <= now) throw refused('NOT_FOUND', said('refuse.tv.codeWrong'), { field: 'code' });
    return ask;
  }

  /** The code is spent: this screen is connected, and no other phone connects it with the same code. */
  taken(ask: TvAsk): void {
    this.drop(ask);
  }

  /** Whether a screen with this secret is still waiting to be connected. */
  waits(keyHash: string, now: number = Date.now()): boolean {
    const ask = this.byKey.get(keyHash);
    return Boolean(ask && ask.until > now);
  }

  private sweep(now: number): void {
    // The oldest first: every code lives as long, so the first one still good ends the sweep.
    for (const ask of this.byCode.values()) {
      if (ask.until > now) break;
      this.drop(ask);
    }
  }

  private drop(ask: TvAsk): void {
    this.byCode.delete(ask.code);
    this.byKey.delete(ask.keyHash);
  }
}
