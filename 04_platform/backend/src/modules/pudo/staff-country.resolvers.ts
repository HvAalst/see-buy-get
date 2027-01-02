import { Injectable, OnModuleInit, Optional } from '@nestjs/common';
import { StaffCountryRegistry, countriesPaying } from '../../foundation/auth/staff-country.registry';
import { EntityService } from '../../foundation/entity/entity.service';
import { OperatorAccountService } from '../../foundation/entity/operator-account.service';
import { FundingService } from '../../foundation/funding/funding.service';
import { InterestService } from '../../foundation/interest/interest.service';
import { PayoutService } from '../../foundation/payouts/payout.service';
import { PresenceService } from '../../foundation/presence/presence.service';
import { AccountMoveService } from './account-move.service';
import { AgentService } from './agent.service';
import { DispatchService } from './dispatch.service';
import { DriverService } from './driver.service';
import { ExportService } from './export.service';
import { FleetManagerService } from './fleet-manager.service';
import { IdDisputeService } from './id-dispute.service';
import { ImportService } from './import.service';
import { LegalService } from './legal.service';
import { MdpService } from './mdp.service';
import { ParcelService } from './parcel.service';
import type { Parcel } from './pudo.types';
import { VehicleService } from './vehicle.service';
import { VendorService } from './vendor.service';
import { ToteService } from './tote.service';
import { FlagCaseService } from './flag-case.service';
import { NoteArchiveService } from './note-archive.service';
import { CompanyPaperReportService } from '../../foundation/entity/company-paper-reports.service';
import { ClearingReportService } from './clearing-report.service';
import { Gs1DisputeService } from './gs1-dispute.service';
import { FieldObservationService } from './field-observation.service';
import { TamperService } from './tamper.service';
import { RouteConstraintService } from './route-constraint.service';
import { TrailService } from './trail.service';
import { BuyerReturnService } from './buyer-return.service';
import { AskService } from './ask.service';
import { PartnerApplicationService } from './partner-application.service';
import { SupportService } from './support.service';
import { readWho } from './stop-desk.types';
import { HandCreditService } from './hand-credit.service';
import { OwnReceiptService } from './own-receipt.service';

/**
 * 2026-11-01 — WHICH COUNTRIES EACH KIND OF RECORD TOUCHES, answered by the service that keeps it, for staff separated by
 * country (staff-country.interceptor.ts). A getter that throws for a missing record reads as "no such record". Where a
 * record's country is not known, it answers none — and then only somebody who works in every country reaches it.
 */
@Injectable()
export class StaffCountryResolvers implements OnModuleInit {
  constructor(
    private readonly registry: StaffCountryRegistry,
    private readonly agents: AgentService,
    private readonly mdps: MdpService,
    private readonly vendors: VendorService,
    private readonly managers: FleetManagerService,
    private readonly drivers: DriverService,
    private readonly entities: EntityService,
    private readonly parcels: ParcelService,
    private readonly dispatch: DispatchService,
    private readonly imports: ImportService,
    private readonly exports: ExportService,
    private readonly vehicles: VehicleService,
    private readonly payouts: PayoutService,
    private readonly funding: FundingService,
    private readonly staff: OperatorAccountService,
    private readonly interest: InterestService,
    private readonly presence: PresenceService,
    private readonly idDisputes: IdDisputeService,
    private readonly moves: AccountMoveService,
    private readonly totes: ToteService,
    private readonly flagCases: FlagCaseService,
    private readonly paperReports: CompanyPaperReportService,
    private readonly notes: NoteArchiveService,
    @Optional() private readonly paymentReports?: ClearingReportService,
    @Optional() private readonly gs1Disputes?: Gs1DisputeService,
    @Optional() private readonly observations?: FieldObservationService,
    @Optional() private readonly tamper?: TamperService,
    @Optional() private readonly constraints?: RouteConstraintService,
    @Optional() private readonly trails?: TrailService,
    @Optional() private readonly buyerReturns?: BuyerReturnService,
    @Optional() private readonly asks?: AskService,
    @Optional() private readonly applications?: PartnerApplicationService,
    @Optional() private readonly support?: SupportService,
    @Optional() private readonly legal?: LegalService,
    @Optional() private readonly handCredits?: HandCreditService,
    @Optional() private readonly ownReceipts?: OwnReceiptService,
  ) {}

