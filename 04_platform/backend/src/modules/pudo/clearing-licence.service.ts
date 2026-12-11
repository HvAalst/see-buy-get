import { Injectable, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { EntityService } from '../../foundation/entity/entity.service';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { nationalRule, ruleState, type NationalRuleId } from '../../foundation/national-rules/national-rules';
import { NotificationService } from './notification.service';
import { refused } from './notice-words/refuse';
import { countryName, day, noticeOf, said } from './notice-words/say';
import type { NoticeKey } from './notice-words/catalog';
import type {
  CheckOutcome,
  ClearingLicence,
  ClearingLicenceList,
  ClearingLicenceStaffRow,
  ClearingLicenceView,
  LicenceAskedCountry,
  LicenceShown,
  LicenceState,
  LicenceWaived,
} from './clearing-licence.types';
import { RUNS_OUT_WARNINGS } from './clearing-licence.types';

/*
 * 2026-12-11 — A CLEARING AGENT'S LICENCE, CHECKED (the clearing-agent plan, part 3; D1 and D4, the owner on 2026-12-11).
 *
 * Where a country's law lets only a licensed or admitted party clear goods for another, the agent records its licence here and
 * two different members of SeeBuyGet staff check it against the authority's own list, each saying where they looked. Each such
 * country's rule is in the register of national rules, so its own staff can set it to warn only or put it on hold when the law
 * changes, and the general flow never names a country.
 *
 *  - A NEW appointment in that country needs a checked licence that runs and is not suspended (`assertMayClear`). A file under
 *    way stays open when it lapses: the fleet-stop pattern, only new work is refused.
 *  - Staff record "suspended by the authority" with its source: new appointments stop at once. Lifted, with its source, it
 *    goes back to what it was.
 *  - The public finder and the directory list an agent as a clearing agent there only once its licence is checked; inside the
 *    apps the others still appear, marked "licence not checked" (D4).
 *  - What anybody but staff reads says what was checked, against which list and when — "SeeBuyGet staff", never a name. No
 *    badge we award (the plan, "what we will not build").
 */

/** The countries whose law asks it, each by its rule in the register. Bulgaria and Romania: none until the lawyer answers L87. */
export const CLEARING_LICENCES: Readonly<Record<string, { rule: NationalRuleId; kind: 'licence' | 'eori'; dated: boolean }>> = {
  KE: { rule: 'ke-clearing-licence', kind: 'licence', dated: true },
  UG: { rule: 'ug-clearing-licence', kind: 'licence', dated: true },
  TZ: { rule: 'tz-clearing-licence', kind: 'licence', dated: true },
  ET: { rule: 'et-clearing-licence', kind: 'licence', dated: true },
  // A customs representative in the Netherlands is established in the EU and registered for customs: its EORI number,
  // checked in the European Commission's EORI check. It does not run out.
  NL: { rule: 'nl-customs-representative', kind: 'eori', dated: false },
};

const MAX_YEARS = 5;
const up = (c: string | undefined) => String(c ?? '').trim().toUpperCase();
const todayOf = (now: number) => new Date(now).toISOString().slice(0, 10);
const keyOf = (entityId: string, country: string) => `${entityId}:${country}`;
/** Whole days from today to a last valid day: 0 on the day itself, below 0 once it has passed. */
const daysTo = (day: string, now: number) => Math.round((Date.parse(`${day}T00:00:00Z`) - Date.parse(`${todayOf(now)}T00:00:00Z`)) / 86_400_000);

@Injectable()
export class ClearingLicenceService {
  private readonly licences = new PersistentMap<string, ClearingLicence>('clearing-licences');

  constructor(
    private readonly entities: EntityService,
    @Optional() private readonly notifications?: NotificationService,
  ) {}

  /* ------------------------------------------------------- where it is asked -- */

  /** Whether a licence is asked in this country now: enforced (refused without), warn (asked, never refused), or not at all. */
  asked(country: string | undefined, now: number = Date.now()): 'enforced' | 'warn' | undefined {
    const c = CLEARING_LICENCES[up(country)];
    if (!c) return undefined;
    const state = ruleState(c.rule, now);
    return state === 'hold' ? undefined : state;
  }

  /** The countries where it is asked now, for the agent's form. */
  askedCountries(now: number = Date.now()): LicenceAskedCountry[] {
    return Object.entries(CLEARING_LICENCES).flatMap(([country, c]) => {
      const rule = this.asked(country, now);
      if (!rule) return [];
      const r = nationalRule(c.rule);
      return [{ country, authority: r.authority, ...(r.list ? { list: r.list } : {}), kind: c.kind, dated: c.dated, rule }];
    });
  }

  /* ----------------------------------------------------------------- reading -- */

  of(entityId: string, country: string): ClearingLicence | undefined {
    return this.licences.get(keyOf(entityId, up(country)));
  }

  /** Its state now: suspended above all; a day passed reads as expired; else as recorded. */
  stateOf(l: ClearingLicence, now: number = Date.now()): LicenceState {
    if (l.state === 'suspended') return 'suspended';
    if (l.validUntil && l.validUntil < todayOf(now)) return 'expired';
    return l.state;
  }

  /** Checked by two, running, not suspended: a new appointment may name it. */
  runs(entityId: string, country: string, now: number = Date.now()): boolean {
    const l = this.of(entityId, country);
    return Boolean(l) && this.stateOf(l!, now) === 'checked';
  }

  /** Listed for strangers as a clearing agent in this country: where a licence is enforced, only once it is checked and runs. */
  listedPublicly(entityId: string, country: string | undefined, now: number = Date.now()): boolean {
    return this.asked(country, now) !== 'enforced' || this.runs(entityId, up(country), now);
  }

  /**
   * THE GATE ON A NEW APPOINTMENT (D1). Where the country's rule is enforced, an agent without a checked, running licence there
   * is refused, saying why. Warn only, on hold, or a country that asks none: let through. Refused before anything is written.
   */
  assertMayClear(agentEntityId: string, country: string | undefined, now: number = Date.now()): LicenceWaived | undefined {
    const where = up(country);
    const asked = this.asked(where, now);
    if (!asked) return undefined;
    const l = this.of(agentEntityId, where);
    const state = l ? this.stateOf(l, now) : undefined;
    if (state === 'checked') return undefined;
    // 2026-12-11 — WARN ONLY: let through, and the file keeps what it was appointed without (part 3's weaknesses).
    if (asked === 'warn') return { country: where, authority: this.authorityOf(where), state: state ?? 'none', at: new Date(now).toISOString() };
    const key: NoticeKey =
      state === undefined
        ? 'refuse.licence.none'
        : state === 'not_found'
          ? 'refuse.licence.notFound'
          : state === 'expired'
            ? 'refuse.licence.expired'
            : state === 'suspended'
              ? 'refuse.licence.suspendedAppoint'
              : 'refuse.licence.notChecked';
    throw refused('INVALID_STATE', said(key, { agent: this.nameOf(agentEntityId), authority: this.authorityOf(where), country: this.countrySaid(where) }), { field: 'agentEntityId' });
  }

  /** What a trader (in the apps) or a stranger (on a public page) reads beside the agent for this country. */
  shown(entityId: string, country: string | undefined, now: number = Date.now()): LicenceShown | undefined {
    const where = up(country);
    const c = CLEARING_LICENCES[where];
    if (!c || !this.asked(where, now)) return undefined;
    const r = nationalRule(c.rule);
    const base = { country: where, authority: r.authority, kind: c.kind };
    const l = this.of(entityId, where);
    if (!l) return { ...base, state: 'not_checked' };
    const state = this.stateOf(l, now);
    const said = { number: l.number, ...(l.validUntil ? { validUntil: l.validUntil } : {}) };
    if (state === 'checked') return { ...base, ...said, ...(l.checkedAt ? { checkedAt: l.checkedAt } : {}), ...(r.list ? { list: r.list } : {}), state: 'checked' };
    if (state === 'expired' || state === 'suspended') return { ...base, ...said, state };
    return { ...base, ...said, state: 'not_checked' };
  }

  view(l: ClearingLicence, now: number = Date.now(), staff = false): ClearingLicenceView {
    const c = CLEARING_LICENCES[l.country];
    const r = nationalRule(c.rule);
    const state = this.stateOf(l, now);
    return {
      licenceId: l.licenceId,
      entityId: l.entityId,
      country: l.country,
      authority: r.authority,
      ...(r.list ? { list: r.list } : {}),
      kind: c.kind,
      number: l.number,
      ...(l.validUntil ? { validUntil: l.validUntil } : {}),
      state,
      ...(l.checkedAt ? { checkedAt: l.checkedAt } : {}),
      checks: l.checks.map((k) => ({ outcome: k.outcome, at: k.at, source: k.source, ...(k.note ? { note: k.note } : {}), ...(staff ? { by: k.by } : {}) })),
      ...(l.suspended ? { suspended: { at: l.suspended.at, source: l.suspended.source, reason: l.suspended.reason, ...(staff ? { by: l.suspended.by } : {}) } } : {}),
      declaredAt: l.declaredAt,
      mayClear: state === 'checked' || this.asked(l.country, now) !== 'enforced',
      ...(this.waitingOf(l, now) ? { waiting: this.waitingOf(l, now) } : {}),
      ...(l.renewal
        ? {
            renewal: {
              number: l.renewal.number,
              ...(l.renewal.validUntil ? { validUntil: l.renewal.validUntil } : {}),
              state: l.renewal.state,
              checks: l.renewal.checks.map((k) => ({ outcome: k.outcome, at: k.at, source: k.source, ...(k.note ? { note: k.note } : {}), ...(staff ? { by: k.by } : {}) })),
              declaredAt: l.renewal.declaredAt,
            },
          }
        : {}),
      ...(state === 'checked' && l.validUntil && !l.renewal && daysTo(l.validUntil, now) <= RUNS_OUT_WARNINGS[0] ? { daysLeft: daysTo(l.validUntil, now) } : {}),
    };
  }

  /** A check waiting: on the licence itself, or on the renewal recorded beside a running one. */
  private waitingOf(l: ClearingLicence, now: number): 'declared' | 'checking' | undefined {
    const state = this.stateOf(l, now);
    if (state === 'declared' || state === 'checking') return state;
    if (state === 'suspended') return undefined;
    return l.renewal && l.renewal.state !== 'not_found' ? l.renewal.state : undefined;
  }

  /** Who checked first, where a second check by somebody else is waiting. */
  private firstOf(l: ClearingLicence, now: number): { name: string; key: string } | undefined {
    const waiting = this.waitingOf(l, now);
    if (waiting !== 'checking') return undefined;
    const checks = this.stateOf(l, now) === 'checking' ? l.checks : (l.renewal?.checks ?? []);
    const first = checks.find((k) => k.outcome === 'matches');
    return first ? { name: first.by, key: first.byKey } : undefined;
  }

  /** A company's licences, and where they are asked now. */
  listFor(entityId: string, now: number = Date.now(), staff = false): ClearingLicenceList {
    const items = [...this.licences.values()].filter((l) => l.entityId === entityId).sort((a, b) => a.country.localeCompare(b.country));
    return { items: items.map((l) => this.view(l, now, staff)), asked: this.askedCountries(now) };
  }

  /** Every licence recorded, for staff: those waiting on a check first, then the newest. */
  staffList(now: number = Date.now()): ClearingLicenceStaffRow[] {
    const waiting = (l: ClearingLicence) => (this.waitingOf(l, now) ? 0 : 1);
    return [...this.licences.values()]
      .sort((a, b) => waiting(a) - waiting(b) || b.declaredAt.localeCompare(a.declaredAt))
      .map((l) => {
        const first = this.firstOf(l, now);
        return { ...this.view(l, now, true), name: this.nameOf(l.entityId), ...(first ? { firstBy: first.name } : {}) };
      });
  }

  /** For staff notices: licences waiting on a first check, or on a second by somebody else. */
  checksWaiting(now: number = Date.now()): Array<{ licenceId: string; country: string; state: 'declared' | 'checking'; first?: { name: string; key?: string } }> {
    return [...this.licences.values()].flatMap((l) => {
      const state = this.waitingOf(l, now);
      if (!state) return [];
      const first = this.firstOf(l, now);
      // A renewal is its own row: its id names it, so its checks ring staff again once the first has done its part.
      const id = this.stateOf(l, now) === state ? l.licenceId : `${l.licenceId}:renewal:${l.renewal!.declaredAt}`;
      return [{ licenceId: id, country: l.country, state, ...(first ? { first } : {}) }];
    });
  }

  /* --------------------------------------------------------- the agent's act -- */

  /**
   * The agent records its licence, or a renewal. A new number or day starts the checks again; the same again changes nothing.
   * A suspended licence is not recorded over: that would be a way round the suspension.
   */
  declare(entityId: string, input: { country: string; number: string; validUntil?: string }, by: string, now: number = Date.now()): ClearingLicence {
    this.entities.get(entityId); // a company that does not exist records nothing
    const country = up(input.country);
    const c = CLEARING_LICENCES[country];
    if (!c) throw refused('VALIDATION_FAILED', said('refuse.licence.notAskedHere', { country: this.countrySaid(country) }), { field: 'country' });
    const number = String(input.number ?? '').replace(/\s+/g, ' ').trim();
    if (number.length < 3 || number.length > 40) throw refused('FIELD_REQUIRED', said('refuse.licence.needNumber'), { field: 'number' });
    let validUntil: string | undefined;
    if (c.dated) {
      validUntil = String(input.validUntil ?? '').trim();
      if (!validUntil) throw refused('FIELD_REQUIRED', said('refuse.licence.needDay'), { field: 'validUntil' });
      const today = todayOf(now);
      const latest = `${Number(today.slice(0, 4)) + MAX_YEARS}${today.slice(4)}`;
      const real = /^\d{4}-\d{2}-\d{2}$/.test(validUntil) && new Date(`${validUntil}T00:00:00Z`).toISOString().slice(0, 10) === validUntil;
      if (!real || validUntil < today || validUntil > latest) throw refused('VALIDATION_FAILED', said('refuse.licence.badDay'), { field: 'validUntil' });
    }
    const existing = this.of(entityId, country);
    if (existing && existing.number.toUpperCase() === number.toUpperCase() && existing.validUntil === validUntil) return existing;
    if (existing?.state === 'suspended') throw refused('INVALID_STATE', said('refuse.licence.suspendedNoRenew'));
    const at = new Date(now).toISOString();
    if (existing && this.stateOf(existing, now) === 'checked') {
      const r = existing.renewal;
      if (r && r.state !== 'not_found' && r.number.toUpperCase() === number.toUpperCase() && r.validUntil === validUntil) return existing;
      const waits: ClearingLicence = { ...existing, renewal: { number, ...(validUntil ? { validUntil } : {}), declaredBy: by, declaredAt: at, state: 'declared', checks: [] } };
      this.licences.set(keyOf(entityId, country), waits);
      return waits;
    }
    const l: ClearingLicence = {
      licenceId: existing?.licenceId ?? `lic_${randomBytes(8).toString('hex')}`,
      entityId,
      country,
      number,
      ...(validUntil ? { validUntil } : {}),
      declaredBy: by,
      declaredAt: at,
      state: 'declared',
      checks: [],
      ...(existing?.lifted?.length ? { lifted: existing.lifted } : {}),
      ...(existing
        ? {
            earlier: [
              { number: existing.number, ...(existing.validUntil ? { validUntil: existing.validUntil } : {}), state: existing.state, ...(existing.checkedAt ? { checkedAt: existing.checkedAt } : {}), until: at },
              ...(existing.earlier ?? []),
            ].slice(0, 10),
          }
        : {}),
    };
    this.licences.set(keyOf(entityId, country), l);
    return l;
  }

  /* ------------------------------------------------------------ staff's acts -- */

  /**
   * A member of staff checks it against the authority's list and says where they looked. Found: the first of two, or the
   * second, never twice by the same person. Not found: one is enough, and the agent is told to look at its number.
   */
  check(entityId: string, country: string, staff: { name: string; key: string }, input: { outcome: CheckOutcome; source: string; note?: string }, now: number = Date.now()): ClearingLicence {
    const l = this.require(entityId, country);
    const source = String(input.source ?? '').trim();
    if (!source) throw refused('FIELD_REQUIRED', said('refuse.licence.needSource'), { field: 'source' });
    const state = this.stateOf(l, now);
    if (state === 'suspended') throw refused('INVALID_STATE', said('refuse.licence.suspended'));
    if (l.renewal && l.renewal.state !== 'not_found' && (state === 'checked' || state === 'expired')) return this.checkRenewal(l, staff, input, source, now);
    if (state === 'expired') throw refused('INVALID_STATE', said('refuse.licence.expiredCheck'));
    if (state === 'checked' || state === 'not_found') throw refused('INVALID_STATE', said('refuse.licence.alreadyChecked'));
    const at = new Date(now).toISOString();
    const check = { outcome: input.outcome, by: staff.name, byKey: staff.key, at, source: source.slice(0, 300), ...(input.note?.trim() ? { note: input.note.trim().slice(0, 300) } : {}) };
    if (input.outcome === 'not_found') {
      const done: ClearingLicence = { ...l, state: 'not_found', checks: [...l.checks, check] };
      this.licences.set(keyOf(l.entityId, l.country), done);
      this.tell(done, 'notFound', { source: check.source });
      return done;
    }
    if (state === 'checking' && l.checks.some((k) => k.outcome === 'matches' && k.byKey === staff.key)) {
      throw refused('CONFLICT', said('refuse.licence.secondPerson'));
    }
    const done: ClearingLicence =
      state === 'checking' ? { ...l, state: 'checked', checkedAt: at, checks: [...l.checks, check] } : { ...l, state: 'checking', checks: [...l.checks, check] };
    this.licences.set(keyOf(l.entityId, l.country), done);
    if (done.state === 'checked') this.tell(done, 'checked');
    return done;
  }

  /**
   * 2026-12-11 — THE RENEWAL'S CHECKS: the same two, by different members of staff. Found by both, it becomes the licence (the one
   * it replaces kept under `earlier`); not found, the running one carries on and the agent is told to look at the new number.
   */
  private checkRenewal(l: ClearingLicence, staff: { name: string; key: string }, input: { outcome: CheckOutcome; note?: string }, source: string, now: number): ClearingLicence {
    const r = l.renewal!;
    const at = new Date(now).toISOString();
    const check = { outcome: input.outcome, by: staff.name, byKey: staff.key, at, source: source.slice(0, 300), ...(input.note?.trim() ? { note: input.note.trim().slice(0, 300) } : {}) };
    if (input.outcome === 'not_found') {
      const done: ClearingLicence = { ...l, renewal: { ...r, state: 'not_found', checks: [...r.checks, check] } };
      this.licences.set(keyOf(l.entityId, l.country), done);
      this.tell(done, 'notFound', { source: check.source, number: r.number });
      return done;
    }
    if (r.state === 'checking' && r.checks.some((k) => k.outcome === 'matches' && k.byKey === staff.key)) throw refused('CONFLICT', said('refuse.licence.secondPerson'));
    if (r.state === 'declared') {
      const done: ClearingLicence = { ...l, renewal: { ...r, state: 'checking', checks: [...r.checks, check] } };
      this.licences.set(keyOf(l.entityId, l.country), done);
      return done;
    }
    const done: ClearingLicence = {
      ...l,
      number: r.number,
      declaredBy: r.declaredBy,
      declaredAt: r.declaredAt,
      state: 'checked',
      checkedAt: at,
      checks: [...r.checks, check],
      earlier: [{ number: l.number, ...(l.validUntil ? { validUntil: l.validUntil } : {}), state: l.state, ...(l.checkedAt ? { checkedAt: l.checkedAt } : {}), until: at }, ...(l.earlier ?? [])].slice(0, 10),
    };
    if (r.validUntil) done.validUntil = r.validUntil;
    else delete done.validUntil;
    delete done.renewal;
    delete done.warned;
    this.licences.set(keyOf(l.entityId, l.country), done);
    this.tell(done, 'checked');
    return done;
  }

  /**
   * 2026-12-11 — BEFORE IT RUNS OUT (part 3's weaknesses): an agent whose checked licence runs out within 30 days, then 7, with no
   * renewal recorded, is told once each, and once more on the day it stops. Kept on the licence, so a restart tells nobody twice;
   * a renewal checked starts the count again. How many were told.
   */
  warnRunningOut(now: number = Date.now()): number {
    let told = 0;
    for (const l of [...this.licences.values()]) {
      if (!l.validUntil || l.state !== 'checked' || l.suspended || !this.asked(l.country, now)) continue;
      const days = daysTo(l.validUntil, now);
      const warned = l.warned ?? [];
      if (days < 0) {
        if (warned.includes(0)) continue;
        this.licences.set(keyOf(l.entityId, l.country), { ...l, warned: [...RUNS_OUT_WARNINGS, 0] });
        this.tell(l, 'ranOut');
        told += 1;
        continue;
      }
      if (l.renewal && l.renewal.state !== 'not_found') continue;
      const due = [...RUNS_OUT_WARNINGS].reverse().find((d) => days <= d);
      if (due === undefined || warned.includes(due)) continue;
      this.licences.set(keyOf(l.entityId, l.country), { ...l, warned: RUNS_OUT_WARNINGS.filter((d) => d >= due) });
      this.tell(l, 'runsOut');
      told += 1;
    }
    return told;
  }

  /** The authority suspended it: recorded with where that was read, and new appointments stop at once. */
  suspend(entityId: string, country: string, staff: { name: string; key: string }, input: { source: string; reason: string }, now: number = Date.now()): ClearingLicence {
    const l = this.require(entityId, country);
    const source = String(input.source ?? '').trim();
    const reason = String(input.reason ?? '').trim();
    if (!source) throw refused('FIELD_REQUIRED', said('refuse.licence.needSource'), { field: 'source' });
    if (!reason) throw refused('FIELD_REQUIRED', said('refuse.licence.needReason'), { field: 'reason' });
    if (l.state === 'suspended') throw refused('INVALID_STATE', said('refuse.licence.alreadySuspended'));
    const done: ClearingLicence = {
      ...l,
      state: 'suspended',
      suspended: { by: staff.name, byKey: staff.key, at: new Date(now).toISOString(), source: source.slice(0, 300), reason: reason.slice(0, 300), from: l.state },
    };
    this.licences.set(keyOf(l.entityId, l.country), done);
    this.tell(done, 'suspended', { reason: done.suspended!.reason });
    return done;
  }

  /** The authority lifted it: recorded with its source, and the licence is what it was before. */
  lift(entityId: string, country: string, staff: { name: string; key: string }, input: { source: string; reason: string }, now: number = Date.now()): ClearingLicence {
    const l = this.require(entityId, country);
    const source = String(input.source ?? '').trim();
    const reason = String(input.reason ?? '').trim();
    if (!source) throw refused('FIELD_REQUIRED', said('refuse.licence.needSource'), { field: 'source' });
    if (!reason) throw refused('FIELD_REQUIRED', said('refuse.licence.needReason'), { field: 'reason' });
    if (l.state !== 'suspended' || !l.suspended) throw refused('INVALID_STATE', said('refuse.licence.notSuspended'));
    const { suspended, ...rest } = l;
    const done: ClearingLicence = {
      ...rest,
      state: suspended.from,
      lifted: [...(l.lifted ?? []), { by: staff.name, at: new Date(now).toISOString(), source: source.slice(0, 300), reason: reason.slice(0, 300), suspendedAt: suspended.at }],
    };
    this.licences.set(keyOf(l.entityId, l.country), done);
    this.tell(done, 'lifted', { reason: reason.slice(0, 300) });
    return done;
  }

  /* ----------------------------------------------------------------- helpers -- */

  private require(entityId: string, country: string): ClearingLicence {
    const l = this.of(entityId, country);
    if (!l) throw refused('NOT_FOUND', said('refuse.licence.noSuch'));
    return l;
  }

  private authorityOf(country: string): string {
    const c = CLEARING_LICENCES[country];
    return c ? nationalRule(c.rule).authority : country;
  }

  private countrySaid(country: string) {
    return countryName(catalogueEntry(country)?.name ?? country, country);
  }

  private nameOf(entityId: string): string {
    return this.entities.find(entityId)?.name ?? entityId;
  }

  private tell(l: ClearingLicence, what: 'checked' | 'notFound' | 'suspended' | 'lifted' | 'runsOut' | 'ranOut', extra: Record<string, string> = {}): void {
    const did = this.entities.find(l.entityId)?.did;
    if (!did) return;
    const values = { number: l.number, authority: this.authorityOf(l.country), country: this.countrySaid(l.country), ...(l.validUntil ? { until: day(l.validUntil, l.validUntil) } : {}), ...extra };
    const told = noticeOf(said(`licenceDesk.${what}.title` as NoticeKey, values), said(`licenceDesk.${what}.body` as NoticeKey, values));
    // 2026-12-11 — the bell opens the agent's licences themselves, in one tap (`?go=licences`), not the top of its details.
    const link = '/?go=licences';
    const tag = `licence:${l.licenceId}:${what}:${l.number}:${l.validUntil ?? ''}:${l.checks.length}:${l.renewal?.checks.length ?? 0}:${l.lifted?.length ?? 0}`;
    void this.notifications
      ?.notify(did, { kind: 'freight_problem', ...told, link, tag, data: { go: 'licences' } })
      .catch(() => undefined);
  }
}

