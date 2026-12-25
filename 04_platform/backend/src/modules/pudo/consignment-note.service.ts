import { fiscalNoteLines } from './fiscal-codes';
import { loadRuleMarkLines } from './load-rule-marks';
import { truckFlightWords } from './air-terminal.types';
import { workLines } from './load-work';
import { EntityService } from '../../foundation/entity/entity.service';
import { Injectable, OnModuleInit, Optional } from '@nestjs/common';
import { catalogueEntry } from '../../foundation/countries/catalogue';
import { EventBus } from '../../foundation/events/event-bus.service';
import { GlosEvent } from '../../foundation/events/glos-events';
import { positionWords } from './handover-position';
import { MailService } from '../../foundation/mail/mail.service';
import { appUrl } from '../../foundation/mail/mail.templates';
import { IntrospectionResult } from '../../foundation/auth/auth.types';
import { AccountService } from './account.service';
import { AgentService } from './agent.service';
import { DispatchService, namedReceiverOf, planHourOf } from './dispatch.service';
import { Freight, FreightTrackView } from './dispatch.types';
import type { LoadPassageView } from './load-passage.types';
import { DriverService } from './driver.service';
import { ImportService } from './import.service';
import { ExportService } from './export.service';
import { FreightClearingService } from './freight-clearing.service';
import { FleetManagerService } from './fleet-manager.service';
import { freightBand } from './heavy-cargo';
import { incotermEntry } from '../../foundation/incoterms/catalogue';
import { roadRegimeOf, type RoadRegime } from '../../foundation/carriage-law/catalogue';
import { coverLine } from './papers';
import { NETWORK_CURRENCY } from './pudo.config';
import { carriageCurrencyOf, countryCurrencyOf } from './load-money';

export { carriageCurrencyOf };
import { VendorService } from './vendor.service';
import { BusinessService } from './business.service';
import { ConsignmentNote, NoteParty } from './consignment-note.types';
import { consignmentNotePage, noteTime as when } from './consignment-note.page';
import { CommercialInvoiceService } from './commercial-invoice.service';
import { ShipperCodesService } from './shipper-codes.service';
import { exceptionsInWords } from './receiving';
import { said, type Said } from './notice-words/say';
import { TelemetryService } from './telemetry.service';
import { RO_SIGNAL_LOST_MIN, type TransportTelemetrySession } from './telemetry.types';
import { refused } from './notice-words/refuse';
import { KIND_ENGLISH, briefOf, volumeOf } from './packing';
import { ownPackingListLine } from './own-packing-list';
import { scannedAtDeliveryWords, scannedAtPickupWords } from './package-scan';

/**
 * Builds the consignment note for a load from what the network knows (see consignment-note.types.ts), renders it as
 * a printable page, decides who may read it, and — when the load is delivered — sends the shipper the receipt that
 * points at it.
 */
/**
 * Issue a link to a load's note for one of its parties, sent to an address. Nothing when it cannot be made.
 * `person` — the one it is sent to, when it goes to them as one of a business's people: it stops when they leave it.
 */
export type ReceiptLink = (freightId: string, forDid: string, sentTo: string, person?: string) => { url: string; until: string } | undefined;

/** Somebody a receipt is sent to. `business` — they are one of a business's people, and as which. */
interface ReceiptTo {
  address: string;
  name: string;
  personDid?: string;
  business?: { name: string; as: 'poster' | 'owner' };
}

@Injectable()
export class ConsignmentNoteService implements OnModuleInit {
  constructor(
    private readonly dispatch: DispatchService,
    private readonly drivers: DriverService,
    private readonly managers: FleetManagerService,
    private readonly agents: AgentService,
    private readonly vendors: VendorService,
    private readonly events: EventBus,
    private readonly imports: ImportService,
    @Optional() private readonly accounts?: AccountService,
    @Optional() private readonly mail?: MailService,
    // B2 — a customer's business is named as the sender. Optional so the specs that build this by hand keep compiling.
    @Optional() private readonly entities?: EntityService,
    // A business has no account email of its own: its receipt goes to its people, and it says which.
    @Optional() private readonly businesses?: BusinessService,
    // The papers the shipper adds to a load: its commercial invoice (box 5) and its packages' GS1 codes (box 6).
    @Optional() private readonly invoices?: CommercialInvoiceService,
    @Optional() private readonly codes?: ShipperCodesService,
    // 2026-11-24 — the GPS watch of RO e-Transport, on the note's custody chain (corridor compliance, slice 4).
    @Optional() private readonly telemetry?: TelemetryService,
    // 2026-12-11 — the leg to the port prints its export's latest customs step (the clearing-agent plan, part 4).
    @Optional() private readonly exportsFor?: ExportService,
    // 2026-12-12 — the clearing agents the shipper appointed on a load across a border read it as parties (part 7).
    @Optional() private readonly clearing?: FreightClearingService,
  ) {}

  onModuleInit(): void {
    this.events.subscribe<{ freightId: string }>(GlosEvent.Pudo.FreightDelivered, (e) => void this.sendReceipt(e.payload.freightId));
  }

  /* ------------------------------------------------------------------ who may read it -- */

  /** The sender, the carrier (driver or their fleet), or network staff. Anyone else is told the load does not exist. */
  requireReader(freightId: string, actor: IntrospectionResult | undefined): Freight {
    const f = this.dispatch.requireFreightPublic(freightId) as Freight;
    if (actor?.role === 'operator') return f;
    const did = actor?.did;
    if (did && this.isParty(f, did)) return f;
    throw refused('NOT_FOUND', said('refuse.consignmentNote.freightNotFound'));
  }

  /**
   * WHICH COPY THIS READER HOLDS: a party to the carriage reads the whole note; the business the load was sent to — at one
   * of its receiving points — reads the receiver's copy (ConsignmentNote.copy); anybody else is told there is no such load.
   */
  readerOf(freightId: string, actor: IntrospectionResult | undefined): { f: Freight; copy: 'full' | 'consignee' } {
    const f = this.dispatch.requireFreightPublic(freightId) as Freight;
    if (actor?.role === 'operator') return { f, copy: 'full' };
    const did = actor?.did;
    if (did && this.isParty(f, did)) return { f, copy: 'full' };
    if (did && this.isConsignee(f, did)) return { f, copy: 'consignee' };
    throw refused('NOT_FOUND', said('refuse.consignmentNote.freightNotFound'));
  }

  /** The business a load was sent to at one of its receiving points (inbound, reading A) — by its own identity. */
  isConsignee(f: Freight, did: string): boolean {
    return Boolean(f.receiver && did && this.consigneeDidOf(f) === did);
  }

  /** The receiving business's identity, where the load was sent to one of its receiving points. */
  consigneeDidOf(f: Freight): string | undefined {
    return f.receiver ? this.entities?.find(f.receiver.entityId)?.did : undefined;
  }

