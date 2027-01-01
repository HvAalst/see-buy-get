import { hashPhone } from '../../foundation/identity/phone';
import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { buildSiteTools, siteToolsView, type SiteToolsInput } from './site-tools';
import { currencyForJurisdiction } from '../../foundation/money/currency';
import { RestingAccounts } from '../../foundation/auth/resting-accounts';
import { refused } from './notice-words/refuse';
import { day as dayFigure, listOf, said, sayEnglish, type Said } from './notice-words/say';
import type { NoticeKey } from './notice-words/catalog';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { randomBytes } from 'crypto';
import { RegistrationPrints, type IdentityFields, type PrintField } from '../../foundation/identity/registration-prints';
import { DidService } from '../../foundation/did/did.service';
import { IdentityVault } from '../../foundation/data-firewall/identity-vault.service';
import { OperationalStore } from '../../foundation/data-firewall/operational-store.service';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { WalletService } from '../m1/wallet/wallet.service';
import { DEFAULT_BAG_BAYS, DEFAULT_PUDO_PRICE_PER_PARCEL, MAX_BAG_BAYS, MAX_CLOSED_BAG_ROOM, CLOSED_SOON_H, MIN_ANDROID_VERSION, MIN_DAY_HOURS, MIN_OPEN_DAYS, MIN_SLOTS, NETWORK_JURISDICTION } from './pudo.config';
import { creditLimitOf, lockThresholdOf, type Amounts } from './amounts';
import { EntityService } from '../../foundation/entity/entity.service';
import { PresenceService } from '../../foundation/presence/presence.service';
import { BooksService } from '../../foundation/books/books.service';
import { ACCOUNT_CODES } from '../../foundation/books/books.types';
import { Geocoder, GEOCODER, type PlacedFrom } from './geocoder';
import { countryOfSite, requireCountryCode } from './country';
import { MediaService } from './media.service';
import { fullDaysOf, hoursAsSet, longerOf, meetsHoursRule, shopClock } from './hours';
import type { LongerView } from './open-longer.types';
import { closureAt, closureCalledOff, closureOverlapping, closurePlanned, closureShortened, closuresForgotten, closuresKept, daySaid, lastDayOf, liveClosure, type ShopClosure } from './shop-closure';
import { locatedByOf } from './shop-set-up';
import { Agent, AgentRequirements, AgentStatus, GeoPoint, KycDocuments, ShelfConfig, SiteToolsView, WeeklyHours } from './pudo.types';
import { Equipment } from './cargo.types';
import { licenceDay, licenceStopped, requireLicenceDate, shopLicenceStanding, LICENCE_GRACE_DAYS, type ShopLicenceStanding } from './shop-licence';
import { codeSaid } from './notice-words/codes';
import { refuseBsn } from './id-numbers';
import { cityNamed } from './fact-days';
import { criminalRecordAsked, openLongerOn, recordDueAgain, recordKeepsWorking } from './country-checklist';
import { nameRefusedBack, renameChecked, renamedTo } from './former-names';
import { addressChangedFrom, assertPinAskable, SiteStop, SiteStopBook, stoppedAt, stopWhy, type SitePinAskedTold, type SiteStaffStep, type SiteStopShown } from './site-stop';

/**
 * WHAT THIS SHOP IS STUCK ON, as one short key — and the single definition of it.
 *
 * Used for two things that must never disagree: the stamp recording what the applicant was last told,
 * and the sweep deciding whether to tell them again. Two expressions of "the same gap" would mean a shop
 * nudged twice about one thing, or never nudged about a new one.
 *
 * Empty string = nothing to say, which is the honest answer for a shop that is simply live.
 */
export function signupGapOf(a: {
  status: AgentStatus;
  /** Only the refs are read — never `submittedAt` — so this takes the shape it actually needs rather
   *  than a whole KycDocuments, and a caller holding a partial record can ask the same question. */
  kyc?: { idCopyRef?: string; tradingLicenceRef?: string; shopPhotoRefs?: string[] };
  kycRejection?: { at: string };
}): string {
  if (a.status === 'APPROVED_UNFUNDED') return 'unfunded';
  if (a.status !== 'DRAFT') return '';
  // A rejection is keyed to its own text: a second look that fails for a NEW reason is news again.
  if (a.kycRejection) return `rejected:${a.kycRejection.at}`;
  const missing = [a.kyc?.idCopyRef ? null : 'id', a.kyc?.tradingLicenceRef ? null : 'licence', a.kyc?.shopPhotoRefs?.length ? null : 'photos'].filter(Boolean);
  return missing.length ? `missing:${missing.join(',')}` : '';
}

interface RegisterAgentInput {
  shopName: string;
  zone: string;
  country?: string; // ISO-3166 alpha-2; defaults to the deployment's home country

  location?: { lat: number; lng: number }; // map pin
  physicalAddress?: string; // typed address — one of pin/address is required
  landmark: string;
  /**
   * 2026-12-09 — said by a shop signing itself up; never by staff putting a shop on the network (the owner, S5), whose shop sets
   * them from its own sign-in. Absent, the shop starts with none, and both are held to a shop's least when it sends its papers.
   */
  openingHours?: WeeklyHours;
  shelf?: ShelfConfig;
  pricePerParcel?: number; // open-data handling fee (defaults if unset)
  fullName: string;
  nationalId: string;
  /** 2026-12-05 — the owner said `nationalId` is the number of a card or passport from another country (id-numbers.ts). */
  foreignDocument?: boolean;
  mobile: string;
  deviceImei: string;
  requirements: AgentRequirements;
  equipment?: Equipment[]; // S32c — declared load/unload equipment on hand (beyond manual)
}

/** A shop past joining: its licence is its own to renew, and staff's to record. */
const APPROVED: readonly AgentStatus[] = ['APPROVED_UNFUNDED', 'ACTIVE', 'LOCKED'];

/** Round 40 — what the counter is told when no new parcel can start here, and the one thing that ends it. */
export function licenceStopSaid(l: ShopLicenceStanding): Said {
  return l.expiresAt
    ? said('refuse.agent.licenceStoppedOn', { day: dayFigure(licenceDay(l.expiresAt), l.expiresAt), grace: LICENCE_GRACE_DAYS })
    : said('refuse.agent.licenceStoppedPassed', { grace: LICENCE_GRACE_DAYS });
}

/** The same sentences as before, with the field they name carried beside them for the app to act on. */
const SHOP_HELD: Record<Exclude<PrintField, 'licence'>, NoticeKey> = {
  nationalId: 'refuse.agent.heldNationalId',
  phone: 'refuse.agent.heldPhone',
  device: 'refuse.agent.heldDevice',
};

/**
 * AgentService (P-002, ↔ M1 UDIW Tiers 1–2 / M1-ONB). Manages the PUDO agent (Tier 2 shopkeeper)
 * lifecycle: DRAFT → KYC_PENDING → APPROVED_UNFUNDED → ACTIVE → LOCKED. Reuses the GLOS backbone — a
 * DID per agent (DidService), the Golden Record PII in the IdentityVault (never in the core), a
 * tier-2 entry in the Operational Core (so the agent graduates onto M1/M3 with no migration), and an
 * M1 wallet for the pre-paid balance. 'No money, no scan' lock is driven by the wallet balance.
 */
@Injectable()
export class AgentService {
  // Durable: the agent golden record (status, shelf, zone, wallet link). A signed-up agent — and the
  // wallet balance keyed to them — is meaningless after a restart if this record is gone.
  private readonly agents = new PersistentMap<string, Agent>('pudo-agents'); // keyed by DID
  /** Keyed identity/device prints for the DRAFT dedup check (18.5) — on disk, and no PII in them. */
  private readonly prints = new RegistrationPrints('shop');
  /**
   * 2026-12-09 — WHO OF SEEBUYGET STAFF STOPPED A SHOP, OR LET IT WORK AGAIN, when and why (the owner's S3): kept BESIDE the shop,
   * never on it, as a fleet's is — the record is the shop's own to read.
   */
  private readonly staffSteps = new SiteStopBook('pudo-shop-staff-steps');
  /**
   * 2026-12-09 — a hub's counter is a shop at the hub's own address (Agent.hubCounterOf): stopping the hub stops its counter's new
   * work too. MdpService says which hub is stopped (it is built after this one, so it registers the question).
   */
  private hubStopOf?: (mdpId: string) => { name: string; stop: SiteStop } | undefined;

  constructor(
    private readonly dids: DidService,
    private readonly vault: IdentityVault,
    private readonly core: OperationalStore,
    private readonly wallet: WalletService,
    private readonly events: EventBus,
    private readonly media: MediaService,
    private readonly entities: EntityService,
    private readonly presence: PresenceService,
    private readonly books: BooksService,
    @Inject(GEOCODER) private readonly geocoder: Geocoder,
    // Optional so the specs that build this by hand keep compiling: without it no shop is ever at rest.
    @Optional() private readonly rest?: RestingAccounts,
  ) {}

  /** Is this shop at rest — its owner muted their account? It is offered for nothing new, and leaves the public map. */
  isResting(did: string | undefined): boolean {
    return Boolean(this.rest?.isResting(did));
  }

  /**
   * A shop that signed up where the network is COMING (2026-10-25): checked ahead of the day its country opens, and
   * nobody's to find until then — not on the map, not in the town pages, not in the front page's counts. Only COMING:
   * a country lowered later keeps its shops on the map, for whoever is collecting what is on their shelves.
   */
  notOpenYet(agent: Agent): boolean {
    const country = this.countryOf(agent);
    // 2026-11-13 — and, in test mode, a shop not on the country's test list: it opens to it with everyone.
    return this.presence.resolve(country).level === 'coming' || this.presence.closedTo(country, agent.phoneHash);
  }

  /** 2026-11-13 — off the public map and lists: not open yet, or its country in test mode (testers see it where they are told to). */
  publicHidden(agent: Agent): boolean {
    return this.notOpenYet(agent) || this.presence.testing(this.countryOf(agent));
  }

  /** The sister this deployment's shops and hubs belong to — the fallback for pre-entity records. */
  homeEntityId(): string {
    return this.entities.requireForJurisdiction(NETWORK_JURISDICTION).entityId;
  }

  /** The country this shop stands in — declared at registration, this deployment's home for older records. */
  countryOf(agent: Agent): string {
    return countryOfSite(agent);
  }

  /**
   * 2026-12-17 — A SHOP'S OWN CLOCK (hours.ts shopClock): its country's only one, else the one its pin is clearly nearest; none where
   * neither can be said. Its hours AND the days of its planned closures are read on it (shop-closure.ts): a holiday from 24 December
   * starts at midnight on the shop's wall, not at midnight in UTC.
   */
  clockOf(agent: Agent, now: number = Date.now()): string | undefined {
    return shopClock(this.countryOf(agent), agent.location, now);
  }

  /**
   * The sister that contracts this shop — resolved from the country the shop is IN, not from the country
   * the deployment happens to run in. Those were the same answer while the network was one country and
   * are not the same question, which is what made a shop in Addis come out contracted to Nairobi.
   */
  /**
   * The sister that contracts this shop, or NOTHING where none does.
   *
   * For READS. Every path that moves money keeps asking , which refuses by name — the two
   * exist separately so that a list can render a shop we cannot bill without a question about money
   * taking the whole screen down.
   */
  entityIdOrNone(agent: Agent): string | undefined {
    return agent.entityId ?? this.entities.forJurisdiction(this.countryOf(agent))?.entityId;
  }

  /**
   * What this shop is charged for a parcel and paid for each step, in its company's own money (amounts.ts). A shop
   * that stands where no company of ours does is answered with what every company starts from: it holds no float
   * and is paid by whoever sold the shipment, so nothing here is ever measured against those figures — said in the
   * money of the country it stands in, never the network's (the owner, 2026-10-30: a Dutch sign-up shown shillings).
   */
  amountsOf(did: string): Amounts & { currency?: string } {
    const agent = this.require(did);
    const list = this.entities.amountsFor(this.entityIdOrNone(agent));
    return list.currency ? list : { ...list, currency: currencyForJurisdiction(this.countryOf(agent)) };
  }

  entityIdOf(agent: Agent): string {
    if (agent.entityId) return agent.entityId;
    // THE MONEY GATE, and the last line of defence rather than the first question. A shop can exist
    // where no sister does; what it cannot do is have money run through one. Asked of the presence
    // first so the refusal says what is true of that country rather than "no daughter company".
    const country = this.countryOf(agent);
    this.presence.require(country, 'holdFloat');
    return this.entities.requireForJurisdiction(country).entityId;
  }

