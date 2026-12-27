import { Injectable, Optional } from '@nestjs/common';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { dangerousGoodsGapSaid } from './cargo.types';
import { requireNoGoodsWithOwnRules, unionPassageBetween } from './country';
import { fiscalCodesFor, fiscalIndemnityFor, refuseStaffWord } from './fiscal-codes';
import { FxService } from '../../foundation/money/fx.service';
import { ruleRefuses } from '../../foundation/http/api-rules';
import { tempRangeGapSaid } from './heavy-cargo';
import { incotermEntry } from '../../foundation/incoterms/catalogue';
import { PresenceService } from '../../foundation/presence/presence.service';
import { BusinessClientService } from './business-client.service';
import { clientRefOf, type ClientRef } from './business-client.types';
import { BusinessService } from './business.service';
import { CarriageContractService, isDay } from './carriage-contract.service';
import type { ContractRef } from './carriage-contract.types';
import { DispatchService } from './dispatch.service';
import type { Freight, InboundReceiver } from './dispatch.types';
import { SiteService } from './site.service';
import { doorShutOn } from './receiving-door';
import { EntityService } from '../../foundation/entity/entity.service';
import type { RegisterFreightDto } from './pudo.dto';
import { countryNear } from './geo-gazetteer';
import { AddressSearchService } from './geocoder';
import { MollieConnectService } from '../../foundation/mollie/mollie-connect.service';
import { directPayWayOf } from '../../foundation/mollie/mollie.types';
import { PersonService } from './person.service';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { ShipperCodesService, clientCoder } from './shipper-codes.service';
import { refused } from './notice-words/refuse';
import { withPacking } from './packing';
import { countryName, said } from './notice-words/say';

/** 2026-12-27 — how far from any place we know a delivery may be and still be in the pickup's country, where no map service says. */
const FAR_FROM_TOWN_KM = 250;

/**
 * POSTING A LOAD — one way, whoever posts it: a person in an app, or a business's own system with its key (round 12:
 * "Post, send in, take at its price"). Moved out of the controller so the two doors carry the same checks in the same
 * words (rule-match-the-board): a term switched on for both countries, an order under a contract linked to this
 * business, a client of its own, the GS1 prefix it holds.
 *
 * `checkOnly` is a test key's post: every check runs and the load is worked out, and nothing is kept, numbered, coded,
 * announced or noted.
 */
@Injectable()
export class LoadPostingService {
  constructor(
    private readonly dispatch: DispatchService,
    private readonly presence: PresenceService,
    private readonly clients: BusinessClientService,
    @Optional() private readonly contracts?: CarriageContractService,
    @Optional() private readonly businesses?: BusinessService,
    @Optional() private readonly shipperCodes?: ShipperCodesService,
    // Inbound, reading A: a load addressed to a business by the code of one of its receiving points.
    @Optional() private readonly sites?: SiteService,
    @Optional() private readonly entities?: EntityService,
    // 2026-11-13 — a person posting a load: their fingerprint, for a country's test list (unusual loads, U5).
    @Optional() private readonly persons?: PersonService,
    // 2026-11-24 — a declared value in lei, for Romania's threshold of RON 10,000.
    @Optional() private readonly fx?: FxService,
    // 2026-11-24 — whether a person may pay the driver at pickup by QR (route plan part 9; the payments plan, 2b).
    @Optional() private readonly mollie?: MollieConnectService,
    // 2026-12-27 — the country a pin is in, anywhere in the world, as the map service says it.
    @Optional() private readonly places?: AddressSearchService,
  ) {}

  /**
   * 2026-12-27 — THE COUNTRY A PIN IS IN: as the map service says it, which knows every country and its border; where it cannot say
   * (none set, out of reach), the country of the nearest place we know, within 60 km — or nothing.
   */
  async countryOf(at: { lat: number; lng: number }): Promise<string | undefined> {
    return (await this.places?.countryAt(at)) ?? countryNear(at);
  }

