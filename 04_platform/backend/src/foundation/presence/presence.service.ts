import { Injectable, OnApplicationBootstrap } from '@nestjs/common';
import { randomBytes, randomInt } from 'crypto';
import { TESTER_CODE_HOURS, testerDigest, type TesterCodeHeld } from './tester-code';
import { catalogueEntry, COUNTRY_CATALOGUE } from '../countries/catalogue';
import { hashPhone } from '../identity/phone';
import { incotermEntry, putsDutyOnSeller } from '../incoterms/catalogue';
import { PersistentMap } from '../store/persistent-map';
import { EntityService } from '../entity/entity.service';
import { canTransact } from '../entity/entity.types';
import { sameSigner, type Signer } from '../entity/same-person';
import { refused } from '../../modules/pudo/notice-words/refuse';
import { countryName, said, type Said } from '../../modules/pudo/notice-words/say';
import type { NoticeKey } from '../../modules/pudo/notice-words/catalog';
import {
  LEVEL_DEFAULTS,
  PRESENCE_CAPABILITIES,
  type Presence,
  type PresenceProposal,
  type PresenceTester,
  type TesterRole,
  TESTER_ROLES,
  PresenceTesterList,
  type CapabilityLapse,
  type PresenceCapabilities,
  type PresenceCapability,
  type PresenceLevel,
  type ResolvedPresence,
  type TakeInPromise,
} from './presence.types';
import { codeSaid } from '../../modules/pudo/notice-words/codes';

/**
 * HOW ESTABLISHED WE ARE, COUNTRY BY COUNTRY.
 *
 * It lives outside `foundation/entity` on purpose: a presence must be able to exist for a jurisdiction
 * with NO entity at all, and putting it beside the sisters would make the interesting case — a country
 * we work in and cannot bill in — unrepresentable.
 *
 * `EntityService.requireForJurisdiction()` keeps its job unchanged and becomes the LAST line of defence
 * rather than the first question. It already refuses honestly ("No daughter company operates in X
 * yet") — the problem was never the answer, it was that the answer arrived when money moved, to a
 * shopkeeper holding a box, in words about daughter companies.
 */
@Injectable()
export class PresenceService implements OnApplicationBootstrap {
  private readonly presences = new PersistentMap<string, Presence>('presence');
  /** CA2 — changes that raise a country, waiting for a second person. Kept after they are decided. */
  private readonly proposals = new PersistentMap<string, PresenceProposal>('presence-proposals');

  /** 2026-11-01 — the countries this record touches, for staff separated by country; null when there is no such record. */
  proposalCountries(proposalId: string): string[] | null {
    const proposal = this.proposals.get(proposalId);
    return proposal ? [proposal.jurisdiction] : null;
  }
  /** Which ACCOUNT proposed each. Beside the proposal, not on it: a proposal is read whole by every member of staff. */
  private readonly proposerKeys = new PersistentMap<string, string>('presence-proposal-keys');
  /** 2026-11-13 — each country's test list (test mode), by the number's fingerprint; and every change to it. */
  private readonly testerLists = new PersistentMap<string, PresenceTester[]>('presence-testers');
  private readonly testerLog = new PersistentMap<string, Array<{ at: string; by: string; said: string }>>('presence-tester-log');
  /** 2026-12-20 — sign-in codes made in the console, by the number's fingerprint: a salted fingerprint of the code, never the code. */
  private readonly testerCodes = new PersistentMap<string, TesterCodeHeld & { country: string; until: string }>('presence-tester-codes');

  /**
   * 2026-12-26 — a country under sanctions, whose lawyer has not answered yet (said by CountryPaymentService, which keeps the answer): what
   * we may offer there at all is a question of law before it is one of money, so nothing more is switched on there meanwhile.
   */
  private lawyerFirst: (country: string) => boolean = () => false;

  constructor(private readonly entities: EntityService) {}

  askLawyerFirst(waits: (country: string) => boolean): void {
    this.lawyerFirst = waits;
  }

  /** 2026-12-27 — whether a country is one of those: no load goes there, or comes from there, before the lawyer's answer is written down. */
  waitsForTheLawyer(country: string | undefined): boolean {
    return Boolean(country?.trim()) && this.lawyerFirst(country!.trim().toUpperCase());
  }

  /**
   * DEVELOPMENT ONLY: several countries, so trade across borders by truck can be tried end to end (user,
   * 2026-09-13). Production switches countries on from the catalogue, two people at a time — never from a seed.
   * Idempotent and never overwriting: a country somebody decided about keeps that decision.
   */
  onApplicationBootstrap(): void {
    if ((process.env.GLOS_ENV ?? '').toLowerCase() === 'production') return;
    for (const jurisdiction of DEVELOPMENT_COUNTRIES) {
      if (this.presences.has(jurisdiction) || this.hasTransactingEntity(jurisdiction)) continue;
      this.set({ jurisdiction, level: 'matched', note: 'Development: trade across borders', by: 'development seed' });
    }
  }