  /** The agent-eligibility filter (18.1). Returns the list of unmet hard requirements. */
  unmetRequirements(input: { shelf: ShelfConfig; openingHours: WeeklyHours; requirements: AgentRequirements }): string[] {
    return this.unmetRequirementsSaid(input).map(sayEnglish);
  }

  /** unmetRequirements as phrases, each said in the reader's language: the English of each is the line it was. */
  unmetRequirementsSaid(input: { shelf: ShelfConfig; openingHours: WeeklyHours; requirements: AgentRequirements; country?: string }, opts: { shopSetsItsOwn?: boolean; hubCounter?: boolean } = {}): Said[] {
    const r = input.requirements;
    const fails: Said[] = [];
    // 2026-12-09 — `shopSetsItsOwn`: put on the network by staff, the shop has set neither yet (the owner, S5) — asked of it later.
    if (!opts.shopSetsItsOwn && (input.shelf.rows ?? 0) * (input.shelf.cols ?? 0) < MIN_SLOTS) fails.push(said('refuse.agent.unmet.slots', { n: MIN_SLOTS }));
    // 2026-12-15 — at least MIN_OPEN_DAYS days a week of at least MIN_DAY_HOURS hours each (E6), where a 10-hour average over the days it
    // opened was asked: a shop open one long day a week passed that.
    if (!opts.shopSetsItsOwn && !meetsHoursRule(input.openingHours)) fails.push(said('refuse.agent.unmet.hours', { days: MIN_OPEN_DAYS, hours: MIN_DAY_HOURS }));
    if ((r.androidVersion ?? 0) < MIN_ANDROID_VERSION) fails.push(said('refuse.agent.unmet.android', { n: MIN_ANDROID_VERSION }));
    if (!r.reliablePower) fails.push(said('refuse.agent.unmet.power'));
    if (!r.tradingLicence?.trim()) fails.push(said('refuse.agent.unmet.licence'));
    // 2026-12-15 — a clean criminal record, declared by the owner, only where the shop's country's law asks it of a shop (E5: one
    // function, country-checklist.ts); a hub's counter was asked it as its hub signed up, where the law asks it of a hub.
    if (!opts.hubCounter && criminalRecordAsked(countryOfSite(input), 'shop') && !r.criminalRecordClear) fails.push(said('refuse.agent.unmet.record'));
    return fails;
  }

  /**
   * Capture shop + identity, run the eligibility filter + dedup, mint a DID, vault the Golden Record → DRAFT.
   *
   * `opts.placedFromAddress` (2026-12-09, w2-shop): where the address search at the door (SbgController.register — the outside
   * geocoder where one is set) found the typed address. Not given, the offline gazetteer is asked here.
   */
  register(input: RegisterAgentInput, opts: PlacedFrom = {}): Agent {
    // WHICH COUNTRY, asked before anything else is spent on this application — and asked of the
    // PRESENCE rather than of the company register.
    //
    // This used to demand a sister company, which meant a country we had not incorporated in could hold
    // no shops at all: no matching, no custody, no proof, nothing. That is the binary the ladder exists
    // to break. A shop may now stand anywhere the network is allowed to take goods in, and whether its
    // money runs through a sister of ours is a SECOND question with its own answer.
    const country = requireCountryCode(input.country);
    // Signing up is taken where the network operates and where it is COMING (2026-10-25): the account and its papers ahead of the day it opens.
    if (!this.presence.can(country, 'signUp')) throw refused('FORBIDDEN', said('refuse.agent.signUpClosedShop', { country }));
    // 2026-11-13 — test mode: only a listed number signs a shop up there.
    this.presence.requireTester(country, input.mobile, said('refuse.presence.what.signingAShopUp'));
    // Undefined where we are matching only. Every money path asks for it by name and refuses there;
    // nothing else needs it.
    const entity = this.entities.forJurisdiction(country);

    // Location: a map pin AND/OR a physical address — at least one. Geocode the address if no pin.
    if (!input.location && !input.physicalAddress?.trim()) throw refused('ADDRESS_REQUIRED', said('refuse.agent.addressRequired'));
    // A map pin is exact; otherwise the place the address names. 2026-12-09 (w2-shop) — NEVER A STAND-IN POSITION: the
    // gazetteer's deterministic point for a name it does not know was kept as the shop's place, and drawn on every map as if
    // somebody had said it. An address that finds no place is refused here, and says so, before anything is written (the
    // common practice of address validation at entry); the shop drops its own pin once it signs in.
    const locatedBy: 'pin' | 'address' = input.location ? 'pin' : 'address';
    // 2026-12-09 (w6-hub) — where its typed address places it, kept beside a pin of its own so staff see how far apart the two are
    // (shop-set-up.ts pinFromAddressKm). With a pin, an address that finds no place refuses nothing: the pin is where the shop is.
    const typed = input.physicalAddress?.trim();
    const addressPlace = input.location ? (opts.placedFromAddress ?? (typed ? this.placeOfAddressMaybe(typed, country) : undefined)) : (opts.placedFromAddress ?? this.placeOfAddress(typed!, country));
    const location = input.location ?? addressPlace!;
    // 2026-12-09 (w6-hub round 2) — how precisely: as the door's search graded it; the offline gazetteer asked here is a town's middle.
    const foundTo: 'street' | 'town' = opts.placedFromAddress ? (opts.addressFoundTo ?? 'town') : 'town';

    // Eligibility filter (18.1) — block ineligible applicants up front. 2026-12-09 — a shop put on the network by staff comes with
    // no hours and no shelf (the owner, S5): those two are its own to set, and are held to a shop's least when it sends its papers.
    // 2026-12-17 — the hours as a public page shows them day by day: seven days, HH:MM, each closing after it opens (hours.ts hoursAsSet).
    const openingHours: WeeklyHours = input.openingHours ? hoursAsSet(input.openingHours) : {};
    const shelf: ShelfConfig = input.shelf ?? { rows: 0, cols: 0 };
    const unmet = this.unmetRequirementsSaid({ openingHours, shelf, requirements: input.requirements, country }, { shopSetsItsOwn: !input.openingHours && !input.shelf });
    if (unmet.length) throw refused('REQUIREMENTS_NOT_MET', said('refuse.agent.requirementsNotMet', { unmet: listOf(unmet, '; ') }));
    // 2026-12-05 — a number a country's law keeps out (a Dutch BSN) is refused before it is fingerprinted or kept.
    refuseBsn(country, input.nationalId, { field: 'nationalId', foreignDocument: input.foreignDocument });

    // Dedup check (18.5 DRAFT) — one national ID, one mobile, one device across the network.
    const identity: IdentityFields = [
      ['nationalId', input.nationalId],
      ['phone', input.mobile],
      ['device', input.deviceImei],
    ];
    const held = this.prints.taken(identity);
    if (held) throw refused('DUPLICATE', said(SHOP_HELD[held as Exclude<PrintField, 'licence'>]), { field: held, register: 'shop' });

    const did = this.dids.generate(`pudo:${input.mobile}`, { role: 'pudo-agent' }).id;
    const { vaultRef } = this.vault.store({ fullName: input.fullName, governmentId: input.nationalId, phone: input.mobile }, { region: 'local' });
    this.core.upsert({ did, vaultRef, tier: 2, status: 'pending', capabilities: ['pudo-agent'], metadata: { zone: input.zone } });
    this.prints.claim(identity, did);

    const agent: Agent = {
      agentId: `agt_${randomBytes(8).toString('hex')}`,
      did,
      vaultRef,
      phoneHash: hashPhone(input.mobile),
      shopName: input.shopName,
      zone: input.zone,
      // Where the shop IS, and the sister that follows from it. These are one decision written twice on
      // purpose: the country is the durable fact (a border is drawn from it), the entity is who invoices.
      country,
      ...(entity ? { entityId: entity.entityId } : {}),
      location,
      locatedBy,
      ...(addressPlace ? { addressPlace: { lat: addressPlace.lat, lng: addressPlace.lng }, addressFoundTo: foundTo } : {}),
      physicalAddress: input.physicalAddress?.trim() || undefined,
      landmark: input.landmark,
      openState: 'open',
      openingHours,
      shelf,
      pricePerParcel: input.pricePerParcel ?? DEFAULT_PUDO_PRICE_PER_PARCEL,
      // S32c: every shop can do manual handling; a well-equipped PUDO declares more (a pallet jack, a
      // forklift) so it can be a dedicated-freight origin/destination without a handling gap.
      equipment: [...new Set<Equipment>(['MAN', ...(input.equipment ?? [])])],
      deviceImei: input.deviceImei,
      requirements: input.requirements,
      equipmentDepositPaid: false,
      status: 'DRAFT',
      lastPingAt: new Date().toISOString(),
      createdAt: new Date().toISOString(),
    };
    this.agents.set(did, agent);
    // Tell them what is still needed while they are still holding the phone. Fire-and-forget like every
    // other publish here: a notification that fails must never fail a registration.
    void this.events
      .publish(GlosEvent.Pudo.AgentRegistered, { did, agentId: agent.agentId, shopName: agent.shopName }, { source: 'pudo' })
      .catch(() => undefined);
    return agent;
  }

  /**
   * 2026-11-09 — A HUB'S COUNTER (the owner: "Sort and hand out"; "Shop app at the hub"): a shop at the hub's own address,
   * approved on the hub's papers — no second check — and worked in the Shop app with every rule a shop keeps. Its shelf,
   * its fee and its hours are the hub owner's word; its float, like any shop's. Its name is the hub's.
   */
  openHubCounter(
    hub: {
      mdpId: string;
      name: string;
      country: string;
      zone: string;
      location: GeoPoint;
      address?: string;
      papers?: { licenceRef: string; photoRefs: string[]; submittedAt: string };
      locatedBy?: 'pin' | 'address';
      addressPlace?: GeoPoint;
      addressFoundTo?: 'street' | 'town';
      /** 2026-12-15 — its owner declared a clean criminal record as the hub signed up, where its country's law asks it of a hub (E5). */
      criminalRecordDeclared?: boolean;
    },
    input: { shelf: ShelfConfig; openingHours: WeeklyHours; pricePerParcel: number },
    by: string,
    now: number = Date.now(),
  ): Agent {
    if (!this.presence.can(hub.country, 'signUp')) throw refused('FORBIDDEN', said('refuse.agent.signUpClosedCounter', { country: hub.country }));
    if (!(input.pricePerParcel >= 0)) throw refused('AMOUNT_INVALID', said('refuse.agent.counterPriceBelowNothing'));
    // A counter is a shop: its shelf and its hours are held to a shop's least. The rest of a shop's checks were the hub's.
    const requirements: AgentRequirements = { androidVersion: MIN_ANDROID_VERSION, reliablePower: true, tradingLicence: `hub ${hub.mdpId}`, criminalRecordClear: Boolean(hub.criminalRecordDeclared) };
    const unmet = this.unmetRequirementsSaid({ shelf: input.shelf, openingHours: input.openingHours, requirements, country: hub.country }, { hubCounter: true });
    if (unmet.length) throw refused('REQUIREMENTS_NOT_MET', said('refuse.agent.counterNeeds', { unmet: listOf(unmet, '; ') }));
    const entity = this.entities.forJurisdiction(hub.country);
    const did = this.dids.generate(`pudo:hub:${hub.mdpId}`, { role: 'pudo-agent' }).id;
    const { vaultRef } = this.vault.store({ fullName: hub.name }, { region: 'local' });
    this.core.upsert({ did, vaultRef, tier: 2, status: 'active', capabilities: ['pudo-agent'], metadata: { zone: hub.zone, hubCounterOf: hub.mdpId, by } });
    const at = new Date(now).toISOString();
    const agent: Agent = {
      agentId: `agt_${randomBytes(8).toString('hex')}`,
      did,
      vaultRef,
      shopName: hub.name,
      zone: hub.zone,
      country: hub.country,
      ...(entity ? { entityId: entity.entityId } : {}),
      location: { ...hub.location },
      // 2026-12-10 (w6-hub round 3) — it stands where its hub stands, and is placed as its hub is: by the hub's own pin, or — a hub that
      // signed itself up without one — where the hub's address placed it, kept beside it so staff measure the one against the other.
      locatedBy: hub.locatedBy === 'address' ? 'address' : 'pin',
      ...(hub.addressPlace ? { addressPlace: { lat: hub.addressPlace.lat, lng: hub.addressPlace.lng }, addressFoundTo: hub.addressFoundTo ?? 'town' } : {}),
      ...(hub.address ? { physicalAddress: hub.address } : {}),
      landmark: hub.address || hub.name,
      openState: 'open',
      openingHours: input.openingHours,
      shelf: input.shelf,
      pricePerParcel: Math.round(input.pricePerParcel * 100) / 100,
      equipment: ['MAN'],
      deviceImei: `hub:${hub.mdpId}`,
      requirements,
      // Its papers are the hub's, checked when the hub was approved.
      kyc: { tradingLicenceRef: hub.papers?.licenceRef ?? `hub ${hub.mdpId}`, shopPhotoRefs: [...(hub.papers?.photoRefs ?? [])], submittedAt: hub.papers?.submittedAt ?? at } as KycDocuments,
      equipmentDepositPaid: false,
      status: 'APPROVED_UNFUNDED',
      hubCounterOf: hub.mdpId,
      lastPingAt: at,
      createdAt: at,
    };
    this.wallet.provision(did, { jurisdiction: 'US' });
    this.agents.set(did, agent);
    // Where we hold no money for it, there is no float to fund: it opens at once, as an approved shop there does.
    return this.balance(did) === null ? this.refreshLock(did) : agent;
  }