  /**
   * 2026-12-27 — A PERSON'S LOAD, WITH THE COUNTRIES ITS TWO PINS ARE IN, before it is posted. The places we know are those of the
   * countries we work in: a load from Utrecht to Berlin had its destination in no country we knew, and was written down as going to
   * the Netherlands — on its consignment note, and for every rule between the two. What the map service says is taken before anything
   * a caller says: a pin is where the goods go.
   */
  async withItsCountries(dto: RegisterFreightDto, actor: IntrospectionResult): Promise<RegisterFreightDto> {
    if (actor?.role !== 'consumer' || !this.places) return dto;
    const pickupCountry = await this.places.countryAt(dto.pickupLocation);
    const destCountry = dto.destLocation ? await this.places.countryAt(dto.destLocation) : undefined;
    return { ...dto, ...(pickupCountry ? { pickupCountry } : {}), ...(destCountry ? { destCountry } : {}) };
  }

  /**
   * 2026-11-24 — WHEN A PERSON MAY PAY FOR A LOAD THEY POST, IN A COUNTRY (route plan part 9; the owner: "sender can choose", and
   * "the system will choose the right method depending on the country without the user noticing it"): to the driver at pickup,
   * where the driver can ask for it by QR (the payments plan, 2b); now, held until delivery, where a company of ours may hold
   * money there; or, where neither, to the driver directly, as always. How each is paid is the country's, never theirs to pick.
   */
  payWaysIn(country: string): Array<'at_pickup' | 'held' | 'direct'> {
    const code = country.toUpperCase();
    const ways: Array<'at_pickup' | 'held' | 'direct'> = [];
    if (directPayWayOf(code) === 'mollie' && this.mollie?.via()) ways.push('at_pickup');
    if (this.entities?.forJurisdiction(code) && this.presence.can(code, 'holdFloat')) ways.push('held');
    return ways.length ? ways : ['direct'];
  }

  /** A declared value in lei, where the rate is known; nothing where it is not. */
  private inRon(v: { amount: number; currency: string } | undefined): number | undefined {
    if (!v) return undefined;
    if (v.currency.toUpperCase() === 'RON') return v.amount;
    try {
      return this.fx?.convert(v.amount, v.currency.toUpperCase() as never, 'RON' as never);
    } catch {
      return undefined;
    }
  }