  isParty(f: Freight, did: string): boolean {
    if (f.postedByDid === did || f.claimedBy === did) return true;
    if (f.shipperDid && this.shipperDidOf(f) === did) return true;
    const fleet = this.carrierFleetOf(f);
    if (fleet && fleet === did) return true;
    // The fleet the sender contracted with answers for the order, whoever carried it: it reads the note.
    if (f.contract?.fleetDid && f.contract.fleetDid === did) return true;
    // 2026-12-12 — a clearing agent the shipper appointed on it, for either side of the border (part 7).
    if (this.isAgent(f, did)) return true;
    return false;
  }

  /** 2026-12-12 — a clearing agent on the load now: it reads the load and its invoice, and gives its side's customs numbers. */
  isAgent(f: Freight, did: string): boolean {
    return Boolean(this.clearing?.isAgentDid(f.freightId, did));
  }

  /**
   * The same set `isParty` tests against, as a list — for the archive, which has to freeze WHO may read a
   * document alongside the document. A frozen note outlives the relationships that produced it: a driver
   * leaves the fleet, a shop closes its account, and they are all still parties to a carriage that happened.
   */
  partiesOf(f: Freight): string[] {
    const dids = [f.postedByDid, f.claimedBy, this.shipperDidOf(f), this.carrierFleetOf(f), f.contract?.fleetDid];
    return [...new Set(dids.filter((d): d is string => Boolean(d)))];
  }

  /* ------------------------------------------------------------------ the note -- */

  /** The note as it reads now — for this reader, where it says the seals (see readsSealNumbers). */
  noteFor(freightId: string, reader?: IntrospectionResult, opts: { consignee?: boolean } = {}): ConsignmentNote {
    const f = this.dispatch.requireFreightPublic(freightId) as Freight;
    return this.build(f, { sealNumbers: this.readsSealNumbers(f, reader), ...(opts.consignee ? { consignee: true } : {}) });
  }

  /**
   * Round 35 — WHO READS A SEAL'S NUMBER (the user: "Fix both now"). The shipper that wrote it, and staff, always.
   * Anybody else — the carrier, whoever holds the tracking link — only once the goods are taken over: until then the
   * driver is to read each number off the door, and a number he could look up first would make that reading worth nothing.
   */
  readsSealNumbers(f: Freight, reader: IntrospectionResult | undefined): boolean {
    if (f.pickedUpAt || reader?.role === 'operator') return true;
    return Boolean(reader?.did) && this.isShipper(f, reader!.did!);
  }

  /** The business or store that sends the goods: the one that wrote the seals. */
  isShipper(f: Freight, did: string): boolean {
    return f.postedByDid === did || this.shipperDidOf(f) === did;
  }

