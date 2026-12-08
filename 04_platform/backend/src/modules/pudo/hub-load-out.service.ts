import { Injectable, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { BagClosureService } from './bag-closure.service';
import { DriverService } from './driver.service';
import { FleetService } from './fleet.service';
import { MdpService } from './mdp.service';
import { NotificationService } from './notification.service';
import type { HubLoadOutsView, HubLoadOutView, Tote } from './pudo.types';
import { stickerParts } from './sticker-proof';
import { ToteService } from './tote.service';
import { VehicleManifestService } from './vehicle-manifest.service';
import type { VehicleManifest } from './vehicle-manifest.types';
import { refused } from './notice-words/refuse';
import { noticeOf, said } from './notice-words/say';

/**
 * 2026-12-08 — A LOAD-OUT LIST (hub plan part 5: "Load a vehicle: the driver's pass is scanned once, then bag after bag by its
 * tag. The list fills as the clerk scans. Finish shows the load-out list: vehicle, driver, bags, seals, parcels, time. The driver
 * confirms it on their phone, and it can be printed. It builds on the vehicle manifest that already exists.").
 *
 * Each bag goes onto the vehicle by the load a hub already makes (PudoController.loadBag: its seal, the driver's pass, every
 * refusal as it was). Finishing reads back what those loads did — bags that left THIS hub on ONE driver's vehicle, each once —
 * and keeps it: the vehicle and its manifest's id (VehicleManifestService: the bags are on it as items), the driver, each bag's
 * stop, how it was closed and its seal, the parcels, the time. The driver is told in their bell and confirms on their phone; the
 * hub reads its lists of the last day and prints one. Nothing is moved, charged or refused for a bag here: the loads did that.
 */

/** A list kept this long; a hub reads those of the last day, a driver theirs. */
export const LOAD_OUT_KEPT_DAYS = 30;
const DAY_MS = 86_400_000;

/** As kept: the list, and each bag's closing on this trip, so the same trip is never listed twice. */
interface LoadOut extends HubLoadOutView {
  closureIds: string[];
}

@Injectable()
export class HubLoadOutService {
  private readonly loadOuts = new PersistentMap<string, LoadOut>('pudo-hub-load-outs');

  constructor(
    private readonly mdps: MdpService,
    private readonly totes: ToteService,
    private readonly closures: BagClosureService,
    @Optional() private readonly drivers?: DriverService,
    @Optional() private readonly fleet?: FleetService,
    @Optional() private readonly manifests?: VehicleManifestService,
    @Optional() private readonly notifications?: NotificationService,
  ) {}

  /**
   * THE HUB FINISHES A LOAD: the bags it just loaded onto one vehicle. Refused before anything is kept — a bag not loaded here
   * (or already off the vehicle), bags on two drivers, a bag of this trip on a list already, a bag on a vehicle with no driver of
   * ours to confirm it.
   */
  finish(mdpId: string, codes: string[], byName: string | undefined, now: number = Date.now()): HubLoadOutView {
    const hub = this.mdps.require(mdpId);
    const wanted = [...new Set(codes.map((c) => stickerParts(c).code.trim().toUpperCase()).filter(Boolean))];
    if (!wanted.length) throw refused('FIELD_REQUIRED', said('refuse.mdp.loadOutNoBags'), { field: 'codes' });
    const bags: Tote[] = wanted.map((code) => {
      const t = this.totes.byCodeMaybe(code);
      if (!t || t.status !== 'in_transit' || t.loadedFrom !== mdpId) throw refused('INVALID_STATE', said('refuse.mdp.loadOutNotLoadedHere', { code }), { code });
      if (!t.carriedBy) throw refused('INVALID_STATE', said('refuse.mdp.loadOutNoDriver', { code }), { code });
      return t;
    });
    const driverDid = bags[0].carriedBy!;
    if (bags.some((b) => b.carriedBy !== driverDid)) throw refused('CONFLICT', said('refuse.mdp.loadOutTwoDrivers'), { field: 'codes' });
    const listed = new Set([...this.loadOuts.values()].filter((o) => o.mdpId === mdpId).flatMap((o) => o.closureIds));
    const closings = bags.map((b) => this.closures.current(b));
    const again = bags.find((b, i) => closings[i] && listed.has(closings[i]!.closureId));
    if (again) throw refused('CONFLICT', said('refuse.mdp.loadOutListedAgain', { code: again.code }), { code: again.code });

    // The vehicle's manifest for this shift, where the driver is on one: its plates, the driver's name, and where each bag goes.
    let manifest: VehicleManifest | undefined;
    try {
      manifest = this.manifests?.forDriver(driverDid, now);
    } catch {
      manifest = undefined;
    }
    const plate = manifest?.truckPlate ?? this.fleet?.vehicleForDriver(driverDid)?.plate;
    const driverName = manifest?.driverName ?? this.nameOf(driverDid);
    const out: LoadOut = {
      loadOutId: `lo_${randomBytes(8).toString('hex')}`,
      mdpId,
      hubName: hub.name,
      driverDid,
      ...(driverName ? { driverName } : {}),
      ...(plate ? { plate } : {}),
      ...(manifest?.trailerPlate ? { trailerPlate: manifest.trailerPlate } : {}),
      ...(manifest ? { manifestId: manifest.manifestId } : {}),
      bags: bags.map((b, i) => {
        const to = manifest?.items.find((m) => m.kind === 'bag' && m.ref === b.code)?.to ?? b.destinationLabel;
        const c = closings[i];
        return { code: b.code, ...(to ? { to } : {}), ...(c ? { closedWith: c.kind } : {}), ...(c?.number ? { sealNumber: c.number } : {}), parcels: [...b.parcels] };
      }),
      parcels: bags.reduce((n, b) => n + b.parcels.length, 0),
      at: new Date(now).toISOString(),
      by: byName?.trim() || hub.name,
      closureIds: closings.flatMap((c) => (c ? [c.closureId] : [])),
    };
    this.loadOuts.set(out.loadOutId, out);
    this.forgetOld(now);
    // The driver told in their bell: one tap opens the list on their phone, to check it and confirm.
    void this.notifications
      ?.notify(driverDid, {
        kind: 'load_out',
        ...noticeOf(said('mdp.loadOut.title', { hub: hub.name, bags: out.bags.length }), said('mdp.loadOut.body', { hub: hub.name, bags: out.bags.length, parcels: out.parcels, plate: plate ?? '—' })),
        link: '/?go=load-out',
        tag: `load-out:${out.loadOutId}`,
        data: { loadOutId: out.loadOutId, mdpId },
      })
      .catch(() => undefined);
    return viewOf(out);
  }

  /** A hub's load-out lists of the last day, the newest first. */
  of(mdpId: string, now: number = Date.now()): HubLoadOutsView {
    this.mdps.require(mdpId);
    const since = new Date(now - DAY_MS).toISOString();
    return { mdpId, items: [...this.loadOuts.values()].filter((o) => o.mdpId === mdpId && o.at >= since).sort((a, b) => b.at.localeCompare(a.at)).map(viewOf) };
  }

  /** A driver's load-out lists of the last day, the newest first: those to confirm, and those confirmed. */
  mine(driverDid: string, now: number = Date.now()): HubLoadOutView[] {
    const since = new Date(now - DAY_MS).toISOString();
    return [...this.loadOuts.values()].filter((o) => o.driverDid === driverDid && o.at >= since).sort((a, b) => b.at.localeCompare(a.at)).map(viewOf);
  }

  /** The driver confirms the list is what they took. Theirs only — another's is not found; confirmed once, said the same after. */
  confirm(loadOutId: string, driverDid: string, now: number = Date.now()): HubLoadOutView {
    const o = this.loadOuts.get(loadOutId);
    if (!o || o.driverDid !== driverDid) throw refused('NOT_FOUND', said('refuse.mdp.loadOutNotFound'));
    if (!o.confirmedAt) {
      o.confirmedAt = new Date(now).toISOString();
      this.loadOuts.set(o.loadOutId, o);
    }
    return viewOf(o);
  }

  private nameOf(driverDid: string): string | undefined {
    try {
      return this.drivers?.get(driverDid).displayName;
    } catch {
      return undefined;
    }
  }

  private forgetOld(now: number): void {
    const before = new Date(now - LOAD_OUT_KEPT_DAYS * DAY_MS).toISOString();
    for (const o of [...this.loadOuts.values()]) if (o.at < before) this.loadOuts.delete(o.loadOutId);
  }
}

/** The list as it is read: what was kept, less the closings it was matched by. */
function viewOf(o: LoadOut): HubLoadOutView {
  const { closureIds: _closureIds, ...view } = o;
  return view;
}