  onModuleInit(): void {
    const r = this.registry;
    r.register('agent', (did) => {
      const agent = this.agents.find(did);
      return agent ? some(agent.country) : null;
    });
    r.register('mdp', (id) => some(this.mdps.require(id).country));
    r.register('vendor', (id) => some(this.vendors.get(id).country));
    r.register('fleet', (did) => this.fleetCountries(did));
    r.register('driver', (did) => this.driverCountries(did));
    // 2027-01-01 — somebody who can be stopped, by their kind and id (stop-desk.service.ts `who`): the country of that shop, hub, driver or fleet.
    r.register('stop-subject', (who) => {
      const ref = readWho(who);
      if (!ref) return null;
      if (ref.kind === 'driver') return this.driverCountries(ref.id);
      if (ref.kind === 'fleet') return this.fleetCountries(ref.id);
      return some(ref.kind === 'shop' ? this.agents.find(ref.id)?.country : this.mdps.find(ref.id)?.country);
    });
    r.register('entity', (id) => some(this.entities.get(id).jurisdiction));
    r.register('parcel', (id, held) => this.parcelCountries(id, held as Parcel | undefined));
    r.register('freight', (id) => this.freightCountries(id));
    r.register('import', (id) => this.imports.countriesOf(id));
    r.register('export', (id) => this.exports.countriesOf(id));
    r.register('vehicle', (id) => {
      const v = this.vehicles.get(id);
      return [...(v.managerDid ? (this.fleetCountries(v.managerDid) ?? []) : []), ...(v.ownerDriverDid ? (this.driverCountries(v.ownerDriverDid) ?? []) : [])];
    });
    r.register('payout', (id) => this.entityCountries(this.payouts.get(id).entityId));
    r.register('funding', (id) => this.entityCountries(this.funding.get(id).entityId));
    const unnamed = (id: string) => {
      const currency = this.funding.unnamedCurrency(id);
      return currency === null ? null : countriesPaying(currency);
    };
    r.register('unmatched-payment', unnamed);
    r.register('held-payment', unnamed);
    // 2027-01-01 — money credited on our word, step by step: whoever is credited, or the money's own countries.
    r.register('hand-credit', (id) => this.handCredits?.countriesOf(id) ?? unnamed(id));
    // 2027-01-02 — a number somebody typed from their receipt: the country of that shop or store.
    r.register('typed-receipt', (who) => this.ownReceipts?.countriesOf(who) ?? null);
    // 2026-12-24 — a question our help did not answer: the country it was asked in.
    r.register('ask-question', (id) => this.asks?.countriesOf(id) ?? null);
    // 2026-12-26 — a company that applied to become a partner: the country it wants to work in.
    r.register('partner-application', (reference) => this.applications?.countriesOf(reference) ?? null);
    // 2026-12-29 — a message to us: the country whose address it came to.
    r.register('support-message', (reference) => this.support?.countriesOf(reference) ?? null);
    // 2026-12-30 — the legal questions, the advisers they are shared with, and what was written about one.
    r.register('legal-question', (id) => this.legal?.countriesOf(id) ?? null);
    r.register('legal-adviser', (id) => this.legal?.countriesOfAdviser(id) ?? null);
    r.register('legal-entry', (id) => this.legal?.countriesOfEntry(id) ?? null);
    // 2026-12-24 — a currency: the countries whose money it is.
    r.register('currency', (code) => {
      const paying = countriesPaying(code);
      return paying.length ? paying : null;
    });
    r.register('operator', (id) => this.staff.accountCountries(id));
    r.register('staff-proposal', (id) => this.staff.proposalCountries(id));
    r.register('interest', (id) => this.interest.countriesOf(id));
    r.register('presence-proposal', (id) => this.presence.proposalCountries(id));
    r.register('id-dispute', (id) => this.idDisputes.countriesOf(id));
    r.register('account-move', (id) => this.moves.countriesOf(id));
    // 2026-11-03 — the console's daily screens, split by country (the owner: "Daily screens now"): bags, flags and their
    // cases, paper reports, consignment notes. A record whose country cannot be told answers no country ([]), which only a
    // colleague who works in every country reaches; null is kept for a record that does not exist.
    r.register('tote', (code) => this.toteCountries(code));
    r.register('flag-subject', (subject) => this.flagSubjectCountries(subject));
    r.register('flag-case', (caseId) => this.flagSubjectCountries(this.flagCases.get(caseId).subject) ?? []);
    r.register('paper-report', (caseId) => this.entityCountries(this.paperReports.entityOf(caseId)));
    // 2026-12-11 — a payment report: the country the goods are cleared in (the clearing-agent plan, part 6).
    r.register('payment-report', (reportId) => this.paymentReports?.countriesOf(reportId) ?? null);
    // 2026-12-15 — a GS1 prefix dispute: the countries of the businesses in it; an observation from the field: where it was made.
    r.register('gs1-dispute', (disputeId) => {
      const d = this.gs1Disputes?.list().find((x) => x.disputeId === disputeId);
      return d ? [d.claimant, ...d.holders].flatMap((p) => this.entityCountries(p.entityId)) : null;
    });
    r.register('field-observation', (observationId) => {
      const o = this.observations?.list().find((x) => x.observationId === observationId);
      return o ? some(o.country) : null;
    });
    // 2026-12-15 — a unit held for tampering, by how people say it: the countries of the parcel, the bag or the load it is.
    r.register('tamper-unit', (ref) => {
      const unit = this.tamper?.unitByRef(ref);
      if (!unit) return null;
      return unit.type === 'parcel' ? this.parcelCountries(unit.id) : unit.type === 'load' ? this.freightCountries(unit.id) : (this.toteCountries(this.totes.requireById(unit.id).code) ?? []);
    });
    // 2026-12-15 — a road hazard: the country of the driver who first reported it. One kept with none answers none ([]), which
    // only a colleague who works in every country reaches; nothing is filled in afterwards (production starts from zero).
    // 2026-12-15 — a unit's trail, by any name it is asked by (a load's code, its SSCC, a bag's code, a parcel's number): the
    // countries of that load, bag or parcel — so support in that country reads the trail under a tamper case or a support ticket.
    r.register('trail-unit', (ref) => {
      const unit = this.trails?.unitOf(ref);
      if (!unit) return null;
      return unit.kind === 'load' ? this.freightCountries(unit.id) : unit.kind === 'bag' ? (this.toteCountries(unit.id) ?? []) : this.parcelCountries(unit.id);
    });
    r.register('route-constraint', (id) => (this.constraints ? some(this.constraints.get(id).country) : null));
    // 2026-12-16 — a return a buyer asked for: its parcel's country, kept on it when asked (the shop it was collected at).
    r.register('buyer-return', (id) => {
      const country = this.buyerReturns?.countryOf(id);
      return country ? some(country) : null;
    });
    // 2026-12-06 — a shop or a hub by its DID, either one (the owner: "fix as recommended", the fifth): where numbers typed at
    // it are counted. Null when it is neither.
    r.register('counter', (did) => {
      const shop = this.agents.find(did);
      if (shop) return some(shop.country);
      const hub = this.mdps.byDid(did);
      return hub ? some(hub.country) : null;
    });
    r.register('consignment-note', (docId) => {
      const note = this.notes.noteOf(docId);
      if (!note) return null;
      if (!note.freightId) return []; // a departure's note: every country's staff only, for now
      const f = this.dispatch.requireFreightPublic(note.freightId);
      return [...some(f.pickupCountry), ...some(f.destCountry), ...some(f.bondCountry)];
    });
  }