  /** 2026-11-09 — its hub sorts only again: the counter closes, its shelf's buyers told as when any shop closes. */
  stopHubCounter(did: string): Agent {
    const agent = this.require(did);
    agent.counterStopped = true;
    this.agents.set(did, agent);
    return this.setAvailability(did, false);
  }

  /** 2026-11-09 — its hub hands out again: the counter opens. */
  reopenHubCounter(did: string): Agent {
    const agent = this.require(did);
    delete agent.counterStopped;
    this.agents.set(did, agent);
    return this.setAvailability(did, true);
  }

  /** Upload KYC documents (ID copy, trading licence, shop photos) → KYC_PENDING (18.5). */
  submitKyc(did: string, documents: { idCopyRef: string; tradingLicenceRef: string; shopPhotoRefs: string[] }): Agent {
    const agent = this.require(did);
    if (agent.status !== 'DRAFT') throw refused('INVALID_STATE', said('refuse.agent.notDraft', { status: codeSaid('agent', agent.status) }));
    if (!documents.idCopyRef || !documents.tradingLicenceRef || !(documents.shopPhotoRefs?.length > 0)) {
      throw refused('KYC_INCOMPLETE', said('refuse.agent.kycRequires'));
    }
    // 2026-12-09 — a shop put on the network by staff set its own hours and shelf after signing in (the owner, S5): held to a
    // shop's least here, while the shop holds the phone, rather than first at staff's approval (which asks again).
    const unmet = this.unmetRequirementsSaid(agent);
    if (unmet.length) throw refused('REQUIREMENTS_NOT_MET', said('refuse.agent.requirementsNotMet', { unmet: listOf(unmet, '; ') }));
    agent.kyc = { idCopyRef: documents.idCopyRef, tradingLicenceRef: documents.tradingLicenceRef, shopPhotoRefs: documents.shopPhotoRefs, submittedAt: new Date().toISOString() } as KycDocuments;
    const sent = this.transition(agent, 'KYC_PENDING');
    // 2026-12-09 (w6-hub round 2) — still where its address placed it: told now, while it waits, that approval waits for its own pin,
    // with the pin one tap away (the notice opens it). Its papers are taken all the same: a place found from its address is real.
    if (locatedByOf(sent) !== 'pin') {
      void this.events.publish(GlosEvent.Pudo.SitePinAsked, { kind: 'shop', did } satisfies SitePinAskedTold, { source: 'pudo' }).catch(() => undefined);
    }
    return sent;
  }

  /**
   * Vetting decision (18.5): approve → APPROVED_UNFUNDED (+ wallet); reject → DRAFT. Requirements + docs re-checked.
   *
   * A REJECTION CARRIES A REASON, and it is not optional — the same rule the claims queue already obeys,
   * for the same reason: the applicant is shown it. Without one, a rejection sent a shop back to DRAFT
   * silently, where it was indistinguishable from a shop that had never sent anything, and the person who
   * had to fix it was told neither that a decision had been made nor what was wrong with what they sent.
   *
   * The documents are CLEARED on a rejection. They have to be: `unfinished()` reads the papers to work out
   * what is missing, so refs left behind on a rejected record made the chase list report nothing missing
   * for a shop that could not proceed — and the shop would have had no way to replace a rejected licence,
   * because `submitKyc` only accepts a full set and only from DRAFT.
   *
   * Round 40 — AN APPROVAL NOTES THE DATE THE TRADING LICENCE RUNS TO (the user: "Expiry, notice, grace"), read off the
   * licence the shop sent. Without it the shop is not approved: a licence with no date cannot lapse, and the rule that
   * stops a shop trading on a lapsed one would apply to nobody.
   */
  decideKyc(did: string, approve: boolean, by?: string, reason?: string, licenceExpiresAt?: string, now: number = Date.now()): Agent {
    const agent = this.require(did);
    if (agent.status !== 'KYC_PENDING') throw refused('INVALID_STATE', said('refuse.agent.notKycPending', { status: codeSaid('agent', agent.status) }));
    if (!approve) {
      const why = reason?.trim();
      if (!why) throw refused('REASON_REQUIRED', said('refuse.agent.rejectionNeedsWhy'));
      agent.kycRejection = { reason: why, at: new Date().toISOString(), ...(by ? { by } : {}) };
      // The owner's ID photo goes with the decision (the owner, 2026-11-01: "People's ID photos only" — as a driver's since 2026-10-30); they send their papers again.
      this.media.dropCheckedPaper(agent.kyc?.idCopyRef);
      // 2026-12-14 — and so do the licence and the photos of its front (data minimisation): nothing was decided on them, they are
      // dropped from the record, and kept nowhere. A licence already on the shop's record, from an earlier approval, stays.
      for (const ref of [agent.kyc?.tradingLicenceRef, ...(agent.kyc?.shopPhotoRefs ?? [])]) if (ref && ref !== agent.licence?.copyRef) this.media.dropRefusedPaper(ref);
      agent.kyc = undefined;
      const rejected = this.transition(agent, 'DRAFT');
      void this.events
        .publish(GlosEvent.Pudo.AgentKycRejected, { did, agentId: agent.agentId, shopName: agent.shopName, reason: why }, { source: 'pudo' })
        .catch(() => undefined);
      return rejected;
    }
    // Round 40 — the licence's date, asked before anything about the shop is written.
    const expiresAt = requireLicenceDate(licenceExpiresAt, now);
    if (!agent.kyc) throw refused('KYC_INCOMPLETE', said('refuse.agent.approveKycMissing'));
    const unmet = this.unmetRequirementsSaid(agent);
    if (unmet.length) throw refused('APPROVAL_BLOCKED', said('refuse.agent.approveBlocked', { unmet: listOf(unmet, '; ') }));
    // 2026-12-09 (w2-shop) — A PICK-UP POINT GOES LIVE ON ITS EXACT PLACE: receivers and drivers are sent to it. Papers may be sent
    // at any time (a place found from its address is a real place, only approximate); approval waits for the shop's own pin — the
    // common practice of a geocoded position confirmed before it is published. Asked before anything about the shop is written.
    if (locatedByOf(agent) !== 'pin') throw refused('APPROVAL_BLOCKED', said('refuse.agent.approveNeedsPin'), { field: 'location' });
    // Approved: the old refusal stops being the news. Kept nowhere, because a shop that got in does not
    // carry a note saying it once did not. (2026-12-09: cleared after the last refusal, so a blocked approval writes nothing.)
    agent.kycRejection = undefined;
    agent.licence = { expiresAt, ...(agent.kyc.tradingLicenceRef ? { copyRef: agent.kyc.tradingLicenceRef } : {}), ...(by ? { recordedBy: by } : {}), recordedAt: new Date(now).toISOString() };
    this.wallet.provision(did, { jurisdiction: 'US' });
    this.core.upsert({ did, vaultRef: agent.vaultRef, tier: 2, status: 'active', capabilities: ['pudo-agent'], metadata: { zone: agent.zone, by } });
    this.transition(agent, 'APPROVED_UNFUNDED');
    // Approved: the owner's ID photo is deleted now (the owner, 2026-11-01: "People's ID photos only" — as a driver's since 2026-10-30); the trading licence and the shop's photos are the shop's
    // record and are kept.
    this.media.dropCheckedPaper(agent.kyc.idCopyRef);
    agent.kyc = { ...agent.kyc, idCopyRef: undefined, idPhotoDeletedAt: new Date(now).toISOString() };
    this.agents.set(did, agent);
    // A shop we hold no money for has no float to fund, so "unfunded" is not a step it can ever leave —
    // found by driving it: a shop in a matching-only country was approved and then stuck forever. Only
    // that shop is re-derived here; a shop with a float still waits for its first top-up, as before.
    return this.balance(did) === null ? this.refreshLock(did) : agent;
  }

  /** Record the $50 refundable equipment/starter-kit deposit (18.3). */
  recordDeposit(did: string): Agent {
    const agent = this.require(did);
    agent.equipmentDepositPaid = true;
    return agent;
  }

  /** Agents awaiting a KYC decision (the operator review queue). */
  kycQueue(): Agent[] {
    return [...this.agents.values()].filter((a) => a.status === 'KYC_PENDING');
  }

  /**
   * 2026-12-14 — THE PAPERS A SHOP SENT, WHILE THEY WAIT FOR STAFF: its trading licence, its owner's ID and the photos of its
   * front, in that order, as a hub's papers are shown. Staff who check papers read them on the shop's row before they decide
   * (the help tells the shop they do). Nothing once they have decided: the owner's ID photo is deleted with the decision.
   */
  papersAwaitingDecision(did: string): string[] {
    const agent = this.require(did);
    if (agent.status !== 'KYC_PENDING' || !agent.kyc) return [];
    return [agent.kyc.tradingLicenceRef, agent.kyc.idCopyRef, ...(agent.kyc.shopPhotoRefs ?? [])].filter((x): x is string => Boolean(x));
  }

  /**
   * Shops that started joining and stopped — and are waiting on THEMSELVES, not on us.
   *
   * The KYC queue above is a decision list: everything in it needs network staff to say yes or no. These
   * do not, which is exactly why nobody was looking at them: a shop sits in DRAFT because its owner
   * never sent their documents, and one sits APPROVED_UNFUNDED because they never put money in the
   * float. Neither ever appeared anywhere except as a grey word in a table, and the oldest of them had
   * been stuck for a month.
   *
   * For a network that grows by shops joining, this is the most valuable list in the console: every row
   * is somebody who wanted in and hit something. It is a CHASE list, not a queue — which is why it is a
   * separate call rather than more rows in the one that carries a badge.
   */
  unfinished(): Array<{
    did: string;
    shopName: string;
    zone: string;
    status: string;
    since: string;
    /** Why they are stuck — the thing to say when somebody rings them. */
    reason: 'needs-documents' | 'needs-first-top-up' | 'was-rejected';
    /** For a DRAFT shop, which documents are actually missing. Empty for an unfunded one. */
    missing: string[];
    /** Why we said no, on a shop that was rejected rather than one that never sent anything. */
    rejectedWhy?: string;
    /** Whether the applicant has been told about the state they are in. A row that says NO here is the
     *  loose end itself: somebody is waiting on us to have already spoken. */
    told: boolean;
  }> {
    return [...this.agents.values()]
      .filter((a) => a.status === 'DRAFT' || a.status === 'APPROVED_UNFUNDED')
      .map((a) => {
        // A shop we REJECTED is not a shop that never sent anything, and the chase list must not read the
        // two as one row: what you say on the phone is different, and only one of them is our own doing.
        const reason = a.status !== 'DRAFT' ? ('needs-first-top-up' as const) : a.kycRejection ? ('was-rejected' as const) : ('needs-documents' as const);
        return {
          did: a.did,
          shopName: a.shopName,
          zone: a.zone,
          status: a.status,
          since: a.createdAt,
          reason,
          missing:
            a.status === 'DRAFT'
              ? [
                  a.kyc?.idCopyRef ? null : 'id',
                  a.kyc?.tradingLicenceRef ? null : 'licence',
                  a.kyc?.shopPhotoRefs?.length ? null : 'photos',
                ].filter((x): x is string => Boolean(x))
              : [],
          ...(a.kycRejection ? { rejectedWhy: a.kycRejection.reason } : {}),
          told: Boolean(a.signupNudgedFor) && a.signupNudgedFor === signupGapOf(a),
        };
      })
      // Longest stuck first: the shop that signed up a month ago and never came back is the one nobody
      // has called, and the one most likely to be gone for good.
      .sort((a, b) => a.since.localeCompare(b.since));
  }

