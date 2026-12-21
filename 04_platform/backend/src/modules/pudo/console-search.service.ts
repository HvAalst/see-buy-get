import { Injectable } from '@nestjs/common';
import type { IntrospectionResult } from '../../foundation/auth/auth.types';
import { STAFF_AREAS } from '../../foundation/auth/staff-areas.table';
import { staffMay } from '../../foundation/auth/staff-roles';
import { isStaffAccount } from '../../foundation/auth/setup-key';
import { EntityService } from '../../foundation/entity/entity.service';
import { isPlausiblePhone } from '../../foundation/identity/phone';
import { AgentService } from './agent.service';
import { ConsoleSearchHit, ConsoleSearchResult, CONSOLE_SEARCH_PER_KIND, CONSOLE_SEARCH_MIN_NAME } from './console-search.types';
import { DispatchService } from './dispatch.service';
import { DriverService } from './driver.service';
import { FlagCaseService } from './flag-case.service';
import { FleetManagerService } from './fleet-manager.service';
import { MdpService } from './mdp.service';
import { ParcelService } from './parcel.service';
import { PersonService } from './person.service';
import { StaffReadService } from './staff-reads.service';
import { ToteService } from './tote.service';
import { VehicleService } from './vehicle.service';

/**
 * 2026-12-21 — THE CONSOLE'S ONE SEARCH (the owner: one bar at the top of the console, Search and Ask). Exact matches only: a record
 * by its code or number, a shop, hub or company by its name (from three letters), a person by their FULL phone number — kept only as
 * a fingerprint, so part of a number finds nothing.
 *
 * WHO SEES WHAT, by the systems already there, never a second one:
 *  - ROLE: a kind is searched only for somebody whose roles pass the door of the screen it opens on (STAFF_AREAS, staffMay).
 *  - COUNTRY: each group of the answer is a list declared in staff-country-sources.ts, so StaffCountryInterceptor keeps the rows
 *    of the reader's countries, by the same resolvers every other list uses.
 * A search that found people by a phone number is noted in "What staff opened" (StaffReadService): who, when and which records
 * it found — never the number.
 */
@Injectable()
export class ConsoleSearchService {
  constructor(
    private readonly parcels: ParcelService,
    private readonly dispatch: DispatchService,
    private readonly totes: ToteService,
    private readonly vehicles: VehicleService,
    private readonly agents: AgentService,
    private readonly mdps: MdpService,
    private readonly cases: FlagCaseService,
    private readonly entities: EntityService,
    private readonly persons: PersonService,
    private readonly drivers: DriverService,
    private readonly managers: FleetManagerService,
    private readonly reads: StaffReadService,
  ) {}

