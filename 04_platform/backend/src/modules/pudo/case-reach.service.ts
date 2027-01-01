import { Injectable, Optional } from '@nestjs/common';
import type { Signer } from '../../foundation/entity/same-person';
import { EntityService } from '../../foundation/entity/entity.service';
import { AgentService } from './agent.service';
import { ASK_AGAIN_MIN, FLEETS_SHOWN, type CaseFleet, type CaseLoad, type CaseNumber, type CaseOpens, type CaseParty, type CasePartyKind, type CaseReach, type DriverSaid } from './case-reach.types';
import { ContactCardService } from './contact-card.service';
import { DispatchService } from './dispatch.service';
import type { Freight } from './dispatch.types';
import { DriverService } from './driver.service';
import { FlagCaseService } from './flag-case.service';
import type { FlagCase } from './flag-case.types';
import { FleetManagerService } from './fleet-manager.service';
import { FleetService } from './fleet.service';
import { excludedByShipper } from './freight-body';
import { haversineKm } from './geo';
import { countryNear } from './geo-gazetteer';
import { untakenClock } from './load-untaken';
import { MdpService } from './mdp.service';
import { refused } from './notice-words/refuse';
import { noticeOf, said } from './notice-words/say';
import { NotificationService } from './notification.service';
import { driverLoadLink } from './notification.types';
import { ParcelService } from './parcel.service';
import { NETWORK_JURISDICTION } from './pudo.config';
import type { Parcel, Tote } from './pudo.types';
import { SaleService } from './sale.service';
import { whoOf } from './stop-desk.types';
import { ToteService } from './tote.service';
import { VehicleService } from './vehicle.service';
import { VendorService } from './vendor.service';

/** Why a number was looked up, as the vault's receipt and the case's own number say it. */
const PURPOSE = 'flag-case-call';

/** Somebody to call: what the console reads of them, and how their number is looked up when it is asked for. */
interface Reachable extends CaseParty {
  phone: (requester: string) => string | undefined;
}

/** What a case is about, found once. */
interface Subject {
  freight?: Freight;
  parcel?: Parcel;
  tote?: Tote;
  opens?: CaseOpens;
}

/**
 * 2026-12-28 — WHO TO CALL ABOUT A CASE, AND WHAT TO DO (case-reach.types.ts). A case is about a load, a parcel, a bag, a shop, a hub or a
 * driver; each has people who can put it right, and they are found here from what the case is about — nothing is kept twice.
 *
 * Staff act in nobody's name (the owner's answers, 2026-12-09). What the driver says on the telephone is kept as told to staff, by whom,
 * and only the driver says in their own app that a load is delivered: on “delivered already” they are asked to record it there.
 */
@Injectable()
export class CaseReachService {
  constructor(
    private readonly cases: FlagCaseService,
    private readonly dispatch: DispatchService,
    private readonly parcels: ParcelService,
    private readonly totes: ToteService,
    private readonly agents: AgentService,
    private readonly mdps: MdpService,
    private readonly drivers: DriverService,
    private readonly managers: FleetManagerService,
    private readonly vendors: VendorService,
    private readonly entities: EntityService,
    private readonly cards: ContactCardService,
    private readonly notifications: NotificationService,
    @Optional() private readonly fleet?: FleetService,
    @Optional() private readonly vehicles?: VehicleService,
    @Optional() private readonly sales?: SaleService,
  ) {}

  /** Who can be called, the load it is about, and what can be done from here now. */
  of(caseId: string, now: number = Date.now()): CaseReach {
    const c = this.cases.get(caseId);
    const about = this.about(c);
    const live = c.state === 'open' || c.state === 'taken';
    const f = about.freight;
    const late = live && c.kind === 'Load_Not_Arrived' && f?.status === 'in_transit' && Boolean(f.claimedBy);
    const again = late ? this.askAgainAt(c, now) : undefined;
    const fleets = live && f ? this.fleetsFor(c, f, now) : [];
    return {
      parties: this.partiesOf(about, c).map(({ phone: _phone, ...p }) => p),
      ...(f ? { load: loadOf(f) } : {}),
      ...(about.opens ? { opens: about.opens } : {}),
      canAsk: late && !again,
      ...(again ? { askAgainAt: again } : {}),
      canSay: late,
      ...(fleets.length ? { fleets: fleets.slice(0, FLEETS_SHOWN).map(({ phone: _phone, ...x }) => x) } : {}),
      ...(fleets.length > FLEETS_SHOWN ? { moreFleets: fleets.length - FLEETS_SHOWN } : {}),
    };
  }