  /**
   * What this country permits right now.
   *
   * AN UNKNOWN JURISDICTION IS `observed`, never the home sister's capabilities and never a default
   * that happens to be generous. A country nobody recorded is a country we are not in — and inheriting
   * a neighbour's permissions is the precise failure this whole design exists to prevent.
   */
  resolve(jurisdiction?: string, now = Date.now()): ResolvedPresence {
    const key = normalise(jurisdiction);
    const record = key ? this.presences.get(key) : undefined;
    const hasEntity = key ? this.hasTransactingEntity(key) : false;
    const level = record?.level ?? (hasEntity ? 'established' : 'observed');
    // CA5 — a lapsed licence or policy switches off what it supported, whatever the level says.
    // 2026-12-26 — save a carrier's own, where we only match: several sell there, and one's lapsed policy stops that one alone.
    const lapses = key ? this.entities.lapsesFor(key, now).filter((l) => level === 'partnered' || !this.entities.find(l.entityId)?.carrier) : [];
    // 2026-12-26 — the partner that contracts here is on hold: no new PARCEL, until a member of staff lifts it (takeInPromise, requireTakeIn).
    // What the country may do is as it was: loads are between a sender and a carrier, people sign up, its level did not change. A carrier's
    // own hold, where we only match, stops that carrier alone (CarrierPermitService).
    const heldSince = key && level === 'partnered' ? this.entities.partnerFor(key)?.hold?.at : undefined;
    return {
      jurisdiction: key || '',
      level,
      capabilities: withoutLapses(capabilitiesOf(level, record?.overrides), lapses),
      ...(heldSince ? { heldSince } : {}),
      // CL1 — always an answer, never undefined: "no terms are switched on here" is a fact, not a missing field.
      incoterms: { origin: record?.incoterms?.origin ?? [], destination: record?.incoterms?.destination ?? [] },
      lapses,
      // 2026-12-31 — what somebody switched on or off against its level, apart from what a lapsed paper switched off: a change sent back keeps the
      // first, and the second comes back by itself with a renewed paper.
      ...(record?.overrides ? { overrides: record.overrides } : {}),
      hasEntity,
      recorded: Boolean(record),
      note: record?.note,
      setBy: record?.setBy,
      approvedBy: record?.approvedBy,
      setAt: record?.setAt,
      ...(record?.openedAt ? { openedAt: record.openedAt } : {}),
      testersOnly: Boolean(record?.testersOnly),
      testers: key ? (this.testerLists.get(key)?.length ?? 0) : 0,
    };
  }

  /* ------------------------------------------- 2026-11-13: test mode, testers only -- */

  /** Testers only here: the apps for the listed numbers, "opens soon" for everybody else. */
  testing(jurisdiction: string | undefined): boolean {
    const key = normalise(jurisdiction);
    return Boolean(key && this.presences.get(key)?.testersOnly);
  }

  /** Whether a number — by its fingerprint — is on this country's test list. */
  isTester(jurisdiction: string | undefined, phoneHash: string | undefined): boolean {
    const key = normalise(jurisdiction);
    return Boolean(key && phoneHash && (this.testerLists.get(key) ?? []).some((t) => t.phoneHash === phoneHash));
  }

  /** Where this country is testing and the account is not one of its testers: what its people are told instead of working. */
  closedTo(jurisdiction: string | undefined, phoneHash: string | undefined): boolean {
    return this.testing(jurisdiction) && !this.isTester(jurisdiction, phoneHash);
  }

  /**
   * The country a number belongs to that is testing without it — refused a code, a sign-up, a parcel. By its dialling code: every
   * country that shares the code is asked, and any one testing without the number refuses it.
   */
  testingWithout(phone: string): string | undefined {
    const hash = hashPhone(phone);
    for (const c of countriesOfNumber(phone)) if (this.testing(c.code) && !this.isTester(c.code, hash)) return c.code;
    return undefined;
  }

  /** Refused, with what to do, where a country tests without this number. `what`: what was refused, for the words. */
  requireTester(jurisdiction: string | undefined, phone: string | undefined, what: Said): void {
    const key = normalise(jurisdiction);
    if (!key || !this.testing(key)) return;
    if (phone && this.isTester(key, hashPhone(phone))) return;
    const entry = catalogueEntry(key);
    throw refused('NOT_A_TESTER', said('refuse.presence.seebuygetIsBeingTestedIn', { country: entry ? countryName(entry.name, key) : key, what }), { country: key });
  }

  testersOf(jurisdiction: string): PresenceTesterList {
    const key = this.checkCountry(jurisdiction);
    const now = Date.now();
    const testers = (this.testerLists.get(key) ?? []).map((t) => {
      const held = this.testerCodes.get(t.phoneHash);
      return held && held.country === key && Date.parse(held.until) > now ? { ...t, codeUntil: held.until } : t;
    });
    return { testers, log: [...(this.testerLog.get(key) ?? [])] };
  }

