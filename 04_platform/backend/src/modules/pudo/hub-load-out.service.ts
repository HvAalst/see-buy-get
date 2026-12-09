import { Injectable, Optional } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PersistentMap } from '../../foundation/store/persistent-map';
import { BagClosureService } from './bag-closure.service';
import { DriverService } from './driver.service';
import { FleetService } from './fleet.service';
import { MdpService } from './mdp.service';
import { NotificationService } from './notification.service';
import type { HubLoadingBag, HubLoadingView, HubLoadOutsView, HubLoadOutView, Tote } from './pudo.types';
import { stickerParts } from './sticker-proof';
import { ForgetByDay, utcDayOf } from './forget-by-day';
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

/**
 * 2026-12-08 — A VEHICLE BEING LOADED, ITS LIST NOT FINISHED (a part 5 follow-up: the bags loaded were kept only in the phone's
 * memory, and lost when it reloaded). Each bag the hub loads onto a driver of ours is added here as it goes on; the hub reads it
 * back with its lists, and finishing the list takes its bags off. One per hub and driver; let go after a day.
 */
interface Loading {
  mdpId: string;
  driverDid: string;
  since: string;
  bags: HubLoadingBag[];
}

@Injectable()
export class HubLoadOutService {
  private readonly loadOuts = new PersistentMap<string, LoadOut>('pudo-hub-load-outs');
  private readonly loading = new PersistentMap<string, Loading>('pudo-hub-load-outs-loading');
  /** 2026-12-09 — in lists per hub and per driver (hub plan part 9): a hub's load-outs read its own, not the network's. */
  private readonly loadOutsAt = this.loadOuts.indexBy('hub', (o) => o.mdpId);
  private readonly loadOutsOf = this.loadOuts.indexBy('driver', (o) => o.driverDid);
  private readonly loadingOf = this.loading.indexBy('hub', (l) => l.mdpId);
  /** 2026-12-09 — the lists by the day they were made (the weaknesses of 12-09, B): let go a day at a time, never by reading all. */
  private readonly madeOn = this.loadOuts.indexBy('day', (o) => utcDayOf(o.at));
  private readonly letGo = new ForgetByDay<LoadOut>(this.madeOn, () => this.loadOuts.values(), (o) => this.loadOuts.delete(o.loadOutId));

  constructor(
    private readonly mdps: MdpService,
    private readonly totes: ToteService,
    private readonly closures: BagClosureService,
    @Optional() private readonly drivers?: DriverService,
    @Optional() private readonly fleet?: FleetService,
    @Optional() private readonly manifests?: VehicleManifestService,
    @Optional() private readonly notifications?: NotificationService,
  ) {
    this.mdps.registerHubLoaded?.((mdpId, tote, now) => this.loaded(mdpId, tote, now));
  }

  /** A bag the hub loaded onto a driver of ours: on that vehicle's unfinished list here, once. */
  loaded(mdpId: string, tote: Pick<Tote, 'code' | 'carriedBy' | 'destinationLabel' | 'parcels'>, now: number = Date.now()): void {
    if (!tote.carriedBy) return;
    const key = `${mdpId}|${tote.carriedBy}`;
    const was = this.loading.get(key);
    const fresh = was && Date.parse(was.since) >= now - DAY_MS ? was : undefined;
    const bag: HubLoadingBag = { code: tote.code, ...(tote.destinationLabel ? { to: tote.destinationLabel } : {}), parcels: tote.parcels.length };
    this.loading.set(key, { mdpId, driverDid: tote.carriedBy, since: fresh?.since ?? new Date(now).toISOString(), bags: [...(fresh?.bags ?? []).filter((b) => b.code !== tote.code), bag] });
  }