  /** Recompute the lock state from the wallet balance (called after every wallet movement). */
  refreshLock(did: string): Agent {
    const agent = this.require(did);
    // Lock on what the shop can actually SPEND — its float plus the trade-credit line — not on the float
    // alone. An empty till with credit left is a shop that can still serve the customer in front of it;
    // the shutter comes down at the end of the line, which is where 'no money, no scan' now bites.
    // A shop with no money rail has no float to lock ON: it never scans against a balance, so the
    // shutter this computes has nothing to fall on. Left exactly as it stands.
    const float = this.balance(did);
    if (float === null) {
      // NO FLOAT, NOT AN EMPTY ONE. 'No money, no scan' guards money of ours at the counter; where none can
      // move (the carrier's promise, or work a sister buys) there is nothing to fund, so an approved shop is
      // active. It still cannot take cash — the take-in door refuses that by country, not by balance.
      if (agent.status === 'APPROVED_UNFUNDED' || agent.status === 'LOCKED') {
        this.transition(agent, 'ACTIVE');
        void this.events.publish(GlosEvent.Pudo.AgentActivated, { did, agentId: agent.agentId }, { source: 'pudo' }).catch(() => undefined);
      }
      return agent;
    }
    // Both follow the price of a parcel at THIS shop's company: the credit line is a number of parcels, and the float
    // that opens the counter is the price of one.
    const list = this.amountsOf(did);
    const balance = float + creditLimitOf(list);
    const threshold = lockThresholdOf(list);
    if ((agent.status === 'APPROVED_UNFUNDED' || agent.status === 'LOCKED') && balance >= threshold) {
      this.transition(agent, 'ACTIVE');
      void this.events.publish(GlosEvent.Pudo.AgentActivated, { did, agentId: agent.agentId }, { source: 'pudo' }).catch(() => undefined);
    } else if (agent.status === 'ACTIVE' && balance < threshold) {
      this.transition(agent, 'LOCKED');
      void this.events.publish(GlosEvent.Pudo.AgentLocked, { did, agentId: agent.agentId, balance }, { source: 'pudo' }).catch(() => undefined);
    }
    return agent;
  }

  /** 'No money, no scan' gate for accepting parcels (UDIW-043 light). */
  canScan(did: string): boolean {
    const agent = this.require(did);
    // A shop approved before a float-less shop could activate is still sitting in APPROVED_UNFUNDED, and no
    // money movement will ever reach it to re-derive that. Asked where the gate is asked, it moves on.
    if (agent.status !== 'ACTIVE' && this.balance(did) === null) this.refreshLock(did);
    return this.require(did).status === 'ACTIVE';
  }

  ping(did: string): Agent {
    const agent = this.require(did);
    agent.lastPingAt = new Date().toISOString();
    return agent;
  }

  /** Agent marks the shop open or temporarily closed (Risk #30 mitigation). */
  setAvailability(did: string, open: boolean): Agent {
    const agent = this.require(did);
    // 2026-11-09 — a hub's counter whose hub sorts only: opened again from the Hub app, never from the counter.
    if (open && agent.counterStopped) throw refused('INVALID_STATE', said('refuse.agent.counterSortsOnly', { shop: agent.shopName }));
    const was = agent.openState;
    agent.openState = open ? 'open' : 'closed';
    // 2026-11-09 — when it closed, kept: opening again gives the time it was closed back to the buyers of its shelf (Q2).
    const closedSince = agent.closedAt;
    if (!open && was !== 'closed') agent.closedAt = new Date().toISOString();
    if (open) delete agent.closedAt;
    this.agents.set(did, agent); // mutated in place — re-stored so the record is kept (it was not, before)
    // 2026-11-06 — closed now: its parcels on the way are offered other shops near it at once (the owner: "ask straight
    // away, less risk") — ShopChoiceService, registered: it is above this.
    if (!open && was !== 'closed') {
      try {
        this.onClose?.(did);
      } catch (err) {
        Logger.warn(`after ${did} closed: ${(err as Error).message}`, AgentService.name);
      }
    }
    // 2026-11-09 — open again: its shelf's buyers given the time back, and the questions about its parcels withdrawn (Q2, Q3).
    if (open && was === 'closed') {
      try {
        this.onOpen?.(did, closedSince);
      } catch (err) {
        Logger.warn(`after ${did} opened: ${(err as Error).message}`, AgentService.name);
      }
    }
    return agent;
  }

  private onClose?: (did: string) => void;
  private onOpen?: (did: string, closedSince?: string) => void;

  registerOnClose(fn: (did: string) => void): void {
    this.onClose = fn;
  }

  registerOnOpen(fn: (did: string, closedSince?: string) => void): void {
    this.onOpen = fn;
  }

  /**
   * Update the weekly opening schedule. 2026-12-15 — TO STAY, AS TO JOIN (the owner, E6: "it should not drop below it"): once approved,
   * hours with fewer than MIN_OPEN_DAYS days of MIN_DAY_HOURS are refused before anything is written, saying how many such days these
   * have and what to do — a holiday is a planned closure, not shorter hours. Before approval any hours are kept: the shop is shown what
   * is still to set (shop-set-up.ts), and its papers wait for it.
   */
  setHours(did: string, asked: WeeklyHours): Agent {
    const agent = this.require(did);
    // 2026-12-17 — seven days, HH:MM, each closing after it opens: a public page shows them day by day (hours.ts hoursAsSet).
    const openingHours = hoursAsSet(asked);
    if (APPROVED.includes(agent.status) && !meetsHoursRule(openingHours)) {
      const days = fullDaysOf(openingHours);
      throw refused('REQUIREMENTS_NOT_MET', said('refuse.agent.hoursBelowRule', { days: MIN_OPEN_DAYS, hours: MIN_DAY_HOURS, has: days, more: MIN_OPEN_DAYS - days }), { field: 'openingHours', fullDays: days });
    }
    agent.openingHours = openingHours;
    // Its hours meet the rule again: what it was told of hours below it is let go.
    if (meetsHoursRule(openingHours)) delete agent.hoursShortToldFor;
    this.agents.set(did, agent); // mutated in place — re-stored so the record is kept
    return agent;
  }

  /* --- 2026-12-24 — open longer today (open-longer.ts) --- */

  /**
   * What the shop may say about today's closing time, and what it said: the later times still on offer, on its own clock. Nothing
   * where its country turned this off, where it is closed for now by its own switch (that has no hour to move), or where today has
   * no closing time to move (hours.ts longerOf).
   */
  longerOf(agent: Agent, now: number = Date.now()): LongerView | undefined {
    if (!openLongerOn(this.countryOf(agent)) || agent.openState !== 'open') return undefined;
    return longerOf(agent, this.clockOf(agent, now), now);
  }

  /**
   * THE SHOP STAYS OPEN LONGER TODAY, by one of the steps on offer — or closes at its usual time again (`minutes` 0, never refused).
   * Refused before anything is written: where its country turned this off, and where that step is not on offer now. Today only: the
   * record names its day, and tomorrow the week's hours count again by themselves.
   */
  openLonger(did: string, minutes: number, now: number = Date.now()): Agent {
    const agent = this.require(did);
    if (!minutes) {
      if (agent.openLonger) {
        delete agent.openLonger;
        this.agents.set(did, agent);
      }
      return agent;
    }
    if (!openLongerOn(this.countryOf(agent))) throw refused('INVALID_STATE', said('refuse.openLonger.notHere'));
    const view = this.longerOf(agent, now);
    const choice = view?.choices.find((c) => c.minutes === minutes);
    if (!view || !choice) throw refused('INVALID_STATE', said('refuse.openLonger.nothingToMove'), { field: 'minutes' });
    agent.openLonger = { day: view.day, until: choice.until, at: new Date(now).toISOString() };
    this.agents.set(did, agent);
    return agent;
  }

  /* --- 2026-12-15 — closures a shop plans (a holiday; the owner, E6; shop-closure.ts) --- */

  private onClosure?: (did: string, closure: ShopClosure, how: 'planned' | 'shortened' | 'calledOff', before?: ShopClosure) => void;

  /** ShopHoursService is told of each closure planned, shortened or called off: it tells the receivers of the shelf. */
  registerOnClosure(fn: (did: string, closure: ShopClosure, how: 'planned' | 'shortened' | 'calledOff', before?: ShopClosure) => void): void {
    this.onClosure = fn;
  }

  private closureTold(did: string, closure: ShopClosure, how: 'planned' | 'shortened' | 'calledOff', before?: ShopClosure): void {
    try {
      this.onClosure?.(did, closure, how, before);
    } catch (err) {
      Logger.warn(`after a closure of ${did} was ${how}: ${(err as Error).message}`, AgentService.name);
    }
  }

  /** Its closures as kept: every one not over, and those over or called off within CLOSURE_KEPT_DAYS. */
  closuresOf(did: string, now: number = Date.now()): ShopClosure[] {
    const agent = this.require(did);
    return closuresKept(agent.closures, now, this.clockOf(agent, now));
  }

  /**
   * THE SHOP PLANS A CLOSURE (from its Shop app): its first and last day, and why if it wishes. Refused before anything is written by
   * the rules of shop-closure.ts; a shop not yet approved has nothing to close. Planned at short notice it is taken all the same, marked.
   */
  planClosure(did: string, input: { from?: unknown; to?: unknown; reason?: unknown }, now: number = Date.now()): ShopClosure {
    const agent = this.require(did);
    if (!APPROVED.includes(agent.status)) throw refused('INVALID_STATE', said('refuse.closure.notApprovedYet'));
    // 2026-12-16 (E11) — with the days of the closures forgotten, so the year's limit counts them (shop-closure.ts closuresForgotten).
    const zone = this.clockOf(agent, now);
    const { kept, taken } = closuresForgotten(agent.closures, agent.closureDaysTaken, now, zone);
    const closure = closurePlanned(kept, input, now, taken, zone);
    agent.closures = [...kept, closure].sort((x, y) => x.from.localeCompare(y.from));
    if (taken) agent.closureDaysTaken = taken;
    else delete agent.closureDaysTaken;
    this.agents.set(did, agent);
    this.closureTold(did, closure, 'planned');
    return closure;
  }

  /** ITS LAST DAY BROUGHT FORWARD (shop-closure.ts closureShortened). */
  shortenClosure(did: string, closureId: string, to: unknown, now: number = Date.now()): ShopClosure {
    const agent = this.require(did);
    const zone = this.clockOf(agent, now);
    const before = liveClosure(agent.closures, closureId, now, zone);
    const after = closureShortened(before, to, now, zone);
    agent.closures = (agent.closures ?? []).map((c) => (c.closureId === closureId ? after : c));
    this.agents.set(did, agent);
    this.closureTold(did, after, 'shortened', before);
    return after;
  }

  /** CALLED OFF: before its first day it closes nothing; during it, the shop opens again now. */
  callOffClosure(did: string, closureId: string, now: number = Date.now()): ShopClosure {
    const agent = this.require(did);
    const zone = this.clockOf(agent, now);
    const before = liveClosure(agent.closures, closureId, now, zone);
    const after = closureCalledOff(before, now, zone);
    agent.closures = (agent.closures ?? []).map((c) => (c.closureId === closureId ? after : c));
    this.agents.set(did, agent);
    this.closureTold(did, after, 'calledOff', before);
    return after;
  }

  /** ShopHoursService: the days of an ended closure were given back to the receivers of its shelf. */
  noteClosureTimeGiven(did: string, closureId: string, now: number = Date.now()): void {
    const agent = this.agents.get(did);
    if (!agent?.closures) return;
    agent.closures = agent.closures.map((c) => (c.closureId === closureId ? { ...c, timeGivenAt: new Date(now).toISOString() } : c));
    this.agents.set(did, agent);
  }

