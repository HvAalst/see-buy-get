import { Injectable, Optional } from '@nestjs/common';
import { PersistentMap } from '../../foundation/store/persistent-map';
import type { BegunFormView } from './begun-form.types';
import { BusinessService } from './business.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';

/** Three days, as the load kept on a phone (2026-11-03): long enough for a weekend, too short to become an archive. */
export const BEGUN_KEEP_MS = 3 * 24 * 60 * 60_000;
/** The longest form there is, many times over; a file is never in one (its bytes are not kept). */
export const BEGUN_MAX_BYTES = 64 * 1024;
/** How many of one person's forms are kept in one business; past it, the one left alone longest goes. */
export const BEGUN_MOST = 20;
/** Which form: a name the app gives it, and the record it is for where it is for one ("invoice:FRT-1"). */
const KIND = /^[a-z][A-Za-z0-9:_-]{1,79}$/;

interface Begun {
  /** The business it was begun in — or, 2026-12-26, the fleet. */
  businessDid: string;
  personDid: string;
  kind: string;
  form: Record<string, unknown>;
  savedAt: number;
}

/**
 * WHAT ONE PERSON BEGAN TYPING IN ONE BUSINESS, OR ONE FLEET'S OFFICE (begun-form.types.ts). Theirs alone: not their colleagues', not
 * staff's, in no list and no search. Gone when it is sent, when they start again, after three days, and when they leave the business.
 */
@Injectable()
export class BegunFormService {
  private readonly store = new PersistentMap<string, Begun>('pudo-begun-forms');

  constructor(@Optional() businesses?: BusinessService) {
    businesses?.onMemberGone((businessDid, personDid) => this.forget((b) => b.businessDid === businessDid && b.personDid === personDid));
  }

  read(businessDid: string, personDid: string, kind: string, now: number = Date.now()): BegunFormView | undefined {
    const begun = this.store.get(keyOf(businessDid, personDid, kind));
    if (!begun || begun.savedAt + BEGUN_KEEP_MS <= now) return undefined;
    return { form: begun.form, savedAt: new Date(begun.savedAt).toISOString() };
  }

  keep(businessDid: string, personDid: string, kind: string, form: Record<string, unknown>, now: number = Date.now()): void {
    if (!KIND.test(kind)) throw refused('VALIDATION_FAILED', said('refuse.begunForm.noSuchForm'), { field: 'kind' });
    if (Buffer.byteLength(JSON.stringify(form)) > BEGUN_MAX_BYTES) throw refused('VALIDATION_FAILED', said('refuse.begunForm.tooLong'), { field: 'form' });
    this.sweep(now);
    this.store.set(keyOf(businessDid, personDid, kind), { businessDid, personDid, kind, form, savedAt: now });
    const mine = [...this.store.values()].filter((b) => b.businessDid === businessDid && b.personDid === personDid).sort((a, b) => a.savedAt - b.savedAt);
    for (const old of mine.slice(0, Math.max(0, mine.length - BEGUN_MOST))) this.store.delete(keyOf(old.businessDid, old.personDid, old.kind));
  }

  drop(businessDid: string, personDid: string, kind: string): void {
    this.store.delete(keyOf(businessDid, personDid, kind));
  }

  /** Those whose three days are over (begun-form.sweeper.ts, every hour). */
  sweep(now: number = Date.now()): void {
    this.forget((b) => b.savedAt + BEGUN_KEEP_MS <= now);
  }

  /** A closed account: whatever they had begun, in any business. */
  forgetPerson(personDid: string): void {
    this.forget((b) => b.personDid === personDid);
  }

  private forget(which: (b: Begun) => boolean): void {
    for (const b of [...this.store.values()]) if (which(b)) this.store.delete(keyOf(b.businessDid, b.personDid, b.kind));
  }
}

const keyOf = (businessDid: string, personDid: string, kind: string): string => `${businessDid}|${personDid}|${kind}`;