  /** `sealNumbers` defaults to whether the goods are taken over: a copy frozen for every reader says them only then. */
  build(f: Freight, opts: { sealNumbers?: boolean; consignee?: boolean } = {}): ConsignmentNote {
    const sender = this.senderOf(f);
    const agent = f.onBehalfOf ? this.agentOf(f.postedByDid) : undefined;
    // Box 16 is who the sender contracted with; box 17 who carried it, where that is somebody else.
    const carried = this.carrierOf(f);
    const contracted = this.contractedCarrierOf(f, carried);
    const carrier = contracted ?? carried;
    const successive = contracted && carried ? [{ ...carried, ...(f.pickedUpAt ? { takenOverAt: f.pickedUpAt } : {}), ...(f.handOn?.via ? { via: f.handOn.via.fleetName } : {}) }] : undefined;
    // Which law: from the two countries, as they stood on the day the note was made out.
    const lane = roadRegimeOf(f.pickupCountry, f.destCountry, f.createdAt.slice(0, 10));
    // 2026-12-24 — of several packages, the space of them all: the load's own measurements are then the biggest one's, never the load's.
    const volume = f.packageLines ? (volumeOf(f.packageLines) ?? f.volumeM3) : f.dimensionsCm ? Math.round(((f.dimensionsCm[0] * f.dimensionsCm[1] * f.dimensionsCm[2]) / 1_000_000) * 1000) / 1000 : undefined;
    // The range the shipper asked it kept in, where it asked one (2026-11-03) — the one its readings are judged against.
    const band = freightBand(f);
    const documents: string[] = [];
    /*
     * THE CLEARANCE PACK FIRST, because that is what box 5 is for: the papers that travel WITH the
     * goods. A leg minted from a container carries the consignment's code as its external order id, and
     * the accepted papers hang off that — which is what makes this note the one place the information
     * gathers rather than a fifth place somebody has to type it.
     */
    if (f.externalOrderId) documents.push(...this.imports.papersOnNote(f.externalOrderId));
    const invoiceLine = this.invoices?.noteLine(f.freightId);
    if (invoiceLine) documents.push(invoiceLine);
    // The container the goods ride in is the first mark: the seals on its door are recorded against its number (ISO 17712).
    const marks = [...(f.containerNo ? [`Container ${f.containerNo}`] : []), ...(f.labelled ? [labelMark(f)] : []), ...ownMarks(f), ...(this.codes?.codesFor(f.freightId)?.codes.map((c) => `SSCC ${c}`) ?? [])];
    if (hasPackingList(f)) documents.push(`Packing list, ${f.packages} package${f.packages === 1 ? '' : 's'}`);
    // 2026-12-24 — …and the one its sender already had, attached to the load.
    const ownList = ownPackingListLine(f);
    if (ownList) documents.push(ownList);
    if (f.loadSafety?.securementPhotoRef) documents.push(`Photo of the secured load (${f.loadSafety.securementPhotoRef})`);
    if (f.tempReadings?.length) documents.push(`Temperature log, ${f.tempReadings.length} reading(s)`);
    if (f.unloadReport) documents.push(`Unload report, ${f.unloadReport.confirmed.length} item(s) confirmed`);
    if (f.proofOfDelivery?.photoRef) documents.push(`Photo of the goods as delivered (${f.proofOfDelivery.photoRef})`);
    // D9 — the photographs of what the receiver found at delivery: the damaged goods, always; the wrong ones, where taken.
    for (const x of f.proofOfDelivery?.exceptions ?? []) if (x.photoRefs?.length) documents.push(`Photo${x.photoRefs.length === 1 ? '' : 's'} of the goods found ${x.kind} at delivery (${x.photoRefs.join(', ')})`);
    const instructions: string[] = [];
    // Box 13 first for what customs reads (Art. 6(1)(j)): the sender's own instructions for it, and a bonded load's licence.
    if (f.customsInstructions) instructions.push(`For customs: ${f.customsInstructions}`);
    // 2026-12-11 — the clearing-agent plan, part 4: a leg from an import prints the furthest customs step its agent recorded.
    const customsStep = f.externalOrderId ? (this.imports.customsLineOnNote(f.externalOrderId) ?? this.exportsFor?.customsLineOnNote(f.externalOrderId)) : undefined;
    if (customsStep) instructions.push(customsStep);
    // 2026-12-12 — a road load across a border: each side's declaration and furthest step at any border (W1), then its release by
    // customs, once its agent recorded it (part 7).
    instructions.push(...(this.clearing?.noteLines(f) ?? []));
    // 2026-11-23 — Romania's UIT and Bulgaria's UTN, where the goods are taken over or delivered there, or why none is needed.
    instructions.push(...fiscalNoteLines(f.fiscalCodes, when, f.fiscalIndemnity, f.fiscalWordAwaited));
    // 2026-11-30 — and where SeeBuyGet had that country's rule set aside when the load was accepted, said so.
    instructions.push(...loadRuleMarkLines(f.ruleMarks, when));
    if (f.coverRequired) instructions.push('Insurance: the sender requires a carrier whose insurance cover SeeBuyGet has checked');
    // CMR Art. 6(2)(a): said where the carrier reads its instructions, and held against any reload below.
    if (f.noTranshipment) instructions.push('Transhipment is not allowed: the goods stay on the vehicle that took them over');
    // 2026-11-01 — a truck run as a flight: carried under road law, the waybill a reference only (legal.html L38).
    if (f.truckFlight) instructions.push(truckFlightWords(f.truckFlight));
    if (f.bonded) instructions.push(`Uncleared goods, carried in bond: the carrier needs a transit licence${f.bondCountry ? ` of ${countryName(f.bondCountry)}` : ''}`);
    if (band) instructions.push(`Keep between ${band.minC} °C and ${band.maxC} °C`);
    if (f.fragile) instructions.push('Fragile — handle with care');
    if (f.indivisible) instructions.push('Indivisible load — do not split');
    if (f.requiredEquipment?.length) instructions.push(`Equipment required: ${f.requiredEquipment.join(', ')}`);
    // 2026-11-13 — how it must be handled, and what each end has and leaves the driver to bring (unusual loads, U1–U3).
    instructions.push(...workLines(f.work, f.dimensionsCm));
    if (f.scheduledPickupAt) instructions.push(`Taking over booked for ${when(f.scheduledPickupAt)}`);
    // FP7 — what the sender actually wrote, after what the load's facts imply; then every subsequent instruction, dated.
    if (f.instructions?.deliveryWindow) instructions.push(`Deliver: ${f.instructions.deliveryWindow}`);
    if (f.instructions?.contactName || f.instructions?.contactPhone) instructions.push(`Contact at delivery: ${[f.instructions.contactName, f.instructions.contactPhone].filter(Boolean).join(', ')}`);
    if (f.instructions?.text) instructions.push(f.instructions.text);
    for (const a of f.instructionAmendments ?? []) instructions.push(`Subsequent instruction, ${when(a.at)}: ${a.text}`);
    const reservations: string[] = [];
    // CMR Art. 8(2): a reservation binds the sender only where it expressly agreed — said beside it, either way.
    if (f.reservations) reservations.push(`At taking over: ${f.reservations.note}${reservationAnswer(f.reservations.answer)}`);
    if (f.tempBreached) reservations.push(breachLine(f.tempReadings?.find((r) => r.breach)));
    // A reload onto another of the carrier's vehicles after a breakdown is written here, and nowhere else.
    for (const r of (f.reloads ?? []).filter((x) => x.aboard)) reservations.push(`${reloadLine(r)}${f.noTranshipment ? ' — although the sender had said transhipment is not allowed' : ''}`);
    // Box 19 (CMR Art. 6(2)(d), (f)): what the sender declared, and the day an order under contract must arrive.
    const agreements = [
      ...(f.declaredValue ? [`Value of the goods declared by the sender: ${money(f.declaredValue)}`] : []),
      ...(f.specialInterest ? [`Special interest in delivery declared by the sender: ${money(f.specialInterest)}`] : []),
      ...(f.contract && f.deliverOn ? [`Agreed time-limit: delivered on or before ${f.deliverOn}, under contract ${f.contract.reference ?? f.contract.contractId} with ${f.contract.fleetName}`] : []),
    ];
    // Round 15 — the seals: each with what became of it; a broken one, or one not as written at the door, observed in box 18.
    const seals = this.dispatch.sealsOnNote?.(f.freightId, opts.sealNumbers ?? Boolean(f.pickedUpAt)) ?? { lines: [], observations: [] };
    reservations.push(...seals.observations);
    // 2026-11-24 — the positions of the vehicles that carried it, where a GPS watch of RO e-Transport followed them.
    const gpsWatch = (this.telemetry?.forFreight(f.freightId) ?? []).map(gpsWatchLine);
    // Refused goods carried on as a new load: where they were refused, and that they never left the vehicle.
    if (f.returnOf) reservations.push(`Carried on from load ${f.returnOf.code}, refused by its consignee at ${f.pickupLabel}: taken over ${when(f.pickedUpAt ?? f.createdAt)} without leaving the vehicle`);
    // Round 35 — each exception under the tamper protocol, where and when, and its release by operations.
    reservations.push(...(this.dispatch.tamperOnNote?.(f.freightId) ?? []));
    const carriage = this.carriageOf(f, opts.consignee);
    const attempts = (f.deliveryAttempts ?? []).map((a) => {
      const where = positionWords(a.position, a.at, 'the place of delivery');
      return `Delivery attempted ${when(a.at)}: ${a.outcome === 'absent' ? 'nobody to receive the goods' : a.outcome === 'refused' ? 'the receiver refused the goods' : 'the place could not be reached'}${a.note ? ` — ${a.note}` : ''}${doorWords(a.door)}${where ? `. ${where}` : ''}`;
    });
    // 2026-11-10 — where the driver's phone was at each handover, said where its place is.
    const takenWhere = positionWords(f.loadSafety?.position, f.pickedUpAt);
    const handedWhere = positionWords(f.proofOfDelivery?.position, f.deliveredAt);
    const claim = f.claim
      ? {
          line: `Claim by the ${this.dispatch.claimantOf?.(f).party === 'receiver' ? 'receiver' : 'sender'} ${when(f.claim.raisedAt)} — goods ${f.claim.kind === 'damaged' ? 'damaged' : f.claim.kind === 'short' ? 'short' : 'not received'}: ${f.claim.description}`,
          ...(f.claim.state === 'resolved' && f.claim.decision === 'report_only'
            ? { decision: `Damage claim report made ${when(f.claim.decidedAt ?? f.claim.raisedAt)}: no company of the network decides this claim or pays one. This note, frozen with the claim on it, is the report.` }
            : f.claim.state === 'resolved' && f.claim.decision
            ? { decision: `Decided ${when(f.claim.decidedAt ?? f.claim.raisedAt)}: ${f.claim.decision === 'upheld' ? 'upheld' : f.claim.decision === 'partly_upheld' ? 'upheld in part' : 'rejected'}${f.claim.award && !opts.consignee ? `, ${f.claim.award} ${f.postedCurrency ?? countryCurrencyOf(f)} awarded` : f.claim.paidTo?.kind === 'between_parties' ? ', to be settled between sender and carrier' : ''}${f.claim.note ? ` — ${f.claim.note}` : ''}` }
            : {}),
        }
      : undefined;
    return {
      number: `CMR-${f.code}`,
      kind: lane.regime,
      ...(lane.electronic ? { electronic: true } : {}),
      title: `${NOTE_TITLE[lane.regime]}${opts.consignee ? ' — the receiver’s copy' : ''}`,
      ...(opts.consignee ? { copy: 'consignee' as const } : {}),
      freightId: f.freightId,
      code: f.code,
      trackingKey: f.trackingKey,
      ...(this.codes?.codesFor(f.freightId)?.gsin ? { gsin: this.codes.codesFor(f.freightId)!.gsin } : {}),
      status: f.status,
      sender,
      ...(agent ? { agent } : {}),
      consignee: this.consigneeOf(f),
      delivery: { place: f.destLabel, ...(f.destCountry ? { country: countryName(f.destCountry) } : {}), ...(f.deliveredAt ? { at: f.deliveredAt } : {}), ...(f.receiver?.siteGln ? { gln: f.receiver.siteGln } : {}), ...(handedWhere ? { position: handedWhere } : {}) },
      takingOver: { place: f.pickupLabel, ...(f.pickupCountry ? { country: countryName(f.pickupCountry) } : {}), ...(f.pickedUpAt ? { at: f.pickedUpAt } : {}), ...(takenWhere ? { position: takenWhere } : {}) },
      documents,
      goods: {
        description: f.description,
        nature: f.natureCode ?? 'GEN',
        natureWords: NATURE_WORDS[f.natureCode ?? 'GEN'] ?? f.natureCode ?? 'General goods',
        cargoClass: f.cargoClass,
        ...(f.packaging ? { packaging: f.packaging } : {}),
        packages: f.packages ?? (f.indivisible ? 1 : null),
        ...(f.packageLines ? { lines: f.packageLines.map((l) => ({ count: l.count, kind: KIND_ENGLISH[l.kind], kg: Math.round(l.count * l.weightKg * 100) / 100, ...(volumeOf([l]) ? { m3: volumeOf([l]) } : {}) })) } : {}),
        ...(marks?.length ? { marks } : {}),
        grossKg: f.weightKg,
        ...(volume ? { volumeM3: volume } : {}),
        dangerous: (f.requiredCapabilities ?? []).includes('hazmat') || Boolean(f.dangerousGoods),
        ...(f.dangerousGoods ? { dangerousGoods: { ...f.dangerousGoods } } : {}),
        ...(band ? { temperatureBand: `${band.minC} °C to ${band.maxC} °C` } : {}),
        fragile: Boolean(f.fragile),
      },
      instructions,
      ...(agreements.length ? { agreements } : {}),
      carriage,
      ...(carrier ? { carrier } : {}),
      ...(successive ? { successive } : {}),
      // A door the carrier stood at and could not hand over at is the carrier's observation: box 18, for good.
      reservations: [...reservations, ...attempts],
      ...(seals.lines.length ? { seals: seals.lines } : {}),
      ...(gpsWatch.length ? { gpsWatch } : {}),
      attempts,
      ...(claim ? { claim } : {}),
      established: { place: f.pickupLabel, at: f.createdAt },
      confirmations: {
        // B2 — for a business, the person who posted it, for the business: its DID is everybody's in it.
        sender: { by: agentConfirmation(f.postedByName, agent, sender), at: f.createdAt, how: 'Confirmed electronically at posting' },
        ...(f.pickedUpAt && (carried ?? carrier) ? { carrier: { by: (carried ?? carrier)!.driverName ?? (carried ?? carrier)!.name, at: f.pickedUpAt, how: `Confirmed electronically at taking over, after the load-safety check${f.countedAtPickup !== undefined && !f.airTerminal ? `; ${f.countedAtPickup} package${f.countedAtPickup === 1 ? '' : 's'} counted` : ''}${scannedAtPickupWords(f.scans?.pickup)}${noSignal(f.pickupReceivedAt)}` } } : {}),
        ...(f.proofOfDelivery
          ? { consignee: { by: f.proofOfDelivery.receiverName, at: f.proofOfDelivery.at, how: `${f.proofOfDelivery.photoRef ? 'Received in person; name recorded by the driver at delivery, with a photo of the goods as delivered' : 'Received in person; name recorded by the driver at delivery'}${scannedAtDeliveryWords(f.scans?.delivery)}${noSignal(f.deliveryReceivedAt)}`, ...(f.proofOfDelivery.remarks ? { remarks: `Receiver’s remarks: ${f.proofOfDelivery.remarks}` } : {}), ...(f.proofOfDelivery.exceptions?.length ? { reservations: `Received with reservations: ${exceptionsInWords(f.proofOfDelivery.exceptions)}` } : {}) } }
          : f.deliveredAt
            ? { consignee: { by: 'Receiver — confirmation not recorded', at: f.deliveredAt, how: 'Delivery recorded by the carrier with the unload report; the receiver’s own confirmation is not yet part of this note' } }
            : {}),
      },
      ...(f.cancellation ? { cancelled: { at: f.cancellation.at, reason: f.cancellation.reason, by: f.cancellation.role === 'operator' ? 'network' : 'sender' } } : {}),
      ...(f.refusal?.decision ? { refused: { line: refusedLine(f) } } : {}),
      ...(f.trackingKey ? { trackingUrl: `${appUrl('send')}?track=${encodeURIComponent(f.trackingKey)}` } : {}),
    };
  }