  /**
   * 2026-12-20 — A SIGN-IN CODE FOR A TESTER, made in the console and sent by staff themselves (see tester-code.ts). One member
   * of staff is enough, as for the list: it only lets a number already on the list make its account. Logged, never the code.
   */
  issueTesterCode(jurisdiction: string, phoneHash: string, by: string, now = Date.now(), forAccount = false): { code: string; until: string } {
    const key = this.checkCountry(jurisdiction);
    const tester = (this.testerLists.get(key) ?? []).find((t) => t.phoneHash === phoneHash);
    if (!tester) throw refused('NOT_FOUND', said('refuse.presence.noSuchTester'));
    if (!by.trim()) throw refused('FIELD_REQUIRED', said('refuse.presence.sayWhoYouAre'));
    const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
    const salt = randomBytes(16).toString('hex');
    const until = new Date(now + TESTER_CODE_HOURS * 3600_000).toISOString();
    this.testerCodes.set(phoneHash, { salt, digest: testerDigest(salt, code), country: key, until, ...(forAccount ? { forAccount: true as const } : {}) });
    this.logTester(key, by, `made a sign-in code for ${tester.name} (…${tester.ending})`, now);
    return { code, until };
  }

  /** The code waiting for this number: made for a country whose list still has it, and not run out. */
  testerCodeFor(phone: string, now = Date.now()): TesterCodeHeld | undefined {
    const hash = hashPhone(phone);
    const held = hash ? this.testerCodes.get(hash) : undefined;
    if (!held) return undefined;
    if (Date.parse(held.until) <= now || !this.isTester(held.country, hash)) {
      this.testerCodes.delete(hash);
      return undefined;
    }
    return { salt: held.salt, digest: held.digest, ...(held.forAccount ? { forAccount: true as const } : {}) };
  }

  /** The number has its account, or the code made for it was typed: its code is done with. */
  dropTesterCode(phone: string): void {
    const hash = hashPhone(phone);
    if (hash) this.testerCodes.delete(hash);
  }

  /** A tester on a country's list — one person may add, since a tester only gets the apps; logged. Said again: name and role change. */
  addTester(jurisdiction: string, input: { phone: string; name: string; role: string }, by: string, now = Date.now()): PresenceTester {
    const key = this.checkCountry(jurisdiction);
    const phone = (input.phone ?? '').replace(/[\s-]/g, '');
    if (!/^\+\d{8,15}$/.test(phone)) throw refused('INVALID_INPUT', said('refuse.presence.aMobileNumberWithIts'), { field: 'phone' });
    const name = (input.name ?? '').trim().slice(0, 80);
    if (!name) throw refused('FIELD_REQUIRED', said('refuse.presence.sayWhoTheTesterIs'), { field: 'name' });
    if (!(TESTER_ROLES as readonly string[]).includes(input.role)) throw refused('INVALID_INPUT', said('refuse.presence.aTesterTestsOneOf', { roles: TESTER_ROLES.join(', ') }), { field: 'role' });
    if (!by.trim()) throw refused('FIELD_REQUIRED', said('refuse.presence.sayWhoYouAre'));
    const tester: PresenceTester = { phoneHash: hashPhone(phone), ending: phone.slice(-3), name, role: input.role as TesterRole, addedBy: by.trim(), addedAt: new Date(now).toISOString() };
    const list = (this.testerLists.get(key) ?? []).filter((t) => t.phoneHash !== tester.phoneHash);
    this.testerLists.set(key, [...list, tester]);
    this.logTester(key, by, `added ${name} (…${tester.ending}, ${tester.role})`, now);
    return tester;
  }

  removeTester(jurisdiction: string, phoneHash: string, by: string, now = Date.now()): void {
    const key = this.checkCountry(jurisdiction);
    const list = this.testerLists.get(key) ?? [];
    const gone = list.find((t) => t.phoneHash === phoneHash);
    if (!gone) throw refused('NOT_FOUND', said('refuse.presence.noSuchTester'));
    if (!by.trim()) throw refused('FIELD_REQUIRED', said('refuse.presence.sayWhoYouAre'));
    this.testerLists.set(key, list.filter((t) => t.phoneHash !== phoneHash));
    this.testerCodes.delete(phoneHash);
    this.logTester(key, by, `removed ${gone.name} (…${gone.ending})`, now);
  }

  private logTester(key: string, by: string, said: string, now: number): void {
    this.testerLog.set(key, [{ at: new Date(now).toISOString(), by: by.trim(), said }, ...(this.testerLog.get(key) ?? [])].slice(0, 200));
  }

  private checkCountry(jurisdiction: string): string {
    const key = normalise(jurisdiction);
    if (!key || !catalogueEntry(key)) throw refused('INVALID_INPUT', said('refuse.presence.isNotACountryIn', { jurisdiction }));
    return key;
  }

  /** One capability, for the paths that only care about one. */
  can(jurisdiction: string | undefined, capability: PresenceCapability): boolean {
    return this.resolve(jurisdiction).capabilities[capability];
  }