  /**
   * THE NUMBER OF ONE OF THEM, to call it. On a live case only; kept in the case that it was asked, by whom and whose, never the number.
   * A party with no number to give is an answer, and nothing is written down for it.
   */
  number(caseId: string, party: CasePartyKind, staff: Signer, requester: string, now: number = Date.now(), of?: string): CaseNumber {
    const c = this.requireLive(caseId);
    const p = this.requireParty(c, party, of, now);
    const which = party === 'fleet' && of ? { of } : {};
    const phone = p.phone(requester)?.trim() || undefined;
    if (!phone) return { party, ...which, name: p.name, held: false };
    return { party, ...which, name: p.name, held: true, phone, case: this.cases.acted(caseId, staff, { act: 'number', party, who: p.name }, now) };
  }

  /** Called, and nobody answered: kept, so that whoever takes over knows it was tried. */
  noAnswer(caseId: string, party: CasePartyKind, staff: Signer, now: number = Date.now(), of?: string): FlagCase {
    const c = this.requireLive(caseId);
    const p = this.requireParty(c, party, of, now);
    return this.cases.acted(caseId, staff, { act: 'no_answer', party, who: p.name }, now);
  }

  /** The driver asked again, in their app: the notice that opens this load, where they deliver it or say when it comes. */
  async ask(caseId: string, staff: Signer, now: number = Date.now()): Promise<FlagCase> {
    const c = this.requireLive(caseId);
    const { f, driver } = this.lateLoad(c);
    if (this.askAgainAt(c, now)) throw refused('RATE_LIMITED', said('refuse.caseReach.askedAMomentAgo', { minutes: ASK_AGAIN_MIN }));
    await this.askDriver(f);
    return this.cases.acted(caseId, staff, { act: 'asked_driver', party: 'driver', who: driver }, now);
  }

  /**
   * WHAT THE DRIVER SAID ON THE TELEPHONE. A time is the one the load is held to from now on, and whoever sent it hears it at once, as if
   * the driver had tapped it; the case then clears by itself, and comes back when that time passes too. “Delivered already” is not for
   * staff to record: the driver is asked in their app to do it, with the receiver's name or code.
   */
  async driverSaid(caseId: string, what: DriverSaid, staff: Signer, now: number = Date.now()): Promise<FlagCase> {
    const c = this.requireLive(caseId);
    const { f, driver } = this.lateLoad(c);
    if (what === 'delivered') {
      await this.askDriver(f, true);
      return this.cases.acted(caseId, staff, { act: 'driver_said', party: 'driver', who: driver, said: what }, now);
    }
    this.dispatch.stillComingToldStaff(f.freightId, what, now);
    this.cases.acted(caseId, staff, { act: 'driver_said', party: 'driver', who: driver, said: what }, now);
    this.cases.sync(now);
    return this.cases.get(caseId);
  }

  /* ------------------------------------------------------------------------------------------------- inside -- */

  private requireLive(caseId: string): FlagCase {
    const c = this.cases.get(caseId);
    if (c.state !== 'open' && c.state !== 'taken') throw refused('INVALID_STATE', said('refuse.caseReach.theCaseIsClosed'));
    return c;
  }

  private requireParty(c: FlagCase, party: CasePartyKind, of: string | undefined, now: number): Pick<Reachable, 'name' | 'phone'> {
    const about = this.about(c);
    const p = party === 'fleet' ? (about.freight ? this.fleetsFor(c, about.freight, now).find((x) => x.did === of) : undefined) : this.partiesOf(about, c).find((x) => x.party === party);
    if (!p) throw refused('NOT_FOUND', said('refuse.caseReach.nobodyOfThatKind'));
    return p;
  }

  private lateLoad(c: FlagCase): { f: Freight; driver: string } {
    const f = this.about(c).freight;
    if (c.kind !== 'Load_Not_Arrived' || !f || f.status !== 'in_transit' || !f.claimedBy) throw refused('INVALID_STATE', said('refuse.caseReach.notALateLoad'));
    return { f, driver: this.drivers.find(f.claimedBy)?.displayName ?? '' };
  }