  /**
   * FP6 — the load as the holder of its tracking link sees it. Built beside the note because the note already
   * knows the parties; what leaves here is the subset a stranger with the link may see: the journey, the carrier
   * as they would meet them at the door, who signed. No phone, no money, no reasons, no proposals.
   */
  trackView(f: Freight, now: number = Date.now()): FreightTrackView {
    // As they would meet them at the door: after a reload, the driver and the vehicle carrying the goods now.
    const reload = [...(f.reloads ?? [])].reverse().find((x) => x.aboard);
    const noted = this.carrierOf(f);
    const carrier = noted && reload ? { ...noted, driverName: reload.toDriverName, plate: reload.toPlate, vehicleClass: reload.toVehicleClass } : noted;
    // P1 — an order under a contract starts WITH its carrier: it never waited on a board for one.
    const steps: FreightTrackView['steps'] = [{ status: f.contract ? 'ordered' : f.scheduledPickupAt ? 'scheduled' : 'available', at: f.createdAt }];
    if (f.claimedAt) steps.push({ status: 'claimed', at: f.claimedAt });
    if (f.pickedUpAt) steps.push({ status: 'in_transit', at: f.pickedUpAt });
    if (f.deliveredAt) steps.push({ status: 'delivered', at: f.deliveredAt });
    if (f.cancellation) steps.push({ status: 'cancelled', at: f.cancellation.at });
    // A part refused leaves the load delivered: its step is the delivery's.
    if (f.refusal?.decision && !f.refusal.part) steps.push({ status: 'refused', at: f.refusal.decision.at });
    // WHEN, for whoever is waiting at the door: the day from the start; the hour only once it is on the road, from
    // the plan it went out on — and not after a door nobody answered, when that hour has passed.
    const coming = f.status === 'ordered' || f.status === 'available' || f.status === 'claimed' || f.status === 'in_transit';
    const expectedOn = coming ? f.deliverOn : undefined;
    const expectedAbout = planHourOf(f);
    // …and whether that has passed, on the carrier's own clock. The hour only where the hour is on the page.
    const late = expectedOn ? this.dispatch.lateOf(f, now) : undefined;
    return {
      kind: 'freight',
      ref: f.code,
      // One load of an order that comes in several: every load of it, so whoever holds one link sees them all.
      // (Not for a load that was put back with its order: it is no longer one of them, and says only that.)
      ...(f.partOf && !f.rejoinedInto ? { partOf: f.partOf, loads: this.dispatch.loadsOf(f.freightId).map((x) => ({ no: x.partOf?.no ?? 1, code: x.code, weightKg: x.weightKg, status: x.contract && x.status === 'available' ? ('ordered' as const) : x.status })) } : {}),
      ...(f.rejoinedInto ? { rejoined: true } : {}),
      // P4 — released to the open board and not yet taken: to the receiver it is still an order with its carrier.
      status: f.contract && f.status === 'available' ? 'ordered' : f.status,
      description: f.description,
      weightKg: f.weightKg,
      // 2026-12-24 — what whoever waits for it counts at the door: how many packages, and of what kind.
      ...(f.packages ? { packages: f.packages } : {}),
      ...(f.packageLines ? { packageLines: briefOf(f.packageLines) } : {}),
      pickupLabel: f.pickupLabel,
      destLabel: f.destLabel,
      ...(f.destLocation ? { destLocation: f.destLocation } : {}),
      ...(f.scheduledPickupAt ? { scheduledPickupAt: f.scheduledPickupAt } : {}),
      ...(expectedOn ? { expectedOn } : {}),
      ...(expectedAbout ? { expectedAbout } : {}),
      ...(late === 'day' || (late === 'hour' && expectedAbout) ? { late } : {}),
      // Handed to a partner: the partner is who will come. Released to the board: nobody has it yet, and the fleet
      // the shipper ordered from is still who answers for it.
      ...(!carrier && f.contract ? { carrier: { name: f.handOn?.state === 'partner' && f.handOn.partner ? f.handOn.partner.fleetName : f.contract.fleetName } } : {}),
      ...(carrier ? { carrier: { name: carrier.name, ...(carrier.driverName ? { driverName: carrier.driverName } : {}), ...(carrier.plate ? { plate: carrier.plate } : {}), ...(carrier.vehicleClass ? { vehicleClass: carrier.vehicleClass } : {}) } } : {}),
      steps,
      ...(f.deliveryAttempts?.length ? { attempts: f.deliveryAttempts.map((a) => ({ outcome: a.outcome, at: a.at })) } : {}),
      ...(f.proofOfDelivery?.receiverName ? { receiverName: f.proofOfDelivery.receiverName } : {}),
      ...(f.cancellation ? { cancelled: { at: f.cancellation.at, by: f.cancellation.role === 'operator' ? 'network' : f.contract && f.cancellation.by === f.contract.fleetDid ? 'carrier' : 'sender' } } : {}),
      ...(f.refusal ? { refused: { at: f.refusal.at, ...(f.refusal.part ? { part: f.refusal.part } : {}), ...(f.refusal.decision ? { choice: f.refusal.decision.choice, ...(f.refusal.decision.returnLeg ? { returnCode: f.refusal.decision.returnLeg.code } : {}) } : {}) } } : {}),
      // Held on the way by an authority, as its driver said: since when, never by whom — whoever holds the link reads it.
      ...(() => {
        const held = this.dispatch.heldByAuthority?.(f);
        return held ? { heldOnTheWay: { since: held.since } } : {};
      })(),
      // Round 14 — at a border post, cleared it, at a hub, as its driver said; crossing a border, when it is expected. Never
      // what a step said of the seals (an officer's name): this page is read by whoever holds the link.
      ...(() => {
        const facts = this.dispatch.passageFacts(f, now);
        return facts.passages ? { ...facts, passages: facts.passages.map(withoutSeals) } : facts;
      })(),
      // Round 15 — the seal numbers, for whoever receives it to look at the door; and whether each is still on. Round 35 —
      // only once the goods are taken over: the link is printed on the load's labels, where the driver reads it too.
      ...(() => {
        const seals = f.pickedUpAt ? (this.dispatch.sealsOf?.(f) ?? []) : [];
        return seals.length ? { seals: seals.map((s) => ({ number: s.number!, state: s.state })) } : {}; // sealsOf reads them whole
      })(),
    };
  }