  /**
   * WHO ANSWERS FOR GOODS TAKEN IN HERE, given where the payer is.
   *
   * This is the rule the counter reads out loud, and it is deliberately answered from the JOURNEY
   * rather than from the shop: a shop in a country we cannot bill in may still hold our parcel, when
   * the person who paid sits in a country where a sister is already on the hook for it.
   *
   *   ours    a sister carries it — either this country's, or the payer's, the foreign leg then being
   *           a service we purchased (which is how a fleet is already paid: one invoice, one currency).
   *   theirs  no sister can, but goods may still move: a carrier prices it, is paid for it, and answers
   *           for it, with the shop acting as THAT CARRIER's agent. We record custody and prove it.
   *   none    this country may not take goods into custody at all.
   */
  takeInPromise(shopJurisdiction: string | undefined, payerJurisdiction?: string): TakeInPromise {
    const shop = this.resolve(shopJurisdiction);
    if (!shop.capabilities.takeIn || shop.heldSince) return 'none';
    if (shop.capabilities.merchantOfRecord) return 'ours';
    // The payer's sister can answer for goods abroad; it cannot conjure a take-in where take-in is
    // refused, which is why this is asked second and not first.
    if (payerJurisdiction && this.resolve(payerJurisdiction).capabilities.merchantOfRecord) return 'ours';
    return 'theirs';
  }

  /**
   * What may actually be covered here.
   *
   * ZERO BY CONSTRUCTION where no provision can pay an award — not "unset", not "to be decided". A
   * limit nobody can honour is worse than no limit, because somebody reads it and hands over goods.
   */
  coverCeiling(jurisdiction: string | undefined, limit: number): number {
    return this.can(jurisdiction, 'claims') ? limit : 0;
  }

  /**
   * THE DOOR. Refuse here, in the words of whoever is standing at the screen.
   *
   * The refusal already existed — requireForJurisdiction throws "No daughter company operates in X
   * yet" — but it arrived wherever the money path first touched it, which is to say at a shopkeeper
   * holding a box, about a subject they cannot act on. This one is asked FIRST and says what is true of
   * this country and this capability.
   */
  require(jurisdiction: string | undefined, capability: PresenceCapability): void {
    const resolved = this.resolve(jurisdiction);
    if (resolved.capabilities[capability]) return;
    const where = resolved.jurisdiction || said('refuse.presence.thatCountry');
    throw refused('FORBIDDEN', said('refuse.presence.reasonWhereLevel', { reason: said(REFUSAL[capability]), where, level: said(LEVEL_WORD[resolved.level]) }));
  }

  /** 2026-12-26 — refused by name where the partner of this country is on hold: it is for now, and not because we are not there. */
  refuseHeld(jurisdiction: string | undefined): void {
    const resolved = this.resolve(jurisdiction);
    if (!resolved.heldSince) return;
    const entry = catalogueEntry(resolved.jurisdiction);
    throw refused('FORBIDDEN', said('refuse.hold.nothingNewHere', { country: entry ? countryName(entry.name, resolved.jurisdiction) : resolved.jurisdiction }), { reason: 'on_hold' });
  }

  /**
   * May a parcel come to a shop here? `under`: it is on its way already — a partner's hold is for new parcels only, so it goes on. Every
   * other reason a country takes nothing in holds for both.
   */
  requireTakeIn(jurisdiction: string | undefined, under: boolean): void {
    if (!under) this.refuseHeld(jurisdiction);
    this.require(jurisdiction, 'takeIn');
  }

  /** Every country on record, plus every one that has a sister — the operator's whole map. */
  list(): ResolvedPresence[] {
    const keys = new Set<string>([...this.presences.keys()]);
    for (const entity of this.entities.list()) {
      const key = normalise(entity.jurisdiction);
      // Drafts and partners too: a country where a company is being prepared belongs on the map. A customer's
      // business does not: a shipper signing up from Germany is not us preparing Germany.
      if (key && entity.kind !== 'group' && entity.kind !== 'business') keys.add(key);
    }
    return [...keys].sort((a, b) => a.localeCompare(b)).map((k) => this.resolve(k));
  }

