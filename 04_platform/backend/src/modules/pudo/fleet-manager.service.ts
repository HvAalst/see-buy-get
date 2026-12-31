import { Inject, Injectable, Optional } from '@nestjs/common';
import { RestingAccounts } from '../../foundation/auth/resting-accounts';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { createHash, randomBytes } from 'crypto';
import { countryAndMoney } from '../../foundation/money/currency';
import { DidService } from '../../foundation/did/did.service';
import { IdentityVault } from '../../foundation/data-firewall/identity-vault.service';
import { OperationalStore } from '../../foundation/data-firewall/operational-store.service';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { Geocoder, GEOCODER } from './geocoder';
import { CarrierPapers, FleetClockView, FleetManager, FleetManagerKyc, FleetManagerRequirements, FleetManagerStatus, FleetSetupRow, FleetSignupView, FleetStaffStep, FleetStopShown, type FleetCard, type FleetCodeRotatedTold, type FleetWorkBlock } from './fleet.types';
import type { MailOffice } from '../../foundation/mail/mail.staff';
import { sameSigner, type Signer } from '../../foundation/entity/same-person';
import { clockAt, clocksOfCountry, isTimeZone, utcDay, zoneName } from './fleet-clock';
import { CARRIER_PAPER_KINDS, fleetPapers, lapsedOf, offRoadLine, offRoadLineSaid, paperLapsesAt, type CarrierCoverProof, type CarrierPaperKind, type PaperStatus } from './papers';
import { isKnownCurrency } from '../../foundation/countries/catalogue';
import { MediaService } from './media.service';
import { EntityService } from '../../foundation/entity/entity.service';
import { PresenceService } from '../../foundation/presence/presence.service';
import { NETWORK_JURISDICTION } from './pudo.config';
import { refused } from './notice-words/refuse';
import { listOf, said, type Said } from './notice-words/say';
import type { NoticeKey } from './notice-words/catalog';
import { codeSaid } from './notice-words/codes';
import { refuseBsn } from './id-numbers';
import { fleetCard, fleetShown } from './fleet-shown';

interface RegisterManagerInput {
  companyName: string;
  /** ISO-3166-alpha-2 country of incorporation; defaults to the network's own jurisdiction. */
  jurisdiction?: string;
  tradingName?: string;
  contactPhone: string;
  contactEmail?: string;
  ownerFullName: string;
  ownerNationalId: string;
  /** 2026-12-05 — `ownerNationalId` is the number of a card or passport from another country (id-numbers.ts). */
  ownerForeignDocument?: boolean;
  depotAddress?: string;
  location?: { lat: number; lng: number };
  requirements: FleetManagerRequirements;
}

const fp = (value: string): string => createHash('sha256').update(value.trim().toLowerCase()).digest('hex');

/**
 * FleetManagerService — onboards the fleet OPERATOR who owns the vehicles and employs the drivers
 * (Compendium Ch 19), with its own eligibility filter distinct from agents/drivers: a valid business
 * registration, a regulated transport-operator licence, and a tax ID, plus a depot location. Lifecycle
 * DRAFT → KYC_PENDING → APPROVED → ACTIVE → SUSPENDED — APPROVED needs vetting + KYC docs; ACTIVE needs
 * a refundable operating bond. Only an ACTIVE manager may register vehicles + onboard drivers. Reuses
 * the GLOS backbone: a DID, the Golden Record in the vault, a tier-2 'fleet-manager' core entry.
 * 2026-12-07 — SUSPENDED is a closed account (forgetOwner) and nothing else: staff stop an ACTIVE fleet from taking new work
 * with `stopFleet`, which keeps it ACTIVE so its office signs in and reads why (W5).
 */
/** An hour as a plan is asked with it: 7:00 or 07:00. */
const DAY_START = /^([01]?\d|2[0-3]):[0-5]\d$/;

/** 2026-12-07 — how many steps of a fleet's staff history are kept: the newest, the oldest let go. */
const STAFF_STEPS_KEPT = 50;

@Injectable()
export class FleetManagerService {
  // Durable: onboarded fleet managers (KYC state, bond, the tenant boundary S3 authorizes against).
  private readonly managers = new PersistentMap<string, FleetManager>('pudo-fleet-managers', { sealed: true }); // keyed by DID
  /**
   * WHOSE ACCOUNT put a fleet's papers on record — kept BESIDE the fleet, never on it: the record is the fleet's own
   * to read, and it has no business holding a member of staff's account. Asked when somebody approves.
   */
  private readonly enteredKeys = new PersistentMap<string, string>('pudo-fleet-kyc-entered-keys'); // fleet DID → account
  /**
   * 2026-12-07 — WHO OF SEEBUYGET STAFF STOPPED A FLEET, OR LET IT WORK AGAIN, when and why (W5): kept BESIDE the fleet, never on
   * it, for the same reason as enteredKeys — the record is the fleet's own to read. Oldest first, the last STAFF_STEPS_KEPT.
   */
  private readonly staffSteps = new PersistentMap<string, FleetStaffStep[]>('pudo-fleet-staff-steps'); // fleet DID → steps

  constructor(
    private readonly dids: DidService,
    private readonly vault: IdentityVault,
    private readonly core: OperationalStore,
    private readonly events: EventBus,
    private readonly entities: EntityService,
    private readonly presence: PresenceService,
    @Inject(GEOCODER) private readonly geocoder: Geocoder,
    // Optional so the specs that build this by hand keep working, exactly as DriverService does it; the
    // boot spec is what catches it missing from the real module.
    @Optional() private readonly media?: MediaService,
    // Optional for the same reason: without it no fleet is ever at rest.
    @Optional() private readonly rest?: RestingAccounts,
  ) {}

  /**
   * The sister that contracts and pays this fleet — THE MONEY GATE, refusing by name.
   *
   * A fleet may now stand where no sister does (the presence ladder: in a country we only match, the fleet IS
   * the local operator). What it cannot do there is be paid by us, and this says so in those words rather than
   * "no daughter company".
   */
  entityIdOf(manager: FleetManager): string {
    const own = this.entityIdOrNone(manager);
    if (own) return own;
    const country = manager.jurisdiction ?? NETWORK_JURISDICTION;
    this.presence.require(country, 'payouts');
    return this.entities.requireForJurisdiction(country).entityId;
  }

  /** The sister behind this fleet, or nothing — for read paths, which must answer rather than refuse. */
  entityIdOrNone(manager: FleetManager): string | undefined {
    return manager.entityId ?? this.entities.forJurisdiction(manager.jurisdiction ?? NETWORK_JURISDICTION)?.entityId;
  }

  /** The fleet-manager eligibility filter. Returns the list of unmet hard requirements. */
  unmetRequirements(input: { requirements: FleetManagerRequirements; location?: { lat: number; lng: number }; depotAddress?: string }): string[] {
    const r = input.requirements;
    const fails: string[] = [];
    if (!r.businessRegistrationNo?.trim()) fails.push('a registered business number is required');
    if (!r.transportOperatorLicence?.trim()) fails.push('a transport-operator licence is required');
    if (!r.taxId?.trim()) fails.push('a tax ID is required');
    if (!input.location && !input.depotAddress?.trim()) fails.push('a depot location (map pin and/or address) is required');
    return fails;
  }

  /** unmetRequirements as phrases, each said in the reader's language: the English of each is the line above. */
  unmetRequirementsSaid(input: { requirements: FleetManagerRequirements; location?: { lat: number; lng: number }; depotAddress?: string }): Said[] {
    const r = input.requirements;
    const fails: Said[] = [];
    if (!r.businessRegistrationNo?.trim()) fails.push(said('refuse.fleetManager.unmet.businessNo'));
    if (!r.transportOperatorLicence?.trim()) fails.push(said('refuse.fleetManager.unmet.operatorLicence'));
    if (!r.taxId?.trim()) fails.push(said('refuse.fleetManager.unmet.taxId'));
    if (!input.location && !input.depotAddress?.trim()) fails.push(said('refuse.fleetManager.unmet.depot'));
    return fails;
  }