  /** From when the driver may be asked again, where they were asked from this case a moment ago. */
  private askAgainAt(c: FlagCase, now: number): string | undefined {
    const last = [...c.history].reverse().find((e) => e.act === 'asked_driver' || (e.act === 'driver_said' && e.said === 'delivered'));
    const from = last ? Date.parse(last.at) + ASK_AGAIN_MIN * 60_000 : 0;
    return from > now ? new Date(from).toISOString() : undefined;
  }

  private async askDriver(f: Freight, delivered = false): Promise<void> {
    const words = delivered
      ? noticeOf(said('caseReach.record.title', { code: f.code }), said('caseReach.record.body', { dest: f.destLabel }))
      : noticeOf(said('caseReach.ask.title', { code: f.code }), said('caseReach.ask.body', { dest: f.destLabel }));
    await this.notifications.notify(f.claimedBy!, { kind: 'order_late', ...words, tag: `freight:${f.freightId}:late`, data: { freightId: f.freightId }, link: driverLoadLink(f.freightId) });
  }

  /** What the case is about: a load, a parcel or a bag by its code. A shop, a hub and a driver are found with their people. */
  private about(c: FlagCase): Subject {
    const parcel = tryGet(() => this.parcels.get(c.subject));
    if (parcel) return { parcel, tote: parcel.toteId ? tryGet(() => this.totes.requireById(parcel.toteId!)) : undefined, opens: { kind: 'parcels', ref: parcel.parcelId } };
    const freight = this.dispatch.freightByCode(c.subject);
    if (freight) return { freight, opens: { kind: 'loads', ref: freight.code } };
    const tote = tryGet(() => this.totes.requireByCode(c.subject));
    if (tote) return { tote, opens: { kind: 'bags', ref: tote.code } };
    return {};
  }

  private partiesOf(about: Subject, c: FlagCase): Reachable[] {
    // One nobody took has no driver yet, and whoever receives it cannot help: its sender, and the fleets below (fleetsFor).
    if (about.freight) return this.ofLoad(about.freight).filter((p) => c.kind !== 'Load_Not_Taken' || p.party === 'sender');
    // 2026-12-30 — sold in a chat, and its seller does not answer: the two of them first, then the shop where one of them stands.
    if (about.parcel?.sale) return [...this.ofSale(about.parcel), ...this.ofParcel(about.parcel, about.tote).filter((p) => p.party !== 'shop_from' || c.kind !== 'Sale_Unanswered')];
    if (about.parcel) return this.ofParcel(about.parcel, about.tote);
    if (about.tote) return this.ofBag(about.tote);
    const shop = this.agents.list().find((a) => a.shopName === c.subject);
    if (shop) return some(this.shop('shop', shop.did));
    const hub = this.mdps.list().find((m) => m.name === c.subject);
    if (hub) return some(this.hub(hub.mdpId));
    const driver = this.drivers.byBadge(c.subject);
    return driver ? this.driverAndOffice(driver.did) : [];
  }

  /**
   * 2026-12-29 — THE FLEETS THAT COULD CARRY A LOAD NOBODY TAKES: active and taking work, of the country it is picked up in, with a vehicle
   * on the road that bears its weight and has what it needs. The one whose office is nearest first. Staff call them and say which load it
   * is: a driver of theirs takes it, or their office gives it to one, as with any load on the board.
   */
  private fleetsFor(c: FlagCase, f: Freight, now: number): Array<CaseFleet & { phone: () => string | undefined }> {
    if (c.kind !== 'Load_Not_Taken' || !this.vehicles || !untakenClock(f)) return [];
    const country = (f.pickupCountry ?? countryNear(f.pickupLocation))?.toUpperCase();
    if (!country) return [];
    return this.managers
      .list()
      .filter((m) => (m.jurisdiction ?? NETWORK_JURISDICTION).toUpperCase() === country && !this.managers.workBlockOf(m.did, now))
      .map((m) => {
        const fits = this.vehicles!.list({ managerDid: m.did, status: 'ACTIVE' }).filter(
          (v) => v.capacityKg >= f.weightKg && !(v.truckSubtype && excludedByShipper(v.truckSubtype, f.excludedBodies)) && this.dispatch.vehicleCanCarryFreight(v, f.freightId),
        );
        const km = m.location && f.pickupLocation ? Math.round(haversineKm(m.location, f.pickupLocation)) : undefined;
        return {
          did: m.did,
          name: m.tradingName || m.companyName,
          vehicles: fits.length,
          atWork: fits.filter((v) => this.fleet?.activeForVehicle(v.vehicleId)).length,
          ...(km !== undefined && Number.isFinite(km) ? { km } : {}),
          held: Boolean(m.contactPhone?.trim()),
          phone: () => m.contactPhone,
        };
      })
      .filter((x) => x.vehicles > 0)
      .sort((a, b) => (a.km ?? Infinity) - (b.km ?? Infinity) || b.vehicles - a.vehicles);
  }