  /**
   * Set a country's standing. Operator-only at the route, and the change is NAMED.
   *
   * ESTABLISHED IS DERIVED, NEVER DECLARED: claiming it without a transacting sister is refused here
   * rather than reviewed later, because that claim is exactly the lie the ladder exists to prevent —
   * it would unlock a Merchant of Record, a float and a claims provision that do not exist.
   */
  set(input: {
    jurisdiction: string;
    level: PresenceLevel;
    overrides?: Partial<Record<PresenceCapability, boolean>>;
    note?: string;
    by?: string;
    /** CA2 — the second person, when this change raised the country. */
    approvedBy?: string;
    /** CL1 — the trade terms allowed here, per direction. Replaces the stored sets outright when given. */
    incoterms?: { origin?: string[]; destination?: string[] };
    /** 2026-11-13 — testers only; absent keeps it as it is. */
    testersOnly?: boolean;
  }): ResolvedPresence {
    const key = this.check(input.jurisdiction, input.level, input.overrides, false, input.incoterms, input.testersOnly);
    const before = this.presences.get(key);
    const testersOnly = input.testersOnly ?? Boolean(before?.testersOnly);
    // The first day goods could move here, kept through every later change (see check: never COMING again).
    const openedAt = before?.openedAt ?? (capabilitiesOf(input.level, input.overrides).takeIn ? new Date().toISOString() : undefined);
    // CL1 — the trade terms are replaced only WHEN GIVEN. A change that leaves them out (a level, a note: the console sends
    // them only when its editor touched them) used to wipe every term the country had, silently. They are kept now — less
    // any the new level cannot carry, which a lowering takes away rather than waits on (see keptTerms).
    const terms = input.incoterms ? normaliseTerms(input.incoterms) : before?.incoterms ? keptTerms(before.incoterms, capabilitiesOf(input.level, input.overrides)) : undefined;
    this.presences.set(key, {
      jurisdiction: key,
      level: input.level,
      ...(input.overrides && Object.keys(input.overrides).length ? { overrides: input.overrides } : {}),
      ...(input.note?.trim() ? { note: input.note.trim() } : {}),
      ...(input.by?.trim() ? { setBy: input.by.trim() } : {}),
      ...(input.approvedBy?.trim() ? { approvedBy: input.approvedBy.trim() } : {}),
      ...(terms ? { incoterms: terms } : {}),
      setAt: new Date().toISOString(),
      ...(openedAt ? { openedAt } : {}),
      ...(testersOnly && capabilitiesOf(input.level, input.overrides).takeIn ? { testersOnly: true } : {}),
    });
    return this.resolve(key);
  }

  /* ------------------------------------------------ CA2: two people switch a country on -- */

  /**
   * ASK for a change to a country's standing.
   *
   * A change that gives the country anything it cannot do now waits for a second, different, named person. A change
   * that gives it nothing — a lowering, a note — is applied at once and recorded, because refusing is the safe
   * direction and an emergency must not wait for a second signature.
   */
  propose(
    input: { jurisdiction: string; level: PresenceLevel; overrides?: Partial<Record<PresenceCapability, boolean>>; note?: string; by?: string; /** The proposer's account, where they have one. */ byKey?: string; incoterms?: { origin?: string[]; destination?: string[] }; testersOnly?: boolean },
    now = Date.now(),
  ): { applied?: ResolvedPresence; proposal?: PresenceProposal } {
    const by = input.by?.trim();
    if (!by) throw refused('FIELD_REQUIRED', said('refuse.presence.sayWhoYouAreEvery'));
    const key = this.check(input.jurisdiction, input.level, input.overrides, true, input.incoterms, input.testersOnly);
    const gains = this.gainsOf(key, input.level, input.overrides);
    // CL1 — a term switched on is a gain like any other, and needs the second person.
    const termGains = this.termGainsOf(key, input.incoterms);
    // 2026-11-13 — lifting the test list opens the country to everyone: a gain, and the second person's. Putting a country on
    // testers only is the safe direction, applied at once like a lowering.
    const wasTesting = Boolean(this.presences.get(key)?.testersOnly);
    const willTest = input.testersOnly ?? wasTesting;
    const opensToPublic = wasTesting && !willTest && capabilitiesOf(input.level, input.overrides).takeIn;
    if (willTest) this.requireTesters(key);
    if (!gains.length && !termGains.length && !opensToPublic) return { applied: this.set({ ...input, jurisdiction: key, by }) };
    if (this.lawyerFirst(key)) throw refused('INVALID_STATE', said('refuse.countryPay.notSwitchedOn', { country: countryName(catalogueEntry(key)!.name, key) }));
    const waiting = this.pendingFor(key, now);
    if (waiting) {
      throw refused('CONFLICT', said('refuse.presence.aChangeToProposedBy', { key, proposedBy: waiting.proposedBy }));
    }
    const overrides = input.overrides && Object.keys(input.overrides).length ? input.overrides : undefined;
    const proposal: PresenceProposal = {
      proposalId: `pp_${randomBytes(6).toString('hex')}`,
      jurisdiction: key,
      level: input.level,
      ...(overrides ? { overrides } : {}),
      ...(input.note?.trim() ? { note: input.note.trim() } : {}),
      gains,
      ...(termGains.length ? { termGains } : {}),
      ...(input.incoterms ? { incoterms: input.incoterms } : {}),
      ...(willTest ? { testersOnly: true } : wasTesting ? { testersOnly: false } : {}),
      ...(opensToPublic ? { opensToPublic: true } : {}),
      proposedBy: by,
      proposedAt: new Date(now).toISOString(),
      expiresAt: new Date(now + PROPOSAL_TTL_DAYS * 86_400_000).toISOString(),
      status: 'pending',
    };
    this.proposals.set(proposal.proposalId, proposal);
    if (input.byKey) this.proposerKeys.set(proposal.proposalId, input.byKey);
    return { proposal };
  }

