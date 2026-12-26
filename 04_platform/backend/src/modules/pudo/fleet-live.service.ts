import { Injectable, Optional } from '@nestjs/common';
import { liveMapOn } from './country-checklist';
import { DriverService } from './driver.service';
import type { FleetLiveMap, LiveTrip, LiveVehicle } from './fleet-live.types';
import { FleetService } from './fleet.service';
import type { DriverAppState, FixSaid } from './fleet.types';
import { placeShown, tripLinkOf } from './live-place';
import { LiveService } from './live.service';
import { refused } from './notice-words/refuse';
import { said } from './notice-words/say';
import { VehicleService } from './vehicle.service';

/** An office that read its live map within this long is looking at it: its drivers' phones report every few seconds for as long. */
export const LOOKING_MS = 60_000;

/**
 * 2026-12-26 — WHERE A FLEET'S VEHICLES ARE, NOW (fleet-live.types.ts). Its own office's to read, while a driver is on a shift, and
 * nobody else's: staff of ours have no such door. Nothing is written down for it — a vehicle's newest place takes the last one's, as it
 * always did — and a country may turn it off (country-checklist.ts, live_map).
 *
 * A phone reports once a minute, which is enough for the loads near a driver and too slow for somebody watching. While an office
 * is looking, each of its drivers' phones is told so with the answer to its next position, and reports every few seconds until the
 * office looks away: the battery is spent only on a map somebody reads.
 */
@Injectable()
export class FleetLiveService {
  /** When each office last read its map. In memory: a restart costs the drivers' phones one slow minute. */
  private readonly looked = new Map<string, number>();

  constructor(
    private readonly fleet: FleetService,
    private readonly drivers: DriverService,
    private readonly vehicles: VehicleService,
    @Optional() private readonly live?: LiveService,
  ) {}

  /** The map as its office reads it, which is also what says somebody is looking. */
  mapOf(fleetDid: string, now: number = Date.now()): FleetLiveMap {
    const read = new Date(now).toISOString();
    if (!this.onFor(fleetDid)) return { now: read, off: true, vehicles: [] };
    this.looked.set(fleetDid, now);
    const vehicles = this.fleet
      .list({ status: 'active' })
      .filter((a) => this.fleetOf(a.driverDid) === fleetDid)
      .map((a): LiveVehicle => {
        const v = this.vehicles.get(a.vehicleId);
        const place = placeShown(a, now);
        const breakUntil = this.fleet.onBreakUntil(a.driverDid, now);
        return {
          driverDid: a.driverDid,
          driverName: this.drivers.get(a.driverDid).displayName,
          vehicleId: a.vehicleId,
          plate: v.plate,
          vehicleClass: v.vehicleClass,
          startedAt: a.startedAt,
          ...place,
          ...(a.app ? { app: a.app } : {}),
          ...(breakUntil ? { onBreakUntil: breakUntil } : {}),
          ...(a.tripLink ? { trip: a.tripLink } : {}),
        };
      })
      .sort((a, b) => a.plate.localeCompare(b.plate));
    return { now: read, vehicles };
  }

  /** Whether this driver's office is looking at its map now: their phone then reports every few seconds. */
  lookedAt(driverDid: string, now: number = Date.now()): boolean {
    const fleetDid = this.fleetOf(driverDid);
    const at = fleetDid ? this.looked.get(fleetDid) : undefined;
    return at !== undefined && now - at <= LOOKING_MS;
  }

  /** Whether a fleet's office may see where its drivers are, by its country's own rule. */
  onFor(fleetDid: string): boolean {
    try {
      return liveMapOn(this.drivers.countryOfOffice(fleetDid));
    } catch {
      return liveMapOn(undefined); // an office no longer on record: the default
    }
  }

  /** What the Driver app says of itself. Its office's map is told, since it is why a vehicle goes quiet. */
  appSays(driverDid: string, state: DriverAppState, now: number = Date.now()): void {
    if (this.fleet.appSays(driverDid, state, now)) this.tell(driverDid, now);
  }

  /** A place the vehicle's own GPS tracker gave: on its office's map, and nowhere else. Whether it is there now. */
  trackerSaw(driverDid: string, at: { lat: number; lng: number }, reading: FixSaid, now: number = Date.now()): boolean {
    const newer = this.fleet.trackerSaw(driverDid, at, reading, now);
    if (newer) this.tell(driverDid, now);
    const fleetDid = this.fleetOf(driverDid);
    return newer && fleetDid !== undefined && this.onFor(fleetDid);
  }

  /**
   * THE DRIVER HANDS THEIR OFFICE THE TRIP THEY SHARE FROM GOOGLE MAPS (the owner: "Maybe we can derive it from Google maps with the
   * driver permission"). Google has no way for another service to read where somebody is, whatever they allow; what it has is
   * "Share trip progress": a link that follows one trip and ends when it arrives. The driver gives it and takes it back, for this
   * shift; their office opens it in Google Maps. We keep the address and never open it.
   */
  shareTrip(driverDid: string, url: string | undefined, now: number = Date.now()): { trip?: LiveTrip } {
    const fleetDid = this.fleetOf(driverDid);
    if (url?.trim()) {
      if (!fleetDid) throw refused('INVALID_STATE', said('refuse.liveMap.noOffice'));
      if (!this.onFor(fleetDid)) throw refused('INVALID_STATE', said('refuse.liveMap.offHere'));
      const link = tripLinkOf(url);
      if (!link) throw refused('VALIDATION_FAILED', said('refuse.liveMap.notATrip'), { field: 'url' });
      const shift = this.fleet.setTripLink(driverDid, link, now);
      if (!shift) throw refused('NOT_COUPLED', said('refuse.liveMap.noShift'));
      this.tell(driverDid, now);
      return { trip: shift.tripLink };
    }
    if (this.fleet.setTripLink(driverDid, undefined, now)) this.tell(driverDid, now);
    return {};
  }

  private tell(driverDid: string, now: number): void {
    this.live?.toFleet(this.fleetOf(driverDid), 'map', now);
  }

  private fleetOf(driverDid: string): string | undefined {
    try {
      return this.drivers.get(driverDid).managerDid;
    } catch {
      return undefined; // a driver no longer on record: nobody's map
    }
  }
}