  /**
   * `signedUp`: the fleet itself filled in the front page's form (FleetSignupController), rather than a member of staff
   * the console's. Everything else is the same record, refused for the same reasons.
   */
  register(input: RegisterManagerInput, opts: { signedUp?: boolean; phoneAsTold?: boolean } = {}): FleetManager {
    const unmet = this.unmetRequirementsSaid(input);
    if (unmet.length) throw refused('REQUIREMENTS_NOT_MET', said('refuse.fleetManager.doesNotMeetFleetManagerRequirements', { unmet: listOf(unmet, '; ') }));
    // Where this company is incorporated decides which sister contracts it. It used to REFUSE a country with no
    // sister — which made the presence ladder's central promise false: in a country we only match, the fleet is
    // the local operator, and a fleet that cannot register there cannot be matched there. So the question is now
    // the one the shops were asked (P2): does the network operate here at all? Where it does and no sister
    // exists, the fleet stands with no entity, and the money gate (entityIdOf) refuses by name if money is asked.
    const jurisdiction = (input.jurisdiction || NETWORK_JURISDICTION).toUpperCase();
    // Signing up is taken where the network operates and where it is COMING (2026-10-25): the account and its papers ahead of the day it opens.
    if (!this.presence.can(jurisdiction, 'signUp')) {
      throw refused('FORBIDDEN', said('refuse.fleetManager.seebuygetDoesNotTakeSign', { jurisdiction }));
    }
    // 2026-11-13 — test mode: only a listed number signs a fleet up.
    this.presence.requireTester(jurisdiction, input.contactPhone, said('refuse.presence.what.signingAFleetUp'));
    // 2026-12-05 — the owner's number where the company stands: a Dutch BSN is refused before anything is written.
    refuseBsn(jurisdiction, input.ownerNationalId, { field: 'ownerNationalId', foreignDocument: input.ownerForeignDocument });
    const entity = this.entities.forJurisdiction(jurisdiction);
    const location = input.location ?? this.geocoder.geocode(input.depotAddress!).location;

    // Dedup — one business registration / tax ID / operator licence across the network.
    const prints = { reg: fp(input.requirements.businessRegistrationNo), tax: fp(input.requirements.taxId), lic: fp(input.requirements.transportOperatorLicence) };
    const taken = this.numbersTaken();
    if (taken.has(prints.reg)) throw refused('DUPLICATE', said('refuse.fleetManager.aFleetManagerWithThis'));
    if (taken.has(prints.tax)) throw refused('DUPLICATE', said('refuse.fleetManager.aFleetManagerWithThis2'));
    if (taken.has(prints.lic)) throw refused('DUPLICATE', said('refuse.fleetManager.aFleetManagerWithThis3'));

    const did = this.dids.generate(`pudo-fleet:${input.contactPhone}`, { role: 'fleet-manager' }).id;
    const { vaultRef } = this.vault.store({ fullName: input.ownerFullName, governmentId: input.ownerNationalId, phone: input.contactPhone }, { region: 'local' });
    this.core.upsert({ did, vaultRef, tier: 2, status: 'pending', capabilities: ['fleet-manager'], metadata: { companyName: input.companyName } });

    const manager: FleetManager = {
      managerId: `flm_${randomBytes(8).toString('hex')}`,
      did,
      vaultRef,
      companyName: input.companyName,
      jurisdiction,
      // Absent where no sister operates: nothing of ours contracts or pays this fleet there.
      ...(entity ? { entityId: entity.entityId } : {}),
      tradingName: input.tradingName,
      contactPhone: input.contactPhone,
      ...(opts.phoneAsTold ? { contactPhoneAsTold: true as const } : {}),
      contactEmail: input.contactEmail,
      // 2026-12-09 — who typed it: the fleet itself (its sign-up) or staff (the console). Only the fleet's may carry a code.
      ...(input.contactEmail ? { contactEmailSetBy: opts.signedUp ? ('fleet' as const) : ('staff' as const) } : {}),
      depotAddress: input.depotAddress?.trim() || undefined,
      location,
      requirements: input.requirements,
      bondPaid: false,
      status: 'DRAFT',
      createdAt: new Date().toISOString(),
      ...(opts.signedUp ? { signedUpAt: new Date().toISOString() } : {}),
    };
    this.managers.set(did, manager);
    return manager;
  }

  /** Upload KYC docs (business reg cert, operator licence, owner ID, proof of address) → KYC_PENDING. */
  submitKyc(
    did: string,
    documents: { businessRegCertRef: string; operatorLicenceRef: string; ownerIdRef: string; proofOfAddressRef: string },
    /** The member of staff putting them on record, where it is staff: asked again when somebody approves. */
    by?: Signer,
  ): FleetManager {
    const m = this.require(did);
    if (m.status !== 'DRAFT') throw refused('INVALID_STATE', said('refuse.fleetManager.managerIsExpectedDraft', { status: codeSaid('fleetManager', m.status) }));
    if (!documents.businessRegCertRef || !documents.operatorLicenceRef || !documents.ownerIdRef || !documents.proofOfAddressRef) {
      throw refused('KYC_INCOMPLETE', said('refuse.fleetManager.kycRequiresABusinessRegistration'));
    }
    const { businessRegCertRef, operatorLicenceRef, ownerIdRef, proofOfAddressRef } = documents;
    m.kyc = { businessRegCertRef, operatorLicenceRef, ownerIdRef, proofOfAddressRef, submittedAt: new Date().toISOString(), ...(by?.name ? { enteredBy: by.name } : {}) };
    if (by?.key) this.enteredKeys.set(did, by.key);
    else this.enteredKeys.delete(did);
    m.kycRejection = undefined;
    return this.transition(m, 'KYC_PENDING');
  }

  /**
   * 2026-12-05 — the fleets whose next step is staff's, for staff notices, as the console's fleetStep reads them: papers to
   * put on record (one staff registered), papers to approve, a bond to record. Papers a member of staff put on record wait
   * for somebody else (`first`); a fleet that signed itself up and whose papers came back waits on the fleet, not on us.
   */
  setupWaiting(): Array<{ did: string; jurisdiction?: string; step: 'papers' | 'approve' | 'bond'; first?: { name: string; key?: string } }> {
    type Waiting = { did: string; jurisdiction?: string; step: 'papers' | 'approve' | 'bond'; first?: { name: string; key?: string } };
    return this.list().flatMap((m): Waiting[] => {
      const where = m.jurisdiction ? { jurisdiction: m.jurisdiction } : {};
      if (m.status === 'DRAFT') return m.signedUpAt ? [] : [{ did: m.did, ...where, step: 'papers' as const }];
      if (m.status === 'APPROVED') return [{ did: m.did, ...where, step: 'bond' as const }];
      if (m.status !== 'KYC_PENDING') return [];
      const key = this.enteredKeys.get(m.did);
      const first = m.kyc?.enteredBy ? { first: { name: m.kyc.enteredBy, ...(key ? { key } : {}) } } : {};
      return [{ did: m.did, ...where, step: 'approve' as const, ...first }];
    });
  }

  /**
   * 2026-12-14 — THE PAPERS OF A FLEET WAITING FOR STAFF: its registration, its operator's licence, its owner's ID and its proof of
   * address, as its row shows them. Nothing once staff have decided — as a shop's (AgentService.papersAwaitingDecision).
   */
  papersAwaitingDecision(did: string): string[] {
    const m = this.require(did);
    if (m.status !== 'KYC_PENDING' || !m.kyc) return [];
    return [m.kyc.businessRegCertRef, m.kyc.operatorLicenceRef, m.kyc.ownerIdRef, m.kyc.proofOfAddressRef].filter((x): x is string => Boolean(x));
  }