  /** The second person says yes. Never the first: a person who proposed a change cannot approve it. */
  approve(proposalId: string, by?: string, now = Date.now(), byKey?: string): { proposal: PresenceProposal; presence: ResolvedPresence } {
    const proposal = this.assertApprovable(proposalId, by, now, byKey);
    const who = by!.trim();
    // Asked again: the world may have moved since it was proposed (a company closed, a record lapsed).
    const presence = this.set({
      jurisdiction: proposal.jurisdiction,
      level: proposal.level,
      overrides: proposal.overrides,
      incoterms: proposal.incoterms,
      note: proposal.note,
      by: proposal.proposedBy,
      approvedBy: who,
      ...(proposal.testersOnly !== undefined ? { testersOnly: proposal.testersOnly } : {}),
    });
    Object.assign(proposal, { status: 'approved', decidedBy: who, decidedAt: new Date(now).toISOString() });
    this.proposals.set(proposal.proposalId, proposal);
    return { proposal, presence };
  }

  /**
   * May this person approve this proposal right now? Throws the reason they may not. Asked on its own by the
   * caller that has to prepare something first (activating a company) before the approval is applied.
   */
  assertApprovable(proposalId: string, by?: string, now = Date.now(), byKey?: string): PresenceProposal {
    const proposal = this.requirePending(proposalId, now);
    const who = by?.trim();
    if (!who) throw refused('FIELD_REQUIRED', said('refuse.presence.sayWhoYouAreThe'));
    if (sameSigner({ name: who, key: byKey }, this.proposerOf(proposal))) {
      throw refused('FORBIDDEN', said('refuse.presence.youProposedThisChangeA'));
    }
    // Put forward before the lawyer was asked, and asked since: it waits for the answer too.
    if (this.lawyerFirst(proposal.jurisdiction)) throw refused('INVALID_STATE', said('refuse.countryPay.notSwitchedOn', { country: countryName(catalogueEntry(proposal.jurisdiction)!.name, proposal.jurisdiction) }));
    // Its last tester may have been taken off the list since it was asked for.
    if (proposal.testersOnly) this.requireTesters(proposal.jurisdiction);
    return proposal;
  }

  /** 2026-12-31 — kept to its testers with nobody on the list, a country is open to nobody at all, and nothing said so. */
  private requireTesters(key: string): void {
    if (this.presences.get(key)?.testersOnly || this.testerLists.get(key)?.length) return;
    throw refused('INVALID_STATE', said('refuse.presence.noTestersYet', { name: countryName(catalogueEntry(key)!.name, key) }));
  }

  /** Did this reader propose it? What a screen asks before it offers them "Approve". */
  proposedByReader(proposalId: string, reader: Signer): boolean {
    const proposal = this.proposals.get(proposalId);
    return Boolean(proposal) && sameSigner(reader, this.proposerOf(proposal as PresenceProposal));
  }

  private proposerOf(proposal: PresenceProposal): Signer {
    return { name: proposal.proposedBy, key: this.proposerKeys.get(proposal.proposalId) };
  }

  /** Say no — anyone, including the proposer withdrawing it — and always with a reason that is kept. */
  decline(proposalId: string, by?: string, reason?: string, now = Date.now()): PresenceProposal {
    const proposal = this.requirePending(proposalId, now);
    const who = by?.trim();
    if (!who) throw refused('FIELD_REQUIRED', said('refuse.presence.sayWhoYouAre'));
    if (!reason?.trim()) throw refused('FIELD_REQUIRED', said('refuse.presence.sayWhyADeclinedChange'));
    Object.assign(proposal, { status: 'declined', decidedBy: who, decidedAt: new Date(now).toISOString(), reason: reason.trim() });
    this.proposals.set(proposal.proposalId, proposal);
    return proposal;
  }

  /**
   * 2026-12-05 — the changes waiting for a second person, for staff notices: the country it is about, and who proposed it
   * (`first`, who is not told of it).
   */
  staffWaiting(now = Date.now()): Array<{ proposalId: string; jurisdiction: string; first: Signer }> {
    return this.listProposals(now)
      .filter((p) => p.status === 'pending')
      .map((p) => ({ proposalId: p.proposalId, jurisdiction: p.jurisdiction, first: this.proposerOf(p) }));
  }

  /** Every proposal, waiting ones first, then the most recent. Expiry is applied as they are read. */
  listProposals(now = Date.now()): PresenceProposal[] {
    const all = [...this.proposals.values()];
    for (const proposal of all) this.expireIfDue(proposal, now);
    return all.sort((a, b) => Number(b.status === 'pending') - Number(a.status === 'pending') || b.proposedAt.localeCompare(a.proposedAt));
  }