  /**
   * A closure over or called off CLOSURE_KEPT_DAYS ago is forgotten, its reason with it (Your data). Answers how many were. 2026-12-16
   * (E11) — its closed days stay counted for their year (closureDaysTaken), and a year over is forgotten too.
   */
  forgetOldClosures(now: number = Date.now()): number {
    let gone = 0;
    for (const agent of this.agents.values()) {
      if (!agent.closures?.length && !agent.closureDaysTaken) continue;
      const { kept, taken } = closuresForgotten(agent.closures, agent.closureDaysTaken, now, this.clockOf(agent, now));
      const sameTaken = JSON.stringify(taken ?? null) === JSON.stringify(agent.closureDaysTaken ?? null);
      if (kept.length === (agent.closures?.length ?? 0) && sameTaken) continue;
      gone += (agent.closures?.length ?? 0) - kept.length;
      if (kept.length) agent.closures = kept;
      else delete agent.closures;
      if (taken) agent.closureDaysTaken = taken;
      else delete agent.closureDaysTaken;
      this.agents.set(agent.did, agent);
    }
    return gone;
  }

  /** The closure this shop planned covering an instant, where one does. */
  closureAtTime(agent: Agent | undefined, t: number = Date.now()): ShopClosure | undefined {
    return agent ? closureAt(agent.closures, t, this.clockOf(agent, t)) : undefined;
  }

  /** A closure covering any moment between two instants, where one does. */
  closureBetween(agent: Agent | undefined, from: number, to: number): ShopClosure | undefined {
    return agent ? closureOverlapping(agent.closures, from, to, this.clockOf(agent, from)) : undefined;
  }

  /**
   * CLOSED NOW, whichever way: it said "Close for now", or a closure it planned covers this moment. Its shelf's free days do not run
   * out, nobody is reminded to come, and drivers are not sent to hand anything over there.
   */
  closedNow(did: string | undefined, now: number = Date.now()): boolean {
    const agent = did ? this.agents.get(did) : undefined;
    return Boolean(agent && (agent.openState === 'closed' || closureAt(agent.closures, now, this.clockOf(agent, now))));
  }

  /** Not offered for a new parcel: closed, by its own plan, at some moment in the next CLOSED_SOON_H hours. */
  closedSoon(agent: Agent, now: number = Date.now()): boolean {
    return Boolean(closureOverlapping(agent.closures, now, now + CLOSED_SOON_H * 3_600_000, this.clockOf(agent, now)));
  }

  /**
   * 2026-12-16 — A DECLARATION MISSING (E5): an approved shop — never a hub's counter — whose country's law asks its owner's criminal
   * record, and whose owner never declared it (the country's tick list turned it on after the shop was let in). Never stopped for it:
   * its owner is asked in the Shop app, and vetting staff read it on their queue (RecordDeclarationService).
   */
  recordMissing(agent: Agent, now: number = Date.now()): boolean {
    if (!APPROVED.includes(agent.status) || agent.hubCounterOf) return false;
    const country = this.countryOf(agent);
    if (!criminalRecordAsked(country, 'shop')) return false;
    // 2026-12-18 (L95 (5)) — or declared longer ago than the country re-checks (its sign-up, where it declared then): asked again.
    return !agent.requirements?.criminalRecordClear || this.recordAgain(agent, now);
  }

  /** 2026-12-18 (L95 (5)) — declared, and the declaration is older than the country's `checkAgainMonths`: due again. */
  recordAgain(agent: Agent, now: number = Date.now()): boolean {
    return Boolean(agent.requirements?.criminalRecordClear) && recordDueAgain(this.countryOf(agent), agent.recordDeclaredAt ?? agent.createdAt, now);
  }

  /**
   * 2026-12-18 (L95 (7)) — HELD FOR ITS DECLARATION: its country's law asks it, it is outstanding (never made, or due again), and the
   * country turned off working meanwhile (recordKeepsWorking). No new parcel is taken in at its counter or booked to it — what is on its
   * shelf and booked before goes on, as for a stop. A hub's counter is held with its hub (MdpService registers it).
   */
  recordHeld(did: string | undefined, now: number = Date.now()): boolean {
    const agent = did ? this.agents.get(did) : undefined;
    if (!agent) return false;
    if (agent.hubCounterOf) return Boolean(this.hubRecordHeldOf?.(agent.hubCounterOf, now));
    return !recordKeepsWorking(this.countryOf(agent)) && this.recordMissing(agent, now);
  }

  /** 2026-12-18 — MdpService says whether a hub is held for its owner's declaration, for the counter that is a shop at its address. */
  registerHubRecordHeld(fn: (mdpId: string, now: number) => boolean): void {
    this.hubRecordHeldOf = fn;
  }
  private hubRecordHeldOf?: (mdpId: string, now: number) => boolean;

  /** Its owner declares it now, from the Shop app: only where its country asks it — anywhere else nothing is kept. */
  declareRecord(did: string, now: number = Date.now()): Agent {
    const agent = this.require(did);
    if (agent.hubCounterOf || !criminalRecordAsked(this.countryOf(agent), 'shop')) throw refused('INVALID_STATE', said('refuse.record.notAsked'));
    agent.requirements = { ...agent.requirements, criminalRecordClear: true };
    agent.recordDeclaredAt = new Date(now).toISOString();
    delete agent.recordAskedAt;
    delete agent.recordRemindedAt;
    this.agents.set(did, agent);
    return agent;
  }

  /** 2026-12-16 — RecordDeclarationService reminded its owner, once, 14 days after the ask. */
  noteRecordReminded(did: string, now: number = Date.now()): void {
    const agent = this.agents.get(did);
    if (!agent) return;
    agent.recordRemindedAt = new Date(now).toISOString();
    this.agents.set(did, agent);
  }

  /** RecordDeclarationService asked its owner for it: once, kept so it is not asked again. */
  noteRecordAsked(did: string, now: number = Date.now()): void {
    const agent = this.agents.get(did);
    if (!agent) return;
    agent.recordAskedAt = new Date(now).toISOString();
    this.agents.set(did, agent);
  }

  /** The approved shops whose hours are below a shop's least now (E6): told, never closed by themselves. */
  hoursShort(): Agent[] {
    return [...this.agents.values()].filter((a) => APPROVED.includes(a.status) && !meetsHoursRule(a.openingHours));
  }

  /** ShopHoursService told this shop its hours are below the least: for these hours, once. */
  noteHoursShortTold(did: string, about: string): void {
    const agent = this.agents.get(did);
    if (!agent) return;
    agent.hoursShortToldFor = about;
    this.agents.set(did, agent);
  }

  /** Reconfigure the shelf grid (rows × columns). */
  setShelf(did: string, shelf: ShelfConfig): Agent {
    const agent = this.require(did);
    if (shelf.rows < 1 || shelf.cols < 1) throw refused('INVALID_INPUT', said('refuse.agent.shelfNeedsRowCol'));
    agent.shelf = shelf;
    return agent;
  }

  /**
   * How many bags this shop can stage at once. Read through here, never off the record: the field is absent
   * on every shop that existed before bays did, and on every shop that has never been asked.
   */
  bagBaysOf(agent: Agent): number {
    const n = agent.bagBays;
    return typeof n === 'number' && Number.isFinite(n) && n >= 1 ? Math.floor(n) : DEFAULT_BAG_BAYS;
  }

  /** 2026-11-06 — how many closed bags this shop keeps waiting in a corner: what it said, or none where it has not. */
  closedBagRoomOf(agent: Agent): number {
    const n = agent.closedBagRoom;
    return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
  }

  /**
   * The shop declares its floor room for outbound bags (the shelf's counterpart for the other pile): the bags it works on
   * at once — and, 2026-11-06, the closed bags it can keep waiting in a corner for a driver. Left out, the corner stays.
   */
  setBagBays(did: string, bays: number, closedRoom?: number): Agent {
    const agent = this.require(did);
    if (!Number.isFinite(bays) || bays < 1 || bays > MAX_BAG_BAYS) {
      throw refused('INVALID_INPUT', said('refuse.agent.bagSpaceRange', { max: MAX_BAG_BAYS }));
    }
    if (closedRoom !== undefined && (!Number.isFinite(closedRoom) || closedRoom < 0 || closedRoom > MAX_CLOSED_BAG_ROOM)) {
      throw refused('INVALID_INPUT', said('refuse.agent.closedRoomRange', { max: MAX_CLOSED_BAG_ROOM }), { field: 'closedRoom' });
    }
    agent.bagBays = Math.floor(bays);
    if (closedRoom !== undefined) agent.closedBagRoom = Math.floor(closedRoom);
    this.agents.set(did, agent); // durable record, mutated in place — re-store so the snapshot flushes
    return agent;
  }

  /**
   * 2026-11-13 — ITS TOOLS (the owner: "shop and hub tools"; site-tools.ts): its handling equipment, its scale, a label
   * printer, CCTV — the whole set as the shop says it now, refused field by field before anything is written. Kept with who
   * said it and what changed.
   */
  setTools(did: string, input: SiteToolsInput, by: string, now: number = Date.now()): SiteToolsView {
    const agent = this.require(did);
    const country = this.countryOf(agent);
    const made = buildSiteTools(input, { country, before: agent.tools, beforeEquipment: agent.equipment, by, now, adoptCertificate: (ref) => this.media.adopt(ref, did, { type: 'agent', id: did }, 'kyc_licence') });
    agent.tools = made.tools;
    agent.equipment = made.equipment;
    this.agents.set(did, agent);
    return this.toolsOf(agent, now);
  }

  toolsOf(agent: Agent, now: number = Date.now()): SiteToolsView {
    const country = this.countryOf(agent);
    return siteToolsView(agent.equipment, agent.tools, country, now);
  }

  /** Move the shop's map pin (the agent drags it on the My-shop map). */
  setLocation(did: string, location: { lat: number; lng: number }, now: number = Date.now(), city?: string): Agent {
    const agent = this.require(did);
    // 2026-12-20 — the town or city it says it is in, as the gazetteer names it there; an empty one: worked out from the pin again.
    if (city !== undefined) {
      const named = cityNamed(city, this.countryOf(agent));
      if (named) agent.city = named;
      else delete agent.city;
    }
    // 2026-12-10 (w6-hub round 4) — its own pin since its address changed: staff have nothing left to ask it for.
    if (agent.addressChanged) agent.addressChanged = { ...agent.addressChanged, pinnedAt: new Date(now).toISOString() };
    // 2026-12-09 (w6-hub) — a shop placed from its address before that place was kept apart: where it stood is where its address
    // placed it, kept so staff see how far its own pin is from it.
    if (!agent.addressPlace && locatedByOf(agent) === 'address' && agent.physicalAddress && agent.location) {
      agent.addressPlace = { ...agent.location };
      // Found then by the offline gazetteer, whose places are a town's middle (w6-hub round 2).
      agent.addressFoundTo = 'town';
    }
    agent.location = location;
    // 2026-12-09 — its own pin now (w2-shop): "Placed from its address" goes from every screen that said it.
    agent.locatedBy = 'pin';
    this.agents.set(did, agent);
    return agent;
  }

  /**
   * 2026-12-09 (w6-hub round 2) — THE SHOP CHANGES ITS ADDRESS, and it is placed again by the same search as at sign-up (the door's,
   * `found`; the offline gazetteer where the door found nothing to hand on). An address no search finds is refused NOT_FOUND before
   * anything is written — the common practice of address validation at entry, whenever an address is entered. Placed again, its
   * address's place and how precisely are kept, so staff measure its pin against the address it gives now; a shop still standing
   * where its address placed it moves there. A shop with its own pin keeps it: the pin is where the shop is.
   */
  setAddress(did: string, address: string, found: PlacedFrom = {}, now: number = Date.now()): Agent {
    const agent = this.require(did);
    // A hub's counter stands at its hub's address: the hub moves itself, in its own app.
    if (agent.hubCounterOf) throw refused('INVALID_STATE', said('refuse.agent.counterCarriesHubAddress'));
    const typed = address?.trim();
    if (!typed) throw refused('ADDRESS_REQUIRED', said('refuse.agent.addressRequired'), { field: 'physicalAddress' });
    const place = found.placedFromAddress ?? this.placeOfAddress(typed, this.countryOf(agent));
    const foundTo: 'street' | 'town' = found.placedFromAddress ? (found.addressFoundTo ?? 'town') : 'town';
    const before = agent.physicalAddress;
    agent.physicalAddress = typed;
    agent.addressPlace = { lat: place.lat, lng: place.lng };
    agent.addressFoundTo = foundTo;
    if (locatedByOf(agent) === 'address') {
      agent.location = { lat: place.lat, lng: place.lng };
      agent.locatedBy = 'address';
    }
    // 2026-12-10 (w6-hub round 3) — an approved shop's new address is looked at by its country's staff, after the fact: it keeps working.
    // The address it gave when staff last looked stays as `from`, so two changes in a row read as one, from where staff saw it.
    if (APPROVED.includes(agent.status) && before !== typed) {
      agent.addressChanged = addressChangedFrom(agent.addressChanged, before, now);
      this.staffSteps.note(did, { act: 'addressChanged', address: typed, ...(before ? { previous: before } : {}) }, now);
    }
    this.agents.set(did, agent);
    return agent;
  }