  /**
   * The vehicles being loaded at a hub, their lists not finished: each bag still on that vehicle from here (one taken off again,
   * or unloaded, is not), the driver's name and plate as kept now. A list with no bag left, or a day old, is let go.
   */
  private loadingAt(mdpId: string, now: number): HubLoadingView[] {
    const out: HubLoadingView[] = [];
    for (const l of this.loadingOf.of(mdpId)) {
      if (l.mdpId !== mdpId) continue;
      const key = `${l.mdpId}|${l.driverDid}`; // as loaded() keys it
      const bags = l.bags.filter((b) => {
        const t = this.totes.byCodeMaybe(b.code);
        return t && t.status === 'in_transit' && t.loadedFrom === mdpId && t.carriedBy === l.driverDid;
      });
      if (!bags.length || Date.parse(l.since) < now - DAY_MS) {
        this.loading.delete(key);
        continue;
      }
      if (bags.length !== l.bags.length) this.loading.set(key, { ...l, bags });
      const driverName = this.nameOf(l.driverDid);
      const plate = this.fleet?.vehicleForDriver(l.driverDid)?.plate;
      out.push({ driverDid: l.driverDid, ...(driverName ? { driverName } : {}), ...(plate ? { plate } : {}), bags, since: l.since });
    }
    return out.sort((a, b) => a.since.localeCompare(b.since));
  }

  /** Finished: its bags are off every unfinished list of this hub. */
  private takeOffLoading(mdpId: string, codes: string[]): void {
    const done = new Set(codes);
    for (const l of this.loadingOf.of(mdpId)) {
      if (l.mdpId !== mdpId) continue;
      const key = `${l.mdpId}|${l.driverDid}`; // as loaded() keys it
      const bags = l.bags.filter((b) => !done.has(b.code));
      if (!bags.length) this.loading.delete(key);
      else if (bags.length !== l.bags.length) this.loading.set(key, { ...l, bags });
    }
  }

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
    const listed = new Set(this.loadOutsAt.of(mdpId).filter((o) => o.mdpId === mdpId && kept(o, now)).flatMap((o) => o.closureIds));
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
    this.takeOffLoading(mdpId, out.bags.map((b) => b.code));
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
    return { mdpId, items: this.loadOutsAt.of(mdpId).filter((o) => o.mdpId === mdpId && o.at >= since).sort((a, b) => b.at.localeCompare(a.at)).map(viewOf), loading: this.loadingAt(mdpId, now) };
  }

  /** A driver's load-out lists of the last day, the newest first: those to confirm, and those confirmed. */
  mine(driverDid: string, now: number = Date.now()): HubLoadOutView[] {
    const since = new Date(now - DAY_MS).toISOString();
    return this.loadOutsOf.of(driverDid).filter((o) => o.driverDid === driverDid && o.at >= since).sort((a, b) => b.at.localeCompare(a.at)).map(viewOf);
  }

  /** The driver confirms the list is what they took. Theirs only — another's is not found; confirmed once, said the same after. */
  confirm(loadOutId: string, driverDid: string, now: number = Date.now()): HubLoadOutView {
    const o = this.loadOuts.get(loadOutId);
    if (!o || o.driverDid !== driverDid || !kept(o, now)) throw refused('NOT_FOUND', said('refuse.mdp.loadOutNotFound'));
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

  /** Lists past their age let go. 2026-12-09 — a day at a time (ForgetByDay), never by reading every list on the network. */
  private forgetOld(now: number): void {
    this.letGo.run(now - LOAD_OUT_KEPT_DAYS * DAY_MS, (o) => !kept(o, now));
  }
}

/** Still kept: made within LOAD_OUT_KEPT_DAYS — read so to the moment, whether or not it has been let go yet (ForgetByDay). */
function kept(o: Pick<LoadOut, 'at'>, now: number): boolean {
  return !(o.at < new Date(now - LOAD_OUT_KEPT_DAYS * DAY_MS).toISOString());
}

/** The list as it is read: what was kept, less the closings it was matched by. */
function viewOf(o: LoadOut): HubLoadOutView {
  const { closureIds: _closureIds, ...view } = o;
  return view;
}