  /** Did this reader put the fleet's papers on record? Then they are not the one to approve them. */
  papersEnteredBy(m: Pick<FleetManager, 'did' | 'kyc'>, reader: Signer): boolean {
    if (!m.kyc?.enteredBy) return false;
    return sameSigner(reader, { name: m.kyc.enteredBy, key: this.enteredKeys.get(m.did) });
  }

  /**
   * Vetting decision: approve → APPROVED (post the bond next); refuse → DRAFT, with the reason kept for whoever puts
   * the papers on record again.
   *
   * TWO PEOPLE. A fleet's papers are put on record by a member of staff (the fleet cannot sign in until it is
   * active), so the one check on them is that somebody ELSE looks before the fleet is approved. Refusing is not held
   * to that: taking one's own entry back is not approving it.
   */
  decideKyc(did: string, approve: boolean, by?: string, reason?: string, signer?: Signer): FleetManager {
    const m = this.require(did);
    if (m.status !== 'KYC_PENDING') throw refused('INVALID_STATE', said('refuse.fleetManager.managerIsExpectedKycPending', { status: codeSaid('fleetManager', m.status) }));
    if (!approve) {
      const why = reason?.trim();
      if (why) m.kycRejection = { reason: why, at: new Date().toISOString(), ...(by ? { by } : {}) };
      // The owner's ID photo goes with the decision (the owner, 2026-11-01: "People's ID photos only" — as a driver's since 2026-10-30).
      this.media?.dropCheckedPaper(m.kyc?.ownerIdRef);
      // 2026-12-14 — and so do the company's papers sent with it (data minimisation): nothing was decided on them, and a fresh set
      // is put on record. What stays is the reason and who refused.
      for (const ref of [m.kyc?.businessRegCertRef, m.kyc?.operatorLicenceRef, m.kyc?.proofOfAddressRef]) this.media?.dropRefusedPaper(ref);
      m.kyc = undefined;
      this.enteredKeys.delete(did);
      return this.transition(m, 'DRAFT');
    }
    if (!m.kyc) throw refused('KYC_INCOMPLETE', said('refuse.fleetManager.cannotApproveKycDocumentsMissing'));
    if (signer && this.papersEnteredBy(m, signer)) throw refused('FORBIDDEN', said('refuse.fleetManager.youPutThesePapersOn'));
    const unmet = this.unmetRequirementsSaid(m);
    if (unmet.length) throw refused('APPROVAL_BLOCKED', said('refuse.fleetManager.cannotApproveUnmet', { unmet: listOf(unmet, '; ') }));
    this.core.upsert({ did, vaultRef: m.vaultRef, tier: 2, status: 'active', capabilities: ['fleet-manager'], metadata: { by } });
    // Approved: the owner's ID photo is deleted now (the owner, 2026-11-01: "People's ID photos only" — as a driver's since 2026-10-30); the company's papers are kept.
    this.media?.dropCheckedPaper(m.kyc.ownerIdRef);
    m.kyc = { ...m.kyc, ownerIdRef: undefined, ownerIdDeletedAt: new Date().toISOString() };
    return this.transition(m, 'APPROVED');
  }

  /** Record the refundable operating bond → ACTIVE (the manager may now register a fleet). */
  recordBond(did: string): FleetManager {
    const m = this.require(did);
    if (m.status !== 'APPROVED') throw refused('INVALID_STATE', said('refuse.fleetManager.managerIsExpectedApprovedBefore', { status: codeSaid('fleetManager', m.status) }));
    m.bondPaid = true;
    if (!m.loginCode) m.loginCode = `FM-${randomBytes(3).toString('hex').toUpperCase()}`; // console sign-in code
    this.transition(m, 'ACTIVE');
    void this.events.publish(GlosEvent.Pudo.FleetManagerActivated, { did, managerId: m.managerId, companyName: m.companyName }, { source: 'pudo' }).catch(() => undefined);
    return m;
  }

  /** Fleet-console sign-in: resolve an ACTIVE manager from their login code (or DID). */
  login(credential: string): FleetManager {
    const c = (credential || '').trim();
    // The CODE only. It used to accept the manager's DID as well, and a DID is an identifier rather than
    // a secret: it is returned by the fleet dashboard, stamped on vehicles and drivers, and printed by
    // the seeder. Anything published by design cannot also be the thing that proves who you are.
    const m = [...this.managers.values()].find((x) => x.loginCode === c.toUpperCase());
    if (!m) throw refused('AUTH_CODE_INVALID', said('refuse.fleetManager.unknownSignInCode'));
    if (m.status !== 'ACTIVE') throw refused('AUTH_NOT_ACTIVE', said('refuse.fleetManager.fleetManagerIsNotYet', { status: codeSaid('fleetManager', m.status) }));
    return m;
  }

  /**
   * Which fleet a code belongs to — a NAME, not a session.
   *
   * Deliberately returns nothing that could be used against the company: the console shows "Kilima
   * Logistics" so the person can see they are signing into the right fleet before they type a PIN, and
   * a wrong code is caught here rather than blamed on their PIN two fields later.
   */
  lookup(code: string): FleetManager {
    return this.login(code);
  }