  /** A load: its driver, the driver's office, who sent it, and the contact the sender named at the door. */
  private ofLoad(f: Freight): Reachable[] {
    const office = this.dispatch.carrierOf(f);
    const contact = f.instructions;
    return [
      ...(f.claimedBy ? this.driverAndOffice(f.claimedBy, f.carriage?.plate, office) : some(this.office(office))),
      ...some(this.sender(this.dispatch.senderDidOf(f), office, f.senderParty?.name ?? f.contract?.shipperName)),
      ...(contact?.contactName || contact?.contactPhone
        ? [{ party: 'receiver' as const, name: contact.contactName ?? f.consignee?.name ?? f.destLabel, line: f.destLabel, held: Boolean(contact.contactPhone), phone: () => contact.contactPhone }]
        : []),
    ];
  }

  /** A parcel: whoever has it now first, then the two shops on its way, and the store it came from. */
  private ofParcel(p: Parcel, tote?: Tote): Reachable[] {
    const leg = [...(p.custody ?? [])].reverse().find((l) => !l.to);
    const holder = p.status === 'On_Bus' ? ((tote ? (tote.carriedBy ?? tote.claimedBy) : undefined) ?? (leg?.holderKind === 'driver' ? leg.holderId : undefined)) : undefined;
    return [
      ...(holder ? this.driverAndOffice(holder) : []),
      ...(p.status === 'At_MDP' && p.atMdpId ? some(this.hub(p.atMdpId)) : []),
      ...some(this.shop('shop_from', p.originAgentDid)),
      ...(p.destAgentDid !== p.originAgentDid ? some(this.shop('shop_to', p.destAgentDid)) : []),
      ...(p.vendorId && this.vendors.has(p.vendorId) ? some(this.sender(this.vendors.get(p.vendorId).did)) : []),
    ];
  }

  private ofSale(p: Parcel): Reachable[] {
    const both = this.sales?.toCall(p.parcelId);
    if (!both) return [];
    return (['seller', 'buyer'] as const).map((party) => ({ party, name: both[party].name, held: Boolean(both[party].phone), phone: () => both[party].phone }));
  }

  private ofBag(t: Tote): Reachable[] {
    const holder = t.carriedBy ?? t.claimedBy;
    return [...(holder ? this.driverAndOffice(holder) : []), ...some(this.shop('shop', t.locationId)), ...some(this.hub(t.locationId))];
  }

  private driverAndOffice(did: string, plate?: string, office?: string): Reachable[] {
    const d = this.drivers.find(did);
    const vehicle = plate ?? tryGet(() => this.fleet?.vehicleForDriver(did)?.plate);
    const line = [d?.badgeId, vehicle].filter(Boolean).join(' · ');
    const driver: Reachable | undefined = d && {
      party: 'driver',
      name: d.displayName,
      ...(line ? { line } : {}),
      held: this.drivers.hasPhone(did),
      // A courier has a file of their own in the console (Papers); a fleet's driver is their fleet's.
      ...(d.managerDid ? {} : { opens: { kind: 'drivers' as const, ref: did } }),
      ...(this.fleet ? { atWork: this.fleet.atWork(did) } : {}),
      takesNotices: this.notifications.subscriptionsFor(did).length > 0,
      stop: whoOf('driver', did),
      phone: (requester) => this.drivers.phoneForStaff(did, requester, PURPOSE),
    };
    return [...some(driver), ...some(this.office(office ?? d?.managerDid))];
  }