  search(raw: string | undefined, actor: IntrospectionResult | undefined, now: number = Date.now()): ConsoleSearchResult {
    const q = String(raw ?? '').trim().slice(0, 80);
    const out: ConsoleSearchResult = { q, parcels: [], loads: [], bags: [], vehicles: [], shops: [], hubs: [], cases: [], companies: [], drivers: [], byPhone: false };
    if (q.length < 2) return out;
    // A named member of staff is held to their roles; the setup key and a sandbox's key are nobody, and see every kind.
    const roles = actor && isStaffAccount(actor) ? actor.staffRoles : undefined;
    const may = (door: string): boolean => roles === undefined || staffMay(roles, STAFF_AREAS[door]);
    const up = q.toUpperCase();
    const name = q.toLowerCase();
    const byName = q.length >= CONSOLE_SEARCH_MIN_NAME;
    const cap = <T>(rows: T[]): T[] => rows.slice(0, CONSOLE_SEARCH_PER_KIND);

    // Parcels, loads and bags open in Support, beside their trail.
    if (may('GET sbg/ops/trail/:ref')) {
      const parcel = tryGet(() => this.parcels.get(q)) ?? (up !== q ? tryGet(() => this.parcels.get(up)) : undefined);
      if (parcel) out.parcels.push({ id: parcel.parcelId, label: parcel.parcelId, line: parcel.status, screen: 'support', open: parcel.parcelId });
      const load = this.dispatch.freightByCode(up) ?? tryGet(() => this.dispatch.requireFreightPublic(q));
      if (load) out.loads.push({ id: load.freightId, label: load.code, line: `${load.pickupLabel} → ${load.destLabel} · ${load.status}`, screen: 'support', open: load.code });
      const bag = tryGet(() => this.totes.byCodeMaybe(q));
      if (bag) out.bags.push({ id: bag.code, label: bag.code, line: bag.status, screen: 'support', open: bag.code });
    }

    // A plate, as people type it: spaces and case aside.
    const squash = (s: string) => s.replace(/[\s-]+/g, '').toUpperCase();
    const plate = squash(q);
    if (plate.length >= 3) {
      for (const v of this.vehicles.list()) {
        if (out.vehicles.length >= CONSOLE_SEARCH_PER_KIND) break;
        if (v.status === 'RETIRED' || squash(v.plate) !== plate) continue;
        const fleet = v.managerDid ? tryGet(() => this.managers.get(v.managerDid!)) : undefined;
        // A courier's own vehicle opens under Papers (vetting's); a fleet's, on the network where its fleet is.
        if (!(v.managerDid ? may('GET sbg/fleet/managers/:did/vehicles') : may('GET sbg/fleet/papers'))) continue;
        out.vehicles.push({ id: v.vehicleId, label: v.plate, line: [v.vehicleClass, fleet?.companyName].filter(Boolean).join(' · '), screen: v.managerDid ? 'network' : 'papers', open: v.vehicleId });
      }
    }

    if (may('GET sbg/agents')) {
      out.shops = cap(
        this.agents
          .list()
          .filter((a) => a.did === q || (byName && (a.shopName ?? '').toLowerCase().startsWith(name)))
          .map((a) => ({ id: a.did, label: a.shopName ?? a.did, line: a.status, screen: 'network', open: a.shopName ?? a.did })),
      );
    }
    if (may('GET sbg/mdps')) {
      out.hubs = cap(
        this.mdps
          .list()
          .filter((m) => m.mdpId === q || m.did === q || (byName && (m.name ?? '').toLowerCase().startsWith(name)))
          .map((m) => ({ id: m.mdpId, label: m.name, line: m.country, screen: 'network', open: m.mdpId })),
      );
    }
    if (may('GET sbg/flag-cases')) {
      const found = tryGet(() => this.cases.get(q));
      if (found) out.cases.push({ id: found.caseId, label: found.subject, line: `${found.kind} · ${found.state}`, screen: 'cases', open: found.caseId });
    }
    // A business opens under Businesses (vetting's); any other company of ours under Companies (administration's).
    out.companies = cap(
      this.entities
        .list()
        .filter((e) => e.entityId === q || (byName && (e.name ?? '').toLowerCase().startsWith(name)))
        .filter((e) => may(e.kind === 'business' ? 'GET sbg/businesses' : 'GET sbg/entities/:entityId/admins'))
        .map((e) => ({ id: e.entityId, label: e.name, line: e.jurisdiction, screen: e.kind === 'business' ? 'businesses' : 'companies', open: e.entityId })),
    );
    // A driver by their pass.
    const byBadge = tryGet(() => this.drivers.byBadge(up));
    if (byBadge) this.pushDriver(out, byBadge.did, may);

    // A PERSON, by their full number only: whoever signs in with it, as each of their work accounts.
    if (looksLikePhone(q)) {
      const person = this.persons.findByPhone(q);
      if (person) {
        out.byPhone = true;
        const found: string[] = [];
        for (const link of person.roles) {
          if (link.role === 'driver' && this.pushDriver(out, link.entityDid, may)) found.push(link.entityDid);
          if (link.role === 'agent' && may('GET sbg/agents')) {
            const shop = this.agents.find(link.entityDid);
            if (shop && !out.shops.some((s) => s.id === shop.did)) {
              out.shops.push({ id: shop.did, label: shop.shopName ?? shop.did, line: shop.status, screen: 'network', open: shop.shopName ?? shop.did });
              found.push(shop.did);
            }
          }
          if (link.role === 'mdp' && may('GET sbg/mdps')) {
            const hub = this.mdps.byDid(link.entityDid) ?? this.mdps.find(link.entityDid);
            if (hub && !out.hubs.some((h) => h.id === hub.mdpId)) {
              out.hubs.push({ id: hub.mdpId, label: hub.name, line: hub.country, screen: 'network', open: hub.mdpId });
              found.push(hub.mdpId);
            }
          }
        }
        // Noted: who searched by a person's number, and what it found. Never the number itself.
        this.reads.note(actor, 'GET sbg/console/search', `a phone number → ${found.length ? found.join(', ') : 'no work account'}`, now);
      }
    }
    return out;
  }

  /** A driver, once, where the reader's roles open the screen they are shown on. True when added. */
  private pushDriver(out: ConsoleSearchResult, did: string, may: (door: string) => boolean): boolean {
    const d = this.drivers.find(did);
    if (!d || out.drivers.some((x) => x.id === d.did)) return false;
    // A courier's papers are vetting's (Papers); a fleet's driver is shown on the network, where their fleet is.
    if (!(d.managerDid ? may('GET sbg/fleet/managers/:did/vehicles') : may('GET sbg/fleet/papers'))) return false;
    const fleet = d.managerDid ? tryGet(() => this.managers.get(d.managerDid!)) : undefined;
    const hit: ConsoleSearchHit = { id: d.did, label: d.displayName, line: [d.badgeId, fleet?.companyName, d.status].filter(Boolean).join(' · '), screen: d.managerDid ? 'network' : 'papers', open: d.did };
    out.drivers.push(hit);
    return true;
  }
}

/** A whole phone number: digits, with a leading + or 00, and the usual spaces and dashes — at least nine digits. */
export function looksLikePhone(q: string): boolean {
  return /^(\+|00)?[\d\s\-()]{9,}$/.test(q.trim()) && isPlausiblePhone(q);
}

function tryGet<T>(get: () => T | undefined): T | undefined {
  try {
    return get() ?? undefined;
  } catch {
    return undefined;
  }
}