  /**
   * Record the operator's own papers. Staff only — these are dates read off a document, not self-declared.
   *
   * Recorded whatever the sister enforces, because a date nobody asked for is a date nobody can act on
   * the day somebody decides to. Passing null clears one; leaving a field out leaves it alone.
   */
  recordPapers(
    did: string,
    input: { licenceExpiresAt?: string | null; licenceNumber?: string | null; insurancePolicy?: string | null; insuranceExpiresAt?: string | null; insuranceCovers?: 'goods_in_transit' | 'carrier_liability' | 'both' | null; insuranceLimit?: number | null; insuranceCurrency?: string | null },
    by?: string,
    now = Date.now(),
  ): FleetManager {
    const m = this.require(did);
    const who = by?.trim();
    if (!who) throw refused('FIELD_REQUIRED', said('refuse.fleetManager.sayWhoIsRecordingThese'));
    const next: CarrierPapers = { ...(m.papers ?? {}), sent: { ...(m.papers?.sent ?? {}) }, refused: { ...(m.papers?.refused ?? {}) } };
    const set = (key: 'licenceExpiresAt' | 'insurancePolicy' | 'insuranceExpiresAt', value: string | null | undefined, isDate: boolean) => {
      if (value === undefined) return;
      if (value === null || !value.trim()) return void delete next[key];
      const v = value.trim();
      if (isDate && (!/^\d{4}-\d{2}-\d{2}$/.test(v) || Number.isNaN(Date.parse(v)))) {
        throw refused('VALIDATION_FAILED', said('refuse.fleetManager.anExpiryMustBeA'));
      }
      next[key] = isDate ? v : v.slice(0, 120);
    };
    set('licenceExpiresAt', input.licenceExpiresAt, true);
    set('insuranceExpiresAt', input.insuranceExpiresAt, true);
    set('insurancePolicy', input.insurancePolicy, false);
    // What the cover is for, and up to how much a load — read off the same policy (the user, 2026-10-28: "they must prove it").
    if (input.insuranceCovers !== undefined) {
      if (input.insuranceCovers === null) delete next.insuranceCovers;
      else next.insuranceCovers = input.insuranceCovers;
    }
    if (input.insuranceLimit !== undefined || input.insuranceCurrency !== undefined) {
      const limit = input.insuranceLimit === undefined ? next.insuranceLimit : input.insuranceLimit;
      const currency = input.insuranceCurrency === undefined ? next.insuranceCurrency : input.insuranceCurrency?.trim().toUpperCase();
      if (limit == null) {
        delete next.insuranceLimit;
        delete next.insuranceCurrency;
      } else {
        if (!Number.isFinite(limit) || limit <= 0) throw refused('VALIDATION_FAILED', said('refuse.fleetManager.aCoverLimitIsAn'));
        if (!isKnownCurrency(currency)) throw refused('VALIDATION_FAILED', said('refuse.fleetManager.sayTheMoneyTheCover'));
        next.insuranceLimit = Math.round(limit);
        next.insuranceCurrency = currency!;
      }
    }

    // A renewed licence can carry a new number. Checked BEFORE anything is written, so a refused number
    // is not also a half-recorded date — the same one-licence-one-operator rule registration keeps.
    const number = input.licenceNumber?.trim();
    const numberChanges = Boolean(number && number !== m.requirements.transportOperatorLicence);
    if (numberChanges && this.numbersTaken().has(fp(number!))) {
      throw refused('DUPLICATE', said('refuse.fleetManager.aFleetManagerWithThis3'));
    }

    /*
     * WHAT EACH DATE WAS READ FROM, for the papers whose date this call recorded.
     *
     * A document the fleet sent is the image this date came off, so it becomes that paper's own copy and
     * leaves the waiting list. A date recorded with nothing sent was read off a document in somebody's hand,
     * and says so by having no copy — never by leaving the OLD document beside a NEW date. Either way the
     * previous copy starts its clock rather than sitting in a drawer for the life of the fleet.
     *
     * CLEARING a date is a correction, not a reading, so a document still waiting stays waiting.
     */
    const retire: string[] = [];
    // Papers whose sent document this recorded — the fleet was waiting on these answers, and is told.
    const answered: Array<{ kind: CarrierPaperKind; expiresAt: string }> = [];
    const settle = (kind: CarrierPaperKind, date: string | null | undefined, copyKey: 'licenceCopyRef' | 'insuranceCopyRef') => {
      if (date === undefined) return;
      const previous = next[copyKey];
      const recorded = Boolean(date?.trim());
      const pending = next.sent?.[kind];
      if (recorded && pending) {
        next[copyKey] = pending.copyRef;
        answered.push({ kind, expiresAt: date!.trim() });
      } else delete next[copyKey];
      if (previous && previous !== next[copyKey]) retire.push(previous);
      if (recorded) {
        delete next.sent![kind];
        delete next.refused![kind];
      }
    };
    settle('operator_licence', input.licenceExpiresAt, 'licenceCopyRef');
    settle('carrier_insurance', input.insuranceExpiresAt, 'insuranceCopyRef');

    if (numberChanges) {
      m.requirements = { ...m.requirements, transportOperatorLicence: number! };
    }
    m.papers = {
      ...next,
      sent: Object.keys(next.sent!).length ? next.sent : undefined,
      refused: Object.keys(next.refused!).length ? next.refused : undefined,
      recordedBy: who,
      recordedAt: new Date(now).toISOString(),
    };
    this.managers.set(m.did, m);
    for (const ref of retire) this.media?.retireAccountDoc(ref, new Date(now));
    for (const a of answered) {
      void this.events.publish(GlosEvent.Pudo.FleetPaperChecked, { did: m.did, kind: a.kind, accepted: true, expiresAt: a.expiresAt }, { source: 'pudo' }).catch(() => undefined);
    }
    // 2026-12-07 — and whatever was sent: the fleet's open screens read its papers again (the third review of W5).
    void this.events.publish(GlosEvent.Pudo.FleetPapersRecorded, { did: m.did }, { source: 'pudo' }).catch(() => undefined);
    return m;
  }

  /**
   * THE CARRIER'S COVER, PROVEN (the user, 2026-10-28: "they must prove it"): its carrier-insurance paper as staff recorded
   * it off the policy the fleet SENT — never a date typed on somebody's word — while it runs. Nothing otherwise.
   */
  coverOf(did: string, now = Date.now()): CarrierCoverProof | undefined {
    const p = this.managers.get(did)?.papers;
    if (!p?.insuranceExpiresAt || !p.insuranceCopyRef) return undefined;
    if (paperLapsesAt(p.insuranceExpiresAt) <= now) return undefined;
    return {
      ...(p.insurancePolicy ? { policy: p.insurancePolicy } : {}),
      expiresAt: p.insuranceExpiresAt,
      ...(p.insuranceCovers ? { covers: p.insuranceCovers } : {}),
      ...(p.insuranceLimit != null && p.insuranceCurrency ? { limit: p.insuranceLimit, currency: p.insuranceCurrency } : {}),
      ...(p.recordedAt ? { checkedAt: p.recordedAt } : {}),
    };
  }

  /**
   * THE FLEET SENDS ITS RENEWED DOCUMENT: an image of it, and the expiry it read off it.
   *
   * Until this existed the fleet app told the office to "send the renewed document to SeeBuyGet" with no
   * way to do it, and staff were asked to record a date they had no way to see. The date sent here
   * switches nothing on; it waits beside the image until somebody here reads the same document and types
   * it (recordPapers). One waiting document per paper — a second send replaces the first, which was never
   * accepted, so nothing rests on it.
   *
   * `ownerDid` is who UPLOADED the image. adopt() refuses anybody else's media and anything already
   * attached elsewhere, so this cannot relabel another account's picture as a licence.
   */
  sendPaper(
    did: string,
    input: { kind: string; copyRef: string; expiresAt: string; reference?: string },
    sender: { ownerDid: string; by?: string },
    now = Date.now(),
  ): FleetManager {
    const m = this.require(did);
    if (!CARRIER_PAPER_KINDS.includes(input.kind as CarrierPaperKind)) throw refused('VALIDATION_FAILED', said('refuse.fleetManager.unknownPaper', { kind: input.kind }));
    const kind = input.kind as CarrierPaperKind;
    const expiresAt = input.expiresAt?.trim();
    if (!expiresAt || !/^\d{4}-\d{2}-\d{2}$/.test(expiresAt) || Number.isNaN(Date.parse(expiresAt))) {
      throw refused('VALIDATION_FAILED', said('refuse.fleetManager.anExpiryMustBeA'));
    }
    // A renewal already in the past is a misreading — sent, it would ask staff to record a lapse.
    if (paperLapsesAt(expiresAt) <= now) {
      throw refused('VALIDATION_FAILED', said('refuse.fleetManager.thatDateHasAlreadyPassed', { paper: said(`papersWatch.paperLower.${kind}` as NoticeKey) }));
    }
    if (!this.media) throw refused('INVALID_STATE', said('refuse.fleetManager.documentsCannotBeKeptIn'));
    if (!this.media.adopt(input.copyRef, sender.ownerDid, { type: 'fleet', id: did }, kind === 'operator_licence' ? 'kyc_licence' : 'kyc_insurance')) {
      throw refused('PHOTO_REQUIRED', said('refuse.fleetManager.thatImageCouldNotBe'));
    }

    const papers: CarrierPapers = { ...(m.papers ?? {}) };
    const earlier = papers.sent?.[kind];
    if (earlier && earlier.copyRef !== input.copyRef) this.media.purgeByOwner(earlier.copyRef, earlier.ownerDid);
    const reference = input.reference?.trim().slice(0, 120);
    papers.sent = {
      ...(papers.sent ?? {}),
      [kind]: { copyRef: input.copyRef, ownerDid: sender.ownerDid, expiresAt, ...(reference ? { reference } : {}), sentAt: new Date(now).toISOString(), ...(sender.by ? { sentBy: sender.by } : {}) },
    };
    // Sending again answers the last refusal; leaving it up would tell them to fix what they just fixed.
    if (papers.refused?.[kind]) {
      const refused = { ...papers.refused };
      delete refused[kind];
      papers.refused = Object.keys(refused).length ? refused : undefined;
    }
    m.papers = papers;
    this.managers.set(m.did, m);
    return m;
  }

