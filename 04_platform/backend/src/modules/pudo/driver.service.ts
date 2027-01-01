import { driverPapers, lapsedOf, offRoadLine, offRoadLineSaid, paperLapsesAt, type CarrierCoverProof } from './papers';
import { currencyForJurisdiction } from '../../foundation/money/currency';
import { Injectable, Optional } from '@nestjs/common';
import { MediaService } from './media.service';
import { MAX_HELPERS } from './load-work';
import { hashPhone } from '../../foundation/identity/phone';
import { TOWING_KINDS, type TowingKind } from './trailer-rules';
import { GlosError } from '../../foundation/http/glos-error';
import { refused } from './notice-words/refuse';
import { countryName, day as dayShown, said, sayEnglish, type Said } from './notice-words/say';
import type { NoticeKey } from './notice-words/catalog';
import { MAX_NUDGE_MIN_EARN, MAX_WORK_RADIUS_KM } from './pudo.config';
import { PartnerLedgerService } from './partner-ledger.service';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { randomBytes } from 'crypto';
import { RegistrationPrints, type IdentityFields, type PrintField } from '../../foundation/identity/registration-prints';
import { DidService } from '../../foundation/did/did.service';
import { IdentityVault } from '../../foundation/data-firewall/identity-vault.service';
import { OperationalStore } from '../../foundation/data-firewall/operational-store.service';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { VEHICLE_SPEC, VehicleClass } from './fleet.config';
import { CourierAsk, DriverKyc, DriverRegistry, FleetDriver, FleetRemoval, Vehicle, type DriverStopTold, type FleetWorkBlock, type BadgePhotoStep, type IdMissCase, type IdMissCounterStep, type IdMissPlace } from './fleet.types';
import { FleetManagerService } from './fleet-manager.service';
import { EntityService } from '../../foundation/entity/entity.service';
import { PresenceService } from '../../foundation/presence/presence.service';
import { NETWORK_CURRENCY, NETWORK_JURISDICTION } from './pudo.config';
import { catalogueEntry, isKnownCurrency } from '../../foundation/countries/catalogue';
import { codeSaid } from './notice-words/codes';
import { refuseBsn, refuseBsnOnPassport } from './id-numbers';
import { criminalRecordAsked, fleetTickCounts, recordDueAgain, recordKeepsWorking } from './country-checklist';
import { IdMissCounters } from './id-miss-counters';

/** A time a driver was in one fleet. */
export interface FleetSpell {
  fleetDid: string;
  from: string;
  to?: string;
}

interface RegisterDriverInput {
  displayName: string; // shop-floor label (non-PII)
  fullName: string;
  nationalId: string;
  mobile: string;
  licenceClasses: VehicleClass[]; // vehicle classes the driver is cleared to operate
  licenceNumber?: string; // required for heavy registry
  licenceExpiresAt?: string; // required for heavy registry
  criminalRecordClear?: boolean;
  homeZone?: string;
  managerDid?: string; // the fleet manager that employs this driver (must be ACTIVE)
  /** ISO-3166-alpha-2 legal residence — for an INDEPENDENT courier only; ignored when a fleet employs
   *  them, because the network pays the fleet. Defaults to the network's own jurisdiction. */
  jurisdiction?: string;
  /** 2026-12-05 — the person said `nationalId` is the number of a card or passport from another country (id-numbers.ts). */
  foreignDocument?: boolean;
}

/**
 * What a driver is told when their details are already held — the same sentences as before, now with the
 * field they name carried beside them, so an app can say what to do next rather than parse English.
 */
const DRIVER_HELD: Record<Exclude<PrintField, 'device'>, NoticeKey> = {
  nationalId: 'refuse.driver.heldNationalId',
  phone: 'refuse.driver.heldPhone',
  licence: 'refuse.driver.heldLicence',
};
const driverHeld = (field: PrintField): GlosError =>
  refused('DUPLICATE', said(DRIVER_HELD[field as Exclude<PrintField, 'device'>]), { field, register: 'driver' });

/**
 * BETWEEN FLEETS: a fleet took them off and nobody has taken them on. No `managerDid` used to mean "an independent
 * courier" everywhere, and a driver a fleet let go would have read as one — paid as one, with a public page — while
 * the network never contracted them as anything. Ask this wherever "no fleet" is about to mean "their own boss".
 */
export function betweenFleets(driver: Pick<FleetDriver, 'managerDid' | 'removedFrom'>): boolean {
  return !driver.managerDid && Boolean(driver.removedFrom);
}

/**
 * Round 39 — NOBODY HAS SEEN THIS RIDER'S ID: a bicycle or motorcycle rider in no fleet who rode at once, whose photo of
 * their ID no member of staff has looked at yet. A heavier vehicle's driver was vetted before they rode, and a courier
 * whose ask to ride alone was approved had their ID read then — both have `kyc`.
 */
export function idUnseen(driver: Pick<FleetDriver, 'registry' | 'managerDid' | 'kyc' | 'idCheck'>): boolean {
  return driver.registry === 'light' && !driver.managerDid && !driver.kyc && !driver.idCheck?.seenAt;
}

/** Why a driver whose ID went to somebody else cannot start a shift — and the one thing that ends it. */
export const idHoldLine = (reference: string): string =>
  `the national ID on your registration went to somebody else (reference ${reference}) — put the number of your own ID card on record, in Settings, and you can drive again`;

/** 2026-12-06 — the steps of a driver's badge photo history kept: the latest, a few a year being the most a driver sees. */
export const BADGE_HISTORY_KEEP = 200;

/**
 * 2026-12-06 — NUMBERS TYPED AT COUNTERS THAT WERE NOT THE DRIVER'S (the owner: "fix 3 and 4", the third): the third in a day
 * tells the driver, their office and staff. A day begins at the first after the last day ran out, as a counter's wrong pass
 * codes are counted (fleet.service.ts).
 */
export const ID_MISSES_TOLD_AT = 3;
export const ID_MISS_DAY_MS = 24 * 60 * 60 * 1000;
/** A number that matches at the same counter within this time takes that counter's misses back: they were slips of the finger. */
export const ID_MISS_SLIP_MS = 60 * 60 * 1000;
/** The places of a day, and of what waits on staff, kept: the latest. */
const ID_MISS_PLACES_KEPT = 20;

/** Where a number was typed, as the controller says the counter it came from (counterSeen). */
export interface IdCheckedAt {
  /** The shop or hub — or, for staff, the member of staff. */
  did: string;
  name?: string;
  staff?: boolean;
  /** One of the place's people, where they sign in under their own name. */
  by?: string;
  /** 2026-12-06 — a shop or a hub, and where it is: what staff are told of a counter (id-miss-counters.ts). */
  kind?: 'shop' | 'hub';
  country?: string;
}

/** One driver's misses in a day: where each was typed and by which counter (to take slips back), never the number. */
interface IdMissDay {
  since: string;
  count: number;
  places: Array<IdMissPlace & { key?: string }>;
  /** The driver and their office were told in this day: once a day. */
  toldAt?: string;
}

/** A place as staff and the history see it: the counter's name, or staff — never who typed it, never the number. */
const placeShown = (p: IdMissPlace & { key?: string }): IdMissPlace => ({ ...(p.at ? { at: p.at } : {}), ...(p.staff ? { staff: true } : p.name ? { name: p.name } : {}) });