  /** A parcel's countries: the shops and hub at its ends and on its way, and its store's. */
  private parcelCountries(id: string, p: Parcel = this.parcels.get(id)): string[] {
    return [...this.placeCountries(p.originAgentDid), ...this.placeCountries(p.destAgentDid), ...this.placeCountries(p.committedNodeDid), ...this.vendorCountries(p.vendorId)];
  }

  /** A load's countries: where it is picked up, delivered and bonded, and its carrier's company's. */
  private freightCountries(id: string): string[] {
    const f = this.dispatch.requireFreightPublic(id);
    return [...some(f.pickupCountry), ...some(f.destCountry), ...some(f.bondCountry), ...this.entityCountries(f.driverPayee?.entityId)];
  }

  /** A bag's countries: where it stands (a hub or a shop), and where it is bound. */
  private toteCountries(code: string): string[] | null {
    const t = this.totes.byCodeMaybe(code);
    if (!t) return null;
    return [...this.placeCountries(t.locationId), ...this.placeCountries(t.destinationNodeId), ...this.placeCountries(t.toHubId)];
  }

  /**
   * What a flag is about, named as the monitor names it: a parcel by its id, a load or a bag by its code, a shop by its name.
   * Null when nothing of that name is on record (a corridor, or one gone).
   */
  private flagSubjectCountries(subject: string): string[] | null {
    try {
      const p = this.parcels.get(subject);
      return [...this.placeCountries(p.originAgentDid), ...this.placeCountries(p.destAgentDid), ...this.vendorCountries(p.vendorId)];
    } catch {
      // not a parcel
    }
    const f = this.dispatch.freightByCode(subject);
    if (f) return [...some(f.pickupCountry), ...some(f.destCountry), ...some(f.bondCountry)];
    const bag = this.toteCountries(subject);
    if (bag) return bag;
    const shop = this.agents.list().find((a) => a.shopName === subject);
    if (shop) return some(shop.country);
    // 2026-11-06 — a store's own place drivers collect from, named by a Bags_Waiting case: its store's countries.
    const dock = this.vendors.list().find((v) => v.collection?.label === subject);
    if (dock) return this.vendorCountries(dock.vendorId);
    // 2026-11-06 — a hub, named by a Bags_Waiting case about the bags on its floor: its country.
    const hub = this.mdps.list().find((m) => m.name === subject);
    if (hub) return some(hub.country);
    // 2026-11-06 — a driver, by their pass, named by a Cargo_After_Shift case: their countries.
    const driver = this.drivers.byBadge(subject);
    return driver ? this.driverCountries(driver.did) : null;
  }