  /**
   * 2026-12-10 (w6-hub round 3) — A HUB'S COUNTER FOLLOWS ITS HUB'S ADDRESS: the counter stands at its hub, so a hub that types a
   * new address carries its counter with it — the address, where it places, and, while the hub stands where its address placed it,
   * the counter's place too. Staff look at the hub's change, not the counter's: one place, one change.
   */
  followHubAddress(did: string, hub: { address?: string; addressPlace?: GeoPoint; addressFoundTo?: 'street' | 'town'; location: GeoPoint; locatedBy?: 'pin' | 'address' }): Agent {
    const agent = this.require(did);
    if (!agent.hubCounterOf) throw refused('INVALID_STATE', said('refuse.agent.counterCarriesHubAddress'));
    if (hub.address) {
      agent.physicalAddress = hub.address;
      agent.landmark = hub.address;
    }
    if (hub.addressPlace) {
      agent.addressPlace = { lat: hub.addressPlace.lat, lng: hub.addressPlace.lng };
      agent.addressFoundTo = hub.addressFoundTo ?? 'town';
    }
    if (hub.locatedBy === 'address') {
      agent.location = { lat: hub.location.lat, lng: hub.location.lng };
      agent.locatedBy = 'address';
    }
    this.agents.set(did, agent);
    return agent;
  }

  /** 2026-12-10 (w6-hub round 3) — the approved shops whose changed address no member of staff has looked at yet, oldest first. */
  addressChangesWaiting(): Agent[] {
    return [...this.agents.values()].filter((a) => a.addressChanged).sort((a, b) => a.addressChanged!.at.localeCompare(b.addressChanged!.at));
  }

  /**
   * 2026-12-10 (w6-hub round 3) — A MEMBER OF STAFF LOOKED AT A SHOP'S CHANGED ADDRESS: it waits no more; who looked is kept in its
   * staff history, never on the shop's record. Nothing waiting is refused, so of two members of staff pressing at once one is told.
   */
  addressSeen(did: string, by: string | undefined, now: number = Date.now()): Agent {
    const agent = this.require(did);
    if (!agent.addressChanged) throw refused('INVALID_STATE', said('refuse.addressChange.nothingWaits'));
    delete agent.addressChanged;
    this.staffSteps.note(did, { act: 'addressSeen', ...(by ? { by } : {}), ...(agent.physicalAddress ? { address: agent.physicalAddress } : {}) }, now);
    this.agents.set(did, agent);
    return agent;
  }

  /**
   * 2026-12-10 (w6-hub round 4) — A MEMBER OF STAFF ASKS A SHOP WHOSE ADDRESS CHANGED TO DROP ITS OWN PIN: the shop is sent the
   * one-tap pin notice (`site_pin`, opening its map) in its own language; who asked is kept in its staff history, never on the shop's
   * record, and the change keeps waiting until staff look at it. Refused, before anything is written, when no change waits, and when
   * the shop has dropped its own pin since the change: there is nothing to ask.
   */
  askPin(did: string, by: string | undefined, now: number = Date.now()): Agent {
    const agent = this.require(did);
    // 2026-12-10 (w6-hub round 5) — and refused when one of us asked less than a day ago, saying when.
    assertPinAskable(agent.addressChanged, now);
    agent.addressChanged = { ...agent.addressChanged, pinAskedAt: new Date(now).toISOString() };
    this.staffSteps.note(did, { act: 'pinAsked', ...(by ? { by } : {}), ...(agent.physicalAddress ? { address: agent.physicalAddress } : {}) }, now);
    this.agents.set(did, agent);
    void this.events.publish(GlosEvent.Pudo.SitePinAsked, { kind: 'shop', did, why: 'addressChanged' } satisfies SitePinAskedTold, { source: 'pudo' }).catch(() => undefined);
    return agent;
  }

  /**
   * 2026-12-09 — WHERE A TYPED ADDRESS IS, from the offline gazetteer (w2-shop) — a real place it knows, or a refusal that says the
   * address found none. Never the gazetteer's stand-in point for a name it does not know: a confident pin somewhere nobody said is
   * the one answer worse than none (AddressSearchService says the same of the outside service).
   */
  private placeOfAddress(address: string, country: string): GeoPoint {
    const hit = this.geocoder.geocode(address, [country]);
    if (hit.confidence === 'fallback') throw refused('NOT_FOUND', said('refuse.agent.addressNotPlaced', { address: address.trim() }), { field: 'physicalAddress' });
    return hit.location;
  }

  /** The same, where a pin of its own is the shop's place: nothing where the address finds no place (w6-hub). */
  private placeOfAddressMaybe(address: string, country: string): GeoPoint | undefined {
    const hit = this.geocoder.geocode(address, [country]);
    return hit.confidence === 'fallback' ? undefined : hit.location;
  }

  /**
   * Point the shop-front photo at an uploaded media (or clear it with an empty string). Mirrors the person
   * avatar (person.service): the shop must OWN the media and it must have been uploaded AS an avatar, then it
   * is LINKED to the agent so the retention sweep keeps it (unlinked 'avatar' media is orphan-reaped ~48h
   * after upload). The superseded photo's bytes are dropped — one shop photo per shop.
   */
  setShopfront(did: string, mediaId: string | undefined): Agent {
    const agent = this.require(did);
    const next = (mediaId ?? '').trim() || undefined;
    if (next) {
      const ref = this.media.get(next);
      if (!ref || ref.ownerDid !== did) throw refused('FORBIDDEN', said('refuse.agent.imageNotYours'));
      if (ref.kind !== 'avatar') throw refused('INVALID_INPUT', said('refuse.agent.imageNotShopPhoto'));
      this.media.link(next, { type: 'agent', id: did }, 'avatar');
    }
    if (agent.shopfrontMediaId && agent.shopfrontMediaId !== next) {
      this.media.purgeByOwner(agent.shopfrontMediaId, did); // one shop photo — drop the old bytes
    }
    agent.shopfrontMediaId = next;
    return agent;
  }

  /** Trade credit outstanding — what the shop owes the sister for parcels scanned on an empty float. */
  creditOwed(did: string): number {
    const agent = this.agents.get(did);
    if (!agent) return 0;
    // No money rail, no credit line. Nothing was ever lent here, so nothing is owed.
    const entityId = this.entityIdOrNone(agent);
    if (!entityId) return 0;
    return this.books.balance(entityId, ACCOUNT_CODES.RECEIVABLE_AGENT, undefined, did) || 0;
  }

  /**
   * 2026-12-14 — THE SHOP'S CREDIT LINE, as its owner reads it beside the balance: the most it may scan on credit
   * (TRADE_CREDIT_PARCELS at its company's price per parcel, the limit the wallet gate keeps) and what of it is left now.
   * NULL where we hold no money for the shop, as its balance is: no money rail, no credit line.
   */
  creditLine(did: string): { limit: number; left: number } | null {
    const agent = this.agents.get(did);
    if (!agent || !this.entityIdOrNone(agent)) return null;
    const limit = creditLimitOf(this.amountsOf(did));
    const left = Math.max(0, Math.round((limit - this.creditOwed(did)) * 100) / 100);
    return { limit, left };
  }

  balance(did: string): number | null {
    // Derived from the books, not stored: the shop's balance IS its deposit account, and a deposit is a
    // liability of the sister (held negative), so it is flipped here at the presentation edge. One source
    // of truth — a cached figure that could disagree with the postings is the bug this whole slice removes.
    const agent = this.agents.get(did);
    if (!agent) return 0;
    // Deposit less any trade credit drawn: a shop that scanned on an empty float reads NEGATIVE, which is
    // the truth — they are in debt to the sister, and their next top-up clears it before anything else.
    // A SHOP WHERE WE HOLD NO MONEY HAS NO BALANCE — not a zero one. Answered here rather than thrown,
    // because this is a READ: one shop in a matching-only country must never be able to refuse the
    // operator the whole shop list. The money PATHS still go through entityIdOf and still refuse.
    const entityId = this.entityIdOrNone(agent);
    if (!entityId) return null;
    const deposit = -this.books.balance(entityId, ACCOUNT_CODES.DEPOSIT_AGENT, undefined, did);
    const credit = this.books.balance(entityId, ACCOUNT_CODES.RECEIVABLE_AGENT, undefined, did);
    return Math.round((deposit - credit) * 100) / 100 || 0;
  }

  get(did: string): Agent {
    return this.require(did);
  }

  /** The same lookup that does NOT throw — for callers whose whole job is best-effort, like the
   *  notification dispatcher: a shop that no longer exists is a reason to say nothing, not to raise. */
  find(did: string): Agent | undefined {
    return this.agents.get(did);
  }

  /**
   * The shop sets its own handling fee: public (nearby shops compete on it), what senders are charged for each parcel it
   * handles, and the least it is paid for each (the user, 2026-10-26: "shops are at minimum paid the fee they set"). Parcels
   * already sold keep the fee they were sold at. Written at once — it is money.
   */
  setPrice(did: string, pricePerParcel: number): Agent {
    if (pricePerParcel < 0) throw refused('AMOUNT_INVALID', said('refuse.agent.priceNegative'));
    const agent = this.require(did);
    agent.pricePerParcel = Math.round(pricePerParcel * 100) / 100;
    this.agents.set(did, agent);
    return agent;
  }

  /**
   * 2026-12-09 — THE SHOP TAKES A NEW NAME (P3), from its own sign-in: at once, as its sign says. The name it leaves is kept on
   * its record (former-names.ts) and still finds it for 90 days, shown as "formerly …" beside the new one. A hub's counter carries
   * its hub's name, and is refused. The same name again changes nothing. Once every 30 days; the rename after a name staff
   * refused does not wait, and may not be the refused name.
   */
  rename(did: string, shopName: string, now = Date.now()): Agent {
    const agent = this.require(did);
    if (agent.hubCounterOf) throw refused('INVALID_STATE', said('refuse.agent.counterCarriesHubName'));
    const next = renameChecked(agent, shopName, 'refuse.agent.shopNameTooShort', now);
    if (next === agent.shopName) return agent;
    agent.formerNames = renamedTo(agent, next, now).formerNames;
    delete agent.nameRefused;
    agent.shopName = next;
    this.agents.set(did, agent);
    return agent;
  }

  /**
   * 2026-12-09 — STAFF REFUSE A SHOP'S NAME (moderation, the platform's own act; never typing one for the shop, S2): with why. The
   * shop goes back to its previous name at once, is told why (never who) and asked to choose another, and that rename does not wait
   * the 30 days. Who and why are kept in its staff history. A hub's counter follows its hub: its hub's name is refused there.
   */
  refuseName(did: string, reason: string | undefined, by?: string, now: number = Date.now()): Agent {
    const agent = this.require(did);
    if (agent.hubCounterOf) throw refused('INVALID_STATE', said('refuse.agent.counterCarriesHubName'));
    const back = nameRefusedBack(agent, reason, now);
    agent.shopName = back.previous;
    agent.formerNames = back.formerNames;
    agent.nameRefused = back.nameRefused;
    this.agents.set(did, agent);
    this.staffSteps.note(did, { act: 'nameRefused', ...(by ? { by } : {}), reason: back.nameRefused.reason, name: back.nameRefused.name, previous: back.previous }, now);
    void this.events.publish(GlosEvent.Pudo.SiteNameRefused, { kind: 'shop', did, name: back.nameRefused.name, previous: back.previous, reason: back.nameRefused.reason }, { source: 'pudo' }).catch(() => undefined);
    return agent;
  }