  post(dto: RegisterFreightDto, actor: IntrospectionResult, checkOnly = false): Freight {
    // 2026-12-09 — S7: the sender's word on what it sends — its goods, its codes and why none is needed — is the sender's own. Its
    // doors refuse staff whole (the dispatch/freight door); here, as a second line, staff giving any of the word are refused first.
    refuseStaffWord(dto.fiscalCodes, actor, dto.noGoodsWithOwnRules);
    // 2026-12-24 — several packages, a line for each kind: their count and weight are the load's from here on (packing.ts), so the
    // codes given to its packages, the fiscal codes' threshold and the vehicle it needs are worked out from what it really is.
    dto = withPacking(dto).load;
    // 2026-11-13 — A PERSON POSTS A LOAD FROM THE SEND APP (unusual loads, U5). Where SeeBuyGet only matches, they pay the driver
    // directly at the price they agree; where a company of ours takes the money, paying up front is coming (part 3b) and it is
    // refused until then — never a load nobody is billed for. Asked before anything is worked out.
    const person = actor?.role === 'consumer' ? this.personMayPost(dto, actor) : undefined;
    // 2026-12-27 — to or from a country under sanctions, whoever posts it: not before the lawyer's answer is written down in the
    // console (country-payment.service.ts). A place anywhere can be found now, so this is said here rather than left to a map.
    for (const end of [person?.pickupCountry ?? dto.pickupCountry, person?.destCountry ?? dto.destCountry]) {
      if (this.presence.waitsForTheLawyer(end)) throw refused('FORBIDDEN', said('refuse.loadPosting.notToOrFrom', { name: countryName(catalogueEntry(end)?.name ?? end!, end!) }));
    }
    // FB0b — the DTO carries dimensions as {l,w,h} (the shape every other measured route uses); the service
    // takes the orientation-free tuple. Convert here, as createInbound/accept already do.
    const dimensionsCm: [number, number, number] | undefined = dto.dimensionsCm ? [dto.dimensionsCm.l, dto.dimensionsCm.w, dto.dimensionsCm.h] : undefined;
    // FB0c — whoever posted it is who negotiates for it. Read straight off the actor rather than through
    // actingDid: a bulletin freight posted with no identity legitimately has no owner, and must not 403 here.
    // CL1 — refuse a term this country has not switched on, before the load exists rather than after.
    this.requireActiveTerm(dto.incoterm, dto.pickupCountry, dto.destCountry);
    // B2 — a business's DID is shared by everybody in it, so the person who posted is kept by name as well.
    // 2026-12-22 — CMR box 1 for a person's load (Art. 6(1)(b)): the name and address they confirmed for it. Only what they confirmed: the
    // address in their Settings is never put on a note the driver reads without their word; without it, the note says none was given.
    const { forClientId, contractId, deliverOn, orderRef, receivingPoint, receiverRef, noGoodsWithOwnRules, fiscalCodes: fiscalGiven, payWay: _payWay, sender: senderGiven, ...load } = dto;
    // Inbound, reading A: "deliver to" a business's receiving point — its place is where the load goes, by its own name.
    const receiving = receivingPoint ? this.receivingPointOf(receivingPoint) : undefined;
    if (receiving) {
      load.destLabel = `${receiving.name} — ${receiving.siteName}`;
      load.destLocation = { lat: receiving.location.lat, lng: receiving.location.lng };
    }
    // 2026-12-25 — ORDERED FOR A DAY ITS DOOR TAKES NOTHING, by the receiving hours its receiver keeps there: refused here, in words,
    // before the load exists — its carrier's plan would leave it out for the same reason, and a driver would stand at a closed door.
    // By its week, or by a single day it keeps closed (a holiday).
    const door = receiving && deliverOn && isDay(deliverOn) ? this.sites?.receivingDoorAt(receiving.receiver.siteId) : undefined;
    if (receiving && deliverOn && door && doorShutOn(door, deliverOn)) {
      throw refused('INVALID_INPUT', said('refuse.loadPosting.doorClosedThatDay', { name: receiving.name, place: receiving.siteName, day: deliverOn }), { field: 'deliverOn' });
    }
    // GS1 — a business posting its OWN goods gives its packages SSCCs under its prefix, when it holds one. Asked before
    // the load exists, so a load is never posted with some packages coded and others not. A client's goods carry the
    // CLIENT's code (round 20: the prefix on the client's record), never the forwarder's.
    const coder = actor?.role === 'business' && actor.tenant ? (forClientId ? clientCoder(actor.tenant, forClientId) : actor.tenant) : undefined;
    this.shipperCodes?.assertCanIssue(coder, dto.packages);
    // Dangerous goods come with their UN number from this door as from every other (the gaps check, 2026-10-29).
    const dangerous = dangerousGoodsGapSaid(dto.natureCode, dto.dangerousGoods);
    // Registered as the API's rule 'dangerous-goods-un-number' (api-rules.ts), in force from release: a rule this door gains
    // from now on is written there first, and a company's system is warned before it is refused.
    if (dangerous && ruleRefuses('dangerous-goods-un-number')) throw refused('FIELD_REQUIRED', dangerous, { field: 'dangerousGoods' });
    // 2026-11-03 — the range goods carried cold are kept in, where the sender gives one: kept on the load as the air
    // import's road leg keeps it, so the offers, the readings and the note hold it. Refused here, in words, rather than
    // kept on goods nobody carries cold, or dropped for a lowest that is not below the highest.
    const cold = tempRangeGapSaid(dto.natureCode, dto.tempRange);
    if (cold) throw refused('VALIDATION_FAILED', cold, { field: 'tempRange' });
    // 2026-11-22 — TO ANOTHER EU COUNTRY (BG-2): no customs list what is inside, so the poster's word that it holds no alcohol,
    // tobacco, medicines or weapons; medicines by its kind of goods are refused whatever is said. Its two countries as the load
    // will have them: a person's from the pins, anyone else's as they said.
    const passage = unionPassageBetween(person?.pickupCountry ?? dto.pickupCountry, person?.destCountry ?? dto.destCountry);
    requireNoGoodsWithOwnRules(passage, noGoodsWithOwnRules, 'noGoodsWithOwnRules', dto.natureCode);
    // 2026-11-23 — taken over or delivered in Romania or Bulgaria: its UIT or UTN, or the sender's word, with why, that none is
    // needed (fiscal-codes.ts). A company's system is warned before the rule refuses it (api-rules.ts); a person is asked today.
    const valueRon = this.inRon(dto.declaredValue);
    const byStaff = actor?.role === 'operator';
    const fiscalCodes = fiscalCodesFor(fiscalGiven, { pickupCountry: person?.pickupCountry ?? dto.pickupCountry, destCountry: person?.destCountry ?? dto.destCountry, weightKg: dto.weightKg, ...(valueRon !== undefined ? { valueRon } : {}) }, { now: Date.now(), by: actor?.actorName ?? actor?.did }, () => ruleRefuses('ro-bg-fiscal-codes'));
    // 2026-11-24 — and the sender's certification of them (the owner: "a required tick"), with a system warned first. A load staff
    // post goes without it and waits for the sender's own (S7).
    const fiscalIndemnity = byStaff ? undefined : fiscalIndemnityFor(fiscalGiven, fiscalCodes, { now: Date.now(), by: actor?.actorName ?? actor?.did }, () => ruleRefuses('ro-bg-fiscal-indemnity'));
    const posted = this.dispatch.registerFreight(
      // 2026-11-15 — it names who receives it: a delivery code once a driver has it (the owner: "yes").
      { ...load, dimensionsCm, ...(person ?? {}), ...(person && senderGiven ? { senderParty: { name: senderGiven.name, address: senderGiven.address } } : {}), ...(passage ? { withinUnion: { ...passage, saidNoneAt: new Date().toISOString() } } : {}), ...(fiscalCodes.length ? { fiscalCodes } : {}), ...(fiscalIndemnity ? { fiscalIndemnity } : {}), ...(byStaff && fiscalCodes.length ? { fiscalWordAwaited: true as const } : {}), ...(dto.buyerMobile?.trim() || dto.receiverEmail?.trim() ? { codeForReceiver: true } : {}), ...this.contractOrder(actor, contractId, deliverOn, orderRef), ...(receiving ? { receiver: receiving.receiver, ...(receiverRef ? { receiverRef } : {}) } : {}), bodyHint: dto.bodyHint as never, excludedBodies: dto.excludedBodies as never, postedByDid: actor?.did, ...(actor?.role === 'business' && actor.actorName ? { postedByName: actor.actorName } : {}), ...this.onBehalfOf(actor, forClientId) },
      Date.now(),
      checkOnly,
    );
    if (checkOnly) return posted;
    // …and WHICH person, kept by the business itself and never on the load, which every carrier on the board reads:
    // it is who the receipt goes to when the load is delivered.
    this.businesses?.notePosted(posted.freightId, actor);
    this.shipperCodes?.issue(posted.freightId, coder, posted.packages);
    return posted;
  }