  /** A fleet's office. A courier who drives for themselves has none: their own identity is no fleet's. */
  private office(did: string | undefined): Reachable | undefined {
    const m = did ? tryGet(() => this.managers.get(did)) : undefined;
    return m ? { party: 'office', name: m.tradingName || m.companyName, held: Boolean(m.contactPhone?.trim()), stop: whoOf('fleet', m.did), phone: () => m.contactPhone } : undefined;
  }

  private shop(party: 'shop' | 'shop_from' | 'shop_to', did: string | undefined): Reachable | undefined {
    const a = did ? this.agents.find(did) : undefined;
    return a ? { party, name: a.shopName, held: this.agents.hasPhone(a.did), opens: { kind: 'shops', ref: a.shopName }, stop: whoOf('shop', a.did), phone: (requester) => this.agents.phoneForStaff(a.did, requester, PURPOSE) } : undefined;
  }

  private hub(id: string | undefined): Reachable | undefined {
    const m = id ? (this.mdps.find(id) ?? this.mdps.byDid(id)) : undefined;
    return m ? { party: 'hub', name: m.name, held: Boolean(m.contactPhone?.trim()), opens: { kind: 'hubs', ref: m.mdpId }, stop: whoOf('hub', m.mdpId), phone: () => m.contactPhone } : undefined;
  }

  /**
   * WHO SENT IT: a business or a store by the number on its own contact card, a shop by the number it signed up with. A person signs in
   * with their number and we keep only its mark, so there is none to call: they and the driver write to each other in the app. The carrier's own office,
   * where it typed the load in, is its office above and not its sender.
   */
  private sender(did: string | undefined, office?: string, name?: string): Reachable | undefined {
    if (!did || did === office) return name ? { party: 'sender', name, held: false, phone: () => undefined } : undefined;
    const shop = this.agents.find(did);
    if (shop) return { party: 'sender', name: shop.shopName, held: this.agents.hasPhone(shop.did), opens: { kind: 'shops', ref: shop.shopName }, phone: (requester) => this.agents.phoneForStaff(did, requester, PURPOSE) };
    const company = tryGet(() => this.entities.byDid(did));
    const store = this.vendors.byDid(did);
    const card = company ? this.cards.of(company.entityId) : undefined;
    const phone = card?.phone || card?.phoneAlt;
    // A person who sends for themselves has no name we show to anybody: the console says so in words.
    return { party: 'sender', name: store?.name ?? company?.name ?? name ?? '', ...(card?.contactName ? { line: card.contactName } : {}), held: Boolean(phone), phone: () => phone };
  }
}

/** The load as staff read it before they call. */
function loadOf(f: Freight): CaseLoad {
  const waits = untakenClock(f);
  return {
    freightId: f.freightId,
    code: f.code,
    status: f.status,
    from: f.pickupLabel,
    to: f.destLabel,
    ...(f.pickedUpAt ? { takenOverAt: f.pickedUpAt } : {}),
    ...(f.carriage?.plate ? { plate: f.carriage.plate } : {}),
    ...(f.overdue ? { expectedAt: f.overdue.expectedAt } : {}),
    ...(f.overdue?.askedAt ? { askedAt: f.overdue.askedAt } : {}),
    ...(f.overdue?.toldAt ? { toldAt: f.overdue.toldAt } : {}),
    ...(f.overdue?.said ? { said: f.overdue.said.when, saidAt: f.overdue.said.at } : {}),
    ...(waits
      ? {
          offeredSince: new Date(waits.since).toISOString(),
          ...(f.scheduledPickupAt ? { pickupAt: f.scheduledPickupAt } : {}),
          what: f.description,
          weightKg: f.weightKg,
          ...(f.maxSpend != null ? { most: f.maxSpend } : {}),
          ...(f.postedCurrency ? { currency: f.postedCurrency } : {}),
          ...(f.commitMode === 'negotiate' ? { driversNamePrice: true } : {}),
          ...(f.untaken?.toldAt ? { toldAt: f.untaken.toldAt } : {}),
        }
      : {}),
  };
}

function some<T>(x: T | undefined): T[] {
  return x === undefined ? [] : [x];
}

function tryGet<T>(get: () => T | undefined): T | undefined {
  try {
    return get() ?? undefined;
  } catch {
    return undefined;
  }
}