  /** What this change would let the country do that it cannot do now. Empty means nobody needs to second it. */
  /**
   * CL1 — the terms this change would SWITCH ON that are not on now. Switching a term on is raising a
   * promise about what the network will accept, so it needs the second person exactly as a capability does.
   * Switching one OFF is a lowering and stays a one-person act, for the same reason a lapsed licence must
   * not wait for a signature.
   */
  termGainsOf(jurisdiction: string, incoterms?: { origin?: string[]; destination?: string[] }): string[] {
    if (!incoterms) return [];
    const now = this.resolve(jurisdiction).incoterms;
    const gained: string[] = [];
    for (const direction of ['origin', 'destination'] as const) {
      for (const code of incoterms[direction] ?? []) {
        const term = incotermEntry(code)?.code;
        if (term && !now[direction].includes(term)) gained.push(direction === 'origin' ? term + ' (as origin)' : term + ' (as destination)');
      }
    }
    return gained;
  }

  gainsOf(jurisdiction: string, level: PresenceLevel, overrides?: Partial<Record<PresenceCapability, boolean>>): PresenceCapability[] {
    const current = this.resolve(jurisdiction).capabilities;
    const next = capabilitiesOf(level, overrides);
    return PRESENCE_CAPABILITIES.filter((c) => next[c] && !current[c]);
  }

  /** The rules every standing obeys, asked by a proposal and again when it is applied. */
  private check(jurisdiction: string, level: PresenceLevel, overrides?: Partial<Record<PresenceCapability, boolean>>, proposing = false, incoterms?: { origin?: string[]; destination?: string[] }, testersOnly?: boolean): string {
    const key = normalise(jurisdiction);
    if (!key) throw refused('INVALID_INPUT', said('refuse.presence.aPresenceNeedsTheCountry'));
    // Only a country that exists may have a standing. Two letters are not a country.
    if (!catalogueEntry(key)) throw refused('INVALID_INPUT', said('refuse.presence.isNotACountryIn2', { key }));
    // 2026-11-13 — testers only is for a country where goods move: there is nothing to test at "coming".
    if (testersOnly && !capabilitiesOf(level, overrides).takeIn) throw refused('INVALID_STATE', said('refuse.presence.testersOnlyIsForACountry', { name: countryName(catalogueEntry(key)!.name, key) }));
    // COMING (2026-10-25) is for a country that has not opened. Once goods have moved there, "not open yet" would hold
    // back new shifts, hub floors and counters under a sentence that is not true: stopping new work is observed.
    if (level === 'coming' && (this.resolve(key).capabilities.takeIn || this.presences.get(key)?.openedAt)) {
      throw refused('INVALID_STATE', said('refuse.presence.hasOpenedAlreadyAndTaking', { name: countryName(catalogueEntry(key)!.name, key) }));
    }
    // Established and Partnered are what a real company MEANS. A proposal may name a company still in draft — the
    // approval activates it once its record is ready (CA3) — but a standing is never SET on one that is not active.
    const ours = proposing ? Boolean(this.entities.sisterRecordFor(key)) : this.hasTransactingEntity(key);
    if (level === 'established' && !ours) {
      throw refused(
        'INVALID_STATE',
        said('refuse.presence.cannotBeEstablishedNoDaughter', { key }),
      );
    }
    if (level === 'partnered' && !this.entities.partnerFor(key, { includeDraft: proposing })) {
      throw refused('INVALID_STATE', said('refuse.presence.cannotBePartneredNoPartner', { key }));
    }
    // CL1 — a term is SELECTED from the eleven, never invented, and the level floors the menu: a term that
    // obliges us to clear the import and bill the duty cannot be switched on where we neither collect tax
    // nor pay out. Refused when the person DECIDES, which is the same bargain as refusing a country whose
    // currency is not yet on the rate book — not discovered later at somebody's first shipment.
    if (incoterms) {
      const can = capabilitiesOf(level, overrides);
      for (const direction of ['origin', 'destination'] as const) {
        for (const code of incoterms[direction] ?? []) {
          const term = incotermEntry(code);
          if (!term) throw refused('INVALID_INPUT', said('refuse.presence.isNotAnIncoterm', { code }));
          if (direction === 'destination' && putsDutyOnSeller(term.code) && (!can.tax || !can.payouts)) {
            throw refused('INVALID_STATE', said('refuse.presence.putsTheImportClearanceAnd', { code: term.code, country: normalise(jurisdiction) }));
          }
        }
      }
    }
    // An override for a capability that does not exist is a silent no-op, and a silent no-op on a
    // permission is how somebody believes they granted something they did not.
    for (const name of Object.keys(overrides ?? {})) {
      if (!PRESENCE_CAPABILITIES.includes(name as PresenceCapability)) throw refused('INVALID_INPUT', said('refuse.presence.unknownCapability', { name }));
    }
    return key;
  }

  private requirePending(proposalId: string, now: number): PresenceProposal {
    const proposal = this.proposals.get(proposalId);
    if (!proposal) throw refused('NOT_FOUND', said('refuse.presence.noSuchProposal'));
    this.expireIfDue(proposal, now);
    if (proposal.status !== 'pending') throw refused('INVALID_STATE', said('refuse.presence.thisChangeWasAlready', { status: codeSaid('countryChange', proposal.status) }));
    return proposal;
  }