  /* ------------------------------------------------------------------ the parties -- */

  private shipperDidOf(f: Freight): string | undefined {
    if (!f.shipperDid) return undefined;
    return this.vendors.has(f.shipperDid) ? this.vendors.get(f.shipperDid).did : f.shipperDid;
  }

  /**
   * The FLEET that carried it, or nothing for an owner-driver — read from the carrier recorded at the claim.
   *
   * This asked the driver's fleet TODAY, which is a rule about who may read a note: the day a driver moves, the
   * new fleet could open every note of the old fleet's loads — the customers, the addresses, the goods — and the
   * old fleet could no longer open its own. A load claimed before the carrier was recorded is read as it was.
   */
  private carrierFleetOf(f: Freight): string | undefined {
    if (f.carrierDid) return f.carrierDid === f.claimedBy ? undefined : f.carrierDid;
    return f.claimedBy ? this.managerOf(f.claimedBy) : undefined;
  }

  private managerOf(driverDid: string): string | undefined {
    try {
      return this.drivers.get(driverDid).managerDid ?? undefined;
    } catch {
      return undefined;
    }
  }

  /** B4 — the business that booked it as an agent, by its registered name. */
  private agentOf(did: string | undefined): NoteParty | undefined {
    const business = did ? this.entities?.byDid(did) : undefined;
    return business ? { name: business.name, ...(business.business?.address ? { address: business.business.address } : {}), ...(business.jurisdiction ? { country: countryName(business.jurisdiction) } : {}), did: business.did } : undefined;
  }

  private senderOf(f: Freight): NoteParty {
    // B4 — sent by an expeditor for a client: the CLIENT is the sender. The expeditor is named as their agent.
    if (f.onBehalfOf) return { name: f.onBehalfOf.name, ...(f.onBehalfOf.address ? { address: f.onBehalfOf.address } : {}), ...(f.onBehalfOf.country ? { country: countryName(f.onBehalfOf.country) } : {}), ...(f.onBehalfOf.gln ? { gln: f.onBehalfOf.gln } : {}) };
    // A CONTAINER's road leg: the importer is the sender. Asked first, because such a leg carries no
    // shipper DID at all and would otherwise fall through to the placeholder at the bottom.
    const parties = f.externalOrderId ? this.imports.noteParties(f.externalOrderId) : null;
    if (parties) return { name: parties.sender.name, ...(parties.sender.country ? { country: countryName(parties.sender.country) } : {}) };
    // A store's order: the store is the sender, whoever pressed the button.
    if (f.shipperDid && this.vendors.has(f.shipperDid)) {
      const v = this.vendors.get(f.shipperDid);
      return { name: v.name, ...(v.address ? { address: v.address } : {}), country: countryName(v.country), did: v.did };
    }
    const did = f.postedByDid ?? f.shipperDid;
    if (did) {
      // B2 — a customer's business that posted its own load is the sender, by its registered name.
      const business = this.entities?.byDid(did);
      if (business?.kind === 'business') return { name: business.name, ...(business.business?.address ? { address: business.business.address } : {}), ...(business.jurisdiction ? { country: countryName(business.jurisdiction) } : {}), did, ...(business.business?.gln ? { gln: business.business.gln } : {}) };
      // P1b — an order the FLEET uploaded under a contract: the sender is the shipper the contract names. The fleet
      // that typed it in is the carrier, never the sender of its own customer's goods.
      if (f.contract) return { name: f.contract.shipperName };
      const shop = this.agentOrNone(did);
      if (shop) return shop;
      // 2026-12-22 — a person: their name and address as they confirmed them for this load (FreightSender), from where it is taken over.
      // Goods going back start at the receiver's door: the sender's own country is where they are going.
      const home = f.returnOf ? f.destCountry : f.pickupCountry;
      if (f.senderParty) return { name: f.senderParty.name, ...(f.senderParty.address ? { address: f.senderParty.address } : {}), ...(home ? { country: countryName(home) } : {}), did };
      return { name: 'Sender', did };
    }
    return { name: 'Sender not recorded' };
  }