/** The places, once each, without the time: for a history step. */
function placesOnce(places: IdMissPlace[]): IdMissPlace[] {
  const seen = new Set<string>();
  const out: IdMissPlace[] = [];
  for (const p of places) {
    const key = p.staff ? 'staff' : p.name ? `at:${p.name}` : 'counter';
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(p.staff ? { staff: true } : p.name ? { name: p.name } : {});
  }
  return out;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function dayOf(iso: string): string {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** A moment's day as dayOf says it, with the day itself so each language writes it its own way. */
function dayOfShown(iso: string) {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : dayShown(dayOf(iso), d.toISOString().slice(0, 10));
}


/**
 * DriverService — driver identity + onboarding (Compendium Ch 19), staged by the vehicle classes the
 * driver is cleared for. A bike/motorcycle courier takes the LIGHT path (register → ACTIVE, badge
 * issued) so micro-businesses can join the MDP→PUDO feeder with minimal friction. Anyone cleared for
 * a heavier class (tuktuk/car/van/bus/truck) takes the HEAVY path — a real licence with an expiry,
 * KYC docs, a clean-record check, and operator vetting before a badge is issued. Reuses the GLOS
 * backbone: a DID per driver, the Golden Record in the vault, a tier-2 entry in the operational core.
 */
@Injectable()
export class DriverService {
  // Durable: onboarded drivers + their badge index (badgeId → DID). If drivers reload but the badge
  // index does not, handover badge resolution breaks after a restart — so both persist.
  private readonly drivers = new PersistentMap<string, FleetDriver>('pudo-drivers', { sealed: true }); // keyed by DID
  private readonly badges = new PersistentMap<string, string>('pudo-driver-badges'); // badgeId → DID
  /**
   * 2026-12-27 — WHICH FLEET A DRIVER WAS IN, AND WHEN (work-days.service.ts): a fleet's numbers count what its drivers did for it, and a
   * driver who moves takes none of it to the next office. Keyed by DID, oldest first; it goes with the account.
   */
  private readonly fleetSpells = new PersistentMap<string, FleetSpell[]>('pudo-driver-fleet-spells');
  // 2026-12-06 — each driver's badge photo history, for staff: written as it happens, never changed (badgePhotoHistory).
  private readonly badgeHistory = new PersistentMap<string, BadgePhotoStep[]>('pudo-badge-photo-history'); // keyed by DID
  // 2026-12-06 — numbers typed at counters that were not the driver's: each driver's day, and what waits on staff. Never a number.
  private readonly idMissDays = new PersistentMap<string, IdMissDay>('pudo-badge-id-miss-days'); // keyed by DID
  private readonly idMissCases = new PersistentMap<string, IdMissCase>('pudo-badge-id-miss-cases'); // keyed by DID
  // 2026-12-06 — and each shop's or hub's: the different drivers of its day, and what waits on staff (the owner: "fix as recommended", the fifth).
  private readonly idMissCounters = new IdMissCounters(ID_MISS_DAY_MS, ID_MISS_SLIP_MS);
  // One national ID, one mobile, one licence number across the network — kept on disk, keyed, normalised.
  private readonly prints = new RegistrationPrints('driver');

  constructor(
    private readonly dids: DidService,
    private readonly vault: IdentityVault,
    private readonly core: OperationalStore,
    private readonly events: EventBus,
    private readonly managers: FleetManagerService,
    private readonly entities: EntityService,
    private readonly presence: PresenceService,
    // Optional so the specs that build this by hand keep working; app.boot.spec catches it missing from
    // the module. Without it a courier cannot send a photograph, and is told so rather than silently not.
    @Optional() private readonly media?: MediaService,
    // 2026-11-20 — where a partner contracts and pays (Partnered), its own list prices a driver's steps (the payments plan, 3a).
    @Optional() private readonly partners?: PartnerLedgerService,
  ) {}

  /**
   * Who the network actually pays for this driver's work, and therefore which sister owes it.
   *
   * A fleet-attached driver resolves to their FLEET: the sister contracts the fleet as a supplier, pays
   * it one invoice in one currency, and what the fleet then pays its own drivers — in which countries,
   * under whose employment law, with what withholding — is the fleet's business and never ours. An
   * independent courier resolves to themselves, settled by the sister where they legally reside.
   */
  settlingEntityIdOf(driver: FleetDriver): string {
    if (driver.managerDid) return this.managers.entityIdOf(this.managers.get(driver.managerDid));
    if (driver.entityId) return driver.entityId;
    const country = driver.jurisdiction ?? NETWORK_JURISDICTION;
    const sister = this.entities.forJurisdiction(country);
    if (sister) return sister.entityId;
    this.presence.require(country, 'payouts'); // refuses by name where we only match
    return this.entities.requireForJurisdiction(country).entityId;
  }

  /**
   * Who actually gets paid for this driver's work, and which sister owes it.
   *
   * The network contracts a FLEET or an independent courier — never a person who happens to be at a
   * wheel — so a fleet driver's money is owed to their fleet. See the scope boundary: we move parcels, we
   * do not do payroll, and the payable is keyed to who we CONTRACT with rather than who does the work.
   *
   * Note what this does NOT change: the driver's own earnings register stays keyed to the DRIVER. "What
   * did I earn today" and "who does the network owe" are different questions with legitimately different
   * answers, and collapsing them would either hide a fleet driver's own record from them or quietly turn
   * their earnings into their employer's ledger row.
   */
  /**
   * The sister that settles this driver's work, or nothing — where the driver's fleet stands in a country we only
   * match. For paths that must answer rather than refuse: a delivery must not fail because nobody of ours pays.
   */
  payeeOrNone(did: string): { entityId?: string; payeeDid: string } {
    const driver = this.require(did);
    const entityId = driver.managerDid
      ? this.managers.entityIdOrNone(this.managers.get(driver.managerDid))
      : driver.entityId ?? this.entities.forJurisdiction(driver.jurisdiction ?? NETWORK_JURISDICTION)?.entityId;
    return { ...(entityId ? { entityId } : {}), payeeDid: driver.managerDid ?? driver.did };
  }

  /**
   * What loading a bag pays this driver, and in what money: the list of the company that settles them (their fleet's,
   * or their own country's for a courier). One answer for the offer that promises it and the scan that pays it.
   */
  payTermsOf(did: string): { bagLoadPay: number; currency: string } {
    // 2026-11-20 — no company of ours settles them: the partner's own list, where a partner contracts and pays (3a).
    const list = this.entities.amountsFor(this.payeeOrNone(did).entityId ?? this.partners?.ratesEntityAt(this.countryOfWork(did)));
    return { bagLoadPay: list.toteLoadFee, currency: list.currency ?? currencyForJurisdiction(this.countryOfWork(did)) };
  }

  /**
   * The country a driver's work is settled in: their fleet's, or their own for a courier. Where no company of ours
   * stands there yet, its money is the one their figures are said in — never the network's (the owner, 2026-10-30).
   */
  /** 2026-11-13 — what the driver's licence covers for towing (trailer-rules.ts): B with code 96, BE, E — the whole list. */
  setTowing(did: string, kinds: string[]): FleetDriver {
    const driver = this.require(did);
    const known = [...new Set(kinds)].filter((k): k is TowingKind => (TOWING_KINDS as readonly string[]).includes(k));
    if (known.length !== new Set(kinds).size) throw refused('INVALID_INPUT', said('refuse.driver.towingKinds', { kinds: TOWING_KINDS.join(', ') }), { field: 'kinds' });
    if (!driver.licence) throw refused('INVALID_STATE', said('refuse.driver.licenceNotOnRecord'));
    driver.licence.towing = known;
    this.drivers.set(did, driver);
    return driver;
  }

  /** 2026-12-18 — the country a fleet's office stands in: where its drivers work (countryOfWork). Throws where no such office is on record. */
  countryOfOffice(managerDid: string): string {
    return this.managers.get(managerDid).jurisdiction ?? NETWORK_JURISDICTION;
  }

  countryOfWork(did: string): string {
    const driver = this.require(did);
    if (driver.managerDid) {
      try {
        return this.managers.get(driver.managerDid).jurisdiction ?? NETWORK_JURISDICTION;
      } catch {
        // A fleet no longer on record: the driver's own country.
      }
    }
    return driver.jurisdiction ?? NETWORK_JURISDICTION;
  }

  /**
   * WHAT MONEY A VEHICLE'S PER-KM RATE IS IN: the money of the company that settles the work done in it — the
   * fleet's company for a fleet's vehicle, the courier's own for a courier's, the same answer `payTermsOf` gives
   * the driver at the wheel. A rate is a figure a driver weighs against other drivers' and then changes; said in
   * no money, or set beside rates in another, it is worse than no figure at all.
   *
   * Undefined where no company of ours settles that work — a fleet standing in a country we only match, a vehicle
   * with no fleet and no owner on record: there the money is whatever the two parties agree, and such a rate is
   * left out of a comparison rather than given a currency by guesswork.
   */
  rateCurrencyOf(vehicle: Pick<Vehicle, 'managerDid' | 'ownerDriverDid'>): string | undefined {
    let entityId: string | undefined;
    try {
      if (vehicle.managerDid) entityId = this.managers.entityIdOrNone(this.managers.get(vehicle.managerDid));
      else if (vehicle.ownerDriverDid) entityId = this.payeeOrNone(vehicle.ownerDriverDid).entityId;
    } catch {
      // An owner that is no longer on record: the rate stands in no money we can name.
    }
    return this.currencyOfCompany(entityId);
  }

  /**
   * The money a driver's per-km rate earns them: that of the company that pays them for the work (`payeeOrNone`, the
   * same answer `driverPayout` posts to), whichever vehicle they are in. Undefined where no company of ours pays them.
   */
  rateCurrencyForDriver(did: string): string | undefined {
    return this.currencyOfCompany(this.payeeOrNone(did).entityId);
  }

  private currencyOfCompany(entityId: string | undefined): string | undefined {
    return entityId ? (this.entities.amountsFor(entityId).currency ?? NETWORK_CURRENCY) : undefined;
  }

  payeeOf(did: string): { entityId: string; payeeDid: string } {
    const driver = this.require(did);
    return { entityId: this.settlingEntityIdOf(driver), payeeDid: driver.managerDid ?? driver.did };
  }

  /**
   * What this driver's work has actually turned into money for, and for WHOM.
   *
   * The jobs register has always carried a `paid` flag, and it has never meant paid: `driverPaid` is set
   * the moment a load is delivered, when the network ACCRUES what it owes. While nothing ever left the
   * building that was a harmless shorthand. It stopped being harmless the day settlement shipped — a
   * screen that says "paid" about money still sitting in the sister's account is a false statement on the
   * one screen somebody opens to find out whether they have been paid.
   *
   * So the two facts are reported apart. `settled` is money a rail confirmed leaving; `inFlight` is a
   * payment on its way. And `payeeDid` names who it goes to, which for a fleet driver is not them — that
   * is the scope boundary made visible rather than left for somebody to discover on payday.
   *
   * WHERE THEY STAND TODAY, AND WHOSE MONEY THE FIGURES ARE. Two things this got wrong:
   *
   *  - "No fleet" was read as "their own boss". A driver a fleet took off, or who left, is in no fleet
   *    and is nobody's courier either — and was told their earnings are paid to them, beside a figure of
   *    nothing. What they earned was paid to the fleet they drove for. `standing: 'none'` says so, and
   *    names no payee, because for work done now there is none.
   *  - For a fleet's driver the figures were the FLEET's: everything the network ever paid that fleet,
   *    for all its drivers, handed to each one of them. The app showed a sentence instead of the number,
   *    so nobody saw it; the answer carried it all the same. The figures are now only ever what reached
   *    THIS driver directly — usually nothing for a fleet's driver, and what they were paid as a courier
   *    for one who rode alone before or since.
   */
  settlementFor(did: string, payouts: { forPayee(payeeDid: string): { settled: number; inFlight: number; currency?: string } }): {
    payeeDid?: string;
    paidToMe: boolean;
    standing: 'own' | 'fleet' | 'none';
    settled: number;
    inFlight: number;
    currency?: string;
  } {
    const driver = this.require(did);
    // WHO is paid is a fact about the contract, not about money — so it is read without asking which sister
    // pays, which would refuse for a driver whose fleet stands where no sister does (a read must answer).
    const standing = driver.managerDid ? 'fleet' : betweenFleets(driver) ? 'none' : 'own';
    const payeeDid = standing === 'fleet' ? driver.managerDid : standing === 'own' ? driver.did : undefined;
    return { ...(payeeDid ? { payeeDid } : {}), paidToMe: standing === 'own', standing, ...payouts.forPayee(driver.did) };
  }

  /**
   * CA6 — the country a vehicle is registered in, as far as the network knows: its fleet's, else the courier's own.
   * Undefined where neither is known, and a rule is then never applied on a guess.
   */
  homeCountryOf(driverDid: string, vehicleManagerDid?: string): string | undefined {
    const managerDid = vehicleManagerDid ?? this.drivers.get(driverDid)?.managerDid;
    if (managerDid) {
      try {
        // 2026-12-15 — a fleet's own country, else its company's (as staff see it: StaffCountryResolvers.fleetCountries),
        // and only then the network's.
        const fleet = this.managers.get(managerDid);
        return fleet.jurisdiction ?? this.companyCountryOf(fleet.entityId) ?? NETWORK_JURISDICTION;
      } catch {
        return undefined;
      }
    }
    return this.drivers.get(driverDid)?.jurisdiction;
  }

  private companyCountryOf(entityId: string | undefined): string | undefined {
    if (!entityId) return undefined;
    try {
      return this.entities.get(entityId).jurisdiction;
    } catch {
      return undefined;
    }
  }

  /** Whether the network contracts this driver directly (an independent courier) or through a fleet — and a driver between fleets is neither. */
  isIndependent(driver: FleetDriver): boolean {
    return !driver.managerDid && !betweenFleets(driver);
  }

  /** The highest registry tier across the driver's cleared classes decides the onboarding path. */
  registryFor(licenceClasses: VehicleClass[]): DriverRegistry {
    return licenceClasses.some((c) => VEHICLE_SPEC[c]?.registry === 'heavy') ? 'heavy' : 'light';
  }

  register(input: RegisterDriverInput): FleetDriver {
    if (!input.licenceClasses?.length) throw refused('FIELD_REQUIRED', said('refuse.driver.selectClass'));
    for (const c of input.licenceClasses) if (!VEHICLE_SPEC[c]) throw refused('INVALID_VEHICLE_CLASS', said('refuse.driver.unknownClass', { class: c }));
    if (input.managerDid) this.managers.requireActive(input.managerDid);
    const registry = this.registryFor(input.licenceClasses);
    // An INDEPENDENT courier is contracted where they legally reside — bicycle or truck, it makes no difference.
    // A fleet-attached driver gets neither field: their fleet is the supplier, and the network has no business
    // knowing where its suppliers' staff live. Asked before anything is fingerprinted, so a refusal costs nothing.
    const independent = !input.managerDid;
    const jurisdiction = independent ? (input.jurisdiction || NETWORK_JURISDICTION).toUpperCase() : undefined;
    // Signing up is taken where the network operates and where it is COMING (2026-10-25): the account and its papers ahead of the day it opens.
    if (jurisdiction && !this.presence.can(jurisdiction, 'signUp')) throw refused('FORBIDDEN', said('refuse.driver.signUpClosedCourier', { country: jurisdiction }));
    // 2026-11-13 — test mode: only a listed number signs a driver up — a fleet's driver where their fleet stands.
    // The country they work in: their fleet's, else their own (countryOfWork, before there is a record to ask).
    let country: string | undefined = jurisdiction;
    // 2026-12-16 — the country whose law says whether a driver's criminal record is asked: where they work, read as recordAsked reads it
    // once there is a record (homeCountryOf) — their fleet's own, else its company's, else the network's.
    let recordCountry: string | undefined = jurisdiction;
    if (input.managerDid) {
      try {
        const fleet = this.managers.get(input.managerDid);
        country = fleet.jurisdiction ?? country;
        recordCountry = fleet.jurisdiction ?? this.companyCountryOf(fleet.entityId) ?? NETWORK_JURISDICTION;
      } catch {
        // an unknown fleet is refused below, as before
      }
    }
    this.presence.requireTester(country, input.mobile, said('refuse.presence.what.signingADriverUp'));

    // Heavy registry requires a real licence (number + expiry, not already expired).
    if (registry === 'heavy') {
      if (!input.licenceNumber?.trim()) throw refused('LICENCE_REQUIRED', said('refuse.driver.licenceNumberRequired'));
      if (!input.licenceExpiresAt) throw refused('LICENCE_REQUIRED', said('refuse.driver.licenceExpiryRequired'));
      if (this.isExpired(input.licenceExpiresAt)) throw refused('LICENCE_EXPIRED', said('refuse.driver.licenceExpired'));
    }

    /*
     * THE THREE FIELDS THE REST OF THIS METHOD ASSUMES IT HAS.
     *
     * `SignupDto.profile` is an unvalidated `Record<string, unknown>` — class-validator checks that it is
     * an object and nothing inside it — so a join form that forgets a field reaches here with it missing.
     * Until then the first thing to touch it was the fingerprint helper, which called `.trim()` on undefined and answered
     * the person with a 500 and the word "Something went wrong". A missing name is not an internal error;
     * it is a question nobody was asked, and the answer has to name the field.
     */
    if (!input.fullName?.trim()) throw refused('FIELD_REQUIRED', said('refuse.driver.nameRequired'));
    if (!input.nationalId?.trim()) throw refused('FIELD_REQUIRED', said('refuse.driver.nationalIdRequired'));
    if (!input.mobile?.trim()) throw refused('FIELD_REQUIRED', said('refuse.driver.mobileRequired'));
    // 2026-12-05 — a number a country's law keeps out (a Dutch BSN) is refused before it is fingerprinted or kept.
    refuseBsn(country, input.nationalId, { field: 'nationalId', foreignDocument: input.foreignDocument });

    // Dedup — one national ID, one mobile, one licence number across the network.
    const identity: IdentityFields = [
      ['nationalId', input.nationalId],
      ['phone', input.mobile],
      ...(input.licenceNumber ? ([['licence', input.licenceNumber]] as const) : []),
    ];
    const held = this.prints.taken(identity);
    if (held) throw driverHeld(held);

    const did = this.dids.generate(`pudo-driver:${input.mobile}`, { role: 'pudo-driver' }).id;
    const { vaultRef } = this.vault.store({ fullName: input.fullName, governmentId: input.nationalId, phone: input.mobile }, { region: 'local' });
    this.core.upsert({ did, vaultRef, tier: 2, status: 'pending', capabilities: ['pudo-driver'], metadata: { registry, homeZone: input.homeZone } });
    this.prints.claim(identity, did);

    // Where we only match there is no sister: the courier stands without one, and is paid by whoever they carry for.
    const entity = jurisdiction ? this.entities.forJurisdiction(jurisdiction) : undefined;

    const now = new Date().toISOString();
    const driver: FleetDriver = {
      driverId: `drv_${randomBytes(8).toString('hex')}`,
      did,
      phoneHash: hashPhone(input.mobile),
      managerDid: input.managerDid,
      jurisdiction,
      entityId: entity?.entityId,
      vaultRef,
      displayName: input.displayName,
      registry,
      licence: { number: input.licenceNumber ?? 'n/a', classes: input.licenceClasses, expiresAt: input.licenceExpiresAt },
      // 2026-12-16 — a fleet's tick that its driver's record is clear is kept only where the country's law asks a driver's record (E5,
      // the country's tick list): anywhere else it is not asked, so it is not kept (data minimisation).
      criminalRecordClear: criminalRecordAsked(recordCountry, 'driver') ? (input.criminalRecordClear ?? false) : false,
      // 2026-12-18 (L95 (5), (6)) — and, where it is kept, that it was the office's tick and when: what a re-check is counted from, and
      // what a country where a fleet's tick does not clear its driver discounts.
      ...(criminalRecordAsked(recordCountry, 'driver') && input.criminalRecordClear && input.managerDid ? { recordCheckedBy: { by: input.managerDid, at: now, byRole: 'office' as const } } : {}),
      homeZone: input.homeZone,
      status: 'DRAFT',
      createdAt: now,
      lastSeenAt: now,
    };
    this.drivers.set(did, driver);
    if (input.managerDid) this.startSpell(did, input.managerDid, now);

    // Light registry (a bicycle): no KYC gate — activate immediately and issue a badge. A motorcycle is checked like a
    // van since 2026-10-30 (the owner: "Motorcycle and up"): it needs a licence by law almost everywhere.
    if (registry === 'light') this.activate(driver, 'light registry');
    return driver;
  }

  /** Heavy registry: upload ID + licence copy → KYC_PENDING. */
  submitKyc(did: string, documents: { idCopyRef: string; licenceCopyRef: string; photoRef?: string }): FleetDriver {
    const driver = this.require(did);
    if (driver.registry !== 'heavy') throw refused('INVALID_STATE', said('refuse.driver.bicycleNoPapers'));
    if (driver.status !== 'DRAFT') throw refused('INVALID_STATE', said('refuse.driver.notDraft', { status: codeSaid('driver', driver.status) }));
    if (!documents.idCopyRef || !documents.licenceCopyRef) throw refused('KYC_INCOMPLETE', said('refuse.driver.kycRequires'));
    // The portrait rides along when there is one, and is absent without complaint when there is not —
    // see DriverPortrait for why the face is not a gate and the documents are.
    if (documents.photoRef) {
      driver.portrait = { photoRef: documents.photoRef, addedAt: new Date().toISOString() };
      this.noteBadgePhoto(did, { act: 'withPapers' });
    }
    driver.kyc ={ idCopyRef: documents.idCopyRef, licenceCopyRef: documents.licenceCopyRef, submittedAt: new Date().toISOString() } as DriverKyc;
    // 2026-12-15 — the licence sent is this driver's own driving licence: filed as one, whoever uploaded it (them or their office).
    this.media?.fileAsDrivingLicence(documents.licenceCopyRef, did);
    driver.status = 'KYC_PENDING';
    return driver;
  }

  /**
   * Operator vetting (heavy): approve → ACTIVE (+ badge); reject → DRAFT. Re-checks licence + record.
   *
   * A REFUSAL CARRIES A REASON, exactly as a shop's does and for the same reason: the driver is shown it,
   * and a refusal they cannot act on leaves them where saying nothing did. Their papers are cleared so a
   * replacement pair can be sent — `submitKyc` only accepts a full set, and only from DRAFT.
   */
  decideKyc(did: string, approve: boolean, by?: string, reason?: string, criminalRecordClear?: boolean): FleetDriver {
    const driver = this.require(did);
    if (driver.status !== 'KYC_PENDING') throw refused('INVALID_STATE', said('refuse.driver.notKycPending', { status: codeSaid('driver', driver.status) }));
    if (!approve) {
      const why = reason?.trim();
      if (!why) throw refused('REASON_REQUIRED', said('refuse.driver.rejectionNeedsWhy'));
      driver.kycRejection = { reason: why, at: new Date().toISOString(), ...(by ? { by } : {}) };
      // The photographs go with the decision: nothing was recorded from them, and they send new ones.
      this.dropCheckedPapers(driver.kyc?.idCopyRef, driver.kyc?.licenceCopyRef);
      driver.kyc = undefined;
      driver.status = 'DRAFT';
      void this.events
        .publish(GlosEvent.Pudo.DriverKycRejected, { did, driverId: driver.driverId, displayName: driver.displayName, reason: why }, { source: 'pudo' })
        .catch(() => undefined);
      return driver;
    }
    driver.kycRejection = undefined;
    if (!driver.kyc) throw refused('KYC_INCOMPLETE', said('refuse.driver.approveKycMissing'));
    // 2026-12-15 — only where the driver's country's law asks it of a driver (E5; one function, country-checklist.ts).
    const recordAsked = this.recordAsked(driver);
    // 2026-12-18 (L95 (6)) — a fleet office's tick at registration clears them only where the country counts it: else staff tick it here.
    if (recordAsked && !this.recordClearNow(driver) && !criminalRecordClear) throw refused('APPROVAL_BLOCKED', said('refuse.driver.approveCriminalRecord'));
    if (this.isExpired(driver.licence.expiresAt)) throw refused('APPROVAL_BLOCKED', said('refuse.driver.approveLicenceExpired'));
    // The record check, recorded by the staff member doing the vetting, and kept only now, as the driver is let in
    // (2026-12-14: it was kept before anything was checked, so a refusal, or a decision refused, still marked it clear).
    // One-way on purpose: this clears a driver, it never un-clears one; taking somebody off the road is a stop, with its own trail.
    // 2026-12-15 (E5) — and only where the law of the driver's country asks it: elsewhere nothing of a record is kept.
    if (criminalRecordClear && recordAsked) {
      driver.criminalRecordClear = true;
      // 2026-12-18 — staff's tick, and when: what a re-check is counted from (L95 (5)).
      driver.recordCheckedBy = { ...(by ? { by } : {}), at: new Date().toISOString(), byRole: 'staff' };
    }
    this.core.upsert({ did, vaultRef: driver.vaultRef, tier: 2, status: 'active', capabilities: ['pudo-driver'], metadata: { by } });
    this.activate(driver, by ?? 'vetting');
    // Approved: what was checked stays (the licence's number, classes and expiry are on `driver.licence`) and the two
    // photographs are deleted now (the owner, 2026-10-30).
    const at = new Date().toISOString();
    this.dropCheckedPapers(driver.kyc.idCopyRef, driver.kyc.licenceCopyRef);
    driver.kyc = { submittedAt: driver.kyc.submittedAt, checkedAt: at, ...(by ? { checkedBy: by } : {}), photosDeletedAt: at };
    this.drivers.set(did, driver);
    return driver;
  }

  /**
   * THE TWO PHOTOGRAPHS A DRIVER TOOK WHILE SIGNING UP — their ID card and their driving licence (the owner, 2026-10-30: "I
   * didn't see the picture upload of a drivers licence during sign up, now we can't confirm"). Asked BEFORE the driver
   * is made, so a refusal writes nothing: both sent, two different pictures, and each one uploaded under this person's
   * own sign-in and attached nowhere else.
   */
  assertSignupPapers(ownerDid: string, papers: { idCopyRef?: string; licenceCopyRef?: string }): { idCopyRef: string; licenceCopyRef: string } {
    const idCopyRef = papers.idCopyRef?.trim() ?? '';
    const licenceCopyRef = papers.licenceCopyRef?.trim() ?? '';
    if (!idCopyRef || !licenceCopyRef) throw refused('KYC_INCOMPLETE', said('refuse.driver.sendPhotos'));
    if (idCopyRef === licenceCopyRef) throw refused('KYC_INCOMPLETE', said('refuse.driver.twoPhotos'));
    if (!this.media || ![idCopyRef, licenceCopyRef].every((ref) => this.media!.mayAdopt(ref, ownerDid))) {
      throw refused('PHOTO_REQUIRED', said('refuse.driver.pictureNotAttached'));
    }
    return { idCopyRef, licenceCopyRef };
  }

  /** …and once the driver is made: the two photographs become theirs, and wait for staff to look at them. */
  sendSignupPapers(did: string, ownerDid: string, papers: { idCopyRef: string; licenceCopyRef: string }): FleetDriver {
    const link = { type: 'driver' as const, id: did };
    this.media?.adopt(papers.idCopyRef, ownerDid, link, 'kyc_id');
    // 2026-12-15 — a driving licence, filed as one: counted with the ID photos (MediaService.isIdDocument).
    this.media?.adopt(papers.licenceCopyRef, ownerDid, link, 'driving_licence');
    const driver = this.submitKyc(did, papers);
    this.drivers.set(did, driver);
    return driver;
  }

  /**
   * DELETE A DRIVER'S ID OR LICENCE PHOTOGRAPHS NOW: called the moment staff (or their fleet's office, for a renewed
   * licence) have decided on them, either way (the owner, 2026-10-30). See MediaService.dropCheckedPaper.
   */
  dropCheckedPapers(...refs: Array<string | undefined>): void {
    for (const ref of refs) this.media?.dropCheckedPaper(ref);
  }

  /**
   * FP4 — record a renewed licence. The date must lie ahead: a "renewal" already in the past is a typo, and
   * recording it would take the driver off the road the moment it was saved. A changed number keeps the
   * one-licence-one-driver rule: the old print is released, the new one claimed.
   */
  /**
   * 2026-11-10 — A DRIVER'S PASSPORT, for a load across the Moyale border (border-manifest): recorded as a licence is, by
   * their fleet office or the network, read off the passport in somebody's hand. A passport that has run out is refused.
   */
  recordPassport(did: string, input: { name: string; number: string; country: string; expiresAt: string }, now: number = Date.now(), by?: string, side?: 'office' | 'staff'): FleetDriver {
    const driver = this.require(did);
    if (paperLapsesAt(input.expiresAt) <= now) throw refused('INVALID_INPUT', said('refuse.driver.passportRunOut'), { field: 'expiresAt' });
    refuseBsnOnPassport(input.country, input.number, { field: 'number', now });
    // 2026-12-07 — whose side recorded it goes with the name: the driver and their office read the name only when it is the office's.
    driver.passport = { name: input.name.trim(), number: input.number.trim().toUpperCase(), country: input.country.toUpperCase(), expiresAt: input.expiresAt, recordedAt: new Date(now).toISOString(), ...(by ? { by, ...(side ? { byRole: side } : {}) } : {}) };
    this.drivers.set(did, driver);
    return driver;
  }

  /**
   * 2027-01-01 — THE LAST DAY OF A LICENCE AS ONE OF US READ IT FROM THE PHOTO, before they are let in (join-desk.service.ts): it stands in
   * place of what the driver typed at sign-up. The photo is deleted with the decision; the day, and who read it, stay.
   */
  licenceDateRead(did: string, expiresAt: string, by: string, now: number = Date.now()): FleetDriver {
    const driver = this.require(did);
    if (paperLapsesAt(expiresAt) <= now) throw refused('LICENCE_EXPIRED', said('refuse.driver.expiryGivenPassed'));
    driver.licence.expiresAt = expiresAt;
    driver.licence.recordedAt = new Date(now).toISOString();
    driver.licence.recordedBy = by;
    driver.licence.recordedByRole = 'staff';
    this.drivers.set(did, driver);
    return driver;
  }

  renewLicence(did: string, input: { number?: string; expiresAt: string }, now: number = Date.now(), by?: string, side?: 'office' | 'staff'): FleetDriver {
    const driver = this.require(did);
    if (paperLapsesAt(input.expiresAt) <= now) throw refused('LICENCE_EXPIRED', said('refuse.driver.expiryGivenPassed'));
    const number = input.number?.trim();
    if (number && number !== driver.licence.number) {
      if (this.prints.taken([['licence', number]], did)) throw driverHeld('licence');
      if (driver.licence.number && driver.licence.number !== 'n/a') this.prints.release('licence', driver.licence.number, did);
      this.prints.claim([['licence', number]], did);
      driver.licence.number = number;
    }
    /*
     * WHAT THE DATE WAS READ FROM. A renewal the courier sent is the photograph this date came off, so it
     * becomes the licence's own copy. A date recorded with nothing sent was read off a card in somebody's
     * hand, and says so by having no copy — never by leaving the OLD card's photograph beside a NEW date.
     * Either way the previous card starts its clock (MediaService.retireAccountDoc).
     */
    const pending = driver.licenceRenewal;
    // Read, and recorded: neither the card sent nor the one before it is kept (the owner, 2026-10-30); the number and
    // the date are, with who recorded them.
    this.dropCheckedPapers(pending?.copyRef, driver.licence.copyRef);
    driver.licence.copyRef = undefined;
    driver.licence.expiresAt = input.expiresAt;
    driver.licence.recordedAt = new Date(now).toISOString();
    driver.licence.recordedBy = by;
    // 2026-12-07 — written with the name every time, so an earlier office mark never stands beside a new staff name.
    driver.licence.recordedByRole = by ? side : undefined;
    driver.licenceRenewal = undefined;
    driver.licenceRenewalRefusal = undefined;
    this.drivers.set(did, driver);
    // The courier who sent a card is waiting on an answer; one whose fleet office typed the date is not.
    if (pending) {
      void this.events
        .publish(GlosEvent.Pudo.DriverLicenceChecked, { did, accepted: true, expiresAt: input.expiresAt }, { source: 'pudo' })
        .catch(() => undefined);
    }
    return driver;
  }

  /**
   * A DRIVER SENDS THEIR RENEWED LICENCE: the photograph, and the date they read off it.
   *
   * WHO READS IT is whoever records their licence, and there is only ever one: the office of the fleet
   * they drive for, or — for a courier without a fleet — network staff. A fleet driver used to be turned
   * away here ("show them the renewed card"), so their office typed a date off a card it may never have
   * seen. The card goes to that same office now. It is still one route to the date, not two: the driver
   * supplies the photograph, and the office that always recorded the date is the one that reads it.
   *
   * The date sent here switches nothing on; it waits beside the photograph until somebody reads the same
   * card and types it (renewLicence).
   */
  sendLicenceRenewal(did: string, input: { copyRef: string; expiresAt: string; number?: string }, now: number = Date.now()): FleetDriver {
    const driver = this.require(did);
    if (driver.status === 'SUSPENDED') throw refused('INVALID_STATE', said('refuse.driver.suspendedNoPapers'));
    if (!input.expiresAt || paperLapsesAt(input.expiresAt) <= now) throw refused('LICENCE_EXPIRED', said('refuse.driver.datePassedRenewed'));
    if (!this.media) throw refused('INVALID_STATE', said('refuse.driver.photosNotKeptLicence'));
    // Only the courier's OWN fresh photograph: adopt() refuses another actor's media and anything already
    // attached elsewhere, so this cannot relabel somebody else's picture as a licence.
    if (!this.media.adopt(input.copyRef, did, { type: 'driver', id: did }, 'driving_licence')) {
      throw refused('PHOTO_REQUIRED', said('refuse.driver.photoNotAttached'));
    }
    // A second send replaces the first. The earlier photograph was never accepted, so nothing rests on it.
    const earlier = driver.licenceRenewal?.copyRef;
    if (earlier && earlier !== input.copyRef) this.media.purgeByOwner(earlier, did);
    const number = input.number?.trim();
    driver.licenceRenewal = { copyRef: input.copyRef, expiresAt: input.expiresAt, ...(number ? { number } : {}), sentAt: new Date(now).toISOString() };
    driver.licenceRenewalRefusal = undefined;
    this.drivers.set(did, driver);
    // Staff read a queue that counts what is waiting. A fleet's office has no such queue, so it is told.
    void this.events
      .publish(GlosEvent.Pudo.DriverLicenceSent, { did, displayName: driver.displayName, expiresAt: input.expiresAt, ...(driver.managerDid ? { managerDid: driver.managerDid } : {}) }, { source: 'pudo' })
      .catch(() => undefined);
    return driver;
  }

  /**
   * WHICH PHOTOGRAPHS OF A DRIVER'S LICENCE THEIR FLEET'S OFFICE MAY OPEN: the card waiting to be read,
   * and the card the date on record was read from. Nothing else of the driver's — the caller names an id
   * and is answered only when it is one of those two, so this never becomes a way to walk a driver's
   * other photographs. An id that is neither answers NOT FOUND rather than "not yours".
   */
  licenceCardOf(did: string, mediaId: string): string {
    const driver = this.require(did);
    const readable = [driver.licenceRenewal?.copyRef, driver.licence.copyRef].filter(Boolean);
    if (!mediaId || !readable.includes(mediaId)) throw refused('NOT_FOUND', said('refuse.driver.noSuchPhoto'));
    return mediaId;
  }

  /**
   * How to reach a courier the network contracts directly: legal name and phone, revealed from the vault
   * with a receipt naming who asked and why.
   *
   * The minimum for the purpose — no national ID, no date of birth: this answers "how do we tell them",
   * not "who are they". A fleet driver is refused, and it is the contract line again: the network
   * contracts their fleet, so their fleet's office is who we call.
   *
   * `held: false` is an answer, not an error. A courier registered while the vault still lived in memory
   * points at a record that is gone, and the screen must be able to say "we hold no way to reach them"
   * rather than fail to open.
   */
  contactFor(did: string, requesterDid: string): { held: boolean; fullName?: string; phone?: string } {
    const driver = this.require(did);
    if (driver.managerDid) throw refused('FORBIDDEN', said('refuse.driver.inFleetReach'));
    if (!driver.vaultRef || !this.vault.exists(driver.vaultRef)) return { held: false };
    const pii = this.vault.reveal(driver.vaultRef, { purpose: 'papers-renewal', requesterDid });
    return { held: true, ...(pii.fullName ? { fullName: pii.fullName } : {}), ...(pii.phone ? { phone: pii.phone } : {}) };
  }

  /**
   * The card they sent is not accepted — unreadable, not a driving licence, a date that is not on it.
   *
   * A REFUSAL CARRIES A REASON, as every refusal here does: the driver is shown it, and one they cannot
   * act on leaves them where silence did. The photograph is deleted now rather than kept on a clock:
   * nothing was recorded from it, so it is a picture of somebody's licence that proves nothing.
   */
  refuseLicenceRenewal(did: string, reason: string, by?: string, now: number = Date.now(), side?: 'office' | 'staff'): FleetDriver {
    const driver = this.require(did);
    const pending = driver.licenceRenewal;
    if (!pending) throw refused('INVALID_STATE', said('refuse.driver.nothingToRefuse'));
    const why = reason?.trim();
    if (!why) throw refused('REASON_REQUIRED', said('refuse.driver.refusalNeedsWhy'));
    this.dropCheckedPapers(pending.copyRef);
    driver.licenceRenewal = undefined;
    driver.licenceRenewalRefusal = { reason: why, at: new Date(now).toISOString(), ...(by ? { by, ...(side ? { byRole: side } : {}) } : {}) };
    this.drivers.set(did, driver);
    void this.events
      .publish(GlosEvent.Pudo.DriverLicenceChecked, { did, accepted: false, reason: why }, { source: 'pudo' })
      .catch(() => undefined);
    return driver;
  }

  /**
   * 2026-12-06 — STOP THIS DRIVER (the owner: "fix all as recommended", the first). It was `suspend`: no reason, nobody named,
   * nobody told, no way back, and the account marked as a closed one is, which also refused the new badge photo and papers
   * that clear a case up. Now staff write why, from their own sign-in. No counter hands the driver anything and no shift starts
   * (`canOperate`) until staff let them drive again. The driver and their office are told why. Who did it is a step in the
   * badge photo history, staff's alone. The shift under way is ended by the controller, as a lapsed paper ends one.
   * 2027-01-01 — `more`: what the stop desk knows of them as it is made (stop-desk.service.ts): whether they bring what is aboard first,
   * how many things that is, and how many loads not fetched yet wait for their office to give to another driver. All of it is told.
   */
  stopDriver(did: string, reason: string | undefined, by?: string, now: number = Date.now(), more: { bringsFirst?: boolean; aboard?: number; officeLoads?: number } = {}): FleetDriver {
    const driver = this.require(did);
    if (driver.status === 'SUSPENDED') throw refused('INVALID_STATE', said('refuse.driver.stopAccountClosed'));
    if (driver.stoppedByStaff) throw refused('INVALID_STATE', said('refuse.driver.alreadyStopped'));
    const why = reason?.trim();
    if (!why) throw refused('REASON_REQUIRED', said('refuse.driver.stopNeedsWhy'));
    driver.stoppedByStaff = { reason: why, at: new Date(now).toISOString(), ...(more.bringsFirst ? { bringsFirst: true } : {}) };
    this.drivers.set(did, driver);
    this.noteBadgePhoto(did, { act: 'stopped', who: 'staff', ...(by ? { by } : {}), reason: why }, now);
    const told: DriverStopTold = { did, name: driver.displayName, reason: why, ...(driver.managerDid ? { managerDid: driver.managerDid } : {}), ...(more.bringsFirst ? { bringsFirst: true } : {}), aboard: more.aboard ?? 0, officeLoads: more.officeLoads ?? 0 };
    void this.events
      .publish(GlosEvent.Pudo.DriverStopped, told, { source: 'pudo' })
      .catch(() => undefined);
    return driver;
  }

  /** 2027-01-01 — whether this stopped driver brings what is aboard first, set or taken away by the stop desk. Nothing where no stop stands. */
  setBringsFirst(did: string, on: boolean): void {
    const driver = this.drivers.get(did);
    if (!driver?.stoppedByStaff) return;
    const { bringsFirst: _was, ...stop } = driver.stoppedByStaff;
    driver.stoppedByStaff = on ? { ...stop, bringsFirst: true } : stop;
    this.drivers.set(did, driver);
  }

  /**
   * 2026-12-06 — LET THEM DRIVE AGAIN (staff, with why): the stop is lifted, a step in the history, the driver and office told.
   * 2026-12-07 — `stoppedAt`: when the stop staff read was made. A stop made again since, for a reason they have not seen, is
   * refused, not lifted with words written about the old one (the second review of W5).
   */
  letDriveAgain(did: string, reason: string | undefined, by?: string, now: number = Date.now(), stoppedAt?: string): FleetDriver {
    const driver = this.require(did);
    if (!driver.stoppedByStaff) throw refused('INVALID_STATE', said('refuse.driver.notStopped'));
    if (stoppedAt !== undefined && stoppedAt !== driver.stoppedByStaff.at) throw refused('INVALID_STATE', said('refuse.driver.stoppedAgainSince'));
    const why = reason?.trim();
    if (!why) throw refused('REASON_REQUIRED', said('refuse.driver.driveAgainNeedsWhy'));
    delete driver.stoppedByStaff;
    this.drivers.set(did, driver);
    this.noteBadgePhoto(did, { act: 'driveAgain', who: 'staff', ...(by ? { by } : {}), reason: why }, now);
    void this.events
      .publish(GlosEvent.Pudo.DriverDrivesAgain, { did, name: driver.displayName, reason: why, ...(driver.managerDid ? { managerDid: driver.managerDid } : {}) }, { source: 'pudo' })
      .catch(() => undefined);
    return driver;
  }

  /** The stop as staff read it: when, why, and who did it, from the badge photo history, where the name is staff's alone. */
  stopOf(did: string): { reason: string; at: string; by?: string } | undefined {
    const stop = this.drivers.get(did)?.stoppedByStaff;
    if (!stop) return undefined;
    const step = [...(this.badgeHistory.get(did) ?? [])].reverse().find((s) => s.act === 'stopped');
    return { ...stop, ...(step?.by ? { by: step.by } : {}) };
  }

  /**
   * 2026-12-07 — THE FLEET THIS DRIVER DRIVES FOR, WHEN SEEBUYGET STAFF STOPPED IT (the owner: "Still many weaknesses, fix them as
   * well", W5): its name, never why — the reason is its office's and staff's. Not `canOperate`: a stopped fleet's drivers keep
   * their shifts, deliver what they carry and hand it over. FleetService.takesNew asks this, so every door onto new work and every
   * offer does. A courier riding for themselves is never in a stopped fleet. Never throws.
   */
  fleetStopOf(did: string): { company: string } | undefined {
    const managerDid = this.drivers.get(did)?.managerDid;
    if (!managerDid || !this.managers?.isStopped?.(managerDid)) return undefined;
    try {
      return { company: this.managers.get(managerDid).companyName };
    } catch {
      return undefined;
    }
  }

  /**
   * 2026-12-09 — WHY THE FLEET THIS DRIVER DRIVES FOR TAKES NOTHING NEW, AND ITS NAME (the owner: "settle them the same way", F3):
   * its account closed, not approved, stopped by SeeBuyGet staff, paused, or a paper it must hold lapsed. Their shift goes on and
   * what they took on already is delivered (not `canOperate`); nothing new until the fleet works again or they join another fleet.
   * FleetService.takesNew asks it at every door onto new work. Never the fleet's reasons in words: the office's own business.
   * A courier riding for themselves is in no fleet. Never throws.
   */
  fleetBlockOf(did: string, now: number = Date.now()): { company: string; why: FleetWorkBlock } | undefined {
    const managerDid = this.drivers.get(did)?.managerDid;
    if (!managerDid) return undefined;
    const why = this.managers?.workBlockOf?.(managerDid, now);
    if (!why) return undefined;
    try {
      return { company: this.managers.get(managerDid).companyName, why };
    } catch {
      return undefined;
    }
  }

  /** 2026-12-06 — every driver staff stopped, the longest stopped first: where staff find them to let them drive again. */
  stoppedDrivers(): FleetDriver[] {
    return [...this.drivers.values()].filter((d) => d.stoppedByStaff).sort((a, b) => a.stoppedByStaff!.at.localeCompare(b.stoppedByStaff!.at));
  }

  /**
   * A driver may operate only if ACTIVE, no recorded licence expiry has passed (FP4 — any registry: a date given
   * is a date kept), and they are not between fleets: a driver a fleet took off has nobody to drive for until
   * another fleet offers them a place. Every way behind a wheel asks this — the coupling, a run, a load.
   */
  canOperate(did: string, now: number = Date.now()): boolean {
    // 2026-12-06 — staff stopped them: nothing until staff let them drive again.
    return !this.drivers.get(did)?.stoppedByStaff && this.clearedToDrive(did, now);
  }

  /**
   * 2027-01-01 — MAY THIS STOPPED DRIVER BRING WHAT IS ABOARD: staff stopped them and let them bring it first, and nothing but that stop keeps
   * them from driving: papers that ran out keep them off the road whatever staff chose. FleetService.couple asks it, and only while
   * something is aboard.
   */
  bringsFirst(did: string, now: number = Date.now()): boolean {
    return Boolean(this.drivers.get(did)?.stoppedByStaff?.bringsFirst) && this.clearedToDrive(did, now);
  }

  /** Everything a driver needs to be behind a wheel, a stop by staff aside. */
  private clearedToDrive(did: string, now: number): boolean {
    const driver = this.drivers.get(did);
    if (!driver || driver.status !== 'ACTIVE') return false;
    // The ID they registered with went to somebody else: nothing new until an ID of their own is on record.
    if (driver.idHold) return false;
    if (betweenFleets(driver)) return false;
    if (this.notOpenYet(driver)) return false;
    // 2026-12-18 (L95 (7)) — their record check outstanding where the country turned off driving meanwhile.
    if (this.recordHeld(driver, now)) return false;
    return lapsedOf(driverPapers(driver, now)).length === 0;
  }

  /**
   * COMING (the user, 2026-10-25: "can preregister before a country goes live"): a driver who signed up — or whose
   * fleet did — where the network takes sign-ups and is not open yet. Checked and ready; no shift starts until the day
   * it opens. Only COMING: a country lowered later stops new parcels, never a driver finishing what is aboard.
   */
  notOpenYet(driver: FleetDriver): string | undefined {
    let country: string;
    try {
      country = (driver.managerDid ? (this.managers.get(driver.managerDid).jurisdiction ?? NETWORK_JURISDICTION) : (driver.jurisdiction ?? NETWORK_JURISDICTION)).toUpperCase();
    } catch {
      return undefined;
    }
    // 2026-11-13 — and, in test mode, a driver not on the country's test list: it opens to them with everyone.
    return this.presence.resolve(country).level === 'coming' || this.presence.closedTo(country, driver.phoneHash) ? country : undefined;
  }

  /** FP4 — why this driver cannot start a shift, in words. Empty when they can (status aside). */
  offRoadReasons(did: string, now: number = Date.now()): string[] {
    const driver = this.drivers.get(did);
    if (!driver) return [];
    const opens = this.notOpenYet(driver);
    const papers = [
      ...(driver.stoppedByStaff ? [`SeeBuyGet staff stopped you from driving on ${dayOf(driver.stoppedByStaff.at)}: ${driver.stoppedByStaff.reason}`] : []),
      ...(opens ? [`SeeBuyGet opens in ${catalogueEntry(opens)?.name ?? opens} soon: shifts start the day it opens`] : []),
      ...(driver.idHold ? [idHoldLine(driver.idHold.reference)] : []),
      ...(this.recordHeld(driver, now) ? [sayEnglish(this.recordHeldSaid(driver, false))] : []),
      ...lapsedOf(driverPapers(driver, now)).map(offRoadLine),
    ];
    if (!betweenFleets(driver)) return papers;
    const off = driver.removedFrom!;
    // Said as what happened: a driver who left is not told a fleet took them off.
    // 2026-12-09 — …and one released because the fleet's account closed is not told the fleet took them off.
    const how = off.reason === 'own' ? `you left ${off.companyName} on ${dayOf(off.at)}` : off.reason === 'closed' ? `${off.companyName} closed its account on ${dayOf(off.at)}` : `${off.companyName} took you off on ${dayOf(off.at)}`;
    return [`you are not in a fleet — ${how}, and a fleet has to offer you a place first`, ...papers];
  }

  /**
   * The same reasons, each as a phrase said in the reader's language: the English of each is the line offRoadReasons writes.
   * 2026-12-07 — `theirs`: said ABOUT the driver, after their name, to their office or staff ("stopped them", "their
   * registration"), never in the driver's own second person. A paper's line and the country's opening read the same to both.
   */
  offRoadReasonsSaid(did: string, now: number = Date.now(), voice: 'own' | 'theirs' = 'own'): Said[] {
    const driver = this.drivers.get(did);
    if (!driver) return [];
    const opens = this.notOpenYet(driver);
    const of = voice === 'theirs';
    const papers: Said[] = [
      ...(driver.stoppedByStaff ? [said(of ? 'refuse.driver.offRoadOf.stopped' : 'refuse.driver.offRoad.stopped', { day: dayOfShown(driver.stoppedByStaff.at), reason: driver.stoppedByStaff.reason })] : []),
      ...(opens ? [said('refuse.driver.offRoad.opens', { country: countryName(catalogueEntry(opens)?.name ?? opens, opens) })] : []),
      ...(driver.idHold ? [said(of ? 'refuse.driver.offRoadOf.idHold' : 'refuse.driver.offRoad.idHold', { reference: driver.idHold.reference })] : []),
      ...(this.recordHeld(driver, now) ? [this.recordHeldSaid(driver, of)] : []),
      ...lapsedOf(driverPapers(driver, now)).map(offRoadLineSaid),
    ];
    if (!betweenFleets(driver)) return papers;
    const off = driver.removedFrom!;
    const words = { company: off.companyName, day: dayOfShown(off.at) };
    const between = off.reason === 'own' ? said(of ? 'refuse.driver.offRoadOf.betweenOwn' : 'refuse.driver.offRoad.betweenOwn', words) : off.reason === 'closed' ? said(of ? 'refuse.driver.offRoadOf.betweenClosed' : 'refuse.driver.offRoad.betweenClosed', words) : said(of ? 'refuse.driver.offRoadOf.betweenTook' : 'refuse.driver.offRoad.betweenTook', words);
    return [between, ...papers];
  }

  /** Whether the driver's licence clears them for a given vehicle class. */
  clearedFor(did: string, vehicleClass: VehicleClass): boolean {
    return this.require(did).licence.classes.includes(vehicleClass);
  }

  /**
   * MOVE TO ANOTHER FLEET — the driver record's half. FleetMoveService has already checked they are free to go.
   *
   * What goes with the driver is everything keyed to THEM: papers, trips, ratings, badge, sign-in. What stays
   * with the old fleet is everything recorded as the fleet's — every haul carries the carrier it was taken for.
   * A courier joining a fleet drops their residence and their sister: a fleet driver carries neither, because
   * the network contracts with the fleet and has no business knowing where a supplier's staff live.
   */
  setFleet(did: string, managerDid: string, now: number = Date.now()): FleetDriver {
    const driver = this.require(did);
    this.startSpell(did, managerDid, new Date(now).toISOString());
    driver.managerDid = managerDid;
    delete driver.jurisdiction;
    delete driver.entityId;
    delete driver.removedFrom; // a fleet took them on: whoever took them off before is history, not a state
    delete driver.courierAsk; // …and an ask to ride for themselves lapses: they chose a fleet instead
    delete driver.courierAskRefusal;
    this.drivers.set(did, driver);
    return driver;
  }

  /**
   * TAKEN OFF A FLEET — the driver record's half. FleetMoveService has already checked nothing is left in the
   * driver's hands. They keep everything that is theirs (papers, trips, ratings, badge, sign-in); what they lose
   * is somebody to drive for, so they are between fleets — not an independent courier, which the network never
   * contracted them as — until another fleet offers them a place.
   */
  leaveFleet(did: string, removal: FleetRemoval): FleetDriver {
    const driver = this.require(did);
    if (driver.managerDid !== removal.fleetDid) throw refused('FORBIDDEN', said('refuse.driver.notInYourFleet'));
    delete driver.managerDid;
    delete driver.jurisdiction;
    delete driver.entityId;
    driver.removedFrom = removal;
    this.drivers.set(did, driver);
    this.endSpell(did, removal.at);
    return driver;
  }

  /** The fleet this driver was in at a moment, as it was written down then; none before anything was. */
  fleetAt(did: string, at: number): string | undefined {
    return this.fleetSpells.get(did)?.find((s) => Date.parse(s.from) <= at && (!s.to || at < Date.parse(s.to)))?.fleetDid;
  }

  /** A driver who was in their fleet before this was kept: in it from now on, as far as anything counted goes. */
  noteFleets(now: number = Date.now()): void {
    for (const d of this.drivers.values()) if (d.managerDid && !this.fleetSpells.has(d.did)) this.startSpell(d.did, d.managerDid, new Date(now).toISOString());
  }

  private startSpell(did: string, fleetDid: string, from: string): void {
    this.endSpell(did, from);
    this.fleetSpells.set(did, [...(this.fleetSpells.get(did) ?? []), { fleetDid, from }]);
  }

  private endSpell(did: string, to: string): void {
    const spells = this.fleetSpells.get(did);
    if (spells?.some((s) => !s.to)) this.fleetSpells.set(did, spells.map((s) => (s.to ? s : { ...s, to })));
  }


  /**
   * WHERE A COURIER CAN REGISTER TODAY, and the company of ours that would contract them there — for somebody
   * about to become one. A country we only match in has no company behind it: a courier stands there without
   * one, and is paid by whoever they carry for.
   */
  courierCountries(): Array<{ jurisdiction: string; companyName?: string }> {
    return this.presence
      .list()
      .filter((p) => this.presence.can(p.jurisdiction, 'takeIn'))
      .map((p) => {
        const company = this.entities.forJurisdiction(p.jurisdiction);
        return { jurisdiction: p.jurisdiction, ...(company ? { companyName: company.name } : {}) };
      });
  }

  /**
   * RIDES FOR THEMSELVES — the driver record's half. FleetMoveService has already checked they may.
   *
   * The reverse of leaveFleet: somebody who is in no fleet becomes somebody the network contracts directly. That
   * takes the two things a fleet's driver never carried — where they legally reside, and so which company of
   * ours contracts them. The marker of the fleet they left goes: it described a state, and they are out of it.
   * Everything keyed to THEM stays as it is: papers, trips, rating, badge, sign-in.
   */
  rideAlone(did: string, jurisdiction: string): FleetDriver {
    const driver = this.require(did);
    const code = jurisdiction.toUpperCase();
    if (!this.presence.can(code, 'takeIn')) throw refused('FORBIDDEN', said('refuse.driver.networkNotIn', { country: code }));
    const company = this.entities.forJurisdiction(code);
    driver.jurisdiction = code;
    if (company) driver.entityId = company.entityId;
    else delete driver.entityId;
    delete driver.removedFrom;
    this.drivers.set(did, driver);
    return driver;
  }

  /* --- the registered number moves with the person (AccountRecoveryService) --- */

  /** Refuse, before anything moves, a number another registration in this register already holds. */
  assertPhoneFree(did: string, newPhone: string): void {
    if (this.prints.taken([['phone', newPhone]], did)) throw driverHeld('phone');
  }

  /**
   * Hold the new number for this registration and put it in the vault. The OLD number stays held too — its key is
   * returned — so for the 24 hours a change can be undone nobody else can register with it.
   */
  moveMobile(did: string, newPhone: string): string {
    const driver = this.require(did);
    this.assertPhoneFree(did, newPhone);
    this.prints.claim([['phone', newPhone]], did);
    if (!driver.vaultRef || !this.vault.exists(driver.vaultRef)) return '';
    const pii = this.vault.reveal(driver.vaultRef, { purpose: 'number-change', requesterDid: did });
    this.vault.update(driver.vaultRef, { ...pii, phone: newPhone, previousPhone: pii.phone });
    return this.prints.keyOf('phone', pii.phone);
  }

  /**
   * THE DRIVER CLOSED THEIR ACCOUNT (2026-10-22): name, national ID and phone leave the vault, the numbers (and the
   * licence's) leave the register, every photograph of them or their papers goes, and the registration is suspended.
   * The record stays for the loads it carried, named "Closed account" — a note already signed keeps what it said then.
   */
  forgetOwner(did: string): void {
    const driver = this.drivers.get(did);
    if (!driver) return;
    this.fleetSpells.delete(did);
    if (driver.vaultRef && this.vault.exists(driver.vaultRef)) {
      const pii = this.vault.reveal(driver.vaultRef, { purpose: 'account-closed', requesterDid: did });
      this.prints.release('nationalId', typeof pii.governmentId === 'string' ? pii.governmentId : undefined, did);
      this.prints.release('phone', typeof pii.phone === 'string' ? pii.phone : undefined, did);
      this.vault.forget(driver.vaultRef, { purpose: 'account-closed', requesterDid: did });
    }
    if (driver.licence?.number && driver.licence.number !== 'n/a') this.prints.release('licence', driver.licence.number, did);
    // Every photograph of them, whoever uploaded it (they, or their fleet's office): their badge face, their papers, and a
    // badge photo still waiting to be checked (2026-12-05).
    const face = driver.portrait?.photoRef;
    this.media?.purgeByOwner(face, (face && this.media.get(face)?.ownerDid) || did);
    for (const ref of [driver.kyc?.idCopyRef, driver.kyc?.licenceCopyRef]) this.media?.purgeByOwner(ref, did);
    this.dropCheckedPapers(driver.kyc?.idCopyRef, driver.kyc?.licenceCopyRef);
    this.dropBadgePhotoSent(driver.portraitSent);
    // 2026-12-05 — and nothing of theirs waits on staff any more: a badge photo sent stayed in staff's queue, its photos gone.
    delete driver.portraitSent;
    // A photo they said is not them, kept for staff to look at: deleted by whoever's it is.
    const disputedFace = driver.portraitDisputed?.photoRef;
    this.media?.purgeByOwner(disputedFace, (disputedFace && this.media.get(disputedFace)?.ownerDid) || did);
    delete driver.portraitDisputed;
    // 2026-12-06 — and the history of their badge photo, with the names and reasons in it; and the numbers counters typed
    // that were not theirs, where, and what waited on staff of it.
    this.badgeHistory.delete(did);
    this.idMissDays.delete(did);
    this.idMissCases.delete(did);
    this.idMissCounters.forgetDriver(did);
    // 2026-12-06 — and a stop by staff, with its reason: a closed account drives nowhere, and the history that named who is gone.
    delete driver.stoppedByStaff;
    this.media?.dropIdentityCheck(driver.idCheck?.photoRef);
    driver.displayName = 'Closed account';
    driver.status = 'SUSPENDED';
    this.drivers.set(did, driver);
    this.dids.forgetController(did);
  }

  /** The change was undone: the new number is let go, and the vault says the old one again. */
  undoMobile(did: string): void {
    const driver = this.require(did);
    if (!driver.vaultRef || !this.vault.exists(driver.vaultRef)) return;
    const pii = this.vault.reveal(driver.vaultRef, { purpose: 'number-change-undo', requesterDid: did });
    if (typeof pii.previousPhone !== 'string' || !pii.previousPhone) return;
    this.prints.release('phone', pii.phone, did);
    this.vault.update(driver.vaultRef, { ...pii, phone: pii.previousPhone, previousPhone: undefined });
  }

  /** The 24 hours are over: the old number is free for whoever holds it now. */
  releaseHeldPhone(key: string, did: string): void {
    this.prints.releaseKey(key, did);
  }

  /** Whether this registration was made with that national ID number — the question an email recovery has to answer. */
  holdsNationalId(did: string, nationalId: string | undefined): boolean {
    return Boolean(nationalId?.trim()) && this.prints.holder('nationalId', nationalId) === did;
  }

  /**
   * 2026-12-06 — THE NUMBER ON A DRIVER'S CARD, CHECKED AT A COUNTER THAT HAS NO BADGE PHOTO TO COMPARE (the owner: "we can ask
   * the number on the id document for dutch nationals"): whether it is the number this registration holds, and nothing else.
   * It is compared as a keyed print, and never kept, shown or said back. A BSN where the BSN is kept out is refused before
   * anything is done with it, as at every door that takes an ID number (id-numbers.ts).
   */
  numberOnCardMatches(did: string, idNumber: string | undefined, opts: { foreignDocument?: boolean } = {}): boolean {
    const typed = idNumber?.trim() ?? '';
    if (!typed) throw refused('FIELD_REQUIRED', said('refuse.driver.idNumberToCheck'), { field: 'idNumber' });
    refuseBsn(this.countryOfWork(did), typed, { field: 'idNumber', foreignDocument: opts.foreignDocument });
    return this.holdsNationalId(did, typed);
  }

  /**
   * 2026-12-06 — THE NUMBER ON A DRIVER'S CARD, CHECKED AT A COUNTER, AND COUNTED WHEN IT IS NOT THEIRS (the owner: "fix 3 and
   * 4", the third): numberOnCardMatches, then a number that is not theirs counted against the driver with where it was typed,
   * never the number. The third in a day tells the driver and their office, once in that day, and puts it before staff until
   * one of them has looked into it (idMissesSeen). A number that matches at the same counter within ID_MISS_SLIP_MS takes that
   * counter's misses back while nobody has been told: they were slips of the finger. Counted as the person who typed it where
   * the place's people sign in under their own name, else as the place, as wrong pass codes are (FleetService.badgeShown).
   */
  checkNumberOnCard(did: string, idNumber: string | undefined, opts: { foreignDocument?: boolean } = {}, at?: IdCheckedAt, now: number = Date.now()): boolean {
    const matches = this.numberOnCardMatches(did, idNumber, opts);
    this.letGoOfOldIdMissDays(now);
    this.idMissCounters.letGoOfOldDays(now);
    const key = at?.by ?? at?.did;
    if (matches) this.idMatchedAt(did, key, now);
    else this.idMissedAt(did, at, key, now);
    // 2026-12-06 — and for the shop or hub it was typed at: the fifth different driver of a counter's day tells staff (the
    // owner: "fix as recommended", the fifth), when they are one in four of the drivers checked there that day; a right number
    // counts its driver as checked (the owner: "fix all as recommended", the third). Staff in the console are not a counter.
    if (at && !at.staff) {
      if (matches) this.idMissCounters.matched(at.did, did, now);
      else this.idMissCounters.missed(at, did, now);
    }
    return matches;
  }

  /**
   * 2026-12-06 — the shops and hubs where numbers typed were not the driver's for five or more different drivers in a day, one
   * in four of those checked there or more, waiting on staff, told longest ago first: the counter's name, how many drivers and
   * of how many checked, never a number or a driver.
   */
  badgeIdMissCounterCases() {
    return this.idMissCounters.cases();
  }

  /** 2026-12-06 — a member of staff looked into a counter: what they found or did, kept with the counter's steps. */
  idMissCounterSeen(placeDid: string, reason: string | undefined, by?: string, now: number = Date.now()): void {
    this.idMissCounters.seen(placeDid, reason, by, now);
  }

  /** 2026-12-06 — whether a shop or hub waits on staff about ID numbers typed there: the only time its number is handed out. */
  idMissCounterWaiting(placeDid: string): boolean {
    return this.idMissCounters.waiting(placeDid);
  }

  /** 2026-12-06 — a member of staff was handed a shop's or hub's number to call it: a step kept with the counter, never the number. */
  idMissCounterCalled(placeDid: string, reach: 'shop' | 'hub', by: string, now: number = Date.now()): void {
    this.idMissCounters.called(placeDid, reach, by, now);
  }

  /**
   * 2026-12-06 — a shop's or hub's steps about the ID numbers typed there, newest first, its latest 20 (the owner: "fix all as
   * recommended", the fourth): staff told and of how many, who looked into it and what they found, who asked for its number.
   */
  idMissCounterHistory(placeDid: string): IdMissCounterStep[] {
    return this.idMissCounters.stepsOf(placeDid);
  }

  /** Days that ran out are let go, every driver's: a day's count, and which counter typed each, are kept no longer than the day. */
  private letGoOfOldIdMissDays(now: number): void {
    for (const did of [...this.idMissDays.keys()]) {
      const day = this.idMissDays.get(did);
      if (day && now - Date.parse(day.since) >= ID_MISS_DAY_MS) this.idMissDays.delete(did);
    }
  }

  /** A number that matched: this counter's misses of the last hour taken back, while the driver has not been told. */
  private idMatchedAt(did: string, key: string | undefined, now: number): void {
    const day = this.idMissDays.get(did);
    if (!key || !day || day.toldAt || now - Date.parse(day.since) >= ID_MISS_DAY_MS) return;
    const kept = day.places.filter((p) => !(p.key === key && p.at && now - Date.parse(p.at) <= ID_MISS_SLIP_MS));
    const taken = day.places.length - kept.length;
    if (!taken) return;
    const count = Math.max(0, day.count - taken);
    if (count) this.idMissDays.set(did, { ...day, count, places: kept });
    else this.idMissDays.delete(did);
  }

  /** A number that was not theirs: counted in the driver's day; the third tells them, their office and staff. */
  private idMissedAt(did: string, at: IdCheckedAt | undefined, key: string | undefined, now: number): void {
    const driver = this.require(did);
    const was = this.idMissDays.get(did);
    const day: IdMissDay = was && now - Date.parse(was.since) < ID_MISS_DAY_MS ? was : { since: new Date(now).toISOString(), count: 0, places: [] };
    const place: IdMissPlace & { key?: string } = {
      at: new Date(now).toISOString(),
      ...(key ? { key } : {}),
      ...(at?.staff ? { staff: true } : at?.name?.trim() ? { name: at.name.trim() } : {}),
    };
    day.count += 1;
    day.places = [...day.places, place].slice(-ID_MISS_PLACES_KEPT);
    const open = this.idMissCases.get(did);
    if (day.toldAt) {
      // Told already in this day: each one more is before staff too.
      if (open) this.idMissCases.set(did, { ...open, count: open.count + 1, places: [...open.places, placeShown(place)].slice(-ID_MISS_PLACES_KEPT) });
      this.idMissDays.set(did, day);
      return;
    }
    if (day.count < ID_MISSES_TOLD_AT) {
      this.idMissDays.set(did, day);
      return;
    }
    const toldAt = new Date(now).toISOString();
    day.toldAt = toldAt;
    this.idMissDays.set(did, day);
    // Before staff: a new case, or one not yet looked into told again — with this day's misses added to it.
    const ofDay = day.places.map(placeShown);
    // 2026-12-06 — a new code staff gave meanwhile is kept with it: misses after it say more (`...open`).
    this.idMissCases.set(did, open ? { ...open, count: open.count + day.count, since: open.since, toldAt, places: [...open.places, ...ofDay].slice(-ID_MISS_PLACES_KEPT) } : { count: day.count, since: day.since, toldAt, places: ofDay });
    this.noteBadgePhoto(did, { act: 'idMisses', count: day.count, where: placesOnce(ofDay) }, now);
    void this.events
      .publish(
        GlosEvent.Pudo.DriverIdMisses,
        { did, name: driver.displayName, count: day.count, ...(driver.managerDid ? { managerDid: driver.managerDid } : {}), ...(place.staff ? { atStaff: true } : place.name ? { atName: place.name } : {}) },
        { source: 'pudo' },
      )
      .catch(() => undefined);
  }

  /** 2026-12-06 — the drivers whose numbers that were not theirs wait on staff, told longest ago first. Never a number. */
  badgeIdMissCases(): Array<IdMissCase & { did: string }> {
    return [...this.idMissCases.keys()]
      .map((did) => ({ did, ...this.idMissCases.get(did)! }))
      .sort((a, b) => a.toldAt.localeCompare(b.toldAt));
  }

  /**
   * 2026-12-06 — A MEMBER OF STAFF LOOKED INTO A DRIVER'S NUMBERS THAT WERE NOT THEIRS (the owner: "fix 3 and 4", the third):
   * what they found or did, kept in the driver's badge photo history, which the driver and their office are not shown. It
   * leaves staff's list, and the counting starts again from nothing.
   */
  idMissesSeen(did: string, reason: string | undefined, by?: string, now: number = Date.now()): void {
    this.require(did);
    const open = this.idMissCases.get(did);
    if (!open) throw refused('INVALID_STATE', said('refuse.driver.idMissesNoneWaiting'));
    const why = reason?.trim();
    if (!why) throw refused('REASON_REQUIRED', said('refuse.driver.idMissesSeenWhy'));
    this.idMissCases.delete(did);
    this.idMissDays.delete(did);
    this.noteBadgePhoto(did, { act: 'idMissesSeen', who: 'staff', ...(by ? { by } : {}), reason: why, count: open.count }, now);
  }

  /**
   * 2026-12-06 — STAFF GAVE THE DRIVER'S BADGE A NEW CODE (the owner: "fix as recommended", the third; FleetService
   * giveBadgeNewCode does it): a step in the badge photo history with who did it and why, which the driver and their office
   * are not shown; and, while numbers typed at counters that were not the driver's wait on staff, the case says when and by
   * whom, so nobody gives it another unknowing.
   */
  noteNewBadgeCode(did: string, by: string | undefined, reason: string, now: number = Date.now()): void {
    const open = this.idMissCases.get(did);
    if (open) this.idMissCases.set(did, { ...open, newCode: { at: new Date(now).toISOString(), ...(by ? { by } : {}) } });
    this.noteBadgePhoto(did, { act: 'newCode', who: 'staff', ...(by ? { by } : {}), reason }, now);
  }

  /* --- a national ID two people say is theirs (id-dispute.service.ts) --- */

  /** The key a national ID number is kept under. The number itself is never stored beside it. */
  nationalIdKey(nationalId: string | undefined): string {
    return this.prints.keyOf('nationalId', nationalId);
  }

  /** Who holds the national ID kept under this key: a registration's DID, a keeping for somebody not yet registered, or nobody. */
  nationalIdHolderOfKey(key: string): string | undefined {
    return this.prints.holderOfKey(key);
  }

  /**
   * THE ID GOES FROM THIS REGISTRATION, BY A DECISION. The number under the key is not theirs: it leaves the
   * register for them and it leaves the vault, where it was kept under their name.
   */
  loseNationalId(did: string, key: string): void {
    const driver = this.require(did);
    this.prints.releaseKey(key, did);
    if (driver.vaultRef && this.vault.exists(driver.vaultRef)) {
      const pii = this.vault.reveal(driver.vaultRef, { purpose: 'id-dispute', requesterDid: did });
      if (this.prints.keyOf('nationalId', typeof pii.governmentId === 'string' ? pii.governmentId : undefined) === key) this.vault.update(driver.vaultRef, { ...pii, governmentId: undefined });
    }
  }

  /**
   * HELD: nothing new until an ID of their own is on record. Asked where every way behind a wheel already asks
   * (`canOperate`) — so a run under way is finished, and no shift, run or load is started.
   */
  holdForId(did: string, hold: { reference: string; at: string }): void {
    const driver = this.require(did);
    driver.idHold = hold;
    this.drivers.set(did, driver);
  }

  idHoldOf(did: string): { reference: string; at: string } | undefined {
    return this.drivers.get(did)?.idHold;
  }

  /**
   * THIS REGISTRATION IS ON RECORD WITH THIS NUMBER — its own, typed by its holder or read off their card by staff.
   * Refused when another registration holds it. Having an ID of their own on record is what ends a hold.
   */
  takeNationalId(did: string, nationalId: string, opts: { foreignDocument?: boolean } = {}): void {
    const driver = this.require(did);
    const number = nationalId?.trim();
    if (!number) throw refused('FIELD_REQUIRED', said('refuse.driver.idNumberRequired'), { field: 'nationalId' });
    refuseBsn(this.countryOfWork(did), number, { field: 'nationalId', foreignDocument: opts.foreignDocument });
    if (this.prints.taken([['nationalId', number]], did)) throw refused('DUPLICATE', said('refuse.driver.heldNationalId'), { field: 'nationalId', register: 'driver' });
    this.prints.claim([['nationalId', number]], did);
    if (driver.vaultRef && this.vault.exists(driver.vaultRef)) {
      const pii = this.vault.reveal(driver.vaultRef, { purpose: 'id-dispute', requesterDid: did });
      this.vault.update(driver.vaultRef, { ...pii, governmentId: number });
    }
    delete driver.idHold;
    this.drivers.set(did, driver);
  }

  /**
   * 2026-12-05 — A RENEWED CARD'S NUMBER, READ OFF A PHOTO OF IT BY TWO MEMBERS OF STAFF (renewed-id.service.ts): on record in
   * place of the number before, which is let go — a registration holds one ID number, its card's (the owner: ID numbers kept
   * to the least). Refused as takeNationalId refuses: a BSN in the Netherlands, a number somebody else holds.
   */
  renewNationalId(did: string, nationalId: string, opts: { foreignDocument?: boolean } = {}): void {
    const driver = this.require(did);
    const kept = driver.vaultRef && this.vault.exists(driver.vaultRef) ? this.vault.reveal(driver.vaultRef, { purpose: 'id-renewed', requesterDid: did }).governmentId : undefined;
    this.takeNationalId(did, nationalId, opts);
    if (typeof kept === 'string' && this.prints.keyOf('nationalId', kept) !== this.prints.keyOf('nationalId', nationalId)) this.prints.release('nationalId', kept, did);
  }

  /** The ID under this key is this registration's, by a decision — given, or given back. A hold on it ends. */
  giveNationalId(did: string, key: string): void {
    const driver = this.require(did);
    this.prints.moveKey(key, 'nationalId', did);
    delete driver.idHold;
    this.drivers.set(did, driver);
  }

  /** Keep the ID under this key for whoever registers with this phone: a decision gave it to somebody with no registration yet. */
  keepNationalIdFor(key: string, phone: string, by: string): void {
    this.prints.keepFor(key, 'nationalId', phone, by);
  }

  setAssignedVehicle(did: string, vehicleId?: string): void {
    this.require(did).assignedVehicleId = vehicleId;
  }

  ping(did: string): FleetDriver {
    const driver = this.require(did);
    driver.lastSeenAt = new Date().toISOString();
    return driver;
  }

  /**
   * 2026-12-14 — THE PICTURES OF A DRIVER WAITING FOR A DECISION BY STAFF, each as the row it waits on shows it: the licence and ID
   * sent for vetting (or with an ask to ride for themselves), a rider's photo of their ID, a new badge photo with the ID it is
   * compared with (and the one it would replace), and a badge photo the driver said is not them. Nothing once staff have decided — each is deleted with that decision — as a shop's (AgentService.papersAwaitingDecision).
   */
  papersAwaitingDecision(did: string): string[] {
    const d = this.require(did);
    return [
      ...(d.status === 'KYC_PENDING' ? [d.kyc?.licenceCopyRef, d.kyc?.idCopyRef] : []),
      d.courierAsk?.licenceCopyRef,
      d.courierAsk?.idCopyRef,
      d.idCheck && !d.idCheck.seenAt ? d.idCheck.photoRef : undefined,
      d.portraitSent?.photoRef,
      d.portraitSent?.idPhotoRef,
      // …beside it, the badge photo counters show now, which it would replace; and one the driver said is not them, until staff decide.
      d.portraitSent ? d.portrait?.photoRef : undefined,
      d.portraitDisputed?.photoRef,
    ].filter((x): x is string => Boolean(x));
  }

  /** Waiting on staff: papers sent for vetting, and drivers in no fleet asking to ride for themselves on something heavy. */
  kycQueue(): FleetDriver[] {
    return [...this.drivers.values()].filter((d) => d.status === 'KYC_PENDING' || Boolean(d.courierAsk));
  }

  /**
   * ASKING TO RIDE FOR THEMSELVES — the driver record’s half. FleetMoveService has already checked they may ask.
   *
   * Their two photographs are adopted as theirs and nobody else’s (a picture uploaded by another account, or attached
   * elsewhere, is refused) before anything is written, and the ask waits for staff in the queue papers already go to.
   * Nothing about the driver changes while it waits: they are in no fleet, as they were.
   */
  askToRideAlone(did: string, ask: Omit<CourierAsk, 'askedAt'>, now: number = Date.now()): FleetDriver {
    const driver = this.require(did);
    if (!this.media) throw refused('INVALID_STATE', said('refuse.driver.photosNotKeptPapers'));
    if (!ask.idCopyRef || !ask.licenceCopyRef) throw refused('KYC_INCOMPLETE', said('refuse.driver.sendPhotos'));
    if (ask.idCopyRef === ask.licenceCopyRef) throw refused('KYC_INCOMPLETE', said('refuse.driver.twoPhotos'));
    const link = { type: 'driver' as const, id: did };
    if (!this.media.adopt(ask.idCopyRef, did, link, 'kyc_id') || !this.media.adopt(ask.licenceCopyRef, did, link, 'driving_licence')) {
      throw refused('PHOTO_REQUIRED', said('refuse.driver.aPhotoNotAttached'));
    }
    driver.courierAsk = { ...ask, askedAt: new Date(now).toISOString() };
    delete driver.courierAskRefusal;
    this.drivers.set(did, driver);
    return driver;
  }

  /**
   * Round 39 — A LIGHT COURIER SENDS A PHOTO OF THEIR ID (the user: "Ride at once, smaller cap"). They ride already; until
   * it has been seen, their custody cap stays at its starting number. Only a bicycle or motorcycle rider in no fleet, whose
   * ID nobody has seen yet. The photo is adopted as theirs and nobody else's before anything is written.
   */
  sendIdPhoto(did: string, photoRef: string, now: number = Date.now()): FleetDriver {
    const driver = this.require(did);
    if (driver.registry !== 'light' || driver.managerDid) throw refused('INVALID_STATE', said('refuse.driver.idPhotoBicycleOnly'));
    if (!idUnseen(driver)) throw refused('INVALID_STATE', said('refuse.driver.idSeenAlready'));
    if (!this.media) throw refused('INVALID_STATE', said('refuse.driver.photosNotKeptId'));
    if (!photoRef || !this.media.adopt(photoRef, did, { type: 'driver', id: did }, 'kyc_id')) throw refused('PHOTO_REQUIRED', said('refuse.driver.thePhotoNotAttached'));
    driver.idCheck = { photoRef, sentAt: new Date(now).toISOString() };
    delete driver.idCheckRefusal;
    this.drivers.set(did, driver);
    return driver;
  }

  /** Round 39 — the light couriers whose ID photo waits for a member of staff to look at it, oldest first. */
  idPhotoQueue(): FleetDriver[] {
    return [...this.drivers.values()].filter((d) => d.idCheck && !d.idCheck.seenAt && idUnseen(d)).sort((a, b) => a.idCheck!.sentAt.localeCompare(b.idCheck!.sentAt));
  }

  /**
   * Round 39 — A MEMBER OF STAFF LOOKS AT THE PHOTO: it is this rider's ID — seen, and from now their cap grows as anybody's
   * does — or it is not, with the reason they are shown, and they send another. Either way the rider is told.
   */
  decideIdPhoto(did: string, seen: boolean, by?: string, reason?: string, now: number = Date.now()): FleetDriver {
    const driver = this.require(did);
    if (!driver.idCheck || driver.idCheck.seenAt) throw refused('INVALID_STATE', said('refuse.driver.noIdPhotoWaiting'));
    const at = new Date(now).toISOString();
    if (seen) {
      // Seen: when and by whom is kept; the photograph is not (the owner, 2026-10-30).
      this.dropCheckedPapers(driver.idCheck.photoRef);
      driver.idCheck = { sentAt: driver.idCheck.sentAt, seenAt: at, ...(by ? { seenBy: by } : {}), photoDeletedAt: at };
    } else {
      const why = reason?.trim();
      if (!why) throw refused('REASON_REQUIRED', said('refuse.driver.sayWhyNotTheirId'));
      this.dropCheckedPapers(driver.idCheck.photoRef);
      delete driver.idCheck;
      driver.idCheckRefusal = { reason: why, at, ...(by ? { by } : {}) };
    }
    this.drivers.set(did, driver);
    void this.events.publish(GlosEvent.Pudo.DriverIdPhotoDecided, { did, seen, ...(seen ? {} : { reason: driver.idCheckRefusal?.reason }) }, { source: 'pudo' }).catch(() => undefined);
    return driver;
  }

  /**
   * 2026-12-05 — A NEW BADGE PHOTO, SENT AFTER THE PAPERS (the owner: "Improve as recommended"): by the office of the fleet
   * the driver drives for, or by a courier in no fleet for themselves (the controller says who may). The face and a photo of
   * the driver's ID, two different pictures, each uploaded under the sender's own sign-in and attached to nothing yet, both
   * asked before anything is written. Counters go on showing the portrait on record until staff have compared the two
   * (decideBadgePhoto). A second send replaces the first, whose two photos are deleted: nothing rests on them.
   */
  sendBadgePhoto(did: string, input: { photoRef?: string; idPhotoRef?: string }, sender: { did: string; as: 'office' | 'driver'; name?: string }, now: number = Date.now()): FleetDriver {
    const driver = this.require(did);
    if (driver.status === 'SUSPENDED') throw refused('INVALID_STATE', said('refuse.driver.badgePhotoSuspended'));
    if (!this.media) throw refused('INVALID_STATE', said('refuse.driver.photosNotKeptPapers'));
    const photoRef = input.photoRef?.trim() ?? '';
    const idPhotoRef = input.idPhotoRef?.trim() ?? '';
    if (!photoRef || !idPhotoRef) throw refused('PHOTO_REQUIRED', said('refuse.driver.badgePhotoBoth'));
    if (photoRef === idPhotoRef) throw refused('PHOTO_REQUIRED', said('refuse.driver.badgePhotoTwo'));
    // Attached to anything at all is refused, this driver's papers included: an ID photo deleted at this decision must never
    // be one their papers still wait on.
    if (![photoRef, idPhotoRef].every((ref) => this.media!.mayAdopt(ref, sender.did))) throw refused('PHOTO_REQUIRED', said('refuse.driver.pictureNotAttached'));
    const link = { type: 'driver' as const, id: did };
    this.media.adopt(photoRef, sender.did, link, 'avatar');
    this.media.adopt(idPhotoRef, sender.did, link, 'kyc_id');
    this.dropBadgePhotoSent(driver.portraitSent);
    driver.portraitSent = { photoRef, idPhotoRef, sentAt: new Date(now).toISOString(), sentBy: sender.as, senderDid: sender.did, ...(sender.name ? { senderName: sender.name } : {}) };
    delete driver.portraitRefusal;
    // A new photo is on its way: why the last one was taken off has been answered.
    delete driver.portraitTakenOff;
    this.drivers.set(did, driver);
    this.noteBadgePhoto(did, { act: 'sent', who: sender.as, ...(sender.as === 'office' && sender.name ? { by: sender.name } : {}) }, now);
    return driver;
  }

  /** The two photos of a badge photo sent, deleted: replaced by another, sent back, or the account closed. */
  private dropBadgePhotoSent(sent: FleetDriver['portraitSent']): void {
    if (!sent) return;
    this.media?.purgeByOwner(sent.photoRef, sent.senderDid);
    this.dropCheckedPapers(sent.idPhotoRef);
  }

  /** 2026-12-05 — the badge photos waiting for staff to compare them with the driver's ID, oldest first. */
  badgePhotoQueue(): FleetDriver[] {
    return [...this.drivers.values()].filter((d) => d.portraitSent).sort((a, b) => a.portraitSent!.sentAt.localeCompare(b.portraitSent!.sentAt));
  }

  /**
   * 2026-12-05 — A MEMBER OF STAFF COMPARES A BADGE PHOTO WITH THE DRIVER'S ID. Accepted only with the number read off that
   * ID, which must be the number this driver signed up with (its fingerprint: RegistrationPrints.holder): a face compared with
   * somebody else's ID proves nothing. Accepted, it is the portrait every counter is shown from now, and the driver's own
   * picture; the one before it is deleted. Not accepted, the reason is what the sender is shown, and the face goes too. The
   * ID photo is deleted either way (the owner, 2026-10-30).
   */
  decideBadgePhoto(did: string, input: { accepted: boolean; idNumber?: string; reason?: string; foreignDocument?: boolean }, by?: string, now: number = Date.now()): FleetDriver {
    const driver = this.require(did);
    const sent = driver.portraitSent;
    if (!sent) throw refused('INVALID_STATE', said('refuse.driver.noBadgePhotoWaiting'));
    const at = new Date(now).toISOString();
    let why: string | undefined;
    if (input.accepted) {
      const typed = input.idNumber?.trim() ?? '';
      if (!typed) throw refused('FIELD_REQUIRED', said('refuse.driver.badgePhotoIdNumber'), { field: 'idNumber' });
      // Staff read the card's own number, never a BSN (2026-12-05): refused before it is compared.
      refuseBsn(this.countryOfWork(did), typed, { field: 'idNumber', foreignDocument: input.foreignDocument, now });
      if (this.prints.holder('nationalId', typed) !== did) throw refused('INVALID_INPUT', said('refuse.driver.badgePhotoIdNotTheirs'), { field: 'idNumber' });
      // The face before it — shown at counters, or one the driver said is not them — was uploaded by the driver or by an
      // office: deleted by whoever's it is. A face compared with their ID settles what they said of the one before.
      for (const before of [driver.portrait?.photoRef, driver.portraitDisputed?.photoRef]) {
        if (before && before !== sent.photoRef) this.media?.purgeByOwner(before, this.media.get(before)?.ownerDid ?? did);
      }
      this.media?.adoptAvatar(sent.photoRef, did);
      this.dropCheckedPapers(sent.idPhotoRef);
      driver.portrait = { photoRef: sent.photoRef, addedAt: sent.sentAt, checkedAt: at, ...(by ? { checkedBy: by } : {}) };
      delete driver.portraitDisputed;
      delete driver.portraitTakenOff;
    } else {
      why = input.reason?.trim();
      if (!why) throw refused('REASON_REQUIRED', said('refuse.driver.badgePhotoWhy'));
      this.dropBadgePhotoSent(sent);
      driver.portraitRefusal = { reason: why, at, ...(by ? { by } : {}) };
    }
    delete driver.portraitSent;
    this.drivers.set(did, driver);
    // Never the number read off the ID: that it was compared, and by whom.
    this.noteBadgePhoto(did, input.accepted ? { act: 'accepted', who: 'staff', ...(by ? { by } : {}) } : { act: 'sentBack', who: 'staff', ...(by ? { by } : {}), reason: why }, now);
    void this.events
      .publish(GlosEvent.Pudo.DriverBadgePhotoDecided, { did, name: driver.displayName, accepted: input.accepted, sentBy: sent.sentBy, senderDid: sent.senderDid, ...(why ? { reason: why } : {}) }, { source: 'pudo' })
      .catch(() => undefined);
    return driver;
  }

  /**
   * 2026-12-05 — "THIS IS NOT ME" (the owner: "build in the order as recommended", the fourth of the five): the driver says the
   * badge photo every counter shows is not them. It is off every counter at once — they see the driver's name and plate only —
   * and kept, for staff to look at, until staff take it off for good or put it back. Only of a photo on record, and not of one
   * staff put back after the driver said so before (its reason is what they were shown). The controller says only the driver
   * themselves may say it.
   */
  disputeBadgePhoto(did: string, now: number = Date.now()): FleetDriver {
    const driver = this.require(did);
    const shown = driver.portrait;
    if (!shown) throw refused('INVALID_STATE', said('refuse.driver.noBadgePhotoShown'));
    if (shown.upheld) throw refused('INVALID_STATE', said('refuse.driver.badgePhotoKept'));
    driver.portraitDisputed = {
      photoRef: shown.photoRef,
      addedAt: shown.addedAt,
      ...(shown.checkedAt ? { checkedAt: shown.checkedAt } : {}),
      ...(shown.checkedBy ? { checkedBy: shown.checkedBy } : {}),
      saidAt: new Date(now).toISOString(),
    };
    delete driver.portrait;
    this.drivers.set(did, driver);
    this.noteBadgePhoto(did, { act: 'notMe', who: 'driver' }, now);
    void this.events
      .publish(GlosEvent.Pudo.DriverBadgePhotoDisputed, { did, name: driver.displayName, ...(driver.managerDid ? { managerDid: driver.managerDid } : {}) }, { source: 'pudo' })
      .catch(() => undefined);
    return driver;
  }

  /** 2026-12-05 — the drivers who said the badge photo counters showed is not them, waiting for staff, oldest first. */
  badgePhotoDisputes(): FleetDriver[] {
    return [...this.drivers.values()].filter((d) => d.portraitDisputed).sort((a, b) => a.portraitDisputed!.saidAt.localeCompare(b.portraitDisputed!.saidAt));
  }

  /**
   * 2026-12-05 — TAKE THIS BADGE PHOTO OFF (staff): the photo counters show, or one the driver said is not them, deleted by
   * whoever's it is, with the reason the driver and their office are shown. Counters see the name and plate only until a new
   * photo — sent by the office, or by a courier for themselves — has been compared with the driver's ID.
   */
  takeOffBadgePhoto(did: string, reason: string | undefined, by?: string, now: number = Date.now()): FleetDriver {
    const driver = this.require(did);
    const refs = [driver.portraitDisputed?.photoRef, driver.portrait?.photoRef].filter((r): r is string => Boolean(r));
    if (!refs.length) throw refused('INVALID_STATE', said('refuse.driver.noBadgePhotoToTakeOff'));
    const why = reason?.trim();
    if (!why) throw refused('REASON_REQUIRED', said('refuse.driver.badgePhotoTakeOffWhy'));
    const disputed = Boolean(driver.portraitDisputed);
    for (const ref of refs) this.media?.purgeByOwner(ref, this.media.get(ref)?.ownerDid ?? did);
    delete driver.portrait;
    delete driver.portraitDisputed;
    driver.portraitTakenOff = { reason: why, at: new Date(now).toISOString(), ...(by ? { by } : {}) };
    this.drivers.set(did, driver);
    this.noteBadgePhoto(did, { act: 'takenOff', who: 'staff', ...(by ? { by } : {}), reason: why, ...(disputed ? { disputed: true } : {}) }, now);
    void this.events
      .publish(GlosEvent.Pudo.DriverBadgePhotoTakenOff, { did, name: driver.displayName, reason: why, disputed, ...(driver.managerDid ? { managerDid: driver.managerDid } : {}) }, { source: 'pudo' })
      .catch(() => undefined);
    return driver;
  }

  /**
   * 2026-12-05 — PUT IT BACK (staff): the photo a driver said is not them is shown at counters again, with the reason the
   * driver and their office are shown — staff called them, or the office, and it is them. "This is not me" no longer takes
   * this one off; a driver who still says so writes to us.
   */
  putBackBadgePhoto(did: string, reason: string | undefined, by?: string, now: number = Date.now()): FleetDriver {
    const driver = this.require(did);
    const disputed = driver.portraitDisputed;
    if (!disputed || driver.portrait) throw refused('INVALID_STATE', said('refuse.driver.noBadgePhotoDisputed'));
    const why = reason?.trim();
    if (!why) throw refused('REASON_REQUIRED', said('refuse.driver.badgePhotoPutBackWhy'));
    driver.portrait = {
      photoRef: disputed.photoRef,
      addedAt: disputed.addedAt,
      ...(disputed.checkedAt ? { checkedAt: disputed.checkedAt } : {}),
      ...(disputed.checkedBy ? { checkedBy: disputed.checkedBy } : {}),
      upheld: { reason: why, at: new Date(now).toISOString(), ...(by ? { by } : {}) },
    };
    delete driver.portraitDisputed;
    this.drivers.set(did, driver);
    this.noteBadgePhoto(did, { act: 'putBack', who: 'staff', ...(by ? { by } : {}), reason: why }, now);
    void this.events
      .publish(GlosEvent.Pudo.DriverBadgePhotoPutBack, { did, name: driver.displayName, reason: why, ...(driver.managerDid ? { managerDid: driver.managerDid } : {}) }, { source: 'pudo' })
      .catch(() => undefined);
    return driver;
  }

  /**
   * 2026-12-06 — WHO STAFF CALL ABOUT A BADGE PHOTO A DRIVER SAID IS NOT THEM (the owner: "fixthe recommended weaknesses", the
   * third of the five): the number behind the console's call button. A courier is called themselves, their phone revealed from
   * the vault with a receipt naming the member of staff who asked; a fleet's driver through their fleet's office, the contract
   * line as in contactFor. Only while the driver's word waits for staff: this is the call that settles it, never a way to look
   * up a driver's phone. `held: false` is an answer: the screen says nobody can be called, and the reason staff write is what
   * the driver and their office are shown. 2026-12-06 — a number handed out is a step in the driver's badge photo history,
   * by the name of who asked (`byName`; else whoever the token says): never the number.
   *
   * 2026-12-06 — and while ID numbers typed at counters that were not the driver's wait for staff (the owner: "fix as
   * recommended", the fourth): the call that finds out whose card was shown. A courier's look is receipted for that purpose.
   *
   * 2026-12-06 — and while staff have stopped the driver (the owner: "fix all as recommended", the first): the call that clears
   * a stop up, the stop staying on the list until somebody lets them drive again.
   */
  badgePhotoReach(did: string, requesterDid: string, byName?: string): { who: 'driver' | 'office'; held: boolean; phone?: string } {
    const driver = this.require(did);
    const misses = this.idMissCases.has(did);
    if (!driver.portraitDisputed && !misses && !driver.stoppedByStaff) throw refused('INVALID_STATE', said('refuse.driver.badgePhotoReachNotDisputed'));
    const handedOut = (who: 'driver' | 'office', phone: string | undefined) => {
      if (phone) this.noteBadgePhoto(did, { act: 'called', who: 'staff', by: byName || requesterDid, reach: who });
      return { who, held: Boolean(phone), ...(phone ? { phone } : {}) };
    };
    if (driver.managerDid) {
      let phone: string | undefined;
      try {
        phone = this.managers.get(driver.managerDid).contactPhone?.trim() || undefined;
      } catch {
        phone = undefined;
      }
      return handedOut('office', phone);
    }
    if (!driver.vaultRef || !this.vault.exists(driver.vaultRef)) return { who: 'driver', held: false };
    const purpose = driver.portraitDisputed ? 'badge-photo-dispute' : misses ? 'badge-id-misses' : 'driver-stopped';
    const phone = this.vault.reveal(driver.vaultRef, { purpose, requesterDid }).phone?.trim() || undefined;
    return handedOut('driver', phone);
  }

  /**
   * 2026-12-06 — A STEP IN A DRIVER'S BADGE PHOTO HISTORY, written as it happens (the owner: "fixthe recommended weaknesses",
   * the fifth of the five): what was done, by whom and why, never a number or a photo. Only appended, never changed; the latest
   * BADGE_HISTORY_KEEP kept. Public for the renewed card's readings (renewed-id.service.ts).
   */
  noteBadgePhoto(did: string, step: Omit<BadgePhotoStep, 'at'>, now: number = Date.now()): void {
    const steps = [...(this.badgeHistory.get(did) ?? []), { ...step, at: new Date(now).toISOString() }];
    this.badgeHistory.set(did, steps.slice(-BADGE_HISTORY_KEEP));
  }

  /**
   * 2026-12-06 — A DRIVER'S BADGE PHOTO HISTORY, for staff, newest first: what was done to it, when, by whom and why. The
   * controller says only staff read it; no counter, no driver and no office does.
   */
  badgePhotoHistory(did: string): BadgePhotoStep[] {
    this.require(did);
    return [...(this.badgeHistory.get(did) ?? [])].reverse();
  }

  /** The ask is over — decided, or overtaken by a fleet’s place. A refusal is kept for the driver to read. */
  closeCourierAsk(did: string, refusal?: { reason: string; at: string; by?: string }): FleetDriver {
    const driver = this.require(did);
    // Decided, or overtaken: the two photographs sent with it are deleted either way (the owner, 2026-10-30).
    this.dropCheckedPapers(driver.courierAsk?.idCopyRef, driver.courierAsk?.licenceCopyRef);
    delete driver.courierAsk;
    if (refusal) driver.courierAskRefusal = refusal;
    this.drivers.set(did, driver);
    return driver;
  }

  /**
   * 2026-12-15 — WHETHER THIS DRIVER'S COUNTRY ASKS A CRIMINAL RECORD OF A DRIVER (E5; one function, country-checklist.ts): the
   * country of an ask to ride for themselves, else where they work — their fleet's, else their own as a courier. Off by default.
   */
  recordAsked(driver: Pick<FleetDriver, 'did' | 'courierAsk'>): boolean {
    return criminalRecordAsked(this.recordCountryOf(driver), 'driver');
  }

  /** 2026-12-18 — the country whose law and switches decide this driver's record: an ask's, else where they work. */
  recordCountryOf(driver: Pick<FleetDriver, 'did' | 'courierAsk'>): string | undefined {
    return driver.courierAsk?.country ?? this.homeCountryOf(driver.did);
  }

  /** 2026-12-18 (L95 (6)) — whether this driver's record is their fleet office's to tick: a fleet's driver, where the country counts its tick. */
  officeTicks(driver: Pick<FleetDriver, 'did' | 'courierAsk' | 'managerDid'>): boolean {
    return Boolean(driver.managerDid) && fleetTickCounts(this.recordCountryOf(driver));
  }

  /**
   * 2026-12-18 (L95) — WHETHER THIS DRIVER'S RECORD IS CLEAR NOW: marked clear, by somebody whose tick counts in the country (an office's
   * only where `fleetTickCounts` is on), and not older than the country's `checkAgainMonths` — counted from the tick, else from when they
   * were checked or registered (a mark from before the tick's day was kept).
   */
  recordClearNow(driver: FleetDriver, now: number = Date.now()): boolean {
    if (!driver.criminalRecordClear) return false;
    const country = this.recordCountryOf(driver);
    if (driver.recordCheckedBy?.byRole === 'office' && !fleetTickCounts(country)) return false;
    return !recordDueAgain(country, driver.recordCheckedBy?.at ?? driver.kyc?.checkedAt ?? driver.createdAt, now);
  }

  /** 2026-12-18 (L95 (5)) — marked clear, and the mark is older than the country re-checks: due again (asked as a missing one). */
  recordAgain(driver: FleetDriver, now: number = Date.now()): boolean {
    return Boolean(driver.criminalRecordClear) && this.recordAsked(driver) && !this.recordClearNow(driver, now) && recordDueAgain(this.recordCountryOf(driver), driver.recordCheckedBy?.at ?? driver.kyc?.checkedAt ?? driver.createdAt, now);
  }

  /**
   * 2026-12-18 (L95 (7)) — KEPT OFF THE ROAD FOR THEIR RECORD CHECK: outstanding (never checked, a tick that does not count, or due again)
   * where the country turned off working meanwhile. canOperate asks it, so no shift, run or load starts; what is aboard is delivered.
   */
  recordHeld(driver: FleetDriver, now: number = Date.now()): boolean {
    return !recordKeepsWorking(this.recordCountryOf(driver)) && this.recordMissing(driver, now);
  }

  /** The words of a record hold, to the driver or about them: who clears it — their office, or SeeBuyGet staff. */
  private recordHeldSaid(driver: FleetDriver, of: boolean): Said {
    const office = this.officeTicks(driver);
    return said(of ? (office ? 'refuse.driver.offRoadOf.recordOffice' : 'refuse.driver.offRoadOf.recordStaff') : office ? 'refuse.driver.offRoad.recordOffice' : 'refuse.driver.offRoad.recordStaff');
  }

  /**
   * 2026-12-16 — A RECORD NOT CHECKED (E5): an active driver whose country's law asks a driver's criminal record, and whose record nobody
   * checked (the country's tick list turned it on after they were let in). Never stopped for it: vetting staff read it on their queue.
   */
  recordMissing(driver: FleetDriver, now: number = Date.now()): boolean {
    // 2026-12-18 (L95) — clear NOW: a tick that counts in the country, not due again.
    return driver.status === 'ACTIVE' && this.recordAsked(driver) && !this.recordClearNow(driver, now);
  }

  /**
   * Checked now, by a tick: vetting staff's for a courier riding for themselves, their fleet office's for a fleet's driver (E12, as at
   * registration; the door says who may) — only where the country asks it: anywhere else nothing is kept.
   */
  recordChecked(did: string, by: string, now: number = Date.now(), byRole: 'office' | 'staff' = 'staff'): FleetDriver {
    const driver = this.require(did);
    if (!this.recordAsked(driver)) throw refused('INVALID_STATE', said('refuse.record.notAsked'));
    // 2026-12-18 (L95 (6)) — an office's tick where its country does not count it: refused before anything is written; staff tick it.
    if (byRole === 'office' && !fleetTickCounts(this.recordCountryOf(driver))) throw refused('FORBIDDEN', said('refuse.record.staffTicks'));
    driver.criminalRecordClear = true;
    driver.recordCheckedBy = { by, at: new Date(now).toISOString(), byRole };
    delete driver.recordAskedAt;
    delete driver.recordRemindedAt;
    delete driver.recordEscalatedAt;
    this.drivers.set(did, driver);
    return driver;
  }

  /** 2026-12-16 — RecordDeclarationService: their office asked (a fleet's driver), or their check listed for staff (a courier), now. */
  noteRecordAsked(did: string, now: number = Date.now()): void {
    const driver = this.drivers.get(did);
    if (!driver) return;
    driver.recordAskedAt = new Date(now).toISOString();
    this.drivers.set(did, driver);
  }

  /** 2026-12-16 — RecordDeclarationService: their office reminded once, 14 days after it was asked. */
  noteRecordReminded(did: string, now: number = Date.now()): void {
    const driver = this.drivers.get(did);
    if (!driver) return;
    driver.recordRemindedAt = new Date(now).toISOString();
    this.drivers.set(did, driver);
  }

  /** 2026-12-17 (round 5, V1) — RecordDeclarationService: their office told that staff were told (their check overdue), now. Once. */
  noteRecordEscalated(did: string, now: number = Date.now()): void {
    const driver = this.drivers.get(did);
    if (!driver) return;
    driver.recordEscalatedAt = new Date(now).toISOString();
    this.drivers.set(did, driver);
  }

  /** Staff’s own check, recorded when they approve an ask: one way, as at vetting — and only where they ticked it (2026-12-15). */
  recordCourierCheck(did: string, papers: { at: string; by?: string }, now: number = Date.now(), cleared = true): FleetDriver {
    const driver = this.require(did);
    if (cleared) {
      driver.criminalRecordClear = true;
      // 2026-12-18 — staff's tick, and when: what a re-check is counted from (L95 (5)).
      driver.recordCheckedBy = { ...(papers.by ? { by: papers.by } : {}), at: new Date(now).toISOString(), byRole: 'staff' };
    }
    // What was checked, and when; the photographs themselves go when the ask closes (closeCourierAsk).
    const at = new Date(now).toISOString();
    driver.kyc = { submittedAt: papers.at, checkedAt: at, ...(papers.by ? { checkedBy: papers.by } : {}), photosDeletedAt: at };
    this.drivers.set(did, driver);
    return driver;
  }

  byBadge(badgeId: string): FleetDriver | undefined {
    const did = this.badges.get(badgeId);
    return did ? this.drivers.get(did) : undefined;
  }

  /** Whether a number of this driver is kept to call, without looking at it. */
  hasPhone(did: string): boolean {
    const driver = this.drivers.get(did);
    return Boolean(driver?.vaultRef && this.vault.exists(driver.vaultRef));
  }

  /**
   * 2026-12-28 — A DRIVER'S OWN NUMBER, FOR STAFF WITH A LIVE CASE ABOUT WHAT THEY CARRY (case-reach.service.ts; the owner: "We need a phone
   * number of the driver here or else we are not in any power to do something"). A driver in a fleet too: the contract is with their
   * office, which is called about papers and pay, but who has a load on the road is the driver. The vault keeps a receipt with who and why.
   */
  phoneForStaff(did: string, requesterDid: string, purpose: string): string | undefined {
    const driver = this.drivers.get(did);
    if (!driver?.vaultRef || !this.vault.exists(driver.vaultRef)) return undefined;
    const phone = this.vault.reveal(driver.vaultRef, { purpose, requesterDid }).phone;
    return typeof phone === 'string' && phone.trim() ? phone.trim() : undefined;
  }

  /** 2026-12-30 — the first time only: they signed in to the Driver app, or started a shift. */
  noteAppStart(did: string, step: 'signedInAt' | 'shiftAt', now: number = Date.now()): void {
    const driver = this.drivers.get(did);
    if (!driver || driver.appStart?.[step]) return;
    driver.appStart = { ...driver.appStart, [step]: new Date(now).toISOString() };
    this.drivers.set(did, driver);
  }

  /** The driver with this DID, or nothing: a read of what waits must not stop at a driver who is gone. */
  find(did: string): FleetDriver | undefined {
    return this.drivers.get(did);
  }

  get(did: string): FleetDriver {
    return this.require(did);
  }

  /**
   * "Do not wake me for less than this." Zero, or nothing, clears it.
   *
   * Deliberately NOT a search filter. This gates the INTERRUPTION; the list views keep their own typed
   * filter and the open board keeps none — a driver who is already looking is asking a different question
   * from a driver being tapped on the shoulder at the wheel.
   */
  /**
   * WHERE THIS CARRIER IS, on its consignment notes (the user, 2026-10-28): its business address if it has one, otherwise
   * a pin of the station it works from. Only a driver riding for themselves is asked — they are the carrier; a fleet's
   * driver is carried for by the fleet, whose depot is the address.
   */
  setCarrierPlace(did: string, input: { address?: string; station?: { lat: number; lng: number; label?: string } }, now = Date.now()): FleetDriver {
    const driver = this.require(did);
    if (driver.managerDid) throw refused('FORBIDDEN', said('refuse.driver.fleetDepotAddress'));
    const address = input.address?.trim().slice(0, 300);
    const station = input.station && Number.isFinite(input.station.lat) && Number.isFinite(input.station.lng) ? { lat: Math.round(input.station.lat * 1e5) / 1e5, lng: Math.round(input.station.lng * 1e5) / 1e5, ...(input.station.label?.trim() ? { label: input.station.label.trim().slice(0, 120) } : {}) } : undefined;
    if (!address && !station) throw refused('FIELD_REQUIRED', said('refuse.driver.businessAddress'), { field: 'address' });
    driver.carrierPlace = { ...(address ? { address } : {}), ...(station ? { station } : {}), at: new Date(now).toISOString() };
    return driver;
  }

  /**
   * A DRIVER RIDING FOR THEMSELVES SENDS THEIR INSURANCE POLICY (the user, 2026-10-28: "owner drivers should be able to show
   * cover as well. Someone willing to invest in it should be rewarded for it"). The photograph, the expiry they read, the
   * policy number: it waits for staff to read the same policy. A fleet's driver is covered by the fleet's, and is told so.
   */
  sendCover(did: string, input: { copyRef: string; expiresAt: string; reference?: string }, now = Date.now()): FleetDriver {
    const driver = this.require(did);
    if (driver.managerDid) throw refused('FORBIDDEN', said('refuse.driver.fleetInsurance'));
    if (driver.status === 'SUSPENDED') throw refused('INVALID_STATE', said('refuse.driver.suspendedNoPapers'));
    if (!input.expiresAt || paperLapsesAt(input.expiresAt) <= now) throw refused('VALIDATION_FAILED', said('refuse.driver.policyDatePassed'), { field: 'expiresAt' });
    if (!this.media) throw refused('INVALID_STATE', said('refuse.driver.photosNotKeptPolicy'));
    if (!this.media.adopt(input.copyRef, did, { type: 'driver', id: did }, 'kyc_insurance')) throw refused('PHOTO_REQUIRED', said('refuse.driver.photoNotAttached'));
    const earlier = driver.cover?.sent?.copyRef;
    if (earlier && earlier !== input.copyRef) this.media.purgeByOwner(earlier, did);
    const reference = input.reference?.trim().slice(0, 120);
    driver.cover = { ...(driver.cover ?? {}), sent: { copyRef: input.copyRef, expiresAt: input.expiresAt, ...(reference ? { reference } : {}), sentAt: new Date(now).toISOString() } };
    delete driver.cover.refused;
    this.drivers.set(did, driver);
    return driver;
  }

  /**
   * STAFF READ THE POLICY THEY SENT and record the cover off it: until when, what for, up to how much a load. Only a policy
   * that was SENT can be recorded — the proof is the document, never somebody's word.
   */
  recordCover(did: string, input: { expiresAt: string; policy?: string; covers?: 'goods_in_transit' | 'carrier_liability' | 'both'; limit?: number; currency?: string }, by: string, now = Date.now()): FleetDriver {
    const driver = this.require(did);
    const sent = driver.cover?.sent;
    if (!sent) throw refused('INVALID_STATE', said('refuse.driver.noPolicyToRead'));
    if (!/^\d{4}-\d{2}-\d{2}$/.test(input.expiresAt) || paperLapsesAt(input.expiresAt) <= now) throw refused('VALIDATION_FAILED', said('refuse.driver.policyExpiryRead'), { field: 'expiresAt' });
    const currency = input.currency?.trim().toUpperCase();
    if (input.limit != null && (!(input.limit > 0) || !isKnownCurrency(currency))) throw refused('VALIDATION_FAILED', said('refuse.driver.coverLimit'), { field: 'limit' });
    const previous = driver.cover?.copyRef;
    if (previous && previous !== sent.copyRef) this.media?.retireAccountDoc(previous, new Date(now));
    const policy = (input.policy ?? sent.reference)?.trim().slice(0, 120);
    driver.cover = {
      ...(policy ? { policy } : {}),
      expiresAt: input.expiresAt,
      copyRef: sent.copyRef,
      ...(input.covers ? { covers: input.covers } : {}),
      ...(input.limit != null ? { limit: Math.round(input.limit), currency: currency! } : {}),
      recordedBy: by,
      recordedAt: new Date(now).toISOString(),
    };
    this.drivers.set(did, driver);
    return driver;
  }

  /** The policy they sent is not accepted, with a reason they are shown. The photograph is deleted: nothing rests on it. */
  refuseCover(did: string, reason: string, by?: string, now = Date.now()): FleetDriver {
    const driver = this.require(did);
    const sent = driver.cover?.sent;
    if (!sent) throw refused('INVALID_STATE', said('refuse.driver.nothingToRefuse'));
    const why = reason?.trim();
    if (!why) throw refused('REASON_REQUIRED', said('refuse.driver.refusalNeedsWhy'));
    this.media?.purgeByOwner(sent.copyRef, did);
    const { sent: _gone, ...kept } = driver.cover!;
    driver.cover = { ...kept, refused: { reason: why, at: new Date(now).toISOString(), ...(by ? { by } : {}) } };
    this.drivers.set(did, driver);
    return driver;
  }

  /** Their cover, proven: read off the policy they sent, and still running. Nothing otherwise — and nothing for a fleet's driver. */
  coverOf(did: string, now = Date.now()): CarrierCoverProof | undefined {
    const d = this.drivers.get(did);
    const c = d?.cover;
    if (!d || d.managerDid || !c?.copyRef || !c.expiresAt || paperLapsesAt(c.expiresAt) <= now) return undefined;
    return { ...(c.policy ? { policy: c.policy } : {}), expiresAt: c.expiresAt, ...(c.covers ? { covers: c.covers } : {}), ...(c.limit != null && c.currency ? { limit: c.limit, currency: c.currency } : {}), ...(c.recordedAt ? { checkedAt: c.recordedAt } : {}) };
  }

  setNudgeMinEarn(did: string, amount?: number): FleetDriver {
    const driver = this.require(did);
    if (amount != null && (!Number.isFinite(amount) || amount < 0 || amount > MAX_NUDGE_MIN_EARN)) {
      throw refused('INVALID_INPUT', said('refuse.driver.minimumRange', { max: MAX_NUDGE_MIN_EARN }));
    }
    // Zero and undefined are ONE state — no floor — rather than "a floor of nothing", which every load
    // clears anyway and which would leave two ways of saying the same thing.
    driver.nudgeMinEarn = amount != null && amount > 0 ? Math.round(amount * 100) / 100 : undefined;
    return driver;
  }

  /** 2026-11-13 — the helpers who work with this driver, 0 to 2 (unusual loads, U1). Zero is "works alone". */
  setHelpers(did: string, helpers: number): FleetDriver {
    const driver = this.require(did);
    if (!Number.isInteger(helpers) || helpers < 0 || helpers > MAX_HELPERS) throw refused('INVALID_INPUT', said('refuse.driver.helpersSay'), { field: 'helpers' });
    if (helpers) driver.helpers = helpers;
    else delete driver.helpers;
    this.drivers.set(did, driver);
    return driver;
  }

  /**
   * 2026-12-03 — "Loads near me" as the driver sets it, kept on their account: how far, 1 to MAX_WORK_RADIUS_KM, and the
   * least a load must pay. A least of 0, or none sent, is every load — one state, as their floor's is. Refused, it keeps
   * what it had.
   */
  setNear(did: string, radiusKm: number, minEarn?: number): FleetDriver {
    const driver = this.require(did);
    if (!Number.isInteger(radiusKm) || radiusKm < 1 || radiusKm > MAX_WORK_RADIUS_KM) {
      throw refused('INVALID_INPUT', said('refuse.fleet.pickDistance', { max: MAX_WORK_RADIUS_KM }), { field: 'radiusKm' });
    }
    if (minEarn != null && (!Number.isFinite(minEarn) || minEarn < 0 || minEarn > MAX_NUDGE_MIN_EARN)) {
      throw refused('INVALID_INPUT', said('refuse.driver.minimumRange', { max: MAX_NUDGE_MIN_EARN }), { field: 'minEarn' });
    }
    driver.near = { radiusKm, ...(minEarn != null && minEarn > 0 ? { minEarn: Math.round(minEarn * 100) / 100 } : {}) };
    this.drivers.set(did, driver);
    return driver;
  }

  list(filter: { managerDid?: string } = {}): FleetDriver[] {
    return [...this.drivers.values()].filter((d) => !filter.managerDid || d.managerDid === filter.managerDid);
  }

  // --- internals ---

  private activate(driver: FleetDriver, by: string): void {
    if (!driver.badgeId) {
      driver.badgeId = `DRV-${randomBytes(4).toString('hex').toUpperCase()}`;
      this.badges.set(driver.badgeId, driver.did);
    }
    driver.status = 'ACTIVE';
    void this.events.publish(GlosEvent.Pudo.DriverActivated, { did: driver.did, driverId: driver.driverId, badgeId: driver.badgeId, registry: driver.registry, by }, { source: 'pudo' }).catch(() => undefined);
  }

  private isExpired(iso?: string): boolean {
    if (!iso) return false;
    return new Date(iso).getTime() < Date.now();
  }

  private require(did: string): FleetDriver {
    const driver = this.drivers.get(did);
    if (!driver) throw refused('NOT_FOUND', said('refuse.driver.notFound', { did }));
    return driver;
  }
}
