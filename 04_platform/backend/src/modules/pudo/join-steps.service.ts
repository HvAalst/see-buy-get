import { Injectable } from '@nestjs/common';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { PresenceService } from '../../foundation/presence/presence.service';
import { signupCountsOn } from './country-checklist';
import { JOIN_ROLES, JOIN_STEPS, JOIN_STEPS_KEPT_DAYS, JOIN_STEPS_READ_DAYS, type JoinRole, type JoinStepName, type JoinStepRow, type JoinStepsView } from './join-steps.types';

const DAY_MS = 86_400_000;
/** The steps before a sign-up knows its country are counted under this, and shown as no country at all. */
const NO_COUNTRY = '-';

interface StepDay {
  reached: number;
  passed: number;
}

/**
 * 2026-12-25 — THE COUNT OF EACH SIGN-UP STEP (join-steps.types.ts).
 *
 * The front page says "this step is on screen now" once per step of a sign-up, and "they went on from that one". Both are
 * added to the day's count for that country, kind of account and step. NOTHING ELSE IS KEPT: the door takes no sign-in,
 * reads no address of the caller into the record, and two steps of one sign-up cannot be told from two people's.
 *
 * WHAT IT IS GOOD FOR: reached less passed is where sign-ups stop. The door is open to everybody, so the figures are for
 * steering — which step loses most people — and never a record of anybody. Anybody can add to them, at the door's own
 * limit per caller; nobody can take from them.
 *
 * A country is counted only where the network takes sign-ups (PresenceService): anything else typed at the door is counted
 * with the steps that have no country yet, so the door cannot be made to write a row per made-up code. And a country that
 * turned the count off (country-checklist.ts `signup_counts`) is not counted at all: not under its name, not under none.
 */
@Injectable()
export class JoinStepsService {
  private readonly days = new PersistentMap<string, StepDay>('join-step-days'); // `${day}|${country}|${role}|${step}`
  private prunedOn = '';

  constructor(private readonly presence: PresenceService) {}

  /** One step came on screen; and, going on, the step before it was passed. */
  note(input: { role: string; step: string; country?: string; after?: string; afterCountry?: string }, now: number = Date.now()): void {
    if (!isRole(input.role) || !isStep(input.step)) return;
    const day = dayOf(now);
    const here = this.countryOf(input.country);
    if (here) this.add(day, here, input.role, input.step, 'reached');
    // Going back and forward again is one step passed once: the front page says each only once per sign-up.
    const before = this.countryOf(input.afterCountry);
    if (before && isStep(input.after) && input.after !== input.step) this.add(day, before, input.role, input.after, 'passed');
    this.prune(now);
  }

  /** Every step counted in the last `days` days, summed: the one that stops most people first. */
  read(days: number = JOIN_STEPS_READ_DAYS, now: number = Date.now()): JoinStepsView {
    const span = Math.min(Math.max(Math.floor(days) || JOIN_STEPS_READ_DAYS, 1), JOIN_STEPS_KEPT_DAYS);
    const since = dayOf(now - (span - 1) * DAY_MS);
    const sums = new Map<string, JoinStepRow>();
    for (const [key, counted] of this.days.entries()) {
      const [day, country, role, step] = key.split('|');
      if (day < since || !isRole(role) || !isStep(step)) continue;
      const id = `${country}|${role}|${step}`;
      const row = sums.get(id) ?? { ...(country === NO_COUNTRY ? {} : { country }), role, step, reached: 0, passed: 0, stopped: 0 };
      row.reached += counted.reached;
      row.passed += counted.passed;
      sums.set(id, row);
    }
    const items = [...sums.values()].map((row) => ({ ...row, stopped: row.step === 'done' ? 0 : Math.max(0, row.reached - row.passed) }));
    items.sort((a, b) => b.stopped - a.stopped || b.reached - a.reached || `${a.country ?? ''}${a.role}${a.step}`.localeCompare(`${b.country ?? ''}${b.role}${b.step}`));
    return { since, days: span, items };
  }

  private add(day: string, country: string, role: JoinRole, step: JoinStepName, what: keyof StepDay): void {
    const key = `${day}|${country}|${role}|${step}`;
    const counted = this.days.get(key) ?? { reached: 0, passed: 0 };
    counted[what] += 1;
    this.days.set(key, counted);
  }

  /** A country the network takes sign-ups in, or the place of the steps that have none yet — and nothing where the country turned the count off. */
  private countryOf(country: string | undefined): string | undefined {
    const c = (country ?? '').trim().toUpperCase();
    if (!/^[A-Z]{2}$/.test(c) || !this.presence.can(c, 'signUp')) return NO_COUNTRY;
    return signupCountsOn(c) ? c : undefined;
  }

  /** Days older than the 90 kept are dropped, once a day. */
  private prune(now: number): void {
    const today = dayOf(now);
    if (this.prunedOn === today) return;
    this.prunedOn = today;
    const oldest = dayOf(now - (JOIN_STEPS_KEPT_DAYS - 1) * DAY_MS);
    for (const key of [...this.days.keys()]) if (key.slice(0, 10) < oldest) this.days.delete(key);
  }
}

function dayOf(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}
function isRole(v: string | undefined): v is JoinRole {
  return (JOIN_ROLES as readonly string[]).includes(v ?? '');
}
function isStep(v: string | undefined): v is JoinStepName {
  return (JOIN_STEPS as readonly string[]).includes(v ?? '');
}