  private consigneeOf(f: Freight): NoteParty {
    // Before the buyer reading below, which would otherwise invent "the buyer of order IMP-097" for a
    // container nobody has sold. `externalOrderId` carries a shop order OR a consignment code, and only
    // the import register can tell them apart.
    const parties = f.externalOrderId ? this.imports.noteParties(f.externalOrderId) : null;
    if (parties) {
      return {
        name: parties.consignee.name,
        address: f.destLabel,
        ...(parties.consignee.country ? { country: countryName(parties.consignee.country) } : {}),
      };
    }
    // Inbound, reading A: addressed by the receiver's own code — the business and its place, as the supplier was shown them.
    if (f.receiver) {
      return { name: f.receiver.name, address: `${f.receiver.siteName}, by its receiving code${f.receiverRef ? ` — their order ${f.receiverRef}` : ''}`, ...(f.destCountry ? { country: countryName(f.destCountry) } : {}), ...(f.receiver.gln ? { gln: f.receiver.gln } : {}) };
    }
    // Named by the sender when it posted the load (box 2): who receives the goods, at the place of delivery.
    if (f.consignee) return { name: f.consignee.name, address: f.consignee.address ?? `At ${f.destLabel}; address not given by the sender`, ...(f.destCountry ? { country: countryName(f.destCountry) } : {}) };
    // 2026-12-22 — a load with a receiver named for its delivery code (a person's, a counter's): that name, where it is taken to.
    const named = namedReceiverOf(f);
    if (named) return { name: named, address: f.destLabel, ...(f.destCountry ? { country: countryName(f.destCountry) } : {}) };
    if (f.externalOrderId || f.buyerPhoneHash) {
      // A buyer: known to the network by a verified phone, never printed here. Delivery is to the shop they chose.
      return { name: f.externalOrderId ? `The buyer of order ${f.externalOrderId}` : 'The buyer', address: `Collects at ${f.destLabel}`, ...(f.destCountry ? { country: countryName(f.destCountry) } : {}) };
    }
    // Nobody named: the place the sender gave, said as a place — never dressed up as the consignee's address.
    return { name: f.destLabel, address: 'The place of delivery the sender named; who receives there was not given', ...(f.destCountry ? { country: countryName(f.destCountry) } : {}) };
  }

  private carrierOf(f: Freight): ConsignmentNote['carrier'] | undefined {
    if (!f.claimedBy) return undefined;
    let driverName: string | undefined;
    let managerDid: string | undefined;
    let jurisdiction: string | undefined;
    let own: { carrierPlace?: { address?: string; station?: { lat: number; lng: number; label?: string } } } | undefined;
    try {
      // Box 16 names the driver the goods were TAKEN OVER by; a later reload is box 18's.
      const d = this.drivers.get(f.carriage?.driverDid ?? f.claimedBy);
      driverName = d.displayName;
      jurisdiction = d.jurisdiction ?? undefined;
      own = d;
    } catch {
      /* a carrier the network no longer knows is still named by its identity below */
    }
    // The carrier this load was taken FOR — never the fleet the driver happens to drive for now.
    managerDid = this.carrierFleetOf(f);
    const vehicle = f.carriage ? { plate: f.carriage.plate, vehicleClass: f.carriage.vehicleClass } : {};
    if (managerDid) {
      try {
        const m = this.managers.get(managerDid);
        const cover = this.managers.coverOf?.(m.did);
        return { name: m.companyName, ...(m.depotAddress ? { address: m.depotAddress } : {}), ...(m.jurisdiction ? { country: countryName(m.jurisdiction) } : {}), did: m.did, ...(driverName ? { driverName } : {}), ...vehicle, ...(cover ? { cover: coverLine(cover) } : {}) };
      } catch {
        /* fall through to the driver as an independent carrier */
      }
    }
    // Riding for themselves, the driver is the carrier: its address, or the station it pinned (2026-10-28).
    const place = own?.carrierPlace;
    const address = place?.address ?? (place?.station ? `Station${place.station.label ? ` ${place.station.label}` : ''} at ${place.station.lat.toFixed(5)}, ${place.station.lng.toFixed(5)}` : undefined);
    const ownCover = this.drivers.coverOf?.(f.claimedBy);
    return { name: driverName ?? 'Carrier', ...(address ? { address } : {}), ...(jurisdiction ? { country: countryName(jurisdiction) } : {}), did: f.claimedBy, ...(driverName ? { driverName } : {}), ...vehicle, ...(ownCover ? { cover: coverLine(ownCover) } : {}) };
  }

  /**
   * THE CARRIER THE SENDER CONTRACTED WITH, where it is not the one carrying: an order under a contract carried by a partner
   * fleet or a driver from the board. Nothing when the contracted fleet carries it itself, or there is no contract.
   */
  private contractedCarrierOf(f: Freight, carried: ConsignmentNote['carrier'] | undefined): ConsignmentNote['carrier'] | undefined {
    if (!f.contract || !carried || carried.did === f.contract.fleetDid) return undefined;
    try {
      const m = this.managers.get(f.contract.fleetDid);
      const cover = this.managers.coverOf?.(m.did);
      return { name: m.companyName, ...(m.depotAddress ? { address: m.depotAddress } : {}), ...(m.jurisdiction ? { country: countryName(m.jurisdiction) } : {}), did: m.did, ...(cover ? { cover: coverLine(cover) } : {}) };
    } catch {
      return { name: f.contract.fleetName, did: f.contract.fleetDid };
    }
  }

  private agentOrNone(did: string): NoteParty | undefined {
    try {
      const a = this.agents.get(did);
      return { name: a.shopName, address: a.physicalAddress ?? a.landmark, ...(a.country ? { country: countryName(a.country) } : {}), did: a.did };
    } catch {
      return undefined;
    }
  }