  /**
   * 2026-11-13 — WHETHER A PERSON MAY POST THIS LOAD, and what their load is (unusual loads, U5): where its pickup is (its pin's
   * country, from the places we know), open there, on the test list where the country is being tested, and only where SeeBuyGet
   * only matches — there the person pays the driver directly. Always negotiated: a person names no rate; drivers name prices.
   * A person posts for themselves: no contract, client or receiving point.
   */
  private personMayPost(dto: RegisterFreightDto, actor: IntrospectionResult): { pickupCountry: string; destCountry: string; commitMode: 'negotiate'; betweenParties?: true; sellerEntityId?: string; escrow?: true } {
    if (dto.contractId || dto.forClientId || dto.receivingPoint) throw refused('FORBIDDEN', said('refuse.loadPosting.aPersonPostsALoad'));
    const country = (dto.pickupCountry?.toUpperCase() || countryNear(dto.pickupLocation)) ?? '';
    if (!country) throw refused('VALIDATION_FAILED', said('refuse.loadPosting.weCannotTellWhichCountry'), { field: 'pickupLocation' });
    const dest = dto.destCountry?.toUpperCase() || (dto.destLocation ? this.goesTo(dto.destLocation, country) : country);
    if (!dest) throw refused('VALIDATION_FAILED', said('refuse.loadPosting.weCannotTellWhereItGoes'), { field: 'destLocation' });
    const name = catalogueEntry(country)?.name ?? country;
    if (!this.presence.can(country, 'takeIn')) throw refused('FORBIDDEN', said('refuse.loadPosting.seebuygetDoesNotCarryLoads', { name: countryName(name, country) }));
    if (this.presence.closedTo(country, this.persons?.findByDid(actor.did ?? '')?.phoneHash)) this.presence.requireTester(country, undefined, said('refuse.presence.what.postingALoad'));
    if (!dto.contactPhone?.trim()) throw refused('FIELD_REQUIRED', said('refuse.loadPosting.giveANumberTheDriver'), { field: 'contactPhone' });
    // 2026-11-13 — where a company of ours takes the money, the person pays it when they accept a price, and it is held until the
    // load is delivered (part 3b, the owner: "kept in escrow until delivery is accomplished").
    // 2026-11-24 — or, where the driver can ask for it by QR, paid to the driver at pickup, as the person chooses (part 9).
    const ways = this.payWaysIn(country);
    if (dto.payWay && !ways.includes(dto.payWay)) {
      throw refused('INVALID_INPUT', said(dto.payWay === 'at_pickup' ? 'refuse.loadPosting.payAtPickupNotOffered' : 'refuse.loadPosting.payNowNotOffered', { name: countryName(name, country) }), { field: 'payWay' });
    }
    const way = dto.payWay ?? (ways.includes('held') ? 'held' : ways[0]);
    const company = this.entities?.forJurisdiction(country);
    if (way === 'held' && company) return { pickupCountry: country, destCountry: dest, commitMode: 'negotiate', sellerEntityId: company.entityId, escrow: true };
    return { pickupCountry: country, destCountry: dest, commitMode: 'negotiate', betweenParties: true };
  }