  /** A fleet's country: its own, or its company's. */
  private fleetCountries(did: string): string[] {
    const fleet = this.managers.get(did);
    return fleet.jurisdiction ? [fleet.jurisdiction] : this.entityCountries(fleet.entityId);
  }

  /** A driver's: their fleet's, and their own (a courier's, or one whose fleet is gone). */
  private driverCountries(did: string): string[] {
    const driver = this.drivers.get(did) as { managerDid?: string; jurisdiction?: string };
    let fleet: string[] = [];
    if (driver.managerDid) {
      try {
        fleet = this.fleetCountries(driver.managerDid);
      } catch {
        // A fleet no longer on record: the driver's own country.
      }
    }
    return [...fleet, ...some(driver.jurisdiction)];
  }

  /** A shop's or a hub's country, by its DID — nothing when it is neither, or unknown. */
  private placeCountries(did: string | undefined): string[] {
    if (!did) return [];
    const agent = this.agents.find(did);
    if (agent) return some(agent.country);
    try {
      const hub = (this.mdps.byDid(did) ?? this.mdps.find(did));
      return hub ? some(hub.country) : [];
    } catch {
      return [];
    }
  }

  private vendorCountries(vendorId: string | undefined): string[] {
    if (!vendorId) return [];
    try {
      return some(this.vendors.get(vendorId).country);
    } catch {
      return [];
    }
  }

  private entityCountries(entityId: string | undefined): string[] {
    if (!entityId) return [];
    try {
      return some(this.entities.get(entityId).jurisdiction);
    } catch {
      return [];
    }
  }
}

/** One country, or none. */
function some(country: string | undefined | null): string[] {
  return country ? [country] : [];
}