  private carriageOf(f: Freight, consignee = false): ConsignmentNote['carriage'] {
    // CL1 — the agreed term decides who BEARS the carriage, which is the carriage-level shadow of it and the
    // only part of a sale term that belongs on a carriage document. The term itself is not a box of the CMR.
    const term = incotermEntry(f.incoterm);
    const borne = term ? (term.riskPassesAt === 'origin' && term.code !== 'CPT' && term.code !== 'CIP' && term.code !== 'CFR' && term.code !== 'CIF' ? 'collect' : 'prepaid') : undefined;
    const termNote = term ? ' Agreed ' + term.code + (f.namedPlace ? ' ' + f.namedPlace : '') + ', so carriage is ' + (borne === 'collect' ? 'COLLECT (payable by the consignee).' : 'PREPAID (borne by the sender).') : '';
    if (f.lockedPrice == null) return { paidBy: 'not-priced', note: 'Carriage charges not yet agreed' + termNote };
    // The receiver's copy: the price is between the sender and the carrier — unless the term makes it the consignee's to pay.
    if (consignee && borne !== 'collect') return { paidBy: f.shipperDid ? 'sender' : 'between-parties', note: 'The carriage price is between the sender and the carrier: it is not on the receiver’s copy.' + termNote };
    if (!f.shipperDid) return { amount: f.lockedPrice, currency: carriageCurrencyOf(f), paidBy: 'between-parties', note: 'Carriage charges settled between sender and carrier; the network holds no money for this load.' + termNote };
    return { amount: f.lockedPrice, currency: carriageCurrencyOf(f), paidBy: 'sender', note: 'Carriage charges paid by the sender through SeeBuyGet.' + termNote };
  }

  /* ------------------------------------------------------------------ the receipt -- */

  /**
   * Where a receipt gets its link to the note from. Registered by the service that issues links rather than
   * injected: that service reads the archive and the bundle, which both read this one.
   */
  private receiptLink?: ReceiptLink;

  registerReceiptLink(issue: ReceiptLink): void {
    this.receiptLink = issue;
  }

  /**
   * The load is delivered: whoever sent it is told, with the charge and where the note is. A shop at its account's
   * email; a business through its own people (BusinessService.receiptPeople says which); a store's system hears
   * through its callbacks.
   */
  private async sendReceipt(freightId: string): Promise<void> {
    if (!this.mail) return;
    try {
      const f = this.dispatch.requireFreightPublic(freightId) as Freight;
      const shipperDid = this.shipperDidOf(f) ?? f.postedByDid;
      if (!shipperDid) return;
      const note = this.build(f);
      for (const to of this.receiptTo(f, shipperDid, note.sender.name)) {
        // One at a time, each on its own: an address that fails is not a reason for the next person to hear nothing.
        try {
          await this.sendReceiptTo(f, note, shipperDid, to);
        } catch {
          /* the next one still goes */
        }
      }
    } catch {
      /* a receipt that cannot be sent never fails a delivery */
    }
  }

  private receiptTo(f: Freight, shipperDid: string, senderName: string): ReceiptTo[] {
    const shop = this.accounts?.emailForDid(shipperDid);
    if (shop) return [{ address: shop, name: senderName }];
    return (this.businesses?.receiptPeople(shipperDid, f.freightId) ?? []).map((p) => ({ address: p.address, name: p.name, personDid: p.personDid, business: { name: p.business, as: p.as } }));
  }

  private async sendReceiptTo(f: Freight, note: ConsignmentNote, shipperDid: string, to: ReceiptTo): Promise<void> {
    // The note itself, by a link — never as a file in somebody's mailbox (the user, 2026-10-07). No link, and the
    // email says where the note is instead: a receipt goes whether or not one could be made. Each person their own
    // link: it is counted, and cancelled, by who it was sent to.
    let link: ReturnType<ReceiptLink>;
    try {
      link = this.receiptLink?.(f.freightId, shipperDid, to.address, to.personDid);
    } catch {
      link = undefined;
    }
    await this.mail!.send('freight-delivered', { address: to.address, name: to.name }, {
      code: f.code,
      description: f.description,
      destination: f.destLabel,
      deliveredAt: f.deliveredAt ?? new Date().toISOString(),
      ...(f.proofOfDelivery ? { receiverName: f.proofOfDelivery.receiverName } : {}),
      ...(f.proofOfDelivery?.exceptions?.length ? { reservations: foundSaid(f.proofOfDelivery.exceptions) } : {}),
      carrier: (note.successive?.[0] ?? note.carrier)?.name ?? said('mail.freight-delivered.theCarrier'),
      ...((note.successive?.[0] ?? note.carrier)?.driverName ? { driver: (note.successive?.[0] ?? note.carrier)!.driverName } : {}),
      ...(note.carriage.amount != null ? { amount: note.carriage.amount, currency: note.carriage.currency ?? NETWORK_CURRENCY } : {}),
      noteNumber: note.number,
      ...(link ? { noteUrl: link.url, noteUntil: link.until } : {}),
      ...(to.business ? { business: to.business } : {}),
    });
  }

  /* ------------------------------------------------------------------ the page -- */

  /** The note as a page to read and to print, on one A4 (consignment-note.page.ts). */
  htmlFor(n: ConsignmentNote): string {
    return consignmentNotePage(n);
  }
}

/** The sender's answer beside the carrier's reservation (CMR Art. 8(2)), or that it gave none and so is not bound. */
function reservationAnswer(a: { agreed: boolean; note?: string; at: string } | undefined): string {
  if (!a) return ' — not agreed by the sender, so it does not bind the sender';
  return a.agreed ? ` — agreed by the sender ${when(a.at)}` : ` — disputed by the sender ${when(a.at)}: ${a.note ?? ''}`;
}

/** An amount as the note prints it: 12,500 USD. */
/** 2026-12-22 — box 6, marks: our label on each package, by the load's code and how many there are (FreightLabelled). */
export function labelMark(f: Pick<Freight, 'code' | 'packages'>): string {
  return f.packages && f.packages > 1 ? `SeeBuyGet label ${f.code}, packages 1 to ${f.packages}` : `SeeBuyGet label ${f.code}`;
}

/** 2026-12-24 — box 6 where the packages carry the receiver's name, or the sender's own labels: by their numbers, line by line, where it gave them. */
function ownMarks(f: Freight): string[] {
  const numbers = (f.packageLines ?? []).filter((l) => l.marks).map((l) => `${l.marks} (${l.count} × ${KIND_ENGLISH[l.kind]})`);
  if (f.marked?.how === 'name') return [`“${namedReceiverOf(f) ?? ''}” on each package`, ...numbers];
  return numbers.length ? numbers : f.marked?.how === 'own' ? ['The sender’s own label on each package'] : [];
}

/** 2026-12-24 — whether there is a list worth printing: several packages, or what is in the one there is. */
export function hasPackingList(f: Pick<Freight, 'packageLines' | 'packages'>): boolean {
  return Boolean(f.packageLines?.length && ((f.packages ?? 0) > 1 || f.packageLines.some((l) => l.contents)));
}

function money(v: { amount: number; currency: string }): string {
  return `${v.amount.toLocaleString('en', { maximumFractionDigits: 2 })} ${v.currency}`;
}

/** The kinds of goods in words (CMR Art. 6(1)(f): the description in common use), never the network's codes. */
const NATURE_WORDS: Record<string, string> = {
  GEN: 'General goods',
  FOD: 'Food, dry and packaged',
  FOP: 'Food, perishable — kept cold',
  'HAZ-CHEM': 'Chemicals',
  'HAZ-DUST': 'Powder or dust that contaminates',
  'HAZ-BIO': 'Biological goods',
  'HAZ-FLAM': 'Flammable goods',
  FRG: 'Fragile goods',
  ODR: 'Goods with a strong smell',
  HUM: 'Medicines and aid',
};