  /**
   * The document they sent is not accepted — unreadable, the wrong paper, a date that is not on it.
   *
   * A REFUSAL CARRIES A REASON, because the fleet is shown it and one it cannot act on leaves it where
   * silence did. The image is deleted now rather than kept on a clock: nothing was recorded from it, so it
   * is a picture of somebody's licence that proves nothing.
   */
  refusePaper(did: string, kindInput: string, reason: string, by?: string, now = Date.now()): FleetManager {
    const m = this.require(did);
    if (!CARRIER_PAPER_KINDS.includes(kindInput as CarrierPaperKind)) throw refused('VALIDATION_FAILED', said('refuse.fleetManager.unknownPaper2', { kindInput }));
    const kind = kindInput as CarrierPaperKind;
    const pending = m.papers?.sent?.[kind];
    if (!pending) throw refused('INVALID_STATE', said('refuse.fleetManager.nothingHasBeenSentTo'));
    const why = reason?.trim();
    if (!why) throw refused('REASON_REQUIRED', said('refuse.fleetManager.aRefusalMustSayWhy'));

    const sent = { ...(m.papers!.sent ?? {}) };
    delete sent[kind];
    m.papers = {
      ...m.papers,
      sent: Object.keys(sent).length ? sent : undefined,
      refused: { ...(m.papers!.refused ?? {}), [kind]: { reason: why.slice(0, 500), at: new Date(now).toISOString(), ...(by ? { by } : {}) } },
    };
    this.managers.set(m.did, m);
    this.media?.purgeByOwner(pending.copyRef, pending.ownerDid);
    void this.events.publish(GlosEvent.Pudo.FleetPaperChecked, { did: m.did, kind, accepted: false, reason: why.slice(0, 500) }, { source: 'pudo' }).catch(() => undefined);
    return m;
  }

  /** The operator's own papers as of now — always derived, never stored (see papers.ts). */
  papersOf(did: string, now = Date.now()): PaperStatus[] {
    return fleetPapers(this.require(did), now);
  }

  /**
   * Which of this fleet's own papers the sister behind it will not trade without. Usually none.
   *
   * A fleet standing where no sister does enforces nothing, and that is the honest answer rather than a
   * gap: in a country the network only matches, the fleet IS the local operator and nobody here is
   * carrying the regulatory exposure that would entitle us to make the call.
   */
  enforcedFor(m: FleetManager): string[] {
    const entityId = this.entityIdOrNone(m);
    return entityId ? this.entities.carrierPapersFor(entityId).enforce : [];
  }

  /**
   * WHY THIS FLEET MAY NOT TAKE ON NEW WORK, in words a person can act on. Empty when it may.
   *
   * One gate, several reasons — not being active, a stop by SeeBuyGet staff, a paused account, and a lapsed paper the
   * sister behind it enforces — because they are the same question asked of the same fleet at the same moment, and
   * several gates would have been several places to forget.
   *
   * It answers about NEW commitments only. A fleet that is stopped or out of licence halfway through a
   * run must still deliver, sign the note and be settled: stopping that would strand somebody's cargo and
   * lose the delivery signature, which punishes the shipper for the carrier's paperwork.
   *
   * 2026-12-07 — a stop says who stopped it (SeeBuyGet staff) and never why: a shipper booking a run reads this line, and the
   * reason is the fleet's and staff's (W5).
   */
  tradingBlocks(did: string, now = Date.now()): string[] {
    const m = this.managers.get(did);
    if (!m) return ['We do not know this fleet'];
    if (m.status !== 'ACTIVE') return [`${m.companyName} is ${m.status.toLowerCase().replace('_', ' ')} on the network`];
    if (m.stoppedByStaff) return [`SeeBuyGet staff stopped ${m.companyName}`];
    // Its owner muted the account: no new commitment, and what it is already carrying is finished (above).
    if (this.rest?.isResting(did)) return [`${m.companyName} has paused its account`];

    const enforced = new Set(this.enforcedFor(m));
    if (!enforced.size) return [];
    return lapsedOf(fleetPapers(m, now))
      .filter((p) => enforced.has(p.kind))
      .map(offRoadLine);
  }

  /** tradingBlocks as phrases, each said in the reader's language: the English of each is the line above. */
  tradingBlocksSaid(did: string, now = Date.now()): Said[] {
    const m = this.managers.get(did);
    if (!m) return [said('refuse.fleetManager.block.unknown')];
    if (m.status !== 'ACTIVE') return [said('refuse.fleetManager.block.status', { company: m.companyName, status: codeSaid('fleetManagerWords', m.status) })];
    if (m.stoppedByStaff) return [said('refuse.fleetManager.block.stopped', { company: m.companyName })];
    if (this.rest?.isResting(did)) return [said('refuse.fleetManager.block.paused', { company: m.companyName })];

    const enforced = new Set(this.enforcedFor(m));
    if (!enforced.size) return [];
    return lapsedOf(fleetPapers(m, now))
      .filter((p) => enforced.has(p.kind))
      .map(offRoadLineSaid);
  }

  /**
   * 2026-12-09 — WHY THIS FLEET'S DRIVERS TAKE NOTHING NEW, as one word (the owner: "settle them the same way", F3): its account
   * closed, not approved (yet), stopped by SeeBuyGet staff, paused by its owner, or a paper its company enforces lapsed — the
   * reasons tradingBlocks gives, in its order. Nothing when it works. Never throws: every door its drivers use asks it
   * (FleetService.takesNew). Work they took on already goes on: they deliver it, as the fleet does.
   */
  workBlockOf(did: string | undefined, now = Date.now(), withStop = true): FleetWorkBlock | undefined {
    const m = did ? this.managers.get(did) : undefined;
    if (!m) return undefined;
    if (m.status === 'SUSPENDED') return 'closed';
    if (m.status !== 'ACTIVE') return 'notApproved';
    // 2026-12-09 — `withStop` false: the reasons besides a staff stop, which has its own notices (FleetBlockWatch).
    if (withStop && m.stoppedByStaff) return 'stopped';
    if (this.rest?.isResting(m.did)) return 'paused';
    const enforced = new Set(this.enforcedFor(m));
    if (enforced.size && lapsedOf(fleetPapers(m, now)).some((p) => enforced.has(p.kind))) return 'lapsed';
    return undefined;
  }

  /**
   * 2026-12-09 — NO BUSINESS BEFORE VETTING (the owner: "settle them the same way", F5): a fleet takes part — links to a partner,
   * takes an order offered, is linked by a business — only once SeeBuyGet has checked its papers and it is active. Refused by its
   * name, in the reader's words. A closed account says so. A fleet we hold no record of is not asked here: the door it came by
   * refuses an unknown fleet itself.
   */
  assertApproved(did: string): void {
    const m = this.managers.get(did);
    if (!m || m.status === 'ACTIVE') return;
    if (m.status === 'SUSPENDED') throw refused('CARRIER_NOT_TRADING', said('refuse.fleetManager.block.status', { company: m.companyName, status: codeSaid('fleetManagerWords', m.status) }));
    throw refused('CARRIER_NOT_TRADING', said('refuse.fleetManager.notApprovedYet', { company: m.companyName }));
  }

  /** The same question, refused by name. Thrown wherever a NEW commitment to this carrier would begin. */
  assertMayTakeWork(did: string, now = Date.now()): void {
    const blocks = this.tradingBlocksSaid(did, now);
    if (blocks.length) throw refused('CARRIER_NOT_TRADING', said('refuse.fleetManager.thisCarrierIsNotTakingNew', { blocks: listOf(blocks, '; ') }));
  }