  /**
   * 2026-12-09 — A HUB'S COUNTER FOLLOWS ITS HUB'S NAME (the coordinator): renamed with it — its former name kept as any shop's,
   * found for 90 days — and, when staff refuse the hub's name, back with it, the refused name left out of its history.
   */
  counterFollowsHub(mdpId: string, name: string, how: 'renamed' | 'back', now: number = Date.now()): void {
    for (const agent of this.agents.values()) {
      if (agent.hubCounterOf !== mdpId || agent.shopName === name) continue;
      if (how === 'back') {
        agent.formerNames = (agent.formerNames ?? []).filter((f) => f.name !== name);
      } else {
        agent.formerNames = renamedTo(agent, name, now).formerNames;
      }
      agent.shopName = name;
      this.agents.set(agent.did, agent);
    }
  }

  list(): Agent[] {
    return [...this.agents.values()];
  }

  // --- internals ---

  private transition(agent: Agent, status: AgentStatus): Agent {
    agent.status = status;
    return agent;
  }

  /* --- the registered number moves with the person (AccountRecoveryService) --- */

  /** Refuse, before anything moves, a number another registration in this register already holds. */
  assertPhoneFree(did: string, newPhone: string): void {
    if (this.prints.taken([['phone', newPhone]], did)) throw refused('DUPLICATE', said('refuse.agent.heldPhone'), { field: 'phone', register: 'shop' });
  }

  /**
   * Hold the new number for this registration and put it in the vault. The OLD number stays held too — its key is
   * returned — so for the 24 hours a change can be undone nobody else can register with it.
   */
  /** 2026-11-04 — the owner's own name, as the shop was signed up with: carried, by the shop itself, to another sign-up of theirs. */
  ownerNameOf(did: string): string | undefined {
    const agent = this.require(did);
    if (!agent.vaultRef || !this.vault.exists(agent.vaultRef)) return undefined;
    const pii = this.vault.reveal(agent.vaultRef, { purpose: 'self-carry', requesterDid: did });
    return typeof pii.fullName === 'string' && pii.fullName.trim() ? pii.fullName.trim() : undefined;
  }

  /** 2027-01-01 — is there a number to call at all: asked before a call button is shown, without opening the record. */
  hasPhone(did: string): boolean {
    const agent = this.find(did);
    return Boolean(agent?.vaultRef && this.vault.exists(agent.vaultRef));
  }

  /**
   * 2026-12-06 — THE SHOP'S NUMBER, FOR ONE MEMBER OF STAFF TO CALL IT (the owner: "fix all as recommended", the second): the
   * mobile it signed up with, revealed from the vault with a receipt naming who asked and why. Only the console's call button
   * asks, while ID numbers typed at the shop wait on staff (PudoController.counterReach); never shown there, never kept.
   */
  phoneForStaff(did: string, requesterDid: string, purpose: string): string | undefined {
    const agent = this.find(did);
    if (!agent?.vaultRef || !this.vault.exists(agent.vaultRef)) return undefined;
    const phone = this.vault.reveal(agent.vaultRef, { purpose, requesterDid }).phone;
    return typeof phone === 'string' && phone.trim() ? phone.trim() : undefined;
  }

  moveMobile(did: string, newPhone: string): string {
    const agent = this.require(did);
    this.assertPhoneFree(did, newPhone);
    this.prints.claim([['phone', newPhone]], did);
    if (!agent.vaultRef || !this.vault.exists(agent.vaultRef)) return '';
    const pii = this.vault.reveal(agent.vaultRef, { purpose: 'number-change', requesterDid: did });
    this.vault.update(agent.vaultRef, { ...pii, phone: newPhone, previousPhone: pii.phone });
    return this.prints.keyOf('phone', pii.phone);
  }

  /** The change was undone: the new number is let go, and the vault says the old one again. */
  undoMobile(did: string): void {
    const agent = this.require(did);
    if (!agent.vaultRef || !this.vault.exists(agent.vaultRef)) return;
    const pii = this.vault.reveal(agent.vaultRef, { purpose: 'number-change-undo', requesterDid: did });
    if (typeof pii.previousPhone !== 'string' || !pii.previousPhone) return;
    this.prints.release('phone', pii.phone, did);
    this.vault.update(agent.vaultRef, { ...pii, phone: pii.previousPhone, previousPhone: undefined });
  }

  /** The 24 hours are over: the old number is free for whoever holds it now. */
  releaseHeldPhone(key: string, did: string): void {
    this.prints.releaseKey(key, did);
  }

  /**
   * ITS OWNER CLOSED THEIR ACCOUNT (2026-10-22): their name, national ID and phone leave the vault, the numbers leave
   * the register so somebody else may use them, the ID and licence photographs go, and the shop is locked. The shop's
   * record stays — parcels and hand-overs point at it — under its own name, which is the shop's and not a person's.
   */
  forgetOwner(did: string): void {
    const agent = this.agents.get(did);
    if (!agent) return;
    if (agent.vaultRef && this.vault.exists(agent.vaultRef)) {
      const pii = this.vault.reveal(agent.vaultRef, { purpose: 'account-closed', requesterDid: did });
      this.prints.release('nationalId', typeof pii.governmentId === 'string' ? pii.governmentId : undefined, did);
      this.prints.release('phone', typeof pii.phone === 'string' ? pii.phone : undefined, did);
      this.vault.forget(agent.vaultRef, { purpose: 'account-closed', requesterDid: did });
    }
    for (const ref of [agent.kyc?.idCopyRef, agent.kyc?.tradingLicenceRef, agent.licence?.copyRef, agent.licenceRenewal?.copyRef]) this.media.purgeByOwner(ref, did);
    // The tablet it was bound to is free for another shop, as its numbers are.
    this.prints.release('device', agent.deviceImei, did);
    agent.deviceImei = '';
    agent.status = 'LOCKED';
    this.agents.set(did, agent);
    this.dids.forgetController(did);
  }

  /** Whether this registration was made with that national ID number — the question an email recovery has to answer. */
  holdsNationalId(did: string, nationalId: string | undefined): boolean {
    return Boolean(nationalId?.trim()) && this.prints.holder('nationalId', nationalId) === did;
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
    const agent = this.require(did);
    this.prints.releaseKey(key, did);
    if (agent.vaultRef && this.vault.exists(agent.vaultRef)) {
      const pii = this.vault.reveal(agent.vaultRef, { purpose: 'id-dispute', requesterDid: did });
      if (this.prints.keyOf('nationalId', typeof pii.governmentId === 'string' ? pii.governmentId : undefined) === key) this.vault.update(agent.vaultRef, { ...pii, governmentId: undefined });
    }
  }

  /**
   * HELD: nothing new is taken in at the counter until an ID of their own is on record. What is already on the
   * shelf is still collected, and what is already on its way still arrives: a hold stops new work, never old.
   */
  holdForId(did: string, hold: { reference: string; at: string }): void {
    const agent = this.require(did);
    agent.idHold = hold;
    this.agents.set(did, agent);
  }

  idHoldOf(did: string): { reference: string; at: string } | undefined {
    return this.agents.get(did)?.idHold;
  }

  /**
   * THIS REGISTRATION IS ON RECORD WITH THIS NUMBER — its own, typed by its holder or read off their card by staff.
   * Refused when another registration holds it. Having an ID of their own on record is what ends a hold.
   */
  takeNationalId(did: string, nationalId: string, opts: { foreignDocument?: boolean } = {}): void {
    const agent = this.require(did);
    const number = nationalId?.trim();
    if (!number) throw refused('FIELD_REQUIRED', said('refuse.agent.idNumberRequired'), { field: 'nationalId' });
    refuseBsn(countryOfSite(agent), number, { field: 'nationalId', foreignDocument: opts.foreignDocument });
    if (this.prints.taken([['nationalId', number]], did)) throw refused('DUPLICATE', said('refuse.agent.heldNationalId'), { field: 'nationalId', register: 'shop' });
    this.prints.claim([['nationalId', number]], did);
    if (agent.vaultRef && this.vault.exists(agent.vaultRef)) {
      const pii = this.vault.reveal(agent.vaultRef, { purpose: 'id-dispute', requesterDid: did });
      this.vault.update(agent.vaultRef, { ...pii, governmentId: number });
    }
    delete agent.idHold;
    this.agents.set(did, agent);
  }

  /** The ID under this key is this registration's, by a decision — given, or given back. A hold on it ends. */
  giveNationalId(did: string, key: string): void {
    const agent = this.require(did);
    this.prints.moveKey(key, 'nationalId', did);
    delete agent.idHold;
    this.agents.set(did, agent);
  }

  /** Keep the ID under this key for whoever registers with this phone: a decision gave it to somebody with no registration yet. */
  keepNationalIdFor(key: string, phone: string, by: string): void {
    this.prints.keepFor(key, 'nationalId', phone, by);
  }

  /**
   * IS THIS SHOP SOMEWHERE A NEW PARCEL CAN NAME — to be handed in at, or collected from? Trading, and not held
   * over its national ID. Every place a shop is OFFERED for a new parcel asks this, so a held shop is never
   * chosen; what it already holds, and what was already booked to it, goes on.
   */
  takesNew(agent: Pick<Agent, 'status' | 'idHold' | 'licence'> & { did?: string }, now: number = Date.now()): boolean {
    // Round 40 — nor is a shop whose trading licence lapsed and whose fourteen days' grace are over; nor (2026-10-22)
    // one whose owner muted their account.
    // 2026-12-09 — nor one SeeBuyGet staff stopped, nor the counter of a hub they stopped (the owner's S3).
    // 2026-12-18 (L95 (7)) — nor one held for its owner's declaration of a clean criminal record, where its country says so.
    return agent.status === 'ACTIVE' && !agent.idHold && !licenceStopped(agent, now) && !this.isResting(agent.did) && !this.stopNow(agent.did, now) && !this.recordHeld(agent.did, now);
  }

  /**
   * THE PAUSE, AT MINT. The user, 2026-10-08: "the pause should be at mint indeed." A parcel being made cannot
   * name a held shop, at either end. Said to the sender as what they can act on — which shop, and to choose
   * another — and never why: that is the shopkeeper's own business.
   */
  assertNamedAtMint(did: string | undefined, now: number = Date.now()): void {
    const agent = did ? this.agents.get(did) : undefined;
    // A lapsed licence (round 40) is said in the same words: why is the shopkeeper's own business.
    if (agent?.idHold || (agent && licenceStopped(agent, now))) throw refused('FORBIDDEN', said('refuse.agent.shopNotTaking', { shop: agent.shopName }), { reason: 'shop_held', shop: agent.did });
    // Muted by its owner: said in the same words — that, too, is the shopkeeper's own business.
    if (agent && this.isResting(agent.did)) throw refused('FORBIDDEN', said('refuse.agent.shopNotTaking', { shop: agent.shopName }), { reason: 'shop_resting', shop: agent.did });
    // 2026-12-09 — stopped by SeeBuyGet staff, or the counter of a hub they stopped (S3): the same words — why is the shop's own.
    if (agent && this.stopNow(agent.did, now)) throw refused('FORBIDDEN', said('refuse.agent.shopNotTaking', { shop: agent.shopName }), { reason: 'shop_stopped', shop: agent.did });
    // 2026-12-18 (L95 (7)) — held for its owner's declaration: the same words — why is the shopkeeper's own business.
    if (agent && this.recordHeld(agent.did, now)) throw refused('FORBIDDEN', said('refuse.agent.shopNotTaking', { shop: agent.shopName }), { reason: 'shop_record', shop: agent.did });
    // 2026-12-15 — closed by its own plan at some moment in the next CLOSED_SOON_H hours (E6): said with its days, which are public —
    // never why. A closure further off is asked where the journey is planned: whether the parcel would arrive while it is closed.
    const zone = agent ? this.clockOf(agent, now) : undefined;
    const closed = agent ? closureOverlapping(agent.closures, now, now + CLOSED_SOON_H * 3_600_000, zone) : undefined;
    if (agent && closed) throw refused('FORBIDDEN', said('refuse.closure.shopClosedThen', { shop: agent.shopName, from: daySaid(closed.from), to: daySaid(lastDayOf(closed, zone)) }), { reason: 'shop_closed', shop: agent.did, from: closed.from, to: lastDayOf(closed, zone) });
  }