  /**
   * 2026-12-27 — The country a load goes to, where no map service says it: that of the nearest place we know. Far from any, it is the
   * pickup's only where the nearest we know for a long way round is in the pickup's country (a farm far from any town). Else nothing:
   * the person is asked again, and the load is never written down as going where it does not.
   */
  private goesTo(at: { lat: number; lng: number }, pickupCountry: string): string | undefined {
    return countryNear(at) ?? (countryNear(at, FAR_FROM_TOWN_KM) === pickupCountry ? pickupCountry : undefined);
  }

  /**
   * The receiving point a "deliver to" code names, and the business it is: refused in words when it names none — a load
   * is never sent to a place nobody could find, nor quietly posted without its receiver.
   */
  receivingPointOf(code: string): { receiver: InboundReceiver; name: string; siteName: string; location: { lat: number; lng: number } } {
    const site = this.sites?.byReceivingCode(code);
    const entity = site ? this.entities?.find(site.entityId) : undefined;
    if (!site || !entity) throw refused('INVALID_INPUT', said('refuse.loadPosting.noReceivingPointCode', { code: code.trim() }), { field: 'receivingPoint' });
    const glns = { ...(entity.business?.gln ? { gln: entity.business.gln } : {}), ...(site.gln ? { siteGln: site.gln } : {}) };
    return { receiver: { entityId: entity.entityId, siteId: site.siteId, name: entity.name, siteName: site.name, ...glns }, name: entity.name, siteName: site.name, location: site.location };
  }