  /**
   * 2026-12-25 — A SIGN-UP LEFT WITHOUT ITS PAPERS IS REMOVED (FleetPapersDueService, after two reminders and 30 days). Only a
   * fleet that signed ITSELF up, whose papers are with the fleet, and that never worked: one staff registered, one whose papers
   * are with us or checked, and one that ever had its bond recorded are left exactly as they are, and nothing is said back.
   *
   * Removed means gone: the owner's name, ID number and phone leave the vault, any picture still kept for it goes, and the record
   * is deleted — so its registration, tax and licence numbers are free for whoever signs that company up next. A fleet in this
   * state has no vehicle, no driver and no load (each needs an active fleet), so nothing points at it.
   */
  releaseSignup(did: string): { company: string; jurisdiction?: string } | undefined {
    const m = this.managers.get(did);
    if (!m || m.status !== 'DRAFT' || !m.signedUpAt || m.bondPaid || m.loginCode) return undefined;
    if (m.vaultRef && this.vault.exists(m.vaultRef)) this.vault.forget(m.vaultRef, { purpose: 'signup-not-finished', requesterDid: did });
    for (const ref of [m.kyc?.businessRegCertRef, m.kyc?.operatorLicenceRef, m.kyc?.ownerIdRef, m.kyc?.proofOfAddressRef]) this.media?.purgeByOwner(ref, did);
    this.managers.delete(did);
    this.enteredKeys.delete(did);
    this.staffSteps.delete(did);
    // The profile that says what this DID may do: nothing, and no name of a company with it.
    this.core.upsert({ did, tier: 2, status: 'suspended', capabilities: [] });
    this.dids.forgetController(did);
    return { company: m.companyName, ...(m.jurisdiction ? { jurisdiction: m.jurisdiction } : {}) };
  }

  /**
   * THE OWNER CLOSED THEIR ACCOUNT (2026-10-22): their name, national ID and phone leave the vault, the contact phone
   * and email go, the owner's ID and proof-of-address photographs go, and the fleet is suspended. The company's own
   * papers (registration, operator licence) stay with the loads it carried: they are the company's, not a person's.
   */
  forgetOwner(did: string): void {
    const m = this.managers.get(did);
    if (!m) return;
    if (m.vaultRef && this.vault.exists(m.vaultRef)) this.vault.forget(m.vaultRef, { purpose: 'account-closed', requesterDid: did });
    for (const ref of [m.kyc?.ownerIdRef, m.kyc?.proofOfAddressRef]) this.media?.purgeByOwner(ref, did);
    m.contactPhone = '';
    delete m.contactEmail;
    delete m.contactEmailSetBy;
    m.status = 'SUSPENDED';
    // 2026-12-09 — since when: what the console's closed fleets with money held say (ClosedFleetSettlementService).
    m.closedAt ??= new Date().toISOString();
    // 2026-12-07 — a closed account is not also stopped: there is nothing left to lift. Its staff history stays with staff.
    delete m.stoppedByStaff;
    this.managers.set(did, m);
    this.dids.forgetController(did);
    // 2026-12-09 — its drivers are released and told (FleetBlockWatch, FleetMoveService.releaseFromClosed).
    void this.events.publish(GlosEvent.Pudo.FleetClosed, { did, company: m.companyName }, { source: 'pudo' }).catch(() => undefined);
  }

  /**
   * 2026-12-07 — STOP THIS FLEET (the owner: "Still many weaknesses, fix them as well", W5). It was `suspend`: no reason, nobody
   * named, nobody told, no way back, and the fleet marked as a closed account is, so its office could not even sign in to read
   * why. Now staff write why, from their own sign-in. The fleet takes on nothing new (tradingBlocks, and every door its drivers
   * use through FleetService.takesNew) and finishes what it took on before. It stays ACTIVE: its office signs in and reads why.
   * Who did it is a step in the fleet's staff history, staff's alone. Refused before anything is written.
   */
  stopFleet(did: string, reason: string | undefined, by?: string, now: number = Date.now()): FleetManager {
    const m = this.require(did);
    if (m.status === 'SUSPENDED') throw refused('INVALID_STATE', said('refuse.fleetManager.stopAccountClosed'));
    if (m.status !== 'ACTIVE') throw refused('INVALID_STATE', said('refuse.fleetManager.stopNotWorkingYet', { company: m.companyName }));
    if (m.stoppedByStaff) throw refused('INVALID_STATE', said('refuse.fleetManager.alreadyStopped'));
    const why = reason?.trim();
    if (!why) throw refused('REASON_REQUIRED', said('refuse.fleetManager.stopNeedsWhy'));
    m.stoppedByStaff = { reason: why.slice(0, 500), at: new Date(now).toISOString() };
    this.managers.set(did, m);
    this.noteStaffStep(did, { act: 'stopped', ...(by ? { by } : {}), reason: m.stoppedByStaff.reason }, now);
    void this.events
      .publish(GlosEvent.Pudo.FleetStopped, { did, company: m.companyName, reason: m.stoppedByStaff.reason }, { source: 'pudo' })
      .catch(() => undefined);
    return m;
  }

  /**
   * 2026-12-07 — LET IT WORK AGAIN (staff, with why): the stop is lifted, a step in the staff history, its office and drivers told.
   * `stoppedAt`: when the stop staff read was made. A stop made again since, for a reason they have not seen, is refused, not lifted
   * with words written about the old one (the second review of W5).
   */
  letWorkAgain(did: string, reason: string | undefined, by?: string, now: number = Date.now(), stoppedAt?: string): FleetManager {
    const m = this.require(did);
    if (!m.stoppedByStaff) throw refused('INVALID_STATE', said('refuse.fleetManager.notStopped'));
    if (stoppedAt !== undefined && stoppedAt !== m.stoppedByStaff.at) throw refused('INVALID_STATE', said('refuse.fleetManager.stoppedAgainSince'));
    const why = reason?.trim()?.slice(0, 500);
    if (!why) throw refused('REASON_REQUIRED', said('refuse.fleetManager.workAgainNeedsWhy'));
    delete m.stoppedByStaff;
    this.managers.set(did, m);
    this.noteStaffStep(did, { act: 'workAgain', ...(by ? { by } : {}), reason: why }, now);
    void this.events
      .publish(GlosEvent.Pudo.FleetWorksAgain, { did, company: m.companyName, reason: why }, { source: 'pudo' })
      .catch(() => undefined);
    return m;
  }

  /**
   * Whether staff stopped this fleet. Never throws: the board, the offers and every driver's door ask it. 2026-12-07 — `at` (ms):
   * stopped AT that moment — a take-in a counter made with no signal before the stop, sent once the signal came back, is judged as
   * when it was made, as its price card is (the second review of W5). Without it: now.
   */
  isStopped(did: string | undefined, at?: number): boolean {
    const stop = did ? this.managers.get(did)?.stoppedByStaff : undefined;
    if (!stop) return false;
    if (at == null) return true;
    const since = Date.parse(stop.at);
    return !Number.isFinite(since) || since <= at;
  }

  /** The stop as staff read it: when, why, and who did it, from the staff history, where the name is staff's alone. */
  stopOf(did: string): FleetStopShown | undefined {
    const stop = this.managers.get(did)?.stoppedByStaff;
    if (!stop) return undefined;
    const step = [...(this.staffSteps.get(did) ?? [])].reverse().find((s) => s.act === 'stopped');
    return { ...stop, ...(step?.by ? { by: step.by } : {}) };
  }

  /** Who stopped this fleet or let it work again, when and why: newest first. Staff's alone. */
  staffHistory(did: string): FleetStaffStep[] {
    return [...(this.staffSteps.get(did) ?? [])].reverse();
  }