  /**
   * A WALK-UP AT THE COUNTER is a parcel made there and then, so a held shop refuses it. Says what happened, and
   * the one thing that ends it. (A parcel booked to be handed in here was made BEFORE the hold — none can be made
   * after it — and is still taken in: a hold stops new work, never the finishing of old.)
   */
  assertMayTakeIn(did: string, now: number = Date.now()): void {
    const agent = this.agents.get(did);
    const hold = agent?.idHold;
    if (hold) {
      throw refused('FORBIDDEN', said('refuse.agent.idWentToSomebodyElse', { reference: hold.reference }), { reason: 'id_held', reference: hold.reference });
    }
    // Muted by its owner: no new parcel starts here until they unmute — what is booked and on the shelf goes on.
    if (this.isResting(did)) throw refused('FORBIDDEN', said('refuse.agent.shopMuted'), { reason: 'shop_resting' });
    // Round 40 — the trading licence lapsed and the grace is over.
    const licence = agent ? shopLicenceStanding(agent, now) : undefined;
    if (licence?.state === 'stopped') throw refused('LICENCE_LAPSED', licenceStopSaid(licence), { reason: 'licence_lapsed', expiresAt: licence.expiresAt, stopsOn: licence.stopsOn });
    // 2026-12-09 — STOPPED BY SEEBUYGET STAFF (the owner's S3): the shop reads why, at its own counter; never who. A hub's counter
    // whose hub was stopped reads the hub's. What is on the shelf, and what was booked to be handed in here, go on.
    const stop = this.stopSaidOf(did, now);
    if (stop) throw refused('FORBIDDEN', stop.said, { reason: stop.hub ? 'hub_stopped' : 'shop_stopped' });
    // 2026-12-18 (L95 (7)) — HELD FOR THE OWNER'S DECLARATION (a country that turned off working meanwhile): said at its own counter, with
    // how to clear it — the owner ticks it on Home. What is on the shelf, and what was booked to be handed in here, go on.
    if (this.recordHeld(did, now)) throw refused('FORBIDDEN', said('refuse.record.declareFirst'), { reason: 'shop_record' });
  }

  /**
   * 2026-12-09 — WHAT A STOPPED COUNTER IS TOLD, one sentence wherever it is read (S12): the walk-up refused at the counter, and the
   * Shop app's home before anybody walks up (the gate, SbgController.canTransact). Its own stop's words; or — a hub's counter whose
   * hub staff stopped — the hub's name and the reason staff wrote for the hub. Nothing where it is not stopped at `now`.
   */
  stopSaidOf(did: string, now: number = Date.now()): { said: Said; hub?: string } | undefined {
    const agent = this.agents.get(did);
    if (!agent) return undefined;
    const own = stoppedAt(agent.stoppedByStaff, now) ? agent.stoppedByStaff : undefined;
    if (own) return { said: said('refuse.siteStop.shopStoppedHere', { reason: own.reason }) };
    const hub = this.counterHubStop(agent, now);
    return hub ? { said: said('refuse.siteStop.counterHubStopped', { hub: hub.name, reason: hub.stop.reason }), hub: hub.name } : undefined;
  }

  /* --- 2026-12-09 — a shop stopped by SeeBuyGet staff (the owner's S3; site-stop.ts) --- */

  /** MdpService says which hub is stopped, for the counter that is a shop at its address. */
  registerHubStop(fn: (mdpId: string) => { name: string; stop: SiteStop } | undefined): void {
    this.hubStopOf = fn;
  }

  /** The stop of the hub whose counter this shop is, where staff stopped that hub at `now`. */
  private counterHubStop(agent: Pick<Agent, 'hubCounterOf'>, now: number): { name: string; stop: SiteStop } | undefined {
    const hub = agent.hubCounterOf ? this.hubStopOf?.(agent.hubCounterOf) : undefined;
    return hub && stoppedAt(hub.stop, now) ? hub : undefined;
  }

  /** Stopped at `now`: by its own stop, or — a hub's counter — by its hub's. Never throws. */
  stopNow(did: string | undefined, now: number = Date.now()): boolean {
    const agent = did ? this.agents.get(did) : undefined;
    if (!agent) return false;
    return stoppedAt(agent.stoppedByStaff, now) || Boolean(this.counterHubStop(agent, now));
  }

  /**
   * Whether staff stopped this shop (its own stop; a hub's counter is asked through takesNew). `at` (ms): stopped AT that moment —
   * a take-in made with no signal before the stop is judged as when it was made. Without it: now.
   */
  isStopped(did: string | undefined, at?: number): boolean {
    return stoppedAt(did ? this.agents.get(did)?.stoppedByStaff : undefined, at);
  }

  /**
   * STOP THIS SHOP (the owner's S3: "the same stop for shops and hubs: only new work refused, work already taken in goes on"). Staff
   * write why, from their own sign-in. From then no new parcel is taken in at its counter and no new booking names it, at either end;
   * its shelf is handed out and collected, drivers take its bags, and parcels booked before go on. It stays ACTIVE: it signs in and
   * reads why. Who did it is a step in its staff history, staff's alone. Refused before anything is written.
   */
  stopShop(did: string, reason: string | undefined, by?: string, now: number = Date.now()): Agent {
    const agent = this.require(did);
    if (agent.status !== 'ACTIVE') throw refused('INVALID_STATE', said('refuse.siteStop.shopNotWorkingYet', { shop: agent.shopName }));
    if (agent.stoppedByStaff) throw refused('INVALID_STATE', said('refuse.siteStop.alreadyStopped', { name: agent.shopName }));
    const why = stopWhy(reason, false);
    agent.stoppedByStaff = { reason: why, at: new Date(now).toISOString() };
    this.agents.set(did, agent);
    this.staffSteps.note(did, { act: 'stopped', ...(by ? { by } : {}), reason: why }, now);
    void this.events.publish(GlosEvent.Pudo.SiteStopped, { kind: 'shop', did, name: agent.shopName, reason: why }, { source: 'pudo' }).catch(() => undefined);
    return agent;
  }

  /**
   * LET IT WORK AGAIN (staff, with why): the stop is lifted, a step in the staff history, the shop told. `stoppedAt`: when the stop
   * staff read was made — a stop made again since, for a reason they have not seen, is refused, not lifted (as a fleet's).
   */
  letShopWorkAgain(did: string, reason: string | undefined, by?: string, now: number = Date.now(), stoppedAtSeen?: string): Agent {
    const agent = this.require(did);
    if (!agent.stoppedByStaff) throw refused('INVALID_STATE', said('refuse.siteStop.notStopped', { name: agent.shopName }));
    if (stoppedAtSeen !== undefined && stoppedAtSeen !== agent.stoppedByStaff.at) throw refused('INVALID_STATE', said('refuse.siteStop.stoppedAgainSince'));
    const why = stopWhy(reason, true);
    delete agent.stoppedByStaff;
    this.agents.set(did, agent);
    this.staffSteps.note(did, { act: 'workAgain', ...(by ? { by } : {}), reason: why }, now);
    void this.events.publish(GlosEvent.Pudo.SiteWorksAgain, { kind: 'shop', did, name: agent.shopName, reason: why }, { source: 'pudo' }).catch(() => undefined);
    return agent;
  }

  /** The stop as staff read it: when, why, and who did it, from the staff history, where the name is staff's alone. */
  stopOf(did: string): SiteStopShown | undefined {
    return this.staffSteps.shown(did, this.agents.get(did)?.stoppedByStaff);
  }

  /** Who stopped this shop or let it work again, when and why: newest first. Staff's alone. */
  staffHistory(did: string): SiteStaffStep[] {
    this.require(did);
    return this.staffSteps.history(did);
  }

  /* --- Round 40: the trading licence, its date, and its renewal --- */

  /** Where this shop's trading licence stands now. */
  licenceStandingOf(did: string, now: number = Date.now()): ShopLicenceStanding {
    return shopLicenceStanding(this.require(did), now);
  }

  /** No new parcel starts here, or names it: the licence lapsed and the grace is over. */
  licenceStoppedFor(did: string, now: number = Date.now()): boolean {
    const agent = this.agents.get(did);
    return Boolean(agent && licenceStopped(agent, now));
  }

  /**
   * THE SHOP SENDS ITS RENEWED LICENCE: a photograph of it, and the date it runs to as the shop reads it. The date switches
   * nothing on: it waits beside the photograph until a member of staff reads the same licence and records it
   * (recordLicence). A shop that is not yet approved sends its licence with its other papers.
   */
  sendLicenceRenewal(did: string, input: { copyRef: string; expiresAt: string }, now: number = Date.now()): Agent {
    const agent = this.require(did);
    if (!APPROVED.includes(agent.status)) throw refused('INVALID_STATE', said('refuse.agent.licenceSendWithPapers'));
    const expiresAt = requireLicenceDate(input.expiresAt, now, 'expiresAt');
    // The licence already on record is not a renewed one — and refusing it would delete the record's own photograph.
    if (input.copyRef && (input.copyRef === agent.licence?.copyRef || input.copyRef === agent.kyc?.tradingLicenceRef)) {
      throw refused('PHOTO_REQUIRED', said('refuse.agent.licenceAlreadyOnRecord'), { field: 'copyRef' });
    }
    // Only the shop's OWN fresh photograph: adopt() refuses another's media and anything attached elsewhere.
    if (!this.media.adopt(input.copyRef, did, { type: 'agent', id: did }, 'kyc_licence')) {
      throw refused('PHOTO_REQUIRED', said('refuse.agent.photoNotAttached'), { field: 'copyRef' });
    }
    // A second send replaces the first: nothing rests on a photograph nobody accepted.
    const earlier = agent.licenceRenewal?.copyRef;
    if (earlier && earlier !== input.copyRef) this.media.purgeByOwner(earlier, did);
    agent.licenceRenewal = { copyRef: input.copyRef, expiresAt, sentAt: new Date(now).toISOString() };
    delete agent.licenceRenewalRefusal;
    this.agents.set(did, agent);
    return agent;
  }

  /**
   * A MEMBER OF STAFF RECORDS THE DATE THE LICENCE RUNS TO, typed while looking at it: the renewed licence the shop sent,
   * which becomes the licence on record — or, with nothing sent, the licence already on record, to put a date on a shop
   * approved before one was asked, or to correct one. The date is the whole of a renewal: a stopped shop starts new
   * parcels again the moment it is recorded. The shop is told.
   */
  recordLicence(did: string, expiresAt: string, by?: string, now: number = Date.now()): Agent {
    const agent = this.require(did);
    if (!APPROVED.includes(agent.status)) throw refused('INVALID_STATE', said('refuse.agent.licenceNotedOnApproval'));
    const day = requireLicenceDate(expiresAt, now, 'expiresAt');
    const sent = agent.licenceRenewal;
    const previous = agent.licence?.copyRef ?? agent.kyc?.tradingLicenceRef;
    const copyRef = sent?.copyRef ?? previous;
    // The licence it replaces starts its clock; for a while it still answers "what was on record before".
    if (sent && previous && previous !== sent.copyRef) this.media.retireAccountDoc(previous, new Date(now));
    agent.licence = { expiresAt: day, ...(copyRef ? { copyRef } : {}), ...(by ? { recordedBy: by } : {}), recordedAt: new Date(now).toISOString() };
    delete agent.licenceRenewal;
    delete agent.licenceRenewalRefusal;
    this.agents.set(did, agent);
    void this.events.publish(GlosEvent.Pudo.ShopLicenceChecked, { did, accepted: true, expiresAt: day }, { source: 'pudo' }).catch(() => undefined);
    return agent;
  }

  /**
   * The licence the shop sent is not accepted — unreadable, not its licence, a date that is not on it. A refusal carries
   * the reason the shop is shown, and the photograph is deleted: nothing was recorded from it.
   */
  refuseLicenceRenewal(did: string, reason: string, by?: string, now: number = Date.now()): Agent {
    const agent = this.require(did);
    const sent = agent.licenceRenewal;
    if (!sent) throw refused('INVALID_STATE', said('refuse.agent.noRenewedToRefuse'));
    const why = reason?.trim();
    if (!why) throw refused('REASON_REQUIRED', said('refuse.agent.sayWhyShop'));
    this.media.purgeByOwner(sent.copyRef, did);
    delete agent.licenceRenewal;
    agent.licenceRenewalRefusal = { reason: why, at: new Date(now).toISOString(), ...(by ? { by } : {}) };
    this.agents.set(did, agent);
    void this.events.publish(GlosEvent.Pudo.ShopLicenceChecked, { did, accepted: false, reason: why }, { source: 'pudo' }).catch(() => undefined);
    return agent;
  }

  private require(did: string): Agent {
    const agent = this.agents.get(did);
    if (!agent) throw refused('NOT_FOUND', said('refuse.agent.notFound', { did }));
    return agent;
  }
}