  /** The client an expeditor sends for — one of its own, or nobody's. */
  onBehalfOf(actor: IntrospectionResult, clientId: string | undefined): { onBehalfOf?: ClientRef } {
    if (!clientId) return {};
    if (actor?.role !== 'business' || !actor.tenant) throw refused('FORBIDDEN', said('refuse.loadPosting.onlyABusinessSendsFor'));
    return { onBehalfOf: clientRefOf(this.clients.require(actor.tenant, clientId)) };
  }

  private requireActiveTerm(incoterm: string | undefined, pickupCountry?: string, destCountry?: string): void {
    const term = incotermEntry(incoterm);
    if (!term) return;
    if (!pickupCountry?.trim() || !destCountry?.trim()) {
      throw refused('TERM_NOT_ACTIVE', said('refuse.loadPosting.tradeTermNamesABorder', { term: term.code }));
    }
    const ends: Array<{ country: string; direction: 'origin' | 'destination' }> = [
      { country: pickupCountry.trim(), direction: 'origin' },
      { country: destCountry.trim(), direction: 'destination' },
    ];
    for (const end of ends) {
      const allowed = this.presence.resolve(end.country).incoterms[end.direction];
      if (!allowed.includes(term.code)) {
        throw refused('TERM_NOT_ACTIVE', said(end.direction === 'origin' ? 'refuse.loadPosting.termNotOnAsOrigin' : 'refuse.loadPosting.termNotOnAsDestination', { term: term.code, country: end.country.toUpperCase() }));
      }
    }
  }

  private contractOrder(actor: IntrospectionResult, contractId: string | undefined, deliverOn: string | undefined, orderRef?: string): { contract?: ContractRef; deliverOn?: string; orderRef?: string } {
    if (!contractId) {
      if (deliverOn) throw refused('INVALID_INPUT', said('refuse.loadPosting.aDeliveryDayBelongsTo'), { field: 'contractId' });
      return {};
    }
    if (actor?.role !== 'business' || !actor.tenant) throw refused('FORBIDDEN', said('refuse.loadPosting.onlyTheBusinessThatLinked'));
    if (!this.contracts) throw refused('INVALID_STATE', said('refuse.loadPosting.contractsAreNotRunningIn'));
    if (!deliverOn || !isDay(deliverOn)) throw refused('FIELD_REQUIRED', said('refuse.loadPosting.sayWhichDayItMust'), { field: 'deliverOn' });
    // "Today" is the carrier's: an order is for a day on the clock of the fleet that must bring it.
    const linked = this.contracts.requireForShipper(actor.tenant, contractId);
    if (deliverOn < this.dispatch.fleetDay(linked.fleetDid)) throw refused('INVALID_INPUT', said('refuse.loadPosting.thatDayHasGoneAn'), { field: 'deliverOn' });
    const contract = this.contracts.orderable(linked, deliverOn);
    const ref = orderRef?.trim();
    // The shipper's own number is used once under a contract — the same rule a sheet is held to.
    if (ref && this.dispatch.contractOrderByRef(contractId, ref)) throw refused('CONFLICT', said('refuse.loadPosting.orderIsAlreadyWith', { ref, fleetName: contract.fleetName }), { field: 'orderRef' });
    return { contract, deliverOn, ...(ref ? { orderRef: ref } : {}) };
  }
}
