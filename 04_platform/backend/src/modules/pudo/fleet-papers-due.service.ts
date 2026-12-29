import { inCountry } from '../../foundation/mail/mail.desks';
import { Injectable, OnApplicationBootstrap, OnModuleDestroy, Optional } from '@nestjs/common';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { MailService } from '../../foundation/mail/mail.service';
import { signupPapersOn } from './country-checklist';
import { FleetManagerService } from './fleet-manager.service';
import type { FleetManager } from './fleet.types';
import { PersonService } from './person.service';

/** A fleet signed up without its papers is reminded after 3 days and after 10, and its sign-up is removed after 30. */
export const PAPERS_FIRST_DAYS = 3;
export const PAPERS_LAST_DAYS = 10;
export const PAPERS_RELEASE_DAYS = 30;
/** Never removed sooner than this after the last reminder went out: the date in that email is always a week ahead or more. */
export const PAPERS_AFTER_LAST_DAYS = 7;
const SWEEP_MS = 6 * 60 * 60 * 1000;
const DAY_MS = 86_400_000;

/** One sign-up's clock: since when its papers are awaited, which reminders went, and when it was removed. Nothing of the person. */
export interface PapersDue {
  since: string;
  first?: string;
  last?: string;
  released?: string;
  country?: string;
}

/**
 * 2026-12-25 — A FLEET SIGNED UP WITHOUT ITS PAPERS IS REMINDED, AND IN THE END LET GO (the owner, standing before the four
 * papers: "noticed that I wouldn't get much further" — since that day a fleet may sign up and send them later).
 *
 * Later needs an end. A sign-up waiting for papers holds its company's registration, tax and licence numbers — nobody else
 * can sign that company up — and its owner's name and ID number, for a fleet that may never come back. So, by the common
 * practice for an application left unfinished: an email after 3 days, a last one after 10 naming the day, and after 30 days
 * the sign-up is REMOVED with everything typed for it. The person's own sign-in stays; they sign the fleet up again whenever
 * they like. Papers that came back from our staff start the same clock again, from the day they came back.
 *
 * Nothing is removed without the last reminder having gone at least a week before: a mail that could not be sent, or a
 * country that switched this on late, moves the day rather than skipping the warning. A country turns all of it off with one
 * switch (country-checklist.ts `signup_papers`): then its fleets wait as long as they like.
 *
 * What stays of a sign-up removed: this clock — its dates and its country — so "how many sign-ups lapsed" stays answerable.
 */
@Injectable()
export class FleetPapersDueService implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly due = new PersistentMap<string, PapersDue>('fleet-papers-due'); // fleet DID → its clock
  private timer?: ReturnType<typeof setInterval>;

  constructor(
    private readonly managers: FleetManagerService,
    private readonly persons: PersonService,
    @Optional() private readonly mail?: MailService,
  ) {}

  onApplicationBootstrap(): void {
    void this.sweep().catch(() => undefined);
    this.timer = setInterval(() => void this.sweep().catch(() => undefined), SWEEP_MS);
    this.timer.unref?.();
  }

  onModuleDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  /**
   * THE DAY A WAITING SIGN-UP IS REMOVED UNLESS ITS PAPERS COME — what its own person reads beside it on the front page.
   * Nothing for a fleet whose papers are with us or checked, one staff registered, or one in a country that turned this off.
   */
  papersBy(m: Pick<FleetManager, 'did' | 'status' | 'signedUpAt' | 'kycRejection' | 'jurisdiction'>, now: number = Date.now()): string | undefined {
    if (!waits(m)) return undefined;
    const since = sinceOf(m);
    const row = this.due.get(m.did);
    return new Date(releaseAt(since, row?.since === since ? row.last : undefined, now)).toISOString();
  }

  /** One pass: the reminders that are due, and the sign-ups whose day has come. */
  async sweep(now: number = Date.now()): Promise<{ reminded: number; released: number }> {
    const done = { reminded: 0, released: 0 };
    // No mail, no warning; and nothing is removed that was not warned.
    if (!this.mail) return done;
    for (const m of this.managers.list()) {
      if (!waits(m) || !m.contactEmail) continue;
      const since = sinceOf(m);
      const kept = this.due.get(m.did);
      // Papers that came back, or a company signed up again: a new clock.
      const row: PapersDue = kept?.since === since && !kept.released ? kept : { since };
      const age = now - Date.parse(since);
      const to = { address: m.contactEmail, name: m.companyName, ...inCountry(m.jurisdiction) };
      if (row.last && now >= releaseAt(since, row.last, now)) {
        const gone = this.managers.releaseSignup(m.did);
        if (!gone) continue;
        this.persons.dropRole('fleet_manager', m.did);
        this.due.set(m.did, { ...row, released: new Date(now).toISOString(), ...(m.jurisdiction ? { country: m.jurisdiction } : {}) });
        done.released += 1;
        void this.mail.send('fleet-papers-due', to, { company: m.companyName, stage: 'released', since, days: PAPERS_RELEASE_DAYS });
      } else if (age >= PAPERS_LAST_DAYS * DAY_MS && !row.last) {
        const at = new Date(now).toISOString();
        const by = new Date(releaseAt(since, at, now)).toISOString();
        if (await this.mail.send('fleet-papers-due', to, { company: m.companyName, stage: 'last', since, by, days: PAPERS_RELEASE_DAYS })) {
          this.due.set(m.did, { ...row, first: row.first ?? at, last: at });
          done.reminded += 1;
        }
      } else if (age >= PAPERS_FIRST_DAYS * DAY_MS && !row.first) {
        const by = new Date(releaseAt(since, undefined, now)).toISOString();
        if (await this.mail.send('fleet-papers-due', to, { company: m.companyName, stage: 'first', since, by, days: PAPERS_RELEASE_DAYS })) {
          this.due.set(m.did, { ...row, first: new Date(now).toISOString() });
          done.reminded += 1;
        }
      }
    }
    return done;
  }
}

/** A fleet that signed itself up, whose papers are with the fleet, in a country that keeps this rule. */
function waits(m: Pick<FleetManager, 'status' | 'signedUpAt' | 'jurisdiction'>): boolean {
  return m.status === 'DRAFT' && Boolean(m.signedUpAt) && signupPapersOn(m.jurisdiction);
}

/** Since when the papers are awaited: the sign-up, or the day they last came back. */
function sinceOf(m: Pick<FleetManager, 'signedUpAt' | 'kycRejection'>): string {
  const back = m.kycRejection?.at;
  return back && back > m.signedUpAt! ? back : m.signedUpAt!;
}

/** Thirty days after the papers were first awaited — and never less than a week after the last reminder (gone, or still to go). */
function releaseAt(since: string, last: string | undefined, now: number): number {
  return Math.max(Date.parse(since) + PAPERS_RELEASE_DAYS * DAY_MS, (last ? Date.parse(last) : now) + PAPERS_AFTER_LAST_DAYS * DAY_MS);
}