/** The note's title, by the law it is under. */
export const NOTE_TITLE: Record<RoadRegime, string> = {
  cmr: 'CMR — International consignment note',
  northern_corridor: 'International road consignment note — Northern Corridor',
  contract: 'International road consignment note',
  national: 'Consignment note (CMR layout)',
};

/**
 * Who confirmed it for the sender: the person, for the business — and, where an expeditor booked it, as agent for the
 * client. Shared by the board's note and a run's, so one page cannot describe the same act two ways.
 */
export function agentConfirmation(person: string | undefined, agent: NoteParty | undefined, sender: NoteParty): string {
  if (agent) return `${person ? `${person}, for ` : ''}${agent.name}, as agent for ${sender.name}`;
  return person ? `${person}, for ${sender.name}` : sender.name;
}

/** A step as the tracking page shows it: what was said of the seals there (an officer's name) stays with the note's parties. */
function withoutSeals(p: LoadPassageView): LoadPassageView {
  const { seals, ...rest } = p;
  return seals ? rest : p;
}

/** What the receiver found, as phrases: the same words as `exceptionsInWords` (receiving.ts), joined by ", " — the email says them in the reader's language. */
function foundSaid(list: ReadonlyArray<{ kind: 'short' | 'over' | 'damaged' | 'wrong' | 'refused'; count: number }>): Said {
  const each = list.map((e) => said(`inbound.found.${e.kind}` as const, { n: e.count }));
  return each.slice(1).reduce((head, next) => said('inbound.found.join', { head, next }), each[0]);
}

function countryName(code: string | undefined): string | undefined {
  if (!code) return undefined;
  return catalogueEntry(code)?.name ?? code;
}

const PROVIDER_WORDS: Record<string, string> = { DRIVER_APP_GPS: 'the SeeBuyGet Driver app', WEBFLEET: 'Webfleet', TRIMBLE: 'Trimble', TRANSICS: 'Transics', CUSTOM_WEBHOOK: 'the fleet’s own system' };
const CLOSED_WORDS: Record<string, string> = { left_romania: 'the vehicle left Romania', delivered: 'the cargo watched was delivered', handed_over: 'handed over at a hub', shift_ended: 'the shift ended', never_entered: 'it never entered Romania' };

/**
 * 2026-11-24 — one GPS watch of RO e-Transport, as the note's custody chain says it (slice 4): the vehicle, where its positions
 * came from, Romania entered and left, the longest silence and those of 15 minutes or more, and how the watch ended.
 */
export function gpsWatchLine(s: TransportTelemetrySession): string {
  const vehicle = s.trailerPlate ? `${s.plate} with trailer ${s.trailerPlate}` : s.plate;
  const romania = s.enteredRoAt ? `entered Romania ${when(s.enteredRoAt)}${s.leftRoAt ? `, left it ${when(s.leftRoAt)}` : ''}` : 'not in Romania';
  const long = s.gaps.filter((g) => (g.minutes ?? 0) >= RO_SIGNAL_LOST_MIN).length;
  const silences = s.longestGapMin ? `longest silence ${s.longestGapMin} min; ${long === 1 ? '1 silence' : `${long} silences`} of ${RO_SIGNAL_LOST_MIN} min or more` : 'no silence over 2 minutes';
  const ended = s.closedAt ? `watch ended ${when(s.closedAt)}: ${CLOSED_WORDS[s.closedBy ?? ''] ?? s.closedBy}` : 'watch still open';
  return `Vehicle ${vehicle}, positions from ${PROVIDER_WORDS[s.provider] ?? s.provider} (watch ${s.sessionId}): ${romania}; ${s.pings} positions; ${silences}; ${ended}`;
}

/**
 * REFUSED, AS BOX 24 SAYS IT (the user, 2026-10-27): when the consignee refused the goods and why, as the driver wrote it —
 * and what the sender decided, or the 48 hours did: the load they went on, or that they were given up.
 */
export function refusedLine(f: Pick<Freight, 'refusal'>): string {
  const r = f.refusal!;
  const d = r.decision;
  const what = !d
    ? 'The sender has not yet said what happens to the goods'
    : d.choice === 'give_up'
      ? 'The sender gave the goods up'
      : `${d.byDeadline ? 'With no answer from the sender within 48 hours, the goods were taken back' : d.choice === 'back' ? 'The sender had the goods taken back' : 'The sender had the goods taken'} to ${d.destLabel}${d.returnLeg ? ` as load ${d.returnLeg.code}` : ''}`;
  // A PART refused at the handover (2026-10-27): how many, of how many the note counts. The rest was delivered.
  const refused = r.part ? `${r.part.packages} of the ${r.part.of} packages refused by the consignee` : 'Refused by the consignee';
  return `${refused} ${when(r.at)}${r.note ? ` — ${r.note}` : ''}. ${what}${d ? `, ${when(d.at)}` : ''}.`;
}

/** A reload, as box 18 says it: when, onto what, after what — and on whose word. */
export function reloadLine(r: { at: string; fromPlate: string; toPlate: string; toDriverName: string; proof: 'pass' | 'office'; by: string; location?: { lat: number; lng: number } }): string {
  const where = r.location ? ` at ${r.location.lat.toFixed(5)}, ${r.location.lng.toFixed(5)}` : '';
  const how = r.proof === 'pass' ? 'handed over at the vehicle, confirmed with the code of the driver handing over' : `moved on the carrier’s word (${r.by})`;
  return `Reloaded ${when(r.at)} onto ${r.toPlate} (${r.toDriverName}) after ${r.fromPlate} broke down${where}: ${how}`;
}

/** Round 22 — a step done with no signal: dated by the phone, and said when it reached SeeBuyGet. */
/** Round 24 — the breach as the note states it: the reading that broke the band, when it was read, and how. */
function breachLine(r: { celsius: number; at: string; receivedAt?: string } | undefined): string {
  if (!r) return 'Cold chain breached in transit — see the temperature log';
  return `Cold chain breached in transit: ${r.celsius} °C read ${when(r.at)}${noSignal(r.receivedAt)} — see the temperature log`;
}

function noSignal(receivedAt: string | undefined): string {
  return receivedAt ? `; done with no signal on the driver's phone, which dated it, and received by SeeBuyGet on ${receivedAt.slice(0, 16).replace('T', ' at ')} UTC` : '';
}

/**
 * 2026-12-25 — Box 24, an attempt at the door of a receiving place: whether the driver was there inside the hours the place keeps
 * for receiving goods, with that day's hours. Nothing where the place keeps none.
 */
export function doorWords(door: { inside: boolean; from?: string; to?: string } | undefined): string {
  if (!door) return '';
  const hours = door.from && door.to ? ` (${door.from}–${door.to} that day)` : door.inside ? '' : ' (closed that day)';
  return `. The driver was there ${door.inside ? 'inside' : 'outside'} the receiving hours the place keeps${hours}`;
}