  /** 2026-12-09 — a closed fleet's final settlement, approved or declined, in its staff history (ClosedFleetSettlementService). */
  noteSettlementStep(did: string, step: Omit<FleetStaffStep, 'at'> & { act: 'finalSettlement' | 'finalSettlementDeclined' }, now: number = Date.now()): void {
    this.noteStaffStep(did, step, now);
  }

  private noteStaffStep(did: string, step: Omit<FleetStaffStep, 'at'>, now: number): void {
    const steps = [...(this.staffSteps.get(did) ?? []), { ...step, at: new Date(now).toISOString() }];
    this.staffSteps.set(did, steps.slice(-STAFF_STEPS_KEPT));
  }

  isActive(did: string): boolean {
    return this.managers.get(did)?.status === 'ACTIVE';
  }

  /** Guard used by vehicle/driver registration — only an ACTIVE manager may build a fleet. */
  requireActive(did: string): FleetManager {
    const m = this.require(did);
    if (m.status !== 'ACTIVE') throw refused('INVALID_STATE', said('refuse.fleetManager.fleetManagerIsMustBe', { status: codeSaid('fleetManager', m.status) }));
    return m;
  }

  kycQueue(): FleetManager[] {
    return [...this.managers.values()].filter((m) => m.status === 'KYC_PENDING');
  }

  get(did: string): FleetManager {
    return this.require(did);
  }

  list(): FleetManager[] {
    return [...this.managers.values()];
  }

  /**
   * EVERY FLEET, AS THE STAFF WHO SET FLEETS UP READ THEM: where each stands, what is next, and whether this reader is
   * the one who put its papers on record (and so not the one to approve them). A fleet does not sign itself up — it
   * is set up by staff and its office then signs in with the code it is given — so this is where one comes to be.
   */
  settingUp(reader: Signer): FleetSetupRow[] {
    return this.list()
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .map((m) => ({
        did: m.did,
        companyName: m.companyName,
        ...(m.tradingName ? { tradingName: m.tradingName } : {}),
        status: m.status,
        ...(m.jurisdiction ? { jurisdiction: m.jurisdiction } : {}),
        contactPhone: m.contactPhone,
        ...(m.contactPhoneAsTold ? { contactPhoneAsTold: true as const } : {}),
        ...(m.depotAddress ? { depotAddress: m.depotAddress } : {}),
        requirements: m.requirements,
        createdAt: m.createdAt,
        ...(m.kyc ? { papers: { ...m.kyc, enteredByMe: this.papersEnteredBy(m, reader) } } : {}),
        ...(m.kycRejection ? { refused: m.kycRejection } : {}),
        // The code is the office's way in once the fleet is active, and staff are who pass it on. 2026-12-09 — the first one only:
        // a code replaced since is the fleet's alone (w2-fleet 2); staff read when it was replaced.
        ...(m.status === 'ACTIVE' && m.loginCode && this.staffMaySeeCode(m) ? { loginCode: m.loginCode } : {}),
        ...(m.codeRotatedAt ? { codeRotatedAt: m.codeRotatedAt } : {}),
        ...(m.signedUpAt ? { signedUpAt: m.signedUpAt } : {}),
        // 2026-12-07 — stopped by staff: when, why, and who (this list is staff's alone, W5).
        ...(m.stoppedByStaff ? { stopped: this.stopOf(m.did)! } : {}),
      }));
  }