  private pendingFor(jurisdiction: string, now: number): PresenceProposal | undefined {
    return this.listProposals(now).find((p) => p.status === 'pending' && p.jurisdiction === jurisdiction);
  }

  private expireIfDue(proposal: PresenceProposal, now: number): void {
    if (proposal.status !== 'pending' || Date.parse(proposal.expiresAt) > now) return;
    Object.assign(proposal, { status: 'expired', decidedAt: proposal.expiresAt });
    this.proposals.set(proposal.proposalId, proposal);
  }

  private hasTransactingEntity(jurisdiction: string): boolean {
    const entity = this.entities.forJurisdiction(jurisdiction);
    return Boolean(entity && canTransact(entity));
  }
}

/** CA5 — the capabilities a lapsed licence or policy supported are off, whatever the level granted. */
function withoutLapses(capabilities: PresenceCapabilities, lapses: CapabilityLapse[]): PresenceCapabilities {
  const out = { ...capabilities };
  for (const lapse of lapses) out[lapse.capability] = false;
  return out;
}

/** A change to a country waits this long for a second person, then expires on the record. */
export const PROPOSAL_TTL_DAYS = 7;


/** The countries development starts with, beside the ones a company of ours already stands in. */
export const DEVELOPMENT_COUNTRIES = ['TZ', 'UG', 'RW', 'DE'];

/** Level defaults with the deliberate exceptions laid over them. */
export function capabilitiesOf(level: PresenceLevel, overrides?: Partial<Record<PresenceCapability, boolean>>): PresenceCapabilities {
  return { ...LEVEL_DEFAULTS[level], ...(overrides ?? {}) };
}

/** Country codes are compared, so they are stored one way. 'ke' and 'KE' are not two countries. */
function normalise(jurisdiction?: string): string {
  return (jurisdiction ?? '').trim().toUpperCase();
}

/**
 * What a refusal SAYS. One sentence each, about the thing the person was trying to do — never about
 * daughter companies, which is a fact about our paperwork and not about their parcel.
 */
const REFUSAL: Record<PresenceCapability, NoticeKey> = {
  takeIn: 'refuse.presence.capability.takeIn',
  merchantOfRecord: 'refuse.presence.capability.merchantOfRecord',
  holdFloat: 'refuse.presence.capability.holdFloat',
  cashOnDelivery: 'refuse.presence.capability.cashOnDelivery',
  claims: 'refuse.presence.capability.claims',
  tax: 'refuse.presence.capability.tax',
  payouts: 'refuse.presence.capability.payouts',
  signUp: 'refuse.presence.capability.signUp',
  // CL5 — said as a fact about the law, not as a fault of the person holding the camera. They can still
  // record WHAT they were asked for; it is the photograph of the document we may not keep.
  fieldEvidence: 'refuse.presence.capability.fieldEvidence',
};

/** How a standing reads inside a refusal, so the message names the state and not only the country. */
const LEVEL_WORD: Record<PresenceLevel, NoticeKey> = {
  observed: 'refuse.presence.level.observed',
  coming: 'refuse.presence.level.coming',
  matched: 'refuse.presence.level.matched',
  partnered: 'refuse.presence.level.partnered',
  established: 'refuse.presence.level.established',
};

/** What was refused, as the callers word it ("signing a shop up"), as phrases; a word not here is said as it came. */
/** CL1 — canonical codes, de-duplicated, unknown ones already refused by check(). Order is the catalogue's. */
/**
 * The terms a country keeps across a change that did not name them: all of them, less a term that puts the import and
 * the duty on the seller where the new level neither collects tax nor pays out — the one rule a term is held to (check).
 */
function keptTerms(stored: { origin?: string[]; destination?: string[] }, can: PresenceCapabilities): { origin: string[]; destination: string[] } {
  const terms = normaliseTerms(stored);
  return { origin: terms.origin, destination: can.tax && can.payouts ? terms.destination : terms.destination.filter((code) => !putsDutyOnSeller(code)) };
}

function normaliseTerms(input: { origin?: string[]; destination?: string[] }): { origin: string[]; destination: string[] } {
  const clean = (list?: string[]) => [...new Set((list ?? []).map((c) => incotermEntry(c)?.code).filter((c): c is string => Boolean(c)))];
  return { origin: clean(input.origin), destination: clean(input.destination) };
}

/** 2026-11-13 — the countries a number belongs to by its dialling code: the longest code that matches, every country sharing it. */
export function countriesOfNumber(phone: string): Array<{ code: string; name: string }> {
  const p = (phone ?? '').replace(/[\s-]/g, '');
  const codes = [...new Set(COUNTRY_CATALOGUE.map((c) => c.dialCode))].filter((d) => p.startsWith(d)).sort((a, b) => b.length - a.length);
  if (!codes.length) return [];
  return COUNTRY_CATALOGUE.filter((c) => c.dialCode === codes[0]).map((c) => ({ code: c.code, name: c.name }));
}