  /**
   * THE FLEETS A PERSON SIGNED UP, as they read them back on the front page: where each stands, and why its papers came
   * back. Only fleets that signed themselves up — a fleet staff registered is the console's to set up, not this page's.
   */
  signupsOf(dids: string[]): FleetSignupView[] {
    return dids
      .map((did) => this.managers.get(did))
      .filter((m): m is FleetManager => Boolean(m?.signedUpAt))
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1))
      .map((m) => ({
        did: m.did,
        companyName: m.companyName,
        status: m.status,
        createdAt: m.createdAt,
        ...(m.kyc ? { papersSentAt: m.kyc.submittedAt } : {}),
        ...(m.kycRejection ? { refused: { reason: m.kycRejection.reason, at: m.kycRejection.at } } : {}),
        ...countryAndMoney(m.jurisdiction),
      }));
  }

  /**
   * The list as anyone who is NOT this fleet may see it.
   *
   * The raw list carried `loginCode` — which IS the credential for the fleet console — alongside the
   * company's tax id, transport-operator licence, business registration and depot address. The route had
   * no role on it, so every authenticated actor in the network could read them: a shopkeeper's token, a
   * driver's, a vendor's. That is not a leak of company data, it is a sign-in for every fleet we host.
   *
   * 2026-12-09 — NEED TO KNOW (the owner: "settle them the same way", F6): the outside view was a copy with fields deleted, so its
   * email, its pin on the map, its company of ours, its clock, its status and dates still went out. Now another company reads the
   * fleet's public card alone — its name, its country and the kinds of vehicle it runs (fleetCard), built field by field, so a field
   * added later is never shown by default. And only fleets SeeBuyGet has approved are listed to them: no business before vetting.
   */
  listScoped(tenant: string | undefined, isOperator: boolean, kindsOf?: (did: string) => string[]): Array<FleetManager | Partial<FleetManager> | FleetCard> {
    return this.list()
      .filter((m) => isOperator || (tenant !== undefined && m.did === tenant) || m.status === 'ACTIVE')
      .map((m) => this.viewFor(m, tenant, isOperator, kindsOf));
  }

  /**
   * One fleet as THIS caller may see it — the whole record for the fleet itself and for network staff, the outside
   * view for everybody else. The single-fleet read used to return the raw record to any signed-in account that
   * knew the DID, which is the same hole the list had, one route over. 2026-12-09 — the outside view is the fleet's public card
   * (F6): `kindsOf` names the kinds of vehicle it runs (the controller asks the vehicle register).
   */
  viewFor(m: FleetManager, tenant: string | undefined, isOperator: boolean, kindsOf?: (did: string) => string[]): FleetManager | Partial<FleetManager> | FleetCard {
    if (isOperator) {
      // 2026-12-09 — a code replaced since the fleet was made active is the fleet's alone (w2-fleet 2): staff read when, never it.
      if (this.staffMaySeeCode(m)) return m;
      const staffView: Partial<FleetManager> = { ...m };
      delete staffView.loginCode;
      return staffView;
    }
    // 2026-12-07 — the fleet itself reads its whole record without the names of the staff who checked it (fleet-shown.ts).
    if (tenant && m.did === tenant) return fleetShown(m);
    // Everybody else: the public card, an allow-list — so a field added later (the office's first sign-in, who set the contact
    // email, the login code) is never shown by default.
    return fleetCard(m, kindsOf?.(m.did) ?? []);
  }

  /**
   * The fleet a person CHOSE after proving themselves with phone + PIN — so a forgotten code locks nobody out.
   * A DID is not a secret and is not treated as one: it only names the fleet, exactly as the code does now, and the
   * session is still granted only to a person holding the manager role for it.
   */
  requireSignInByDid(did?: string): FleetManager {
    if (!did?.trim()) throw refused('FIELD_REQUIRED', said('refuse.fleetManager.giveTheFleetCodeOr'));
    const m = this.managers.get(did.trim());
    if (!m) throw refused('AUTH_CODE_INVALID', said('refuse.fleetManager.unknownFleet'));
    if (m.status !== 'ACTIVE') throw refused('AUTH_NOT_ACTIVE', said('refuse.fleetManager.fleetManagerIsNotYet', { status: codeSaid('fleetManager', m.status) }));
    return m;
  }

  /**
   * Issue the fleet a new code. The old one stops naming the fleet at once; sessions are the person's and stay.
   *
   * 2026-12-09 — BY SEEBUYGET STAFF (w2-fleet 2; common practice: an administrator may revoke and replace a credential that leaked,
   * but never sees the new one — its owner is told and receives it): `staff` says who and why. Why is asked before anything is
   * written; who and why are a step in the fleet's staff history (staff's alone); the office is told in its bell (with why and the
   * office of its country, never who). The new code is the fleet's to read in its own app: no staff read carries it from now on
   * (`staffMaySeeCode`).
   */
  rotateCode(did: string, staff?: { by?: string; reason: string | undefined; office?: MailOffice }, now: number = Date.now()): FleetManager {
    const m = this.requireActive(did);
    const why = staff ? staff.reason?.trim()?.slice(0, 500) : undefined;
    if (staff && !why) throw refused('REASON_REQUIRED', said('refuse.fleetManager.codeRotateNeedsWhy'));
    let code: string;
    do code = `FM-${randomBytes(3).toString('hex').toUpperCase()}`;
    while ([...this.managers.values()].some((x) => x.loginCode === code));
    m.loginCode = code;
    m.codeRotatedAt = new Date(now).toISOString();
    this.managers.set(m.did, m);
    if (staff && why) {
      this.noteStaffStep(did, { act: 'codeRotated', ...(staff.by ? { by: staff.by } : {}), reason: why }, now);
      const told: FleetCodeRotatedTold = { did, company: m.companyName, reason: why, at: m.codeRotatedAt, ...(staff.office ? { office: staff.office } : {}) };
      void this.events.publish(GlosEvent.Pudo.FleetCodeRotatedByStaff, told, { source: 'pudo' }).catch(() => undefined);
    }
    return m;
  }

  /**
   * 2026-12-09 — WHETHER STAFF MAY READ THE FLEET'S CODE (w2-fleet 2): only the one issued when it was made active, which staff hand to
   * its office to sign in the first time (tower.fleets.codeHint). Once it has been replaced — by its office or by staff — the code is
   * the fleet's alone, read in its own Fleet app.
   */
  staffMaySeeCode(m: Pick<FleetManager, 'codeRotatedAt'>): boolean {
    return !m.codeRotatedAt;
  }

  /**
   * 2026-12-09 — ONE OF ITS MANAGERS SIGNED IN TO THE FLEET APP (the coordinator's gap 1): written the first time only. Before it, a
   * code staff replace has nowhere in the app to be read, so it is handed to the fleet's first manager instead (pudo.controller).
   */
  /**
   * 2026-12-09 — MAY A SIGN-IN CODE BE EMAILED TO THE FLEET'S CONTACT ADDRESS (the coordinator's must-fix; common practice: a credential
   * goes only to a channel its owner set or proved, never to one an administrator could have typed). Only where the fleet's own people
   * set it, on their sign-up. Set by staff, or not known who set it: no.
   */
  contactEmailIsTheFleets(m: Pick<FleetManager, 'contactEmail' | 'contactEmailSetBy'>): boolean {
    return Boolean(m.contactEmail?.trim()) && m.contactEmailSetBy === 'fleet';
  }

  noteOfficeSignedIn(did: string, now: number = Date.now()): void {
    const m = this.managers.get(did);
    if (!m || m.officeSignedInAt) return;
    m.officeSignedInAt = new Date(now).toISOString();
    this.managers.set(did, m);
  }

  // --- internals ---

  private transition(m: FleetManager, status: FleetManagerStatus): FleetManager {
    m.status = status;
    // 2026-12-07 — written at once: an activation (the bond, the code) or a decision on its papers was kept only by the store's
    // backstop flush, and a restart inside that window lost it (found while fixing W5).
    this.managers.set(m.did, m);
    return m;
  }

  /* ---------------------------------------------------------------- the fleet's own clock -- */

  /**
   * THE TIME ZONE A FLEET KEEPS. What its office said, where it said; otherwise its country's, where the country
   * keeps exactly one clock. A country with several is not guessed at: the fleet has no clock until its office
   * chooses. Never throws — it is asked about fleets from places that only hold a DID.
   */
  zoneOf(did: string | undefined, now: number = Date.now()): string | undefined {
    const m = did ? this.managers.get(did) : undefined;
    if (!m) return undefined;
    if (m.timeZone && isTimeZone(m.timeZone)) return m.timeZone;
    const kept = clocksOfCountry(m.jurisdiction ?? NETWORK_JURISDICTION, now);
    return kept.length === 1 ? kept[0] : undefined;
  }

  /** The day it is for this fleet: on its own clock, or in UTC where it has none. */
  todayOf(did: string | undefined, now: number = Date.now()): string {
    const zone = this.zoneOf(did, now);
    return zone ? clockAt(now, zone).day : utcDay(now);
  }

  /** The clock as the office is shown it: which zone, where it comes from, what time it is there, what it may choose. */
  clockOf(did: string, now: number = Date.now()): FleetClockView {
    const m = this.require(did);
    const choices = clocksOfCountry(m.jurisdiction ?? NETWORK_JURISDICTION, now).map((timeZone) => ({ timeZone, name: zoneName(timeZone, now), now: clockAt(now, timeZone).clock }));
    const zone = this.zoneOf(did, now);
    if (!zone) return { source: 'none', choices };
    const t = clockAt(now, zone);
    return { timeZone: zone, name: zoneName(zone, now), now: t.clock, today: t.day, source: m.timeZone === zone ? 'office' : 'country', choices };
  }

  /**
   * The office says which clock it keeps. Any place's own zone: a fleet near a border may well keep its neighbour's.
   * Changing it changes what "today" is from the next request on, and nothing already recorded: a delivery's time
   * was written down on the clock the fleet kept that day.
   */
  setTimeZone(did: string, zone: string): FleetManager {
    const m = this.require(did);
    const z = (zone ?? '').trim();
    if (!isTimeZone(z)) throw refused('INVALID_INPUT', said('refuse.fleetManager.thatIsNotATime'), { field: 'timeZone' });
    m.timeZone = z;
    this.managers.set(did, m);
    return m;
  }

  /**
   * THE HOUR A FLEET'S DAY STARTS (2026-12-02 — the owner: "we can tackle this bit by bit"). Seven in the morning was
   * every fleet's, so a fleet that starts at nine had its shippers told at seven that nothing was on a vehicle. It is
   * the start time of the plan its office last accepted: said by doing, never a setting of its own. Nothing where it
   * has accepted no plan — the caller keeps its default. Never throws: it is asked about fleets that only hold a DID.
   */
  dayStartOf(did: string | undefined): string | undefined {
    const kept = did ? this.managers.get(did)?.dayStart : undefined;
    return kept && DAY_START.test(kept) ? kept : undefined;
  }

  /** Kept when a plan is accepted. An hour that is none, or a fleet that is none, keeps nothing. */
  dayStartSaid(did: string, hhmm: string): void {
    const m = this.managers.get(did);
    if (!m || !DAY_START.test(hhmm) || m.dayStart === hhmm) return;
    m.dayStart = hhmm;
    this.managers.set(did, m);
  }

  /**
   * THE REGISTRATION, TAX AND LICENCE NUMBERS ALREADY HERE — read from the records each time (2026-12-25). They used to be kept
   * in memory beside the records and never read back at start: after every restart a company could be registered a second time.
   * From the records there is nothing to fall out of step, and a sign-up removed (releaseSignup) frees its numbers by being gone.
   */
  private numbersTaken(): Set<string> {
    const taken = new Set<string>();
    for (const m of this.managers.values()) {
      for (const n of [m.requirements?.businessRegistrationNo, m.requirements?.taxId, m.requirements?.transportOperatorLicence]) if (n?.trim()) taken.add(fp(n));
    }
    return taken;
  }

  private require(did: string): FleetManager {
    const m = this.managers.get(did);
    if (!m) throw refused('NOT_FOUND', said('refuse.fleetManager.fleetManagerNotFound', { did }));
    return m;
  }
}
